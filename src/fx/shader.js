// Shader assembly. Rendering is two passes so every program stays small enough to compile quickly
// (Windows D3D compiles of one giant shader took up to a minute):
//   1. SKY program: the living sky for the time of day (night sky with aurora and nebula; a sunlit
//      sky keyed on sun elevation from blue hour through sunrise / sunset to noon, with glow, cirrus
//      and clouds) -> an offscreen texture at half resolution (sqrt-encoded, see SKY_MAIN).
//   2. SCENE program (one per theme): reads the sky texture through skyColor() (which adds the
//      full-resolution stars and sun disc), paints the nature scene over it, then applies the
//      shared post (readability shade behind the timer, pulse ring, vignette, tone map, dither).
// Scenes live in ./scenes/*.js.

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
// 1D value noise (aurora hems and rays).
float sky_n1(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash11(i), hash11(i + 1.0), f);
}

// fbm() with its last octave dropped (cheaper, for warps and lighting probes); 0..0.875.
float sky_fbm3(vec2 p) {
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  float v = 0.5 * vnoise(p);
  p = r * p * 2.03 + 11.7;
  v += 0.25 * vnoise(p);
  p = r * p * 2.03 + 11.7;
  return v + 0.125 * vnoise(p);
}

// fbm(), also returning its first three octaves (lo) to compare against a sky_fbm3() probe.
float sky_fbm(vec2 p, out float lo) {
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  lo = sky_fbm3(p);
  p = r * (r * (r * p * 2.03 + 11.7) * 2.03 + 11.7) * 2.03 + 11.7;
  return lo + 0.0625 * vnoise(p);
}

// Aurora hem offset at s: a slow swell plus two octaves of meander, about -0.9..0.9.
float aurHem(float s, float t, float seed) {
  return 0.45 * sin(s * 1.9 + t * 0.013 + seed * 4.0) + 0.6 * sky_n1(s + t * 0.011) + 0.3 * sky_n1(s * 2.6 - t * 0.017 + seed) - 0.45;
}

