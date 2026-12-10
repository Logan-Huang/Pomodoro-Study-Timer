// Shader assembly. Each frame is two passes, and every program is small so it compiles quickly
// (Windows D3D compiles of one giant shader took up to a minute):
//   1. SKY programs: the living sky for the time of day -> an offscreen texture at half resolution
//      (rgb sqrt-encoded, alpha = clear-sky fraction; see SKY_MAIN). Two halves built from the same
//      source (buildSkyShader('night' | 'lit')), because two small programs compile much faster
//      than one big one: the night sky (palette gradient, nebula, three aurora bands with rays,
//      folds and a two-tone top), and the sunlit sky keyed on sun elevation from blue hour through
//      sunrise / sunset to noon (glow, corona, crepuscular rays, and four cloud kinds: cirrus,
//      altocumulus fields, billowed cumulus heaps, twilight stratus). The runtime blends the two
//      through blue hour.
//   2. The FRAME program: reads the sky texture through skyColor() (which adds the full-resolution
//      stars, shooting stars and sun disc, hidden behind the sky's clouds), puts the scenery over it,
//      then applies the shared post (readability shade behind the timer, pulse ring, vignette, tone
//      map, dither). There are two of these: sky only, and the one that relights a painted scene
//      (paint/composite.js). The scenery itself is not a shader: see paint/ and paintings/.

export const VERT = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const HEADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform float u_time;
uniform vec2  u_res;
uniform vec3  u_c0, u_c1, u_c2, u_c3;
uniform vec3  u_a0, u_a1, u_a2;
uniform float u_energy;
uniform float u_progress;
uniform float u_pulse;
uniform vec2  u_center;
uniform float u_intensity;
uniform vec2  u_mouse;
uniform float u_aurora;
// Time of day (see timeofday.js): daylight 0..1, sunrise/sunset warmth 0..1, sun elevation -1..1,
// sun position in screen uv (can be off-screen), 1 on the morning side, local hour, timer-ring centre.
uniform float u_day;
uniform float u_golden;
uniform float u_sunElev;
uniform vec2  u_sun;
uniform float u_dawn;
uniform float u_tod;
uniform vec2  u_ring;
`;

const NOISE = `
float hash11(float n) { return fract(sin(n) * 43758.5453123); }
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
vec2 hash22(vec2 p) {
  float n = hash21(p);
  return vec2(n, hash21(p + n + 17.3));
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = r * p * 2.03 + 11.7;
    a *= 0.5;
  }
  return v;
}
`;

const SKY = `
// 1D value noise (aurora hems and rays, crepuscular rays, cirrus and stratus meanders).
float sky_n1(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash11(i), hash11(i + 1.0), f);
}

// fbm() with its last octave dropped (cheaper); 0..0.875.
float sky_fbm3(vec2 p) {
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  float v = 0.5 * vnoise(p);
  p = r * p * 2.03 + 11.7;
  v += 0.25 * vnoise(p);
  p = r * p * 2.03 + 11.7;
  return v + 0.125 * vnoise(p);
}

// Cloud cover of the texel being shaded (0 clear .. 1 opaque cloud). SKY_MAIN stores 1 - cover in
// the texture's alpha, so the scene pass hides stars and the sun disc behind clouds.
float sky_cover;

#ifdef SKY_NIGHT
// Aurora hem offset at s: a slow swell, two octaves of meander and small kinks where the sheet
// folds over; about -0.9..0.9.
float aurHem(float s, float t, float seed) {
  return 0.45 * sin(s * 1.9 + t * 0.013 + seed * 4.0) + 0.6 * sky_n1(s + t * 0.011) + 0.3 * sky_n1(s * 2.6 - t * 0.017 + seed)
       + 0.16 * sky_n1(s * 7.7 + t * 0.03 + seed * 3.0) - 0.53;
}

// One aurora curtain seen from below: a luminous ribbon whose bright lower hem sweeps and folds
// across the sky, with rays rising from it and fading upward. Where the ribbon folds, the sheet is
// seen edge-on and glows brighter. hgt: -1 below the hem, 0 at the hem .. 1 high in the rays.
float curtain(vec2 p, float seed, float t, float base, float amp, float rayH, float rayF, out float hgt) {
  float s = p.x * 1.2 + seed * 7.3;
  float y0 = base + amp * aurHem(s, t, seed);
  float y1 = base + amp * aurHem(s + 0.04, t, seed);
  float fold = smoothstep(0.08, 0.35, abs(y1 - y0) / 0.05);
  // Rays of uneven brightness and length, drifting slowly along the curtain; their feet start at
  // slightly different heights, so the hem is ragged rather than one smooth line.
  float xr = p.x * rayF + seed * 3.1;
  float r0 = 0.6 * sky_n1(xr + t * 0.04) + 0.4 * sky_n1(xr * 2.3 - t * 0.07 + 7.0);
  float ray = smoothstep(0.3, 0.9, r0);
  float d = p.y - y0 + (r0 - 0.5) * 0.1 * amp;
  // Fine striations between them: thin ridges of a faster noise that shimmer along the sheet,
  // faded out before they get narrower than a few sky texels.
  float fr = 1.0 - abs(2.0 * sky_n1(xr * 3.3 + t * 0.09 + 13.0) - 1.0);
  float fine = fr * fr * fr * smoothstep(3.0, 7.0, u_res.y / (rayF * 3.3));
  float h = rayH * (0.45 + 0.55 * sky_n1(xr * 0.37 + seed * 5.0) + 0.6 * ray * ray);
  hgt = clamp(d / (rayH * 2.5), -1.0, 1.0);
  // Bright stretches and dim gaps along the curtain, so it reads as a ribbon of light with ends.
  float lum = smoothstep(0.3, 0.8, sky_n1(p.x * 1.1 + seed * 11.0 - t * 0.018)) * (0.4 + 0.6 * sky_n1(p.x * 2.3 - seed * 5.0 + t * 0.021));
  // Brightest along the hem, with fainter rays reaching high above it. The hem is crisp where the
  // curtain is bright and diffuse where it is dim, and light scatters well below it, so a dim
  // stretch never reads as a dark hill against a lit sky.
  float a = max(d, 0.0);
  float body = smoothstep(-0.018 - 0.06 * (1.0 - lum), 0.0, d) * (exp(-a / h) * (0.14 + 0.86 * ray) * (0.6 + 0.9 * fine) + exp(-a / (h * 3.0)) * ray * 0.1);
  body += exp(-d * d / 0.00015) * (0.2 + 0.25 * ray) * lum + exp(-abs(d) / 0.03) * 0.08 + exp(-max(-d, 0.0) / 0.09) * 0.045;
  return body * (0.12 + 0.88 * lum) * (1.0 + fold);
}

