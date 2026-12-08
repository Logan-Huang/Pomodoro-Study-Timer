// Scene: Alpine lake (theme: aurora). Northern lights over a snowy alpine lake, lit for the time of day.
// Layers far -> near: a snow massif in two ranks (a taller range deep in haze behind a crisp front
// range; the front faces carry rock ribs and buttresses split by snow couloirs, strata with snow
// ledges, a hanging glacier on each of the two highest peaks, spindrift streaming off their summits
// and a refuge hut on a shoulder), forested range (avalanche chutes, a slender waterfall) with valley
// fog, the far shore (varied trees with snow on their tiers, golden larches, snags, boulders, reeds,
// a fallen spruce, a moose; the log cabin with a woodpile, a sauna hut, a door lantern, and a snowy
// dock with a canoe), the lake (loons with their wake, rising-fish rings, wind lanes, mist, pancake
// ice), framing granite + spruces at the corners (needle fringes, grass tufts, fox tracks in the
// snow, an owl), hawks by day. On narrow screens the massif stands taller (alp_hm).
// The foreground frame is drawn from ONE call site in scene_alpine (it is the largest function).
// Time of day: alp_setLight() derives the shared lighting ONCE per pixel (sun colour, sky fill, which
// side the light comes from, the sun's shadow line: lit summits over a shadowed valley at golden hour,
// a pink cap on the highest peaks just before sunrise / after sunset, dawn mist). Every layer keeps its
// night palette look and blends toward sunlit natural materials by alp_dm. At night the snow and the
// water take their light from the real sky texture, so they follow the aurora's colour and movement.
// The lake mirrors the land exactly, but the sky it reflects is sampled higher above the horizon the
// nearer the water (and smeared by the ripples), so the aurora's light reaches the near water.
// Compile-time budget (D3D inlines every call and unrolls every loop): the land is evaluated at ONE
// call site (lake pixels pass the mirrored coordinate), and the massif's silhouettes, slopes and the
// peak owning each pixel's face all come from one analytic pass over the peaks (no second envelope).
// GLSL rules: GLSL ES 1.00, every helper in this file is prefixed "alp_", entry point scene_alpine(uv, sky).
export default {
  key: 'alpine',
  name: 'Alpine lake',
  glsl: `
// ------------------------------------------------------------------ alpine lake (alp_*)
const float alp_L = 0.262;      // lake level / far shoreline in uv.y
const float alp_cabX = -0.40;   // lakeside cabin, world x at shore depth

// Time-of-day lighting shared by every layer (set once per pixel by alp_setLight).
float alp_dm;    // 0 = night look (palette + aurora light) .. 1 = sunlit natural materials
float alp_lx;    // key light side: -1 = from the left .. +1 = from the right
float alp_shY;   // the sun's shadow line (world y): direct sun only above it
float alp_fill;  // a high sun softens the shadows
float alp_mist;  // extra valley mist around dawn
float alp_hm;    // the massif's height stretch: 1 on landscape screens, taller on narrow ones
float alp_on;    // cabin lights
vec3 alp_K;      // direct sunlight: colour * intensity
vec3 alp_A;      // sky fill light

void alp_setLight() {
  float g = clamp(u_golden, 0.0, 1.0);
  float e = u_sunElev;
  alp_dm = smoothstep(0.0, 0.35, u_day + g * 0.6);
  // The light swings from left to right over the hour or so around solar noon.
  alp_lx = mix(-1.0, clamp((u_sun.x - 0.5) * 12.0, -1.0, 1.0), smoothstep(0.0, 0.15, u_day + g * 0.4));
  // Sun near / below the horizon: the lower land falls into shadow first, the summits glow last.
  alp_shY = alp_L + 0.12 - (e - 0.1) * 0.7;
  alp_fill = 0.2 * smoothstep(0.35, 0.95, e);
  alp_mist = u_dawn * smoothstep(-0.4, -0.1, e) * (1.0 - smoothstep(0.1, 0.45, e));
  alp_on = sc_lights();
  // Phones show only the low middle of the range, so there the whole massif stands taller.
  alp_hm = 1.0 + 0.8 * (1.0 - smoothstep(0.6, 1.2, sc_aspect()));
  // Sun: white by day, gold at golden hour, rose as it touches the horizon (pinker at dawn).
  vec3 kg = mix(vec3(1.0, 0.32, 0.38), vec3(1.0, 0.50, 0.22), smoothstep(-0.06, 0.12, e));
  kg = mix(kg, vec3(1.0, 0.48, 0.70), u_dawn * 0.4);
  float gk = smoothstep(0.0, 0.55, g);
  alp_K = mix(vec3(1.0, 0.95, 0.88) * 1.25, kg * 1.35, gk) * smoothstep(-0.16, -0.03, e);
  // Sky fill: blue by day, dimmer at golden hour so the warm light and long shadows read.
  alp_A = mix(sc_ambient() * vec3(0.88, 1.0, 1.14), vec3(0.34, 0.33, 0.54), u_dawn * g * 0.5) * (1.0 - 0.35 * gk) + u_a1 * 0.02;
}

float alp_sunV(float y) { return smoothstep(alp_shY - 0.012, alp_shY + 0.012, y); }

// Mist and valley fog: the horizon haze, brightened; around sunrise / sunset it glows warm on the
// sun's side of the valley.
vec3 alp_mistC(vec3 hz, float x) {
  float side = exp(-abs(x - (u_sun.x - 0.5) * sc_aspect()) * 1.2) * smoothstep(-0.12, 0.05, u_sunElev);
  return hz * 1.15 + alp_K * (0.14 * clamp(u_golden, 0.0, 1.0) * side);
}

// Sunlit material: albedo * (sky fill * occlusion + sun * lambert above the shadow line at height y).
vec3 alp_lit(vec3 alb, float amb, float lam, float y) {
  return alb * (alp_A * amb + alp_K * (mix(lam, 1.0, alp_fill) * alp_sunV(y)));
}

float alp_bright() {
  return (0.55 + 0.55 * clamp(u_energy, 0.0, 1.0)) * (0.55 + 0.55 * u_intensity);
}

// Light cast by the aurora / horizon glow, varying across the sky like the sky's own horizon tint.
vec3 alp_aurLight(float x) {
  vec3 c = mix(u_a0, u_a1, smoothstep(-0.7, 0.7, x + 0.15 * sin(u_time * 0.07)));
  return mix(c, u_a2, 0.12);
}

// 1D value noise with its derivative (x: value 0..1, y: d/dx).
vec2 alp_n1d(float x) {
  float i = floor(x);
  float f = x - i;
  float a = hash11(i);
  float b = hash11(i + 1.0);
  return vec2(mix(a, b, f * f * (3.0 - 2.0 * f)), (b - a) * 6.0 * f * (1.0 - f));
}

// Piecewise-linear noise (angular crags) with its derivative.
vec2 alp_l1d(float x) {
  float i = floor(x);
  float a = hash11(i);
  float b = hash11(i + 1.0);
  return vec2(mix(a, b, x - i), b - a);
}

// One cusp-shaped peak (concave flanks, separate left/right widths) of a massif rank: merged into the
// rank's silhouette e = (height, slope) with a polynomial smooth max (slope = the same mix of slopes),
// and competing to own the pixel's face. The owner is the peak whose cross-section at the pixel's
// height reaches furthest toward the viewer (R^2 - dx^2, R = its half-width at that height, from
// lhs = log of the pixel's height), so a big mountain's flanks wrap around its smaller neighbours and
// the valleys between peaks run down as curves rather than straight vertical lines.
void alp_pk(inout vec2 e, inout vec4 k, inout float ks, float x, float lhs, float c, float hgt, float wl, float wr) {
  float dx = x - c;
  float s = sqrt(dx * dx + 0.00004);
  float w = dx < 0.0 ? wl : wr;
  float h = hgt * exp(-s / w);
  float m = clamp(0.5 + 25.0 * (h - e.x), 0.0, 1.0);
  e = vec2(mix(e.x, h, m) + 0.02 * m * (1.0 - m), mix(e.y, -h * dx / (s * w), m));
  float R = max(w * (log(hgt) - lhs), 0.0);
  float sc = R * R - dx * dx;
  if (sc > ks) { ks = sc; k = vec4(c, hgt, wl, wr); }
}

// The designed far massif in two ranks (heights above the lake). Front rank: low saddle behind the
// timer, big asymmetric summits toward the sides, more peaks out to ultrawide edges (mirrored beyond
// |x| = 1.45). Back rank (its own parallax x, xb): taller, broader peaks standing in the front rank's
// gaps. Returns the front silhouette (height, slope); eb = back silhouette height; kf / kb = the peak
// whose face the pixel is on in each rank (centre, height, left width, right width).
vec2 alp_env(float x, float xb, float hs, float hsb, out vec4 kf, out float eb, out vec4 kb) {
  float x0 = x;
  float xb0 = xb;
  float fold = 1.0;
  if (abs(x) > 1.45) { x = sign(x) * 2.9 - x; fold = -1.0; }
  if (abs(xb) > 1.45) xb = sign(xb) * 2.9 - xb;
  float lf = log(max(hs, 0.003));
  float lb = log(max(hsb, 0.003));
  float s = clamp((abs(x) - 0.12) / 0.83, 0.0, 1.0);
  vec2 e = vec2(0.045 + 0.05 * s * s * (3.0 - 2.0 * s), 0.36 * s * (1.0 - s) * sign(x));
  vec2 b = vec2(0.03, 0.0);
  float ks = -100.0;
  float kbs = -100.0;
  kf = vec4(x, 0.0, 1.0, 1.0);
  kb = kf;
  alp_pk(e, kf, ks, x, lf, -1.30, 0.205, 0.11, 0.10);
  alp_pk(e, kf, ks, x, lf, -1.13, 0.150, 0.07, 0.09);
  alp_pk(e, kf, ks, x, lf, -0.98, 0.200, 0.12, 0.15);
  alp_pk(e, kf, ks, x, lf, -0.80, 0.160, 0.08, 0.07);
  alp_pk(e, kf, ks, x, lf, -0.60, 0.270, 0.11, 0.19);
  alp_pk(e, kf, ks, x, lf, -0.46, 0.150, 0.06, 0.08);
  alp_pk(e, kf, ks, x, lf, -0.32, 0.120, 0.07, 0.10);
  alp_pk(e, kf, ks, x, lf, -0.16, 0.100, 0.09, 0.07);
  alp_pk(e, kf, ks, x, lf, -0.04, 0.068, 0.05, 0.06);
  alp_pk(e, kf, ks, x, lf,  0.12, 0.112, 0.06, 0.10);
  alp_pk(e, kf, ks, x, lf,  0.26, 0.088, 0.07, 0.08);
  alp_pk(e, kf, ks, x, lf,  0.39, 0.160, 0.11, 0.07);
  alp_pk(e, kf, ks, x, lf,  0.63, 0.262, 0.17, 0.10);
  alp_pk(e, kf, ks, x, lf,  0.78, 0.170, 0.06, 0.09);
  alp_pk(e, kf, ks, x, lf,  0.98, 0.210, 0.13, 0.13);
  alp_pk(e, kf, ks, x, lf,  1.17, 0.160, 0.08, 0.10);
  alp_pk(e, kf, ks, x, lf,  1.32, 0.195, 0.10, 0.12);
  alp_pk(b, kb, kbs, xb, lb, -1.06, 0.250, 0.15, 0.12);
  alp_pk(b, kb, kbs, xb, lb, -0.74, 0.225, 0.10, 0.12);
  alp_pk(b, kb, kbs, xb, lb, -0.40, 0.195, 0.10, 0.11);
  alp_pk(b, kb, kbs, xb, lb, -0.09, 0.135, 0.12, 0.10);
  alp_pk(b, kb, kbs, xb, lb,  0.21, 0.150, 0.10, 0.12);
  alp_pk(b, kb, kbs, xb, lb,  0.51, 0.220, 0.12, 0.10);
  alp_pk(b, kb, kbs, xb, lb,  0.88, 0.235, 0.12, 0.14);
  alp_pk(b, kb, kbs, xb, lb,  1.25, 0.240, 0.12, 0.12);
  if (fold < 0.0) kf = vec4(sign(x0) * 2.9 - kf.x, kf.y, kf.w, kf.z);
  if (abs(xb0) > 1.45) kb = vec4(sign(xb0) * 2.9 - kb.x, kb.y, kb.w, kb.z);
  eb = b.x;
  return vec2(e.x, e.y * fold);
}

// Crest detail on top of the envelope: ridged buttresses plus angular crags. Returns (value, slope of
// the broad buttresses only): the finest crags would flip the crest light every few pixels.
vec2 alp_crag(float x) {
  vec2 r = vec2(0.0);
  float xx = x * 4.6 + 2.0;
  float fq = 4.6;
  float amp = 0.055;
  for (int i = 0; i < 4; i++) {
    vec2 n = alp_n1d(xx);
    float s = n.x * 2.0 - 1.0;
    float rr = 1.0 - abs(s);
    r += amp * vec2(rr * rr - 0.3, -4.0 * rr * sign(s) * n.y * fq * step(float(i), 1.5));
    xx = xx * 2.13 + 31.7;
    fq *= 2.13;
    amp *= 0.42;
  }
  r.x += (alp_l1d(x * 61.0 + 3.0).x - 0.5) * 0.010 + (alp_l1d(x * 157.0).x - 0.5) * 0.0034;
  return r;
}

// Layer 1: the far massif. Every pixel is shaded as part of one peak's face (see alp_pk): a lit and a
// shaded side split by the peak's leaning ridge line, spurs radiating from the summit (each with a lit
// and a shaded flank), the light following the crest's own slope just under it, aerial haze thickening
// toward the valley, and a thin rim of light on the crest. Rock and snow structure on the faces, a
// hanging glacier and spindrift on the two highest peaks, a refuge hut (see below). The back rank is
// the same idea, simpler and deep in haze.
// sL: the sky's light over this spot (the real sky, so the aurora's colour and movement light the snow).
// full = 0 for the lake's mirror image: the finest details (snow ledges, glacier, spindrift) are skipped.
vec3 alp_far(vec2 uv, vec3 col, vec3 sL, vec3 hz, float br, float full) {
  vec2 p = sc_world(uv, 0.12);
  // Conservative bound: the summits behind the timer stay below 0.21, the tallest reach 0.33.
  if (p.y > alp_L + (0.21 + 0.12 * smoothstep(0.26, 0.4, abs(p.x))) * alp_hm) return col;
  vec2 pb = sc_world(uv, 0.05);
  float x = p.x;
  // Heights are designed for landscape screens; narrow screens stretch them by alp_hm.
  float Hs = (p.y - alp_L) / alp_hm;
  float Hb = (pb.y - alp_L) / alp_hm;
  vec4 K;
  vec4 KB;
  float EB;
  vec2 E = alp_env(x, pb.x, Hs, Hb, K, EB, KB);
  vec2 C = alp_crag(x);
  float amp = 0.3 + 2.6 * E.x;
  float hC = alp_L + (E.x + C.x * amp) * alp_hm;
  float hB = alp_L + (EB + (sc_n1(pb.x * 13.0 + 5.0) - 0.5) * 0.016 + (sc_n1(pb.x * 41.0) - 0.5) * 0.005) * alp_hm;
  float cov = sc_below(p.y, hC);
  float covB = sc_below(pb.y, hB);
  float pix = 1.0 / u_res.y;
  float pixH = pix / alp_hm;
  // Night: snow lit by the sky overhead, cool palette shadows.
  vec3 shdN = mix(u_c1, u_c2, 0.5) * 0.42 + sL * 0.10;
  vec3 litN = (vec3(0.50, 0.55, 0.70) * 0.20 + sL * 0.9) * br;
  // Spindrift: a banner of blown snow streaming east off each of the two highest summits, combed
  // into streaks that run with the wind (summits measured from the design: world x, height).
  float pl = 0.0;
  vec3 plC = vec3(0.0);
  if (full > 0.5) {
    vec2 S = x < 0.0 ? vec2(-0.604, 0.268) : vec2(0.628, 0.249);
    float dx = x - S.x + 0.003;
    float dy = Hs - S.y;
    if (dx > 0.0 && dx < 0.17 && abs(dy) < 0.045) {
      float yc = -0.002 + 0.1 * dx - 0.4 * dx * dx;
      float w = 0.003 + 0.11 * dx;
      float k = (dy - yc) / w;
      float str = vnoise(vec2(dx * 30.0 - u_time * 0.45, k * 1.6 + dx * 6.0));
      pl = exp(-k * k) * exp(-dx / 0.06) * smoothstep(0.004, 0.022, dx) * (1.0 - smoothstep(0.1, 0.165, dx)) * (0.25 + 0.75 * smoothstep(0.2, 0.75, str)) * 0.7;
      plC = mix(litN * 0.85, alp_lit(vec3(0.96, 0.97, 1.0), 0.85, 0.9, p.y + 0.01), alp_dm);
    }
    // A mountain refuge perched on the big peak's eastern shoulder: a speck of a hut on the skyline,
    // its window lit at night.
    float rx = x + 0.47;
    if (abs(rx) < 0.004) {
      float ry = p.y - hC;
      float hut = (1.0 - smoothstep(0.0026 - pix * 0.7, 0.0026 + pix * 0.7, abs(rx))) * smoothstep(-0.003, -0.0015, ry) * (1.0 - smoothstep(-pix, pix, ry - 0.0021 - 0.0012 * (1.0 - abs(rx) / 0.0026)));
      float win = smoothstep(1.6 * pix, 0.6 * pix, length(vec2(rx - 0.0009, ry - 0.001)));
      vec3 hutC = mix(u_c0 * 0.08, alp_lit(vec3(0.2, 0.17, 0.15), 0.6, 0.5, p.y), alp_dm) + vec3(1.0, 0.62, 0.3) * 1.6 * win * alp_on * br;
      float pl2 = hut + pl * (1.0 - hut);
      plC = (hutC * hut + plC * pl * (1.0 - hut)) / max(pl2, 0.0001);
      pl = pl2;
    }
  }
  if (cov + covB <= 0.0) return mix(col, plC, pl);
  float lxa = abs(alp_lx);
  // The sun's shadow line, a little ragged so it reads as terrain rather than a ruler line.
  float yS = p.y + (sc_n1(x * 5.0 + 3.0) - 0.5) * 0.03 + (sc_n1(x * 31.0) - 0.5) * 0.012;

  // Back rank: two faces either side of each ridge line, melting into the haze.
  if (covB > 0.0 && cov < 1.0) {
    float a = pb.x - KB.x - (hash11(KB.x * 7.7 + 2.0) - 0.5) * (KB.y - Hb);
    float lit = mix(0.7, 0.5 + 0.5 * clamp(a / (1.5 * pix), -1.0, 1.0) * alp_lx, lxa);
    vec3 c = mix(mix(shdN, litN, lit * 0.8), alp_lit(vec3(0.90, 0.93, 0.98), 0.75 + 0.25 * lit, lit, yS + 0.02), alp_dm);
    c = mix(c, hz, 0.45 + 0.4 * exp(-Hb / 0.07));
    col = mix(col, c, covB);
  }
  if (cov <= 0.0) return mix(col, plC, pl);

  // Front rank. Main faces either side of the owning peak's leaning, wandering ridge line.
  float D = max(hC - p.y, 0.0) / alp_hm;
  float Dp = max(K.y - Hs, 0.0);
  float hk = hash11(K.x * 7.7 + 2.0);
  // Each mountain catches the low sun down to its own height (the shadows of different ridges).
  yS += (hk - 0.5) * 0.06;
  float a = x - K.x - (hk - 0.5) * Dp - (sc_n1(Dp * 16.0 + hk * 50.0) - 0.5) * 0.04 * smoothstep(0.0, 0.08, Dp);
  float n = clamp(a / (1.5 * pix), -1.0, 1.0);
  // Spurs radiating from the summit: angular wedges (piecewise-linear wander), each split into a flank
  // facing left and one facing right, anti-aliased with the wedge coordinate's exact x-derivative.
  // On the lit face the flank turned to the light is wide (lit snow, narrow shaded gullies); on the
  // shaded face it is narrow (a thin lit edge on each ridge). Some wedges are plain, and each spur dies
  // out at its own depth.
  float wd = Dp + 0.035;
  float th = a / wd;
  vec2 lq = alp_l1d(th * 1.3 + hk * 30.0);
  float q = th * 2.4 + lq.x * 1.2 + Dp * 2.0 + hk * 9.0;
  float cell = floor(q);
  float fr = q - cell;
  float hc = hash11(cell * 7.31 + hk * 13.0);
  float wl = n * alp_lx > 0.0 ? 0.68 + 0.2 * hc : 0.12 + 0.2 * hc;
  float sp = alp_lx < 0.0 ? wl : 1.0 - wl;
  float fa = 1.5 * pix * (2.4 + 1.56 * lq.y) / wd;
  float sn = (2.0 * smoothstep(sp - fa, sp + fa, fr) - 1.0) * smoothstep(0.0, fa, fr) * (1.0 - smoothstep(1.0 - fa, 1.0, fr));
  float hl = fract(hc * 17.3);
  sn *= step(0.25, hl) * (1.0 - smoothstep(0.06 + 0.22 * hl, 0.1 + 0.22 * hl, Dp));
  float spur = smoothstep(0.004, 0.03, D);
  float nn = mix(n, sn, 0.35 * spur);
  // Right under the crest the light follows the crest's own slope (crags and notches).
  float slope = E.y + C.y * amp + C.x * 2.6 * E.y;
  float nc = clamp(-slope * 2.0, -1.0, 1.0);
  nn = mix(nn, nc, 0.8 * (1.0 - smoothstep(0.0, 0.012, D)));
  float lit = mix(0.8, 0.5 + 0.5 * nn * alp_lx, lxa);

  // Rock and snow structure. Rock shows as ribs down each spur wedge, at a fixed place in the wedge
  // (the snow spurs' split follows the light; rock must not), with angular edges of their own. A
  // steep flank (height / width of its peak) is mostly rock right up to the summit: wide buttresses
  // split by snow couloirs. A gentle flank is snow with a few narrow ribs that surface lower down,
  // pinch out under the snow and surface again (a chain of outcrops). The rock is bedded: tilted
  // strata (each peak its own dip) hold lens-shaped snow ledges and tint each band a little.
  float dip = (hk - 0.5) * 0.7;
  float sC = (Hs + dip * (x - K.x)) * 62.0 + sc_n1(x * 9.0 + hk * 20.0) * 0.9;
  float bi = floor(sC);
  float bf = sC - bi;
  float bh = hash11(bi * 3.7 + hk * 11.0);
  // (Blended across the ridge line over a few pixels: the rib widths change with it, and a
  // sub-pixel switch would stair-step the rock edge along the ridge.)
  float rf = smoothstep(1.5, 2.6, K.y / mix(K.z, K.w, 0.5 + 0.5 * clamp(a / (0.008 + 6.0 * pix), -1.0, 1.0)));
  float hr = fract(hc * 31.7);
  float dR = fr - 0.5 - 0.3 * (hr - 0.5);
  float r0 = mix(0.008 + 0.07 * hr, 0.002 + 0.012 * hr, rf);
  float sd = step(0.0, dR);
  float jag = alp_l1d(Dp * (90.0 - 6.0 * sd) + cell * 3.1 + sd * 40.0).x;
  float zq = Dp * 22.0 + hr * 3.0 + jag * 0.3;
  float zf = zq - floor(zq);
  float bur = step(0.45, fract(sin(floor(zq) * 5.3 + cell * 1.7 + hk) * 437.5)) * (1.0 - rf);
  float rw = mix(0.05 + 0.15 * hr, 0.3 + 0.12 * hr, rf) * smoothstep(r0, r0 + 0.06, Dp) * (0.35 + 1.1 * jag) * mix(1.0, abs(2.0 * zf - 1.0) * 1.45 - 0.45, bur);
  float ex = 1.0 - smoothstep(rw - fa, rw + fa, abs(dR));
  if (full > 0.5 && ex > 0.0) {
    // Snow ledges on the rock: lens-shaped streaks lying along the strata, tapering at both ends
    // (not in the lake's rippled mirror image).
    float cliffH = 0.3 + 0.45 * bh;
    float saa = 62.0 * pixH * (1.2 + abs(dip) * 2.0);
    float sx = (x - K.x) * (20.0 + 34.0 * bh) + bi * 0.37;
    float si = floor(sx);
    float sh = hash11(si * 7.1 + bi * 3.3 + hk * 5.0);
    float lensT = (0.05 + 0.2 * sh * sh) * sin(3.1416 * (sx - si));
    ex *= 1.0 - step(0.45, sh) * (smoothstep(cliffH - saa, cliffH + saa, bf) - smoothstep(cliffH + lensT - saa, cliffH + lensT + saa, bf));
  }
  // A hanging glacier in a hollow on the broad flank of each of the two highest peaks: bluer than the
  // snow, crevasses bowing down-glacier, an ice cliff (seracs) at its snout casting a thin shadow on
  // the slope below. It tints the face's own lit colour, so it takes every light the snow does.
  float gs = K.z > K.w ? -1.0 : 1.0;
  vec2 gq = vec2((a - gs * 0.05) / 0.038, (Dp - 0.08) / 0.03);
  vec3 ice = vec3(1.0);
  if (full > 0.5 && K.y > 0.24 && abs(gq.x) < 1.3 && gq.y > -1.6 && gq.y < 1.4) {
    float gpx = pixH / 0.03;
    float gw = 1.0 - 0.25 * (gq.y + 1.0) + 0.12 * (alp_l1d(gq.y * 3.0 + hk * 9.0).x - 0.5);
    float snout = 0.9 + 0.12 * (alp_l1d(gq.x * 9.0 + 4.0).x - 0.5) + 0.1 * gq.x * gq.x;
    float side = 1.0 - smoothstep(gw - gpx * 1.4, gw + gpx * 1.4, abs(gq.x));
    float gl = side * (1.0 - smoothstep(snout - gpx, snout + gpx, gq.y));
    // Crevasses: blue cracks in staggered rows, each a thin lens of its own length, fading out under
    // the snow up high.
    float cv = (gq.y - 0.3 * gq.x * gq.x) * 3.6 + 0.6;
    float ci = floor(cv);
    float cxx = gq.x * 1.5 + fract(ci * 0.618 + hk) * 3.0;
    float ch = hash11(floor(cxx) * 3.1 + ci * 7.7);
    float cl = 0.09 * sin(3.1416 * clamp((fract(cxx) - 0.1 * ch) / (0.55 + 0.4 * ch), 0.0, 1.0)) * step(0.25, ch);
    float cy = cv - ci - 0.5 - 0.3 * (fract(ch * 13.0) - 0.5) - 0.08 * sin(gq.x * 7.0 + ci);
    float crev = (1.0 - smoothstep(cl, cl + 4.7 * gpx, abs(cy))) * step(0.005, cl) * smoothstep(-1.0, -0.3, gq.y) * step(gq.y, snout - 0.35);
    // The seracs: a band of ice cliff at the snout, its upper edge broken into blocks.
    float sb = snout - 0.26 - 0.2 * alp_l1d(gq.x * 9.0 + 7.0).x;
    float serac = gl * smoothstep(sb - gpx, sb + gpx, gq.y);
    float shadow = side * smoothstep(snout - gpx, snout + gpx, gq.y) * (1.0 - smoothstep(snout + 0.1, snout + 0.3, gq.y));
    ex *= 1.0 - gl;
    ice = mix(vec3(1.0), vec3(0.85, 0.94, 1.04), gl);
    ice = mix(ice, vec3(0.64, 0.82, 0.97) * (0.8 + 0.22 * hash11(floor(gq.x * 9.0 + 0.4 * gq.y) + hk)), serac);
    ice = mix(ice, vec3(0.32, 0.52, 0.72), crev * gl);
    ice *= 1.0 - 0.3 * shadow;
  }
  // Each rib has a face turned left and one turned right, split along its crest.
  float rs = clamp(dR / fa, -1.0, 1.0);
  float rockN = mix(n, rs, 0.7);
  float litR = mix(0.8, 0.5 + 0.5 * rockN * alp_lx, lxa);

  // Rocky ground at the foot of the range.
  float rn = sc_n1(x * 40.0);
  float rock = 1.0 - smoothstep(0.015, 0.045, Hs + (rn - 0.5) * 0.03);

  vec3 c = mix(shdN, litN, lit);
  vec3 rk = u_c0 * 0.22 + mix(u_c1, u_c2, 0.5) * 0.08 + sL * 0.08 * lit;
  // Day: white snow whose faces turned from the sun are lit by the sky alone, warm-grey rock banded
  // with strata, cloud shadows drifting slowly across.
  float cs = 1.0;
  if (u_day > 0.0) cs -= 0.55 * u_day * smoothstep(0.56, 0.74, vnoise(vec2(x * 2.2 - u_time * 0.012, p.y * 7.0 - x * 1.5)));
  float lamD = smoothstep(0.2, 0.85, lit) * cs;
  c = mix(c, alp_lit(vec3(0.93, 0.95, 0.99), 0.52 + 0.48 * lit, lamD, yS), alp_dm);
  float strata = 0.8 + 0.2 * sin(Hs * 260.0 + rn * 6.0 + th * 2.0);
  rk = mix(rk, alp_lit(vec3(0.25, 0.225, 0.21) * strata, 0.75, lamD, yS), alp_dm);
  // Face rock: its facets follow the spur flanks more crisply than the snow does.
  float lamR = smoothstep(0.2, 0.85, litR) * cs;
  vec3 rkF = u_c0 * 0.18 + mix(u_c1, u_c2, 0.5) * 0.10 + sL * 0.14 * litR;
  rkF = mix(rkF, alp_lit(vec3(0.24, 0.21, 0.185) * (0.85 + 0.3 * bh), 0.45 + 0.3 * litR, lamR, yS), alp_dm);
  c = mix(c, rkF, ex) * ice;
  c = mix(c, rk, rock * (0.8 + 0.2 * rn));

  // Crest rim: sky light at night; by day sunlit, glowing where the sun sits behind the ridge.
  float sv = alp_sunV(yS);
  float back = exp(-abs(x - (u_sun.x - 0.5) * sc_aspect()) * 2.5);
  float crl = 0.5 + 0.5 * nc * alp_lx;
  vec3 rimC = mix((sL * 0.8 + vec3(0.1)) * (0.25 + 0.5 * crl) * br, alp_K * (sv * (0.1 + 0.25 * crl + 0.9 * u_golden * back)), alp_dm);
  c += rimC * exp(-D / (1.4 * pixH));
  c = mix(c, hz, 0.06 + 0.08 * alp_dm + 0.6 * exp(-Hs / 0.05));
  return mix(mix(col, c, cov), plC, pl);
}

// Layer 2: nearer, darker forested range (height, slope).
vec2 alp_midH(float x) {
  float s = clamp((abs(x) - 0.1) / 0.85, 0.0, 1.0);
  vec2 h = vec2(alp_L - 0.012 + 0.085 * s * s * (3.0 - 2.0 * s), 0.6 * s * (1.0 - s) * sign(x));
  float xx = x * 2.1 + 11.0;
  float fq = 2.1;
  float a = 0.0375;
  for (int i = 0; i < 4; i++) {
    vec2 n = alp_n1d(xx);
    h += a * vec2(n.x, n.y * fq);
    xx = xx * 2.07 + 17.3;
    fq *= 2.07;
    a *= 0.5;
  }
  return h;
}

vec3 alp_mid(vec2 uv, vec3 col, vec3 aL, vec3 hz, float br) {
  vec2 p = sc_world(uv, 0.35);
  if (p.y > alp_L + 0.17) return col;
  float x = p.x;
  vec2 H = alp_midH(x);
  float hc = H.x + sc_pines(x, 170.0, 0.010, 2.0);
  float cov = sc_below(p.y, hc);
  if (cov <= 0.0) return col;
  float pix = 1.0 / u_res.y;
  float D = max(H.x - p.y, 0.0);
  // Broad slope light plus soft spurs.
  float sl = mix(1.0 - 0.6 * smoothstep(0.1, 0.5, abs(H.y)), smoothstep(-0.25, 0.25, -alp_lx * H.y), abs(alp_lx));
  float dir = clamp(H.y * 6.0, -1.0, 1.0);
  float u = x + dir * D * 0.9;
  float fr = fract(u * 9.0 + sc_n1(u * 2.3 + 1.0) * 2.0);
  float sub = smoothstep(0.0, 0.08, fr) * (1.0 - smoothstep(0.47, 0.55, fr));
  float lit = sl * mix(0.55, 1.0, sub) + (1.0 - sl) * 0.25 * sub;
  // Canopy: staggered rows of tiny conifers, snow showing between them and in the clearings.
  vec2 g = vec2(x * 210.0, (p.y - alp_L) * 125.0);
  float row = floor(g.y);
  g.x += hash11(row * 1.7 + 3.0) * 9.0;
  float ci = floor(g.x);
  float rh = hash11(ci * 3.7 + row * 1.9);
  float rp = hash11(ci * 1.31 + row * 7.7);
  vec2 f = vec2(fract(g.x) - 0.5 - (rp - 0.5) * 0.5, fract(g.y) - rh * 0.22);
  float tw = (0.56 + 0.2 * rh - f.y) * 0.5;
  float cn = vnoise(vec2(u * 14.0, p.y * 40.0));
  float clear = smoothstep(0.5, 0.75, cn);
  // A few narrow avalanche chutes down the fall line, widest under the crest, dying out in the forest.
  float cq = u * 30.0 + (sc_n1(D * 16.0 + x * 3.0) - 0.5) * 0.3;
  float ch = hash11(floor(cq) * 5.3 + 1.0);
  float cw = (0.05 + 0.08 * ch) * (1.0 - smoothstep(0.01, 0.03 + 0.03 * ch, D));
  float chute = step(0.86, ch) * (1.0 - smoothstep(cw - 0.06, cw, abs(fract(cq) - 0.5))) * smoothstep(0.003, 0.008, D);
  // A slender waterfall left of the cabin (the lake mirrors it too): a straight drop from a notch,
  // fanning out a little as it falls; no chute crosses it.
  float wy = p.y - alp_L;
  float wfx = x + 0.515;
  float wfw = 0.0008 + 0.0017 * smoothstep(0.066, 0.0, wy);
  float wf = (1.0 - smoothstep(wfw, wfw + 1.5 * pix, abs(wfx))) * smoothstep(0.0, 0.003, 0.066 - wy) * smoothstep(0.016, 0.024, D);
  chute *= smoothstep(0.012, 0.03, abs(wfx));
  float hasT = step(clear * 0.85 + 0.1, rp);
  float tree = smoothstep(-0.18, 0.18, tw - abs(f.x)) * step(0.0, f.y) * hasT * smoothstep(0.0, 0.004, D) * (1.0 - chute) * (1.0 - wf);
  float side = clamp(0.5 + f.x * alp_lx * 6.0, 0.0, 1.0);
  float crest = 1.0 - smoothstep(0.0, 0.006, D);
  float snowA = max(clear, chute);
  // By day a dusting of snow shows between the trees, a little more in the clearings (kept soft and
  // low-contrast so they read as thinner forest, not blobs); the chutes are the only bright snow.
  float glade = max(0.12 + 0.3 * clear, chute);
  // Night palette.
  vec3 base = u_c0 * 0.26 + mix(u_c1, u_c2, 0.5) * 0.07;
  vec3 snowG = mix(u_c1, u_c2, 0.5) * 0.42 + aL * 0.10 * br * lit;
  vec3 ground = mix(base * 0.9, snowG, (0.35 + 0.65 * snowA) * (0.3 + 0.7 * lit));
  vec3 treeC = base * (0.55 + 0.5 * lit) * (0.8 + 0.4 * side * lit);
  vec3 c = mix(ground, treeC, tree);
  c = mix(c, base * (0.6 + 0.6 * lit), crest);
  // Day: spruce greens (a little varied tree to tree), sunlit crowns warmer, snow in the gaps,
  // clearings and chutes.
  vec3 pine = mix(vec3(0.030, 0.078, 0.050), vec3(0.072, 0.100, 0.036), rh);
  vec3 gD = alp_lit(mix(pine * 0.6, vec3(0.86, 0.90, 0.97), glade), 0.8, lit * (0.3 + 0.7 * glade), p.y);
  vec3 cD = mix(gD, alp_lit(pine, 0.9, (0.2 + 0.8 * side) * lit, p.y), tree);
  cD = mix(cD, alp_lit(pine, 0.8, 0.6 * lit, p.y), crest);
  c = mix(c, cD, alp_dm);
  // Waterfall: pale spray streaks, catching the sun by day, a faint silver thread at night.
  float fall = 0.7 + 0.3 * sin(wy * 700.0 + u_time * 5.0 + sin(x * 3000.0) * 2.0);
  c = mix(c, mix(snowG * 1.2 + aL * 0.06 * br, alp_lit(vec3(0.82, 0.88, 0.93), 1.0, 0.8, p.y), alp_dm) * fall, wf * 0.9);
  // Crest rim: aurora light at night; sunlit by day, glowing gold toward a low sun.
  float gRim = u_golden * exp(-abs(x - (u_sun.x - 0.5) * sc_aspect()) * 1.8);
  c += mix(aL * (0.03 + 0.06 * lit) * br, alp_K * ((0.06 * lit + 0.35 * gRim) * alp_sunV(p.y)), alp_dm) * exp(-max(hc - p.y, 0.0) / (1.5 * pix));
  c = mix(c, hz, 0.28 - 0.14 * alp_dm + (0.35 - 0.08 * alp_dm) * exp(-(p.y - alp_L) / 0.03));
  return mix(col, c, cov);
}

// Shoreline trees: mostly spruces of varied build (slim spires to broad cones), now and then a slim
// larch still holding its golden autumn needles, or a dead silver snag. The tallest at x wins:
// (height above base, signed x in half-widths, its height, kind: 0 spruce, 1 larch, 2 snag; plus
// 0.5 on a spruce tier that carries snow).
vec4 alp_trees(float x, float density, float h, float seed) {
  float cell = floor(x * density);
  vec4 best = vec4(0.0, 0.0, h, 0.0);
  for (int k = -1; k <= 1; k++) {
    float c = cell + float(k);
    float r1 = hash11(c * 1.37 + seed * 91.1);
    float r2 = hash11(c * 7.13 + seed * 17.9);
    float r3 = fract(r1 * 13.7 + r2 * 3.1);
    float cx = (c + 0.5 + (r1 - 0.5) * 0.7) / density;
    float th = h * mix(0.5, 1.0, r2);
    float kind = step(0.92, r3) + 2.0 * step(r3, 0.035);
    float wf = kind > 1.5 ? 0.022 : (kind > 0.5 ? 0.15 : mix(0.16, 0.3, fract(r3 * 7.0)));
    float dn = (x - cx) / (th * wf);
    float u = 1.0 - abs(dn);
    float tiers = floor(th * 150.0) + 3.0;
    float tq = u * tiers + r1;
    float saw = fract(tq);
    float hh = th * (u - 0.5 * saw / tiers * (1.0 - 0.45 * u));
    hh = kind > 1.5 ? th * (0.85 + 0.1 * u) : hh;
    hh *= step(0.0, u);
    float snowy = 0.5 * step(kind, 0.5) * step(0.42, fract(sin(tq - saw + c * 3.7) * 4375.85));
    if (hh > best.x) best = vec4(hh, dn, th, kind + snowy);
  }
  return best;
}

// A bull moose standing at the water's edge, facing left, now and then lowering its head to drink.
// q: offset from its feet in units of 0.001 world. Returns a signed distance (units).
float alp_moose(vec2 q, float drink) {
  float d = length((q - vec2(0.3, 8.4)) / vec2(5.6, 2.1)) - 1.0;
  d *= 2.1;
  d = min(d, length(q - vec2(-3.0, 10.0)) - 1.8);
  d = min(d, length(q - vec2(4.3, 8.9)) - 1.9);
  // Legs: long and slender, a little apart, knees bent at the back.
  vec2 lg = vec2(abs(q.x + 3.0) - 0.7, q.y);
  vec2 lb = vec2(abs(q.x - 4.0) - 0.6, q.y);
  d = min(d, max(abs(lg.x - 0.1 * (lg.y - 4.0)) - 0.42, lg.y - 8.0));
  d = min(d, max(abs(lb.x + 0.18 * abs(lb.y - 3.5) - 0.3) - 0.45, lb.y - 8.5));
  d = max(d, -q.y);
  // Neck and the heavy head (muzzle drooping), lowered to the water when drinking.
  vec2 hb = mix(vec2(-6.0, 9.6), vec2(-6.4, 5.0), drink);
  vec2 he = mix(vec2(-9.6, 7.4), vec2(-7.6, 1.0), drink);
  vec2 pa = q - vec2(-3.6, 9.6);
  vec2 ba = hb - vec2(-3.6, 9.6);
  d = min(d, length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - 1.15);
  pa = q - hb;
  ba = he - hb;
  float hh = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  d = min(d, length(pa - ba * hh) - (0.95 + 0.25 * hh * hh));
  // Palmate antlers spreading from the top of the head, with a few tines.
  vec2 an = q - hb - mix(vec2(0.2, 1.5), vec2(-0.6, 1.4), drink);
  float ant = length(an / vec2(2.7, 0.75)) - 1.0;
  ant = min(ant * 0.75, length(vec2(abs(an.x) - 1.7, an.y - 0.75)) - 0.35);
  return min(d, ant);
}

// Anti-aliased box: coverage of the half-size h box around the origin of q.
float alp_box(vec2 q, vec2 h, float aa) {
  vec2 d = abs(q) - h;
  return smoothstep(aa, -aa, max(d.x, d.y));
}

// Log cabin on the far shore: snowy gable roof, two windows (warm when lit), stone chimney with a
// slow plume, a lantern by the door. Around it: a woodpile under a lean-to, a little sauna hut with
// a stovepipe, and a rowboat upturned on the bank for the winter.
vec3 alp_cabin(vec2 p, vec3 col, vec3 aL, vec3 hz, float br, float full) {
  float dx = p.x - alp_cabX;
  float y = p.y - alp_L;
  if (abs(dx) > 0.10 || y > 0.15) return col;
  float t = u_time;
  float aa = sc_aa();
  float pix = 1.0 / u_res.y;
  vec3 warm = vec3(1.0, 0.60, 0.28);
  float flick = (0.92 + 0.08 * sin(t * 1.3 + sin(t * 0.7) * 2.0)) * alp_on;
  // Chimney smoke drifting downwind (pale wood smoke by day).
  float sy = y - 0.043;
  if (full > 0.5 && sy > 0.0) {
    float cxs = -0.013 + sy * 0.5 + sin(sy * 45.0 - t * 0.35) * 0.004 * sy / 0.05;
    float sk = (dx - cxs) / (0.0025 + sy * 0.25);
    float dens = exp(-sk * sk) * exp(-sy / 0.05) * smoothstep(0.0, 0.008, sy);
    dens *= 0.5 + 0.5 * vnoise(vec2(dx * 110.0, sy * 60.0 - t * 0.45));
    vec3 smk = mix(hz * 1.6 + aL * 0.04 * br, alp_lit(vec3(0.80, 0.82, 0.86), 0.9, 0.6, p.y), alp_dm);
    col = mix(col, smk, clamp(dens * 0.4, 0.0, 1.0));
  }
  // Warm light spilling into the air and onto the snow bank.
  vec2 wv = vec2(dx - 0.008, y - 0.008);
  float wl0 = length(wv * vec2(0.8, 1.5));
  col += warm * (exp(-wl0 / 0.012) * 0.10 + exp(-wl0 / 0.035) * 0.05 * smoothstep(0.1, 0.06, abs(dx))) * br * flick;

  vec3 wood = mix(mix(u_c0 * 0.12, vec3(0.045, 0.030, 0.024), 0.6), alp_lit(vec3(0.34, 0.20, 0.11), 0.75, 0.5, p.y), alp_dm);
  vec3 snowC = mix((vec3(0.62, 0.67, 0.80) * 0.20 + aL * 0.22) * br, alp_lit(vec3(0.9, 0.93, 0.98), 0.85, 0.75, p.y), alp_dm);
  if (y < 0.02 && dx < -0.0225 && dx > -0.088) {
    // Woodpile under a lean-to against the west wall: stacked log ends (they merge into one tone
    // when they get smaller than a pixel or two), the lean-to's snowy roof above.
    float wr = floor(y / 0.0019);
    float wxq = (dx + 0.04) / 0.0021 + fract(wr * 0.5);
    vec2 wq = vec2(fract(wxq) - 0.5, (fract(y / 0.0019) - 0.5) * 0.905) * 0.0021;
    float ends = smoothstep(aa * 0.4, -aa * 0.4, length(wq) - 0.00085) * smoothstep(0.6, 1.4, 0.00085 / pix);
    vec3 endC = mix(vec3(0.04, 0.03, 0.025) + warm * 0.05 * br * alp_on, alp_lit(vec3(0.60, 0.45, 0.28) * (0.8 + 0.35 * fract(floor(wxq) * 0.37 + wr * 0.61)), 0.7, 0.55, p.y), alp_dm);
    col = mix(col, mix(wood * 0.45, endC, 0.35 + 0.65 * ends), alp_box(vec2(dx + 0.03185, y - 0.0042), vec2(0.00835, 0.0052), aa * 0.5));
    // The lean-to's roof board, and the sauna hut's lean roof, both under snow.
    float hx = dx + 0.074;
    float ry = y - 0.0136 - (dx + 0.0235) * 0.19;
    float hy = y - 0.015 - hx * 0.09;
    float rr = hx < 0.0105 ? hy : ry;
    float roof = step(-0.0428, dx) + step(-0.0845, dx) * step(dx, -0.0635);
    col = mix(col, wood * 0.6, roof * (smoothstep(-0.0009 - aa, -0.0009 + aa, rr) - smoothstep(0.0, aa, rr)));
    col = mix(col, snowC, roof * (smoothstep(0.0, aa, rr) - smoothstep(0.0013 - aa, 0.0013 + aa, rr - 0.0003 * sin(dx * 2000.0))));
    // A little sauna hut further along the shore: dark board walls, a small window lit in the evening.
    float hwin = alp_box(vec2(hx - 0.002, y - 0.0103), vec2(0.0016, 0.0013), aa * 0.5);
    col = mix(col, mix(wood * 0.8, mix(hz * 0.3, warm * 0.9, flick * 0.85), hwin), alp_box(vec2(hx, y - 0.0098), vec2(0.0085, 0.007), aa * 0.5) * step(hy, -0.0009));
  }
  // A lantern hung by the door, and its pool of light on the snow.
  float lan = length(vec2(dx + 0.0168, y - 0.0118));
  vec3 lanG = warm * (exp(-lan / 0.0008) * 1.2 + exp(-length(vec2(dx + 0.015, (y - 0.004) * 2.5)) / 0.006) * 0.12) * br * flick;
  col += lanG;

  float ax = abs(dx);
  // Walls of stacked logs; the side walls' round log ends stick out on alternate courses.
  float lY = y / 0.0034;
  float course = floor(lY);
  float lf = fract(lY);
  float roundEnd = sqrt(max(1.0 - (2.0 * lf - 1.0) * (2.0 * lf - 1.0), 0.0));
  float bw = 0.023 + 0.0024 * roundEnd * mod(course, 2.0);
  float wall = (1.0 - smoothstep(bw - aa, bw + aa, ax)) * step(-0.002, y) * (1.0 - smoothstep(0.019 - aa, 0.019 + aa, y));
  // Gable roof seen end-on: fascia boards under a thick snow cap that overhangs the eaves.
  float yTop = 0.037 - 0.0207 * ax / 0.029;
  float gable = step(ax, 0.023) * (1.0 - smoothstep(yTop - 0.0022 - aa, yTop - 0.0022 + aa, y)) * step(0.0, y);
  float eaveCut = 1.0 - smoothstep(0.0295 - aa, 0.0295 + aa, ax);
  float fascia = eaveCut * smoothstep(yTop - 0.0036 - aa, yTop - 0.0036 + aa, y) * (1.0 - smoothstep(yTop - aa, yTop + aa, y));
  float snowT = 0.0028 + 0.0018 * (1.0 - ax / 0.03) + 0.0006 * sin(dx * 900.0);
  float sEnd = 1.0 - smoothstep(0.0305 - aa, 0.0305 + aa, ax + 0.0015 * smoothstep(yTop, yTop + snowT, y));
  float roofSnow = sEnd * smoothstep(yTop - 0.0004 - aa, yTop - 0.0004 + aa, y) * (1.0 - smoothstep(yTop + snowT - aa, yTop + snowT + aa, y));
  // Stone chimney with a snow cap.
  float chim = (1.0 - smoothstep(0.0028 - aa, 0.0028 + aa, abs(dx + 0.013))) * (1.0 - smoothstep(0.043 - aa, 0.043 + aa, y)) * step(0.02, y);
  float chimSnow = chim * smoothstep(0.0405, 0.0415, y);
  float cov = max(max(wall, gable), max(max(fascia, roofSnow), chim));
  if (cov <= 0.0) return col;

  vec3 c = wood * (0.75 + 0.25 * lf);
  c *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.18, lf));
  c += warm * 0.05 * exp(-length(wv) / 0.01) * br * flick;
  c = mix(c, wood * 0.55, fascia);
  float sLit = smoothstep(yTop, yTop + snowT, y) * 0.35 + 0.65;
  c = mix(c, snowC * sLit, roofSnow);
  vec3 stone = mix(u_c0 * 0.16 + vec3(0.02), alp_lit(vec3(0.30, 0.29, 0.28), 0.7, 0.5, p.y), alp_dm);
  c = mix(c, stone * (0.8 + 0.4 * step(0.5, fract(y * 520.0 + step(0.0, dx + 0.013) * 0.5))), chim * (1.0 - roofSnow));
  c = mix(c, snowC, chimSnow);
  // Windows: a four-pane front window and a small loft window; dark glass catching the sky by day.
  float win = step(abs(dx - 0.009), 0.0048) * step(abs(y - 0.0095), 0.0042);
  float mull = step(abs(dx - 0.009), 0.0005) + step(abs(y - 0.0095), 0.0005);
  float loft = step(abs(dx), 0.0026) * step(abs(y - 0.0245), 0.0024);
  vec3 glass = hz * 0.35 + alp_A * 0.08;
  vec3 wl = mix(glass, warm * (1.15 + 0.35 * smoothstep(0.014, 0.005, y)), flick);
  c = mix(c, wl, (win * (1.0 - clamp(mull, 0.0, 1.0) * 0.8) + loft * 0.85) * (1.0 - roofSnow));
  // Plank door.
  float door = step(abs(dx + 0.010), 0.0042) * step(y, 0.0135) * step(0.0, y);
  c = mix(c, wood * (0.55 + 0.25 * step(0.5, fract(dx * 700.0))), door);
  c += lanG;
  return mix(col, c, cov);
}

// Layer 3: the far shore. A stand of varied trees (snow clumps on spruce tiers, golden larches, silver
// snags), a snow bank with boulders along the waterline, a fallen spruce, reed beds, a moose at the
// water's edge, and the cabin with its outbuildings.
vec3 alp_shore(vec2 uv, vec3 col, vec3 aL, vec3 hz, float br, float full) {
  vec2 p = sc_world(uv, 0.6);
  if (p.y > alp_L + 0.15) return col;
  float x = p.x;
  float y = p.y - alp_L;
  float pix = 1.0 / u_res.y;
  float aa = sc_aa();
  if (y < 0.09) {
    float dc = x - alp_cabX;
    float clump = sc_n1(x * 3.1 + 21.0) * 0.65 + sc_n1(x * 7.3 + 4.0) * 0.35;
    float th = 0.022 + 0.045 * smoothstep(0.35, 0.8, clump) + 0.018 * smoothstep(0.15, 0.85, abs(x));
    th *= mix(0.2, 1.0, smoothstep(0.035, 0.085, abs(dc)));
    vec4 tr = alp_trees(x, 105.0, th, 5.0);
    float hT = 0.002 + tr.x;
    float bank = 0.0022 + 0.0014 * sc_n1(x * 60.0) + 0.004 * (1.0 - smoothstep(0.02, 0.07, abs(dc)));
    // Night snow light, and the same snow by day.
    vec3 snowN = (vec3(0.6, 0.65, 0.78) * 0.10 + aL * 0.10) * br;
    vec3 warmB = vec3(1.0, 0.6, 0.28) * 0.16 * br * alp_on * exp(-abs(dc - 0.008) / 0.025);
    float tc = sc_below(y, hT);
    if (tc > 0.0) {
      float D = max(hT - y, 0.0);
      float tip = 1.0 - smoothstep(0.0012, 0.0038, D);
      float lSide = smoothstep(-0.35, 0.6, tr.y * alp_lx);
      float tall = smoothstep(0.012, 0.03, tr.z);
      vec3 c = u_c0 * 0.12 + mix(u_c1, u_c2, 0.5) * 0.03;
      c += (vec3(0.55, 0.6, 0.7) * 0.10 + aL * 0.10) * br * tip * (0.3 + 0.7 * lSide) * tall * 0.5;
      c += aL * exp(-D / (1.2 * pix)) * 0.05 * br;
      // Day: dark spruce greens, the sun side of each tree catching light.
      vec3 pine = mix(vec3(0.045, 0.10, 0.075), vec3(0.075, 0.115, 0.06), fract(tr.z * 911.0));
      c = mix(c, alp_lit(pine, 0.8, (0.15 + 0.85 * lSide) * (0.45 + 0.55 * tip), p.y), alp_dm);
      if (tr.w < 0.9) {
        // Snow lying in clumps on the upper side of some spruce tiers (on the stand's outline).
        float st = (0.0014 + 0.001 * fract(tr.z * 53.0)) * step(0.25, tr.w);
        float sn = (1.0 - smoothstep(st - aa * 0.7, st + aa * 0.7, D)) * smoothstep(1.0, 2.0, st / pix);
        c = mix(c, mix(snowN * (0.7 + 0.5 * lSide), alp_lit(vec3(0.88, 0.91, 0.97), 0.8, 0.25 + 0.75 * lSide, p.y), alp_dm) + warmB * 0.5, sn);
      } else if (tr.w < 1.5) {
        // Larch: a slimmer conifer still holding its autumn needles, gold by day.
        vec3 gold = vec3(0.50, 0.35, 0.11) * (0.85 + 0.3 * fract(tr.z * 31.0));
        c = mix(c * 1.1, alp_lit(gold, 0.75, (0.15 + 0.85 * lSide) * (0.5 + 0.5 * tip), p.y), alp_dm);
      } else {
        // A dead snag, weathered silver.
        c = mix(u_c0 * 0.1 + aL * 0.04 * br, alp_lit(vec3(0.46, 0.43, 0.40), 0.8, 0.2 + 0.7 * lSide, p.y), alp_dm);
      }
      col = mix(col, mix(c, hz, 0.10 + 0.1 * alp_dm), tc);
    }
    // Snow bank at the waterline, warmed near the cabin when its lights are on.
    float bk = sc_below(y, bank);
    if (bk > 0.0) {
      float bSh = 0.6 + 0.4 * smoothstep(bank - 0.003, bank, y);
      vec3 bankC = mix(snowN * bSh, alp_lit(vec3(0.88, 0.91, 0.97), 0.8, 0.7 * bSh, p.y), alp_dm) + warmB;
      // A dark, undercut line where the bank meets the water.
      bankC *= 0.55 + 0.45 * smoothstep(0.0, 0.0009, y);
      col = mix(col, mix(bankC, hz, 0.1 + 0.1 * alp_dm), bk);
    }
    if (y < 0.018) {
      vec3 rockC = mix(u_c0 * 0.08 + aL * 0.02 * br, alp_lit(vec3(0.23, 0.22, 0.21), 0.7, 0.5, p.y), alp_dm);
      vec3 snowC = mix(snowN, alp_lit(vec3(0.88, 0.91, 0.97), 0.85, 0.75, p.y), alp_dm) + warmB;
      // Boulders along the waterline (one to a cell, about half the cells), snow on their crowns.
      float bc = floor(x * 30.0);
      float bq = hash11(bc * 3.3 + 1.7);
      float brr = (0.0024 + 0.0028 * fract(bq * 13.3)) * step(0.62, bq) * smoothstep(0.03, 0.05, abs(dc - 0.045));
      float bdx = (x - (bc + 0.3 + 0.4 * fract(bq * 7.1)) / 30.0) / max(brr, 0.0001);
      float bTop = 0.0003 + brr * 0.8 * sqrt(max(1.0 - bdx * bdx, 0.0));
      float bo = sc_below(y, bTop) * step(abs(bdx), 1.0) * step(0.0001, brr);
      float bsn = smoothstep(-aa * 0.5, aa * 0.5, y - bTop + brr * (0.38 + 0.1 * sin(bdx * 5.0 + bq * 9.0)));
      col = mix(col, mix(rockC * (0.8 + 0.4 * smoothstep(0.0, 1.0, -bdx * alp_lx)), snowC, bsn), bo);
      // A fallen spruce lying down the bank into the shallows, its root plate up the slope; snow
      // along its top.
      if (x > 0.27 && x < 0.345 && full > 0.5) {
        vec2 lp = vec2(x - 0.284, y - 0.0066);
        vec2 lv = vec2(0.052, -0.0054);
        vec2 lr = lp - lv * clamp(dot(lp, lv) / dot(lv, lv), 0.0, 1.0);
        float logD = min(length(lr) - 0.001, length((lp + vec2(0.0032, -0.0008)) / vec2(1.0, 1.3)) - 0.0028);
        vec3 bark = mix(u_c0 * 0.07 + aL * 0.03 * br, alp_lit(vec3(0.24, 0.19, 0.15), 0.7, 0.3 + 0.6 * smoothstep(-0.0008, 0.0008, lr.y), p.y), alp_dm);
        col = mix(col, mix(bark, snowC, smoothstep(0.0002, 0.0007, lr.y)), smoothstep(aa * 0.7, -aa * 0.7, logD));
      }
      // Reed beds standing in the shallows: dry stalks swaying a little, a few cattail heads.
      float rz = smoothstep(0.62, 0.76, sc_n1(x * 7.0 + 3.0)) + smoothstep(0.03, 0.01, abs(dc + 0.075));
      if (rz > 0.0 && y < 0.009) {
        float rc = floor(x * 520.0);
        float rh = hash11(rc * 1.9 + 7.0);
        float rH = (0.0016 + 0.0068 * rh * rh * rh) * min(rz, 1.0);
        float ry = y / rH;
        float rx = x - (rc + 0.5 + 0.6 * (fract(rh * 7.0) - 0.5)) / 520.0 - ((rh - 0.5) * 0.0022 + sin(u_time * 0.5 + rc * 0.37) * 0.0004) * ry * ry;
        float rw = 0.0004 * (1.0 - 0.5 * ry) + 0.0005 * step(0.8, rh) * smoothstep(0.62, 0.66, ry) * (1.0 - smoothstep(0.86, 0.9, ry));
        float reed = clamp((rw + 0.5 * pix - abs(rx)) / pix, 0.0, 1.0) * step(ry, 1.0) * step(1.0 - 0.8 * min(rz, 1.0), fract(rh * 3.3));
        vec3 rC = mix(u_c0 * 0.07 + aL * 0.04 * br * ry, alp_lit(vec3(0.52, 0.42, 0.26) * (0.8 + 0.4 * fract(rh * 11.0)), 0.75, 0.4 + 0.5 * ry, p.y), alp_dm);
        col = mix(col, rC, reed);
      }
      // The moose, at the water's edge east of the bay, now and then lowering its head to drink.
      if (abs(x - 0.44) < 0.016 && y < 0.017) {
        float s = fract(u_time / 53.0 + 0.2);
        float drink = smoothstep(0.6, 0.68, s) * (1.0 - smoothstep(0.9, 0.98, s));
        float md = alp_moose(vec2(x - 0.44, y - 0.0003) / 0.001, drink);
        float mpx = pix / 0.001;
        float mo = smoothstep(mpx * 0.75, -mpx * 0.75, md);
        vec3 mC = mix(u_c0 * 0.05 + vec3(0.006), alp_lit(vec3(0.10, 0.07, 0.05), 0.6, 0.35, p.y), alp_dm);
        // Rim of sky light along its back at night.
        mC += mix(aL * 0.06 * br, alp_K * 0.06, alp_dm) * smoothstep(-2.0 * mpx, 0.0, md) * step(9.0, (y - 0.0003) / 0.001);
        col = mix(col, mix(mC, hz, 0.08), mo);
      }
    }
  }
  return alp_cabin(p, col, aL, hz, br, full);
}

// All land above the shoreline over the given sky: called once, with the mirrored coordinate for
// lake pixels (full = 0 there, which only skips the tiniest details).
vec3 alp_land(vec2 uv, vec3 sky, vec3 aL, vec3 sL, vec3 hz, float br, float full) {
  if (uv.y > alp_L + 0.34 * alp_hm) return sky;
  float t = u_time;
  vec3 col = alp_far(uv, sky, sL, hz, br, full);
  if (uv.y > alp_L + 0.19) return col;
  float x = (uv.x - 0.5) * sc_aspect();
  // Valley fog drifting between the far peaks and the forested range (thicker around dawn).
  float drift = vnoise(vec2(x * 2.6 - t * 0.02, uv.y * 11.0 + t * 0.01));
  vec3 mc = alp_mistC(hz, x);
  float vf = exp(-max(uv.y - alp_L - 0.03, 0.0) / (0.03 + 0.02 * alp_mist)) * smoothstep(0.19, 0.13, uv.y - alp_L);
  col = mix(col, mc * 1.05, vf * (0.25 + 0.35 * drift) * (0.7 + 0.35 * alp_mist));
  col = alp_mid(uv, col, aL, hz, br);
  // Low mist hugging the tree line.
  float lm = exp(-abs(uv.y - alp_L - 0.014) / 0.012);
  col = mix(col, mc, lm * (0.16 + 0.2 * drift) * (1.0 + 1.6 * alp_mist));
  return alp_shore(uv, col, aL, hz, br, full);
}

// A few hawks soaring in slow circles in the daytime sky, off to the sides of the timer (no loops:
// one bird per grid cell, and its circle stays inside the cell).
vec3 alp_birds(vec2 uv, vec3 col) {
  float vis = clamp(u_day * 1.5 + u_golden * 0.5, 0.0, 1.0) * smoothstep(0.17, 0.25, abs(uv.x - 0.5));
  if (vis <= 0.0 || uv.y < 0.6 || uv.y > 0.9) return col;
  vec2 w = vec2((uv.x - 0.5) * sc_aspect(), uv.y);
  vec2 cs = vec2(0.11, 0.075);
  vec2 id = floor(w / cs);
  float h = hash21(id + 4.3);
  if (h < 0.84) return col;
  float a = u_time * (0.09 + 0.05 * h) * (h > 0.92 ? 1.0 : -1.0) + h * 40.0;
  vec2 f = w - (id + 0.5 + vec2(cos(a), sin(a) * 0.4) * 0.22) * cs;
  float s = 0.0042 + 0.0025 * fract(h * 13.0);
  float flap = sin(u_time * 9.0 + h * 50.0) * smoothstep(0.6, 0.9, sin(u_time * 0.5 + h * 17.0));
  float ax = abs(f.x) / s;
  float yw = s * (ax * (0.85 + 0.5 * flap) - ax * ax * (0.65 + 0.3 * flap));
  float th = (0.25 + 0.75 * (1.0 - ax) * (1.0 - ax)) / u_res.y;
  float b = (1.0 - smoothstep(th, th + 1.1 / u_res.y, abs(f.y - yw))) * (1.0 - smoothstep(0.85, 1.0, ax));
  return mix(col, mix(vec3(0.05, 0.06, 0.09), vec3(0.09, 0.05, 0.07), u_golden), b * vis * 0.85);
}

// The cabin's dock, drawn on the water: a walkway out from the bank to a T-head, snow lying on the
// boards, dark plank fronts and posts standing in their own wavering reflections, a lantern on the
// end post (lit with the cabin), and a red canoe moored in front. x: world x relative to the cabin
// (shore depth), d: depth below the shoreline (uv).
float alp_dockPosts(float x, float d, float aa) {
  float px = min(min(abs(x - 0.035), abs(x - 0.057)), abs(x - 0.079));
  float post = (1.0 - smoothstep(0.00055, 0.00055 + aa, px)) * step(0.0098, d) * step(d, 0.0128);
  float front = alp_box(vec2(x - 0.057, d - 0.0104), vec2(0.024, 0.0006), aa * 0.5);
  return max(post, front);
}

vec3 alp_jetty(vec3 col, float x, float d, float br) {
  float aa = sc_aa();
  float pix = 1.0 / u_res.y;
  float t = u_time;
  vec3 warm = vec3(1.0, 0.6, 0.28) * 0.08 * br * alp_on;
  vec3 wood = mix(vec3(0.035, 0.028, 0.028) + warm, alp_lit(vec3(0.33, 0.26, 0.19), 0.8, 0.55, alp_L), alp_dm);
  vec3 snow = mix(mix(u_c1, u_c2, 0.5) * 0.3 * br + warm * 2.0, alp_lit(vec3(0.88, 0.91, 0.97), 0.85, 0.75, alp_L), alp_dm);
  vec3 red = mix(vec3(0.05, 0.02, 0.02) + warm * 0.5, alp_lit(vec3(0.60, 0.13, 0.06), 0.8, 0.65, alp_L), alp_dm);
  // Reflections below the posts' waterline: the posts and the dock's dark front, wavering.
  float dW = 0.0128;
  float dmr = 2.0 * dW - d;
  float xr = x + sin(d * 2600.0 - t * 1.6) * 0.0005 * smoothstep(dW, dW + 0.004, d);
  col = mix(col, col * 0.45 + wood * 0.2, alp_dockPosts(xr, dmr, aa) * step(dW, d) * 0.8);
  // Walkway out from the bank (widening a little toward the viewer) and the T-head across its end,
  // their tops under snow; the boards' dark front faces and the posts.
  float hw = 0.0021 + d * 0.06;
  float walk = (1.0 - smoothstep(hw - aa * 0.5, hw + aa * 0.5, abs(x - 0.050))) * step(d, 0.0076);
  float head = alp_box(vec2(x - 0.057, d - 0.0087), vec2(0.024, 0.0011), aa * 0.5);
  float edge = smoothstep(hw - 0.0006, hw, abs(x - 0.050)) * walk;
  col = mix(col, mix(snow * (0.85 + 0.15 * smoothstep(0.0076, 0.009, d)), wood * 0.7, edge), max(walk, head));
  col = mix(col, wood * 0.55, alp_dockPosts(x, d, aa) * (1.0 - head));
  // The lantern on the end post, and its reflection trailing down the water.
  float lpx = x - 0.0795;
  col = mix(col, wood * 0.5, (1.0 - smoothstep(0.00045, 0.00045 + aa, abs(lpx))) * step(0.004, d) * step(d, 0.0077));
  float lg = exp(-length(vec2(lpx, d - 0.0042)) / 0.0009);
  float rg = exp(-length(vec2(lpx + sin(d * 2500.0 - t * 2.0) * 0.0006, (d - 0.0214) * 0.3)) / 0.0011) * step(0.0135, d);
  col += vec3(1.0, 0.62, 0.30) * (lg * 1.4 + rg * 0.45) * alp_on * br;
  // Canoe moored along the T-head: slim hull with upturned ends; its reflection below the waterline.
  float cu = (x - 0.058) / 0.0128;
  float dy = 0.0152 - d;
  float top = 0.0013 + 0.0016 * cu * cu * cu * cu;
  float hull = step(abs(cu), 1.0) * (1.0 - smoothstep(top - aa, top + aa, abs(dy))) * (1.0 - smoothstep(0.8, 1.0, abs(cu)) * step(0.0, -dy));
  float gun = smoothstep(top - 3.0 * aa, top - aa, dy);
  col = mix(col, mix(red * (1.0 + 0.5 * gun), col * 0.6 + red * 0.35, step(dy, 0.0)), hull);
  return col;
}

// A loon at screen-world offset w from its waterline centre (sz = perspective scale, hs = heading
// -1 left .. +1 right): (bird coverage, reflection coverage, light catching its back).
vec3 alp_loon(vec2 w, float sz, float hs) {
  float aa = sc_aa();
  float bl = 0.16 * sz;
  float bh = 0.048 * sz;
  float body = smoothstep(aa, -aa, (length(vec2((w.x + hs * 0.25 * bl) / bl, abs(w.y) / bh)) - 1.0) * bh);
  vec2 hd = w - vec2(hs * 0.74 * bl, 1.6 * bh);
  float head = smoothstep(aa, -aa, length(hd * vec2(0.75, 1.0)) - 0.62 * bh);
  float bill = smoothstep(aa, -aa, abs(hd.y + 0.1 * bh) - 0.12 * bh) * step(0.0, hd.x * hs) * step(hd.x * hs, 1.5 * bh);
  float neck = smoothstep(aa, -aa, abs(w.x - hs * 0.64 * bl) - 0.34 * bh) * step(w.y, 1.6 * bh);
  float up = max(max(body, head), max(neck, bill)) * step(0.0, w.y);
  return vec3(up, body * step(w.y, 0.0), body * smoothstep(0.45, 0.9, w.y / bh));
}

// Foreground rock outcrop rising toward the screen edge (e = distance from the edge) plus a low
// boulder: (height, slope d/de), angular from piecewise-linear noise.
vec2 alp_rockTop(float e, float s) {
  vec2 a = alp_l1d(e * 8.0 + s * 7.0);
  vec2 b = alp_l1d(e * 21.0 + s * 3.0);
  vec2 c = alp_l1d(e * 55.0 + s);
  float r = a.x * 0.6 + b.x * 0.3 + c.x * 0.1;
  float dr = a.y * 4.8 + b.y * 6.3 + c.y * 5.5;
  float ea = exp(-e / 0.16);
  float A = -0.06 + 0.25 * ea;
  float bw = e - 0.25 - 0.03 * s;
  float B = 0.07 - 3.2 * bw * bw;
  vec2 m = A > B ? vec2(A, -1.5625 * ea) : vec2(B, -6.4 * bw);
  return vec2(m.x + (r - 0.5) * 0.055, m.y + dr * 0.055);
}

// Big foreground spruce in the corner frame q (aa = anti-alias width in that frame).
// Returns (coverage, snow on the whorls, edge light, inner shade).
vec4 alp_spruce(vec2 q, float cx, float y0, float y1, float seed, float aa) {
  float hgt = y1 - y0;
  float v = (y1 - q.y) / hgt;
  if (v < -0.02 || v > 1.2) return vec4(0.0);
  float t = u_time;
  float vc = clamp(v, 0.0, 1.0);
  float sway = (sin(t * 0.33 + seed * 4.0) + 0.4 * sin(t * 0.71 + seed)) * 0.004 * (1.0 - vc) * (1.0 - vc);
  float dx = q.x - cx - sway;
  float adx = abs(dx);
  float side = step(0.0, dx);
  float W = hgt * 0.19 * pow(max(v, 0.0), 0.9);
  float an = adx / max(W, 0.0001);
  float tiers = 16.0 + floor(hash11(seed) * 4.0);
  // Whorl phase: branch tips droop outward; rounded needle clumps hang from each whorl's lower edge.
  float lq = adx * 115.0 + seed * 3.1 + side * 0.5;
  float lf = fract(lq) * 2.0 - 1.0;
  float lobe = (1.0 - lf * lf) * (0.4 + 0.6 * hash11(floor(lq) + seed * 7.0));
  // A fringe of needle tips hanging from each whorl's lower edge (fading out before it gets finer
  // than a few pixels).
  float nd = abs(fract(adx * 420.0 + v * 9.0) * 2.0 - 1.0) * smoothstep(2.0, 4.0, 1.0 / (420.0 * aa));
  float tv = v * tiers + side * 0.45 - an * 0.9 * (0.5 + 0.5 * vc) - (lobe * 0.12 + nd * 0.07) * smoothstep(0.2, 0.5, an);
  float tier = floor(tv);
  float fr = tv - tier;
  float rw = hash11(tier * 3.3 + seed * 11.0 + side * 5.0);
  float wsc = W * (0.74 + 0.46 * rw);
  float w = wsc * (0.52 + 0.48 * pow(fr, 0.6)) * (1.0 + 0.05 * abs(fract(q.y * 300.0 + adx * 60.0) * 2.0 - 1.0) * smoothstep(2.0, 4.0, 1.0 / (300.0 * aa)));
  float cov = (1.0 - smoothstep(w - aa, w + aa, adx)) * smoothstep(-0.02, 0.0, v);
  float tk = 0.0055 * smoothstep(0.0, 0.12, v);
  cov = max(cov, (1.0 - smoothstep(tk - aa, tk + aa, adx)) * step(0.0, v));
  // Snow hugging the slanted upper edge of every whorl: a lumpy band with a crisp lower edge
  // (some whorls carry more, a few are bare).
  float frE = pow(clamp((adx / wsc - 0.52) / 0.48, 0.0, 1.0), 1.667);
  float tr = hash11(tier * 5.7 + seed * 3.0 + side * 2.0);
  float st = (0.09 + 0.22 * sc_n1(adx * 90.0 + seed * 5.0 + tier * 1.7)) * smoothstep(0.12, 0.4, an) * (1.0 - smoothstep(0.5, 0.9, frE));
  st *= step(0.18, tr) * (0.55 + 0.6 * tr);
  float fe = tiers * aa / hgt;
  float snow = (1.0 - smoothstep(frE + st - fe, frE + st + fe, fr)) * smoothstep(0.04, 0.14, vc) * smoothstep(0.02, 0.06, st);
  float rim = smoothstep(w - 0.006, w, adx) * (1.0 - smoothstep(0.55, 0.9, fr));
  float shade = mix(0.5, 1.0, smoothstep(0.0, 0.8, an)) * mix(1.0, 0.65, smoothstep(0.5, 1.0, fr));
  shade *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.12, fr - frE - st)) * (1.0 - snow);
  return vec4(cov, snow * cov, rim * cov, shade);
}

// Foreground frame scale: full size on desktop, uniformly smaller on narrow screens.
float alp_fgScale() {
  return clamp(0.5 * sc_aspect() / 0.89, 0.55, 1.1);
}

// Layer 5: framing foreground at the far left and right edges (rocks + spruces, fox tracks on the
// right-hand snow cap, an owl in the right-hand spruce), drawn in a frame anchored to each bottom
// corner so it never reaches the centre.
vec3 alp_fg(vec2 uv, vec3 col, float br) {
  float halfW = 0.5 * sc_aspect();
  vec2 p = sc_world(uv, 1.0);
  float fs = alp_fgScale();
  vec2 q = vec2(halfW - abs(p.x), p.y) / fs;
  float e = q.x;
  if (e > 0.42) return col;
  float aa = sc_aa() / fs;
  float s = p.x < 0.0 ? 0.0 : 1.0;
  float sg = 1.0 - 2.0 * s;   // screen direction of +q.x
  vec3 aL = alp_aurLight(p.x);
  vec3 dark = u_c0 * 0.07 + vec3(0.004, 0.005, 0.008);
  // Night snow on the boughs and rocks catches the sky's own light (the aurora's colour overhead).
  vec3 sL = texture2D(u_skyTex, vec2(uv.x, 0.7)).rgb;
  vec3 snowLit = (vec3(0.60, 0.65, 0.78) * 0.12 + aL * 0.08 + sL * sL * 1.1) * br;

  // Spruces rooted well below the rock line (the inner one only where there is room). Their roots:
  // alp_rockTop(c, s).x at each trunk, precomputed (saves two inlined copies).
  float c1 = 0.055 + 0.02 * s;
  float c2 = 0.175 - 0.03 * s;
  vec4 tA = alp_spruce(q, c1, mix(0.1078, 0.1121, s) - 0.05, 0.80 - 0.06 * s, 1.0 + s, aa);
  vec4 tB = alp_spruce(q, c2, mix(0.0511, 0.0489, s) - 0.05, 0.56 - 0.07 * s, 3.0 + s, aa);
  tB *= step(0.55, halfW);
  bool wA = tA.x >= tB.x;
  vec4 tr = wA ? tA : tB;
  // Which half of the winning tree faces the sun.
  float sideL = smoothstep(-0.012, 0.012, (q.x - (wA ? c1 : c2)) * sg * alp_lx);

  // Rock outcrop: angular facets, cracks, a snow cap with a crisp wavy edge, rim light.
  vec2 R = alp_rockTop(e, s);
  float rc = 1.0 - smoothstep(R.x - aa, R.x + aa, q.y);
  float D = max(R.x - q.y, 0.0);
  float u = e + D * 0.6 + D * D * 2.0;
  float ph = u * 7.0 + alp_l1d(u * 2.5 + s * 9.0).x * 2.5;
  float fr = fract(ph);
  float sp = 0.3 + 0.35 * hash11(floor(ph) + s * 3.0);
  float pa = 7.0 * aa * 1.5;
  float lit = smoothstep(0.0, pa, fr) * (1.0 - smoothstep(sp - pa, sp + pa, fr));
  float topLit = smoothstep(-0.3, 0.3, -alp_lx * R.y * sg);
  lit = mix(lit, topLit, 1.0 - smoothstep(0.004, 0.02, D)) * (1.0 - smoothstep(0.0, 0.14, D));
  float crack = (1.0 - smoothstep(0.0, pa * 1.6, fr)) * smoothstep(0.01, 0.03, D);
  // Joints split every facet into blocks (staggered facet to facet), each a little different.
  float fc = floor(ph);
  float jq = D * 15.0 + hash11(fc * 5.1 + s * 2.0) * 0.8;
  float jf = fract(jq);
  float blk = hash11(floor(jq) * 7.7 + fc * 1.3 + s * 5.0);
  float jaa = 15.0 * aa * 1.5;
  float joint = (1.0 - smoothstep(0.0, jaa, jf)) * smoothstep(0.02, 0.04, D);
  crack = max(crack, joint * 0.8);
  vec3 rock = dark * mix(0.9, 1.9, lit) * (1.0 - 0.5 * crack) + aL * 0.012 * lit * br;
  // Day: speckled granite, lichen patches (sage and rust) and a snow ledge on some block tops.
  float lich = vnoise(q * vec2(420.0, 300.0) + s * 13.0);
  float lp = vnoise(q * vec2(70.0, 48.0) + s * 3.0 + fc);
  vec3 gran = vec3(0.22, 0.212, 0.20) * (0.85 + 0.3 * lich) * (0.82 + 0.3 * blk);
  gran = mix(gran, mix(vec3(0.27, 0.28, 0.20), vec3(0.32, 0.25, 0.16), step(0.5, blk)), smoothstep(0.64, 0.72, lp) * (0.25 + 0.35 * lich));
  gran *= 1.0 - 0.6 * crack;
  rock = mix(rock, alp_lit(gran, 0.6 + 0.25 * lit, 0.3 + 0.7 * lit, p.y), alp_dm);
  float ledge = (1.0 - smoothstep(0.1 + 0.25 * blk - jaa, 0.1 + 0.25 * blk, jf)) * step(0.55, blk) * smoothstep(0.03, 0.05, D) * (1.0 - smoothstep(0.1, 0.16, D));
  float capN = vnoise(vec2(e * 38.0 + s * 7.0, q.y * 11.0));
  float capD = 0.005 + 0.013 * capN;
  float cap = 1.0 - smoothstep(capD - aa, capD + aa, D);
  float capL = 0.62 + 0.38 * smoothstep(capD, 0.0, D);
  // A fox's line of tracks across the right-hand cap: paired prints, shadowed dimples in the snow.
  vec2 fp = vec2(fract(e / 0.013) - 0.5, (D - 0.0042 - 0.0011 * (2.0 * step(0.5, fract(e / 0.026)) - 1.0)) / 0.013);
  float fox = smoothstep(1.0, -1.0, (length(fp / vec2(0.1, 0.065)) - 1.0) * 0.0013 / aa) * s * step(0.07, e) * step(e, 0.34) * smoothstep(0.7, 1.4, 0.0013 / aa);
  capL *= 1.0 - 0.3 * fox;
  cap = max(cap, ledge * (1.0 - joint));
  rock = mix(rock, mix(snowLit * capL, alp_lit(vec3(0.9, 0.93, 0.98), 0.75 * capL, 0.3 + 0.6 * topLit, p.y), alp_dm), cap);
  rock += mix(aL * 0.06 * br, alp_K * (0.1 * topLit * alp_sunV(p.y)), alp_dm) * exp(-D / (2.0 * aa));
  // Dry grass tufts poking through the snow along the rock tops, in clumps.
  float gx = e * 230.0;
  float gh = hash11(floor(gx) * 1.7 + s * 31.0);
  float gcl = smoothstep(0.45, 0.8, sc_n1(e * 11.0 + s * 5.0));
  float by = (q.y - R.x + 0.003) / (0.003 + 0.013 * gh * gh * gcl);
  float bx = fract(gx) - 0.5 - (gh - 0.5) * 0.9 * by * by;
  float bw = 0.3 * (1.0 - by);
  float gaa = 230.0 * aa;
  float grass = step(0.0, by) * (1.0 - smoothstep(bw - gaa, bw + gaa, abs(bx))) * step(0.05, gcl) * step(0.25, gh);
  vec3 grassC = mix(dark * 1.3 + aL * 0.03 * br * by, alp_lit(vec3(0.42, 0.34, 0.17) * (0.75 + 0.5 * gh), 0.7, 0.35 + 0.65 * by, p.y), alp_dm);

  vec3 needles = dark * tr.w + mix(u_c1, u_c2, 0.5) * 0.05 * tr.w * tr.w + aL * 0.035 * br * tr.z;
  vec3 tree = mix(needles, snowLit * (0.55 + 0.45 * tr.w), tr.y);
  // Day: deep spruce green, the sun side brighter; the snow on the whorls sunlit.
  vec3 nD = alp_lit(vec3(0.045, 0.095, 0.060), 0.5 + 0.45 * tr.w, (0.1 + 0.7 * sideL) * tr.w + 0.3 * tr.z * sideL, p.y);
  vec3 sD = alp_lit(vec3(0.9, 0.93, 0.98), 0.55 + 0.35 * tr.w, 0.2 + 0.75 * sideL, p.y);
  tree = mix(tree, mix(nD, sD, tr.y), alp_dm);
  // Backlight: a low sun behind the frame spruces glows through their ragged edges.
  float bk = exp(-length(p - vec2((u_sun.x - 0.5) * sc_aspect(), u_sun.y)) / 0.1) * clamp(u_golden * 1.5, 0.0, 1.0);
  tree += alp_K * bk * (0.08 + 0.9 * tr.z) * alp_dm;
  col = mix(col, rock, rc);
  col = mix(col, grassC, grass);
  float drape = 0.006 + 0.012 * capN;
  col = mix(col, tree, tr.x * (1.0 - rc * smoothstep(drape, drape + 0.004, D)));
  // A great grey owl perched on a bough of the right-hand spruce, watching the lake: barred grey
  // plumage, a pale facial disc, ear tufts; its eyes catch the light at night, and now and then it
  // blinks.
  vec2 o = (q - vec2(c1 + 0.034, 0.425)) / 0.001;
  if (s > 0.5 && abs(o.x) < 9.0 && o.y > -5.0 && o.y < 30.0) {
    float od = (length((o - vec2(0.0, 10.0)) / vec2(6.6, 10.5)) - 1.0) * 6.6;
    od = min(od, length(o - vec2(0.0, 21.5)) - 6.0);
    od = min(od, length(vec2(abs(o.x) - 3.6, o.y - 26.6)) - 1.6);
    od = min(od, max(abs(o.x) - 2.0 - 0.15 * o.y, abs(o.y + 1.5) - 2.8));
    float oaa = aa * 700.0;
    float owl = smoothstep(oaa, -oaa, od);
    float disc = smoothstep(oaa, -oaa, length((o - vec2(0.0, 21.0)) / vec2(1.0, 0.9)) - 4.7);
    vec2 ey = vec2(abs(o.x) - 2.1, o.y - 21.9);
    float blink = step(0.035, fract(u_time / 11.0 + 0.4));
    float eye = smoothstep(oaa, -oaa, length(ey / vec2(1.0, mix(0.2, 1.0, blink))) - 1.05);
    float bar = 0.86 + 0.14 * step(0.5, fract(o.y * 0.42 + abs(o.x) * 0.12));
    vec3 owlN = dark * 1.6 + snowLit * 0.12 * smoothstep(-oaa * 3.0, 0.0, od) + aL * 0.02 * br;
    vec3 owlD = alp_lit(mix(vec3(0.33, 0.31, 0.29) * bar, vec3(0.55, 0.52, 0.48), disc * 0.8), 0.6, 0.25 + 0.6 * sideL, p.y);
    vec3 oc = mix(owlN, owlD, alp_dm);
    oc = mix(oc, mix(vec3(0.9, 0.6, 0.15) * (0.25 + 0.5 * br), alp_lit(vec3(0.75, 0.6, 0.1), 0.7, 0.6, p.y), alp_dm) * mix(0.15, 1.0, blink), eye);
    col = mix(col, oc, owl);
  }
  return col;
}

// Everything below the far peaks' top: the land, and the lake mirroring it.
vec3 alp_low(vec2 uv, vec3 sky, float br) {
  float t = u_time;
  float xs = (uv.x - 0.5) * sc_aspect();
  vec3 aL = alp_aurLight(xs);
  vec3 hz = mix(u_c1, u_c2, smoothstep(-0.6, 0.8, xs)) * 0.42 + mix(u_c3, u_c0, 0.5) * 0.12 + aL * 0.05 * br;
  // By day the haze is the real sky just above the horizon, so distant layers melt into it.
  vec3 hs = texture2D(u_skyTex, vec2(uv.x, alp_L + 0.035)).rgb;
  hz = mix(hz, 1.85 * hs * hs, clamp(u_day * 1.6 + u_golden, 0.0, 1.0));
  // Sky light over this spot (night: the aurora's own colour and movement) for snow and water,
  // gathered over a little width so the aurora's thin rays don't streak the snow.
  vec3 sl0 = texture2D(u_skyTex, vec2(uv.x - 0.06, 0.67)).rgb;
  vec3 sl1 = texture2D(u_skyTex, vec2(uv.x + 0.003, 0.70)).rgb;
  vec3 sl2 = texture2D(u_skyTex, vec2(uv.x + 0.065, 0.69)).rgb;
  vec3 sL = (sl0 * sl0 + sl1 * sl1 + sl2 * sl2) * 0.667;
  float pix = 1.0 / u_res.y;

  // Lake pixels sample the land at the mirrored coordinate, wobbled by ripples whose screen-space
  // slope stays below 1 so the reflection bends smoothly instead of breaking into stair steps.
  bool water = uv.y < alp_L;
  float d = max(alp_L - uv.y, 0.0);
  float zd = d + 0.004;
  float Z = 1.0 / zd;
  float X = xs * Z;
  float vis = smoothstep(9.0 * pix, 22.0 * pix, zd * zd);
  float vis2 = smoothstep(24.0 * pix, 50.0 * pix, zd * zd);
  float w1 = 0.0;
  float ph = 0.0;
  float ph2 = 0.0;
  float lane = 0.0;
  vec2 m = uv;
  vec3 base = sky;
  if (water) {
    w1 = vnoise(vec2(X * 0.25, Z * 0.35 - t * 0.05));
    ph = Z * 9.0 - t * 0.7 + w1 * 5.0;
    ph2 = Z * 23.0 - t * 1.3 + X * 0.9 + w1 * 3.0;
    // Wind lanes: long bands of breeze-ruffled water drifting slowly between glassy stretches.
    lane = smoothstep(0.5, 0.8, vnoise(vec2(X * 0.13 - t * 0.006, Z * 0.42 + 3.0)));
    float wamp = 0.4 + 1.1 * lane;
    float dy = (sin(ph) * 0.055 * vis + sin(ph2) * 0.015 * vis2) * zd * zd * wamp;
    float dxr = sin(ph * 0.5 + X * 0.4 + t * 0.3) * 0.012 * zd * zd * vis * wamp;
    m = vec2(uv.x + dxr, max(2.0 * alp_L - uv.y + dy, alp_L));
    // The sky's reflection: nearer water mirrors sky higher above the horizon than a flat mirror
    // would (the ripples tilt toward the viewer), so the aurora's light reaches the near water;
    // smeared vertically by the ripples, more in the wind lanes.
    float sy = alp_L + d * (1.0 + 2.2 * d) + dy * 3.0;
    float bl = 0.003 + 0.05 * d * (0.6 + lane);
    vec3 s0 = texture2D(u_skyTex, vec2(m.x, sy - bl)).rgb;
    vec3 s1 = texture2D(u_skyTex, vec2(m.x, sy)).rgb;
    vec3 s2 = texture2D(u_skyTex, vec2(m.x, sy + bl * 1.6)).rgb;
    base = (s0 * s0 + 2.0 * s1 * s1 + s2 * s2) * 0.5;
  }
  vec3 col = alp_land(m, base, aL, sL, hz, br, water ? 0.0 : 1.0);

  if (water) {
    // Reflectance: the far water is a near-perfect mirror; nearer, the dark water body shows through.
    // In the wind lanes the land's mirror image breaks up into the sky light they catch.
    col = mix(col, base * 1.3, lane * 0.75 * smoothstep(0.0, 0.03, d));    float fres = mix(0.94, mix(0.66, 0.5, u_day), smoothstep(0.0, alp_L, d));
    vec3 bodyN = u_c0 * 0.05 + hz * 0.05;
    // By day: glacial turquoise water (milky with rock flour), deepening away from the shallows.
    vec3 bodyD = mix(vec3(0.07, 0.42, 0.42), vec3(0.03, 0.26, 0.33), smoothstep(0.06, 0.24, d)) * (alp_A * 0.8 + alp_K * 0.35);
    col = mix(bodyN, bodyD, alp_dm) * (1.0 - fres) + col * fres;
    // Ripple facets and the thin bright crests catching the light (the aurora's colour at night).
    col *= 1.0 - 0.10 * vis * (0.5 + 0.5 * sin(ph + 0.6));
    float crest = pow(max(sin(ph + 1.9), 0.0), 24.0) * vis;
    float dash = 0.0;
    if (vis > 0.0) dash = smoothstep(0.58, 0.88, vnoise(vec2(X * 7.0, Z * 2.2 + t * 0.1))) * (0.5 + lane);
    col += (col * 1.1 + mix(sL * 0.5 * br, alp_A * 0.3, alp_dm)) * crest * dash * (0.6 + 0.4 * sin(t * 0.9 + X * 2.0));
    // Sun glitter path under a low sun that is clear of the peaks.
    float gw = 0.025 + d * 0.9;
    float gx = (xs - (u_sun.x - 0.5) * sc_aspect()) / gw;
    float path = exp(-gx * gx) * (0.6 + 0.6 * u_golden) * smoothstep(0.38, 0.5, u_sun.y) * (1.0 - 0.6 * smoothstep(0.45, 0.9, u_sunElev));
    float spk = pow(max(sin(ph2 + w1 * 4.0), 0.0), 10.0) * vis2 * (0.4 + 0.6 * dash);
    col += alp_K * (path * (crest * dash * 3.0 + spk * 1.2 + 0.08) + spk * lane * 0.12 * u_day) * alp_dm;
    // Bright waterline and a soft shimmer along the far shore.
    float sh = 0.55 + 0.45 * sc_n1(xs * 40.0 - t * 0.3 + 3.0 * sin(t * 0.2));
    col += mix(mix(sL, vec3(0.6), 0.3) * br, alp_A * 0.5 + alp_K * 0.15, alp_dm) * (exp(-d / (1.3 * pix)) * 0.10 + exp(-d / 0.004) * 0.05 * sh);
    // Warm window light trailing across the water, broken by the ripples.
    float wx0 = sc_world(uv, 0.6).x - alp_cabX;
    float wx = wx0 - 0.009 + sin(ph) * 0.002 * zd * 4.0;
    float streak = exp(-abs(wx) / (0.0025 + d * 0.02)) * exp(-d / 0.07);
    col += vec3(1.0, 0.62, 0.30) * streak * (0.5 + 0.5 * abs(sin(ph))) * 0.14 * br * alp_on;
    // Rising fish: now and then rings spread over the water (circles in the lake plane, kept about a
    // pixel thick on screen), off to the sides of the timer.
    vec2 fid = floor(vec2(X, Z) * 0.5);
    float fh = hash21(fid + 7.1);
    float fcy = t / (6.0 + 6.0 * fh) + fh * 9.0;
    float fage = fract(fcy);
    vec2 frel = vec2(X, Z) - (fid + 0.35 + 0.3 * hash22(fid + floor(fcy))) * 2.0;
    float fgr = 2.0 * length(vec2(frel.x * Z, frel.y * Z * Z)) + 1e-5;
    float rr = (0.06 + 0.5 * fage);
    float fr2 = dot(frel, frel);
    float rings = 1.0 - smoothstep(0.3 * pix, 1.4 * pix, abs(fr2 - rr * rr) / fgr);
    rings += 0.6 * step(0.3, fage) * (1.0 - smoothstep(0.3 * pix, 1.4 * pix, abs(fr2 - rr * rr * 0.36) / fgr));
    rings *= step(0.75, fh) * (1.0 - fage) * (1.0 - fage) * smoothstep(0.8 * pix, 2.5 * pix, rr / (Z * Z)) * smoothstep(0.1, 0.22, abs(uv.x - 0.5));
    col = mix(col, col * 1.4 + mix(sL * 0.05 * br, alp_A * 0.2, alp_dm), clamp(rings, 0.0, 1.0) * 0.7);
    // Pancake ice: round pans of new ice with raised white rims, drifting very slowly on the near
    // water toward the sides (circles in the lake plane, anti-aliased by their on-screen footprint,
    // faded out before they thin to slivers).
    if (abs(xs) > 0.3 && d > 0.07) {
      vec2 ip = vec2((X + t * 0.012) * 0.9, Z * 1.3);
      vec2 ic = floor(ip);
      float ih = hash21(ic + 31.0);
      vec2 io = ip - ic - 0.5 - (hash22(ic + 7.0) - 0.5) * 0.3;
      float ir = (0.16 + 0.2 * fract(ih * 7.3)) * step(0.62, ih) * smoothstep(0.3, 0.45, abs(xs));
      float ipx = pix * length(vec2(io.x * 0.9 * Z, io.y * 1.3 * Z * Z)) / max(length(io), 0.001);
      float pd = length(io * vec2(1.0, 1.0 + 0.3 * (ih - 0.8))) - ir * (1.0 + 0.07 * sin(io.x * 23.0 + io.y * 17.0 + ih * 40.0));
      float pan = smoothstep(ipx, -ipx, pd) * smoothstep(2.0, 5.0, ir / (1.3 * Z * Z * pix));
      float rim = smoothstep(-0.08 * ir - ipx, -0.08 * ir, pd);
      // Snow-dusted, with a sheen of the sky on the wet ice.
      vec3 iceC = mix(mix(sL, vec3(0.5), 0.3) * 0.75 * br + hz * 0.2, alp_lit(vec3(0.70, 0.78, 0.86), 0.85, 0.55, alp_L), alp_dm);
      iceC = mix(iceC, base, 0.4);
      col = mix(col, iceC * (0.8 + 0.3 * rim), pan * (0.7 + 0.25 * rim));
    }
    // A pair of loons paddling a slow loop off the left shore, trailing a V wake.
    float la = t * 0.011 + 1.0;
    vec2 lh = normalize(vec2(-1.3 * sin(la), cos(la)));
    vec2 lp = vec2(-7.3, 14.0) + vec2(1.3 * cos(la), sin(la));
    vec2 lr = vec2(X, Z) - lp;
    float along = -dot(lr, lh);
    vec2 ln = vec2(-lh.y, lh.x);
    float lat = dot(lr, ln);
    vec2 gg = sign(lat) * ln + 0.36 * lh;
    float wake = 1.0 - smoothstep(0.6 * pix, 2.0 * pix, abs(abs(lat) - 0.36 * along) / length(vec2(gg.x * Z, gg.y * Z * Z)));
    col = mix(col, col * 1.6 + hz * 0.2, wake * smoothstep(0.0, 0.15, along) * exp(-max(along, 0.0) / 2.4) * 0.9);
    float hs2 = clamp(lh.x * 3.0, -1.0, 1.0);
    vec2 lp2 = lp - lh * 0.55 + ln * 0.22;
    // Only the nearer bird is drawn at each pixel (one call site; they never overlap much).
    bool first = abs(xs - lp.x / lp.y) < abs(xs - lp2.x / lp2.y);
    vec2 lq = first ? lp : lp2;
    vec3 L = alp_loon(vec2(xs - lq.x / lq.y, uv.y - alp_L - 0.004 + 1.0 / lq.y), (first ? 1.0 : 0.9) / lq.y, hs2);
    col *= 1.0 - 0.55 * L.y;
    col = mix(col, mix(u_c0 * 0.04 + aL * 0.02 * br, alp_lit(vec3(0.03, 0.035, 0.04), 0.8, 0.4, alp_L), alp_dm), L.x);
    col += mix(sL * 0.08 * br, alp_K * 0.14, alp_dm) * L.z;
    // Mist banks drifting low over the far water (thicker around dawn, glowing with the low sun).
    float mn = vnoise(vec2(xs * 3.6 - t * 0.03, d * 38.0 + t * 0.01));
    col = mix(col, alp_mistC(hz, xs), exp(-d / (0.035 + 0.03 * alp_mist)) * (0.3 + 0.7 * smoothstep(0.3, 0.75, mn)) * (0.3 + 0.35 * alp_mist));
    if (d < 0.025 && abs(wx0 - 0.058) < 0.03) col = alp_jetty(col, wx0, d, br);
  }
  return col;
}

vec3 scene_alpine(vec2 uv, vec3 sky) {
  alp_setLight();
  float halfW = 0.5 * sc_aspect();
  float e = (halfW - abs(sc_world(uv, 1.0).x)) / alp_fgScale();
  bool nearEdge = e < 0.42;
  float br = alp_bright();
  vec3 col = sky;
  if (uv.y > alp_L + 0.34 * alp_hm) {
    col = alp_birds(uv, sky);
    if (!nearEdge || uv.y > 0.9) return col;
  } else {
    col = alp_low(uv, sky, br);
  }
  // One call site for the (large) foreground frame: D3D inlines every call.
  if (nearEdge) col = alp_fg(uv, col, br);
  return col;
}
`,
};