// One aurora curtain seen from below: a luminous ribbon whose bright lower hem sweeps and folds
// across the sky, with rays rising from it and fading upward. Where the ribbon folds, the sheet is
// seen edge-on and glows brighter. hgt: 0 at the hem .. 1 high in the rays.
float curtain(vec2 p, float seed, float t, float base, float amp, float rayH, float rayF, out float hgt) {
  float s = p.x * 1.2 + seed * 7.3;
  float y0 = base + amp * aurHem(s, t, seed);
  float y1 = base + amp * aurHem(s + 0.04, t, seed);
  float fold = smoothstep(0.08, 0.35, abs(y1 - y0) / 0.05);
  float d = p.y - y0;
  // Rays of uneven brightness and length, drifting slowly along the curtain.
  float xr = p.x * rayF + seed * 3.1;
  float ray = smoothstep(0.2, 0.9, 0.6 * sky_n1(xr + t * 0.04) + 0.4 * sky_n1(xr * 2.3 - t * 0.07 + 7.0));
  float h = rayH * (0.45 + 0.55 * sky_n1(xr * 0.37 + seed * 5.0) + 0.6 * ray * ray);
  hgt = clamp(d / (rayH * 2.5), 0.0, 1.0);
  // Bright stretches and dim gaps along the curtain, so it reads as a ribbon of light with ends.
  float lum = smoothstep(0.3, 0.8, sky_n1(p.x * 1.1 + seed * 11.0 - t * 0.018)) * (0.4 + 0.6 * sky_n1(p.x * 2.3 - seed * 5.0 + t * 0.021));
  // Brightest along the hem, with fainter rays reaching high above it. The hem is crisp where the
  // curtain is bright and diffuse where it is dim, with a little light scattered below it, so a dim
  // stretch never reads as a dark hill against a lit sky.
  float a = max(d, 0.0);
  float body = smoothstep(-0.018 - 0.06 * (1.0 - lum), 0.0, d) * (exp(-a / h) * (0.3 + 0.7 * ray) + exp(-a / (h * 3.0)) * ray * 0.12);
  body += exp(-d * d / 0.00015) * (0.2 + 0.25 * ray) * lum + exp(-abs(d) / 0.03) * 0.08;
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
    vec3 aur = mix(hem, u_a2, smoothstep(0.1, 0.85, hA)) * cA;
    aur += mix(mix(u_a0, u_a1, 1.0 - hue), u_a2, hB * 0.6) * cB * 0.5;
    aur += mix(u_a0, u_a1, 0.5) * exp(-pow((p.y - 0.68) / 0.16, 2.0)) * 0.05;
    // Quieter behind the timer; fades out toward the horizon.
    float calm = 0.5 + 0.5 * smoothstep(0.1, 0.42, length(vec2(p.x - ringX, (p.y - u_ring.y) * 1.3)));
    col += aur * 1.6 * aurAmt * calm * smoothstep(0.2, 0.5, uv.y);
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

// Clouds shared by day and twilight: coverage 0..1. deck 0 = soft cumulus heaps by day .. 1 = long
// stratus decks around sunrise / sunset. lit: 1 on the side facing the sun (tops by day, undersides
// when the sun is low); core: thick interior. Thinner behind the timer, so the centre stays calm.
float skyClouds(vec2 p, float t, vec2 sunP, float deck, float ringX, out float lit, out float core) {
  lit = 0.0;
  core = 0.0;
  float band = smoothstep(0.40, 0.50, p.y) * (1.0 - smoothstep(0.80, 0.96, p.y));
  float amt = band * mix(0.5, 1.0, smoothstep(0.08, 0.62, abs(p.x - ringX)));
  amt *= 0.5 + 0.5 * smoothstep(0.04, 0.22, length(p - sunP));
  if (amt < 0.02) return 0.0;
  vec2 q = vec2(p.x * mix(1.5, 0.55, deck) + t * 0.005, p.y * mix(3.0, 7.5, deck));
  float w = sky_fbm3(q * 0.6 + vec2(3.0, 7.0)) - 0.44;
  q += vec2(1.6, 0.6) * w;
  float c3;
  float c = sky_fbm(q, c3);
  float c2 = sky_fbm3(q + normalize(sunP - p + 1e-4) * vec2(0.06, 0.10));
  // Day cumulus share a (gently varying) flat base and thin out upward into rounded heads, shaded
  // blue-grey underneath.
  float yb = 0.52 + 0.04 * sky_n1(p.x * 1.7 + 4.0);
  float prof = 0.16 * (1.0 - smoothstep(yb, yb + 0.32, p.y)) - 0.4 * smoothstep(yb + 0.02, yb - 0.03, p.y);
  // Decks break up into rows of small cloudlets.
  float cells = deck > 0.01 ? vnoise(vec2(p.x * 13.0 - t * 0.01, p.y * 30.0) + w * 3.0) - 0.5 : 0.0;
  float dens = c + prof * (1.0 - deck) + cells * 0.17 * deck - (1.0 - amt) * 0.25;
  lit = clamp(0.5 + (c3 - c2) * 7.0, 0.0, 1.0);
  lit = mix(clamp(lit * 0.7 + 0.45 * smoothstep(yb, yb + 0.16, p.y), 0.0, 1.0), lit, deck);
  core = smoothstep(0.55, 0.75, dens);
  return smoothstep(0.46, mix(0.58, 0.62, deck), dens);
}

// High cirrus (0..1): faint wisps combed out along the wind near the top of the sky.
float cirrus(vec2 p, float t, float ringX) {
  if (p.y < 0.62) return 0.0;
  vec2 q = vec2(p.x * 0.9 - p.y * 0.5 + t * 0.003, p.y * 11.0 + p.x * 1.4);
  float n = sky_fbm3(q + vec2(0.0, 1.2 * sky_n1(p.x * 1.3 + 7.0)));
  return smoothstep(0.48, 0.72, n) * smoothstep(0.64, 0.80, p.y) * (1.0 - smoothstep(0.92, 1.02, p.y))
       * mix(0.5, 1.0, smoothstep(0.08, 0.62, abs(p.x - ringX)));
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
// the blue earth shadow opposite. Dawn is paler and cooler than dusk. Then glow, sun and clouds.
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
  float d = length(p - sunP);
  vec3 glowC = mix(mix(vec3(1.0, 0.50, 0.20), vec3(1.0, 0.62, 0.34), dawn), vec3(1.0, 0.92, 0.78), kG);
  float tw = kS * (1.0 - kD);
  col += glowC * exp(-length(vec2(p.x - sunP.x, (p.y - sunP.y) * 2.2)) * 2.2) * 0.50 * tw;
  col += glowC * exp(-d * 7.0) * 0.30 * kS * (1.0 - kD);
  col += vec3(1.0, 0.95, 0.86) * (exp(-d * 2.6) * 0.18 + exp(-d * 9.0) * 0.22) * kD;
  col += mix(glowC, vec3(1.0, 0.96, 0.90), kD) * sunBloom(p, sunP) * smoothstep(-0.06, 0.02, e);

  // Cirrus: white veils by day; around sunrise / sunset they catch the light first and keep it
  // longest, rose and gold against the deepening blue.
  float ci = cirrus(p, t, ringX);
  if (ci > 0.001) {
    vec3 ciC = mix(mix(vec3(1.0, 0.55, 0.50), vec3(1.0, 0.70, 0.62), dawn) * (0.25 + 0.75 * smoothstep(-0.2, 0.0, e)), vec3(0.95, 0.97, 1.0), kG);
    col = mix(col, ciC, ci * mix(0.35, 0.28, kD));
  }

  // Clouds: white heaps with blue-grey shade by day; at sunrise / sunset decks lit from below,
  // molten near the sun and rose further off, going to dark silhouettes once the sun is down.
  float lit;
  float core;
  float cov = skyClouds(p, t, sunP, 1.0 - kD, ringX, lit, core);
  if (cov > 0.001) {
    vec3 twLit = mix(mix(vec3(0.95, 0.42, 0.50), vec3(0.95, 0.58, 0.66), dawn), mix(vec3(1.35, 0.62, 0.28), vec3(1.30, 0.82, 0.50), dawn), sx);
    twLit = mix(vec3(0.09, 0.07, 0.17), twLit, smoothstep(-0.16, 0.02, e));
    vec3 twShade = mix(vec3(0.035, 0.04, 0.10), mix(vec3(0.20, 0.13, 0.28), vec3(0.22, 0.20, 0.36), dawn), kS);
    vec3 cLit = mix(twLit, mix(vec3(1.15, 0.92, 0.72), vec3(1.04, 1.02, 0.98), kD), kG);
    vec3 cShade = mix(twShade, mix(col, vec3(0.62, 0.68, 0.82), 0.55), kG);
    vec3 cloud = mix(cShade, cLit, lit * (1.0 - 0.3 * core));
    cloud += glowC * exp(-d * 5.0) * (1.0 - core) * 0.5;
    col = mix(col, cloud, cov * mix(0.85, 0.95, kD));
  }
  return col;
}

// The soft sky at screen uv (0..1, y up), for the current time of day. Rendered at reduced
// resolution; stars and the sun disc are added at full resolution in the scene pass (TEX_SKY).
vec3 skyColor(vec2 uv) {
  float aspect = u_res.x / u_res.y;
  vec2 par = (u_mouse - 0.5) * 0.03;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y) + par;
  vec2 sunP = vec2((u_sun.x - 0.5) * aspect, u_sun.y) + par;
  float ringX = (u_ring.x - 0.5) * aspect;
  float t = u_time;
  float bright = 0.55 + 0.55 * clamp(u_energy, 0.0, 1.0);
  // The sunlit sky takes over from the night sky through blue hour.
  float lw = smoothstep(-0.36, -0.06, u_sunElev);

  vec3 col = vec3(0.0);
  if (lw < 0.999) col = nightSky(uv, p, t, bright, ringX);
  if (lw > 0.001) col = mix(col, litSky(uv, p, sunP, t, ringX), lw);
  return col;
}
`;

// Sky pass output: sqrt-encoded (col / 2) so an 8-bit texture keeps dark-sky precision and
// highlights up to 2.0 survive. TEX_SKY decodes it for the scene pass.
const SKY_MAIN = `
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  gl_FragColor = vec4(sqrt(clamp(skyColor(uv) * 0.5, 0.0, 1.0)), 1.0);
}
`;

const TEX_SKY = `
uniform sampler2D u_skyTex;