// The night sky (base gradient, nebula, aurora, horizon glow).
vec3 nightSky(vec2 uv, vec2 p, float t, float bright, float ringX) {
  // Base night sky: vertical blend through the four palette colours with slow drift.
  float n0 = fbm(p * 0.9 + vec2(t * 0.012, -t * 0.008));
  vec3 base = mix(u_c0, u_c1, smoothstep(0.0, 0.9, uv.y * 0.8 + n0 * 0.45));
  base = mix(base, u_c2, smoothstep(0.35, 0.95, uv.x + (n0 - 0.5) * 0.7) * 0.55);
  base = mix(base, u_c3, smoothstep(0.55, 0.05, uv.y + (n0 - 0.5) * 0.4) * 0.5);
  vec3 col = base * 0.34;

  // Soft nebula clouds (domain warped).
  vec2 nq = p * 1.15 + vec2(t * 0.015, t * 0.01);
  vec2 wq = vec2(fbm(nq + 3.1), fbm(nq + 7.9 - t * 0.02));
  float neb = fbm(nq + wq * 1.9);
  float neb2 = fbm(nq * 1.6 - wq * 1.4 + 20.0);
  vec3 nebCol = mix(u_c1, u_c2, smoothstep(0.3, 0.75, neb2));
  nebCol = mix(nebCol, u_c3, smoothstep(0.4, 0.9, wq.x) * 0.6);
  col += nebCol * smoothstep(0.32, 0.85, neb) * 0.85 * bright;
  col += mix(u_a0, u_a2, neb2) * pow(smoothstep(0.45, 0.95, neb * neb2 * 2.0), 2.0) * 0.10 * bright;

  // Aurora: a near curtain high across the sky and a fainter, shorter one further off and lower,
  // hanging in a diffuse glow. Hem colour drifts between two accents; the rays fade into the third.
  // u_aurora: per-theme strength (full over the alpine lake, a faint glow over the desert).
  // Aurora is a night phenomenon: gone well before sunrise colours or daylight show.
  float nightOnly = 1.0 - smoothstep(0.0, 0.4, u_day + u_golden * 0.9);
  float aurAmt = bright * u_intensity * u_aurora * nightOnly;
  if (aurAmt > 0.002 && uv.y > 0.2) {
    float hA;
    float hB;
    float cA = curtain(p, 0.3, t, 0.68 + 0.10 * p.x, 0.24, 0.10, 24.0, hA);
    float cB = curtain(p, 2.1, t, 0.56 - 0.05 * p.x, 0.15, 0.045, 34.0, hB);
    float hue = smoothstep(0.3, 0.7, sky_n1(p.x * 0.8 + 2.0 + t * 0.01));
    vec3 hem = mix(u_a1, u_a0, hue);
    // Two-tone curtains: the hem colour gives way to a deeper second colour high in the rays, and a
    // thin fringe of a third tint shows along the lower edge.
    vec3 top = u_a2 * (0.35 + 0.95 * u_a2);
    vec3 aur = mix(mix(hem, top, smoothstep(0.06, 0.6, hA)), mix(u_a2, u_a0, 0.5), smoothstep(0.0, -0.05, hA) * 0.55) * cA;
    aur += mix(mix(u_a0, u_a1, 1.0 - hue), top, smoothstep(0.1, 0.7, hB) * 0.8) * cB * 0.5;
    aur += mix(u_a0, u_a1, 0.5) * exp(-pow((p.y - 0.68) / 0.16, 2.0)) * 0.05;
    // Quieter behind the timer; fades out toward the horizon.
    float calm = 0.5 + 0.5 * smoothstep(0.1, 0.42, length(vec2(p.x - ringX, (p.y - u_ring.y) * 1.3)));
    col += aur * 1.6 * aurAmt * calm * smoothstep(0.2, 0.5, uv.y);
    // A third band far off: a diffuse arc low over the horizon, its rays foreshortened to a faint
    // comb. It fills the sky under the near curtain's hem, so that never reads as a dark hill.
    float dc = p.y - 0.47 - 0.03 * sin(p.x * 1.7 + 1.3 + t * 0.01) - 0.02 * sky_n1(p.x * 3.0 + t * 0.02);
    float arc = exp(-max(dc, 0.0) / 0.07 - min(dc, 0.0) * min(dc, 0.0) / 0.0036) * (0.65 + 0.35 * sky_n1(p.x * 44.0 + t * 0.05))
              * (0.35 + 0.65 * sky_n1(p.x * 1.3 + 5.0 - t * 0.015));
    // Under it all, the faint diffuse aurora that fills the lower sky.
    arc += exp(-(p.y - 0.42) * (p.y - 0.42) / 0.03) * 0.22;
    col += mix(hem, top, smoothstep(0.0, 0.12, dc)) * arc * 0.3 * aurAmt * smoothstep(0.25, 0.42, uv.y);
  }

  // Horizon glow that rises with progress.
  float rise = 0.34 + 0.30 * clamp(u_progress, 0.0, 1.0);
  float hg = exp(-uv.y / rise * 2.6);
  float hn = 0.75 + 0.5 * fbm(vec2(p.x * 2.2 + t * 0.05, t * 0.04));
  vec3 hcol = mix(u_a0, u_a1, smoothstep(-0.7, 0.7, p.x + 0.15 * sin(t * 0.07)));
  col += hcol * hg * hn * (0.20 + 0.30 * clamp(u_progress, 0.0, 1.0)) * bright * u_intensity;
  col += mix(u_a2, u_a0, 0.5) * exp(-uv.y * 9.0) * 0.12 * bright;
  return col;
}

#endif

