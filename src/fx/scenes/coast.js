// Scene: Moonlit coast (theme: ocean).
// A sea seen from the shore that follows the clock: ripples in sets over a long, low swell rolling
// in and crossed by a shorter one, drifting gusts (cat's paws) that roughen and darken it, wind
// slicks that calm it into mirror streaks, all reflecting the living sky (a glittering moon path in
// a soft sheen by night, the sun's glitter path by day, a warm sheen once it drops behind the
// headland) and melting into the haze toward the horizon; turquoise shallows, swell crests glowing
// green where the light shines through them, whitecaps that leave foam streaks and lacy patches,
// a red can buoy with a slowly pulsing light, hazy islands with sunlit and shaded flanks, a sloop
// on the horizon and a small fishing boat at anchor (masthead lamp and lit wheelhouse by night), a
// stratified headland whose flank breaks into buttresses with lit and shadowed planes (its far end
// hazier than its near one) under a turf cap with an earthy, grass-fringed lip, with a sea cave at
// its foot, a seabird colony and its whitewash on the seaward ledges, a thin waterfall down the
// nearer buttress, sea stacks and thrift; on the skyline gorse, a post-and-wire fence and grazing
// sheep; a striped lighthouse (after dusk its lantern glows and a slow, soft beam sweeps through
// the night haze and glances off the water) and a keeper's cottage with a smoking chimney, gulls
// and a distant skein of birds by day, surf and spray at the cliff foot; in both bottom corners
// layered granite stones split by joints into lit facets, with lichen, barnacles, wrack and wet
// feet, the swell rising and draining against them, spray bursting off the bigger swells and foam
// threads spreading across the water; and drifting sea mist. Lighting blends from palette
// moonlight to sunlit materials through one set of shared factors. Every helper is prefixed
// "cst_"; entry point scene_coast.
export default {
  key: 'coast',
  name: 'Moonlit coast',
  glsl: `
// ------------------------------------------------------------------ scene: coast (cst_*)
const float cst_HOR = 0.30;   // horizon, uv.y
const float cst_F = 1.0;      // focal length in screen heights
const float cst_CAMH = 1.0;   // camera height above the sea (world units)
const float cst_YA = 0.262;   // waterline of the headland
const float cst_YC = 0.045;   // waterline of the foreground boulders
const float cst_SB = 0.0165;  // rock strata band thickness (unscaled)
const float cst_ZB = 22.0;    // distance of the fishing boat (camera heights)

// Time-of-day light, set once at the top of scene_coast and shared by every layer.
vec3 cst_L;     // key light direction, camera space (x right, y up, z into the scene)
vec3 cst_sun;   // direct sunlight (0 once the sun is down)
vec3 cst_amb;   // daylight sky fill: blue by day, rose / lavender at sunset / sunrise
float cst_dk;   // 0 palette-lit night .. 1 naturally lit materials

// A naturally lit material: albedo under the sky fill plus sunlight at Lambert factor lam.
vec3 cst_lit(vec3 alb, float lam) { return alb * (cst_amb + cst_sun * lam); }
float cst_lam(vec3 n) { return max(dot(n, cst_L), 0.0); }

// 0 on phones .. 1 on desktop.
float cst_k() { return smoothstep(0.55, 1.5, sc_aspect()); }
float cst_hs() { return mix(0.80, 1.0, cst_k()); }

// Screen-anchored placements (world x) so phones still frame moon and lighthouse.
vec2 cst_moonPos() {
  float k = cst_k();
  return vec2((mix(0.21, 0.18, k) - 0.5) * sc_aspect(), mix(0.80, 0.78, k));
}
float cst_headX() {
  return (mix(0.87, 0.785, smoothstep(0.5, 1.8, sc_aspect())) - 0.5) * sc_aspect();
}

// Anti-aliased inside test for a box-like distance d (< 0 inside) with AA half-width a, and that
// distance for |x| < hx inside the band y0..y1: one smoothstep per shape keeps the compile lean.
float cst_in(float d, float a) { return smoothstep(a, -a, d); }
float cst_rect(float x, float hx, float y, float y0, float y1) { return max(abs(x) - hx, max(y0 - y, y - y1)); }
float cst_band(float v, float a, float b) {
  float aa = sc_aa();
  return smoothstep(a - aa, a + aa, v) * smoothstep(b + aa, b - aa, v);
}
float cst_blob(vec2 q, vec2 c, float r) {
  vec2 d = q - c;
  return exp(-dot(d, d) / (r * r));
}

// One island hump: keeps the tallest so far in r = (height, offset from its crown in half-widths).
void cst_bump(float x, float c, float w, float h, inout vec2 r) {
  float d = (x - c) / w;
  float q = sqrt(max(1.0 - d * d, 0.0));
  float y = h * q * sqrt(q);
  r = y > r.x ? vec2(y, d) : r;
}
// Distant islands sitting on the horizon: (height above the horizon, offset from the crown).
vec2 cst_islands(float x, float mx) {
  float y = x * 16.0 + 1.0;
  float n = 0.65 + 0.8 * (0.5 * sc_n1(y) + 0.25 * sc_n1(y * 2.07 + 17.3) + 0.125 * sc_n1(y * 4.28 + 52.1));
  vec2 r = vec2(0.0);
  cst_bump(x, -0.165, 0.085, 0.019 * n, r);
  cst_bump(x, -0.300, 0.150, 0.008 * n, r);
  cst_bump(x, -0.095, 0.030, 0.011, r);
  cst_bump(x, 0.085, 0.035, 0.008, r);
  cst_bump(x, 0.130, 0.010, 0.013, r);
  cst_bump(x, mx + 0.055, 0.045, 0.010 * (0.8 + 0.4 * sc_n1(x * 30.0)), r);
  return r;
}
// Far coastline receding behind the headland toward the horizon.
float cst_capeH(float u) {
  float r = smoothstep(-0.46, -0.04, u);
  float n = 0.5 * sc_n1(u * 11.0 + 5.0) + 0.25 * sc_n1(u * 22.8 + 22.3) + 0.14 * sc_n1(u * 47.1 + 63.6);
  return r * r * 0.058 + (0.010 * (n - 0.40) + 0.002) * r;
}

// Anisotropic glint lobe: residual slope r against per-axis slope variance sv.
float cst_lobe(vec2 r, vec2 sv) {
  return exp(-0.5 * (r.x * r.x / sv.x + r.y * r.y / sv.y)) / (6.2831853 * sqrt(sv.x * sv.y));
}
// Glint toward the light direction Ld for the view ray rd over waves of mean slope g.
float cst_glint(vec3 Ld, vec3 rd, vec2 g, vec2 sv) {
  vec3 H = normalize(Ld - rd);
  return cst_lobe(-H.xz / max(H.y, 0.05) - g, sv);
}

// The lighthouse beam glowing in the night haze, seen along the ray O + s * rd (camera space):
// closest approach to the beam axis (from the lantern Lp along D), a cone that widens and thins
// along its length and grows as the beam turns toward the eye (a longer path through it, capped
// so it swells but never flashes), with soft drifting haze in it. wk widens the cone (for its
// rippled reflection). sR = ray distance to that point.
float cst_beam(vec3 O, vec3 rd, vec3 Lp, vec3 D, float wk, float t, out float sR) {
  vec3 w0 = O - Lp;
  float bb = dot(rd, D);
  float dd = dot(rd, w0);
  float ee = dot(D, w0);
  float den = max(1.0 - bb * bb, 1e-4);
  sR = (bb * ee - dd) / den;
  float sB = (ee - bb * dd) / den;
  vec3 dv = w0 + sR * rd - sB * D;
  float wid = (0.22 + 0.065 * max(sB, 0.0)) * wk;
  float r2 = dot(dv, dv) / (wid * wid);
  if (r2 > 16.0 || sB < -0.5) return 0.0;
  float haze = 0.70 + 0.55 * sc_n1(sB * 0.22 - t * 0.12 + dv.y / wid * 0.35);
  return (exp(-r2) + 0.22 * exp(-0.25 * r2)) * smoothstep(-0.5, 1.2, sB) * exp(-max(sB, 0.0) / 42.0) * haze
         / (sqrt(wid) * max(sqrt(den), 0.36));
}

// A gull in flight about c (half-span sz): two cambered wings, flap -1 (down) .. 1 (up).
// Returns coverage; tip = 1 on the dark wingtips.
float cst_gull(vec2 p, vec2 c, float sz, float fl, float aa, out float tip) {
  vec2 q = (p - c) / sz;
  float a = aa / sz;
  float ax = abs(q.x);
  float y = (0.20 + 0.45 * fl) * ax - (0.28 + 0.14 * fl) * ax * ax;
  float th = 0.10 * (1.0 - 0.75 * ax) + 0.025;
  float wing = smoothstep(th + a, th - a, abs(q.y - y)) * smoothstep(1.0 + a, 1.0 - a, ax);
  float body = smoothstep(1.0 + 6.0 * a, 1.0 - 6.0 * a, length((q - vec2(0.0, -0.03)) / vec2(0.27, 0.09)));
  tip = smoothstep(0.70, 0.84, ax);
  return max(wing, body);
}

// Headland plateau height above the waterline (unscaled), noise-free: exact under the buildings.
float cst_plat(float u) {
  float gq = (u - 0.150) / 0.045;
  return 0.150 + 0.026 * smoothstep(-0.05, 0.10, u) - 0.020 * exp(-gq * gq) + 0.090 * smoothstep(0.17, 0.60, u);
}
// Top line: plateau + rolling turf (calm around the buildings), rounded over the seaward edge.
float cst_top(float u) {
  float busy = 1.0 - smoothstep(-0.098, -0.088, u) * (1.0 - smoothstep(-0.020, -0.008, u));
  float n = 0.022 * (sc_fbm1(u * 7.0 + 2.3) - 0.5) + 0.0015 * sc_n1(u * 90.0);
  float sh = 1.0 - smoothstep(-0.112, -0.083, u);
  return cst_plat(u) + n * busy - 0.011 * sh * sh;
}
// Gorse bushes humped along the cliff top beyond the cottage: height above the turf (unscaled);
// gs = |slope| of their outline, for its anti-aliasing.
float cst_gorse(float u, out float gs) {
  float c = floor(u / 0.021);
  float h = hash11(c * 4.7 + 1.3);
  float x = u - (c + 0.5 + (hash11(c * 2.3) - 0.5) * 0.5) * 0.021;
  float r = 0.0030 + 0.0040 * h;
  float k = step(0.42, h) * 0.85 * smoothstep(0.035, 0.06, u) * (1.0 - smoothstep(0.46, 0.50, u));
  float y = sqrt(max(r * r - x * x, 0.0));
  gs = k * min(abs(x) / max(y, 1e-5), 6.0) * step(abs(x), r);
  return k * y;
}
// Grass tufts in clumps along the turf edge (two interleaved blade rows). bs = |slope| for AA.
float cst_blades(float x, out float bs) {
  float clump = 0.15 + 0.85 * smoothstep(0.30, 0.70, sc_n1(x * 70.0 + 3.0));
  float c1 = x / 0.0024;
  float f1 = fract(c1) - 0.5;
  float r1 = hash11(floor(c1) * 3.17 + 0.3);
  float a1 = max(1.0 - abs(f1) * 2.0, 0.0);
  float b1 = a1 * a1 * (0.0012 + 0.0026 * r1);
  float c2 = x / 0.0037 + 0.41;
  float f2 = fract(c2) - 0.5;
  float r2 = hash11(floor(c2) * 5.11 + 9.0);
  float a2 = max(1.0 - abs(f2) * 2.0, 0.0);
  float b2 = a2 * a2 * (0.0008 + 0.0040 * r2 * r2);
  bs = clump * (b1 > b2 ? 4.0 * a1 * (0.0012 + 0.0026 * r1) / 0.0024 : 4.0 * a2 * (0.0008 + 0.0040 * r2 * r2) / 0.0037);
  return max(b1, b2) * clump;
}

// Seaward face of the headland (local x) at height w: an irregular, slightly leaning wall with
// shallow strata steps and a wave-cut notch at the waterline. s = strata coordinate, o = protrusion.
float cst_face(float w, float u, float e, out float s, out float o) {
  s = (w - 0.06 * u) / cst_SB + 0.22 * sc_n1(u * 48.0 + 4.0);
  float bi = floor(s);
  o = mix(hash11(bi * 7.31 - 5.61), hash11(bi * 7.31 + 1.7), smoothstep(0.0, e, fract(s))) - 0.5;
  return -0.117 + 0.045 * w + 0.012 * (sc_n1(w * 11.0 + 1.3) - 0.5) + 0.0032 * o + 0.010 * exp(-max(w, 0.0) / 0.0055);
}
// Sea stack g = (centre, base half-width, top half-width, height), tapering, with a slanted top.
void cst_stack(float u, float w, float o, float bl, vec4 g, float aa, float aaw,
               inout float m, inout float dl, inout float tp, inout float wd) {
  float hw = mix(g.y, g.z, clamp(w / g.w, 0.0, 1.0)) + 0.0012 * o + 0.0012 * sin(w * 150.0 + g.x * 90.0);
  float top = g.w + 0.16 * (u - g.x) + bl;
  float mm = smoothstep(-aa, aa, hw - abs(u - g.x)) * smoothstep(top + aaw, top - aaw, w);
  bool bt = mm > m;
  dl = bt ? u - g.x + hw : dl;
  tp = bt ? top : tp;
  wd = bt ? 2.0 * hw : wd;
  m = max(m, mm);
}
// Headland + sea stacks at (u, w): coverage; dl = distance from the seaward edge, tp = local top,
// wd = rock width (stacks), s/o = strata coordinate and band protrusion.
float cst_head(float u, float w, float topB, float bl, float aa, float aaw, float e,
               out float dl, out float tp, out float wd, out float s, out float o) {
  float fx = cst_face(w, u, e, s, o);
  float m = smoothstep(fx - aa, fx + aa, u) * smoothstep(topB + aaw, topB - aaw, w);
  dl = u - fx;
  tp = topB;
  wd = 1.0;
  cst_stack(u, w, o, bl, vec4(-0.151, 0.0130, 0.0086, 0.066), aa, aaw, m, dl, tp, wd);
  cst_stack(u, w, o, 0.0, vec4(-0.131, 0.0070, 0.0048, 0.030), aa, aaw, m, dl, tp, wd);
  cst_stack(u, w, o, 0.0, vec4(-0.177, 0.0066, 0.0040, 0.016), aa, aaw, m, dl, tp, wd);
  return m;
}
// A nearer buttress overlapping the headland's flank: coverage, distance from its left edge dl
// and its top tp.
float cst_front(float u, float w, float o, float aa, float aaw, out float dl, out float tp) {
  float x1 = 0.030 + 0.07 * w + 0.010 * (sc_n1(w * 14.0 + 3.0) - 0.5) + 0.0025 * o;
  tp = 0.062 + 0.075 * smoothstep(0.02, 0.38, u) + 0.012 * (sc_n1(u * 30.0 + 1.0) - 0.5) + 0.004 * (sc_n1(u * 120.0) - 0.5);
  dl = u - x1;
  return smoothstep(x1 - aa, x1 + aa, u) * smoothstep(tp + aaw, tp - aaw, w);
}

// Silhouette of the headland, its stacks (x) and the buttress (y) for the mirror image in the
// sea (no strata detail). dl / dlF = distance from their left edges; tpF = buttress top.
vec2 cst_headR(float u, float w, float topW, float tpF, float aa, float aaw, out float dl, out float dlF) {
  float fx = -0.117 + 0.045 * w + 0.012 * (sc_n1(w * 11.0 + 1.3) - 0.5) + 0.010 * exp(-max(w, 0.0) / 0.0055);
  float m = smoothstep(fx - aa, fx + aa, u) * smoothstep(topW + aaw, topW - aaw, w);
  dl = u - fx;
  vec3 c = vec3(-0.151, -0.131, -0.177);
  vec3 hw = mix(vec3(0.0130, 0.0070, 0.0066), vec3(0.0086, 0.0048, 0.0040), clamp(w / vec3(0.066, 0.030, 0.016), 0.0, 1.0));
  vec3 d = hw - abs(u - c);
  vec3 top = vec3(0.066, 0.030, 0.016) + 0.16 * (u - c);
  vec3 ms = smoothstep(-aa, aa, d) * smoothstep(top + aaw, top - aaw, vec3(w));
  m = max(m, max(ms.x, max(ms.y, ms.z)));
  dl = mix(dl, 1.0, max(ms.x, max(ms.y, ms.z)));
  float x1 = 0.030 + 0.07 * w + 0.010 * (sc_n1(w * 14.0 + 3.0) - 0.5);
  dlF = u - x1;
  return vec2(m, smoothstep(x1 - aa, x1 + aa, u) * smoothstep(tpF + aaw, tpF - aaw, w));
}

// One faceted boulder: convex polygon top (min of four lines). g = (centre, half-width, height,
// apex offset in half-widths), k = slopes (left flank, left top, right top, right flank) in
// heights per half-width. ox shifts x back to world space. r = (top, slope, stone height, apex x)
// of the tallest stone so far.
void cst_stone(float x, vec4 g, vec4 k, float ox, inout vec4 r) {
  float xa = g.x + g.w * g.y;
  vec4 sl = vec4(k.x, k.y, -k.z, -k.w) * (g.z / g.y);
  vec4 yy = vec4(sl.x * (x - g.x + g.y), g.z + sl.y * (x - xa), g.z + sl.z * (x - xa), sl.w * (x - g.x - g.y));
  float y = min(min(yy.x, yy.y), min(yy.z, yy.w));
  float s = y == yy.x ? sl.x : (y == yy.y ? sl.y : (y == yy.z ? sl.z : sl.w));
  r = y > r.x ? vec4(y, s, g.z, xa + ox) : r;
}
// Fallen blocks at the foot of the headland (local x, heights unscaled above the waterline).
// (one loop body rather than seven inlined copies: D3D compile time grows fast with code size)
vec4 cst_foot(float u) {
  vec4 r = vec4(0.0);
  for (int i = 0; i < 7; i++) {
    if (u_time < -1.0e9) break; // never taken: keeps D3D from unrolling this body
    float fi = float(i);
    vec4 g = fi < 0.5 ? vec4(-0.106, 0.020, 0.014, -0.35) : fi < 1.5 ? vec4(-0.083, 0.012, 0.007, 0.20)
           : fi < 2.5 ? vec4(-0.141, 0.008, 0.005, 0.00) : fi < 3.5 ? vec4(0.024, 0.018, 0.010, 0.10)
           : fi < 4.5 ? vec4(0.050, 0.010, 0.005, -0.10) : fi < 5.5 ? vec4(0.200, 0.024, 0.012, 0.00) : vec4(0.300, 0.030, 0.016, 0.20);
    cst_stone(u, g, vec4(2.6, 0.22, 0.40, 2.4) + vec4(0.2, 0.04, 0.05, 0.4) * sin(fi * vec4(2.1, 1.3, 3.7, 0.9)), 0.0, r);
  }
  return r;
}
// Foreground stones in both bottom corners (desktop widths only), back to front on each side
// (sd -1 left, +1 right): (centre's distance from the screen edge, half-width, height, waterline y;
// a higher waterline stands farther back). Left: a big outcrop running off the edge, a ledge in
// front of it and stones stepping down to an awash rock; right: the same under the headland.
vec4 cst_rockG(float i, float sd) {
  vec4 l = i < 0.5 ? vec4(0.440, 0.016, 0.009, 0.071) : i < 1.5 ? vec4(0.085, 0.190, 0.132, 0.059)
         : i < 2.5 ? vec4(0.335, 0.038, 0.019, 0.048) : i < 3.5 ? vec4(0.228, 0.080, 0.066, 0.043) : vec4(0.020, 0.128, 0.048, 0.029);
  vec4 r = i < 0.5 ? vec4(0.370, 0.013, 0.007, 0.069) : i < 1.5 ? vec4(0.050, 0.145, 0.118, 0.053)
         : i < 2.5 ? vec4(0.287, 0.034, 0.022, 0.047) : i < 3.5 ? vec4(0.186, 0.072, 0.057, 0.040) : vec4(0.000, 0.100, 0.036, 0.027);
  return sd < 0.0 ? l : r;
}
// Top of a foreground stone, as a fraction of its height, at q (-1..1 across it; it ends a little
// past 1): straight facets between knots that follow a dome at random heights, so every stone has
// its own chunky outline, plus a fine crumbly edge. sl = facet slope (fraction per unit q).
float cst_rtop(float q, float sd, out float sl) {
  float o = fract(sd * 0.618);
  float k = (q + 1.0) * 2.4 + o;
  float i = floor(k);
  float q0 = (i - o) / 2.4 - 1.0;
  float q1 = q0 + 1.0 / 2.4;
  float y0 = sqrt(max(1.0 - q0 * q0, 0.0)) * (0.70 + 0.42 * hash11(i * 1.71 + sd));
  float y1 = sqrt(max(1.0 - q1 * q1, 0.0)) * (0.70 + 0.42 * hash11(i * 1.71 + 1.71 + sd));
  sl = (y1 - y0) * 2.4;
  float y = mix(y0, y1, fract(k));
  return y + 0.016 * (sc_n1(q * 29.0 + sd * 5.0) - 0.5) * smoothstep(0.0, 0.15, y);
}
// 2D Voronoi cells (feature points jittered in a unit grid): returns (distance to the nearest cell
// border, this cell's hash, the neighbour's across that border); c = offset from p to its point.
vec3 cst_vor(vec2 p, out vec2 c) {
  vec2 ip = floor(p);
  vec2 fp = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  vec2 c1 = vec2(0.0);
  vec2 c2 = vec2(1.0);
  for (int j = 0; j < 9; j++) {
    if (u_time < -1.0e9) break; // never taken: keeps D3D from unrolling this body
    float fj = float(j);
    vec2 o = vec2(fj - 3.0 * floor(fj / 3.0), floor(fj / 3.0)) - 1.0;
    vec2 dv = o + 0.1 + 0.8 * hash22(ip + o) - fp;
    float d = dot(dv, dv);
    bool nr = d < d1;
    c2 = nr ? c1 : (d < d2 ? dv : c2);
    d2 = nr ? d1 : min(d, d2);
    c1 = nr ? dv : c1;
    d1 = min(d, d1);
  }
  c = c1;
  return vec3(dot(0.5 * (c1 + c2), normalize(c2 - c1 + 1e-5)), hash21(ip + floor(fp + c1) + 0.37), hash21(ip + floor(fp + c2) + 0.37));
}

// Shared shading for the headland's rock masses. dl = distance from the seaward edge, below =
// depth under the local top (uv units), s = strata coordinate, fw = lit-face width, n = broad
// texture 0..1, pS = one pixel in strata units, turfK = 1 where the top carries turf.
// Light: frontC = flank colour, keyF = key light on the flank's lit planes, faceA / faceK =
// seaward face fill / key, rimC = edge highlights, pl = (flank shade, lit-plane weight),
// lf = seaward-rim weight (key from the left), tg = crest-rim boost (sun behind the crest).
vec3 cst_rockShade(float dl, float below, float s, float fw, float n, float px, float pS, float aa,
                   float gth, float turfK, vec3 frontC, vec3 keyF, vec3 faceA, vec3 faceK, vec3 rimC, vec3 grassC,
                   vec2 pl, float lf, float tg) {
  float bi = floor(s);
  float bf = fract(s);
  float tone = hash11(bi * 3.71 + 0.2);
  float lit = smoothstep(fw + aa, fw - aa, dl);
  // by day the strata read as cream, ochre and grey sedimentary layers
  vec3 band = mix(vec3(1.0), mix(vec3(1.13, 0.99, 0.82), vec3(0.84, 0.89, 0.98), tone) * (0.88 + 0.24 * hash11(bi * 1.37 + 4.1)), cst_dk);
  vec3 front = (frontC * (0.72 + 0.35 * n) * pl.x + keyF * pl.y) * band;
  // fractured facets: slanted cracks split each stratum into planes of differing brightness
  float cw = 0.0085 * (0.7 + 0.6 * tone);
  float cx = (dl + (tone - 0.5) * 1.3 * bf * cst_SB) / cw + tone * 7.0;
  float ci = floor(cx);
  float cf = fract(cx);
  float ft = hash11(ci * 1.93 + bi * 7.31);
  float crack = smoothstep(1.2 * px, 0.3 * px, min(cf, 1.0 - cf) * cw) * step(0.35, hash11(ci * 5.1 + bi * 1.7));
  vec3 face = (faceA + faceK * (0.5 + ft + 0.58 * (cf - 0.5) * (ft - 0.5)) * (0.85 + 0.3 * n)) * band;
  float ledgeK = smoothstep(0.3, 0.8, hash11(bi * 2.3 + 0.7));
  float ledge = smoothstep(1.0 - 2.4 * pS, 1.0 - 0.8 * pS, bf) * ledgeK;
  float under = smoothstep(3.0 * pS, 0.6 * pS, bf) * (0.3 + 0.7 * ledgeK);
  face *= 1.0 - 0.5 * crack * smoothstep(0.0, 0.15, bf) * smoothstep(1.0, 0.85, bf);
  face = mix(face, face * 0.55, under);
  face += rimC * 0.5 * ledge * (0.4 + 0.6 * ft);
  // strata carry on across the shadowed flank (fainter away from the lit edge): per-band tone,
  // lit ledge lips and dark undercuts, so the big face reads as layered rock, not a flat slab
  float fade = (0.45 + 0.55 * exp(-dl / 0.06)) * n;
  front *= 0.9 + 0.2 * tone;
  front += rimC * 0.145 * ledge * fade;
  front *= 1.0 - (0.3 + 0.25 * cst_dk) * under * fade;
  vec3 c = mix(front, face, lit);
  // crisp rim on the seaward edge and along the arete
  c += rimC * lf * exp(-dl / (1.3 * px));
  c += rimC * 0.23 * exp(-abs(dl - fw) / (1.2 * px)) * lit;
  // under the turf a band of dark earth, its overhanging lip casting a thin shadow, with tufts of
  // grass hanging over the edge
  float fc = dl / 0.0021;
  float fh = hash11(floor(fc) * 3.31 + 0.7);
  float fA = gth * (0.35 + 0.9 * fh * fh) * smoothstep(1.5 * px, 3.0 * px, 0.0021);
  float fringe = max(1.0 - abs(fract(fc) - 0.5) * 2.0, 0.0) * fA;
  float aF = aa * sqrt(1.0 + 4.0 * fA * fA / (0.0021 * 0.0021));
  float sb = gth * 1.55 + fringe * 0.4;
  float soil = smoothstep(sb + aa, sb - aa, below) * turfK;
  c = mix(c, c * mix(vec3(0.50), vec3(0.62, 0.44, 0.30), cst_dk), soil);
  c *= 1.0 - 0.38 * turfK * smoothstep(2.5 * px, 0.0, below - sb) * step(sb, below + 0.5 * px);
  // turf cap (by day also tufts of thrift and grass on some ledges) and a rim along the top
  float turf = smoothstep(gth + fringe + aF, gth + fringe - aF, below) * turfK;
  turf = max(turf, ledge * step(0.62, hash11(ci * 3.3 + bi * 1.1)) * cst_dk);
  c = mix(c, grassC * (0.8 + 0.4 * n), turf);
  // sea pinks: little cushions of thrift flowering in the turf by day
  c = mix(c, grassC * vec3(3.3, 1.25, 3.4), step(0.92, hash21(floor(vec2(dl, below) / (2.2 * px)))) * turf * cst_dk * 0.85);
  c += rimC * 0.59 * tg * exp(-below / (1.5 * px));
  // short lit ledges scattered over the shadowed flank
  c += rimC * 0.2 * ledge * step(0.72, ft) * (1.0 - lit) * (1.0 - turf);
  return c;
}

// Foam on the sea plane around the rocks: meandering threads (a contour of domain-warped noise)
// in drifting patches, thickening toward the rocks (dens) and widened by the pixel footprint fp
// (fading to their mean) so they never shimmer.
float cst_lace(vec2 P, float fp, float t, float dens) {
  vec2 q = P * vec2(6.0, 4.0) + vec2(t * 0.07, -t * 0.12);
  float wn = vnoise(q * 0.42 + 3.0);
  float n = vnoise(q * vec2(1.0, 1.4) + vec2(1.7, 1.1) * wn + vec2(0.0, t * 0.05));
  float g = 7.0 * fp;
  float wd = 0.035 + 0.16 * dens * wn + 0.5 * g;
  float ln = smoothstep(wd + g + 0.01, wd - 0.5 * g - 0.01, abs(n - 0.5));
  float patches = smoothstep(0.25, 0.65, wn + 0.45 * dens);
  return mix(ln * patches + 0.45 * dens * dens * patches, 0.25 * dens + 0.1, smoothstep(0.2, 0.6, g));
}

// A burst of spray thrown up where a swell breaks on a rock: d = offset from its foot, ph = 0..1
// through the burst, s = its height, sd = seed. A fan of jets that shoots up, hangs, then sinks
// and drifts downwind as it thins, lacy toward its ragged crown.
float cst_spray(vec2 d, float ph, float s, float sd, float px) {
  float r = 1.0 - min(ph * 3.0, 1.0);
  float grow = 1.0 - r * r;
  d -= s * vec2(0.45, -0.22) * ph * ph;
  float rr = length(d);
  if (rr > 1.25 * s * grow + 0.004 || d.y < -0.006) return 0.0;
  float th = atan(d.x, max(d.y, 0.0) + 1e-4);
  float R = s * grow * (0.50 + 0.50 * sc_n1(th * 6.0 + sd * 13.0)) * (0.45 + 0.55 * cos(th)) * (0.85 + 0.25 * ph);
  float body = smoothstep(R, R * 0.35, rr) * smoothstep(1.15, 0.70, abs(th));
  float lace = vnoise(vec2(th * 10.0 + sd * 5.0, rr / s * 7.0 - ph * 5.0));
  float a = smoothstep(0.18, 0.75, body * (0.45 + 1.0 * lace));
  return a * pow(1.0 - ph, 1.5) * smoothstep(0.0, 0.04, ph);
}

vec3 scene_coast(vec2 uv, vec3 sky) {
  float t = u_time;
  float aa = sc_aa();
  float px = 1.0 / u_res.y;
  float hs = cst_hs();
  float asp = sc_aspect();
  vec3 moonCol = mix(vec3(0.86, 0.92, 1.0), u_a1, 0.16);
  vec3 lampCol = vec3(1.0, 0.74, 0.40);
  vec3 dark = mix(u_c0, u_c3, 0.30);

  // ---- time of day: one set of light factors for every layer (blended, never branched)
  float gold = clamp(u_golden, 0.0, 1.0);
  float dk = clamp(u_day + 0.5 * gold, 0.0, 1.0);
  float nv = sc_nightVis();
  float lampOn = sc_lights();
  float sunUp = smoothstep(-0.07, 0.06, u_sunElev);
  vec3 goldC = mix(vec3(1.0, 0.56, 0.30), vec3(1.0, 0.70, 0.62), u_dawn);
  cst_dk = dk;
  cst_sun = mix(vec3(1.0, 0.95, 0.86), goldC, gold * 0.9) * sunUp;
  cst_amb = mix(vec3(0.28, 0.37, 0.52), mix(vec3(0.46, 0.31, 0.42), vec3(0.40, 0.39, 0.58), u_dawn), gold * 0.75) * (0.28 + 0.47 * u_day);
  // key direction: the moon upper-left in front by night; by day the sun's side and height, from
  // a little behind the viewer so faces read sunlit (raking, then backlit, as it sets)
  float sunSd = clamp((u_sun.x - 0.5) * 2.6, -1.0, 1.0);
  cst_L = normalize(mix(vec3(-0.62, 0.48, 0.62), vec3(sunSd, 0.25 + 0.8 * max(u_sunElev, 0.0), mix(-0.55, 0.40, smoothstep(0.15, 0.6, gold))), sunUp));
  vec3 Ldir = cst_L;
  float lft = mix(1.0, clamp(0.5 - 0.8 * sunSd, 0.0, 1.0), sunUp);
  float lamS = cst_lam(vec3(-0.893, 0.050, -0.447)); // the headland's seaward face
  float lamF = cst_lam(vec3(0.148, 0.098, -0.984));  // faces turned toward us
  float lamT = max(cst_L.y, 0.0);                     // tops and turf
  vec3 rimC = mix(moonCol * 0.11, cst_sun * (0.05 + 0.42 * gold), dk);
  vec3 foamD = (cst_amb * 0.9 + cst_sun * 0.75) * 0.95;
  vec3 albR = mix(vec3(0.60, 0.51, 0.40), u_a1 * 0.55, 0.07);   // sandstone
  vec3 albC = mix(vec3(0.33, 0.33, 0.32), u_a1 * 0.40, 0.05);   // granite boulders
  vec3 albS0 = albR * (1.0 - 0.45 * gold);                       // sandstone seen against the light
  vec2 sunW = vec2((u_sun.x - 0.5) * asp, u_sun.y);
  float xH = cst_headX();
  float k = cst_k();
  // the sun disc in view, or slipped behind the headland (then no glitter path, a warm sheen instead)
  float uS = sunW.x - xH;
  float sunHid = sunUp * step(-0.118, uS) * smoothstep(-0.03, 0.01, cst_YA + hs * cst_plat(uS) - u_sun.y);
  // low sun glow scattering through the air around it (afterglow lingers once it has set)
  float glowK = gold * smoothstep(-0.16, 0.0, u_sunElev);
  vec3 sunGC = mix(vec3(1.0, 0.96, 0.88), goldC, gold);

  // ---- moon, high over the open sea: opaque disc (hides the stars) with its familiar maria
  vec2 pm = sc_world(uv, 0.08);
  vec2 mc = cst_moonPos();
  vec2 dm = pm - mc;
  float md = length(dm);
  float mr = 0.034;
  vec3 col = sky + moonCol * (exp(-md / 0.24) * 0.040 + exp(-md / 0.075) * 0.050 + exp(-max(md - mr, 0.0) / 0.010) * 0.09) * nv;
  if (md < mr + 2.0 * px && nv > 0.001) {
    vec2 q = dm / mr;
    float disc = smoothstep(mr + 0.8 * px, mr - 0.8 * px, md);
    float mu = sqrt(max(1.0 - dot(q, q), 0.0));
    float br = vnoise(q * 4.5 + 11.0) * 0.6 + vnoise(q * 11.0 + 3.0) * 0.4;
    float mare = cst_blob(q, vec2(-0.50, 0.08), 0.36) + cst_blob(q, vec2(-0.22, 0.42), 0.26)
               + cst_blob(q, vec2(0.18, 0.44), 0.16) + cst_blob(q, vec2(0.34, 0.12), 0.20)
               + cst_blob(q, vec2(0.68, 0.34), 0.09) + cst_blob(q, vec2(0.55, -0.16), 0.13)
               + cst_blob(q, vec2(-0.22, -0.36), 0.19) + cst_blob(q, vec2(0.34, -0.30), 0.09);
    float mm = smoothstep(0.18, 0.95, mare + (br - 0.5) * 0.60);
    float tycho = exp(-length(q - vec2(-0.14, -0.70)) / 0.04);
    vec3 surf = moonCol * (1.38 - 0.26 * mm + 0.10 * (br - 0.5) + 0.35 * tycho) * (0.78 + 0.22 * mu);
    col = mix(col, surf, disc * nv);
  }

  // ---- gulls wheeling off the headland by day, one far out over the open sea, and a loose skein
  //      of distant birds high on the left; silhouettes against the sunset
  if (dk > 0.02 && uv.y > 0.40) {
    vec2 pg = sc_world(uv, 0.3);
    vec3 gullC = mix(cst_lit(vec3(0.88, 0.89, 0.92), 0.45 + 0.45 * lamT) + 0.04, vec3(0.06, 0.05, 0.07), gold * 0.7);
    for (int i = 0; i < 3; i++) {
      if (u_time < -1.0e9) break; // never taken: keeps D3D from unrolling this body
      float fi = float(i);
      float sz = (0.0135 - 0.0022 * fi) * hs;
      vec2 c = fi < 1.5 ? vec2(xH - 0.20 + 0.085 * fi + 0.02 * sin(fi * 2.3), mix(0.82, 0.60, k) + 0.05 * sin(fi * 2.6 + 0.4))
                        : vec2((mix(0.22, 0.11, k) - 0.5) * asp, mix(0.86, 0.50, k));
      c += vec2(0.030 * sin(t * 0.045 + fi * 1.7), 0.010 * sin(t * 0.08 + fi * 2.9));
      vec2 dq = pg - c;
      if (abs(dq.x) < sz * 1.1 && abs(dq.y) < sz * 0.8) {
        float glide = smoothstep(-0.2, 0.5, sin(t * 0.31 + fi * 1.3));
        float fl = mix(0.35, sin(t * (4.6 + 0.6 * fi) + fi * 2.0), glide);
        float tip;
        float gc = cst_gull(pg, c, sz, fl, aa, tip);
        col = mix(col, gullC * (1.0 - 0.8 * tip * (1.0 - gold)), gc * dk);
      }
    }
    // the skein: tiny flapping ticks, soft and dark against the bright sky
    vec2 sk = pg - vec2((mix(0.36, 0.24, k) - 0.5) * asp + 0.03 * sin(t * 0.045), mix(0.86, 0.74, k) + 0.01 * sin(t * 0.08));
    if (abs(sk.x) < 0.06 && abs(sk.y) < 0.04) {
      vec3 skC = mix(col * 0.55, vec3(0.05, 0.04, 0.06), 0.35 + 0.5 * gold);
      for (int i = 0; i < 4; i++) {
        if (u_time < -1.0e9) break;
        float fi = float(i);
        float fb = fi - 1.5;
        vec2 dq = (sk - vec2(0.021 * fb + 0.004 * sin(t * 0.21 + fi * 2.0), -0.011 * abs(fb) + 0.003 * sin(fi * 3.7 + t * 0.17))) / (0.0038 * hs);
        float ax = abs(dq.x);
        float bird = smoothstep(0.30, 0.08, abs(dq.y - (0.35 + 0.35 * sin(t * 5.5 + fi * 2.1)) * ax + 0.2 * ax * ax)) * step(ax, 1.0);
        col = mix(col, skC, bird * dk * 0.8);
      }
    }
  }

  // ---- headland (layer A) coordinates, lighthouse geometry and the lamp
  vec2 pA = sc_world(uv, 0.45);
  float u = pA.x - xH;
  float v = pA.y;
  float uL = -0.072;
  float tb = cst_YA + hs * cst_plat(uL) - 0.002;
  float th = 0.070 * hs;
  float tt = tb + th;
  vec2 lamp = vec2(uL, tt + 0.0095 * hs);
  float zTip = cst_CAMH * cst_F / (cst_HOR - cst_YA);

  // Rotating beam (one slow turn every ~31 s of scene time), in 3D camera space.
  float ang = t * 0.20 + 1.3;
  vec3 D = normalize(vec3(cos(ang), -0.012, sin(ang)));
  vec3 rdH = normalize(vec3(pA.x, v - cst_HOR, cst_F));
  vec3 Lp = vec3(xH + uL, lamp.y - cst_HOR, cst_F) * (zTip / cst_F);
  // Below the horizon only its reflection shows (the beam itself stays above eye level): there,
  // trace the flat mirror ray from the sea, widened for the ripples that break it up later.
  float under = step(sc_world(uv, 0.15).y, cst_HOR);
  vec3 bO = rdH * (under * cst_CAMH / max(-rdH.y, 1e-3));
  vec3 bD = vec3(rdH.x, rdH.y * (1.0 - 2.0 * under), rdH.z);
  float sR = 0.0;
  float beam = 0.0;
  if (lampOn > 0.001) beam = cst_beam(bO, bD, Lp, D, 1.0 + 1.2 * under, t, sR) * step(0.0, sR);
  // soften the beam behind the digits in the middle of the screen
  vec2 rc = vec2((uv.x - 0.5) * asp, uv.y - 0.5);
  beam *= 1.0 - 0.5 * exp(-dot(rc, rc) / 0.035);
  // the lantern swells (gently) as the beam turns toward us
  float flash = pow(max(dot(D, normalize(-Lp)), 0.0), 6.0);
  vec3 beamCol = mix(lampCol, vec3(1.0, 0.97, 0.90), 0.55) * 0.105 * (0.6 + 0.4 * u_intensity) * lampOn;

  float ld = length(vec2(u - lamp.x, v - lamp.y));
  vec3 lampGlow = lampCol * (exp(-ld / 0.0035) * 0.9 + exp(-ld / 0.020) * 0.16 + exp(-ld / 0.075) * 0.07 + exp(-ld / 0.22) * 0.025)
                * (0.85 + 0.7 * flash) * lampOn;

  if (uv.y > lamp.y + 0.05) return col + beamCol * beam + lampGlow;

  // the soft sky without stars, for tinting terrain, foam and mist (stars must not show through)
  vec3 skyT = texture2D(u_skyTex, clamp(uv, 0.0, 1.0)).rgb;
  vec3 sky0 = 2.0 * skyT * skyT;
  vec3 foamCol = mix(moonCol * 0.46 + sky0 * 0.2, foamD, dk);

  // ---- distant islands (depth 0.15) and the far cape (depth 0.3), above the horizon
  vec2 ps = sc_world(uv, 0.15);
  float s = ps.y - cst_HOR;
  float foreFade = smoothstep(1.05, 1.45, asp);
  float boatX = xH - 0.255;
  float bob = 0.85 + 0.15 * sin(t * 0.9);
  vec3 landD = vec3(0.27, 0.33, 0.22) * (cst_amb + cst_sun * 0.5);
  vec3 rimI = mix(moonCol, cst_sun * 1.4, dk);
  vec2 isl = vec2(0.0);
  if (s > -0.03 && s < 0.09) isl = cst_islands(ps.x, mc.x);
  if (s > -2.0 * aa && s < 0.09) {
    float ih = cst_HOR + hs * isl.x;
    float im = sc_below(ps.y, ih);
    // by day: a sunlit flank and a shaded one, pale cliffs at the waterline under turf, and all of
    // it melting into the horizon haze
    float litI = smoothstep(-0.2, 0.2, isl.y * sc_sunSide(uv.x) + 0.05);
    float hfI = (ps.y - cst_HOR) / max(ih - cst_HOR, 1e-4) + 0.25 * (sc_n1(ps.x * 900.0) - 0.5);
    vec3 albI = mix(vec3(0.60, 0.55, 0.47), vec3(0.25, 0.33, 0.18), smoothstep(0.22, 0.34, hfI));
    vec3 dayI = mix(albI * (cst_amb + cst_sun * mix(0.10, 0.85 + 1.3 * gold, litI)), sky0, 0.42 - 0.16 * gold * litI);
    vec3 icol = mix(mix(sky0, dark * 0.35, 0.42), dayI, dk) + rimI * 0.035 * exp(-(ih - ps.y) / (2.0 * px));
    col = mix(col, icol, im);
    vec2 pc = sc_world(uv, 0.3);
    float uc = pc.x - xH;
    if (uc > -0.5) {
      float ch = cst_HOR + hs * cst_capeH(uc);
      float cm = sc_below(pc.y, ch);
      vec3 ccol = mix(mix(sky0, dark * 0.30, 0.62), mix(landD * (0.7 + 0.8 * lamS), sky0, 0.5), dk) + rimI * 0.04 * exp(-(ch - pc.y) / (2.0 * px));
      col = mix(col, ccol, cm);
      // a few cottages on the far shore: lit windows by night, whitewashed specks by day
      float vl = exp(-length(vec2(uc + 0.300, pc.y - cst_HOR - 0.0045 * hs)) / 0.0007)
               + 0.7 * exp(-length(vec2(uc + 0.283, pc.y - cst_HOR - 0.0060 * hs)) / 0.0006)
               + 0.6 * exp(-length(vec2(uc + 0.205, pc.y - cst_HOR - 0.0150 * hs)) / 0.0006);
      col += lampCol * vl * 0.9 * cm * lampOn;
      col = mix(col, cst_lit(vec3(0.92, 0.90, 0.84), 0.7), clamp(vl, 0.0, 1.0) * cm * dk * 0.7);
    }
    // the sloop: sails catch the sun by day; masthead and cabin lights by night
    float bx = ps.x - boatX;
    float by = ps.y - cst_HOR;
    if (dk > 0.01 && abs(bx) < 0.009 && by < 0.0145) {
      bx /= 1.3;
      by /= 1.3;
      float a2 = aa * 0.6;
      float mainS = cst_in(max(max(0.0002 - bx, bx - 0.0036 * (1.0 - (by - 0.0013) / 0.0072)), max(0.0013 - by, by - 0.0085)), a2);
      float jib = cst_in(max(max(-0.0029 * (1.0 - (by - 0.0012) / 0.0064) - bx, bx + 0.0003), max(0.0012 - by, by - 0.0076)), a2);
      float hull = cst_in(max(max(-0.0005 - by, by - 0.0010), abs(bx - 0.0004) + (0.0010 - by) * 1.3 - 0.0042), a2);
      float mast = cst_in(cst_rect(bx, 0.35 * px, by, 0.0008, 0.0089), 0.2 * px);
      vec3 bc = mix(cst_lit(vec3(0.10, 0.14, 0.22), 0.4), cst_lit(vec3(0.96, 0.95, 0.91), 0.55 + 0.35 * sunSd), mainS);
      bc = mix(bc, cst_lit(vec3(0.93, 0.92, 0.88), 0.55 - 0.35 * sunSd), jib);
      bc = mix(bc, vec3(0.05), mast * (1.0 - max(mainS, jib)));
      col = mix(col, mix(bc, sky0, 0.22), max(max(mainS, jib), max(hull, mast)) * dk * foreFade);
      bx *= 1.3;
      by *= 1.3;
    }
    float bd1 = length(vec2(bx, by - 0.0114));
    float bd2 = length(vec2(bx - 0.0039, by - 0.0018));
    col += lampCol * foreFade * bob * lampOn * (exp(-bd1 / 0.0010) * 0.9 + exp(-bd1 / 0.010) * 0.05 + exp(-bd2 / 0.0009) * 0.45);
  }

  // ---- headland (A: face, stacks, turf with grass tufts), a nearer buttress (F) and fallen
  //      blocks at the foot (P)
  float w = (v - cst_YA) / hs;
  float aaw = aa / hs;
  float e = aaw / cst_SB;
  float inA = step(-0.2, u) * step(w, 0.36);
  // the top line (and its grass) only where the headland or its reflection can be
  float topW = 0.0;
  float bsl = 0.0;
  float bl = 0.0;
  float gor = 0.0;
  if (inA > 0.5) {
    float gsl;
    gor = cst_gorse(u, gsl);
    topW = cst_top(u) + gor;
    float sway = 0.30 + 0.15 * sin(t * 0.7 + u * 40.0);
    bl = cst_blades(u - (w - topW) * sway, bsl) * smoothstep(-0.099, -0.093, u) * (1.0 - smoothstep(0.0, 0.001, gor));
    bsl = max(bsl, gsl);
  }
  float topB = topW + bl;
  float dlA = 1.0;
  float tpA = topB;
  float wdA = 1.0;
  float sA = 0.0;
  float oA = 0.0;
  float mA = 0.0;
  float dlF = 1.0;
  float tpF = 0.0;
  float mF = 0.0;
  vec4 rP = vec4(0.0);
  float mP = 0.0;
  if (inA > 0.5) {
    float wv = smoothstep(-aaw, aaw, w);
    mA = cst_head(u, w, topB, bl, aa, aaw * sqrt(1.0 + bsl * bsl), e, dlA, tpA, wdA, sA, oA) * wv;
    mF = cst_front(u, w, oA, aa, aaw, dlF, tpF) * wv;
    rP = cst_foot(u);
    float nlP = sqrt(1.0 + rP.y * rP.y);
    mP = smoothstep(aaw * nlP, -aaw * nlP, w - rP.x) * step(0.0003, rP.x) * wv;
  }

  // ---- foreground stones (C): the frontmost stone here (params gC, index idC, its top and the
  //      outline's slope), the coverage of any stone behind it, and for the water below them the
  //      mirror images' coverage and the nearest waterline above (depth dyC, that stone's height hC)
  vec2 pC = sc_world(uv, 1.0);
  float sdC = pC.x < 0.0 ? -1.0 : 1.0;
  float eC = 0.5 * asp - abs(pC.x);
  // the sea rises and drains against them with the swell, its edge broken by small waves
  float surgeC = 0.5 + 0.5 * sin(t * 0.35 + pC.x * 5.0);
  float wvC = 0.0050 * surgeC * surgeC + 0.0014 * (sc_n1(pC.x * 90.0 - t * 0.45) - 0.5);
  vec4 gC = vec4(0.0);
  float idC = 0.0;
  float topC = 0.0;
  float slC = 0.0;
  float covF = 0.0;
  float covB = 0.0;
  float refC = 0.0;
  float dyC = 1.0;
  float hC = 0.0;
  if (foreFade > 0.0 && pC.y < 0.23 && eC < 0.50) {
    float ripC = 0.004 * (vnoise(vec2(pC.x * 40.0, pC.y * 300.0 - t * 0.6)) - 0.5);
    for (int i = 0; i < 5; i++) {
      if (u_time < -1.0e9) break; // never taken: keeps D3D from unrolling this body
      float fi = float(i);
      vec4 g = cst_rockG(fi, sdC);
      g.z *= foreFade;
      // (branch-free: D3D compiles a loop full of conditional writes very slowly)
      float q = (eC - g.x) / g.y;
      float sl;
      float hgt = g.z * cst_rtop(clamp(q, -1.45, 1.45), fi * 7.13 + sdC * 3.1, sl) * step(abs(q), 1.45);
      float top = g.w + hgt;
      float yw = g.w + wvC;
      float slw = sl * g.z / g.y;
      float nl = sqrt(1.0 + slw * slw);
      float on = step(0.0004, hgt);
      float c = smoothstep(aa * nl, -aa * nl, pC.y - top) * smoothstep(yw - aa, yw + aa, pC.y) * on;
      float tk = step(0.002, c);
      covB = max(covB, covF * tk);
      covF = mix(covF, c, tk);
      gC = mix(gC, g, tk);
      idC = mix(idC, fi, tk);
      topC = mix(topC, top, tk);
      slC = mix(slC, -sdC * slw, tk);
      // (a stone thinning out toward its end hands over smoothly to the next, so no seams)
      float dw = yw - pC.y;
      float wet = step(0.0, dw) * on;
      float pres = smoothstep(0.0, 0.010, hgt) * wet;
      refC = max(refC, smoothstep(aa * 2.0, -aa * 2.0, dw + ripC - 0.85 * hgt) * wet);
      dyC = min(dyC, mix(1.0, dw + (1.0 - pres) * 0.03, wet));
      hC = max(hC, pres * exp(-max(dw, 0.0) / 0.06));
    }
  }
  float mC = max(covF, covB);
  float cover = max(max(max(mA, mF), mP), mC);

  // ---- the sea
  float seaM = sc_below(ps.y, cst_HOR) * (1.0 - cover);
  if (seaM > 0.001) {
    float sN = min(s, -0.0006);
    vec3 rd = normalize(vec3(ps.x, sN, cst_F));
    float Z = cst_F * cst_CAMH / -sN;
    vec2 P = vec2(ps.x * Z / cst_F, Z);
    float fpz = Z * Z / (cst_F * cst_CAMH) * px;
    float fpx = Z / cst_F * px;

    // swell sets: groups of bigger swells rolling in toward the shore between calmer lulls
    float sets = 0.80 + 0.42 * smoothstep(-0.4, 0.9, sin(P.y * 0.40 + P.x * 0.05 + t * 0.32 + 2.5 * sc_n1(P.x * 0.05 + 3.0)));
    float m1 = mix(1.0, (0.45 + 1.1 * vnoise(P * vec2(0.10, 0.05) + vec2(t * 0.03, 3.0))) * sets, 1.0 - smoothstep(2.0, 8.0, fpz));
    // gusts (cat's paws): drifting patches where the wind roughens the ripples and darkens the water
    float gust = smoothstep(0.55, 0.82, vnoise(P * vec2(0.060, 0.095) + vec2(-t * 0.012, t * 0.020)));
    float m2 = mix(1.0, (0.55 + 0.9 * vnoise(P * vec2(0.35, 0.20) - vec2(t * 0.05, 1.0))) * (0.75 + 0.85 * gust), 1.0 - smoothstep(0.5, 2.0, fpz));
    vec2 g = vec2(0.0);
    vec2 sv = vec2(0.0);
    // (steeper ripples out in the middle distance, where they otherwise melt into soft bands)
    float slB = 1.0 + 0.7 * smoothstep(4.0, 14.0, Z);
    float L = 3.6;
    for (int i = 0; i < 7; i++) {
      if (u_time < -1.0e9) break; // never taken: keeps D3D from unrolling this body
      float fi = float(i);
      float kk = 6.2831853 / L;
      float an = (fi < 2.0 ? 0.2 : 0.55) * sin(fi * 2.39 + 0.7);
      vec2 dir = vec2(sin(an), cos(an));
      // crests bend and break up instead of running as straight lines across the bay
      float ph2 = kk * dot(dir, P) + 0.55 * sqrt(kk) * t + fi * 1.93
                + 1.4 * sin(dot(P, vec2(0.33, 0.05)) * (1.0 + 0.45 * fi) + fi * 2.1);
      float sl = (fi < 2.0 ? 0.10 : 0.075) * (fi < 3.0 ? m1 : m2) * slB;
      float fp = (abs(dir.x) * fpx + abs(dir.y) * fpz) / L;
      float res = 1.0 - smoothstep(0.07, 0.28, fp);
      // trochoidal profile: sharp crests, broad troughs
      float q = fi < 2.0 ? 0.25 : 0.42;
      g += dir * (sl * (1.0 - 0.5 * q) * cos(ph2) / (1.0 - q * sin(ph2)) * res);
      sv += dir * dir * (sl * sl * 0.5 * (1.0 - res));
      L *= 0.64;
    }
    // A long, low swell rolling in toward the shore under the ripples (its crests bend a little),
    // crossed by a shorter one from the left: their crests meet and part in long lozenges.
    vec2 swD = vec2(0.17, 0.985);
    float swP = 0.75 * dot(swD, P) + 0.45 * t + 1.8 * sc_n1(P.x * 0.07 + 4.0);
    float swR = 1.0 - smoothstep(0.08, 0.25, (0.17 * fpx + 0.985 * fpz) * 0.12);
    vec2 gS = swD * (0.062 * swR * cos(swP) / (1.0 - 0.45 * sin(swP)));
    vec2 swD2 = vec2(-0.52, 0.854);
    float swP2 = 1.25 * dot(swD2, P) + 0.58 * t + 1.2 * sc_n1(P.y * 0.09 + 1.0);
    gS += swD2 * (0.034 * (1.0 - smoothstep(0.08, 0.25, (0.52 * fpx + 0.854 * fpz) * 0.2)) * cos(swP2) / (1.0 - 0.4 * sin(swP2)));
    // crest height of the two swells (0..1), for the light glowing through their thin tops
    float crestS = smoothstep(0.35, 1.0, 0.6 * sin(swP) + 0.4 * sin(swP2)) * swR;
    // Wind slicks: long meandering calm streaks where the ripples die down and the water mirrors
    // the sky (faded to their mean before they get thinner than a few pixels). They calm the sky
    // reflection only, so the glitter path stays whole.
    float slk = vnoise(vec2(P.x * 0.11 + 0.9 * sin(P.y * 0.19 + 1.0), P.y * 0.16) + vec2(t * 0.004, -t * 0.010));
    vec2 gR = g * mix(1.0, 0.30 + 1.05 * smoothstep(0.22, 0.68, slk), 1.0 - smoothstep(0.6, 1.8, fpz)) + gS;
    g += gS;
    vec3 n = normalize(vec3(-gR.x, 1.0, -gR.y));
    vec3 R = reflect(rd, n);
    float cosO = max(dot(n, -rd), 0.03);
    float Fr = 0.02 + 0.98 * pow(1.0 - cosO, 5.0);
    float geo = 1.0 / (4.0 * max(cosO, 0.16));

    // Sky reflection.
    float rz = max(R.z, 0.2);
    vec2 ruv = vec2(0.5 + (R.x / rz * cst_F) / asp, cst_HOR + max(R.y, 0.001) / rz * cst_F);
    // (the soft sky only: stars and the sun disc are lost in the ripples, the glitter carries the sun)
    vec3 refl = texture2D(u_skyTex, clamp(ruv, 0.0, 1.0)).rgb;
    refl = 1.7 * refl * refl;
    float pert = clamp(ruv.y - (2.0 * cst_HOR - ps.y), -0.05, 0.05) * 0.2;

    // Islands mirrored right at the horizon.
    if (s > -0.03) {
      float ih2 = hs * isl.x;
      float yr = ruv.y - cst_HOR;
      refl = mix(refl, mix(refl, mix(dark * 0.2, mix(landD, sky0, 0.4) * 0.8, dk), 0.5), smoothstep(ih2 + 0.002, ih2 - 0.002, yr) * step(0.0005, ih2));
    }

    // Water body: palette-dark by night; by day ultramarine offshore, turquoise over the near
    // shallows and where wave faces turn to us (muted in the low golden light).
    float shal = (1.0 - smoothstep(3.0, 12.0, Z)) * (1.0 - 0.9 * gold);
    vec3 deep = mix(mix(u_c0, u_c2, 0.5) * 0.30, mix(vec3(0.012, 0.085, 0.21), vec3(0.03, 0.20, 0.24), shal) * (cst_amb + cst_sun * 0.5), dk);
    vec3 turq = vec3(0.03, 0.26, 0.24) * (cst_amb + cst_sun * 0.6) * dk * (1.0 - 0.85 * gold);
    vec3 body = deep + turq * (0.5 + 0.4 * shal) * smoothstep(0.0, 0.15, g.y);
    // by day the swells' thin crests glow green where the light shines through them (most toward
    // the sun), and the gusts' rough water reads darker
    body += turq * crestS * (0.35 + 0.9 * exp(-abs(uv.x - u_sun.x) * 2.5) * sunUp) * (1.0 - smoothstep(0.5, 4.0, fpz));
    body *= 1.0 - 0.18 * gust;
    vec3 wc = body * (1.0 - Fr) + refl * Fr * (1.0 - 0.10 * gust);

    // Glitter: anisotropic lobes toward the moon and the sun over resolved slopes; unresolved
    // ripples become crisp sparkles.
    vec3 M = normalize(vec3(mc.x, mc.y - cst_HOR, cst_F));
    float unres = clamp((sv.x + sv.y) * 40.0, 0.0, 1.0);
    vec2 sp = uv * u_res / vec2(4.0, 2.0);
    vec2 sid = floor(sp);
    vec2 sf = fract(sp) - 0.5 - (hash22(sid + 3.7) - 0.5) * 0.5;
    float sh1 = hash21(sid);
    float flick = pow(max(sin(t * (1.2 + 2.2 * sh1) + sh1 * 40.0), 0.0), 6.0);
    float spark = flick * exp(-(sf.x * sf.x * 7.0 + sf.y * sf.y * 16.0)) * step(0.45, hash21(sid + 7.1));
    float gw = geo * mix(1.0, 0.30 + 9.0 * spark, unres) * Fr;
    vec2 svG = sv * vec2(0.32, 1.0) + 0.0011;
    // One glitter path toward the key light: the moon by night, the sun by day (a crisp path under a
    // visible sun; once it is behind the headland, a broad warm sheen of its glow). In the brief
    // twilight overlap the path glides from one to the other.
    vec3 S = normalize(vec3(sunW.x, u_sun.y - cst_HOR, cst_F));
    float hid = sunHid / max(sunUp, 1e-3);
    float wS = mix(0.22, 0.10, hid) * sunUp;
    float wM = 0.05 * nv;
    float aS = wS / max(wS + wM, 1e-5);
    vec3 Kd = normalize(mix(M, S, aS));
    vec3 glit = mix(moonCol, sunGC, aS) * (wS + wM) * gw
              * cst_glint(Kd, rd, g, mix(svG, mix(svG * 1.4, svG * 5.0 + 0.006, hid), aS));
    // and a soft sheen of the same light spread wide around the path over the swell
    glit += mix(moonCol, sunGC, aS) * (wS + wM) * Fr * mix(1.6, 0.35, aS) * exp((dot(R, Kd) - 1.0) * 30.0);
    vec3 hzC = texture2D(u_skyTex, vec2(uv.x, cst_HOR + 0.015)).rgb;
    hzC = 2.0 * hzC * hzC;
    float rockHere = 0.0;

    // Mirrored headland: rock, lit faces and the lantern's warm streak, broken by ripples.
    float dyA = cst_YA - v;
    if (inA > 0.5 && v < cst_YA) {
      float wr = (dyA + pert * mix(1.0, 2.2, dk)) / hs;
      float ur = u + g.x * 0.010;
      float dlR;
      float dlR2;
      vec2 mRh = cst_headR(ur, wr, topW, tpF, aa * 2.0, aaw * 2.0, dlR, dlR2);
      float mR = mRh.x;
      float mRF = mRh.y;
      float mRP = smoothstep(aaw * 2.0, -aaw * 2.0, wr - rP.x) * step(0.0003, rP.x);
      rockHere = max(max(mR, mRF), mRP);
      float litR = max(smoothstep(0.020, 0.010, dlR) * mR, smoothstep(0.020, 0.010, dlR2) * mRF);
      // the flank's lit and shadowed buttress planes, smeared down by the ripples
      float pqR = (ur + 0.24 * wr) / 0.095 + 0.60 * sc_n1(ur * 11.0 + 3.0) + 0.17;
      float phR = hash11(floor(pqR) * 5.7 + 0.9);
      float litPR = smoothstep(0.05, -0.05, fract(pqR) - 0.20 - 0.38 * phR);
      litPR = mix(1.0 - litPR, litPR, lft) * (0.20 + 0.60 * phR * phR) * mR;
      // a dark mirror image by night; by day the sunlit cliff seen in the water over the sea body,
      // strong at grazing angles and fading toward us (Fresnel), broken up by the ripples
      vec3 rr = mix(dark * 0.09 + refl * 0.05 + moonCol * (0.030 * litR + 0.020 * litPR),
                    body * (1.0 - Fr) + albS0 * (cst_amb * (0.80 + 0.25 * litPR) + cst_sun * (lamF * (0.75 + 0.6 * litPR) + lamS * litR))
                    * (0.55 + 0.35 * hash11(floor(wr / cst_SB) * 3.71 + 0.2)) * Fr, dk);
      // (the sea cave's dark mouth, and the waterfall's pale thread)
      rr *= 1.0 - 0.7 * smoothstep(0.1, -0.1, length(vec2((ur + 0.048) / 0.016, wr / 0.033)) - 1.0) * mR;
      rr = mix(rr, mix(moonCol * 0.10, foamD * 0.5, dk) * Fr + rr * 0.6, smoothstep(0.004, 0.001, abs(ur - 0.284 - 0.006 * wr)) * step(wr, tpF) * mRF * 0.6);
      wc = mix(wc, rr, rockHere * 0.88);
      // lamp's warm streak
      if (lampOn > 0.001) {
        vec3 Pw = rd * (cst_CAMH / max(-rd.y, 1e-3));
        vec3 Hl = normalize(normalize(Lp - Pw) - rd);
        vec2 needL = -Hl.xz / max(Hl.y, 0.05);
        float lg = cst_lobe(needL - g, sv + 0.0008) * geo;
        wc += lampCol * lg * Fr * 0.010 * (0.8 + 0.8 * flash) * lampOn;
      }
      // surf: broken foam hugging the rock line, then lace drifting off it; turquoise shallows by day
      float surge = 0.5 + 0.5 * sin(t * 0.45 - u * 22.0);
      float reach = (0.0022 + 0.0050 * surge) * hs;
      float fn = vnoise(vec2(u * 95.0 + t * 0.12, dyA * 420.0 - t * 0.5));
      float along = smoothstep(0.2, 0.7, sc_n1(u * 30.0 + t * 0.08));
      float foam = rockHere * along * smoothstep(reach, reach * 0.25, dyA) * smoothstep(0.44, 0.56, fn + 0.55 * (1.0 - dyA / reach));
      float lz = rockHere * exp(-dyA / (0.010 * hs)) * (0.3 + 0.7 * surge) * (0.3 + 0.7 * along);
      wc += turq * rockHere * exp(-dyA / (0.016 * hs)) * 0.9;
      foam = max(foam, (0.25 * lz + 0.1) * lz * 0.6);
      wc = mix(wc, foamCol, clamp(foam, 0.0, 1.0) * 0.6);
    }
    // glitter over the water (a visible sun still glints across the cliff's reflection)
    wc += glit * (1.0 - rockHere * (1.0 - 0.6 * (sunUp - sunHid)));
    // low sun raking across the swell: the slopes turned toward it catch warm light
    vec2 sdir = normalize(vec2(sunW.x - ps.x, 1.0));
    wc += sunGC * glowK * (1.0 - rockHere) * exp(-abs(uv.x - u_sun.x) * 2.2)
        * smoothstep(0.0, 0.12, -dot(g, sdir)) * 0.28;

    // Foreground boulders: dark reflections, a foam wash churning at their feet as the swell rises
    // and drains, and foam threads spreading off them across the water.
    float ldF = 0.0;
    float edgeF = 0.0;
    if (foreFade > 0.0 && pC.y < 0.14 && eC < 0.54) {
      float nearC = hC;
      float zone = 1.0 - smoothstep(0.33, 0.52, eC);
      float dyz = (pC.y - cst_YC - 0.008 - wvC) / (0.014 + 0.012 * surgeC);
      ldF = foreFade * zone * exp(-dyz * dyz) * (0.45 + 0.55 * surgeC);
      wc = mix(wc, mix(dark * 0.08 + refl * 0.04, albC * (cst_amb + cst_sun * 0.4) * 0.30 + refl * 0.06, dk), refC * 0.85);
      float brk = sc_n1(pC.x * 70.0 + t * 0.25);
      float reach = (0.0020 + 0.0045 * surgeC) * (0.5 + 1.1 * brk);
      float bub = vnoise(vec2(pC.x * 140.0 + t * 0.15, dyC * 520.0 - t * 0.7));
      edgeF = nearC * smoothstep(reach + 1.2 * px, reach - 0.4 * px, dyC) * smoothstep(0.30, 0.55, bub + 0.6 * (1.0 - dyC / reach) - 0.3 * (1.0 - brk));
      ldF = max(ldF, nearC * exp(-dyC / (0.020 + 0.012 * surgeC)));
      wc += turq * ldF * 0.6;
    }

    // Whitecaps: short breaking crests scattered over the open water (more of them in the gusts)
    // that flare, then fade and leave a thin streak of foam drawn out along the crest and a lacy
    // patch that spreads and thins as it drifts. Out to mid-distance they are kept at least a
    // pixel tall (and dimmed to match), so the open sea stays alive without shimmering.
    float wcap = 0.0;
    float wl = 0.0;
    vec2 wch = vec2(0.0);
    if (fpz < 0.5) {
      vec2 cq = P * vec2(0.34, 0.55) + vec2(0.0, t * 0.05);
      vec2 cid = floor(cq);
      vec2 ch = hash22(cid + 5.3);
      float life = fract(t * 0.045 + ch.x * 9.0);
      float on = step(0.50 - 0.14 * dk - 0.22 * gust, ch.y);
      float wy0 = 0.05 + 0.05 * life;
      float wy = max(wy0, 0.9 * fpz);
      vec2 co = fract(cq) - 0.5 - (ch - 0.5) * vec2(0.5, 0.4);
      vec2 cd = co / vec2(0.12 + 0.24 * life, wy);
      wcap = exp(-dot(cd, cd)) * smoothstep(0.0, 0.06, life) * (1.0 - life) * (1.0 - life);
      wcap *= smoothstep(-0.2, 0.6, sin(P.x * 9.0 + ch.x * 20.0 + t * 0.3) * sin(P.y * 23.0 + ch.y * 9.0) + 0.5 * (1.0 - life));
      float trail = exp(-co.x * co.x / 0.09 - (co.y + 0.04 * life) * (co.y + 0.04 * life) / (wy * wy * 0.5)) * life * (1.0 - life) * 0.9
                  * smoothstep(0.35, 0.65, sc_n1(P.x * 7.0 + ch.x * 9.0));
      float lr = length((co + vec2(0.0, 0.05 * life)) / vec2(0.26 + 0.22 * life, 0.16 + 0.16 * life));
      float sc = on * wy0 / wy * mix(0.30, 0.85, dk) * (1.0 - smoothstep(0.25, 0.5, fpz));
      wl = smoothstep(1.0, 0.35, lr) * smoothstep(0.08, 0.3, life) * (1.0 - life) * smoothstep(0.12, 0.05, fpz) * mix(0.35, 0.6, dk) * sc;
      wcap = (wcap + trail * mix(0.25, 0.55, dk)) * sc;
      wch = ch * 40.0;
    }
    // One lace of foam threads serves both the surf off the foreground stones and the patches the
    // whitecaps leave (one call: D3D compiles each copy of it slowly)
    float useF = step(wl * 0.25, ldF);
    float lace = cst_lace(mix(P * 1.3 + wch, P, useF), fpz * mix(1.3, 1.0, useF), t, mix(0.2, ldF, useF));
    wc = mix(wc, foamCol, clamp(edgeF * 0.8 + lace * ldF * useF * 0.85, 0.0, 1.0));
    wc = mix(wc, foamCol, clamp((wcap + lace * wl * (1.0 - useF)) * 1.8, 0.0, 1.0));

    // The beam's reflection, broken into streaks on the wave faces tilted toward it.
    wc += beamCol * beam * (0.25 + 0.75 * Fr) * (0.25 + 1.5 * smoothstep(-0.04, 0.08, gR.y - 0.5 * abs(gR.x)));

    // The boat's broken reflection: lights by night, a white flicker of sail by day.
    if (foreFade > 0.0 && s > -0.035) {
      float bx = ps.x - boatX - g.x * (-s) * 0.4;
      float brf = exp(-abs(bx) / 0.0014) * exp(s / 0.011) * smoothstep(0.25, 0.75, vnoise(vec2(ps.x * 300.0, s * 1600.0 + t * 0.7)));
      wc += lampCol * brf * 0.35 * foreFade * bob * lampOn;
      wc = mix(wc, cst_lit(vec3(0.9), 0.55), brf * foreFade * dk * 0.35 * step(-0.012, s));
    }

    // Atmospheric depth: the far sea melts into the haze over the horizon, and a band of sea mist
    // hugs the horizon itself.
    wc = mix(wc, hzC, exp(s / 0.050) * 0.40 + exp(s / 0.008) * 0.35);
    col = mix(col, wc, seaM);
  }

  // ---- a small fishing boat riding at anchor: white hull with a red strake, a wheelhouse, a mast
  //      and its stay by day; by night a dark shape with a lit wheelhouse and a masthead lamp.
  //      Boat units (~camera heights) about its waterline centre, heaving and pitching.
  float bsz = hs / cst_ZB;
  vec2 qb = (sc_world(uv, 0.2) - vec2((mix(0.40, 0.31, k) - 0.5) * asp, cst_HOR - 1.0 / cst_ZB)) / bsz;
  qb.y -= 0.035 * sin(t * 1.1) + 0.03 * qb.x * sin(t * 1.1 + 1.2);
  if (abs(qb.x) < 1.0 && qb.y > -1.1 && qb.y < 0.0 && seaM > 0.001) {
    // its reflection, broken into streaks by the ripples: the white hull by day, the wheelhouse
    // and masthead lamps by night
    float rq = -qb.y;
    float brk = smoothstep(0.3, 0.7, sc_n1(rq * 20.0 + qb.x * 0.7 - t * 0.8));
    float hr = smoothstep(0.66, 0.56, abs(qb.x + 0.02)) * smoothstep(0.34, 0.20, rq) * brk;
    float lr = (exp(-abs(qb.x + 0.30) / 0.05) * smoothstep(1.1, 0.3, rq) + 0.6 * exp(-abs(qb.x - 0.19) / 0.06) * smoothstep(0.6, 0.3, rq)) * brk;
    col = mix(col, mix(dark * 0.05, cst_lit(vec3(0.80), 0.3 + 0.6 * lamF) * 0.6, dk), hr * 0.45 * seaM);
    col += lampCol * lr * 0.20 * lampOn * seaM;
  }
  if (abs(qb.x) < 1.0 && qb.y > -0.03 && qb.y < 1.2) {
    float ab = px / bsz;
    float tp = 0.20 + 0.12 * smoothstep(-0.2, -0.75, qb.x);
    float hull = cst_in(max(max(-0.66 - 0.45 * qb.y - qb.x, qb.x - 0.62 - 0.05 * qb.y), max(qb.y - tp, -0.01 - qb.y)), ab);
    float strake = cst_in(abs(qb.y - tp + 0.055) - 0.02, ab);
    float cab = cst_in(max(cst_rect(qb.x - 0.24, 0.16, qb.y, tp - 0.01, 0.50), 0.08 + 0.12 * (qb.y - tp) - qb.x), ab);
    float roofB = cst_in(cst_rect(qb.x - 0.245, 0.195, qb.y, 0.49, 0.54), ab);
    float win = cst_in(cst_rect(qb.x - 0.195, 0.055, qb.y, 0.35, 0.44), ab);
    vec2 sa = qb - vec2(-0.30, 1.02);
    vec2 sbv = vec2(-0.42, -0.72);
    float sd = length(sa - sbv * clamp(dot(sa, sbv) / dot(sbv, sbv), 0.0, 1.0));
    float rig = max(smoothstep(1.3 * ab, 0.4 * ab, abs(qb.x + 0.30)) * step(qb.y, 1.05), smoothstep(1.0 * ab, 0.3 * ab, sd) * 0.55) * step(tp, qb.y);
    vec3 white = cst_lit(vec3(0.90, 0.90, 0.88), 0.25 + 0.75 * lamF) * (1.0 - 0.4 * gold);
    vec3 hullC = mix(dark * 0.12 + moonCol * 0.03, white * (0.82 + 0.18 * smoothstep(0.0, 0.14, qb.y)), dk);
    hullC = mix(hullC, mix(dark * 0.09, cst_lit(vec3(0.62, 0.13, 0.10), 0.25 + 0.75 * lamF), dk), strake);
    vec3 cabC = mix(dark * 0.14 + moonCol * 0.035, white * 0.92, dk);
    cabC = mix(cabC, mix(vec3(0.04, 0.05, 0.07) + sky0 * 0.2, lampCol * 1.1, lampOn), win);
    float mB = 1.0 - mC;
    col = mix(col, mix(dark * 0.10, vec3(0.07, 0.07, 0.08), dk), rig * mB);
    col = mix(col, cabC, cab * mB);
    col = mix(col, mix(dark * 0.10, cst_lit(vec3(0.24, 0.30, 0.36), 0.3 + 0.7 * lamT), dk), roofB * mB);
    col = mix(col, hullC, hull * mB);
    // lace of foam where the hull meets the water, and the masthead lamp
    col = mix(col, foamCol, smoothstep(0.70, 0.55, abs(qb.x + 0.02)) * exp(-abs(qb.y) / 0.02)
              * smoothstep(0.35, 0.7, sc_n1(qb.x * 14.0 + t * 0.6)) * mix(0.25, 0.6, dk) * mB);
    float dlb = length(qb - vec2(-0.30, 1.08));
    col += lampCol * lampOn * mB * (exp(-dlb / 0.03) + exp(-dlb / 0.3) * 0.05);
  }

  // ---- a red can buoy riding the swell out on the open water, its light pulsing slowly after
  //      dusk; a collar of foam where it meets the water, and its broken reflection
  vec2 qy = (sc_world(uv, 0.25) - vec2((mix(0.36, 0.215, k) - 0.5) * asp, cst_HOR - 0.077)) / hs;
  float byb = 0.0010 * sin(t * 0.8);
  qy.y -= byb;
  qy.x -= 0.09 * max(qy.y, 0.0) * sin(t * 0.8 + 1.2);
  if (abs(qy.x) < 0.010 && qy.y > -0.030 && qy.y < 0.032) {
    float ab = px / hs;
    float pls = pow(0.5 + 0.5 * sin(t * 0.8 - 1.0), 14.0);
    vec3 redB = cst_lit(vec3(0.62, 0.12, 0.10), 0.3 + 0.7 * lamF);
    if (qy.y < 0.0) {
      float rq = -qy.y;
      float brk = smoothstep(0.3, 0.7, sc_n1(rq * 900.0 + qy.x * 200.0 - t * 0.9));
      float rb = smoothstep(0.0048, 0.0038, abs(qy.x)) * smoothstep(0.016, 0.004, rq) * brk;
      col = mix(col, mix(dark * 0.05, redB * 0.45, dk), rb * 0.5 * seaM);
      col += vec3(1.0, 0.25, 0.15) * exp(-abs(qy.x) / 0.0012) * smoothstep(0.030, 0.004, rq) * brk * pls * lampOn * 0.6 * seaM;
    }
    float can = cst_in(max(abs(qy.x) - 0.0044 * (1.0 - 0.18 * qy.y / 0.016), max(-0.0004 - qy.y, qy.y - 0.016)), ab);
    float top = cst_in(min(cst_rect(qy.x, 0.0016, qy.y, 0.021, 0.0255), cst_rect(qy.x, 0.6 * ab, qy.y, 0.015, 0.022)), ab);
    float side = clamp(qy.x / 0.0044, -1.0, 1.0);
    vec3 bC = mix(dark * 0.10 + moonCol * 0.05 * smoothstep(0.2, -0.9, side), redB * (0.75 + 0.35 * clamp(-side * lft + side * (1.0 - lft), 0.0, 1.0)), dk);
    col = mix(col, bC, max(can, top));
    col = mix(col, foamCol, smoothstep(0.0062, 0.0040, abs(qy.x)) * exp(-abs(qy.y + 0.0004) / 0.0007) * (0.35 + 0.3 * sin(t * 0.8 + 2.0)) * seaM);
    float lb = length(qy - vec2(0.0, 0.0275));
    col += vec3(1.0, 0.22, 0.12) * (exp(-lb / 0.0010) * (0.25 + 1.3 * pls) + exp(-lb / 0.008) * 0.12 * pls) * lampOn;
  }

  // ---- headland rock (A) and the nearer buttress (F)
  float ucx = -0.034;
  float cb = cst_YA + hs * cst_plat(ucx) - 0.0015;
  vec2 winP = vec2(ucx - 0.0052 * hs, cb + 0.0055 * hs);
  vec3 grassC = mix(dark * 0.42 + vec3(0.010, 0.021, 0.017), cst_lit(vec3(0.20, 0.32, 0.10), 0.25 + 0.75 * lamT), dk);
  if (max(mA, mF) > 0.001) {
    float pS = px / (cst_SB * hs);
    float nT = vnoise(vec2(u * 46.0, w * 5.0 + 3.0));
    vec3 amb = mix(dark, sky0, 0.40) * 0.58;
    // shadowed rock takes the sky's colour in the low golden light (mauve, not muddy brown)
    // (and, backlit by a sun low behind the headland, sees less of the bright sky)
    vec3 albS = mix(albR, vec3(0.50, 0.46, 0.52), 0.6 * gold) * (1.0 - 0.45 * gold);
    vec3 frontC = mix(amb, albS * cst_amb + albR * cst_sun * lamF, dk);
    // once the sun is behind the headland its flank stands in cool shade against the glow
    frontC *= mix(vec3(1.0), vec3(0.78, 0.80, 0.92), sunHid * dk);
    vec3 faceA = mix(amb * 1.1, albS * cst_amb, dk);
    vec3 faceK = mix(moonCol * 0.06, albR * cst_sun * lamS, dk);
    float gth = (0.0042 + 0.0026 * sc_n1(u * 140.0)) * hs;
    float hf = 0.70 + 0.35 * clamp(w / 0.2, 0.0, 1.0);
    float surgeR = 0.5 + 0.5 * sin(t * 0.45 - u * 22.0);
    float wash = smoothstep((0.002 + 0.006 * surgeR) * hs, 0.0, w * hs)
               * smoothstep(0.35, 0.8, vnoise(vec2(u * 110.0, w * 300.0 - t * 0.6)) + 0.3 * (1.0 - w / 0.008))
               * smoothstep(0.2, 0.6, sc_n1(u * 30.0 + t * 0.08));
    vec3 foamR = mix(moonCol * 0.42 + sky0 * 0.15, foamD, dk);
    // the crest glows where the low sun sits behind it, and the air around the sun veils the rock
    float sunD = length(pA - sunW);
    float tg = 1.0 + 6.0 * glowK * exp(-sunD / 0.20);
    // buttresses down the flank: each splits at a crest into a plane turned toward the key light
    // and one turned away, with a dark gully between them and weathering streaks
    float pq = (u + 0.24 * w) / 0.095 + 0.60 * sc_n1(u * 11.0 + 3.0) + 0.35 * sc_n1(w * 7.0 + 2.0);
    float pf = fract(pq);
    float ph = hash11(floor(pq) * 5.7 + 0.9);
    // the crest jogs from stratum to stratum, so the buttresses read as stacked, jointed blocks
    float crest = 0.20 + 0.38 * ph + 0.12 * (hash11(floor(sA) * 1.9 + floor(pq) * 3.1) - 0.5);
    float pAA = 1.2 * px / (0.095 * hs);
    float litP = smoothstep(crest + pAA, crest - pAA, pf);
    litP = mix(1.0 - litP, litP, lft);
    float gully = smoothstep(0.0, 0.10, pf) * smoothstep(1.0, 0.90, pf);
    float streak = sc_n1(u * 170.0 + w * 3.0);
    vec2 pl = vec2((0.70 + 0.16 * litP + 0.10 * ph) * (0.62 + 0.38 * gully) * (0.90 + 0.20 * streak),
                   litP * (0.10 + 0.50 * ph * ph) * (0.30 + 0.70 * smoothstep(0.02, 0.24, w)) * (0.85 + 0.30 * streak) * gully
                   * (1.0 - 0.4 * gold));
    // (no direct sun on the flank once the sun has slipped behind the headland: the planes facing
    // its glow only catch more of the bright sky)
    vec3 keyF = mix(moonCol * 0.060, albR * cst_sun * mix(cst_lam(vec3(0.80, 0.05, -0.60)), lamS, lft) * (1.0 - 0.85 * sunHid)
                    + albS * cst_amb * 0.7 * sunHid, dk);
    // tide zone: darker, weed-stained rock near the waterline
    vec3 tide = mix(vec3(1.0), vec3(0.62, 0.66, 0.50), dk * (1.0 - smoothstep(0.004, 0.022, w)));
    // One shading pass for whichever rock mass is in front here (the buttress F or the headland A
    // behind it); the other only fills the 1-2 px seam along the buttress edge, with a flat tone.
    float fF = step(0.5, mF);
    float kF = 1.0 - 0.22 * fF;
    float fw = (0.010 - 0.002 * fF) + (0.012 - 0.002 * fF) * sc_n1(w * (20.0 + 4.0 * fF) + 7.0 - 5.0 * fF) + 0.002 * oA;
    fw = min(fw, mix(0.45 * wdA, 1.0, fF));
    vec3 rock = cst_rockShade(mix(dlA, dlF, fF), (mix(tpA, tpF, fF) - w) * hs, sA + 0.5 * fF, fw, nT, px, pS, aa,
                              gth * (1.0 - 0.45 * fF), mix(step(0.02, wdA), 1.0, fF),
                              frontC * hf * kF, keyF * hf, faceA * hf * kF, faceK * (1.0 - 0.1 * fF), rimC, grassC * kF, pl, lft, tg);
    rock *= (0.50 + 0.50 * smoothstep(0.0, 0.035 - 0.005 * fF, w)) * tide;
    float belowA = (tpA - w) * hs;
    float surgeR2 = 0.5 + 0.5 * sin(t * 0.45 + 1.0);
    // a seabird colony on the ledges of the seaward cliff: rows of birds on the ledge lips and the
    // whitewash streaked down beneath them (by day; at dusk the birds are pale specks)
    float colM = smoothstep(-0.112, -0.098, u) * smoothstep(0.030, 0.000, u) * smoothstep(0.050, 0.075, w) * smoothstep(0.150, 0.125, w) * (1.0 - fF);
    if (colM > 0.0) {
      float bandH = cst_SB * hs;
      float bf = fract(sA);
      float cu = u / 0.0050;
      float ci = floor(cu);
      // the busy stretches of each ledge: birds crowd them, and whitewash smears the rock below
      float busyB = smoothstep(0.45, 0.72, sc_n1(u * 95.0 + floor(sA) * 7.0)) * colM;
      float busyA = smoothstep(0.45, 0.72, sc_n1(u * 95.0 + floor(sA + 1.0) * 7.0)) * colM;
      float hb = hash11(ci * 7.1 + floor(sA) * 3.3);
      vec2 bq = vec2((fract(cu) - 0.5 - (fract(hb * 9.7) - 0.5) * 0.5) * 0.0050, bf * bandH - 0.0017 * hs) / (vec2(0.0012, 0.0017) * hs);
      float bird = smoothstep(1.0, 0.6, length(bq)) * step(hb, 0.85 * busyB) * smoothstep(1.0 * px, 1.8 * px, 0.0012 * hs);
      float wwash = busyA * exp(-(1.0 - bf) * (2.0 + 2.5 * sc_n1(u * 220.0)));
      vec3 wwC = mix(moonCol * 0.09 + dark * 0.1, cst_lit(vec3(0.86, 0.85, 0.80), 0.3 + 0.7 * lamS), dk);
      rock = mix(rock, wwC, wwash * 0.55);
      vec3 birdC = mix(moonCol * 0.18 + dark * 0.1, cst_lit(vec3(0.97, 0.97, 0.95), 0.4 + 0.6 * lamS) + 0.03, dk);
      // (white breast, dark back and head on some: guillemots among the kittiwakes)
      rock = mix(rock, mix(birdC, rock * 0.35, smoothstep(0.0, 0.6, bq.y) * step(0.6, fract(hb * 31.1))), bird);
    }
    // a sea cave in the cliff foot: a dark arch the swell surges into, foam slapping inside
    vec2 cvq = vec2((u + 0.048) / 0.016, w / 0.033);
    float cvd = length(cvq) - 1.0 + 0.10 * (sc_n1(cvq.x * 5.0 + 2.0) - 0.5);
    if (cvd < 0.3 && fF < 0.5) {
      float cave = smoothstep(px / (0.016 * hs), -px / (0.016 * hs), cvd);
      vec3 caveC = mix(dark * 0.025, rock * 0.10 + sky0 * 0.02, dk) * (0.35 + 0.65 * smoothstep(0.2, 1.0, length(cvq)));
      float cfm = smoothstep((0.002 + 0.006 * surgeR2) * hs, 0.0, w * hs) * smoothstep(0.35, 0.7, vnoise(vec2(u * 260.0 + t * 0.4, w * 300.0 - t * 0.9)));
      caveC = mix(caveC, foamR * 0.7, cfm * smoothstep(0.95, 0.3, abs(cvq.x)));
      rock = mix(rock, caveC, cave);
      rock += rimC * 0.25 * exp(-abs(cvd) * 0.016 * hs / (1.3 * px)) * step(0.0, cvd) * smoothstep(0.0, 0.5, -cvq.x * lft + cvq.x * (1.0 - lft));
    }
    // a thin waterfall spilling over the buttress and down its face into the sea, the rock dark
    // and wet beside it, spray rising where it lands
    float wfx = u - 0.284 - 0.0010 * sin(w * 80.0 + 1.0) - 0.006 * w;
    if (abs(wfx) < 0.012 && fF > 0.5 && w < tpF + 0.002) {
      float wfw = 0.0007 + 0.0022 * smoothstep(tpF, 0.0, w);
      float fall = smoothstep(wfw + px, wfw - px, abs(wfx)) * smoothstep(tpF + 0.0005, tpF - 0.002, w);
      float flow = vnoise(vec2(wfx * 1500.0, w * 45.0 + t * 2.4));
      rock *= 1.0 - 0.35 * exp(-abs(wfx) / 0.003) * smoothstep(tpF, tpF - 0.006, w);
      vec3 wfC = mix(moonCol * 0.28 + sky0 * 0.12, foamD * 0.95, dk) * (0.65 + 0.55 * flow);
      rock = mix(rock, wfC, fall * (0.65 + 0.3 * flow));
      rock = mix(rock, mix(moonCol * 0.30 + sky0 * 0.2, foamD, dk), exp(-wfx * wfx / 0.00004 - w * w / 0.00012) * 0.45);
    }
    // gorse: dense dark clumps on the skyline, lit on top
    if (gor > 0.0 && fF < 0.5) {
      float gb = belowA / max(gor * hs, 1e-4);
      float gm = smoothstep(1.15, 0.85, gb);
      vec3 gorC = grassC * vec3(0.50, 0.72, 0.42) * (0.7 + 0.6 * smoothstep(0.7, 0.0, gb)) * (0.85 + 0.3 * vnoise(vec2(u, v) * 900.0));
      rock = mix(rock, gorC + rimC * 0.4 * exp(-belowA / (1.3 * px)), gm);
    }
    rock = mix(rock, foamR, wash * 0.5);
    // warm light from the lantern and the cottage window
    rock += lampCol * lampOn * (1.0 - fF) * (0.06 * exp(-length(vec2(u - uL, v - tt)) / 0.022) * exp(-belowA / 0.012)
          + 0.10 * exp(-length((vec2(u, v) - winP) * vec2(0.6, 1.3)) / 0.007) * smoothstep(0.008, 0.003, belowA));
    rock = mix(rock, sky0 * 0.85, exp(-w / 0.022) * (0.22 - 0.04 * fF));
    // aerial perspective: the seaward end of the headland stands farther off than its landward end
    rock = mix(rock, sky0, (1.0 - smoothstep(-0.14, 0.34, u)) * (1.0 - 0.6 * fF) * mix(0.10, 0.24, dk) * (1.0 - 0.6 * gold));
    rock += sunGC * 0.10 * glowK * exp(-sunD / 0.22);
    vec3 other = frontC * hf * (0.72 + 0.35 * nT) * pl.x * (0.85 + 0.15 * fF) * tide;
    col = mix(mix(col, mix(rock, other, fF), mA), mix(other, rock, fF), mF);
  }

  // ---- keeper's cottage: gabled roof, chimney, two windows (warm at night), door
  float cw = 0.0125 * hs;
  float wallH = 0.0105 * hs;
  if (abs(u - ucx) < 0.02 * hs && v > cb - 0.003 && v < cb + 0.028 * hs) {
    float cdx = u - ucx;
    float walls = cst_in(cst_rect(cdx, cw, v, cb, cb + wallH), aa);
    float rh = 0.0090 * hs;
    float ry = (v - cb - wallH) / rh;
    float rw = (cw + 0.0016 * hs) * (1.0 - ry);
    float roof = cst_in(cst_rect(cdx, rw, v, cb + wallH - 0.0008 * hs, cb + wallH + rh), aa);
    float chim = cst_in(cst_rect(cdx - 0.0062 * hs, 0.0015 * hs, v, cb + wallH, cb + wallH + 0.0092 * hs), aa);
    float wx1 = abs(u - winP.x);
    float wx2 = abs(cdx - 0.0048 * hs);
    float wy = abs(v - winP.y);
    float wwi = 0.0021 * hs;
    float wwh = 0.0024 * hs;
    float win = cst_in(max(min(wx1, wx2) - wwi, wy - wwh), aa * 0.5);
    float bar = max(smoothstep(0.9 * px, 0.2 * px, min(wx1, wx2)), smoothstep(0.9 * px, 0.2 * px, wy));
    float door = cst_in(cst_rect(cdx + 0.0003 * hs, 0.0016 * hs, v, cb, cb + 0.0072 * hs), aa * 0.5);
    float side = clamp(-cdx / cw, -1.0, 1.0);
    vec3 wallN = moonCol * (0.070 + 0.030 * side) + dark * 0.2 + moonCol * 0.08 * smoothstep(-cw + 2.0 * px, -cw, cdx);
    vec3 wallD = cst_lit(vec3(0.88, 0.86, 0.80), lamF * (1.0 - 0.2 * side * sunSd) + 0.08)
               + cst_sun * 0.12 * smoothstep(-cw + 2.0 * px, -cw, cdx) * lft;
    vec3 wallC = mix(wallN, wallD, dk);
    wallC = mix(wallC, mix(dark * 0.25, cst_lit(vec3(0.30, 0.16, 0.10), lamF), dk), door);
    vec3 winC = mix(mix(vec3(0.05, 0.07, 0.10) + sky0 * 0.12, wallD, bar),
                    lampCol * (1.25 - 0.25 * abs(v - winP.y) / wwh) * (1.0 - 0.75 * bar), lampOn);
    wallC = mix(wallC, winC, win);
    col = mix(col, wallC, walls);
    // roof: slate by night catching the moon on its left slope; red tiles by day, crisp ridge
    float lRoof = step(cdx, 0.0);
    float rimRoof = exp(-(rw - abs(cdx)) / (1.2 * px));
    vec3 roofC = mix(dark * 0.20 + moonCol * (0.025 + 0.050 * lRoof) + moonCol * 0.10 * rimRoof * lRoof,
                     cst_lit(vec3(0.50, 0.21, 0.15), cst_lam(vec3(0.55 - 1.1 * lRoof, 0.78, -0.30))) + cst_sun * 0.06 * rimRoof, dk);
    col = mix(col, roofC, max(roof, chim) * (1.0 - walls));
    col += lampCol * 0.05 * lampOn * exp(-length(vec2(u, v) - winP) / 0.006) * (1.0 - walls) * (1.0 - roof);
  }
  // ---- a thread of chimney smoke leaning away downwind
  float chX = ucx + 0.0062 * hs;
  float chT = cb + wallH + 0.0092 * hs;
  if (u > chX - 0.006 && u < chX + 0.06 && v > chT && v < chT + 0.05) {
    float hgt = v - chT;
    float sx = chX + hgt * hgt * 16.0 + hgt * 0.15 + 0.0015 * sin(hgt * 150.0 - t * 1.2);
    float swd = (0.0011 + 0.0007 * dk) * hs + hgt * 0.24;
    float sm = exp(-(u - sx) * (u - sx) / (swd * swd)) * smoothstep(0.0, 0.003, hgt) * exp(-hgt / 0.020);
    sm *= 0.7 + 0.5 * sin(hgt * 260.0 - t * 1.4 + (u - sx) * 500.0);
    vec3 smC = mix(moonCol * 0.16 + sky0 * 0.45, cst_lit(vec3(0.82, 0.82, 0.84), 0.6) * 0.9 + sky0 * 0.15, dk);
    col = mix(col, smC, clamp(sm, 0.0, 1.0) * (0.42 - 0.16 * dk));
  }

  // ---- lighthouse: tapered striped tower, gallery and railing, lantern, domed cap
  if (abs(u - uL) < 0.012 * hs && v > tb - 0.003 && v < tt + 0.032 * hs) {
    float dx = u - uL;
    float yy = (v - tb) / th;
    float hw = mix(0.0090, 0.0062, clamp(yy, 0.0, 1.0)) * hs;
    float tower = cst_in(cst_rect(dx, hw, v, tb, tt), aa);
    float nx = clamp(dx / hw, -1.0, 1.0);
    float nz = sqrt(1.0 - nx * nx);
    float pyy = px / th;
    float tri = abs(fract(yy * 2.0 + 0.5) - 0.5);
    float stripe = smoothstep(0.25 - 2.0 * pyy, 0.25 + 2.0 * pyy, tri);
    vec3 paint = mix(vec3(0.92, 0.93, 0.96), vec3(0.62, 0.20, 0.18), stripe);
    float dM = max(dot(vec3(nx, 0.0, -nz), Ldir), 0.0);
    vec3 lightT = mix(moonCol * (0.050 + 0.045 * nz + 0.42 * dM * dM), cst_amb * (0.55 + 0.45 * nz) + cst_sun * dM, dk)
                + lampCol * 0.20 * lampOn * exp(-(tt - v) / (0.006 * hs)) * (0.4 + 0.6 * nz);
    vec3 tcol = paint * lightT;
    // door at the foot, two small windows up the tower (one lit on the stair at night)
    float door = cst_in(cst_rect(dx + 0.0008 * hs, 0.0019 * hs, v, tb, tb + 0.0095 * hs), aa * 0.5);
    float win1 = cst_in(cst_rect(dx + 0.0012 * hs, 0.0011 * hs, v, tb + 0.40 * th, tb + 0.40 * th + 0.0036 * hs), aa * 0.5);
    float win2 = cst_in(cst_rect(dx + 0.0012 * hs, 0.0011 * hs, v, tb + 0.66 * th, tb + 0.66 * th + 0.0032 * hs), aa * 0.5);
    vec3 darkT = mix(dark * 0.18, vec3(0.05, 0.06, 0.08), dk);
    tcol = mix(tcol, darkT, max(door, win2));
    tcol = mix(tcol, mix(darkT, lampCol * 0.9, lampOn), win1);
    col = mix(col, tcol, tower);

    float g1 = tt + 0.0022 * hs;
    float r1 = tt + 0.0064 * hs;
    float lw = 0.0054 * hs;
    float l0 = tt + 0.0040 * hs;
    float l1 = tt + 0.0152 * hs;
    float gw = 0.0096 * hs;
    // pedestal and deck
    float ped = cst_in(min(cst_rect(dx, lw, v, g1 - 0.0004 * hs, l0), cst_rect(dx, gw, v, tt, g1)), aa);
    vec3 ironC = mix(dark * 0.18 + moonCol * 0.05 * smoothstep(0.0, -gw, dx), cst_lit(vec3(0.11, 0.12, 0.12), 0.3 + lamF), dk) + lampCol * 0.06 * lampOn;
    col = mix(col, ironC, ped);
    // lantern glass with mullions following the cylinder; the lamp core burns after dusk
    float glass = cst_in(cst_rect(dx, lw, v, l0, l1), aa);
    float xg = clamp(dx / lw, -1.0, 1.0);
    float gA = xg * (1.0 + 0.5708 * xg * xg); // ~asin: mullions crowd toward the cylinder's edges
    float mdist = abs(fract(gA / 0.7854) - 0.5) * 0.7854 * lw * sqrt(1.0 - xg * xg);
    float mull = max(smoothstep(0.9 * px, 0.25 * px, mdist), smoothstep(0.9 * px, 0.25 * px, abs(v - (l0 + l1) * 0.5 - 0.0020 * hs)));
    vec2 cq = vec2(dx / (0.0020 * hs), (v - lamp.y) / (0.0030 * hs));
    float core = exp(-dot(cq, cq));
    vec3 glassN = lampCol * (1.05 + 0.35 * sqrt(max(1.0 - nx * nx, 0.0))) * (1.0 - 0.7 * mull) + vec3(1.0, 0.92, 0.78) * core * (0.9 + 0.8 * flash);
    vec3 glassD = (vec3(0.07, 0.09, 0.11) + sky0 * 0.30 + cst_sun * 0.30 * exp(-abs(nx + 0.5 * sunSd) / 0.2)) * (1.0 - 0.6 * mull) + vec3(0.9, 0.85, 0.7) * core * 0.15;
    col = mix(col, mix(glassD, glassN, lampOn), glass);
    // railing in front: top rail and posts
    float rail = cst_in(abs(dx) - gw, aa) * max(
        smoothstep(1.1 * px, 0.3 * px, abs(v - r1)),
        smoothstep(0.9 * px, 0.2 * px, max(abs(fract(clamp(dx / gw, -1.0, 1.0) * (1.0 + 0.5708 * dx * dx / (gw * gw)) / 0.5236) - 0.5) * 0.5236 * gw, 2.0 * px * (step(r1, v) + step(v, g1)))));
    col = mix(col, ironC * 0.9, rail * 0.9);
    // domed cap, ventilator ball and lightning rod
    float rhh = 0.0072 * hs;
    float rq = clamp((v - l1) / rhh, 0.0, 1.0);
    float rwd = (lw + 0.0013 * hs) * sqrt(max(1.0 - rq * rq, 0.0));
    float cap = cst_in(min(min(cst_rect(dx, rwd, v, l1, l1 + rhh), length(vec2(dx, v - l1 - rhh - 0.0010 * hs)) - 0.0012 * hs),
                           cst_rect(dx, 0.4 * px, v, l1 + rhh, l1 + rhh + 0.0050 * hs)), aa);
    float capK = pow(clamp(-dx * mix(1.0, -sunSd, sunUp) / max(rwd, 1e-4), 0.0, 1.0), 3.0);
    vec3 capC = mix(dark * 0.20 + moonCol * (0.03 + 0.11 * capK), cst_lit(vec3(0.12, 0.13, 0.13), 0.3 + 0.7 * lamT) + cst_sun * 0.10 * capK, dk)
              + lampCol * 0.10 * lampOn * exp(-(v - l1) / (0.0015 * hs));
    col = mix(col, capC, cap);
  }
  col += lampGlow * (1.0 - mC);

  // ---- on the plateau behind the cliff edge (only their upper parts show over the skyline): a
  //      post-and-wire fence running inland from the cottage, and sheep grazing beyond it
  float hT = (w - topB) * hs;
  if (inA > 0.5 && u > -0.016 && u < 0.47 && hT > -aa && hT < 0.014 * hs) {
    float above = smoothstep(-aa, aa, hT);
    float hG = (w - topW + gor) * hs;
    float fcu = (u + 0.004) / 0.0118;
    float fci = floor(fcu);
    float fh = hash11(fci * 5.3 + 0.2);
    float pdx = (fract(fcu) - 0.5 - (fh - 0.5) * 0.25) * 0.0118 * hs - (fh - 0.5) * 0.25 * hG;
    float post = smoothstep(0.95 * px, 0.25 * px, abs(pdx)) * step(hG, (0.0058 + 0.0010 * fh) * hs);
    float wire = max(smoothstep(0.75 * px, 0.15 * px, abs(hG - 0.0030 * hs)), smoothstep(0.75 * px, 0.15 * px, abs(hG - 0.0052 * hs))) * 0.65;
    float fence = max(post, wire) * step(u, 0.43) * (1.0 - smoothstep(0.40, 0.43, u));
    col = mix(col, mix(dark * 0.14, cst_lit(vec3(0.33, 0.29, 0.24), 0.35 + 0.5 * lamT), dk), fence * above);
    // (one sheep to a stretch of the plateau, where the hash puts one; each grazes, now and then
    // lifting its head)
    float scl = (u - 0.150) / (0.046 * hs);
    float sci = floor(scl);
    float sh = hash11(sci * 7.7 + 2.0);
    if (scl > 0.0 && scl < 6.0 && sh > 0.22) {
      float dir = sh < 0.6 ? -1.0 : 1.0;
      vec2 sq = vec2((fract(scl) - 0.5 - (hash11(sci * 3.1) - 0.5) * 0.4) * 0.046 - 0.0012 * sin(t * 0.013 + sci * 1.9), hG / hs - 0.0010);
      float up = smoothstep(0.3, 0.7, sin(t * 0.09 + sci * 2.3));
      float sm = smoothstep(px / (0.0021 * hs), -px / (0.0021 * hs), length(sq / vec2(0.0034, 0.0021)) - 1.0);
      float hm = smoothstep(px / (0.0010 * hs), -px / (0.0010 * hs), length((sq - vec2(dir * 0.0036, 0.0002 + 0.0016 * up)) / vec2(0.0013, 0.0010)) - 1.0);
      vec3 wool = mix(moonCol * 0.10 + dark * 0.15 + moonCol * 0.10 * smoothstep(0.0, 0.0021, sq.y),
                      cst_lit(vec3(0.86, 0.84, 0.78), 0.35 + 0.65 * lamT) * (0.85 + 0.15 * smoothstep(-0.002, 0.002, sq.y)), dk);
      col = mix(col, wool, sm * above);
      col = mix(col, mix(dark * 0.10, vec3(0.06, 0.05, 0.05), dk), hm * above * (1.0 - sm * 0.5));
    }
  }
  // ---- grass tufts stand in front of the cottage and tower feet
  if (mA > 0.001 && u > -0.09 && u < -0.015) {
    float blm = smoothstep(topB + aaw, topB - aaw, w) * smoothstep(topW - 0.0012 - aaw, topW - 0.0012 + aaw, w);
    vec3 bladeC = mix(dark * 0.5 + vec3(0.014, 0.026, 0.022), grassC * 1.1, dk) + rimC * 0.45 * exp(-(topB - w) * hs / (1.5 * px));
    col = mix(col, bladeC, blm * mA);
  }

  // ---- drifting sea mist between the far and near layers (thicker, lower banks at dawn)
  float dawnM = gold * u_dawn;
  float my = (ps.y - cst_HOR - 0.015 + 0.012 * dawnM) / (0.035 + 0.02 * dawnM);
  float mb = exp(-my * my);
  if (mb > 0.03) {
    vec2 mq = vec2(ps.x * 2.4 + t * 0.012, ps.y * 16.0 - t * 0.006);
    float mf = 0.5 * vnoise(mq) + 0.25 * vnoise(mq * 2.03 + 11.7) + 0.1;
    // the banks glow where they face the moon (or the low sun), and warm around the lantern
    vec3 mistCol = sky0 * 1.05 + mix(u_a1, moonCol, 0.5) * 0.05 + moonCol * 0.05 * nv * exp(-abs(ps.x - mc.x) / 0.7)
                 + lampCol * 0.06 * lampOn * exp(-length(vec2(u - uL, (v - lamp.y) * 2.0)) / 0.10);
    col = mix(col, mistCol, mb * smoothstep(0.3, 0.8, mf) * (0.44 * (1.0 - 0.45 * u_day) + 0.34 * dawnM));
  }

  // ---- fallen blocks at the cliff foot: faceted, rim-lit, wet
  if (mP > 0.001) {
    float belowP = (rP.x - w) * hs;
    float dTP = max(dot(normalize(vec3(-rP.y, 1.0, -0.35)), Ldir), 0.0);
    vec3 albP = albC * 1.1;
    vec3 stn = mix(dark * 0.15 + sky0 * 0.05, albP * cst_amb, dk);
    stn += mix(moonCol * 0.07 * dTP * dTP, albP * cst_sun * dTP, dk) * exp(-belowP / (0.7 * rP.z * hs + 0.001))
         + mix(moonCol * 0.14, cst_sun * 0.06, dk) * dTP * exp(-belowP / (1.3 * px));
    stn *= 0.6 + 0.4 * smoothstep(0.0, 0.006, w);
    float surgeP = 0.5 + 0.5 * sin(t * 0.45 - u * 22.0);
    float sprayP = smoothstep((0.002 + 0.005 * surgeP) * hs, 0.0, w * hs)
                 * smoothstep(0.4, 0.8, vnoise(vec2(u * 130.0, w * 320.0 - t * 0.6)));
    stn = mix(stn, mix(moonCol * 0.42 + sky0 * 0.15, foamD, dk), sprayP * 0.45);
    col = mix(col, stn, mP);
  }

  // ---- spray: slow bursts against the big stack and the cliff face
  if (u > -0.2 && u < -0.08 && v > cst_YA - 0.002 && v < cst_YA + 0.07) {
    float spr = 0.0;
    float ph1 = fract(t * 0.071);
    float ph2 = fract(t * 0.071 + 0.47);
    float e1 = sin(3.14159 * ph1);
    float e2 = sin(3.14159 * ph2);
    vec2 d1 = vec2((u + 0.166) / (0.004 + 0.012 * ph1), w / (0.050 * e1 + 0.001));
    vec2 d2 = vec2((u + 0.108) / (0.004 + 0.010 * ph2), w / (0.036 * e2 + 0.001));
    spr += exp(-dot(d1, d1)) * (1.0 - ph1) * e1;
    spr += exp(-dot(d2, d2)) * (1.0 - ph2) * e2;
    float sn = vnoise(vec2(u * 380.0, w * 260.0 - t * 1.5));
    col = mix(col, mix(moonCol * 0.50 + sky0 * 0.2, foamD * 1.05, dk), clamp(spr * (0.35 + 0.9 * sn), 0.0, 1.0) * 0.55);
  }

  // ---- foreground stones (C): rounded granite split by joints into facets that follow its form,
  //      lit by the key light with a crisp rim along the top; orange lichen on the dry crowns, a
  //      band of barnacles, a mat of wrack at the waterline, wet glossy feet and clinging foam
  if (mC > 0.001) {
    float cxC = sdC * (0.5 * asp - gC.x);
    vec2 lp = vec2(pC.x - cxC, pC.y - gC.w);
    float hgt = max(topC - gC.w, 1e-3);
    float vq = clamp(lp.y / hgt, 0.0, 1.0);
    float below = topC - pC.y;
    float seed = idC * 7.13 + sdC * 3.1;
    float szC = clamp(gC.z / 0.06, 0.35, 1.0);
    // facets: each joint-bounded plane (wider than tall) takes the stone's normal at its centre,
    // tilted a little
    float cs = 0.010 + 0.26 * gC.z;
    vec2 cc;
    vec3 vr = cst_vor(lp / (cs * vec2(1.6, 1.0)) + seed * 3.0, cc);
    vec2 cp = lp + cc * cs * vec2(1.6, 1.0);
    float vc = clamp(cp.y / hgt, 0.0, 1.0);
    vec2 hn = hash22(vec2(vr.y * 91.0, seed)) - 0.5;
    vec3 nF = vec3(clamp(cp.x / gC.y, -1.2, 1.2) * 0.9 + 0.8 * hn.x, mix(-0.25, 1.4, vc * vc) + 0.7 * hn.y, -1.0);
    vec3 nD = vec3(clamp(lp.x / gC.y, -1.2, 1.2) * 0.9, mix(-0.25, 1.4, vq * vq), -1.0);
    vec3 nT = normalize(vec3(-slC, 1.0, -0.45));
    vec3 n = normalize(mix(normalize(mix(nD, nF, 0.8)), nT, exp(-below / (0.08 * hgt + 0.002))));
    float lam = max(dot(n, Ldir), 0.0);
    float skyF = 0.55 + 0.45 * clamp(n.y, -0.5, 1.0);
    float mott = vnoise(pC * vec2(55.0, 42.0) + seed);
    float grain = mix(0.5, vnoise(pC * 240.0 + seed), smoothstep(2.0 * px, 5.0 * px, 1.0 / 240.0));
    float tone = (0.80 + 0.32 * mott + 0.20 * (grain - 0.5)) * (0.88 + 0.24 * hash11(vr.y * 13.0));
    // (each stone its own warmer or cooler grey)
    vec3 albCs = albC * mix(vec3(1.12, 1.0, 0.86), vec3(0.92, 0.97, 1.07), hash11(seed * 1.3 + 0.5));
    vec3 rcol = mix((dark * 0.12 + sky0 * 0.035 * skyF + moonCol * 0.19 * lam) * tone,
                    albCs * tone * (cst_amb * skyF + cst_sun * lam), dk);
    // joints: dark hairline cracks along some facet borders (the others are just a change of plane)
    float crk = smoothstep(1.5 * px, 0.35 * px, vr.x * cs) * step(0.45, fract((vr.y + vr.z) * 7.31));
    rcol *= 1.0 - 0.62 * crk * smoothstep(0.0, 0.006, below);
    // crisp rim of light along the top where it faces the key (the edge turns away from us)
    rcol += mix(moonCol * 0.34, cst_sun * 0.14 + rimC * 0.4, dk) * max(dot(normalize(vec3(-slC, 1.0, 0.25)), Ldir), 0.0) * exp(-below / (1.3 * px));
    // lichen on the dry crowns by day: orange crusts, facet by facet
    float hz = lp.y;
    float dry = smoothstep(0.020 * szC, 0.040 * szC, hz) * smoothstep(0.30, 0.70, vq);
    rcol = mix(rcol, rcol * vec3(1.50, 1.20, 0.58), smoothstep(0.54, 0.72, mott) * (0.35 + 0.65 * grain) * step(0.45, vr.y) * dry * dk * 0.75);
    // wrack: a dark olive mat at the waterline with a ragged, frond-tipped top
    float wTop = (0.0040 + 0.0070 * sc_n1(pC.x * 210.0 + seed)) * szC;
    float weed = smoothstep(wTop + 0.7 * aa, wTop - 0.7 * aa, hz);
    // barnacles: a pale, speckled crust above it, thinning upward
    float bTop = wTop + (0.010 + 0.014 * sc_n1(pC.x * 64.0 + seed * 2.0)) * szC;
    float bden = 1.0 - smoothstep(wTop, bTop + 0.006 * szC, hz);
    float barn = bden * (0.15 + 0.55 * grain) * (1.0 - weed) * step(0.0, hz);
    vec3 barnC = mix(dark * 0.10 + moonCol * 0.07 * skyF, vec3(0.64, 0.62, 0.56) * (cst_amb * skyF + cst_sun * lam), dk);
    rcol = mix(rcol, mix(rcol, barnC, 0.35), smoothstep(bTop, wTop, hz) * (1.0 - weed) * step(0.0, hz));
    rcol = mix(rcol, barnC * (0.8 + 0.4 * grain), barn * 0.7);
    vec3 weedC = mix(dark * 0.05, vec3(0.19, 0.14, 0.05) * (cst_amb * skyF + cst_sun * lam * 0.8), dk);
    rcol = mix(rcol, weedC * (0.6 + 0.8 * grain), weed);
    // wet, glossy feet up to the surge's high-water mark, sheened with the sky
    float wetH = (0.008 + 0.016 * surgeC) * szC + 0.003;
    float wet = smoothstep(wetH, wetH * 0.5, hz);
    rcol = mix(rcol, rcol * 0.55 + sky0 * (0.06 + 0.10 * clamp(n.y, 0.0, 1.0)), wet * 0.75);
    // and the foam the surge leaves clinging at the foot
    float spray = smoothstep(0.003 + 0.012 * surgeC, 0.0, hz - wvC)
                * smoothstep(0.4, 0.75, vnoise(vec2(pC.x * 90.0, (hz - wvC) * 140.0 - t * 0.4)));
    rcol = mix(rcol, mix(moonCol * 0.40, foamD, dk), spray * 0.5);
    // a dark crevice where a stone stands in front of another
    rcol = mix(mix(dark * 0.04, albC * cst_amb * 0.12, dk), rcol, covF / max(mC, 1e-4));
    col = mix(col, rcol, mC);
  }

  // ---- spray thrown up where the bigger swells of a set break on the foreground stones (one burst
  //      per surge, at its height; some swells are too small to throw any)
  if (foreFade > 0.0 && pC.y < 0.25 && eC < 0.46) {
    float sxC = sdC * (0.5 * asp - (sdC < 0.0 ? 0.293 : 0.243));
    float cyc = (t * 0.35 + sxC * 5.0 - 1.0) / 6.2831853;
    float big = hash11(floor(cyc) * 3.7 + sdC);
    float phS = fract(cyc) / 0.38;
    if (big > 0.3 && phS < 1.0) {
      float sp = cst_spray(vec2(pC.x - sxC, pC.y - 0.044), phS, (0.030 + 0.065 * big * big) * foreFade, floor(cyc) + sdC, px);
      col = mix(col, mix(moonCol * 0.50 + sky0 * 0.25, foamD * 1.05, dk), sp * 0.85);
    }
  }

  // the beam in the air: over the sky, and in front of the headland where it passes before it
  col += beamCol * beam * (1.0 - under) * (1.0 - mC) * mix(1.0, smoothstep(zTip * 0.99, zTip * 0.90, sR), max(max(mA, mF), mP));
  return col;
}
`,
};