// Star field, drawn at full resolution so stars stay pin-sharp. Two layers of jittered cells; stars
// gather in loose drifts and thin out in voids, most are faint and a few bright ones carry a small
// glow. Point-like (~1 px gaussian), with a slow, shallow twinkle.
vec3 stars(vec2 uv, float aspect, float t) {
  vec3 acc = vec3(0.0);
  vec2 sp = vec2(uv.x * aspect, uv.y);
  float sig = max(0.7 / u_res.y, 0.0010);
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
        float mag = 0.22 + 1.5 * m * m * m;
        float tw = 0.86 + 0.14 * sin(t * (0.5 + 1.5 * hash21(id + 9.7)) + h * 40.0);
        float s = exp(-d * d / (sig * sig)) + exp(-d / (sig * 2.2)) * 0.10 * smoothstep(0.55, 1.0, m);
        vec3 tint = mix(vec3(0.80, 0.88, 1.0), vec3(1.0, 0.90, 0.80), hash21(id + 5.5));
        acc += tint * s * mag * tw;
      }
    }
  }
  return acc;
}

// The sun disc (full resolution, so terrain drawn over the sky cuts it cleanly): colour x coverage.
// Hotter than its own glare, so composited with max() its edge melts into the bloom.
vec3 sunDisc(vec2 uv, float aspect) {
  if (u_sunElev < -0.06) return vec3(0.0);
  vec2 d = vec2((uv.x - u_sun.x) * aspect, uv.y - u_sun.y);
  float r = 0.026;
  float aa = 1.2 / u_res.y;
  float disc = smoothstep(r + aa, r - aa, length(d));
  vec3 c = mix(vec3(1.0, 0.98, 0.94) * 3.0, vec3(1.0, 0.74, 0.46) * 2.8, clamp(u_golden, 0.0, 1.0));
  return c * disc * smoothstep(-0.06, 0.02, u_sunElev);
}