#ifdef SKY_LIT
// ---------------------------------------------------------------- clouds
// Four kinds at different heights, composited far to near: cirrus streaks highest, fields of
// altocumulus cloudlets below them, a row of fair-weather cumulus heaps, and around sunrise and
// sunset thin stratus low over the horizon. Each is bounded to its band (pixels outside pay
// nothing), its edges sharpened to about 1.5 sky texels, and it thins out behind the timer.

// One cumulus heap (cell: its index along the row): a low flat-bottomed body crowned with rounded
// billows that swell and settle slowly. Returns the density (> 0 inside, in units of the heap's
// height; -9 for an empty cell). n2: surface normal (xy) of the billow seen at this point; seam: 1,
// darkening toward 0 in the contact shadow just beside the outline of a billow in front; ly: height
// above the base over the heap's height; hh: the heap's height.
float sky_heap(vec2 p, float cell, float drift, float ringX, float t, out vec2 n2, out float seam, out float ly, out float hh) {
  float r1 = hash11(cell * 1.731 + 0.37);
  float r2 = hash11(cell * 7.913 + 2.11);
  float r3 = hash11(cell * 3.177 + 5.43);
  float cx = (cell + 0.5 + (r3 - 0.5) * 0.3) * 0.62 - drift;
  // Heaps drifting behind the timer dwindle (and grow again beyond it).
  float calm = smoothstep(0.08, 0.7, abs(cx - ringX));
  float W = 0.62 * mix(0.28, 0.52, r2) * mix(0.7, 1.0, calm);
  float H = W * mix(0.5, 1.1, r1 / 0.82) * mix(0.55, 1.0, calm);
  vec2 l = vec2(p.x - cx, p.y - 0.50 - 0.035 * r3);
  // Body: a low mound on a flat base that curls up into the rounded ends.
  float ax = abs(l.x) / W;
  float body = min(H * 0.3 * sqrt(max(1.0 - ax * ax, 0.0)) - l.y, (l.y - 0.3 * H * ax * ax * ax) * 2.0);
  // Lumps shared by every billow's outline (so the creases inside are as knobbly as the edge),
  // slowly boiling.
  float lump = (vnoise(l / H * vec2(10.0, 12.0) + vec2(cell * 7.1, t * 0.03)) - 0.5) * 0.09 * H;
  body += lump;
  float dU = body;
  n2 = vec2(0.0, -0.4);
  vec2 nn = n2;
  float dn = -9.0;
  float sh = -9.0;
  float aa = max(1.2 / u_res.y, 0.045 * H);
  // Billows from back to front: a turret crowning the top (on some heaps), then the central towers,
  // then the shoulders out to the ends, the biggest and highest near the middle. A point shows the
  // front-most billow that contains it, so creases follow the outline of the billow in front.
  for (int i = 0; i < 7; i++) {
    float m = float(i) - 1.0;
    float pos = 2.5 + (mod(m, 2.0) * 2.0 - 1.0) * (floor(m * 0.5) + 0.5);
    float hb = hash11(cell * 5.31 + pos * 1.73);
    float hc = hash11(cell * 2.93 + pos * 3.11);
    float top = step(float(i), 0.5);
    float bx = mix(W * (-0.7 + 0.28 * pos + (hb - 0.5) * 0.16), W * (hb - 0.5) * 0.4, top);
    float env = max(1.0 - bx * bx / (W * W), 0.0);
    float br = mix(H * (0.16 + 0.3 * env * env * (0.55 + 0.45 * hb)), H * 0.3, top) * (0.94 + 0.06 * sin(t * 0.04 + hb * 6.28));
    float by = mix(H * (0.1 + 0.42 * env * env * (0.45 + 0.55 * hc)), r2 > 0.55 ? H * 0.62 : -9.0, top);
    vec2 dv = l - vec2(bx, by);
    float db = br - length(dv) + lump;
    vec2 nb = dv / br * 0.88;
    float inside = smoothstep(-aa, aa, db);
    n2 = mix(n2, nb, inside);
    sh = mix(max(sh, db), -9.0, inside);
    float near = step(dn, db);
    nn = mix(nn, nb, near);
    dn = max(dn, db);
    dU = max(dU, db);
  }
  // Outside every billow and the body (the eroded fringe), the nearest billow's normal. The billows'
  // relief rides on the form of the whole heap (rounded crown and flanks, a flat underside).
  n2 = mix(n2, nn, smoothstep(aa, -aa, dn) * smoothstep(aa, -aa, body));
  ly = l.y / H;
  n2 = mix(vec2(l.x / W * 0.55, ly * 0.9 - 0.35), n2, 0.6);
  seam = 1.0 - exp(min(sh, 0.0) / (0.05 * H));
  hh = H;
  return r1 < 0.82 ? dU / H : -9.0;
}

// Fair-weather cumulus: separate heaps on one flat base, spaced along the wind (a cell every 0.62
// screen heights, a few left empty), so any moment shows a few with clear sky between them. Only
// the nearest two cells can reach a point; where their heaps overlap they blend. Outputs as
// sky_heap(), with nrm completed toward the viewer.
float sky_heaps(vec2 p, float drift, float ringX, float t, out vec3 nrm, out float seam, out float ly, out float hh) {
  float u = (p.x + drift) / 0.62;
  float c = floor(u);
  vec2 na;
  vec2 nb;
  float sa;
  float sb;
  float la;
  float lb;
  float ha;
  float hb;
  float da = sky_heap(p, c, drift, ringX, t, na, sa, la, ha);
  float db = sky_heap(p, c + (fract(u) < 0.5 ? -1.0 : 1.0), drift, ringX, t, nb, sb, lb, hb);
  float w = smoothstep(-0.06, 0.06, da - db);
  vec2 n2 = mix(nb, na, w);
  n2 /= max(1.0, length(n2));
  nrm = vec3(n2, sqrt(max(1.0 - dot(n2, n2), 0.0)));
  seam = mix(sb, sa, w) * mix(0.6, 1.0, abs(2.0 * w - 1.0));
  ly = mix(lb, la, w);
  hh = mix(hb, ha, w);
  return max(da, db);
}

