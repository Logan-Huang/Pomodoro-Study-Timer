// Scene: Desert dusk (theme: sunset) — stratified red-rock mesas and wind-shaped dunes under the real
// sky; a low sun brings long shadows, glowing rims and dust in the air catching its light.
// In it: mesas cut into jointed slabs with varnish streaks, arched alcoves and fallen blocks on their
// talus; stepped plateaus on the horizon; ribbed, spined saguaros (blossoms, a woodpecker hole where an
// elf owl's eyes shine at night, a hawk on the crown); a foreground cluster of ocotillo, prickly pear,
// barrel cactus, bunchgrass and a boulder with a basking lizard; creosote, grass, hedgehog cacti and
// stones scattered over the dunes; a camp, a coyote that howls at night, three balloons, a stratus
// bank across the sun, a cratered crescent moon and the Milky Way with its dark rift.
// GLSL rules: GLSL ES 1.00, every helper in this file is prefixed "des_", entry point scene_desert(uv, sky).
// The landscape is painted front to back (des_terrain); the scene's sky is only computed where it shows.
// Compile time on Windows grows steeply with program size, so things that never share a pixel share
// one evaluation (the saguaros, the two dune layers, the hawk and the coyote, the ocotillo and the
// grass tufts, the balloons) and is composited at its own layer.
// Rendered at full device resolution: every edge is anti-aliased against its true (slope-aware)
// distance and fine detail (strata, joints, ripples, cactus ribs, areoles) fades out before it gets
// sub-pixel.
// Time of day: one key light (the shared sun by day, a crescent moon at night) with a colour, strength
// and height, plus a sky-fill colour, all computed once per pixel in scene_desert() and blended
// continuously from u_day / u_golden / u_sunElev / u_sun — every layer shades with the same factors.
export default {
  key: 'desert',
  name: 'Desert dusk',
  glsl: `
// ------------------------------------------------------------------ Desert dusk (des_*)
const float des_HZ = 0.236;               // far desert floor / horizon line (uv.y)
vec2 des_sun;                             // key light (far-layer world coords): the sun by day, the moon at night
vec2 des_sunW;                            // the real sun (can be below the horizon or above the screen)
float des_px;                             // one pixel in world units
float des_gap;                            // world x of the open valley the sun sets into
float des_D;                              // daylight 0..1
float des_G;                              // sunrise / sunset warmth 0..1
float des_N;                              // night-only sky objects (moon, milky way)
float des_kI;                             // direct key light on the terrain (0 once the sun is down)
float des_hi;                             // key height: 0 low and raking (backlit forms) .. 1 high (faces lit)
float des_bsh;                            // strength of the near butte's long shadow (low sun only)
float des_rim;                            // backlit rim-light strength
float des_lr;                             // 0 light from the left .. 1 from the right (dune slopes)
float des_ls;                             // -1 light from the left .. +1 from the right (sun / moon at infinity)
float des_gc;                             // how tightly the horizon glow gathers around the sun
float des_gI;                             // horizon glow strength
vec3 des_key;                             // key light colour
vec3 des_amb;                             // sky fill (shadow) colour
vec3 des_rimC;                            // rim light colour

// Amber accent pushed slightly toward red, so darkened yellows (break palette) fall to amber, not olive.
vec3 des_amber() { return u_a0 * vec3(1.0, 0.80, 0.66); }

// Sand colour: rose-amber under the night palette, warm ochre-orange by day.
vec3 des_sandAlb() { return mix(mix(vec3(0.86, 0.54, 0.36), u_a0, 0.12), mix(vec3(0.92, 0.43, 0.21), u_a0, 0.10), des_D); }

// Violet night-sky light (the palette's shadow colour).
vec3 des_skyL() { return mix(u_c3, u_c1, 0.4) + u_a2 * 0.06; }

// Light over the horizon: hot amber band gathered around the low sun (a faint even band at night),
// coral above, faint magenta higher, a soft bloom round the sun, and pale dusty haze by day.
vec3 des_glow(vec2 p, float bk) {
  float h = max(p.y - des_HZ, 0.0);
  float nr = mix(0.30, exp(-abs(p.x - des_sunW.x) * 1.5), des_gc);
  vec3 c = des_amber() * exp(-h / (0.028 + 0.045 * nr)) * (0.16 + 0.95 * nr * nr);
  c += u_a1 * exp(-h / (0.075 + 0.07 * nr)) * (0.08 + 0.30 * nr);
  c += u_a2 * exp(-h / 0.22) * (0.04 + 0.06 * nr);
  float d = length(vec2((p.x - des_sunW.x) * 0.75, p.y - des_sunW.y));
  vec3 bloom = mix(u_a0, vec3(1.0, 0.86, 0.62), 0.3) * exp(-d / 0.07) * 0.55 + u_a1 * exp(-d / 0.24) * 0.16;
  c = c * des_gI + bloom * des_G * bk;
  c += mix(des_amber(), vec3(1.0, 0.72, 0.38), 0.5) * exp(-h / 0.14) * des_G * (0.10 + 0.45 * nr) * des_gc;
  c += vec3(0.66, 0.56, 0.48) * exp(-h / 0.08) * 0.32 * des_D;
  return c * (0.65 + 0.35 * clamp(u_energy, 0.0, 1.0)) * (0.75 + 0.3 * u_intensity);
}

// Sky pass texel (decoded like skyColor() does, without stars or sun).
vec3 des_tex(vec2 q) {
  vec3 v = texture2D(u_skyTex, clamp(q, 0.0, 1.0)).rgb;
  return 2.0 * v * v;
}

// A low bank of stratus over the horizon, drifting across the setting / rising sun: two strands of
// lens-shaped segments with ragged tapering ends, fibrous along their length, the lower one thicker.
// Dusky mauve away from the sun; crossing it their undersides are molten gold, their edges glow and
// the thin parts let the disc show through.
vec4 des_clouds(vec2 p, float t) {
  vec4 acc = vec4(0.0);
  float dx = p.x - des_sunW.x;
  float nr = exp(-abs(dx) * 4.0);
  vec3 body = mix(u_a1, u_a2, 0.3) * 0.40 + des_amb * 0.22;
  vec3 gold = mix(u_a0, vec3(1.0, 0.88, 0.66), 0.45);
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float x = p.x * (1.0 + 0.35 * fi) + t * (0.0012 + 0.0007 * fi) + fi * 7.3;
    float n = vnoise(vec2(x * 3.0, fi * 3.7));
    float m = vnoise(vec2(x * 10.0, fi * 5.1 + 2.0));
    float th = (0.019 - 0.006 * fi) * smoothstep(0.22, 0.62, n) * (0.65 + 0.35 * m) * exp(-dx * dx / (0.16 - 0.04 * fi));
    float dy = p.y - (0.266 + 0.030 * fi + 0.0025 * (m - 0.5) + 0.012 * dx * (fi - 0.5));
    float thc = max(th, 1e-4);
    // Lens profile: flat-ish base, rounded top; fibres stretched along the strand.
    float prof = dy < 0.0 ? abs(dy) / (thc * 0.55) : dy / thc;
    float fib = 0.80 + 0.20 * sin(x * 70.0 + 9.0 * m + dy / thc * 1.5);
    float a = smoothstep(1.0, 0.45, prof) * fib * smoothstep(0.0012, 0.0035, th) * (0.66 - 0.12 * fi);
    float under = smoothstep(thc * 0.25, -thc * 0.5, dy);
    float edge = smoothstep(0.55, 1.0, prof);
    vec3 c = mix(body, gold * 1.3, nr * 0.55) + gold * (0.10 + 1.2 * nr) * (under + 0.6 * edge);
    a *= 1.0 - 0.35 * nr * edge;
    acc.rgb += (1.0 - acc.a) * a * c;
    acc.a += (1.0 - acc.a) * a;
  }
  return acc * des_G;
}

// A few birds riding thermals over the left mesas (day and golden hour): gull-winged silhouettes that
// foreshorten as they bank round their circles and flap now and then. Returns coverage.
float des_birds(vec2 p, float t) {
  float cov = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float ph = t * (0.16 - 0.03 * fi) + fi * 2.4;
    vec2 c = vec2(-0.66 + 0.19 * fi, 0.60 + 0.06 * fi) + vec2(cos(ph), 0.30 * sin(ph)) * (0.05 + 0.03 * fi);
    float sz = 0.0115 - 0.003 * fi;
    vec2 q = (p - c) / sz;
    if (abs(q.x) < 1.2 && abs(q.y) < 0.8) {
      q.x = abs(q.x) / (0.45 + 0.55 * abs(sin(ph)));
      float flap = 0.35 * sin(t * 7.0 + fi * 1.7) * smoothstep(0.7, 0.9, sin(t * 0.9 + fi * 2.0));
      float y = (0.30 + flap) * q.x - (0.55 + flap) * q.x * q.x;
      float th = 0.11 * (1.0 - q.x) + 0.03;
      float a = des_px / sz;
      float w = smoothstep(th + a, th - a, abs(q.y - y)) * smoothstep(1.0 + a, 1.0 - a, q.x);
      w = max(w, smoothstep(0.16 + a, 0.16 - a, length(q * vec2(1.0, 1.6))));
      cov = max(cov, w);
    }
  }
  return cov;
}

// Hot-air balloons that climb out of the valley after sunrise, drift high through the day and sink
// back behind the mesas at dusk: a striped envelope (pattern v: 0 amber and cream with a band, 1 rose
// and violet under a cream crown, 2 the three accents in turn) shaded round toward the sun (a glowing
// rim when the sun is low), a tiny basket, and now and then the burner lights the envelope from
// inside. c = centre, R = radius. Premultiplied + coverage.
vec4 des_balloon(vec2 p, vec2 c, float R, float v, float t) {
  vec2 q = (p - c) / R;
  if (abs(q.x) > 1.3 || q.y > 1.2 || q.y < -2.2) return vec4(0.0);
  float a = des_px / R;
  // Envelope half-width: a sphere above, tapering to the throat.
  bool top = q.y > -0.35;
  float w = top ? sqrt(max(1.0 - q.y * q.y, 0.0)) : mix(0.94, 0.26, clamp((-0.35 - q.y) / 1.05, 0.0, 1.0));
  float env = smoothstep(a, -a, max(top ? length(q) - 1.0 : abs(q.x) - w, -1.40 - q.y));
  float bsk = smoothstep(a, -a, max(abs(q.x) - 0.17, abs(q.y + 1.85) - 0.13));
  float rope = smoothstep(a * 1.2, 0.0, abs(abs(q.x) - 0.2 - 0.05 * (q.y + 1.4))) * step(-1.72, q.y) * step(q.y, -1.40);
  float u = asin(clamp(q.x / max(w, 0.05), -1.0, 1.0));
  float gore = step(0.5, fract(u * 2.55 + 0.25));
  // v 0: amber and cream gores with a rose band; 1: rose and violet under a cream crown; 2: amber and
  // violet with a cream band.
  float v1 = step(0.5, v) * step(v, 1.5);
  float v12 = step(0.5, v);
  vec3 alb = mix(mix(mix(u_a0, u_a1, v1), mix(vec3(0.95, 0.90, 0.82), u_a2 * 1.2, v12), gore), mix(u_a1, vec3(0.95, 0.90, 0.82), v12),
                 mix(step(abs(q.y + 0.52), 0.12), step(0.62, q.y), v1));
  float ls = des_ls;
  vec2 n = vec2(sin(u), q.y * 0.6);
  float dif = clamp(0.5 + 0.55 * dot(n, normalize(vec2(ls, 1.4 * des_hi + 0.1))), 0.0, 1.0);
  vec3 col = alb * (des_amb * 0.55 + des_key * (0.10 + 0.75 * dif));
  col += des_rimC * pow(max(sin(u) * ls, 0.0), 6.0) * 0.8 * (1.0 - des_hi);
  float burn = smoothstep(0.93, 0.99, sin(t * 0.37 + v * 2.1)) * (1.0 - 0.6 * des_D);
  col += vec3(1.0, 0.62, 0.25) * alb * burn * exp(-length(q - vec2(0.0, -1.1)) / 0.7) * 0.9;
  vec3 dark = vec3(0.22, 0.14, 0.10) * (des_amb + des_key * 0.3);
  float cov = max(env, max(bsk, rope * 0.7));
  return vec4(mix(dark, col, env) * cov, cov);
}

// A dust devil wandering the valley floor in the heat of the day: a thin twisting funnel of dust that
// leans downwind, lit on the sun side. p = valley-floor layer coords. Premultiplied colour + alpha.
vec4 des_devil(vec2 p, float t) {
  float y = p.y - 0.176;
  float rx = p.x - (des_gap - 0.13 + 0.06 * sin(t * 0.011) + y * 0.30 + 0.004 * sin(y * 70.0 - t * 1.7));
  float dx = rx / (0.0035 + y * 0.28);
  float a = (exp(-dx * dx) * (0.6 + 0.4 * sin(dx * 2.5 + y * 260.0 - t * 9.0)) * (1.0 - smoothstep(0.04, 0.13, y)) + exp(-rx * rx / 0.00015 - y / 0.006)) * step(0.0, y) * 0.62;
  return vec4(vec3(0.96, 0.70, 0.46) * (des_amb * 0.45 + des_key * (0.42 + 0.40 * clamp(dx * des_ls, 0.0, 1.0))) * a, a);
}

// ---- mesas
// Smoothstep with its derivative: (value, d/du).
vec2 des_ss(float a, float b, float u) {
  float t = clamp((u - a) / (b - a), 0.0, 1.0);
  return vec2(t * t * (3.0 - 2.0 * t), 6.0 * t * (1.0 - t) / (b - a));
}

// Mesa flank over u = distance past the caprock rim, in units of height: caprock lip, sheer upper
// cliff, a narrow bench, a lower cliff band, then a concave talus apron. Returns (height 1..0, d/du).
vec2 des_flank(float u, float s) {
  float a = 0.010 + 0.010 * s;
  float b = a + 0.035 + 0.030 * s;
  float c = b + 0.05 + 0.09 * s;
  float e = c + 0.030;
  float ex = exp(-max(u - e, 0.0) * 2.4);
  vec2 r = vec2(1.0, 0.0) - 0.10 * des_ss(0.0, a, u) - 0.34 * des_ss(a, b, u) - 0.08 * des_ss(b, c, u) - 0.16 * des_ss(c, e, u);
  return r - 0.32 * vec2(1.0 - ex, 2.4 * ex * step(e, u));
}

// Flat-topped mesa centred at c, caprock half-width w, height H: (height above its base, |dh/dx|).
vec2 des_mesa(float x, float c, float w, float H, float seed) {
  float dx = x - c;
  float s = hash11(seed * 3.3 + step(0.0, dx) * 7.1);
  float u = max(abs(dx) - w, 0.0) / H;
  vec2 f = des_flank(u, s);
  float top = 1.0 - 0.016 * sc_n1(x * 90.0 + seed * 5.0) * (1.0 - smoothstep(0.0, 0.03, u));
  return vec2(H * f.x * top, abs(f.y));
}

// Far plateaus and low mesas: a caprock cliff, then (st > 0) a bench of width st and a second, lower
// cliff band, then the talus apron.
vec2 des_mesaF(float x, float c, float w, float H, float st) {
  float u = max(abs(x - c) - w, 0.0) / H;
  vec2 c1 = des_ss(0.0, 0.06, u);
  vec2 c2 = des_ss(0.06 + st, 0.11 + st, u);
  float e = 0.11 + st;
  float ex = exp(-max(u - e, 0.0) * 2.4);
  return vec2(H * (1.0 - 0.40 * c1.x - 0.22 * c2.x - 0.38 * (1.0 - ex)), 0.40 * c1.y + 0.22 * c2.y + 0.91 * ex * step(e, u));
}

// Two-octave value noise (~0..1) for the gently undulating foot lines (cheaper than sc_fbm1).
float des_n2(float x) { return 0.64 * sc_n1(x) + 0.34 * sc_n1(x * 2.07 + 17.3); }

void des_pick(vec2 m, vec3 k, inout vec2 best, inout vec3 info) {
  if (m.x > best.x) { best = m; info = k; }
}

// Far range: low hazy plateaus along the horizon, many of them stepped, with here and there a lone
// butte; kept low round the sunset valley, where one low plateau takes the last of the sun.
// Returns (height, |slope|, the chosen plateau's height H, x from its centre).
vec4 des_farH(float x) {
  float base = des_HZ + 0.005 * (des_n2(x * 7.0 + 3.0) - 0.5);
  vec2 best = des_mesaF(x, des_gap + 0.035, 0.06, 0.022, 0.25);
  vec2 inf = vec2(0.022, x - des_gap - 0.035);
  float dens = 2.6;
  float cell = floor(x * dens);
  for (int k = -1; k <= 1; k++) {
    float c = cell + float(k);
    float h4 = hash11(c * 4.77 + 5.0);
    float cx = (c + 0.25 + 0.5 * hash11(c * 3.17 + 1.0)) / dens;
    float w = 0.02 + 0.10 * hash11(c * 5.31 + 2.0);
    float H = (0.012 + 0.032 * hash11(c * 1.91 + 3.0)) * (0.55 + 0.45 * smoothstep(0.05, 0.5, abs(cx)));
    if (abs(cx - des_gap) < 0.16) H = min(H, 0.012);
    vec2 m = des_mesaF(x, cx, w, H, 0.6 * step(0.4, h4) * h4);
    if (m.x > best.x) { best = m; inf = vec2(H, x - cx); }
  }
  return vec4(base + best.x, best.y, inf);
}

// Mid range: the hero mesas, buttes and a "mitten" spire; on the right they frame the valley the sun
// sets into (placed from the screen's aspect so the gap stays open). info = (centre, half-width, height).
vec2 des_midH(float x, out vec3 info) {
  float base = 0.198 + 0.010 * des_n2(x * 2.5 + 11.0);
  vec2 best = vec2(0.0);
  info = vec3(0.0, 0.1, 0.1);
  float cs = des_gap - 0.14;
  float cb = des_gap + 0.19;
  des_pick(des_mesa(x, -0.64, 0.14, 0.165, 1.0), vec3(-0.64, 0.14, 0.165), best, info);
  des_pick(des_mesa(x, -0.33, 0.028, 0.11, 2.0), vec3(-0.33, 0.028, 0.11), best, info);
  des_pick(des_mesa(x, -0.283, 0.005, 0.088, 8.0), vec3(-0.283, 0.005, 0.088), best, info);
  des_pick(des_mesaF(x, -0.06, 0.045, 0.030, 0.0), vec3(-0.06, 0.045, 0.030), best, info);
  des_pick(des_mesaF(x, 0.16, 0.075, 0.05, 0.30), vec3(0.16, 0.075, 0.05), best, info);
  des_pick(des_mesa(x, cs, 0.011, 0.085, 5.0), vec3(cs, 0.011, 0.085), best, info);
  des_pick(des_mesa(x, cb, 0.10, 0.14, 6.0), vec3(cb, 0.10, 0.14), best, info);
  return vec2(base + best.x, best.y);
}

// Near range: a towering mesa wall on the left edge and a tall butte left of the sunset valley.
vec2 des_nearH(float x, out vec3 info) {
  float base = 0.128 + 0.010 * des_n2(x * 2.0 + 21.0);
  vec2 best = vec2(0.0);
  info = vec3(0.0, 0.1, 0.1);
  float cn = des_gap - 0.36;
  des_pick(des_mesa(x, -1.00, 0.20, 0.27, 11.0), vec3(-1.00, 0.20, 0.27), best, info);
  des_pick(des_mesa(x, cn, 0.05, 0.19, 12.0), vec3(cn, 0.05, 0.19), best, info);
  return vec2(base + best.x, best.y);
}

// Red-rock shading. Three light planes: the flank turned to the key light, the front face (lit only
// by a high sun, otherwise in cool sky-fill shadow warmed toward the foot by light bounced off the
// sand) and the flank turned away. Formations stacked by height (ledgy shale, the massive sandstone
// cliff, a paler caprock), beds with lit ledges and shadowed lips, blocky joints and cracks, varnish
// streaks from the rim, a talus apron of red scree with gullies, a crisp rim light on the edges turned
// toward the sun, haze and fog (dawn mist) pooled at the foot. sc = detail scale of the layer.
vec3 des_rock(vec2 p, vec2 hs, vec3 info, float base, float strata, float sc, float haze, float dark, vec3 hz) {
  float px = des_px;
  float c = info.x;
  float w = info.y;
  float H = info.z;
  float d = max(hs.x - p.y, 0.0);
  float ny = inversesqrt(1.0 + hs.y * hs.y);
  float dp = d * ny;
  float yy = (p.y - base) / H;
  float ls = des_ls;
  float lr = 0.5 + 0.5 * ls;
  float dxm = p.x - c;
  float lx = dxm * ls;
  float nr = mix(exp(-abs(c - des_sun.x) * 1.2), 1.0, des_hi * 0.8);

  // Beds: continuous across the layer, gently warped; seams blended over ~1.5 px. Only some beds
  // form ledges (a lit top edge over a shadowed lip); the rest differ only in tone.
  float sy = (p.y - base) * strata + 0.30 * sc_n1(p.x * 3.0 + c * 2.0);
  float id = floor(sy);
  float fr = fract(sy);
  float e = strata * px * 1.5;
  float bedPx = 1.0 / (strata * px);
  float h0 = hash11(id * 1.7 + 3.0);
  float hb = mix(h0, hash11(id * 1.7 + 4.7), smoothstep(1.0 - e, 1.0, fr));
  float tone = 1.0;
  float lk = step(0.60, h0) * smoothstep(5.0, 12.0, bedPx);
  tone *= 1.0 + lk * ((0.34 - 0.12 * des_D) * smoothstep(1.0 - 2.5 * e, 1.0 - 0.6 * e, fr) - 0.30 * (1.0 - smoothstep(0.0, 3.0 * e, fr)));

  // Vertical joints cut the cliff into slabs of uneven width ("organ pipes"), each its own tone and
  // gently rounded, so a raking light picks out one edge while the joint beside it lies in shade.
  float ey = 1.5 * px / H;
  float cw = 0.021 / sc;
  float colV = smoothstep(6.0, 14.0, cw / px);
  float cu = (p.x - c) / cw + 1.8 * sc_n1((p.x - c) / cw * 0.27 + c * 9.0) + 0.16 * sc_n1(p.y * 26.0 * sc + c * 5.0);
  float ci = floor(cu);
  float cf = fract(cu);
  float ch = hash11(ci * 7.13 + c * 31.7);
  float jd = min(cf, 1.0 - cf) * cw;
  float jrun = smoothstep(0.30, 0.55, sc_n1(p.y * 9.0 * sc / max(H, 0.05) * 0.3 + ci * 3.7));   // joints run part way
  float joint = (1.0 - smoothstep(0.5 * px, 1.8 * px, jd)) * step(0.40, ch) * jrun * colV * smoothstep(0.0, H * 0.02, d);
  tone *= mix(1.0, 0.92 + 0.15 * ch, colV) * (1.0 + 0.22 * (cf - 0.5) * ls * colV * (1.0 - 0.6 * des_hi)) * (1.0 - 0.38 * joint);

  // Desert varnish: dark streaks hanging from the rim down some slabs, tapering as they run out,
  // over a few broad, faint curtains.
  float vh = hash11(ci * 4.1 + c * 13.0);
  float vlen = H * (0.10 + 0.60 * hash11(ci * 2.3 + c * 3.0));
  float vw = (0.14 + 0.30 * vh) * (1.0 - 0.7 * min(d / vlen, 1.0));
  float varn = step(0.42, vh) * smoothstep(vw, vw * 0.5, abs(cf - 0.5 + 0.2 * (vh - 0.7))) * smoothstep(vlen, vlen * 0.25, d) * colV;
  varn = max(varn, 0.5 * smoothstep(0.55, 0.85, sc_n1(p.x * 46.0 * sc + c * 7.0)) * exp(-d / (H * 0.35)));
  tone *= 1.0 - 0.42 * varn * smoothstep(0.0, H * 0.03, d);

  // Arched exfoliation scars (paler, fresher rock under a shadowed overhang) and a few deeper alcoves
  // in the massive sandstone.
  float aw = 0.10 / sc;
  float au = (p.x - c) / aw + c * 7.0;
  float ai = floor(au);
  float ah = hash11(ai * 3.7 + 1.3);
  float a2 = fract(ah * 13.7);
  float wA = min(aw * (0.18 + 0.16 * a2), H * (0.10 + 0.10 * a2));   // half-width (world)
  vec2 ae = vec2((p.x - c - (ai + 0.5 - c * 7.0) * aw) / wA, (p.y - base - H * (0.52 + 0.18 * fract(ah * 7.3))) / (wA * (0.75 + 0.5 * fract(ah * 3.1))));
  float ar = (length(ae) - 1.0) * wA;                                // distance to the elliptical crown
  float inA = smoothstep(px, -px, ar) * smoothstep(-px, px, ae.y * wA) * step(0.45, ah) * colV * step(0.08, H);
  float isA = step(0.80, ah);
  tone *= mix(1.0, mix(1.12, 0.38 + 0.40 * smoothstep(1.0, 0.0, ae.y), isA), inA) * (1.0 - 0.45 * exp(-abs(ar - 1.2 * px) / (1.3 * px)) * step(0.1, ae.y) * step(0.45, ah) * colV * step(0.08, H));

  // Talus apron: its top edge scalloped by scree fans, gullies running down and outward.
  float tt = 0.33 + 0.07 * sc_n1(p.x * 24.0 * sc / (0.4 + H) + c * 3.0) + 0.012 * sc_n1(p.x * 70.0 * sc);
  float cliff = smoothstep(tt - 2.0 * ey, tt + 2.0 * ey, yy);
  float gully = sc_n1(dxm * 70.0 * sc + (p.y - base) * 40.0 * sc * sign(dxm) + c * 5.0);
  float rubble = 0.84 + 0.30 * gully;

  // Caprock: the top band is a paler, harder rock with a shadowed lip beneath it.
  float capT = H * 0.085;
  float capZ = step(0.62, yy);
  float cap = smoothstep(capT + px, capT - px, d) * capZ;
  float lip = exp(-abs(d - capT - 1.5 * px) / (1.6 * px)) * capZ;

  // Light planes: the corner between the front and each flank is organic (it wanders and steps with
  // the beds); the lit corner catches a thin highlight; the terrain's shadow climbs the lit face.
  float corner = w * 0.3 + (hb - 0.5) * min(w, 0.02) * 0.25 + min(w, 0.03) * 0.35 * (sc_n1(p.y * 40.0 * sc + c * 9.0) - 0.5)
               + 0.002 * (sc_n1(p.y * 150.0 * sc + c) - 0.5);
  float sR = smoothstep(corner - px, corner + px, dxm);
  float sL = smoothstep(corner - px, corner + px, -dxm);
  float side = mix(sL, sR, lr);
  float away = mix(sR, sL, lr);
  float edgeL = mix(exp(-max(-dxm - corner, 0.0) / (1.6 * px)) * sL, exp(-max(dxm - corner, 0.0) / (1.6 * px)) * sR, lr);
  float tl = 0.30 + 0.16 * sc_n1(p.x * 30.0 * sc + c * 4.0);
  side *= 0.35 + 0.65 * smoothstep(tl - 3.0 * px / H, tl + 3.0 * px / H, yy);

  // Formations, bottom to top: ledgy red-brown shale over the talus (a few lighter bands), the massive
  // orange-red sandstone cliff (its beds differ only subtly) and the paler caprock; the contact wanders
  // a little. Night: the palette-tinted red rock, the shale a shade darker.
  float zs = smoothstep(-2.0 * ey, 2.0 * ey, yy - 0.50 - 0.4 * (tl - 0.38));
  tone *= mix(0.82 + 0.28 * hb, 0.93 + 0.10 * hb, zs);
  vec3 albN = mix(vec3(0.74, 0.33, 0.20), u_c1 * 2.2, 0.22) * mix(0.80 + 0.14 * step(0.62, h0), 1.0, zs);
  vec3 shale = mix(vec3(0.66, 0.26, 0.13), vec3(0.82, 0.42, 0.22), step(0.62, h0) * 0.7);
  vec3 albD = mix(mix(shale, vec3(0.90, 0.33, 0.13), zs), u_a0 * 0.85, 0.06);
  vec3 alb = mix(albN, albD, des_D);

  // Light: shade is cool sky fill, warmed toward the foot by light bounced off the sunlit sand; the
  // front face takes a high sun, the flank turned to the light takes a low one.
  vec3 K = des_key * des_kI;
  float ao = 0.70 + 0.30 * smoothstep(0.1, 0.9, yy);
  vec3 eS = des_amb * (0.55 + 0.30 * des_D) + K * 0.10 * des_D + des_sandAlb() * K * (0.12 + 0.24 * des_hi) * exp(-yy * 2.5);
  vec3 eF = eS + K * 0.62 * des_hi;
  vec3 eL = eS * 0.5 + K * (0.30 + 0.48 * nr);
  vec3 E = mix(mix(eF, eS, away * (0.25 + 0.75 * des_hi)), eL, side);
  vec3 capC = mix(alb, mix(vec3(0.62, 0.52, 0.50), vec3(0.90, 0.68, 0.50), des_D), 0.45);
  vec3 col = mix(alb * E, capC * (E * 1.05 + K * 0.25 * des_hi), cap) * tone * ao;
  col += K * edgeL * (0.03 + 0.20 * nr) * tone;
  col += des_amb * (0.05 + 0.07 * des_D) * (1.0 - side) * (1.0 - 0.7 * des_hi * (1.0 - away));   // skylight in the shade: violet-blue shadows
  col *= 1.0 - 0.45 * lip;

  vec3 talA = mix(albN * 0.9, mix(vec3(0.64, 0.27, 0.15), des_sandAlb(), 0.4), des_D);   // red scree and drifted sand
  vec3 tal = talA * (des_amb * 0.56 + K * (0.03 + 0.12 * nr * smoothstep(-0.2 * w - 0.01, 0.3 * w + 0.01, lx) + 0.52 * des_hi)) * rubble * (0.75 + 0.35 * yy / max(tt, 0.01));
  // Blocks fallen from the cliff, strewn over the talus (more toward the foot of the cliff): flat tops
  // lit, the face toward the key lit, the rest in shade.
  if (cliff < 1.0) {
    vec2 bg = vec2(dxm * 55.0 * sc, (p.y - base) * 100.0 * sc);
    vec2 bi = floor(bg);
    float bh = hash21(bi + c * 3.0);
    float bth = 0.95 - 0.17 * smoothstep(0.5, 0.95, yy / max(tt, 0.01));
    vec2 bo = (fract(bg) - 0.5 - (fract(bh * 37.0) - 0.5) * 0.3) * vec2(1.0, 0.55);
    float br = 0.10 + 0.26 * pow(max(bh - bth, 0.0) / (1.0 - bth), 1.5);
    float bpx = px * 55.0 * sc;
    vec2 ab = abs(bo * vec2(1.0, 1.4));
    float bc = smoothstep(bpx, -bpx, max(ab.x * 0.92 + ab.y * 0.32, ab.y) - br) * smoothstep(1.5, 3.0, br / bpx) * step(bth, bh);
    float lit = clamp(0.35 + step(br * 0.45, bo.y * 1.4) * (0.25 + 0.4 * des_hi) + sign(bo.x) * ls * 0.25 * (1.0 - 0.5 * des_hi), 0.0, 1.0);
    tal = mix(tal, talA * 0.90 * (des_amb * 0.50 + K * (0.04 + 0.60 * lit * (0.3 + 0.7 * nr))), bc);
  }
  col = mix(tal, col, cliff);
  col *= 1.0 - 0.35 * exp(-abs(yy - tt) / (3.0 * ey)) * smoothstep(0.02, 0.2, yy);
  col *= dark;

  // Rim light: a crisp line along cliffs and caprock, strongest on the edges turned toward the sun.
  float rimK = smoothstep(base + H * 0.30, base + H * 0.62, hs.x) * (0.35 + 0.65 * smoothstep(-w, w * 0.4 + 0.01, dxm * clamp((des_sun.x - c) * 4.0, -1.0, 1.0)));
  col += des_rimC * (exp(-dp / (1.2 * px)) * 0.9 * (0.4 + 0.6 * ny) + exp(-dp / (7.0 * px)) * 0.22 * ny) * (0.05 + 0.90 * nr) * rimK * des_rim;

  float ground = smoothstep(base + 0.004, base - 0.004, p.y);
  col = mix(col, des_sandAlb() * (des_amb * (0.30 + 0.28 * des_D) + K * (0.06 + 0.40 * des_hi + 0.18 * des_D)) * dark, ground);
  float fog = smoothstep(base + 0.05, base - 0.01, p.y) * (0.12 + 0.28 * sc_n1(p.x * 2.2 + u_time * 0.035 + base * 40.0)) * (1.0 + 1.5 * des_G * u_dawn - 0.8 * des_D);
  return mix(col, hz, clamp(haze + (1.0 - haze) * fog, 0.0, 1.0));
}

// ---- dunes
float des_cp(float cell, float seed) { return 0.22 + 0.16 * hash11(cell * 7.3 + seed); }

// One dune period f in 0..1: steep slip face up to the sharp crest at cp, long windward slope after.
float des_prof(float f, float cp) {
  if (f < cp) { float g = f / cp; return g * sqrt(g); }
  float g = (f - cp) / (1.0 - cp);
  return 1.0 - 0.2 * g - 0.8 * g * g * (3.0 - 2.0 * g);
}

float des_dune(float x, float freq, float seed, float amp) {
  float s = x * freq + seed;
  float cell = floor(s);
  float a = amp * (0.55 + 0.45 * hash11(cell * 3.7 + seed * 5.0));
  return a * des_prof(fract(s), des_cp(cell, seed));
}

// Foreground and middle dune lines (a low bowl in the centre, rising toward the sides).
float des_h2(float x) { return 0.020 + 0.060 * smoothstep(0.2, 0.95, abs(x + 0.05)) + 0.008 * sc_n1(x * 3.0 + 2.0) + des_dune(x, 1.3, 0.35, 0.05); }
float des_h1(float x) { return 0.118 + 0.045 * smoothstep(0.1, 0.85, abs(x)) + 0.008 * sc_n1(x * 2.3 + 5.0) + des_dune(x, 2.1, 1.7, 0.034); }

// Direct light on one dune period (crest at cp; on = 0 slip face .. 1 windward slope). The face turned
// to a low light grades from a bright crest to a dimmer trough while the other lies in shade (a low
// light from the left catches the slip faces and the flattening troughs); a high sun lights both
// faces, the steep slip face brightest when it is turned toward the sun.
float des_face(float f, float cp, float on) {
  float g = clamp((f - cp) / (1.0 - cp), 0.0, 1.0);
  float st = clamp(f / cp, 0.0, 1.0);
  float kR = on * (0.30 + 0.70 * pow(1.0 - g, 0.7));
  float kL = mix(0.40 + 0.60 * st, 0.06 + 0.32 * g * g, on);
  float kH = mix(mix(0.82 + 0.18 * st, 0.48 + 0.10 * st, des_lr), mix(0.42 + 0.28 * g, 0.80 + 0.20 * (1.0 - g), des_lr), on);
  return mix(mix(kL, kR, des_lr), kH, des_hi);
}

// The near butte's shadow on the ground in front of it while the sun is low: a long wedge running back
// toward the viewer, away from the point on the horizon under the sun, its edges softening with
// distance from the butte. p = a ground layer's coords. Returns 0..1.
float des_bshadow(vec2 p) {
  float k = (des_HZ - 0.128) / max(des_HZ - p.y, 0.02);
  float xb = des_sunW.x + (p.x - des_sunW.x) * k;
  float pen = 0.003 + 0.05 * (1.0 - min(k, 1.0));
  float cn = des_gap - 0.36;
  return smoothstep(0.066 + pen, 0.066 - pen, abs(xb - cn)) * des_bsh * smoothstep(0.75, 0.45, abs(cn - des_sunW.x));
}

// Dune field below the silhouette h. Crest lines leave the silhouette's peaks and sweep toward the
// viewer in slow S-bends, each splitting a steep slip face (left) from a long windward slope (right);
// a low sun from the right throws each crest's shadow on across the trough beyond; broad undulations,
// wind ripples raked by a low light (faint under a high sun, fading out before they get too fine),
// a thin glint along each crest, a rim of light along the silhouette and drifting cloud shadows by day.
// shd = the near butte's long shadow over this pixel (0..1).
vec3 des_sand(vec2 p, float h, float freq, float seed, float ripK, float ripAmt, float haze, vec3 hz, float shd) {
  float px = des_px;
  float d = max(h - p.y, 0.0);
  float ph0 = d * 26.0 + p.x * 2.1 + seed * 3.0;
  float bend = 0.024 * min(d * 30.0, 1.0);
  float dsk = 1.1 + 14.0 * d + bend * 26.0 * cos(ph0);
  float s = (p.x - d * 1.1 - d * d * 7.0 - bend * sin(ph0)) * freq + seed;
  float cell = floor(s);
  float f = fract(s);
  float cp = des_cp(cell, seed);
  float e = px * freq * sqrt(1.0 + dsk * dsk);
  float on = smoothstep(cp - e, cp + e, f);
  float kd = des_face(f, cp, on);
  float Ls = 0.36 * (1.0 - des_hi) * des_lr * (0.6 + 0.8 * sc_n1(d * 34.0 + cell * 5.7));
  kd *= 1.0 - smoothstep(1.0 - Ls - 2.0 * e, 1.0 - Ls + 2.0 * e, f) * on * min(Ls / (6.0 * e), 1.0);
  float nr = mix(exp(-abs(p.x - des_sun.x) * 1.1), 1.0, des_hi * 0.8);

  vec3 alb = des_sandAlb();
  float cs = smoothstep(0.56, 0.80, vnoise(vec2(p.x * 2.4 - u_time * 0.004, p.y * 16.0 + seed)));
  vec3 K = des_key * des_kI * (1.0 - 0.45 * cs * des_D) * (1.0 - shd);
  float und = 0.93 + 0.14 * sc_n1(s * 1.7 + d * 9.0);
  vec3 col = alb * (des_amb * (0.30 + 0.22 * exp(-d / 0.025) + 0.42 * des_D) + K * kd * (0.40 + 0.50 * nr)) * und;
  col += (alb * alb * K * 0.10 + des_amb * (0.05 + 0.08 * des_D + 0.07 * des_G)) * (1.0 - kd);

  // Wind ripples: a gentle stoss rise and a quicker lee fall, bending with the dune.
  float rq = 1.0 + d * 12.0;
  float ph = ripK * log(rq) / 12.0 + 0.55 * sc_n1(p.x * 22.0 + cell * 4.0) + 1.6 * (f - cp);
  float perPx = rq / (ripK * px);
  float r = fract(ph);
  float rip = smoothstep(0.0, 0.72, r) * (1.0 - smoothstep(0.72, 1.0, r)) - 0.5;
  col *= 1.0 + ripAmt * rip * smoothstep(5.0, 10.0, perPx) * (0.25 + 0.75 * kd) * (1.0 - 0.55 * des_hi);

  float rk = (0.3 + 0.7 * des_rim) * (1.0 - 0.7 * des_hi);
  col += K * exp(-abs(f - cp) / (e * 1.3)) * (0.04 + 0.26 * nr) * rk;
  col += des_rimC * (exp(-d / (1.2 * px)) * 0.8 + exp(-d / (8.0 * px)) * 0.15) * (0.04 + 0.30 * nr) * des_rim * (1.0 - shd);
  return mix(col, hz, haze);
}

// Distant low dunes on the valley floor: the same faces and crest glints (ripples and cloud shadows
// would be sub-pixel out there).
vec3 des_sandF(vec2 p, float h, float haze, vec3 hz) {
  float d = max(h - p.y, 0.0);
  float s = (p.x - d * 1.1) * 3.4 + 4.3;
  float cell = floor(s);
  float f = fract(s);
  float cp = des_cp(cell, 4.3);
  float on = smoothstep(cp - des_px * 7.0, cp + des_px * 7.0, f);
  float kd = des_face(f, cp, on);
  float nr = mix(exp(-abs(p.x - des_sun.x) * 1.1), 1.0, des_hi * 0.8);
  vec3 K = des_key * des_kI;
  vec3 alb = des_sandAlb();
  vec3 col = alb * (des_amb * (0.30 + 0.22 * exp(-d / 0.025) + 0.42 * des_D) + K * kd * (0.40 + 0.50 * nr));
  col += (alb * alb * K * 0.10 + des_amb * (0.05 + 0.08 * des_D + 0.07 * des_G)) * (1.0 - kd);
  col += des_rimC * exp(-d / (1.2 * des_px)) * (0.04 + 0.30 * nr) * des_rim * 0.8;
  return mix(col, hz, haze);
}

// ---- saguaro cactus (signed distance, world units)
// Limb axis a..b: xy = offset from the nearest point on the axis, z = its length, w = distance along it.
vec4 des_seg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float l = length(ba);
  float h = clamp(dot(pa, ba) / (l * l), 0.0, 1.0);
  vec2 o = pa - ba * h;
  return vec4(o, length(o), h * l);
}
// Smooth union that carries the (radius-normalized) cross-section offset and the axis position along.
vec4 des_smin(vec4 a, vec4 b, float k) {
  float h = clamp(0.5 + 0.5 * (b.z - a.z) / k, 0.0, 1.0);
  return vec4(mix(b.xy, a.xy, h), mix(b.z, a.z, h) - k * h * (1.0 - h), mix(b.w, a.w, h));
}
// One arm, A = (height it leaves the trunk, elbow x, tip height) x H and its radius x r: out from the
// trunk, rising a little, then a rounded elbow and straight up, leaning slightly out.
vec4 des_arm(vec2 q, vec4 A, float H, float r) {
  float ra = r * A.w;
  vec2 a = vec2(0.0, A.x * H);
  vec2 b = vec2(A.y * H, A.x * H + abs(A.y) * H * 0.32);
  vec2 c = vec2(A.y * H * 1.10, A.z * H - ra);
  vec4 s1 = des_seg(q, a, b);
  vec4 s2 = des_seg(q, b, c);
  return des_smin(vec4(s1.xy / ra, s1.z - ra, s1.w), vec4(s2.xy / ra, s2.z - ra, s2.w + length(b - a)), ra * 0.9);
}
// Trunk and up to three arms (an arm with A.w = 0 is left out), filleted where they join.
// Returns (offset / radius, signed distance, distance along the limb).
vec4 des_saguaro(vec2 q, float H, float r, vec4 A0, vec4 A1, vec4 A2) {
  vec4 s = des_seg(q, vec2(0.0, -H * 0.3), vec2(0.0, H - r));
  vec4 d = des_smin(vec4(s.xy / r, s.z - r, s.w), des_arm(q, A0, H, r), r * 0.45);
  if (A1.w > 0.0) d = des_smin(d, des_arm(q, A1, H, r), r * 0.45);
  if (A2.w > 0.0) d = des_smin(d, des_arm(q, A2, H, r), r * 0.40);
  return d;
}

// A cluster of three creamy saguaro blossoms (yellow hearts) crowning a limb tip whose dome is centred
// at C with radius R (the nearest flower is drawn; they barely overlap). Premultiplied colour + coverage.
vec4 des_bloom(vec2 q, vec2 C, float R, vec3 E) {
  vec2 o = q - C;
  vec2 f0 = o - vec2(0.0, 0.92) * R;
  vec2 f1 = o - vec2(-0.75, 0.53) * R;
  vec2 f2 = o - vec2(0.75, 0.53) * R;
  vec2 f = length(f1) < length(f0) ? f1 : f0;
  f = length(f2) < length(f) ? f2 : f;
  float rb = R * (abs(f.x - o.x) < 0.01 * R ? 0.36 : 0.30);
  float fl = length(f);
  float c = smoothstep(des_px, -des_px, fl - rb * (0.82 + 0.18 * cos(atan(f.y, f.x) * 7.0 + C.x * 300.0)));
  vec3 col = mix(vec3(0.96, 0.93, 0.84), vec3(1.0, 0.80, 0.30), smoothstep(rb * 0.38, rb * 0.18, fl)) * (E * (0.75 + 0.25 * fl / rb));
  return vec4(col * c, c);
}

// A capsule from a to b whose radius tapers from r0 to r1 (signed distance).
float des_cap(vec2 h, vec2 a, vec2 b, float r0, float r1) {
  vec4 s = des_seg(h, a, b);
  return s.z - mix(r0, r1, s.w / max(length(b - a), 1e-4));
}

// Two animals from one shape of eight tapered capsules (they never share the screen, so one
// evaluation serves both). k = 0: a red-tailed hawk perched on the big saguaro, facing the light, now
// and then turning its head; dark brown with a pale, banded breast. k = 1: a coyote sitting on a dune
// crest facing the moon, its head lifting through dusk until it howls at night, its tail flicking now
// and then; tawny-grey with a paler chest. q = offset from its feet, u = size unit. Premultiplied.
vec4 des_critter(vec2 q, float u, float k, float t) {
  vec2 h = q / u;
  float turn = smoothstep(0.86, 0.96, sin(t * 0.11 + 1.3)) * (1.0 - k);
  float howl = smoothstep(0.2, 0.9, des_N) * k;
  vec2 hcH = vec2(0.10 - 0.08 * turn, 1.92);
  vec2 hcC = vec2(0.58, 2.78) + vec2(-0.12, 0.22) * howl;
  float an = mix(0.12, 1.05, howl);
  vec2 sn = vec2(cos(an), sin(an));
  vec2 sp = vec2(-sn.y, sn.x);
  vec2 ea = hcC - sn * 0.10 + sp * 0.26;
  float fl = 0.35 * smoothstep(0.88, 1.0, sin(t * 0.21 + 1.0)) * sin(t * 5.0);
  //                    hawk: body / coyote: haunch
  float d = des_cap(h, mix(vec2(-0.08, 0.52), vec2(-0.55, 0.78), k), mix(vec2(0.12, 1.48), vec2(-0.55, 0.78), k), mix(0.38, 0.78, k), mix(0.33, 0.78, k));
  //                    head / body
  d = min(d, des_cap(h, mix(hcH, vec2(-0.40, 1.00), k), mix(hcH, vec2(0.28, 2.00), k), mix(0.24, 0.50, k), mix(0.24, 0.50, k)));
  //                    hooked beak / forelegs
  d = min(d, des_cap(h, mix(hcH, vec2(0.40, 1.80), k), mix(hcH + vec2(mix(0.24, -0.24, turn), -0.06), vec2(0.50, 0.05), k), mix(0.10, 0.17, k), mix(0.03, 0.17, k)));
  //                    tail / neck
  d = min(d, des_cap(h, mix(vec2(-0.16, 0.40), vec2(0.28, 1.95), k), mix(vec2(-0.30, -0.70), hcC, k), mix(0.11, 0.30, k), mix(0.16, 0.30, k)));
  //                    feet / head
  d = min(d, des_cap(h, mix(vec2(0.05, -0.05), hcC, k), mix(vec2(0.05, 0.15), hcC, k), mix(0.13, 0.36, k), mix(0.13, 0.36, k)));
  //                    folded wing tips / muzzle
  d = min(d, des_cap(h, mix(vec2(-0.05, 1.30), hcC, k), mix(vec2(-0.20, 0.10), hcC + sn * 0.78, k), mix(0.22, 0.17, k), mix(0.10, 0.11, k)));
  //                    (none) / ear, tail
  d = min(d, des_cap(h, mix(vec2(0.0, 1.0), ea, k), mix(vec2(0.0, 1.0), ea + sp * 0.48 - sn * 0.12, k), 0.15 * k, 0.03 * k));
  d = min(d, des_cap(h, mix(vec2(0.0, 1.0), vec2(-1.15, 0.30), k), mix(vec2(0.0, 1.0), vec2(-2.35, 0.10 + fl), k), 0.27 * k, 0.33 * k));
  float a = des_px / u;
  float cov = smoothstep(a, -a, d);
  if (cov <= 0.0) return vec4(0.0);
  float pale = mix(smoothstep(-0.05, 0.25, h.x) * smoothstep(1.55, 0.9, h.y) * smoothstep(0.15, 0.55, h.y) * (1.0 - 0.5 * smoothstep(0.08, 0.0, abs(h.y - 0.62))),
                   smoothstep(0.1, 0.5, h.x) * smoothstep(2.4, 1.2, h.y), k);
  vec3 alb = mix(mix(vec3(0.24, 0.16, 0.11), vec3(0.82, 0.74, 0.60), pale * 0.8), mix(vec3(0.42, 0.34, 0.28), vec3(0.66, 0.54, 0.40), pale), k);
  float side = clamp(0.5 + 0.6 * h.x * des_ls * mix(1.2, 0.5, k), 0.0, 1.0);
  vec3 col = alb * (des_amb * 0.5 + des_key * des_kI * (0.12 + 0.52 * des_hi + 0.2 * side * (1.0 - des_hi)));
  col += des_rimC * exp(d / (1.4 * a)) * smoothstep(-0.3 * k, 0.6, h.x * des_ls + 0.2 * (1.0 - k)) * 0.7 * des_rim * des_kI * (1.0 - 0.65 * des_hi);
  return vec4(col * cov, cov);
}

// Saguaro colour (premultiplied) and coverage. A ribbed sage-green column: each rib is a rounded pleat
// (the normal tilts across it, the grooves are shaded), lit by the key from wherever it is (a high sun
// wraps the facing side; a low one behind the scene leaves a silhouette with a lit rim), with sky fill
// from above and warm light bounced off the sand from below. Close up: pale woolly areoles along the
// rib crests, a fringe of spines that glows when backlit, a gila-woodpecker hole (an elf owl's eyes
// shine in it at night), blossoms crowning the arms and a hawk on the top. fg = 1 for the hero cactus.
vec4 des_cactus(vec2 p, vec2 b, float H, vec4 A0, vec4 A1, vec4 A2, float seed, float rimK, float fg, float t) {
  float px = des_px;
  vec2 q = p - b;
  float r = H * 0.072;
  vec4 s = des_saguaro(q, H, r, A0, A1, A2);
  float rPx = r / px;
  float rv = smoothstep(4.0, 9.0, rPx);
  float fine = smoothstep(14.0, 22.0, rPx);
  vec4 acc = vec4(0.0);
  if (s.z < 3.5 * px) {
    float cov = smoothstep(px, -px, s.z);
    vec2 v = s.xy;
    float vl = min(length(v), 1.0);
    vec2 dir = v / max(length(v), 1e-4);
    // Ribs are meridians round the (upright) limbs, converging into the crown of each tip.
    float par = v.y;
    float nz = sqrt(max(1.0 - vl * vl, 0.0));
    float phi = atan(v.x, nz);
    float ph = phi * 15.0 + seed;
    float rf = rv * smoothstep(0.96, 0.70, abs(par));
    vec3 n = normalize(vec3(v, nz) + vec3(cos(phi), 0.0, -sin(phi)) * 0.42 * sin(ph) * rf);
    vec3 L = normalize(vec3(des_ls, mix(0.25, 1.3, des_hi), mix(-0.55, 0.55, des_hi)));
    float dif = max(dot(n, L), 0.0);
    float groove = 1.0 - rf * 0.45 * smoothstep(-0.2, -0.95, cos(ph));
    vec3 K = des_key * des_kI;
    vec3 E = des_amb * (0.62 + 0.22 * n.y + 0.16 * n.z) * groove + K * dif * (0.30 + 0.75 * groove);
    E += des_sandAlb() * K * 0.12 * max(-n.y, 0.0) + des_sandAlb() * K * 0.05 * (1.0 - des_hi);
    vec3 alb = mix(vec3(0.19, 0.31, 0.24), vec3(0.38, 0.49, 0.30), des_D);
    vec3 col = alb * E;
    // Rim: the edge turned to a low sun or the moon catches a thin line of light.
    float sv = max(dir.x * des_ls, 0.0);
    col += des_rimC * pow(sv, 3.0) * smoothstep(0.70, 0.98, vl) * groove * 0.8 * rimK * des_rim * (1.0 - 0.6 * des_hi);
    // Areoles: pale woolly dots along the rib crests.
    float al = s.w / (r * 0.30);
    float ar = smoothstep(0.85, 0.98, cos(ph)) * smoothstep(0.30, 0.10, abs(fract(al) - 0.5)) * fine * smoothstep(0.92, 0.80, vl) * smoothstep(0.9, 0.6, abs(par));
    col = mix(col, col * vec3(2.2, 1.9, 1.6) + vec3(0.80, 0.74, 0.62) * K * 0.06 * des_hi, ar * 0.45);
    // Woodpecker hole with a callused lip; an elf owl's eyes at night.
    if (fg > 0.5) {
      vec2 hq = (q - vec2(-0.28 * r, 0.60 * H)) / r;
      float hd = length(hq / vec2(0.26, 0.36)) - 1.0;
      float hole = smoothstep(0.08, -0.08, hd) * fine;
      float lip = exp(-abs(hd - 0.18) / 0.12) * fine;
      col = mix(col, vec3(0.42, 0.33, 0.24) * (E + K * 0.3), lip * 0.6);
      col = mix(col, vec3(0.02, 0.02, 0.02), hole * 0.92);
      vec2 eq = vec2(abs(hq.x + 0.01) - 0.10, hq.y - 0.04);
      col += vec3(1.0, 0.80, 0.35) * smoothstep(0.075, 0.03, length(eq)) * hole * des_N * 0.9;
    }
    acc = vec4(col * cov, cov);
    // Spines: a fine fuzz just outside the outline, thickest on the rib crests; it glows when the
    // light is low and behind, and reads as a soft dark fringe otherwise.
    float spn = exp(-max(s.z, 0.0) / (1.1 * px)) * (1.0 - cov) * (0.55 + 0.45 * sin(al * 6.2832)) * rv;
    float glow = pow(max(dir.x * des_ls, 0.0), 1.5) * (1.0 - des_hi) * des_rim * rimK;
    acc.rgb += des_rimC * spn * glow * 0.9 * (0.5 + 0.5 * des_kI);
    acc.a += spn * 0.22 * (1.0 - glow);
  }
  if (fg > 0.5) {
    // Blossoms on the arm tips (whichever is nearest), lit like the cactus top; the hawk on the trunk.
    vec2 c0 = vec2(A0.y * H * 1.10, A0.z * H - r * A0.w);
    vec2 c1 = vec2(A1.y * H * 1.10, A1.z * H - r * A1.w);
    float use1 = step(length(q - c1), length(q - c0));
    vec2 C = mix(c0, c1, use1);
    float R = r * mix(A0.w, A1.w, use1);
    if (length(q - C) < R * 1.5) {
      vec3 E = des_amb * 0.75 + des_key * des_kI * (0.35 + 0.6 * des_hi);
      vec4 bl = des_bloom(q, C, R, E);
      acc = bl + acc * (1.0 - bl.a);
    }
  }
  return acc;
}

// ---- foreground flora (right): ocotillo, prickly pear, barrel cactus, a boulder with a lizard
// A fan of stems from one root crown, bowing outward and swaying in the wind. kind 1 = ocotillo: long
// thorny canes with knots of leaves and a flame-red flower spike at each tip; kind 0 = a tuft of dry
// bunchgrass, its blades tapering to fine points. q = offset from the crown, S = height, sp = spread,
// sd = seed. Premultiplied colour + coverage.
vec4 des_fan(vec2 q, float S, float sp, float kind, float sd, float t) {
  float px = des_px;
  float best = 1e3;
  float bs = 0.0;
  float bside = 0.0;
  float bfi = 0.0;
  float th = mix(0.028, 0.0062, kind) * S;   // stem half-width at the crown
  float bw = mix(0.45, 0.12, kind);
  // Eleven stems fan out in order of angle; only the five nearest this pixel's angle can reach it.
  // The loop finds the nearest centre line; the stem's width is applied once, after it.
  float i0 = clamp(floor(atan(q.x, max(q.y, 1e-4)) / (0.20 * sp) + 5.5) - 2.0, 0.0, 6.0);
  for (int i = 0; i < 5; i++) {
    float fi = i0 + float(i);
    float hi = hash11(fi * 7.31 + sd);
    float a = ((fi - 5.0) * 0.20 + (hi - 0.5) * 0.18) * sp + 0.045 * sin(t * 0.55 + fi * 1.3 + sd) * (1.5 - 0.5 * kind);
    float L = S * (0.62 + 0.38 * fract(hi * 7.13)) * (1.0 - 0.06 * abs(fi - 5.0));
    vec2 dir = vec2(sin(a), cos(a));
    float al = dot(q, dir);
    float s = clamp(al / L, 0.0, 1.0);
    float pe = dot(q, vec2(dir.y, -dir.x)) - L * bw * a * s * s;
    float d = length(vec2(pe, al - s * L));
    float k = step(d, best);
    bs = mix(bs, s, k);
    bside = mix(bside, pe, k);
    bfi = mix(bfi, fi, k);
    best = min(best, d);
  }
  float lv = smoothstep(0.55, 0.95, sin(bs * S / 0.0042 + bfi * 3.0)) * step(bs, 0.86) * kind * step(0.0, bside * (bfi - 4.5));   // leaf knots
  float w = th * mix(1.0 - 0.92 * bs, mix(1.0, 0.45, bs) + 0.55 * lv + 0.9 * smoothstep(0.86, 0.92, bs) * (1.0 - smoothstep(0.96, 1.0, bs)), kind);
  best -= w;
  bside /= max(w, 1e-4);
  float cov = smoothstep(px, -px, best) * smoothstep(0.25 * px, 0.8 * px, th * 0.5);
  if (cov <= 0.0) return vec4(0.0);
  float tip = smoothstep(0.85, 0.91, bs) * kind;
  vec3 stem = mix(mix(vec3(0.30, 0.27, 0.24), vec3(0.46, 0.42, 0.34), des_D), mix(vec3(0.52, 0.42, 0.30), vec3(0.86, 0.70, 0.42), des_D), 1.0 - kind);
  vec3 alb = mix(stem, mix(vec3(0.95, 0.22, 0.12), vec3(1.0, 0.55, 0.20), smoothstep(0.90, 1.0, bs)), tip * (0.35 + 0.65 * max(des_D, des_G)));
  float lit = clamp(0.5 + 0.5 * bside * des_ls, 0.0, 1.0);
  vec3 col = alb * (des_amb * 0.55 + des_key * des_kI * (0.12 + 0.55 * des_hi + 0.45 * lit * (1.0 - des_hi))) * (0.75 + 0.25 * bs);
  col += des_rimC * smoothstep(0.2, 1.0, bside * des_ls) * 0.55 * des_rim * des_kI * (1.0 - 0.6 * des_hi);
  col += vec3(1.0, 0.35, 0.12) * tip * des_G * 0.30;   // the red tips glow against a low sun
  return vec4(col * cov, cov);
}

// Prickly-pear pads: obovate, gently domed discs, each rising from b at angle a (rad = half-width,
// half-height). des_padC finds each pad's coverage (cheap) and keeps the front-most one at this pixel
// (P = local coords, angle, coverage; R = rad) and the union of all (U); only the front pad is shaded
// (des_padS), and where its edge overlaps a pad behind, that pad reads as the shadow it casts.
void des_padC(vec2 q, vec2 b, float a, vec2 rad, inout vec4 P, inout vec2 R, inout float U) {
  vec2 o = q - b;
  vec2 l = vec2(cos(a) * o.x - sin(a) * o.y, sin(a) * o.x + cos(a) * o.y) - vec2(0.0, rad.y);
  vec2 e = l / rad;
  e.x *= 1.0 - 0.22 * e.y;
  float cov = smoothstep(des_px, -des_px, (length(e) - 1.0) * min(rad.x, rad.y));
  float k = step(1e-4, cov);
  P = mix(P, vec4(l, a, cov), k);
  R = mix(R, rad, k);
  U += (1.0 - U) * cov;
}

// Shading of the front pad: blue-green going purple toward the rim, a lattice of areoles.
vec3 des_padS(vec4 P, vec2 rad, float u) {
  vec2 l = P.xy;
  float ca = cos(P.z);
  float sa = sin(P.z);
  vec2 e = l / rad;
  e.x *= 1.0 - 0.22 * e.y;
  float px = des_px;
  float r2 = min(dot(e, e), 1.0);
  vec2 ns = vec2(ca * e.x + sa * e.y, -sa * e.x + ca * e.y);   // the pad's tilt back to screen axes
  float dif = clamp(0.55 + 0.45 * dot(ns, vec2(des_ls * (1.0 - des_hi), 0.6 + des_hi)) * sqrt(r2), 0.0, 1.0);
  vec3 alb = mix(mix(vec3(0.24, 0.32, 0.28), vec3(0.46, 0.58, 0.42), des_D), vec3(0.52, 0.34, 0.44), smoothstep(0.6, 1.0, r2) * 0.40);
  vec3 K = des_key * des_kI;
  vec3 col = alb * (des_amb * (0.55 + 0.15 * ns.y) + K * dif * (0.25 + 0.6 * des_hi));
  col *= 1.0 - 0.22 * smoothstep(0.88, 1.0, r2);
  col += des_rimC * smoothstep(0.80, 1.0, r2) * smoothstep(0.2, 0.9, ns.x * des_ls) * 0.55 * des_rim * des_kI * (1.0 - 0.5 * des_hi);
  // Areoles in a quincunx: a tiny dark pit with a pale tuft of glochids beside it.
  vec2 g = l / u;
  g = vec2(g.x + g.y, g.x - g.y) * 0.7071;
  vec2 gf = fract(g) - 0.5;
  float av = smoothstep(4.0, 8.0, u / px) * step(r2, 0.80);
  float gl = length(gf - vec2(0.03, 0.035));
  return col * (1.0 + av * 0.9 * smoothstep(0.11, 0.05, gl)) * (1.0 - av * 0.5 * smoothstep(0.07, 0.02, length(gf)));
}

// A barrel cactus leaning a little toward the sun: a squat ribbed drum (ribs converge on its crown)
// furred with hooked red spines, a ring of yellow blossoms on top. q = offset from its foot, R = radius.
vec4 des_barrel(vec2 q, float R) {
  float px = des_px;
  vec2 e = (q - vec2(0.14 * q.y, R * 1.35)) / vec2(R, R * 1.55);
  float el = length(e);
  float d = (el - 1.0) * R;
  if (d > 4.0 * px) return vec4(0.0);
  float cov = smoothstep(px, -px, d);
  float nz = sqrt(max(1.0 - el * el, 0.0));
  float phi = atan(e.x, nz);
  float ph = phi * 13.0 + 1.3;
  float rv = smoothstep(4.0, 9.0, R / px);
  vec3 n = normalize(vec3(e.x, e.y, nz) + vec3(cos(phi), 0.0, -sin(phi)) * 0.45 * sin(ph) * rv);
  vec3 L = normalize(vec3(des_ls, mix(0.25, 1.3, des_hi), mix(-0.5, 0.55, des_hi)));
  float groove = 1.0 - 0.45 * rv * smoothstep(-0.2, -0.95, cos(ph));
  vec3 K = des_key * des_kI;
  vec3 col = mix(vec3(0.20, 0.30, 0.22), vec3(0.42, 0.50, 0.30), des_D) * (des_amb * (0.6 + 0.25 * n.y) * groove + K * max(dot(n, L), 0.0) * (0.3 + 0.7 * groove));
  // Spines: a reddish fur over the ribs and a fringe just outside the outline.
  float sp = rv * smoothstep(0.6, 1.0, cos(ph)) * (0.5 + 0.5 * sin(e.y * 40.0 + ph));
  vec3 spc = vec3(0.70, 0.30, 0.22) * (des_amb * 0.7 + K * (0.3 + 0.5 * des_hi));
  col = mix(col, spc, sp * 0.35);
  float fr = exp(-max(d, 0.0) / (1.2 * px)) * (1.0 - cov) * rv;
  float bl = smoothstep(0.80, 0.97, e.y) * smoothstep(0.55, 0.25, abs(e.x)) * (0.75 + 0.25 * sin(e.x * 30.0));
  col = mix(col, vec3(1.0, 0.82, 0.25) * (des_amb * 0.8 + K * (0.4 + 0.6 * des_hi)), bl * 0.9);
  vec3 c = col * cov + (spc * 0.8 + des_rimC * 0.5 * max(e.x * des_ls, 0.0) * (1.0 - des_hi) * des_kI) * fr * 0.6;
  return vec4(c, cov + fr * 0.35);
}

// A sandstone boulder half sunk in the sand: rounded, faintly bedded, lit on top and toward the key,
// with a collared lizard basking on it that does a push-up now and then. q = offset from its foot.
vec4 des_boulder(vec2 q, float R, float seed, float t, float liz) {
  float px = des_px;
  vec2 o = q / R;
  float n = sc_n1(o.x * 2.6 + seed) - 0.5;
  float d1 = length((o - vec2(-0.15, 0.40)) / vec2(1.30, 0.95)) - 1.0;
  float d2 = length((o - vec2(1.05, 0.12)) / vec2(0.70, 0.58)) - 1.0;
  float hh = clamp(0.5 + 0.5 * (d2 - d1) / 0.35, 0.0, 1.0);
  float d = (mix(d2, d1, hh) - 0.35 * hh * (1.0 - hh) - 0.07 * n) * R * 0.8;
  o.x *= 0.67;
  vec4 acc = vec4(0.0);
  if (d < 3.0 * px) {
    float cov = smoothstep(px, -px, d);
    float top = clamp((o.y - 0.2) / 0.8, 0.0, 1.0);
    float dif = clamp(0.30 + 0.55 * top * (0.4 + 0.6 * des_hi) + 0.45 * o.x * des_ls * (1.0 - 0.5 * des_hi), 0.0, 1.0);
    float bed = 0.94 + 0.06 * sin(o.y * 18.0 + 2.0 * n) * smoothstep(4.0, 8.0, R / px * 0.2);
    vec3 alb = mix(mix(vec3(0.62, 0.34, 0.24), u_c1 * 2.0, 0.2), vec3(0.78, 0.44, 0.26), des_D) * bed * (1.0 - 0.25 * smoothstep(0.1, 0.5, sc_n1(o.x * 7.0 + seed * 3.0)) * top);
    vec3 col = alb * (des_amb * (0.45 + 0.2 * top) + des_key * des_kI * dif * 0.85);
    col += des_rimC * exp(d / (1.5 * px)) * smoothstep(0.0, 0.6, o.x * des_ls + 0.3 * top) * 0.5 * des_rim * des_kI * (1.0 - 0.6 * des_hi);
    acc = vec4(col * cov, cov);
  }
  // Collared lizard: turquoise body, yellow head, black collar, long tail draped down the rock.
  float bob = 0.0012 * smoothstep(0.9, 1.0, sin(t * 0.35)) * abs(sin(t * 9.0));
  vec2 l = (q - vec2(-R * 0.05, R * 1.48 + bob)) / (R * 0.17);
  float body = length(l / vec2(1.6, 0.55)) - 1.0;
  float head = length((l - vec2(2.0, 0.25)) / vec2(0.75, 0.48)) - 1.0;
  vec2 tl = l - vec2(-1.4, 0.0);
  float ts = clamp(-tl.x / 3.2, 0.0, 1.0);
  float tail = abs(tl.y + ts * (1.0 + 0.3 * ts)) - 0.30 * (1.0 - ts) - 0.04;   // tapering, drooping
  tail = max(tail, max(-tl.x - 3.2 * ts - 0.05, tl.x - 0.2));
  vec2 lg = vec2(abs(abs(l.x) - 1.05) - 0.12 * (l.y + 0.6), l.y + 0.55);   // splayed legs
  float legs = max(abs(lg.x) - 0.16, abs(lg.y) - 0.42);
  float sd = min(min(body * 0.55, head * 0.48), min(tail, legs));
  float pxl = px / (R * 0.17);
  float lc = smoothstep(pxl, -pxl, sd) * liz;
  vec3 lal = mix(vec3(0.20, 0.55, 0.50), vec3(0.85, 0.78, 0.35), smoothstep(1.2, 1.8, l.x));
  lal = mix(lal, vec3(0.05), smoothstep(0.25, 0.0, abs(l.x - 1.25)) * step(-0.6, l.y));
  vec3 lcol = lal * (des_amb * 0.55 + des_key * des_kI * (0.3 + 0.5 * des_hi)) * mix(0.25, 1.0, des_D + des_G * 0.5);
  return vec4(lcol * lc + acc.rgb * (1.0 - lc), max(acc.a, lc));
}

// The whole cluster, x0 = its centre, on a dune face whose crest line is des_h2. p = foreground coords.
vec4 des_flora(vec2 p, float x0, float t) {
  vec4 acc = vec4(0.0);
  float gy = des_h2(x0) - 0.060;   // the cluster stands on one level patch of the dune face
  // front to back: boulder + lizard, barrel cactus, prickly pear, then the ocotillo or a grass tuft
  float xb = x0 - 0.20;
  if (abs(p.x - xb) < 0.07 && p.y < gy + 0.07) acc = des_boulder(p - vec2(xb, gy - 0.004), 0.030, 3.0, t, 1.0);
  float xr = x0 + 0.005;
  if (abs(p.x - xr) < 0.035 && p.y < gy + 0.07) {
    vec4 b = des_barrel(p - vec2(xr, gy + 0.002), 0.018);
    acc += (1.0 - acc.a) * b;
  }
  float xp = x0 - 0.085;
  if (abs(p.x - xp) < 0.085 && p.y < gy + 0.15) {
    vec2 q = p - vec2(xp, gy + 0.004);
    vec4 P = vec4(0.0);
    vec2 R = vec2(0.01);
    float U = 0.0;
    des_padC(q, vec2(-0.030, 0.000), -0.40, vec2(0.018, 0.026), P, R, U);
    des_padC(q, vec2(0.028, 0.000), 0.46, vec2(0.017, 0.025), P, R, U);
    des_padC(q, vec2(-0.036, 0.044), -0.85, vec2(0.016, 0.022), P, R, U);
    des_padC(q, vec2(0.040, 0.040), 0.80, vec2(0.015, 0.022), P, R, U);
    des_padC(q, vec2(0.000, 0.000), -0.04, vec2(0.021, 0.030), P, R, U);
    des_padC(q, vec2(-0.012, 0.056), -0.36, vec2(0.017, 0.024), P, R, U);
    des_padC(q, vec2(0.016, 0.054), 0.32, vec2(0.017, 0.025), P, R, U);
    des_padC(q, vec2(0.000, 0.100), -0.08, vec2(0.014, 0.020), P, R, U);
    // Magenta fruits (tunas) on the rims of the upper pads.
    vec2 f1 = q - vec2(-0.0643, 0.0778);
    vec2 f2 = q - vec2(0.0669, 0.0749);
    vec2 f3 = q - vec2(-0.0353, 0.0980);
    vec2 f4 = q - vec2(-0.0091, 0.1390);
    vec2 f5 = q - vec2(0.0027, 0.1400);
    vec2 fs = vec2(0.0040, 0.0052);
    float fd = min(min(length(f1 / fs), length(f2 / fs)), min(length(f3 / fs), min(length(f4 / fs), length(f5 / fs)))) - 1.0;
    float fc = smoothstep(des_px, -des_px, fd * 0.0040);
    if (U + fc > 0.0) {
      vec3 pc = des_padS(P, R, 0.0062);
      vec4 pp = vec4(pc * P.w + pc * 0.45 * max(U - P.w, 0.0), U);
      vec3 fcol = vec3(0.72, 0.12, 0.30) * (des_amb * 0.6 + des_key * des_kI * (0.25 + 0.55 * des_hi)) * (0.75 + 0.45 * smoothstep(0.2, -0.8, fd));
      pp = vec4(fcol * fc + pp.rgb * (1.0 - fc), fc + pp.a * (1.0 - fc));
      acc += (1.0 - acc.a) * pp;
    }
  }
  // One fan per pixel: the ocotillo where its canes can reach, otherwise the nearest of three tufts.
  vec2 qo = p - vec2(x0 + 0.075, gy + 0.010);
  float oc = step(abs(qo.x), 0.015 + qo.y * 0.75) * step(-0.005, qo.y) * step(qo.y, 0.27);
  float tx = p.x < x0 - 0.13 ? -0.14 : (p.x < x0 + 0.04 ? -0.025 : 0.125);
  vec2 qt = p - vec2(x0 + tx, gy + 0.002);
  vec2 qf = mix(qt, qo, oc);
  if (oc > 0.5 || (abs(qt.x) < 0.05 && qt.y > -0.004 && qt.y < 0.05)) {
    vec4 fan = des_fan(qf, mix(0.042, 0.26, oc), mix(1.0, 0.50, oc), oc, mix(tx * 13.0, 2.0, oc), t);
    acc += (1.0 - acc.a) * fan;
  }
  return acc;
}

// Desert scrub (creosote, brittlebush) in a few loose patches over a dune face below its crest line h:
// small domed, knobbly clumps sitting on the sand, lit on top, with a soft shadow on the side away
// from the light. k = clumps per world unit (the face is foreshortened, so cells are flatter than wide).
vec3 des_scrub(vec3 col, vec2 p, float h, float k, float seed) {
  float d = h - p.y;
  vec2 g = vec2(p.x * k, d * k * 1.8);
  vec2 id = floor(g);
  float r = hash21(id + seed);
  if (r > 0.42 * smoothstep(0.25, 0.65, sc_n1(id.x / k * 3.1 + seed * 7.0)) || d < 0.004) return col;
  vec2 c = (id + vec2(0.3 + 0.4 * hash21(id + seed + 1.7), 0.62)) / vec2(k, k * 1.8);
  float R = (0.10 + 0.14 * hash21(id + seed + 5.3)) / k * (0.8 + 4.0 * d);
  vec2 q = vec2(p.x - c.x, c.y - d);
  float px = des_px;
  float u = q.x / R;
  // Kind: creosote / brittlebush clump, a tuft of bunchgrass, a red stone, a hedgehog cactus.
  float ty = fract(r * 37.7);
  float kB = step(ty, 0.40);
  float kG = step(0.40, ty) * step(ty, 0.64);
  float kS = step(0.64, ty) * step(ty, 0.86);
  float kC = step(0.86, ty);
  float fine = smoothstep(2.0, 5.0, R * 0.45 / px);
  float top = kB * 0.74 * sqrt(max(1.0 - u * u, 0.0)) * (0.84 + 0.16 * sin(u * 5.0 + r * 40.0) * sin(u * 11.0 + r * 9.0))
            + kG * 1.15 * pow(max(1.0 - abs(u), 0.0), 0.7) * (1.0 - 0.45 * fine * abs(sin(u * 6.5 + r * 20.0)))
            + kS * 0.50 * pow(max(1.0 - u * u / 0.81, 0.0), 0.35)
            + kC * 1.10 * sqrt(max(1.0 - u * u / 0.30, 0.0));
  float hw = 1.0 - 0.1 * kS - 0.45 * kC;   // half-width of each kind (x R)
  float sd = max(max(q.y - top * R, -q.y - R * 0.25), (abs(u) - hw) * R);
  float cov = smoothstep(px, -px, sd);
  float sh = smoothstep(R * 1.3, R * 0.5, length(vec2(q.x + (des_lr * 2.0 - 1.0) * R * 1.1, (q.y + R * 0.2) * 3.2))) * (1.0 - cov) * (1.0 - 0.5 * kG);
  vec3 bc = mix(vec3(0.34, 0.26, 0.22), mix(vec3(0.50, 0.50, 0.30), vec3(0.58, 0.46, 0.28), step(0.5, fract(r * 13.0))), des_D);
  bc = bc * kB + kG * mix(vec3(0.40, 0.30, 0.25), vec3(0.78, 0.62, 0.38), des_D) + kS * mix(vec3(0.42, 0.24, 0.20), vec3(0.62, 0.36, 0.26), des_D)
     + kC * mix(vec3(0.20, 0.30, 0.24), vec3(0.38, 0.50, 0.30), des_D) * (0.85 + 0.15 * cos(u * 14.0) * fine);
  float lit = smoothstep(-0.6, 1.0, q.y / R * (1.0 + kS) + u * (des_lr * 2.0 - 1.0) * 0.6);
  vec3 bush = bc * (des_amb * 0.75 + des_key * des_kI * (0.25 + 0.60 * des_hi) * lit);
  // A few yellow brittlebush flowers by day; a magenta bloom on the hedgehog's crown.
  float fl = kB * smoothstep(0.55, 0.9, sin(u * 13.0 + r * 7.0) * sin(q.y / R * 9.0 + r * 3.0)) * step(0.45 * top * R, q.y) * step(0.5, fract(r * 5.3)) * fine;
  bush = mix(bush, vec3(1.0, 0.82, 0.25) * (des_amb * 0.7 + des_key * des_kI * 0.7), fl * 0.8);
  bush = mix(bush, vec3(0.85, 0.20, 0.55) * (des_amb * 0.7 + des_key * des_kI * 0.7), kC * smoothstep(0.30, 0.15, length(vec2(u, q.y / R - 1.05))) * fine);
  return mix(col * (1.0 - 0.35 * sh * (0.4 + 0.6 * des_kI)), bush, cov);
}

// A small camp in the dune hollow: an A-frame tent (canvas by day, glowing from inside at night) and a
// campfire that lights up from dusk, with a thin smoke wisp by day. Premultiplied colour + coverage,
// plus additive firelight in .rgb of glow (out). p = mid-dune layer coords.
vec4 des_camp(vec2 p, float h, float t, float lights, out vec3 glow) {
  float px = des_px;
  vec4 acc = vec4(0.0);
  vec3 fire = vec3(1.0, 0.55, 0.20);
  float fl = 0.80 + 0.20 * sin(t * 11.0) * sin(t * 7.3 + 1.0);
  // tent
  float tx = -0.372;
  vec2 q = p - vec2(tx, 0.1337);                 // des_h1(tx) - 0.003
  float hw = 0.019;
  float th = 0.021;
  float ax = abs(q.x - 0.002 * q.y / th);
  float e = max((ax * th + q.y * hw - th * hw) * inversesqrt(th * th + hw * hw), -q.y);
  float cov = smoothstep(px, -px, e);
  float door = smoothstep(px, -px, max((ax * th + q.y * hw * 0.34 - th * hw * 0.34 * 0.62) * inversesqrt(th * th + hw * hw * 0.12), -q.y));
  float lit = smoothstep(-0.004, 0.004, q.x * (des_lr * 2.0 - 1.0));
  vec3 canvas = vec3(0.86, 0.78, 0.62) * (0.45 + 0.55 * des_D) * (des_amb * (0.25 + 0.35 * des_D) + des_key * des_kI * (0.25 + 0.5 * lit) * (0.4 + 0.6 * des_hi + 0.5 * (1.0 - des_hi) * lit));
  canvas += fire * lights * (0.10 + 0.25 * smoothstep(0.0, hw, q.x)) * fl;
  vec3 dcol = mix(vec3(0.05, 0.04, 0.04), fire * 1.3 * fl, lights);
  vec3 tc = mix(canvas, dcol, door);
  acc = vec4(tc * cov, cov);
  // fire: a tiny flickering flame on a ring of stones, and its light
  float fx = tx + 0.036;
  vec2 f = p - vec2(fx, h - 0.0015);
  float fh = 0.0085 * fl;
  float w = 0.0030 * sqrt(max(1.0 - f.y / fh, 0.0)) * smoothstep(-0.0015, 0.0015, f.y);
  float flame = smoothstep(px, -px, abs(f.x + 0.0007 * sin(t * 9.0 + f.y * 700.0)) - w) * step(f.y, fh) * lights;
  float stones = smoothstep(px, -px, length(vec2(f.x, (f.y + 0.0005) * 2.2)) - 0.0055) * step(f.y, 0.0005);
  vec3 fc = mix(fire, vec3(1.0, 0.92, 0.6), smoothstep(fh * 0.7, 0.0, f.y) * smoothstep(w, 0.0, abs(f.x)));
  acc.rgb = acc.rgb * (1.0 - stones) + vec3(0.07, 0.05, 0.05) * (des_amb + fire * lights * 0.8) * stones;
  acc.a = max(acc.a, stones);
  acc.rgb = mix(acc.rgb, fc * 2.2, flame);
  acc.a = max(acc.a, flame);
  // smoke: a thin wisp leaning downwind, grey by day, lit warm from below at night
  float sy = f.y;
  if (sy > 0.0 && sy < 0.12) {
    float sway = sin(sy * 60.0 - t * 0.8) * 0.004 * smoothstep(0.0, 0.04, sy) + sy * sy * 3.0;
    float sw = 0.0012 + sy * 0.07;
    float sm = exp(-pow((f.x - sway) / sw, 2.0)) * exp(-sy / 0.045) * smoothstep(0.004, 0.012, sy) * 0.30 * (1.0 - acc.a);
    acc.rgb += sm * (des_amb * 0.9 + des_key * des_kI * 0.35 + fire * lights * exp(-sy / 0.008) * 0.3) * (1.0 - 0.6 * lights);
    acc.a += sm;
  }
  glow = fire * lights * fl * (exp(-length(f * vec2(1.0, 1.6)) / 0.008) * 0.30 + exp(-length(f * vec2(1.0, 2.2)) / 0.020) * 0.12);
  return acc;
}

// The landscape, front to back: accumulates premultiplied colour into acc; rem = how much sky still shows.
void des_terrain(vec2 uv, vec2 pF, vec2 rv, float t, float aa, float asp, inout vec3 acc, inout float rem) {
  // Haze: the palette's dusk haze at night / twilight, the real horizon sky (with a little warm dust)
  // by day, so distant rock turns sky-blue rather than grey.
  vec3 hz = des_glow(vec2(pF.x, max(pF.y, des_HZ)), 0.12) * 0.55;
  hz += mix(mix(u_c3, u_c1, 0.5) * 0.22, mix(des_tex(vec2(uv.x, des_HZ + 0.03)), vec3(0.86, 0.64, 0.50), 0.22) * 0.88, des_D);
  // Dust in the air lit by a low sun: a hot amber veil gathered round the sun, rose light away from it,
  // drifting in slow horizontal streaks. Each layer adds it in proportion to its depth (ins * weight).
  vec3 ins = vec3(0.0);
  if (des_G > 0.01) {
    float drift = 0.55 + 0.45 * vnoise(vec2(pF.x * 2.6 - t * 0.005, pF.y * 48.0 + 3.0));
    ins = (mix(des_amber(), vec3(1.0, 0.78, 0.50), 0.4) * exp(-length(rv * vec2(0.55, 1.0)) / 0.30) * 0.52 * des_gc
        + mix(u_a1, u_a2, 0.4) * 0.05) * des_G * drift;
  }

  float cov;
  vec3 col;

  // ---- saguaros: the big one on the foreground dune or one of the two on the mid dunes. Their boxes
  // never overlap, so one evaluation serves both (one copy of the code keeps the program small); it is
  // composited at its own layer below.
  vec2 p2 = sc_world(uv, 1.0);
  vec2 p1 = sc_world(uv, 0.72);
  float h2 = des_h2(p2.x);
  float cx = max(-0.76, -0.5 * asp + 0.10);
  float h2c = des_h2(cx);
  bool sF = abs(p2.x - cx) < 0.08 && p2.y < 0.42;
  bool sM = !sF && p1.y < 0.30 && abs(p1.x + 0.535) < 0.09;
  vec4 sg = vec4(0.0);
  if (sF || sM) {
    float big = step(p1.x, -0.535);
    vec2 pc = sF ? p2 : p1;
    vec2 bc = sF ? vec2(cx, h2c - 0.012) : vec2(mix(-0.47, -0.60, big), mix(0.1513, 0.1746, big));   // des_h1(x) - sink
    vec4 A0 = sF ? vec4(0.47, 0.17, 0.75, 0.80) : mix(vec4(0.40, 0.17, 0.68, 0.8), vec4(0.42, -0.16, 0.72, 0.8), big);
    vec4 A1 = sF ? vec4(0.33, -0.15, 0.61, 0.78) : vec4(0.30, 0.17, 0.58, 0.78 * big);
    vec4 A2 = sF ? vec4(0.66, -0.09, 0.79, 0.55) : vec4(0.0);
    sg = des_cactus(pc, bc, sF ? 0.27 : mix(0.068, 0.105, big), A0, A1, A2, sF ? 3.0 : mix(11.0, 7.0, big), sF ? 0.6 : 0.75, sF ? 1.0 : 0.0, t);
    float hc = sF ? h2 - 0.012 : des_h1(p1.x) - 0.006;
    sg *= smoothstep(hc - aa, hc + aa, pc.y);
  }

  // ---- the hawk on the big saguaro's crown and the coyote on a crest of the middle dunes (one
  // evaluation serves both; each is composited at its own layer)
  float hy = h2c + 0.2570;   // trunk top
  vec2 hq = (p2 - vec2(cx, hy)) / 0.0204;
  vec2 kq = (p1 - vec2(0.350, 0.1506)) / 0.0062;   // des_h1(0.35) - 0.0015: a crest
  bool cH = abs(hq.x) < 1.4 && hq.y > -0.9 && hq.y < 2.8;
  bool cK = !cH && kq.x > -2.8 && kq.x < 1.9 && kq.y > -0.3 && kq.y < 4.4;
  vec4 cr = vec4(0.0);
  if (cH || cK) cr = des_critter(cH ? p2 - vec2(cx, hy) : p1 - vec2(0.350, 0.1506), cH ? 0.0204 : 0.0062, cH ? 0.0 : 1.0, t);

  // ---- foreground dune (depth 1.0)
  if (cH) {
    acc += rem * cr.rgb;
    rem *= 1.0 - cr.a;
  }
  if (sF) {
    acc += rem * sg.rgb;
    rem *= 1.0 - sg.a;
  }
  float xf = min(0.62, 0.5 * asp - 0.06);
  if (p2.x > xf - 0.26 && p2.x < xf + 0.29 && p2.y < 0.40) {
    vec4 fl = des_flora(p2, xf, t);
    acc += rem * fl.rgb;
    rem *= 1.0 - fl.a;
  }
  // The two dune layers share one shading call: the front-most at this pixel is shaded (with its
  // ground scatter); in the 1-2 px fringe along the foreground crest the middle dune behind takes the
  // same colour. Keeps the program small.
  float cov2 = sc_below(p2.y, h2);
  float h1 = des_h1(p1.x);
  float cov1 = p1.y < 0.30 ? sc_below(p1.y, h1) : 0.0;
  vec3 dcol = vec3(0.0);
  if (cov2 + cov1 > 0.0) {
    bool fd = cov2 > 0.0;
    vec2 pd = fd ? p2 : p1;
    float hd = fd ? h2 : h1;
    dcol = des_sand(pd, hd, fd ? 1.3 : 2.1, fd ? 0.35 : 1.7, fd ? 95.0 : 140.0, fd ? 0.32 : 0.22, fd ? 0.03 : 0.14 - 0.06 * des_D, hz,
                    des_bsh > 0.01 ? des_bshadow(pd) : 0.0) * (fd ? mix(0.60, 0.72, des_D) : mix(0.76, 0.88, des_D));
    dcol = des_scrub(dcol, pd, hd, fd ? 10.0 : 26.0, fd ? 9.0 : 3.0);
  }
  if (cov2 > 0.0) {
    acc += rem * cov2 * (dcol + ins * 0.2);
    rem *= 1.0 - cov2;
    if (rem < 0.004) return;
  }

  // ---- mid dunes + two smaller saguaros (depth 0.72)
  if (p1.y < 0.30) {
    if (abs(p1.x + 0.345) < 0.075) {
      vec3 fg;
      vec4 cp = des_camp(p1, h1, t, sc_lights(), fg);
      float clipc = smoothstep(h1 - 0.004 - aa, h1 - 0.004 + aa, p1.y);
      acc += rem * (cp.rgb * clipc + fg);
      rem *= 1.0 - cp.a * clipc;
    }
    if (sM) {
      acc += rem * sg.rgb;
      rem *= 1.0 - sg.a;
    }
    if (cK) {
      cr *= smoothstep(h1 - 0.0015 - aa, h1 - 0.0015 + aa, p1.y);
      acc += rem * cr.rgb;
      rem *= 1.0 - cr.a;
    }
    if (cov1 > 0.0) {
      acc += rem * cov1 * (dcol + ins * 0.45);
      rem *= 1.0 - cov1;
      if (rem < 0.004) return;
    }
  }

  // ---- rock layers: near mesas (depth 0.5) and mid mesas and buttes (depth 0.3). Only the frontmost
  // rock layer at a pixel gets the full rock shading (one call keeps the program small); where a near
  // edge's anti-aliasing fringe overlaps a mid mesa, that 1-2 px sliver uses the mid layer's flat tone.
  vec2 pn = sc_world(uv, 0.5);
  vec2 pm = sc_world(uv, 0.3);
  vec3 infoN = vec3(0.0, 0.1, 0.1);
  vec3 infoM = infoN;
  vec2 hn = vec2(0.0);
  vec2 hm = vec2(0.0);
  float covN = 0.0;
  float covM = 0.0;
  if (pn.y < 0.45) {
    hn = des_nearH(pn.x, infoN);
    covN = smoothstep(aa, -aa, (pn.y - hn.x) * inversesqrt(1.0 + hn.y * hn.y));
  }
  if (pm.y < 0.38 && covN < 0.999) {
    hm = des_midH(pm.x, infoM);
    covM = smoothstep(aa, -aa, (pm.y - hm.x) * inversesqrt(1.0 + hm.y * hm.y));
  }
  vec3 rock = vec3(0.0);
  if (covN + covM > 0.0) {
    bool nh = covN > 0.0;
    rock = des_rock(nh ? pn : pm, nh ? hn : hm, nh ? infoN : infoM, nh ? 0.128 : 0.198, nh ? 24.0 : 34.0, nh ? 1.0 : 1.6,
                    nh ? 0.10 : 0.34 - 0.12 * des_G - 0.21 * des_D, nh ? mix(0.62, 0.90, max(des_D, des_G)) : 1.0, hz);
  }
  if (covN > 0.0) {
    acc += rem * covN * (rock + ins * 0.6);
    rem *= 1.0 - covN;
    if (rem < 0.004) return;
  }

  // ---- distant low dune field on the valley floor (depth 0.42)
  vec2 p0 = sc_world(uv, 0.42);
  if (p0.y < 0.21) {
    float h0 = 0.163 + 0.012 * smoothstep(0.1, 0.7, abs(p0.x)) + des_dune(p0.x, 3.4, 4.3, 0.017);
    cov = sc_below(p0.y, h0);
    if (cov > 0.0) {
      col = des_sandF(p0, h0, 0.34 - 0.20 * des_D, hz) * mix(0.88, 0.95, des_D);
      acc += rem * cov * (col + ins * 0.8);
      rem *= 1.0 - cov;
      if (rem < 0.004) return;
    }
  }

  // ---- a dust devil spinning up now and then on hot afternoons (between the valley dunes and mesas)
  float dv = des_D * (1.0 - des_G) * smoothstep(0.2, 0.8, sin(t * 0.045));
  if (dv > 0.01 && p0.y > 0.17 && p0.y < 0.29) {
    vec4 dd = des_devil(p0, t) * dv;
    acc += rem * dd.rgb;
    rem *= 1.0 - dd.a;
  }

  // ---- mid mesas and buttes (depth 0.3)
  if (covM > 0.0) {
    col = covN > 0.0 ? mix(vec3(0.74, 0.36, 0.22) * (des_amb * 0.6 + des_key * des_kI * (0.12 + 0.3 * des_hi)), hz, 0.34) : rock;
    acc += rem * covM * (col + ins * 0.9);
    rem *= 1.0 - covM;
    if (rem < 0.004) return;
  }

  // ---- far plateaus on the horizon (depth 0.1), with a heat-shimmer mirage along the floor
  if (pF.y < 0.30) {
    float shm = smoothstep(des_HZ + 0.012, des_HZ + 0.002, pF.y) * smoothstep(des_HZ - 0.03, des_HZ - 0.005, pF.y);
    vec2 pW = vec2(pF.x + shm * (0.0008 + 0.0014 * des_D) * sin(pF.y * 260.0 - t * 1.3 + 5.0 * sc_n1(pF.x * 6.0 + t * 0.12)), pF.y);
    vec4 hf = des_farH(pW.x);
    cov = smoothstep(aa, -aa, (pW.y - hf.x) * inversesqrt(1.0 + hf.y * hf.y));
    if (cov > 0.0) {
      float fny = inversesqrt(1.0 + hf.y * hf.y);
      float df = max(hf.x - pW.y, 0.0) * fny;
      float nr = mix(0.25, exp(-abs(pW.x - des_sunW.x) * 2.0), des_gc);
      // Plateaus melt into the haze; below the horizon the valley floor warms toward sunlit sand,
      // streaked by distant dune rows. On the plateaus: a pale caprock band, the cliff below it with
      // faint vertical joints, the flank turned to a low sun lit, and darker talus at the foot.
      float fl = smoothstep(des_HZ - 0.002, des_HZ - 0.035, pW.y);
      float fyy = clamp((pW.y - des_HZ) / max(hf.z, 0.004), 0.0, 1.2);
      float fcap = smoothstep(0.80, 0.86, fyy) * smoothstep(0.0, 1.5 * des_px, df);
      float fcl = smoothstep(0.50, 0.58, fyy);
      float fside = step(0.0, hf.w * des_ls) * smoothstep(0.2, 0.6, hf.y) * (1.0 - des_hi);
      float ftone = mix(0.80, 1.0, fcl) * (1.0 + 0.18 * fcap) * (1.0 + 0.35 * fside * fcl * des_kI);
      vec3 farN = mix(u_c2, u_c3, 0.5) * 0.3 * mix(1.0, ftone, 0.5);
      vec3 farD = mix(vec3(0.66, 0.42, 0.36) * ftone, des_sandAlb() * (0.9 + 0.1 * sin(pW.y * 700.0 + 6.0 * sc_n1(pW.x * 9.0))), fl)
                * (des_amb * 0.8 + des_key * des_kI * (0.12 + 0.42 * des_hi));
      col = mix(mix(farN, farD, des_D), hz, (0.62 - 0.12 * des_D) * (1.0 - 0.7 * fl * des_D));
      col += des_rimC * fside * fcl * (1.0 - fl) * 0.10 * des_G * nr;
      col += mix(u_a0, vec3(1.0, 0.9, 0.7), 0.4) * (exp(-df / (1.2 * des_px)) * 0.8 * (0.15 + 0.85 * fny) + exp(-df / 0.003) * 0.3 * fny * fny) * (0.06 + 1.1 * nr) * des_rim * (1.0 - 0.6 * des_D);
      // A road winding across the valley floor and a car crawling along it: a sun glint by day,
      // headlights from dusk, and a dust plume trailing behind it in the heat.
      float ry = des_HZ - 0.017 + 0.003 * sin(pW.x * 1.1 + 1.0);
      col *= 1.0 - 0.14 * des_D * smoothstep(1.3 * des_px, 0.4 * des_px, abs(pW.y - ry));
      vec2 cq = pW - vec2(mod(t * 0.011, 3.2) - 1.6, ry + 0.0012);
      float pl = exp(cq.x / 0.05) * step(cq.x, 0.0) * exp(-pow((cq.y - 0.0025) / (0.0015 - cq.x * 0.07), 2.0));
      col = mix(col, vec3(0.92, 0.74, 0.56) * (des_amb * 0.6 + des_key * des_kI * 0.5), pl * 0.55 * des_D);
      col += vec3(1.0, 0.86, 0.62) * (smoothstep(1.8 * des_px, 0.3 * des_px, length(cq)) * (1.6 * sc_lights() + 0.7 * des_D)
                                      + exp(-length(cq * vec2(0.35, 1.5)) / 0.004) * 0.22 * sc_lights());
      float mir = exp(-max(des_HZ - pW.y, 0.0) / 0.006) * smoothstep(des_HZ + 0.004, des_HZ - 0.002, pW.y);
      col += hz * mir * (0.25 + 0.15 * des_D) * (0.8 + 0.2 * sin(pW.y * 900.0 + t * 1.1));
      acc += rem * cov * (col + ins);
      rem *= 1.0 - cov;
    }
  }

}

vec3 scene_desert(vec2 uv, vec3 sky) {
  float t = u_time;
  float aa = sc_aa();
  des_px = 1.0 / u_res.y;
  float en = clamp(u_energy, 0.0, 1.0);
  float asp = sc_aspect();
  des_gap = 0.405 * asp;

  // ---- lighting for this moment (shared by every layer)
  float el = u_sunElev;
  des_D = u_day;
  des_G = clamp(u_golden, 0.0, 1.0);
  des_N = sc_nightVis();
  des_sunW = vec2((u_sun.x - 0.5) * asp, u_sun.y);
  vec2 moonW = vec2(0.30 * asp, 0.70);
  float ws = smoothstep(-0.22, -0.02, el);
  des_sun = mix(moonW, des_sunW, ws);
  des_kI = mix(0.95 * des_N, smoothstep(-0.10, 0.02, el), ws);
  des_hi = mix(0.28, smoothstep(0.06, 0.70, el), ws);
  des_rim = mix(0.55, 1.0 - 0.75 * smoothstep(0.10, 0.55, el), ws);
  des_lr = clamp(0.5 + des_sun.x * 0.9, 0.0, 1.0);
  des_ls = clamp(des_sun.x * 3.0, -1.0, 1.0);
  des_gc = smoothstep(-0.45, -0.08, el);
  des_bsh = smoothstep(-0.06, 0.02, el) * (1.0 - smoothstep(0.12, 0.40, el)) * 0.75;
  des_gI = mix(0.55, 1.25, des_G) * (1.0 - des_D * (1.0 - des_G));
  // Key: violet-silver moonlight · hot white sun · molten orange at sunset (rosier gold at sunrise).
  vec3 kN = mix(vec3(0.72, 0.74, 1.0), des_amber(), 0.45) * 1.05;
  vec3 kG = mix(mix(vec3(1.0, 0.44, 0.14), des_amber(), 0.30) * 1.95, vec3(1.0, 0.60, 0.46) * 1.7, u_dawn * 0.55);
  des_key = mix(mix(kN, vec3(1.0, 0.92, 0.78) * 1.3, des_D), kG, des_G);
  // Fill: the palette's violet night · deep desert-sky blue by day · rose-violet (lavender at dawn).
  vec3 aG = mix(vec3(0.48, 0.28, 0.46), vec3(0.42, 0.36, 0.60), u_dawn * 0.7);
  des_amb = mix(mix(des_skyL(), vec3(0.24, 0.36, 0.66), des_D), mix(des_skyL() * 1.2, aG, 0.6), des_G * 0.75);
  des_rimC = mix(mix(u_a0, vec3(1.0, 0.9, 0.75), 0.3), vec3(0.80, 0.80, 1.0), des_N * 0.35);

  vec2 pF = sc_world(uv, 0.1);
  vec2 rv = pF - des_sunW;
  vec3 acc = vec3(0.0);
  float rem = 1.0;
  if (uv.y < 0.47) {
    des_terrain(uv, pF, rv, t, aa, asp, acc, rem);
    if (rem < 0.004) return acc;
  }

  // ---- sky (only where the terrain leaves it visible)
  // Smooth the faint aurora's fine vertical striations into a soft glow (they read as streaks over the
  // desert sky); only at night, when there is aurora. Offsets in world units (same on every aspect).
  vec3 t0 = des_tex(uv);
  vec3 base = t0;
  if (des_D < 0.98) {
    vec2 o1 = vec2(0.012 / asp, 0.0);
    vec2 o2 = vec2(0.030 / asp, 0.0);
    vec3 tb = t0 + des_tex(uv + o1) + des_tex(uv - o1) + des_tex(uv + o2) + des_tex(uv - o2);
    base = mix(t0, tb * 0.2, 0.9 * (1.0 - des_D));
  }
  // Theme grade (night and twilight): keep the sky's brightness but steer its hue along a designed
  // gradient (rose above the amber band, mauve, a deep violet zenith) so every palette reads clean.
  float sx = exp(-abs(pF.x - des_sunW.x) * 1.4) * des_gc;
  vec3 tint = mix(mix(u_a1, des_amber() + vec3(0.0, 0.10, 0.05), des_G * sx * 0.7), u_a2, smoothstep(0.26, 0.55, uv.y) - 0.25 * sx);
  tint = mix(tint, vec3(0.34, 0.26, 0.70) + u_c3, smoothstep(0.50, 0.95, uv.y));
  base = mix(base, tint * (sc_luma(base) / max(sc_luma(tint), 0.01)), 0.75 * (1.0 - des_D) * smoothstep(0.22, 0.34, uv.y));
  vec3 skyG = base + (sky - t0) + des_glow(pF, 1.0);
  // Golden hour: saturate the lower sky toward molten orange round the sun (rosier at sunrise).
  skyG *= mix(vec3(1.0), mix(vec3(1.20, 0.84, 0.62), vec3(1.12, 0.84, 0.90), u_dawn), des_G * exp(-max(pF.y - des_HZ, 0.0) / 0.24) * (0.45 + 0.55 * sx));

  // Designed sky: a rosy twilight belt, the evening star, a crescent moon and the Milky Way at night,
  // soaring birds by day.
  if (pF.y > 0.27) {
    skyG += mix(u_a1, u_a2, 0.45) * 0.030 * exp(-pow((pF.y - 0.40) / 0.11, 2.0)) * (0.6 + 0.4 * en) * (1.0 - des_D);
    vec2 vp = vec2(des_gap - 0.26, 0.47);
    float vd = length(pF - vp);
    skyG += vec3(1.0, 0.95, 0.86) * (smoothstep(2.2 * des_px, 0.3 * des_px, vd) * 0.9 + exp(-vd / 0.005) * 0.10 + exp(-vd / 0.02) * 0.03) * (1.0 - smoothstep(0.08, 0.40, des_D));
    if (des_N > 0.01) {
      // Crescent moon, lit from below-right (the long-set sun), earthshine on the dark limb.
      vec2 mq = pF - moonW;
      float md = length(mq);
      float mr = 0.022;
      if (md < 0.2) {
        float disc = smoothstep(mr + des_px, mr - des_px, md);
        float lit = smoothstep(-des_px, des_px, length(mq - vec2(-0.30, 0.20) * mr) - mr * 0.96);
        // Maria (dark seas), a few craters with a bright rim on the side facing the sun and a dark one
        // opposite, and one young rayed crater; on the dark limb only the earthshine shows the seas.
        vec2 mu = mq / mr;
        float mar = 1.0 - 0.24 * smoothstep(0.42, 0.68, vnoise(mu * 2.3 + 4.0)) - 0.10 * smoothstep(0.5, 0.8, vnoise(mu * 5.0 + 9.0));
        float cv = smoothstep(14.0, 26.0, mr / des_px);
        vec2 dq = mu - vec2(0.72, 0.18);
        vec2 ty = mu - vec2(0.55, -0.55);
        mar *= 1.0 + (smoothstep(0.03, 0.0, abs(length(dq) - 0.11)) * dq.x * 3.0 - smoothstep(0.11, 0.05, length(dq)) * 0.12
                      + smoothstep(0.05, 0.0, length(ty) - 0.04) * 0.5 + exp(-length(ty) / 0.20) * 0.12) * cv;
        vec3 mc = mix(vec3(1.0, 0.95, 0.86), u_a1, 0.12);
        skyG += (mc * disc * (0.05 * (0.6 + 0.4 * mar) + 1.1 * lit * mar) + mc * exp(-max(md - mr, 0.0) / 0.03) * 0.10) * des_N;
      }
      // Now and then a meteor streaks down one side of the sky (~0.8 s, at most one every 9 s).
      float mi = floor(t / 9.0);
      float mf = t - mi * 9.0;
      if (mf < 0.8 && hash11(mi * 1.73) > 0.4) {
        float msd = hash11(mi * 5.3) > 0.5 ? 1.0 : -1.0;
        vec2 mdir = normalize(vec2(-msd, -0.55));
        vec2 mo = pF - vec2(msd * (0.38 + 0.45 * hash11(mi * 7.1)), 0.66 + 0.26 * hash11(mi * 3.9)) - mdir * mf * 0.30;
        float mal = dot(mo, mdir);
        float ms = smoothstep(1.3 * des_px, 0.2 * des_px, abs(dot(mo, vec2(-mdir.y, mdir.x)))) * smoothstep(-0.11, 0.0, mal) * step(mal, 0.0) * (1.0 + mal / 0.11);
        skyG += vec3(0.90, 0.93, 1.0) * ms * sin(mf * 3.927) * des_N * 1.2;
      }
      vec2 o = pF - vec2(-0.55, 0.62);
      float al = dot(o, vec2(0.80, 0.60));
      float ac = dot(o, vec2(-0.60, 0.80)) + 0.03 * sin(al * 3.1 + 1.0);
      float wb = 0.08 + 0.03 * al;
      float band = exp(-ac * ac / (wb * wb)) * smoothstep(0.27, 0.48, pF.y) * smoothstep(0.20, 0.46, length(pF - vec2(0.0, 0.54))) * des_N;
      if (band > 0.01) {
        float n = vnoise(vec2(al * 8.0, ac * 14.0) + 3.0);
        float n2 = vnoise(vec2(al * 21.0, ac * 30.0) + 11.0);
        float n3 = n * n2 * 1.6;
        // Dust: lanes and knots across the band, and the Great Rift, a dark ragged lane splitting its
        // lower half; between them, mottled star clouds.
        float rc = ac - 0.010 - 0.016 * sin(al * 5.0 + 1.0) - 0.010 * (n2 - 0.5);
        float rift = exp(-pow(rc / (wb * (0.12 + 0.10 * n)), 2.0)) * smoothstep(0.30, -0.10, al) * (0.6 + 0.4 * n3);
        float dust = max(smoothstep(0.40, 0.74, n * 0.55 + n2 * 0.30 + n3 * 0.15) * exp(-pow((ac - 0.01) / (wb * 0.5), 2.0)), rift * 0.9);
        float clouds = smoothstep(0.45, 0.85, n2 * 0.55 + n3 * 0.45);
        float glow = band * (0.42 + 0.40 * n + 0.40 * clouds) * (1.0 - 0.85 * dust);
        // Pale violet-white along the band, warming toward the bright core low over the left mesas, with
        // a couple of small rose nebulae.
        vec3 mwc = mix(mix(vec3(0.80, 0.78, 0.95), u_a2, 0.25), vec3(1.0, 0.82, 0.62), exp(-max(al + 0.05, 0.0) / 0.22) * 0.6);
        float core = exp(-length((pF - vec2(-0.74, 0.43)) * vec2(1.0, 1.5)) / 0.10) * (0.6 + 0.4 * n);
        skyG += mwc * (glow * (0.10 + 0.05 * n2) + core * band * (1.0 - 0.7 * dust) * 0.08) * (0.7 + 0.3 * en);
        float neb = exp(-length((pF - vec2(-0.63, 0.50)) * vec2(1.0, 1.4)) / 0.010) + 0.7 * exp(-length(pF - vec2(-0.40, 0.66)) / 0.007);
        skyG += mix(u_a1, vec3(1.0, 0.42, 0.52), 0.6) * neb * band * (1.0 - 0.5 * dust) * 0.10;
        vec2 g = pF * 190.0;
        vec2 id = floor(g);
        if (hash21(id + 71.0) < glow * 0.26) {
          float sd = length(fract(g) - 0.25 - 0.5 * hash22(id + 5.0));
          skyG += vec3(0.95, 0.92, 1.0) * smoothstep(0.22, 0.02, sd) * (0.06 + 0.7 * pow(hash21(id + 9.0), 3.0));
        }
      }
    }
    if (pF.y > 0.45 && pF.x < -0.2) {
      float bv = 1.0 - des_N;
      if (bv > 0.01) {
        float bc = des_birds(pF, t);
        skyG = mix(skyG, des_amb * 0.25 + des_key * 0.04, bc * bv * 0.9);
      }
    }
  }

  // Three balloons at different distances (the nearest one by x is evaluated): the big one over the
  // left mesas, a smaller one on the right that launches a little later, a far, hazy one to the left.
  float bv = pF.x < -0.60 ? 2.0 : (pF.x < -0.20 ? 0.0 : 1.0);
  float rise = smoothstep(0.22 + 0.06 * bv, 0.7 + 0.05 * bv, des_D);
  vec3 bc = bv < 0.5 ? vec3(-0.44 + 0.03 * sin(t * 0.021), 0.12 + 0.625 * sqrt(rise), 0.020)
          : (bv < 1.5 ? vec3(0.55 + 0.04 * sin(t * 0.017 + 2.0), 0.10 + 0.56 * sqrt(rise), 0.0125)
                      : vec3(-0.76 + 0.02 * sin(t * 0.013 + 4.0), 0.30 + 0.30 * sqrt(rise), 0.0085));
  if (rise > 0.001 && abs(pF.x - bc.x) < bc.z * 1.3 && abs(pF.y - bc.y + bc.z * 0.5) < bc.z * 1.7) {
    vec4 bl = des_balloon(pF, bc.xy + vec2(0.0, bc.z * 0.3 * sin(t * 0.29 + bv)), bc.z, bv, t);
    bl.rgb = mix(bl.rgb, skyG * bl.a, (0.10 + 0.14 * bv) * (1.0 - 0.5 * des_G));
    skyG = skyG * (1.0 - bl.a) + bl.rgb;
  }

  // Crepuscular rays fanning up from the sun near the horizon, drifting very slowly.
  float rd = length(rv);
  if (des_G > 0.01 && rd < 0.55 && rv.y > -0.02) {
    float ang = atan(rv.y, rv.x);
    float ray = sc_n1(ang * 7.0 + 3.0 + t * 0.012) * (0.6 + 0.4 * sc_n1(ang * 17.0 - t * 0.017 + 7.0));
    ray = smoothstep(0.15, 0.75, ray);
    skyG += mix(u_a0, u_a1, 0.5) * ray * exp(-rd / 0.17) * smoothstep(0.035, 0.09, rd)
          * smoothstep(-0.02, 0.03, rv.y) * 0.10 * (0.6 + 0.4 * en) * u_intensity * des_G;
  }
  if (des_G > 0.01 && abs(pF.y - 0.286) < 0.036 && abs(rv.x) < 0.9) {
    vec4 cl = des_clouds(pF, t);
    skyG = skyG * (1.0 - cl.a) + cl.rgb;
  }
  return acc + rem * skyG;
}
`,
};