// The sky pass plus stars and sun, at any screen uv (scenes also use it for mirrored reflections).
vec3 skyColor(vec2 uv) {
  vec3 v = texture2D(u_skyTex, clamp(uv, 0.0, 1.0)).rgb;
  vec3 col = 2.0 * v * v;
  float aspect = u_res.x / u_res.y;
  vec2 par = (u_mouse - 0.5) * 0.03;
  float energy = clamp(u_energy, 0.0, 1.0);
  float starVis = 1.0 - smoothstep(0.0, 0.35, u_day + u_golden * 0.4);
  if (starVis > 0.001) col += stars(uv + par * 0.4, aspect, u_time) * smoothstep(0.12, 0.65, uv.y) * (0.65 + 0.35 * energy) * starVis;
  col = max(col, sunDisc(uv, aspect));
  return col;
}
`;

const SCENE_MAIN = `
uniform float u_alpha;

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float aspect = u_res.x / u_res.y;
  float t = u_time;

  vec3 col = sceneColor(uv, skyColor(uv));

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
  float dn = hash21(gl_FragCoord.xy + fract(t) * 91.7) + hash21(gl_FragCoord.yx * 1.31 + 7.7);
  col += (dn - 1.0) / 255.0 * 1.5;

  gl_FragColor = vec4(max(col, 0.0), u_alpha);
}
`;

/** Pass 1: the sky into an offscreen texture. */
export function buildSkyShader() {
  return HEADER + NOISE + SKY + SKY_MAIN;
}

/**
 * Pass 2: one scene over the sky texture, plus post.
 * @param {string} sceneGlsl helpers + one scene + `vec3 sceneColor(vec2 uv, vec3 sky)`
 */
export function buildSceneShader(sceneGlsl) {
  return HEADER + NOISE + TEX_SKY + sceneGlsl + SCENE_MAIN;
}