// Altocumulus: fields of small rounded cloudlets on a high deck seen in perspective (larger
// overhead, smaller and flatter toward the horizon), in loose rows across the wind, gathered in
// patches that drift with it: big and merging in a patch's core, small and scattered at its edges.
// lit: 0..1, the side of each cloudlet facing the sun.
float sky_alto(vec2 p, float t, vec2 Ld, float ringX, out float lit) {
  lit = 0.5;
  float band = smoothstep(0.56, 0.68, p.y) * (1.0 - smoothstep(0.90, 0.98, p.y));
  if (band < 0.01) return 0.0;
  float y = p.y - 0.2;
  float z = 0.32 / y;
  vec2 w = vec2(p.x * z + t * 0.0035, z);
  float pat = 0.65 * vnoise(w * vec2(2.0, 7.0) + vec2(3.0, 1.0)) + 0.35 * vnoise(w * vec2(5.0, 17.0) + 7.0);
  pat = smoothstep(0.4, 0.7, pat) * band * mix(0.3, 1.0, smoothstep(0.1, 0.6, abs(p.x - ringX)));
  if (pat < 0.01) return 0.0;
  vec2 q = w * vec2(32.0, 40.0);
  q.y += 0.6 * sin(q.x * 0.22 + z * 6.0);
  float n = 0.6 * vnoise(q) + 0.4 * vnoise(q * vec2(2.3, 1.9) + 5.0);
  n *= 0.82 + 0.18 * sin(q.y * 3.1416);
  // Probe toward the sun (in deck coordinates) for the lit side.
  vec2 lq = normalize(vec2(Ld.x * z * 32.0, -Ld.y * 12.8 / (y * y))) * 0.3;
  float n2 = (0.6 * vnoise(q + lq) + 0.4 * vnoise((q + lq) * vec2(2.3, 1.9) + 5.0)) * (0.82 + 0.18 * sin((q.y + lq.y) * 3.1416));
  lit = clamp(0.5 + (n - n2) * 4.0, 0.0, 1.0);
  // Edge width: about 1.2 sky texels; below a few texels per row the cloudlets merge into a soft
  // sheet of about the same cover.
  float rowPx = y * y * u_res.y / 12.8;
  float thr = mix(0.74, 0.5, pat);
  // (a soft, puffy edge: with a hard one the cloudlets read as flat cut-outs)
  float aa = 1.6 / rowPx + 0.2;
  float cov = smoothstep(thr - 0.07, thr - 0.07 + aa, n);
  return mix(smoothstep(thr - 0.25, thr + 0.25, n) * 0.6, cov, smoothstep(2.5, 5.0, rowPx)) * smoothstep(0.0, 0.25, pat);
}

// Cirrus (0..1): high streaks combed out along the wind, with fine fibres.
float cirrus(vec2 p, float t, float ringX) {
  if (p.y < 0.62) return 0.0;
  vec2 q = vec2(p.x * 0.9 - p.y * 0.5 + t * 0.003, p.y * 11.0 + p.x * 1.4);
  q.y += 1.2 * sky_n1(p.x * 1.3 + 7.0);
  float n = sky_fbm3(q);
  // Fibres along the wind, faded out before they get thinner than a few texels.
  n += (vnoise(vec2(q.x * 3.0, q.y * 4.5) + 3.0) - 0.5) * 0.2 * smoothstep(2.0, 5.0, u_res.y / 49.5);
  return smoothstep(0.48, 0.72, n) * smoothstep(0.64, 0.80, p.y) * (1.0 - smoothstep(0.92, 1.02, p.y))
       * mix(0.5, 1.0, smoothstep(0.08, 0.62, abs(p.x - ringX)));
}

// Stratus (0..1): long thin bands low over the horizon around sunrise and sunset. under: 1 on a
// band's lower edge, which the low sun lights from below.
float sky_stratus(vec2 p, float t, out float under) {
  under = 0.5;
  float band = smoothstep(0.34, 0.42, p.y) * (1.0 - smoothstep(0.48, 0.60, p.y));
  if (band < 0.01) return 0.0;
  vec2 q = vec2(p.x * 1.1 + t * 0.003, p.y * 12.0 + 1.4 * sky_n1(p.x * 1.1 + 3.0));
  // sky_fbm3 written out, so its first octave can be compared with a probe just below.
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  float v0 = vnoise(q);
  vec2 q2 = r * q * 2.03 + 11.7;
  float n = 0.5 * v0 + 0.25 * vnoise(q2) + 0.125 * vnoise(r * q2 * 2.03 + 11.7) + (vnoise(vec2(q.x * 4.0, q.y * 2.2) + 9.0) - 0.5) * 0.12;
  under = clamp(0.5 + (v0 - vnoise(q - vec2(0.0, 0.3))) * 2.0, 0.0, 1.0);
  float aa = 0.012 + 24.0 / u_res.y;
  return smoothstep(0.56, 0.56 + aa, n * (0.55 + 0.5 * band)) * band;
}

// Sun bloom: a hot halo hugging the disc (so its edge melts into the glare, which is what makes it
// read as the sun rather than a moon) and a softer corona. Soft, so it lives in this
// half-resolution pass (the crisp disc is drawn in the scene pass).
float sunBloom(vec2 p, vec2 sunP) {
  float d = length(p - sunP);
  return exp(-max(d - 0.026, 0.0) * 42.0) * 1.1 + exp(-d * 11.0) * 0.30 + exp(-d * 3.5) * 0.10;
}

// Sunlit sky for any sun elevation from blue hour to noon: four colour stops (horizon, low, high,
// zenith) keyed on the sun's height, blue hour -> sunrise / sunset -> golden hour -> day. Near the
// horizon crossing the stops split by side: molten on the sun's side, the pink belt of Venus over
// the blue earth shadow opposite. Dawn is paler and cooler than dusk. Then glow, sun, rays, clouds.
vec3 litSky(vec2 uv, vec2 p, vec2 sunP, float t, float ringX) {
  float e = u_sunElev;
  float dawn = clamp(u_dawn, 0.0, 1.0);
  float kS = smoothstep(-0.24, 0.03, e);
  float kG = smoothstep(0.10, 0.26, e);
  float kD = smoothstep(0.22, 0.50, e);
  float sx = exp(-abs(p.x - sunP.x) * 1.2);

  vec3 zen = mix(vec3(0.03, 0.045, 0.13), mix(vec3(0.10, 0.105, 0.30), vec3(0.085, 0.13, 0.33), dawn), kS);
  zen = mix(zen, u_c1 * 1.6 + 0.03, 0.22 * (1.0 - kG));
  zen = mix(zen, vec3(0.07, 0.19, 0.48), kG);
  zen = mix(zen, mix(vec3(0.055, 0.21, 0.56), u_a1 * 0.45, 0.08), kD);

  vec3 high = mix(vec3(0.05, 0.065, 0.19), mix(vec3(0.26, 0.17, 0.38), vec3(0.24, 0.22, 0.43), dawn), kS);
  high = mix(high, vec3(0.22, 0.37, 0.66), kG);
  high = mix(high, vec3(0.13, 0.36, 0.72), kD);

  vec3 midS = mix(vec3(0.17, 0.10, 0.20), mix(vec3(0.92, 0.42, 0.31), vec3(0.86, 0.52, 0.40), dawn), kS);
  vec3 midA = mix(vec3(0.07, 0.08, 0.20), mix(vec3(0.56, 0.29, 0.43), vec3(0.50, 0.37, 0.49), dawn), kS);
  vec3 mid = mix(midA, midS, sx);
  mid = mix(mid, mix(vec3(0.48, 0.58, 0.76), vec3(0.90, 0.74, 0.60), sx), kG);
  mid = mix(mid, vec3(0.30, 0.54, 0.84) + vec3(0.10, 0.07, 0.02) * sx, kD);

  vec3 lowS = mix(vec3(0.36, 0.14, 0.10), mix(vec3(1.30, 0.58, 0.22), vec3(1.15, 0.72, 0.40), dawn), kS);
  vec3 lowA = mix(vec3(0.08, 0.09, 0.20), mix(vec3(0.38, 0.32, 0.48), vec3(0.36, 0.36, 0.52), dawn), kS);
  vec3 low = mix(lowA, lowS, sx);
  low = mix(low, mix(vec3(0.62, 0.66, 0.78), vec3(1.15, 0.88, 0.58), sx), kG);
  low = mix(low, vec3(0.49, 0.70, 0.92) + vec3(0.10, 0.08, 0.03) * sx, kD);

  float h = clamp((uv.y - 0.20) / 0.80, 0.0, 1.0);
  vec3 col = mix(low, mid, smoothstep(0.0, 0.24, h));
  col = mix(col, high, smoothstep(0.18, 0.52, h));
  col = mix(col, zen, smoothstep(0.45, 1.0, h));

  // Glow round the sun: wide and hugging the horizon when it is low, a bright aureole by day.
  vec2 v = p - sunP;
  float d = length(v);
  vec3 glowC = mix(mix(vec3(1.0, 0.50, 0.20), vec3(1.0, 0.62, 0.34), dawn), vec3(1.0, 0.92, 0.78), kG);
  float tw = kS * (1.0 - kD);
  col += glowC * exp(-length(vec2(v.x, v.y * 2.2)) * 2.2) * 0.50 * tw;
  col += glowC * exp(-d * 7.0) * 0.30 * tw;
  col += vec3(1.0, 0.95, 0.86) * (exp(-d * 2.6) * 0.18 + exp(-d * 9.0) * 0.22) * kD;
  col += mix(glowC, vec3(1.0, 0.96, 0.90), kD) * sunBloom(p, sunP) * smoothstep(-0.06, 0.02, e);
  // Corona: faint streaks of glare that turn slowly round a high sun.
  float sa = atan(v.y, v.x);
  float st = 0.5 + 0.3 * sin(sa * 7.0 + t * 0.02) + 0.2 * sin(sa * 17.0 - t * 0.03 + 1.7);
  col += vec3(1.0, 0.97, 0.92) * st * st * st * exp(-d * 9.0) * 0.07 * kD;

  // Crepuscular rays: broad, faint beams of light and shadow fanning up from a low sun (or one just
  // below the horizon) through gaps in the cloud.
  if (tw > 0.01) {
    float ra = atan(v.x, v.y);
    float rr = 0.65 * sky_n1(ra * 4.0 + t * 0.003 + 2.0) + 0.35 * sky_n1(ra * 9.0 - t * 0.005 + 9.0);
    col *= 1.0 + (smoothstep(0.25, 0.75, rr) - 0.5) * exp(-d * 1.3) * smoothstep(0.04, 0.3, d) * smoothstep(-0.02, 0.15, v.y) * tw * smoothstep(-0.22, 0.0, e) * 0.22;
  }

  // Light on the clouds: white by day; with a low sun gold toward it and rose away from it. Once it
  // has set the high clouds keep its colour longest while the low ones go to dusky silhouettes.
  vec3 lowSun = mix(mix(vec3(0.95, 0.42, 0.50), vec3(0.95, 0.58, 0.66), dawn), mix(vec3(1.35, 0.62, 0.28), vec3(1.30, 0.82, 0.50), dawn), sx);
  vec3 dayLit = mix(vec3(1.15, 0.92, 0.72), vec3(1.04, 1.02, 0.98), kD);
  vec3 loLit = mix(mix(vec3(0.09, 0.07, 0.17), lowSun, smoothstep(-0.16, 0.02, e)), dayLit, kG);
  vec3 hiLit = mix(mix(vec3(0.09, 0.07, 0.17), lowSun, smoothstep(-0.30, -0.04, e)), dayLit, kG);
  vec3 shade = mix(vec3(0.035, 0.04, 0.10), mix(vec3(0.20, 0.13, 0.28), vec3(0.22, 0.20, 0.36), dawn), kS);
  shade = mix(shade, mix(col, vec3(0.62, 0.68, 0.82), 0.55), kG);
  vec2 Ld = normalize(-v + 1e-4);
  float clear = 1.0;

  // Cirrus: white veils by day; around sunrise / sunset they catch the light first and keep it
  // longest, rose and gold against the deepening blue.
  float ci = cirrus(p, t, ringX) * smoothstep(0.03, 0.09, d);
  if (ci > 0.001) {
    vec3 ciC = mix(mix(vec3(1.0, 0.55, 0.50), vec3(1.0, 0.70, 0.62), dawn) * (0.25 + 0.75 * smoothstep(-0.2, 0.0, e)), vec3(0.95, 0.97, 1.0), kG);
    float a = ci * mix(0.35, 0.28, kD);
    col = mix(col, ciC, a);
    clear *= 1.0 - a;
  }

  // Altocumulus: a soft mackerel sky by day; at sunrise and sunset lit from the side and below,
  // rose and gold against the blue.
  float aLit;
  float al = sky_alto(p, t, Ld, ringX, aLit) * smoothstep(0.03, 0.09, d);
  if (al > 0.001) {
    float a = al * mix(0.66, 0.5, kD);
    // (Thin cloud close to the sun glows with the light it scatters forward.)
    col = mix(col, mix(mix(shade, hiLit, 0.35), hiLit * 1.08, aLit) + glowC * exp(-d * 9.0) * 1.2, a);
    clear *= 1.0 - a * 0.6;
  }

  // Cumulus: rounded billows with crisp cauliflower edges over flat, shaded bases; thinner as the
  // sun goes down. Each billow is lit on the side facing the sun (the upper side by day; the flank
  // and underside when the sun is low), with soft creases where billows overlap and a silver lining
  // on the thin fringe when the sun is close behind.
  float cuAmt = mix(0.85, 0.97, smoothstep(0.0, 0.25, e));
  if (p.y > 0.44 && p.y < 0.98) {
    float drift = t * 0.004;
    vec3 nrm;
    float seam;
    float ly;
    float hh;
    float sd = sky_heaps(p, drift, ringX, t, nrm, seam, ly, hh);
    if (sd > -0.3) {
      // Fine lumps on the outline, boiling slowly upward.
      float n = fbm(vec2((p.x + drift) * 18.0, (p.y - t * 0.0015) * 20.0));
      float dens = sd + (n - 0.5) * mix(0.18, 0.4, smoothstep(0.0, 0.3, ly)) * (1.0 - 0.9 * smoothstep(0.02, 0.14, sd));
      // (Behind the timer's digits the heap thins to a veil, so they stay easy to read.)
      float ringCalm = smoothstep(0.14, 0.46, length(vec2(p.x - ringX, (p.y - u_ring.y) * 1.15)));
      float a = smoothstep(0.0, max(0.02, 1.5 / (u_res.y * hh)), dens) * mix(0.8, 1.0, smoothstep(0.0, 0.12, dens)) * cuAmt * mix(0.12, 1.0, ringCalm);
      if (a > 0.001) {
        vec3 L = normalize(vec3(Ld, 0.5));
        float nl = dot(nrm, L) + (n - 0.5) * 0.6;
        float lit = smoothstep(-0.25, 0.55, nl);
        // Sunlit caps a little brighter than the rest of the lit side.
        vec3 c = mix(shade, loLit * (1.0 + 0.25 * smoothstep(0.5, 0.9, nl) * kG), lit);
        c *= mix(0.8, 1.0, smoothstep(0.0, 0.5, ly)) * mix(0.8, 1.0, seam);
        c += loLit * (1.0 - smoothstep(0.0, 0.2, dens)) * exp(-d * 6.0) * 0.9;
        col = mix(col, c, a);
        clear *= 1.0 - a;
      }
    }
  }

  // Stratus low over the horizon around sunrise and sunset, lit from below near the sun.
  if (tw > 0.01) {
    float under;
    float sr = sky_stratus(p, t, under) * tw * 0.85;
    if (sr > 0.001) {
      col = mix(col, mix(shade, loLit * 1.1, under * (0.4 + 0.6 * sx)), sr);
      clear *= 1.0 - sr;
    }
  }
  sky_cover = 1.0 - clear;
  return col;
}
#endif

// The soft sky at screen uv (0..1, y up), for the current time of day. Rendered at reduced
// resolution; stars and the sun disc are added at full resolution in the scene pass (TEX_SKY).
// Built with SKY_NIGHT and / or SKY_LIT (see buildSkyShader): with both, the sunlit sky takes over
// from the night sky through blue hour; with one, that half alone (the runtime blends the two).
vec3 skyColor(vec2 uv) {
  float aspect = u_res.x / u_res.y;
  vec2 par = (u_mouse - 0.5) * 0.03;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y) + par;
  vec2 sunP = vec2((u_sun.x - 0.5) * aspect, u_sun.y) + par;
  float ringX = (u_ring.x - 0.5) * aspect;
  float t = u_time;
  float bright = 0.55 + 0.55 * clamp(u_energy, 0.0, 1.0);
  sky_cover = 0.0;
  vec3 col = vec3(0.0);
#if defined(SKY_NIGHT) && defined(SKY_LIT)
  float lw = smoothstep(-0.36, -0.06, u_sunElev);
  if (lw < 0.999) col = nightSky(uv, p, t, bright, ringX);
  if (lw > 0.001) col = mix(col, litSky(uv, p, sunP, t, ringX), lw);
  sky_cover *= lw;
#elif defined(SKY_NIGHT)
  col = nightSky(uv, p, t, bright, ringX);
#else
  col = litSky(uv, p, sunP, t, ringX);
#endif
  return col;
}
`;

// Sky pass output: rgb sqrt-encoded (col / 2) so an 8-bit texture keeps dark-sky precision and
// highlights up to 2.0 survive; alpha = the clear-sky fraction (1 - cloud cover). TEX_SKY decodes
// both for the scene pass.
const SKY_MAIN = `
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec3 c = skyColor(uv);
  gl_FragColor = vec4(sqrt(clamp(c * 0.5, 0.0, 1.0)), 1.0 - clamp(sky_cover, 0.0, 1.0));
}
`;

const TEX_SKY = `
uniform sampler2D u_skyTex;

// Star colour by temperature (h 0..1): a few blue-white, most near white, some yellow and orange.
vec3 sky_starTint(float h) {
  vec3 c = mix(vec3(0.70, 0.80, 1.0), vec3(0.93, 0.96, 1.0), smoothstep(0.02, 0.22, h));
  c = mix(c, vec3(1.0, 0.93, 0.80), smoothstep(0.55, 0.80, h));
  return mix(c, vec3(1.0, 0.72, 0.50), smoothstep(0.86, 0.99, h));
}

// Star field, drawn at full resolution so stars stay pin-sharp. Two layers of jittered cells hold the
// ordinary stars: they gather in loose drifts and thin out in voids, range from barely there to
// fairly bright, and are mostly white with some blue and orange. A sparse third layer holds the few
// bright ones, each alone near the middle of its cell so its soft glow (and, on the brightest, a
// faint diffraction cross) stays inside it. Point-like (~1 px gaussian), with a slow, shallow
// twinkle that is a little stronger low in the sky. Now and then a shooting star or a satellite.
vec3 stars(vec2 uv, float aspect, float t) {
  vec3 acc = vec3(0.0);
  vec2 sp = vec2(uv.x * aspect, uv.y);
  float sig = max(0.7 / u_res.y, 0.0010);
  float lowTw = 1.0 - smoothstep(0.25, 0.7, uv.y);
  for (int layer = 0; layer < 2; layer++) {
    float fl = float(layer);
    float cells = 46.0 + fl * 38.0;
    vec2 g = sp * cells + fl * 31.7;
    vec2 id = floor(g);
    float h = hash21(id);
    if (h > 0.85) {
      float drift = smoothstep(0.25, 0.75, vnoise((id - fl * 31.7) / cells * 2.6 + 5.0));
      if (h > 0.965 - 0.10 * drift - fl * 0.015) {
        vec2 off = (hash22(id) - 0.5) * 0.6;
        float d = length(fract(g) - 0.5 - off) / cells;
        float m = hash21(id + 1.7);
        float mag = 0.16 + 1.35 * m * m * m * (1.0 - 0.3 * fl);
        float tw = 1.0 - (0.28 + 0.14 * lowTw) * (0.5 + 0.5 * sin(t * (0.5 + 1.5 * hash21(id + 9.7)) + h * 40.0));
        float s = exp(-d * d / (sig * sig)) + exp(-d / (sig * 2.2)) * 0.10 * smoothstep(0.55, 1.0, m);
        acc += sky_starTint(hash21(id + 5.5)) * s * mag * tw;
      }
    }
  }
  // The bright few.
  vec2 g = sp * 6.0 + vec2(3.7, 1.3);
  vec2 id = floor(g);
  float h = hash21(id + 0.71);
  if (h > 0.72) {
    vec2 d = (fract(g) - 0.5 - (hash22(id + 2.3) - 0.5) * 0.44) / 6.0;
    float r2 = dot(d, d);
    float r = sqrt(r2);
    float m = (h - 0.72) / 0.28;
    float tw = 1.0 - (0.2 + 0.15 * lowTw) * (0.5 + 0.5 * sin(t * (0.6 + 0.9 * hash21(id + 9.1)) + h * 50.0));
    float s = exp(-r2 / (sig * sig * 1.4)) * 1.4 + exp(-r / (sig * 2.6)) * 0.22 + exp(-r / (sig * 9.0)) * 0.05;
    float L = sig * (3.0 + 6.0 * m) * tw;
    float cr = exp(-d.y * d.y / (sig * sig * 0.5)) * exp(-abs(d.x) / L) + exp(-d.x * d.x / (sig * sig * 0.5)) * exp(-abs(d.y) / L);
    s += cr * 0.3 * smoothstep(0.7, 0.95, m);
    acc += sky_starTint(fract(h * 7.31)) * s * (0.45 + m) * tw;
  }
  // (Shooting stars and satellites only cross the upper sky.)
  if (uv.y < 0.6) return acc;
  // A shooting star now and then: in about two of every three 50-second stretches of animation
  // time, one short streak with a fading tail, high in the sky and heading away from the timer.
  float slot = floor(t / 50.0);
  float k = (t - slot * 50.0 - 5.0 - 38.0 * hash11(slot * 0.731 + 0.19)) / (0.9 + 0.5 * hash11(slot * 1.37 + 5.1));
  if (k > 0.0 && k < 1.0 && hash11(slot * 3.91 + 1.7) < 0.65) {
    float sd = hash11(slot * 2.33 + 0.4) < 0.5 ? -1.0 : 1.0;
    vec2 a = vec2(aspect * 0.5 + sd * (0.24 + 0.36 * hash11(slot * 5.7 + 2.0)) * min(aspect, 1.0), 0.80 + 0.12 * hash11(slot * 6.1 + 3.3));
    vec2 dir = normalize(vec2(sd * (1.2 + 1.3 * hash11(slot * 8.3 + 0.9)), -1.0));
    vec2 hv = sp - a - dir * 0.24 * k;
    float tl = 0.09 * (0.4 + 0.6 * k);
    float al = clamp(dot(hv, -dir), 0.0, tl);
    float ac = length(hv + dir * al);
    float tail = 1.0 - al / tl;
    acc += vec3(0.85, 0.92, 1.0) * exp(-ac * ac / (sig * sig * 1.2)) * tail * tail * sin(3.14159 * k) * 1.6;
  }
  // Now and then a satellite: a faint, steady point gliding across the upper sky for a minute or so,
  // fading in and out as it leaves and enters the earth's shadow.
  float ss = floor(t / 170.0);
  float sk = (t - ss * 170.0 - 15.0 - 70.0 * hash11(ss * 4.7 + 0.3)) / 75.0;
  if (sk > 0.0 && sk < 1.0 && hash11(ss * 9.1 + 2.2) < 0.6) {
    float sw = hash11(ss * 1.9 + 0.6) < 0.5 ? -1.0 : 1.0;
    vec2 sat = mix(vec2(aspect * 0.5 - sw * aspect * 0.62, 0.76 + 0.14 * hash11(ss * 2.7 + 1.0)),
                   vec2(aspect * 0.5 + sw * aspect * 0.62, 0.80 + 0.14 * hash11(ss * 3.3 + 4.0)), sk);
    vec2 sv = sp - sat;
    acc += vec3(0.95, 0.97, 1.0) * exp(-dot(sv, sv) / (sig * sig)) * 0.6 * smoothstep(0.0, 0.12, sk) * (1.0 - smoothstep(0.82, 1.0, sk));
  }
  return acc;
}

// The sun disc (full resolution, so terrain drawn over the sky cuts it cleanly): colour x coverage.
// Hotter than its own glare, so composited with max() its edge melts into the bloom. A little
// limb darkening (the rim dimmer and warmer), and a low sun reddens toward its lower edge.
vec3 sunDisc(vec2 uv, float aspect) {
  if (u_sunElev < -0.06) return vec3(0.0);
  vec2 d = vec2((uv.x - u_sun.x) * aspect, uv.y - u_sun.y);
  float r = 0.026;
  float aa = 1.2 / u_res.y;
  float l = length(d);
  float disc = smoothstep(r + aa, r - aa, l);
  float g = clamp(u_golden, 0.0, 1.0);
  vec3 c = mix(vec3(1.0, 0.98, 0.94) * 3.0, vec3(1.0, 0.74, 0.46) * 2.8, g);
  c *= mix(vec3(1.0, 0.86, 0.70), vec3(1.0), 0.45 + 0.55 * sqrt(max(1.0 - l * l / (r * r), 0.0)));
  c *= mix(vec3(1.0), vec3(1.0, 0.80, 0.62), g * clamp(0.5 - 0.5 * d.y / r, 0.0, 1.0) * 0.6);
  return c * disc * smoothstep(-0.06, 0.02, u_sunElev);
}

// The sky pass plus stars and sun, at any screen uv (scenes also use it for mirrored reflections).
// The pass's alpha is the clear-sky fraction, so stars and the sun disc hide behind its clouds.
vec3 skyColor(vec2 uv) {
  vec4 tx = texture2D(u_skyTex, clamp(uv, 0.0, 1.0));
  vec3 col = 2.0 * tx.rgb * tx.rgb;
  float aspect = u_res.x / u_res.y;
  vec2 par = (u_mouse - 0.5) * 0.03;
  float energy = clamp(u_energy, 0.0, 1.0);
  float sv = (1.0 - smoothstep(0.0, 0.35, u_day + u_golden * 0.4)) * smoothstep(0.12, 0.65, uv.y) * tx.a;
  if (sv > 0.001) col += stars(uv + par * 0.4, aspect, u_time) * sv * (0.65 + 0.35 * energy);
  col = max(col, sunDisc(uv, aspect) * tx.a);
  return col;
}
`;

// Shared finish for everything drawn to the screen: readability shade behind the timer, the
// completion pulse, vignette, tone map, dither.
const POST = `
vec3 fx_post(vec3 col, vec2 uv) {
  float aspect = u_res.x / u_res.y;

  // Daylight readability: behind the timer, bright values are eased down (a local highlight
  // compression over a wide, soft area) so white digits stay legible; mid and dark values are left
  // alone, so it never reads as a dark smudge.
  vec2 rc = vec2((uv.x - u_ring.x) * aspect, uv.y - u_ring.y);
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= 1.0 - exp(-dot(rc, rc) / 0.06) * smoothstep(0.22, 0.9, lum) * 0.24 * clamp(u_day + u_golden * 0.3, 0.0, 1.0);

  // Completion shockwave from the timer ring.
  if (u_pulse > 0.001) {
    vec2 cp = vec2((uv.x - u_center.x) * aspect, uv.y - u_center.y);
    float rad = (1.0 - u_pulse) * 1.35;
    float ring = exp(-pow((length(cp) - rad) / 0.075, 2.0));
    col += mix(u_a0, u_a1, 0.5) * ring * u_pulse * 0.55;
    col += u_a2 * exp(-length(cp) * 3.0) * u_pulse * u_pulse * 0.12;
  }

  // Light radial vignette (the page adds its own CSS vignette on top).
  vec2 vp = uv - 0.5;
  vp.x *= 0.9;
  col *= 1.0 - smoothstep(0.42, 1.0, length(vp)) * 0.38;

  // Gentle filmic tone mapping, then dither to kill banding.
  col = 1.0 - exp(-max(col, 0.0) * 1.35);
  col = pow(col, vec3(0.96));
  float dn = hash21(gl_FragCoord.xy + fract(u_time) * 91.7) + hash21(gl_FragCoord.yx * 1.31 + 7.7);
  col += (dn - 1.0) / 255.0 * 1.5;
  return max(col, 0.0);
}
`;

const SCENE_MAIN = `
uniform float u_alpha;

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  gl_FragColor = vec4(fx_post(sceneColor(uv, skyColor(uv)), uv), u_alpha);
}
`;

/**
 * Pass 1: the sky into an offscreen texture.
 * @param {'night'|'lit'} [part] one half of the sky as its own program (two small programs compile
 *   much faster on D3D than one big one; the runtime draws whichever the sun's height needs and
 *   blends them through blue hour). Omitted: both halves in one program.
 */
export function buildSkyShader(part) {
  const defs = (part === 'lit' ? '' : '#define SKY_NIGHT\n') + (part === 'night' ? '' : '#define SKY_LIT\n');
  return HEADER + defs + NOISE + SKY + SKY_MAIN;
}

/** Weight of the sunlit sky over the night sky for a sun elevation (as in the sky shader). */
export function skyLitWeight(sunElev) {
  const k = Math.min(1, Math.max(0, (sunElev + 0.36) / 0.3));
  return k * k * (3 - 2 * k);
}

/** The frame program's scene when there is no scenery: just the sky. */
export const SKY_ONLY_GLSL = 'vec3 sceneColor(vec2 uv, vec3 sky) { return sky; }\n';

/**
 * Pass 2: the frame program: a scene over the sky texture, plus post.
 * @param {string} sceneGlsl must define `vec3 sceneColor(vec2 uv, vec3 sky)`
 */
export function buildSceneShader(sceneGlsl) {
  return HEADER + NOISE + TEX_SKY + sceneGlsl + POST + SCENE_MAIN;
}

/**
 * A program for sprites drawn over the finished frame (paint/engine.js): the shared uniforms,
 * noise, the sky texture and the post, around the given lighting and main().
 */
export function buildSpriteShader(lightGlsl, mainGlsl) {
  return `${HEADER}${NOISE}uniform sampler2D u_skyTex;
${lightGlsl}${POST}${mainGlsl}`;
}
