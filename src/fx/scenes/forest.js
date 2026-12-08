// Scene: Misty forest (theme: forest). Layered forested ridges stepping back into soft, luminous
// valley fog, with clear value steps between them (distant ridges settle just under the real sky
// behind their crests, a fine saw of tiny spires on the farthest). Each ridge carries a natural mixed
// forest (for_forest): rows of trees wandering off the contour, staggered, jittered and overlapping,
// varied in size and kind (spruces and firs lit on their sun-facing half, rounded broadleaf crowns,
// pale birches, the odd silver snag and golden larch), their feet fading into a misty (by day,
// shadowed) under-storey, with meadows opening here and there (a boulder in some, their upper edge in
// the shade of the trees above). A log cabin with a warm window, smoke, a woodpile, a split-rail fence
// and a lantern sits in its clearing on the near ridge, a path winding down from its door past more
// lanterns (a deer grazes nearby by day); a fire lookout stands on a far crest, and a slender
// waterfall drops off a cliff on its flank into the valley mist. Two tall spruces (scaly bark between
// the boughs, cones on the upper ones) frame the right edge and a birch the left (lenticels and black
// scars on its white bark, weeping twigs hung with leaves across the top-left corner, an owl on its
// branch stub at night). Along the bottom: a fallen mossy log (bark furrows, a sawn end with growth
// rings, bracket fungi) with fly agarics at its foot, a few stones, ferns, grass, fireweed, daisies,
// harebells and buttercups. It follows the time of day: a veiled moon and moonlit mist at night; at
// dawn cool blue-lavender ridges in rose-gold mist, the low sun hidden behind the left hill flooding
// the air around it and slanting through the far mist in soft shafts; by day muted sunlit conifer
// greens over blue-green shade, blue distance, drifting cloud shadows, birds and a circling hawk; at
// dusk violet ridges with only their crests lit orange-gold and warm haze toward the sun on the right.
// Every silhouette is anti-aliased analytically (~1 px) and fine detail fades out before it gets
// smaller than a pixel or two. Compile: the D3D compiler keeps loops, so repeated work runs in loops
// (the four ridges, a ridge's two tree rows, the fern fronds, the spruces and their boughs), the two
// trees of a row are evaluated together in vec2 lanes, and ridges hidden behind a nearer ridge are
// lifted out of the way so their trees take early exits.
// GLSL rules: GLSL ES 1.00, every helper in this file is prefixed "for_", entry point scene_forest(uv, sky).
export default {
  key: 'forest',
  name: 'Misty forest',
  glsl: `
// ------------------------------------------------------------------ Misty forest (for_*)

// Time-of-day lighting shared by every layer, set once at the top of scene_forest.
float for_dw;   // daylight 0..1 (sunlit materials)
float for_gw;   // sunrise / sunset warmth 0..1
float for_hw;   // 0 night .. 1 day or sunrise / sunset: tones follow the real sky instead of the palette
float for_lx;   // key light side: -1 from the left (moon, morning sun) .. +1 from the right (evening sun)
float for_kf;   // front light: 0 with a low sun in frame (backlit silhouettes) .. 1 with the sun high
float for_gq;   // low-sun look: 0 day (whole sun-facing slopes lit) .. 1 sunrise / sunset (crests and edges only)
float for_mz;   // mist among the trees: 0 clear (shade under the canopy) .. 1 misty hours
vec3 for_mc;    // that mist's colour
vec3 for_dkN;   // night tones from the theme palette: nearest foliage, haze, cool far haze
vec3 for_hzN;
vec3 for_hzF;
vec3 for_sh;    // daylight foliage: in shade (sky fill only) and the extra light where it faces the sun
vec3 for_li;
vec3 for_amb;   // ambient sky fill and direct key light (for the cabin's walls)
vec3 for_key;
vec3 for_hzC;   // cool shadowed air for the middle layers at sunrise / sunset
vec3 for_hzD;

// Half-width used to normalise the valley shapes (phones get a gentler rise).
float for_span() { return max(0.5 * sc_aspect(), 0.62); }

// Pick one of four per-ridge parameter sets by index.
vec4 for_pick(vec4 a, vec4 b, vec4 c, vec4 d, float i) { return i < 0.5 ? a : (i < 1.5 ? b : (i < 2.5 ? c : d)); }

float for_bump(float u, float c, float w) { float d = (u - c) / w; return exp(-d * d); }

// Two-octave smooth 1D noise, roughly 0..1.
float for_n2(float x) { return 0.65 * sc_n1(x) + 0.35 * sc_n1(x * 2.37 + 5.3); }

// Coverage below the line h with a 1 px anti-aliased edge.
float for_below(float y, float h, float px) { return clamp(0.5 + (h - y) / px, 0.0, 1.0); }

// The soft sky texture (no stars / sun disc): cheap haze samples.
vec3 for_skyAt(vec2 q) { vec3 v = texture2D(u_skyTex, clamp(q, 0.0, 1.0)).rgb; return 2.0 * v * v; }

// Lit foliage tone at aerial depth a (0 nearest .. 1 farthest). Night keeps the palette look (f picks
// the cooler far haze, nsh scales it); by day and at sunrise / sunset the foliage is lit by the sky
// fill plus the key light times ndl (how much it faces the sun), then fades into the real sky.
vec3 for_lit(float a, float f, float nsh, float ndl) {
  vec3 n = mix(for_dkN, mix(for_hzN, for_hzF, f), a) * nsh;
  vec3 d = mix((for_sh + for_li * max(ndl, 0.0)) * nsh, mix(for_hzC, for_hzD, a * a), a * (0.45 + 0.55 * a));
  return mix(n, d, for_hw);
}

// for_lit is affine in its shading terms: for_lit(a, f, nsh, ndl) == nsh * (P + Q * max(ndl, 0)) + Z.
// This returns P, Q and Z once, so a ridge can light several materials at the same depth cheaply.
void for_litB(float a, float f, out vec3 P, out vec3 Q, out vec3 Z) {
  float k = a * (0.45 + 0.55 * a);
  P = mix(mix(for_dkN, mix(for_hzN, for_hzF, f), a), (1.0 - k) * for_sh, for_hw);
  Q = for_hw * (1.0 - k) * for_li;
  Z = for_hw * k * mix(for_hzC, for_hzD, a * a);
}

// Ridge ground line at world x: base height, a valley envelope rising to the sides, two designed
// masses m = (amplitude, centre, width) in half-screen units and a gentle noise wobble. slope returns
// the gradient of the smooth part (trees stand upright on it, light-facing flanks are brighter).
float for_ground(float x, float base, float env, vec3 m1, vec3 m2, float wob, float seed, out float slope) {
  float span = for_span();
  float u = x / span;
  float au = min(abs(u), 1.25);
  float d1 = (u - m1.y) / m1.z;
  float d2 = (u - m2.y) / m2.z;
  float b1 = m1.x * exp(-d1 * d1);
  float b2 = m2.x * exp(-d2 * d2);
  slope = (env * 1.55 * pow(au, 0.55) * sign(u) * step(abs(u), 1.25) - 2.0 * (b1 * d1 / m1.z + b2 * d2 / m2.z)) / span;
  return base + env * pow(au, 1.55) + b1 + b2 + wob * (for_n2(x * 2.2 + seed * 13.7) - 0.5);
}

// Ground line of ridge fi (0 far .. 3 near) at this pixel: G = (base, valley rise, wobble, parallax
// depth), A / B = its two designed masses (amplitude, centre, width). The near ridge levels out into
// the cabin's clearing (at cabX, ground height gc). slope returns its gradient.
float for_ridgeGround(vec2 uv, float fi, float cabX, float gc, out float slope) {
  vec4 G = for_pick(vec4(0.35, 0.06, 0.04, 0.12), vec4(0.3, 0.04, 0.045, 0.25), vec4(0.2, 0.05, 0.04, 0.42), vec4(0.105, 0.09, 0.035, 0.62), fi);
  vec4 A = for_pick(vec4(0.06, 0.62, 0.35, 0.04), vec4(0.15, -0.72, 0.36, 0.03), vec4(0.2, 1.05, 0.6, 0.035), vec4(0.17, -1.0, 0.38, 0.06), fi);
  vec2 B = for_pick(vec4(-0.8, 0.3, 0.0, 0.0), vec4(0.4, 0.25, 0.0, 0.0), vec4(-0.12, 0.16, 0.0, 0.0), vec4(0.42, 0.2, 0.0, 0.0), fi).xy;
  vec2 p = sc_world(uv, G.w);
  float g = for_ground(p.x, G.x, G.y, A.xyz, vec3(A.w, B), G.z, fi + 1.0, slope);
  float kd = (p.x - cabX) / 0.05;
  return mix(g, gc, exp(-kd * kd) * step(2.5, fi));
}

// One conifer standing at (cx, gy): height th, half-width w at its lowest skirt, n tiers of branch
// skirts that droop toward the outside. Sides and skirt undersides are anti-aliased analytically and
// the tier detail fades out once a tier is only a few pixels tall (no grain on distant ridges).
// rim returns the thin lit band just inside the edges facing the key light.
float for_tree(vec2 p, float cx, float gy, float th, float w, float n, out float rim) {
  rim = 0.0;
  float dx = p.x - cx;
  float ax = abs(dx);
  float s = (p.y - gy) / th;
  if (s < -0.3 || s > 1.02 || ax > w * 1.02) return 0.0;
  float px = 1.0 / u_res.y;
  float a = 0.55 * smoothstep(1.5, 5.0, th / (n * px));
  float env = w * max(1.0 - s, 0.0);
  float z = (s - 0.12) * n + 0.8 * ax / w;
  float zr = floor(z + 0.5);
  float e = z - zr;
  // Width of the tier above the nearest skirt line and of the tier below it.
  float js = cx * 17.3 + sign(dx) * 3.1;
  float hU = env * (1.0 - a * max(e, 0.0)) * (0.84 + 0.3 * hash11(zr * 7.3 + js));
  float hD = env * (1.0 - a * min(1.0 + e, 1.0)) * (0.84 + 0.3 * hash11(zr * 7.3 - 7.3 + js));
  float g = length(vec2(1.0 + env * a * 0.8 / w, (w + env * a * n) / th)) * px;
  float wz = clamp(0.5 + e * th / (n * px), 0.0, 1.0);
  float cov = mix(clamp(0.5 + (hD - ax) / g, 0.0, 1.0) * step(1.0, zr), clamp(0.5 + (hU - ax) / g, 0.0, 1.0) * step(0.0, zr), wz) * step(s, 1.0);
  float d = (mix(hD, hU, wz) - ax) / g;
  // rims all round by moonlight / a high sun; only on the side facing a low sun
  float fsd = sign(dx) * for_lx;
  rim = cov * clamp(1.0 - d / 2.2, 0.0, 1.0) * mix(0.65 + 0.35 * fsd, 1.3 * step(0.0, fsd), for_gq);
  return cov;
}

// Two-lane helpers: the forest field evaluates the two trees of a row at once (lanes x and y), which
// halves the code the D3D compiler has to chew through. for_h2 matches hash11 per lane.
vec2 for_h2(vec2 n) { return fract(sin(n) * 43758.5453123); }
vec2 for_n1v(vec2 x) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  return mix(for_h2(i), for_h2(i + 1.0), f * f * (3.0 - 2.0 * f));
}

// Meadow openness of the forest field at cell coordinates x in row coordinates r (two lanes): blobs
// a few cells wide and a couple of rows deep (0 forest .. 1 open grass).
vec2 for_open(vec2 x, vec2 r, float seed) {
  x = x * 0.19 + seed * 3.7;
  r = r * 0.55 + seed * 2.9;
  vec2 i = floor(x);
  vec2 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  vec2 iy = floor(r);
  vec2 fy = fract(r);
  fy = fy * fy * (3.0 - 2.0 * fy);
  vec2 lo = mix(for_h2(i * 12.9898 + iy * 78.233), for_h2((i + 1.0) * 12.9898 + iy * 78.233), f);
  vec2 hi = mix(for_h2(i * 12.9898 + (iy + 1.0) * 78.233), for_h2((i + 1.0) * 12.9898 + (iy + 1.0) * 78.233), f);
  return smoothstep(0.745, 0.775, mix(lo, hi, fy));
}

// The two trees of row j of the forest field nearest p, in cells co (cell index plus the row's
// stagger), one per lane. Each tree's kind comes from its random values (0 conifer, 1 broadleaf,
// 2 birch, 3 dead snag, 4 larch, 5 a boulder lying in a meadow). Every kind is one shape: a
// half-width envelope (a cone for conifers, a round crown on a short trunk for broadleaves, a low
// dome for a boulder) cut into tiers (conifers: skirts drooping outward, their undersides
// anti-aliased; round crowns: bulging leafy clumps), so there is no branching per kind. gw / sl =
// the (wandering) ground line and its gradient at p, rh the row spacing. Returns coverage per lane;
// aX / aY = (own shading: 0 the side away from the key light .. 1 facing it, height fraction,
// random id, kind), bd = base depth in rows (larger = nearer the viewer), rim the lit edge.
vec2 for_trees(vec2 p, float gw, float sl, vec2 co, float j, vec4 st, float rh, float seed, vec4 cl, float px, out vec2 rim, out vec4 aX, out vec4 aY, out vec2 bd) {
  vec2 r1 = for_h2(co * 1.37 + j * 17.31 + seed * 91.1);
  vec2 r2 = fract(r1 * 31.7 + 0.29);
  vec2 r3 = fract(r1 * 57.3 + 0.61);
  vec2 r4 = fract(r1 * 13.1 + 0.17);
  vec2 r5 = fract(r1 * 71.9 + 0.43);
  vec2 cx = (co + 0.5 + (r1 - 0.5) * 0.6) / st.x;
  bd = j - 0.12 * r4 * step(0.5, j);
  // Heights vary per tree and in broader stands of young and old growth (never over 1.5 rows, so a
  // pixel only ever needs the two rows below it).
  vec2 th = rh * min(0.55 + 0.95 * r2 * (0.55 + 0.6 * for_n1v(cx * st.x * 0.11 + seed * 3.3)), vec2(1.5));
  // Broadleaves gather lower on the slopes and in loose stands, birches among them; the odd dead
  // snag and golden larch among the conifers.
  vec2 pB = (0.05 + 0.3 * smoothstep(1.0, 7.0, j)) * (0.2 + 1.6 * for_n1v(cx * st.x * 0.07 + seed * 1.9));
  vec2 isRnd = step(r5, pB);
  vec2 kind = isRnd * (1.0 + step(r5, pB * 0.3)) + (1.0 - isRnd) * (3.0 * step(0.975, r5) + 4.0 * step(0.95, r3) * step(r5, vec2(0.975)));
  // Meadows open up here and there (a boulder lies in some); the ridge's own opening cl (the cabin's
  // clearing, or the waterfall's cliff) is open: cl = (centre x, half-width, centre row, half rows).
  vec2 op = for_open(co, vec2(j), seed) * step(1.5, j);
  vec2 dc = (cx - cl.x) / cl.y;
  float dj = (j - cl.z) / cl.w;
  th *= smoothstep(1.0, 1.35, sqrt(dc * dc + dj * dj));
  vec2 isR = step(0.5, op) * step(0.86, r2) * step(0.035, st.y);
  th = mix(th * (1.0 - op), rh * (0.2 + 0.14 * r3), isR);
  kind = mix(kind, vec2(5.0), isR);
  isRnd = max(isRnd, isR);
  vec2 isS = step(2.5, kind) * step(kind, vec2(3.5));
  vec2 isB = step(1.5, kind) * step(kind, vec2(2.5));
  vec2 gy = gw - bd * rh + sl * (cx - p.x);
  vec2 dx = p.x - cx;
  vec2 ax = abs(dx);
  vec2 s = (p.y - gy) / max(th, 1e-4);
  vec2 w = min(th * st.z * (0.8 + 0.4 * r3), vec2(0.7 / st.x)) * (1.0 - 0.65 * isS);
  // round crowns: vertical radius rv (fraction of the height), half-width wr
  vec2 rv = mix(mix(vec2(0.46), vec2(0.38), isB), vec2(0.95), isR);
  vec2 wr = w * mix(mix(vec2(1.25), vec2(0.8), isB), vec2(2.4), isR);
  vec2 wE = mix(w, wr, isRnd);
  vec2 inb = step(-0.3, s) * step(s, vec2(1.05)) * step(ax, wE * 1.2) * step(0.0015, th);
  aX = vec4(0.5, 1.0, r1.x, kind.x);
  aY = vec4(0.5, 1.0, r1.y, kind.y);
  rim = vec2(0.0);
  if (inb.x + inb.y < 0.5) return vec2(0.0);
  // (a lane with no tree must stay finite: its result is masked by inb)
  th = max(th, 1e-3);
  w = max(w, 1e-4);
  wr = max(wr, 1e-4);
  wE = max(wE, 1e-4);
  vec2 qy = (s - 1.0 + rv) / rv;
  vec2 sq = sqrt(max(1.0 - qy * qy, 1e-3));
  vec2 env = mix(w * max(1.0 - s, 0.0), wr * sq, isRnd);
  vec2 n = st.w + floor(r2 * 3.0);
  // tiers (their relief fades once a tier is only a few pixels tall)
  vec2 ta = 0.55 * smoothstep(1.5, 5.0, th / (n * px));
  vec2 ar = ta * mix(vec2(0.45), vec2(0.12), isR);
  vec2 z = (s - mix(vec2(0.12), 1.0 - 2.0 * rv, isRnd)) * n + 0.8 * ax / wE * (1.0 - isRnd);
  vec2 zr = floor(z + 0.5);
  vec2 e = z - zr;
  vec2 js = cx * 17.3 + sign(dx) * 3.1;
  vec2 eu = 2.0 * max(e, 0.0) - 1.0;
  vec2 ed = 1.0 + 2.0 * min(e, 0.0);
  vec2 hU = env * mix(1.0 - ta * max(e, 0.0), 1.0 - ar * eu * eu, isRnd) * (0.84 + 0.3 * for_h2(zr * 7.3 + js));
  vec2 hD = env * mix(1.0 - ta * min(1.0 + e, 1.0), 1.0 - ar * ed * ed, isRnd) * (0.84 + 0.3 * for_h2(zr * 7.3 - 7.3 + js));
  // (edge gradient: the skirts' slant, or the round crown's curve, so the outline stays ~1 px soft)
  vec2 gC = sqrt((1.0 + env * ta * 0.8 / w) * (1.0 + env * ta * 0.8 / w) + (w + env * ta * n) * (w + env * ta * n) / (th * th));
  vec2 dE = wr * qy / (rv * th * sq);
  vec2 g = mix(gC, sqrt(1.0 + min(dE * dE, 400.0)), isRnd) * px;
  vec2 wz = clamp(0.5 + e * th / (n * px), 0.0, 1.0);
  vec2 cov = mix(clamp(0.5 + (hD - ax) / g, 0.0, 1.0) * max(step(1.0, zr), isRnd), clamp(0.5 + (hU - ax) / g, 0.0, 1.0) * max(step(0.0, zr), isRnd), wz);
  cov *= step(s, vec2(1.0)) * mix(vec2(1.0), clamp(0.5 + s * th / px, 0.0, 1.0), isR);
  // a short trunk under a round crown
  cov = max(cov, clamp(0.5 + (0.07 * wr + 0.35 * px - ax) / px, 0.0, 1.0) * step(s, 1.0 - rv) * step(-0.05, s) * isRnd * (1.0 - isR));
  cov *= inb;
  // Own shading: a conifer's half facing the key light is lit; a round crown is a volume lit from
  // the key side and above, mottled into clumps of leaves.
  vec2 qx = dx / wr;
  vec2 nz = sqrt(max(1.0 - qx * qx - qy * qy, 0.0));
  vec2 lv = smoothstep(4.0 * px, 12.0 * px, min(wr, rv * th)) * (1.0 - isR);
  vec2 clump = 0.14 * sin(qx * 8.0 + qy * 3.0 + r1 * 30.0) * sin(qy * 9.0 - qx * 2.0 + r2 * 30.0) * lv;
  vec2 shC = clamp(0.5 + 1.4 * dx / max(w * (1.0 - s), 0.3 * w) * for_lx, 0.0, 1.0);
  vec2 shR = clamp(0.45 + 0.75 * (0.62 * for_lx * qx + 0.55 * qy + 0.45 * nz) + clump, 0.0, 1.0);
  vec2 sh = mix(shC, shR, isRnd);
  // rims all round by moonlight / a high sun; only on the side facing a low sun
  vec2 fsd = mix(sign(dx) * for_lx, (qx * for_lx + 0.6 * qy) / max(sqrt(qx * qx + qy * qy), 1e-3), isRnd);
  vec2 dd = (mix(hD, hU, wz) - ax) / g;
  rim = cov * clamp(1.0 - dd / 2.2, 0.0, 1.0) * mix(0.65 + 0.35 * fsd, 1.3 * step(0.0, fsd), for_gq);
  aX.xy = vec2(sh.x, s.x);
  aY.xy = vec2(sh.y, s.y);
  return cov;
}

// One row j of the forest field: the two trees nearest p (rows are staggered and their trees
// jittered), the one standing lower on the slope drawn over the other. Returns coverage; a = the
// visible tree's attributes (see for_trees), rim = the lit edge of the outline.
float for_frow(vec2 p, float gw, float sl, float j, vec4 st, float rh, float seed, vec4 cl, float px, out float rim, out vec4 a) {
  rim = 0.0;
  a = vec4(0.5, 1.0, 0.5, 0.0);
  if (j < -0.5) return 0.0;
  float off = hash11(j * 7.13 + seed * 1.7);
  float xc = p.x * st.x - off;
  float c0 = floor(xc);
  vec2 r;
  vec4 aa;
  vec4 ab;
  vec2 bd;
  vec2 c = for_trees(p, gw, sl, vec2(c0, c0 + (xc - c0 > 0.5 ? 1.0 : -1.0)) + off, j, st, rh, seed, cl, px, r, aa, ab, bd);
  float fa = step(bd.y, bd.x);
  float cf = mix(c.y, c.x, fa);
  vec4 af = mix(ab, aa, fa);
  vec4 ak = mix(aa, ab, fa);
  a = mix(ak, af, cf);
  a.w = mix(ak.w, af.w, step(0.5, cf));
  rim = max(mix(r.y, r.x, fa), mix(r.x, r.y, fa) * (1.0 - cf));
  return max(c.x, c.y);
}

// The forest on a ridge, from the crest stand (row 0, its trees on the ground line g) down the
// slope: rows of trees wandering gently off the contour, staggered, jittered and varied in size and
// kind, with meadows here and there, so a slope reads as a natural, overlapping forest rather than
// planted rows. Heights and jitter are bounded so a pixel can only be covered by the two rows whose
// bases lie just below it (drawn nearer over farther). Returns coverage; a = the visible tree's
// attributes (see for_trees), rim its lit edge, bk = 1 where the visible tree is the farther row.
float for_forest(vec2 p, float gw, float sl, float D, vec4 st, float rh, float seed, vec4 cl, float px, out float rim, out vec4 a, out float bk) {
  float kk = floor(D / rh - 0.2);
  float cov = 0.0;
  rim = 0.0;
  a = vec4(0.5, 1.0, 0.5, 0.0);
  bk = 0.0;
  // (a loop, not two calls: the D3D compiler keeps it, so the row code is compiled once)
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float r;
    vec4 ar;
    float c = for_frow(p, gw, sl, kk + 1.0 + fi, st, rh, seed, cl, px, r, ar);
    float kw = a.w;
    a = mix(a, ar, c);
    a.w = mix(kw, ar.w, step(0.5, c));
    rim = max(r, rim * (1.0 - c));
    bk = mix(c, bk * (1.0 - c), fi);
    cov = max(cov, c);
  }
  return cov;
}

// A slender waterfall dropping off a rock cliff on a far hillside into the valley mist (q relative to
// the hillside's ground line above it, world units). Returns the cliff's coverage; rk = its rock
// shading (strata and cracks; the face toward the key light lit), fall = the falling water and its
// spray (0..1).
float for_falls(vec2 q, float px, out float rk, out float fall) {
  rk = 0.0;
  fall = 0.0;
  if (abs(q.x) > 0.03 || q.y > -0.02 || q.y < -0.12) return 0.0;
  float t = u_time;
  // the cliff: a band of rock, its broken top stepping down toward the sides, its foot lost in scree
  float top = -0.03 - 0.012 * smoothstep(0.008, 0.024, abs(q.x)) + 0.0035 * abs(sin(q.x * 260.0)) - 0.003 * abs(sin(q.x * 610.0 + 1.0));
  float bot = -0.078 + 0.012 * smoothstep(0.012, 0.026, abs(q.x)) + 0.004 * sin(q.x * 330.0 + 2.0) - 0.008 * smoothstep(0.01, 0.0, abs(q.x));
  float cliff = clamp(0.5 + (0.026 - abs(q.x) - 0.002 * sin(q.y * 400.0)) / px, 0.0, 1.0) * clamp(0.5 + (top - q.y) / px, 0.0, 1.0) * smoothstep(bot - 0.004, bot + 0.004, q.y);
  float sv = smoothstep(1.2 * px, 3.0 * px, 0.0055);
  // tilted strata (ledges catching the light over darker bands) and a few deep vertical joints
  float strata = fract((q.y + 0.18 * q.x + 0.0015 * sin(q.x * 300.0)) / 0.0055);
  float crack = abs(fract(q.x / 0.011 + 0.25 * sin(q.y * 70.0)) - 0.5);
  rk = (0.72 + 0.4 * clamp(-(q.x + 0.004 * sin(q.y * 200.0)) * for_lx / 0.008, -1.0, 1.0))
     * (1.0 + (0.22 * smoothstep(0.75, 0.95, strata) - 0.2 * smoothstep(0.35, 0.0, strata)) * sv - 0.3 * smoothstep(0.44, 0.5, crack) * sv);
  // the fall: a ribbon widening as it drops, streaked and moving, and its spray at the foot
  float s = clamp((top - q.y) / (top - bot + 0.02), 0.0, 1.0);
  float w = 0.0022 + 0.003 * s;
  float dx = q.x - 0.0015 * sin(q.y * 60.0 + 1.0);
  float body = clamp(0.5 + (w - abs(dx)) / px, 0.0, 1.0) * clamp(0.5 + (top + 0.002 - q.y) / px, 0.0, 1.0);
  float streak = 0.65 + 0.35 * vnoise(vec2(dx / w * 2.0, q.y * 70.0 + t * 1.6));
  vec2 sp = (q - vec2(0.0, bot + 0.004)) / vec2(0.016, 0.009);
  float spray = exp(-dot(sp, sp));
  fall = max(body * streak * smoothstep(bot - 0.008, bot + 0.01, q.y), spray * 0.7);
  return cliff;
}

// One forested ridge on ground line g (see for_forest), its body below the crest an under-storey
// of deep shade (luminous mist in the misty hours) and meadow grass where it opens; cl = its own
// opening (see for_trees: the cabin's clearing, or with cl.z > 0 the waterfall's cliff, drawn here so
// the trees part round it). cov returns the coverage, trc the trees' share of it. tn = aerial depth
// (crest, deep slope) and night far-haze mix (crest, deep slope); add = extra light (moon glow).
vec3 for_ridge(vec3 col, vec2 p, float g, float slope, vec4 st, float seed, vec4 cl, vec4 tn, vec3 add, vec3 rimC, out float cov, out float trc) {
  float px = 1.0 / u_res.y;
  // Flanks facing the key light are brighter.
  float fs = smoothstep(-0.25, 0.35, -slope * for_lx);
  float sh = 0.86 + 0.34 * fs;
  float nd = mix(fs * fs * 0.6, 0.3 + 0.7 * fs, for_kf);
  // Rows wander gently off the contour (wob; its gradient keeps the trees upright).
  float rh = st.y / 1.55;
  float d = g - p.y;
  float ph = p.x * st.x * 0.35 + d / rh * 0.3 + seed * 4.1;
  float wob = rh * 0.4 * sin(ph);
  float dwob = rh * 0.4 * st.x * 0.35 * cos(ph);
  float rim;
  vec4 a;
  float bk;
  float tr = for_forest(p, g + wob, slope + dwob, d + wob, st, rh, seed, cl, px, rim, a, bk);
  float ff = for_below(p.y, g + 0.03 * st.y, px);
  cov = max(tr, ff);
  trc = tr;
  float dz = smoothstep(g - 0.01, g - 0.16, p.y) * 0.7;
  float aer = mix(tn.x, tn.y, dz) + 0.06 * bk;
  float fz = mix(tn.z, tn.w, dz);
  float crest = 1.0 - smoothstep(0.0, 0.7 * st.y + 0.008, d);
  // Under-storey: deep shade, filled with luminous mist in the misty hours; meadow grass in the
  // clearings (catching the light by day).
  vec3 lP;
  vec3 lQ;
  vec3 lZ;
  for_litB(aer, fz, lP, lQ, lZ);
  vec3 gnd = sh * (lP + lQ * nd * mix(0.8, 0.4, for_gq)) + lZ + add;
  vec3 under = mix(gnd * 0.66, mix(gnd, for_mc, 0.25 + 0.35 * aer), for_mz);
  float ur = (d + wob) / rh + 0.6;
  // (mo.y: the same field a row further up, so the trees above a meadow shade its top by day)
  vec2 mo = for_open(vec2(p.x * st.x - 0.5), vec2(ur, ur - 0.8), seed);
  // (far off, a meadow is only a slight lightening among the trees)
  float mw = mo.x * smoothstep(1.2, 1.8, ur) * mix(0.45, 1.0, smoothstep(0.025, 0.04, st.y));
  float isC = step(0.5, cl.z);
  mw = max(mw, (1.0 - smoothstep(1.0, 1.35, length(vec2((p.x - cl.x) / cl.y, (ur - cl.z) / cl.w)))) * step(0.0, d) * (1.0 - isC));
  vec3 mead = (sh * 0.95 * (lP + lQ * (nd * 0.8 + 0.05 * for_kf) * (1.0 - 0.6 * (1.0 - mo.y) * mo.x * for_kf)) + lZ) * mix(vec3(1.0), vec3(1.1, 1.08, 0.74), for_dw);
  // (by night open grass is a little paler than the shade under the trees)
  under = mix(under, mix(under * 1.12, mix(mead, under, min(for_mz * 0.75 + for_gq * 0.4, 0.9)), for_hw), mw);
  // The waterfall's cliff (cl.z > 0: this ridge's opening is a rock face, the trees part round it).
  float fall = 0.0;
  if (isC > 0.5 && abs(p.x - cl.x) < 0.03) {
    float rk;
    float cliff = for_falls(vec2(p.x - cl.x, p.y - g), px, rk, fall);
    vec3 rock = mix(gnd, vec3(sc_luma(gnd)), 0.6 * for_hw) * (0.55 + 0.65 * rk) * mix(1.25, 1.0, for_hw);
    under = mix(under, mix(rock, under, 0.35 * for_mz), cliff);
  }
  // Crowns lit by their own shape: by day the sun-facing halves catch the light; under a low sun
  // only the crest does, so the slopes stay cool below a warm-lit skyline.
  float ts = a.x;
  float ndc = nd * mix((0.4 + 0.95 * ts) * (1.0 + 0.3 * crest), 0.75 * crest * (0.25 + ts), for_gq);
  vec3 crown = sh * (0.84 + 0.3 * ts) * (lP + lQ * max(ndc, 0.0)) + lZ + add * (1.0 + 0.36 * dz);
  // Kinds: darker firs and fresher spruces; broadleaves a fresher yellow-green by day, birches paler
  // with white trunks; silver-grey snags and boulders; by day the odd golden larch.
  float k = a.w;
  float kB = clamp(1.0 - abs(k - 1.0), 0.0, 1.0);
  float kBi = clamp(1.0 - abs(k - 2.0), 0.0, 1.0);
  float kG = clamp(1.0 - abs(k - 3.0), 0.0, 1.0) + clamp(k - 4.0, 0.0, 1.0);
  float kL = clamp(1.0 - abs(k - 4.0), 0.0, 1.0);
  vec3 tint = vec3(1.0 + (a.z - 0.5) * mix(0.16, 0.4, for_dw));
  tint *= mix(vec3(1.0), mix(vec3(1.04), vec3(1.0, 1.06, 0.7), for_dw), kB);
  tint *= mix(vec3(1.0), mix(vec3(1.1), vec3(1.12, 1.16, 0.76), for_dw), kBi);
  tint = mix(tint, vec3(1.9, 1.25, 0.55), kL * for_dw * (1.0 - for_gq));
  crown *= tint;
  crown = mix(crown, vec3(sc_luma(crown)) * vec3(1.25, 1.22, 1.18), kG * 0.85);
  // (birch trunks under their crowns are pale, on the nearer ridges)
  crown = mix(crown, vec3(sc_luma(crown)) * 1.9, kBi * step(a.y, 0.3) * step(0.035, st.y));
  // Each tree's foot fades into the under-storey, so nearer trees stand out against the shade.
  vec3 tc = mix(crown, under, smoothstep(0.5, -0.05, a.y) * 0.85);
  col = mix(col, mix(under, tc, tr), cov);
  // Rims: full along the crest, on the slope by day only (a low sun lights only the skyline).
  col += rimC * rim * mix(0.45 * (1.0 - for_gq) * mix(0.45, 1.0, for_dw), 1.0, crest);
  // the falling water and its spray, in front of everything on this ridge
  col = mix(col, for_mc * 1.35 + rimC * 0.3 + add * 2.0, min(fall, 1.0) * 0.85);
  return col;
}

// Drifting fog filling the valley up to about ref (valley fog lies level, so ridges rise out of it):
// dense below, thinning through a deep, soft, slowly billowing top into a faint haze tail, so it
// reads as air rather than a cut-out shape. lit returns the sunlit upper layer (a broad glow, never
// a rim line), softly mottled.
float for_fog(vec2 p, float ref, float thick, float seed, float spd, out float lit) {
  lit = 0.0;
  // (nothing left of the haze tail this far above the billows)
  if (p.y > ref + 5.0 * thick) return 0.0;
  float t = u_time;
  float x = p.x * 1.9 + seed * 7.31 - t * spd;
  float top = ref + thick * (0.1 + 0.9 * for_n2(x));
  float h = (top - p.y) / thick;
  float d = smoothstep(-0.6, 1.6, h);
  d += 0.2 * exp(min(h, 0.0) * 1.4) * (1.0 - d);
  float n = sc_n1(p.x * 4.5 + p.y * 11.0 - t * spd * 1.7 + seed * 3.1);
  float bank = 0.45 + 0.55 * sc_n1(p.x * 1.2 + seed * 4.1 - t * spd * 0.5);
  lit = smoothstep(-0.8, 0.5, h) * (1.0 - 0.45 * smoothstep(0.5, 2.0, h)) * (0.8 + 0.2 * n);
  return d * (0.72 + 0.28 * n) * bank;
}

// Moon with limb darkening, faint maria and a thin veil of cloud, plus a layered halo (vis fades it by day).
vec3 for_moon(vec3 col, vec2 dm, float md, vec3 tint, float px, float vis) {
  col += tint * (exp(-md / 0.035) * 0.2 + exp(-md / 0.12) * 0.11 + exp(-md / 0.4) * 0.05) * vis;
  if (md < 0.2 && vis > 0.0) {
    float r = 0.03;
    float disc = clamp(0.5 + (r - md) / px, 0.0, 1.0);
    float q = md / r;
    float maria = 0.8 + 0.2 * vnoise(dm / r * 2.2 + 4.0);
    vec3 face = tint * 1.55 * (1.0 - 0.3 * q * q) * maria;
    col += tint * exp(-max(md - r, 0.0) / 0.007) * 0.3 * (1.0 - disc) * vis;
    float veil = smoothstep(0.42, 0.85, vnoise(vec2(dm.x * 6.0 - u_time * 0.012, dm.y * 30.0 + 3.0)));
    col = mix(col, face, disc * (1.0 - 0.5 * veil) * vis);
    col += tint * veil * exp(-md / 0.06) * 0.1 * vis;
  }
  return col;
}

// A bird in flight at c (half-span s): two wing strokes from a small body; ph sets the wing beat
// (a hawk glides with ph fixed). Returns coverage.
float for_bird(vec2 p, vec2 c, float s, float ph, float px) {
  vec2 q = (p - c) / s;
  float ax = abs(q.x);
  if (ax > 1.1 || abs(q.y) > 0.9) return 0.0;
  float fl = sin(ph);
  float y = ax * (0.25 + 0.55 * fl) - ax * ax * (0.2 + 0.6 * fl);
  float k = s / px;
  float wing = clamp(0.5 + (0.13 * (1.0 - 0.7 * ax) - abs(q.y - y)) * k, 0.0, 1.0) * step(ax, 1.0);
  float body = clamp(0.5 + (0.13 - length(q * vec2(0.8, 1.7))) * k, 0.0, 1.0);
  return max(wing, body);
}

// Fire lookout on a far crest (q relative to its base, world units): splayed braced legs, a glazed
// cab and a pyramid roof. win = the cab's window band, lit = its side facing the key light.
float for_tower(vec2 q, float px, out float win, out float lit) {
  float ax = abs(q.x);
  float lw = mix(0.0085, 0.0042, clamp(q.y / 0.036, 0.0, 1.0));
  float below = step(q.y, 0.036);
  float legs = clamp(0.5 + (0.55 * px - abs(ax - lw)) / px, 0.0, 1.0) * below;
  float f = fract(q.y / 0.012);
  float brace = clamp(0.5 + (0.4 * px - abs(ax - lw * abs(2.0 * f - 1.0))) / px, 0.0, 1.0) * below * step(0.004, q.y);
  float cab = clamp(0.5 + (0.0066 - ax) / px, 0.0, 1.0) * clamp(0.5 + (q.y - 0.036) / px, 0.0, 1.0) * clamp(0.5 + (0.0462 - q.y) / px, 0.0, 1.0);
  float deck = clamp(0.5 + (0.0082 - ax) / px, 0.0, 1.0) * clamp(0.5 + (0.0012 - abs(q.y - 0.0366)) / px, 0.0, 1.0);
  float roof = clamp(0.5 + (0.0084 * (1.0 - (q.y - 0.046) / 0.0078) - ax) / px, 0.0, 1.0) * step(0.0455, q.y) * step(q.y, 0.054);
  win = clamp(0.5 + (0.0054 - ax) / px, 0.0, 1.0) * clamp(0.5 + (0.0021 - abs(q.y - 0.0414)) / px, 0.0, 1.0)
      * (1.0 - 0.7 * clamp(1.0 - abs(fract(q.x / 0.0027) - 0.5) * 0.0027 / (0.5 * px), 0.0, 1.0));
  lit = clamp(0.5 + q.x * for_lx * 800.0, 0.0, 1.0);
  return max(max(max(legs, brace), max(cab, deck)), roof);
}

// Log cabin seen gable-end on (q relative to the centre of its base, world units). Returns coverage;
// win = window light, lit = lit roof edge, wall = 1 on the log walls.
float for_cabin(vec2 q, float px, out float win, out float lit, out float wall) {
  float ax = abs(q.x);
  float roofTop = 0.044 - 0.9 * ax;
  float gRoof = px * 1.35;
  float roof = clamp(0.5 + (roofTop - q.y) / gRoof, 0.0, 1.0) * clamp(0.5 + (q.y - roofTop + 0.0075) / gRoof, 0.0, 1.0)
             * clamp(0.5 + (0.0265 - ax) / px, 0.0, 1.0);
  float body = clamp(0.5 + (0.0185 - ax) / px, 0.0, 1.0) * clamp(0.5 + (roofTop - q.y) / gRoof, 0.0, 1.0);
  float chim = clamp(0.5 + (0.0022 - abs(q.x - 0.011)) / px, 0.0, 1.0) * clamp(0.5 + (0.047 - q.y) / px, 0.0, 1.0);
  float base = clamp(0.5 + q.y / px + 1.0, 0.0, 1.0);
  lit = roof * clamp(1.0 - (roofTop - q.y) / (2.5 * px), 0.0, 1.0) * (0.65 + 0.35 * sign(q.x) * for_lx);
  wall = body * (1.0 - roof);
  // Window with a cross of muntins (left), a small attic window, the door (right) with light at its edge.
  vec2 w = q - vec2(-0.0085, 0.0105);
  float wm = clamp(0.5 + (0.0042 - abs(w.x)) / px, 0.0, 1.0) * clamp(0.5 + (0.0045 - abs(w.y)) / px, 0.0, 1.0);
  float muntH = clamp(1.0 - abs(w.y) / (0.6 * px), 0.0, 1.0);
  wm *= 1.0 - 0.85 * max(muntH, clamp(1.0 - abs(w.x) / (0.6 * px), 0.0, 1.0));
  vec2 at = q - vec2(0.0, 0.0285);
  float att = clamp(0.5 + (0.0026 - length(at)) / px, 0.0, 1.0);
  vec2 dq = q - vec2(0.0085, 0.0075);
  float door = clamp(0.5 + (0.0034 - abs(dq.x)) / px, 0.0, 1.0) * clamp(0.5 + (0.0075 - abs(dq.y)) / px, 0.0, 1.0);
  float crack = door * clamp(1.0 - abs(dq.x + 0.0026) / px, 0.0, 1.0);
  win = wm + att * 0.55 + crack * 0.6;
  return max(max(roof, body), chim) * base;
}

// The cabin's yard (q relative to the cabin's base centre, gq = the ground under p in the same
// frame): a woodpile of stacked log ends against the left wall, a split-rail fence running off to
// the left along the ground, and a lantern on a post by the door. Returns coverage; m = (log ends
// 0..1, lantern glass 0..1).
float for_yard(vec2 q, float gq, float px, out vec2 m) {
  m = vec2(0.0);
  // woodpile: rows of log ends, offset row to row
  vec2 wq = q - vec2(-0.0262, 0.0);
  float pile = clamp(0.5 + (0.0068 - abs(wq.x)) / px, 0.0, 1.0) * clamp(0.5 + (0.0105 - 0.25 * abs(wq.x) - q.y) / px, 0.0, 1.0) * step(-0.001, q.y);
  float row = floor(q.y / 0.0021);
  vec2 lc = vec2(fract(wq.x / 0.0024 + 0.5 * row) - 0.5, fract(q.y / 0.0021) - 0.5);
  m.x = pile * mix(0.55, smoothstep(0.5, 0.3, length(lc)), smoothstep(1.0 * px, 2.5 * px, 0.0012));
  // split-rail fence: posts every 0.014 along the ground, two rails
  float fx = q.x + 0.036;
  float fy = q.y - gq;
  float post = clamp(0.5 + (0.0006 + 0.2 * px - abs(fract(fx / 0.014 + 0.5) - 0.5) * 0.014) / px, 0.0, 1.0) * step(fy, 0.0105) * step(-0.002, fy);
  float rail = clamp(0.5 + (0.0005 + 0.2 * px - min(abs(fy - 0.0045), abs(fy - 0.0088))) / px, 0.0, 1.0);
  float fence = max(post, rail) * step(fx, 0.0) * step(-0.07, fx);
  // lantern on a post right of the door
  vec2 lq = q - vec2(0.0175, 0.0);
  float lpost = clamp(0.5 + (0.0005 + 0.2 * px - abs(lq.x)) / px, 0.0, 1.0) * step(lq.y, 0.016) * step(gq - 0.002, q.y);
  vec2 gl = (lq - vec2(0.0, 0.0172)) / vec2(0.0013, 0.0019);
  float glass = clamp(0.5 + (1.0 - length(gl)) * 0.0013 / px, 0.0, 1.0);
  m.y = glass;
  return max(max(pile, fence), max(lpost, glass));
}

// Where the path from the cabin door runs at depth dn below the door (cabin frame, world units):
// winding down the clearing toward the viewer. x = its centre, y = its half-width (widening as it nears).
vec2 for_pathAt(float dn) {
  return vec2(0.006 + 0.016 * sin(dn * 34.0 + 0.4) * smoothstep(0.0, 0.03, dn) + 0.15 * dn * dn, 0.0016 + 0.05 * dn);
}

// Thin wisp of chimney smoke rising from b and bending away with the wind.
float for_smoke(vec2 p, vec2 b) {
  float t = u_time;
  float s = p.y - b.y;
  if (s < 0.0 || s > 0.22) return 0.0;
  float cx = b.x + s * 0.12 + s * s * 3.2 + 0.006 * sin(s * 28.0 - t * 0.5) * smoothstep(0.0, 0.05, s);
  float w = 0.003 + s * 0.18;
  float dx = (p.x - cx) / w;
  float plume = exp(-dx * dx);
  if (plume < 0.01) return 0.0;
  float n = vnoise(vec2(dx * 1.1 + s * 5.0, s * 12.0 - t * 0.3));
  return plume * smoothstep(0.0, 0.01, s) * exp(-s / 0.06) * (0.3 + 1.0 * n * n);
}

// One arching fern frond: leaves root at angle a0 (radians above horizontal) toward dir (+1 right,
// -1 left) and curls over along a circular arc that turns by sweep radians over its length len;
// wid = widest half-width. Slanted, pointed pinnae taper toward the tip. Returns coverage.
float for_frond(vec2 p, vec2 root, float dir, float a0, float sweep, float len, float wid, float px) {
  float rad = len / sweep;
  vec2 rr = vec2(-dir * sin(a0), cos(a0));
  vec2 v = p - (root - rr * rad);
  float dr = length(v) - rad;
  if (abs(dr) > wid + 2.0 * px) return 0.0;
  float sa = atan(-dir * (rr.x * v.y - rr.y * v.x), dot(rr, v)) * rad;
  float u = sa / len;
  if (u < 0.0 || u > 1.0) return 0.0;
  float W = wid * sin(3.14159 * pow(u, 0.75)) * smoothstep(0.04, 0.22, u);
  float sp = len / 19.0;
  float adr = abs(dr);
  float b = fract((sa - adr * 0.55) / sp) - 0.5;
  float hw = 0.42 * max(1.0 - adr / max(W, 1e-4), 0.0);
  float pin = clamp(0.5 + (hw - abs(b)) * sp / (1.3 * px), 0.0, 1.0);
  float rach = clamp(0.5 + (0.0012 * (1.0 - 0.7 * u) + 0.25 * px - adr) / px, 0.0, 1.0);
  return max(pin, rach);
}

// Ground line of the foreground bank (depth 0.85) at world x.
float for_g5(float x) {
  float span = for_span();
  return 0.03 + 0.06 * pow(min(abs(x / span), 1.25), 1.55) + 0.05 * for_bump(x / span, 1.0, 0.3) + 0.016 * (for_n2(x * 3.1 + 67.0) - 0.5);
}

// The bank's own ground: its mossy top edge, with a few half-buried stones on it. Returns coverage;
// st returns the stones' coverage and sh their shading (lit top .. shaded foot).
float for_bankGround(vec2 p, float g, float px, out float st, out float sh) {
  float cov = for_below(p.y, g + 0.004 * sc_n1(p.x * 60.0) + 0.0025 * sc_n1(p.x * 190.0), px);
  float c = floor(p.x * 9.0);
  float h = hash11(c * 5.37 + 2.0);
  float x0 = (c + 0.3 + 0.4 * fract(h * 13.1)) / 9.0;
  vec2 e = (p - vec2(x0, g - 0.002)) / vec2(0.011 + 0.008 * fract(h * 7.3), 0.0075 + 0.004 * fract(h * 3.7));
  float r = length(e);
  float lump = 1.0 - 0.06 * sin(e.x * 5.0 + e.y * 3.0 + h * 20.0);
  st = clamp(0.5 + (lump - r) * 0.0075 / px, 0.0, 1.0) * step(0.72, h) * smoothstep(0.15, 0.35, abs(p.x) / (0.5 * sc_aspect()));
  sh = clamp(0.55 + 0.6 * e.y - 0.2 * e.x * for_lx, 0.0, 1.0);
  return max(cov, st);
}

// A fallen, mossy log lying along the bank, from off the left edge (A) to its sawn end at B, radius r.
// Returns coverage; m = (up: -1 underside .. 1 top, moss 0..1, sawn end 0..1, grain: bark furrows,
// growth rings and a crack on the end, bracket fungi on the side, 0 dark .. 1).
float for_log(vec2 p, vec2 A, vec2 B, float r, float px, out vec4 m, out float fun) {
  m = vec4(0.0);
  fun = 0.0;
  vec2 d = B - A;
  float L = length(d);
  vec2 u = d / L;
  vec2 v = p - A;
  float t = dot(v, u);
  float dn = u.x * v.y - u.y * v.x;
  if (t > L + 0.7 * r || abs(dn) > r * 1.3) return 0.0;
  float rr = r * (1.0 - 0.12 * t / L);
  float n = sc_n1(t * 34.0);
  // moss tufts roughen its top edge; the sawn end is an ellipse, seen a little from the side
  float tuft = 0.1 * r * smoothstep(0.2, 0.9, sin(t * 150.0) * sin(t * 61.0 + 1.0) + n - 0.5) * step(0.0, dn);
  float body = clamp(0.5 + (rr + tuft - abs(dn)) / px, 0.0, 1.0) * clamp(0.5 + (L - t) / px, 0.0, 1.0);
  vec2 e = vec2((t - L) / (0.5 * rr), dn / rr);
  float re = length(e);
  float face = clamp(0.5 + (1.0 - re) * 0.5 * rr / px, 0.0, 1.0);
  float ny = clamp(dn / rr, -1.0, 1.0);
  float moss = smoothstep(0.15, 0.55, ny + 0.5 * (n - 0.5) + 0.25 * sin(t * 9.0 + 4.0));
  // bark furrows run along the log, broken along its length (they fade before they turn to grain)
  float fv = smoothstep(1.5 * px, 4.0 * px, rr / 6.0) * (1.0 - smoothstep(0.7, 0.95, abs(ny)));
  float bk = abs(fract(ny * (1.7 + 0.5 * ny * ny) + 0.8 * n) - 0.5);
  float gr = 1.0 - 0.6 * smoothstep(0.36, 0.48, bk) * fv;
  // growth rings, a dark heart and a crack on the sawn end
  float rv = smoothstep(1.5 * px, 3.0 * px, 0.5 * rr / 4.5);
  float ring = 1.0 - 0.35 * smoothstep(0.3, 0.48, abs(fract(re * 4.5 + 0.12 * sin(e.y * 4.0 + e.x * 3.0)) - 0.5)) * rv;
  ring *= 1.0 - 0.45 * smoothstep(0.85, 1.0, re) - 0.3 * smoothstep(0.25, 0.0, re);
  ring *= 1.0 - 0.6 * clamp(1.0 - abs(e.x * 0.8 + e.y * 0.6) * 0.5 * rr / px, 0.0, 1.0) * step(0.0, e.x * 0.6 - e.y * 0.8) * step(re, 0.95);
  // three bracket fungi stepping along its side
  vec2 f = vec2(t - L * 0.62, dn + 0.25 * rr);
  float fx = f.x - 0.022 * floor(f.x / 0.022 + 0.5);
  float fi = floor(f.x / 0.022 + 0.5);
  vec2 fq = vec2(fx, f.y - 0.004 * fi) / vec2(0.0075 - 0.0012 * abs(fi), 0.0034);
  fun = clamp(0.5 + (1.0 - length(fq)) * 0.0034 / px, 0.0, 1.0) * step(fq.y, 0.0) * step(abs(fi), 1.0) * body;
  m = vec4(ny, moss * (1.0 - face), face, mix(gr, ring, face));
  return max(body, face);
}

// A small group of fly agarics (red caps flecked white, on pale stems with a ring) at b. Returns
// coverage; cap returns the cap coverage, fl its white flecks, sh the cap's shading.
float for_shroom(vec2 p, vec2 b, float h, float rc, float px, out float cap, out float fl, out float sh) {
  vec2 q = p - b;
  float stem = clamp(0.5 + (0.13 * rc * (1.0 + 0.4 * smoothstep(0.3 * h, 0.0, q.y)) - abs(q.x)) / px, 0.0, 1.0) * step(0.0, q.y) * step(q.y, h);
  float skirt = clamp(0.5 + (0.26 * rc - abs(q.x)) / px, 0.0, 1.0) * clamp(0.5 + (0.08 * rc - abs(q.y - 0.8 * h)) / px, 0.0, 1.0);
  vec2 c = (q - vec2(0.0, h)) / vec2(rc, 0.72 * rc);
  float cr = length(c);
  cap = clamp(0.5 + (1.0 - cr) * 0.72 * rc / px, 0.0, 1.0) * clamp(0.5 + (c.y + 0.12) * 0.72 * rc / px, 0.0, 1.0);
  vec2 fc = c * vec2(2.4, 2.0) + vec2(0.3, 0.1);
  fl = smoothstep(0.26, 0.16, length(fract(fc) - 0.5)) * step(0.18, c.y) * smoothstep(3.0 * px, 6.0 * px, rc) * cap;
  sh = clamp(0.4 + 0.7 * c.y - 0.25 * c.x * for_lx, 0.0, 1.0);
  return max(max(stem, skirt), cap);
}

// Wildflowers along the bank, one plant per cell (fewer toward the centre, so the controls stay
// clear): ox-eye daisies, harebells nodding from arched stems, and buttercups. Returns the stem
// coverage; hd returns the flower head's coverage and fc its colour.
float for_flower(vec2 p, float g, float px, out float hd, out vec3 fc) {
  hd = 0.0;
  fc = vec3(0.0);
  float c = floor(p.x * 26.0);
  float h1 = hash11(c * 7.77 + 3.1);
  float h2 = fract(h1 * 41.3 + 0.17);
  float h3 = fract(h1 * 17.9 + 0.71);
  float side = smoothstep(0.14, 0.45, abs(p.x) / (0.5 * sc_aspect()));
  if (h1 > 0.15 + 0.6 * side || p.y > g + 0.06) return 0.0;
  float x0 = (c + 0.5 + (h2 - 0.5) * 0.3) / 26.0;
  float hgt = 0.016 + 0.03 * h3 * h3;
  float kind = floor(h2 * 3.0);
  float lean = (h3 - 0.5) * 0.008 + 0.0018 * sin(u_time * 0.7 + c * 1.9);
  float s = (p.y - g) / hgt;
  // harebell stems arch over at the top
  float arch = step(0.5, kind) * step(kind, 1.5);
  float sx = x0 + lean * s * s + arch * 0.006 * smoothstep(0.6, 1.0, s);
  float stem = clamp(0.5 + (0.00045 + 0.3 * px - abs(p.x - sx)) / px, 0.0, 1.0) * step(0.0, s) * step(s, 1.0);
  // One head shape for every kind (no branching): an ellipse (radii R; the harebell's hangs below
  // the arch's tip, flaring toward its mouth), cut into rays for a daisy.
  float isD = step(kind, 0.5);
  float isY = step(1.5, kind);
  vec2 R = mix(mix(vec2(0.0024, 0.0036), vec2(0.0032, 0.0026), isY), vec2(0.0058, 0.0034), isD);
  vec2 q = p - vec2(x0 + lean + arch * 0.007, g + hgt - arch * 0.0034);
  vec2 e = q / R;
  e.x /= 1.0 + 0.5 * arch * clamp(-e.y, 0.0, 1.0);
  float ray = 1.0 - 0.3 * isD * abs(sin(atan(e.y, e.x) * 7.0 + h1 * 9.0));
  hd = clamp(0.5 + (ray - length(e)) * R.y / px, 0.0, 1.0);
  float disc = clamp(0.5 + (0.36 - length(e - vec2(0.0, 0.12))) * R.y / px, 0.0, 1.0) * isD;
  fc = mix(mix(vec3(0.42, 0.42, 0.95) * (0.9 - 0.25 * e.y), vec3(1.0, 0.82, 0.12) * (0.9 + 0.35 * smoothstep(0.4, 0.0, length(e - vec2(-0.3, 0.3)))), isY),
           mix(vec3(0.95, 0.95, 0.9), vec3(0.98, 0.72, 0.12), disc), isD);
  return stem;
}

// The birch framing the left edge (p in its world coords, x0 = its foot): a pale trunk curving gently
// up out of the frame, banded with dark lenticels and a few black chevron scars, rough and dark at
// its foot, with a broken branch stub at sb. Returns coverage; b = (across the trunk -1 .. 1, dark
// bark marks 0..1, the stub 0..1).
float for_birch(vec2 p, float x0, float w0, vec2 sb, float px, out vec3 b) {
  b = vec3(0.0);
  float y = p.y;
  float xc = x0 + 0.01 * sin(y * 2.1 + 0.4) + 0.012 * y;
  float hw = w0 * (1.1 - 0.35 * y + 0.6 * exp(-(y + 0.02) * 16.0));
  float dx = p.x - xc;
  float u = dx / hw;
  float cov = clamp(0.5 + (hw - abs(dx)) / px, 0.0, 1.0);
  // broken branch stub, angled up and out
  vec2 sq = p - sb;
  float sd = abs(sq.y - 0.35 * sq.x) - 0.0034 * (1.0 - 0.5 * clamp(sq.x / 0.03, 0.0, 1.0));
  float stub = clamp(0.5 - sd / px, 0.0, 1.0) * step(0.0, sq.x) * clamp(0.5 + (0.03 - sq.x) / px, 0.0, 1.0);
  if (cov + stub <= 0.0) return 0.0;
  // lenticels: short dark dashes, one band every few millimetres of trunk
  float k = floor(y / 0.0045);
  float h = hash11(k * 3.13 + floor(x0 * 9.0));
  float h2 = fract(h * 23.7);
  float uc = (h2 - 0.5) * 1.1;
  float th = 0.0006 + 0.0007 * fract(h * 7.1);
  // (they gather in bands up the trunk, with clean white stretches between)
  float dash = clamp(0.5 + (th - abs(y - (k + 0.5) * 0.0045)) / px, 0.0, 1.0)
             * clamp(0.5 + ((0.12 + 0.45 * fract(h * 3.3)) - abs(u - uc)) * hw / px, 0.0, 1.0) * step(0.35 + 0.6 * sc_n1(y * 9.0 + x0), h);
  // black chevron scars where old branches fell
  float ks = floor(y / 0.12);
  float hs = hash11(ks * 7.7 + 1.3);
  float ys = (ks + 0.3 + 0.4 * hs) * 0.12;
  float xs = (fract(hs * 5.1) - 0.5) * hw;
  float scar = clamp(0.5 + (0.0032 * (1.0 - 0.6 * abs(u)) - abs(y - ys + 0.5 * abs(dx - xs) - 0.004)) / px, 0.0, 1.0) * step(abs(dx - xs), 0.7 * hw);
  // rough, dark, fissured bark at the foot
  float foot = smoothstep(0.13, 0.03, y + 0.02 * sin(u * 9.0 + y * 40.0));
  b = vec3(clamp(u, -1.0, 1.0), max(max(dash, scar) * smoothstep(1.0 * px, 2.5 * px, th + 0.002), foot * (0.6 + 0.4 * step(0.5, fract(u * 3.0 + y * 6.0)))), stub * (1.0 - cov));
  return max(cov, stub);
}

// Weeping twigs of the birch's crown hanging into the top-left corner (xr = distance from the
// frame's left edge, ext = how far the crown reaches): thin twigs, longest near the corner, swaying
// gently, set with small alternate leaves. Returns coverage; lf returns the leaves' share.
float for_twigs(vec2 p, float xr, float ext, float px, out float lf) {
  lf = 0.0;
  float cw = 0.011;
  float c0 = floor(xr / cw);
  float cov = 0.0;
  for (int k = 0; k < 2; k++) {
    float c = c0 - float(k);
    float h = hash11(c * 3.71 + 9.0);
    float tx = (c + 0.5 + (h - 0.5) * 0.6) * cw;
    float len = max(ext - tx, 0.0) * (0.75 + 0.5 * fract(h * 7.3));
    float s = (1.02 - p.y) / max(len, 1e-3);
    float dx = xr - tx - 0.008 * s - 0.005 * s * s * sin(u_time * 0.45 + c * 0.7);
    float tw = clamp(0.5 + (0.0005 + 0.25 * px - abs(dx)) / px, 0.0, 1.0) * step(s, 1.0);
    // alternate leaves along the twig, angled down and out
    float ly = (1.02 - p.y) / 0.0085 + h;
    float sd = 2.0 * step(0.5, fract(floor(ly) * 0.5)) - 1.0;
    vec2 lq = vec2(dx - sd * 0.0026, (fract(ly) - 0.5) * 0.0085);
    lq = vec2(lq.x * 0.8 - sd * lq.y * 0.6, lq.y * 0.8 + sd * lq.x * 0.6);
    float leaf = clamp(0.5 + (1.0 - length(lq / vec2(0.0021, 0.0034))) * 0.0021 / px, 0.0, 1.0) * step(s, 1.03) * step(0.04, s) * step(0.004, len);
    cov = max(cov, max(tw, leaf));
    lf = max(lf, leaf);
  }
  return cov;
}

// A tawny owl perched at f (its feet), seen at night: body, head with ear tufts that now and then
// turns, two small eyes catching the light. Returns coverage; eye returns the eyes.
float for_owl(vec2 p, vec2 f, float px, out float eye) {
  eye = 0.0;
  vec2 q = p - f;
  if (abs(q.x) > 0.02 || q.y < -0.004 || q.y > 0.036) return 0.0;
  float turn = 0.0025 * smoothstep(0.6, 0.9, sin(u_time * 0.13));
  float body = (length((q - vec2(0.0, 0.011)) / vec2(0.0085, 0.0115)) - 1.0) * 0.0085;
  float head = (length((q - vec2(turn * 0.4, 0.0245)) / vec2(0.0072, 0.0062)) - 1.0) * 0.0062;
  vec2 et = vec2(abs(q.x - turn * 0.4) - 0.0046, q.y - 0.0285);
  float tuft = max(abs(et.x + 0.3 * et.y) - 0.0014 * (1.0 - et.y / 0.0045), -et.y);
  float tail = (length((q - vec2(0.0, -0.001)) / vec2(0.0035, 0.004)) - 1.0) * 0.0035;
  float d = min(min(body, head), min(tuft, tail));
  vec2 ee = vec2(abs(q.x - turn) - 0.0026, q.y - 0.0245);
  eye = clamp(0.5 + (0.0011 - length(ee)) / px, 0.0, 1.0);
  return clamp(0.5 - d / px, 0.0, 1.0);
}

// Ferns, grass and fireweed along the very bottom (coverage above the ground line g).
// fw returns the fireweed blossoms (magenta racemes on tall stems, only toward the sides).
float for_brush(vec2 p, float g, float px, out float fw) {
  float t = u_time;
  float cov = 0.0;
  // One fern clump per cell, smaller toward the centre so the controls stay clear.
  float dens = 4.0;
  float c = floor(p.x * dens);
  float r1 = hash11(c * 3.17 + 41.0);
  float r2 = hash11(c * 5.91 + 7.0);
  float cx = (c + 0.5 + (r1 - 0.5) * 0.14) / dens;
  float sz = (0.85 + 0.25 * r2) * mix(0.5, 1.0, smoothstep(0.2, 0.7, abs(cx) / (0.5 * sc_aspect())));
  float L = 0.125 * sz;
  float wd = 0.015 * sz;
  vec2 root = vec2(cx, g - 0.003);
  float sw = 0.03 * sin(t * 0.4 + c * 2.3);
  // Five fronds: two pairs arching left and right and a younger one rising in the middle (one loop
  // body, so the frond code is compiled once).
  for (int k = 0; k < 5; k++) {
    float fk = float(k);
    vec4 oh = step(abs(fk - vec4(0.0, 1.0, 2.0, 3.0)), vec4(0.5));
    float last = step(3.5, fk);
    float dir = mix(1.0 - 2.0 * (oh.y + oh.w), r1 > 0.5 ? 1.0 : -1.0, last);
    float a0 = dot(oh, vec4(0.95 + sw, 1.0 - sw, 1.3 + sw, 1.35 - sw)) + last * (1.55 + sw * 0.5);
    float swp = dot(oh, vec4(2.1, 2.0, 1.7, 1.6)) + last * 1.1;
    vec2 lw = vec2(dot(oh, vec4(1.0, 0.95, 0.8, 0.75)), dot(oh, vec4(1.0, 1.0, 0.95, 0.95))) + last * vec2(0.55, 0.8);
    cov = max(cov, for_frond(p, root, dir, a0, swp, L * lw.x, wd * lw.y, px));
  }
  // Grass blades between the clumps.
  float gd = 64.0;
  float gc = floor(p.x * gd);
  for (int k = 0; k < 2; k++) {
    float cc = gc + float(k) - (fract(p.x * gd) < 0.5 ? 1.0 : 0.0);
    float q1 = hash11(cc * 1.93 + 3.0);
    float q2 = hash11(cc * 8.27 + 1.0);
    float hb = 0.008 + 0.03 * q1 * q1 * q1;
    float s = clamp((p.y - g) / hb, 0.0, 1.0);
    float lean = (q2 - 0.5) * 0.022 + 0.003 * sin(t * 0.5 + cc);
    float bx = (cc + 0.5 + (q2 - 0.5) * 0.8) / gd + lean * s * s;
    float wb = 0.0024 * (1.0 - s) + 0.2 * px;
    cov = max(cov, clamp(0.5 + (wb - abs(p.x - bx)) / px, 0.0, 1.0) * step(p.y, g + hb));
  }
  // Fireweed: a stem swaying a little at the top, the raceme of florets over its upper half
  // (widest low, tapering to buds at the tip).
  float fc = floor(p.x * 13.0);
  float f1 = hash11(fc * 4.13 + 9.0);
  float fh = (0.045 + 0.035 * fract(f1 * 13.7)) * step(0.4, f1) * smoothstep(0.34, 0.5, abs(p.x) / (0.5 * sc_aspect()));
  float sf = (p.y - g) / max(fh, 1e-4);
  float dxf = p.x - (fc + 0.2 + 0.6 * fract(f1 * 7.1)) / 13.0 - 0.004 * sin(t * 0.6 + fc * 1.3) * sf * sf;
  float stem = clamp(0.5 + (0.0007 + 0.3 * px - abs(dxf)) / px, 0.0, 1.0) * step(0.0, sf) * step(sf, 1.0);
  float bw = 0.0042 * smoothstep(1.02, 0.72, sf) * smoothstep(0.44, 0.6, sf) * (0.75 + 0.25 * step(0.4, fract(sf * 19.0 + step(0.0, dxf) * 0.5)));
  fw = clamp(0.5 + (bw - abs(dxf)) / px, 0.0, 1.0) * step(0.001, bw);
  return max(max(cov, stem), fw);
}

// Distance to the segment a-b.
float for_seg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}

// A deer at the clearing's edge (q relative to its hooves, world units), facing the cabin; now and
// then it lowers its head to graze. Returns coverage.
float for_deer(vec2 q, float px) {
  if (abs(q.x) > 0.02 || q.y < -0.003 || q.y > 0.024) return 0.0;
  float gz = smoothstep(-0.3, 0.3, sin(u_time * 0.19));
  vec2 hd = mix(vec2(-0.0098, 0.0172), vec2(-0.0108, 0.0028), gz);
  float d = (length((q - vec2(0.0, 0.0098)) / vec2(0.0072, 0.0033)) - 1.0) * 0.0033;
  d = min(d, for_seg(q, vec2(-0.0056, 0.0108), hd) - 0.0014);
  d = min(d, length((q - hd - vec2(-0.0011, -0.0004) * (1.0 - 2.0 * gz)) * vec2(0.65, 1.0)) - 0.0012);
  d = min(d, for_seg(q, hd + vec2(0.0004, 0.0006), hd + vec2(0.0016, 0.0026 - 0.004 * gz)) - 0.0004);
  d = min(d, min(for_seg(q, vec2(-0.0052, 0.008), vec2(-0.0058 + 0.0006 * gz, 0.0)), for_seg(q, vec2(-0.0036, 0.008), vec2(-0.003, 0.0))) - 0.00055);
  d = min(d, min(for_seg(q, vec2(0.0046, 0.008), vec2(0.0052, 0.0)), for_seg(q, vec2(0.006, 0.0085), vec2(0.0068, 0.0))) - 0.00055);
  d = min(d, for_seg(q, vec2(0.0068, 0.0112), vec2(0.0078, 0.0098)) - 0.0007);
  return clamp(0.5 - d / px, 0.0, 1.0);
}

// One bough of the big spruce at height yk: dips from the trunk and lifts a little at the tip. Its
// edges are serrated with needle clusters leaning out toward the tip (deep below, shallow on top).
// up returns the distance (px) to the upper edge; tex the needle shading (lit toward the top of the
// bough, streaked by slanting needle strokes, varied per clump).
float for_bough(float ax, float y, float yk, float len, float th, float seed, float px, out float up, out float tex) {
  up = 1e3;
  tex = 0.0;
  float u = ax / len;
  if (u > 1.0) return 0.0;
  float yc = yk - len * (0.34 * u - 0.3 * u * u);
  float dy = y - yc;
  float taper = sqrt(1.0 - u);
  // Two or three drooping needle clumps along the bough (scalloped underside) ...
  float cf = fract(u * 2.4 + fract(seed * 0.37)) * 2.0 - 1.0;
  float clump = 1.0 - cf * cf;
  float dcl = 4.8 * abs(cf) / len;
  // ... serrated by needle teeth that lean out toward the tip.
  float F = 95.0 + 40.0 * fract(seed * 0.71);
  float tx = ax * F + seed * 3.7;
  float f = fract(tx);
  float tr = 0.35 + 0.65 * hash11(floor(tx) * 3.1 + seed * 13.0);
  float tooth = f < 0.75 ? f / 0.75 : (1.0 - f) / 0.25;
  float dt = (f < 0.75 ? 1.0 / 0.75 : 1.0 / 0.25) * F;
  float lo0 = th * taper * (0.35 + 0.65 * taper);
  float hi0 = th * 0.3 * taper;
  // A finer fringe of needles between the teeth.
  float f2 = fract(tx * 2.3 + 0.5);
  float fine = f2 < 0.7 ? f2 / 0.7 : (1.0 - f2) / 0.3;
  float dt2 = (f2 < 0.7 ? 1.0 / 0.7 : 1.0 / 0.3) * F * 2.3;
  float lo = lo0 * (0.4 + 0.3 * clump + 0.2 * tooth * tr + 0.1 * fine);
  float hi = hi0 * (0.6 + 0.2 * clump + 0.2 * tooth);
  float sLo = lo0 * (0.2 * tr * dt + 0.1 * dt2 + 0.3 * dcl) + 0.3;
  float sHi = hi0 * (0.2 * dt + 0.2 * dcl) + 0.3;
  float gLo = sqrt(1.0 + sLo * sLo);
  float gHi = sqrt(1.0 + sHi * sHi);
  up = (hi - dy) / (gHi * px);
  float v = clamp((dy + lo) / max(lo + hi, 1e-5), 0.0, 1.0);
  float sk = fract(tx * 2.3 - dy * F * 1.3);
  tex = v * v * (0.45 + 0.55 * clump * tr) * (0.65 + 0.35 * smoothstep(0.0, 0.45, sk) * smoothstep(1.0, 0.55, sk));
  return dy < 0.0 ? clamp(0.5 + (lo + dy) / (gLo * px), 0.0, 1.0) : clamp(0.5 + up, 0.0, 1.0);
}

// Tall foreground spruce: tapering trunk (scaly bark plates between its furrows) and alternating
// boughs, the upper ones hung with cones. rim returns the lit upper edges, tex the needle (or bark)
// shading of what is visible, cb2 = (cones, bare trunk) coverage.
float for_bigPine(vec2 p, float x0, float yb, float yt, float wmax, float seed, out float rim, out float tex, out vec2 cb2) {
  rim = 0.0;
  tex = 0.0;
  cb2 = vec2(0.0);
  float hgt = yt - yb;
  float s = (p.y - yb) / hgt;
  if (s > 1.03) return 0.0;
  float sc = clamp(s, 0.0, 1.0);
  float t = u_time;
  float sway = (sin(t * 0.31 + seed) * 0.6 + sin(t * 0.53 + 1.3 + seed) * 0.4) * 0.004 * sc * sc;
  float dx = p.x - x0 - sway;
  float ax = abs(dx);
  if (ax > wmax * 1.05) return 0.0;
  float px = 1.0 / u_res.y;
  float side = step(0.0, dx);
  float tw = wmax * 0.045 * (1.0 - 0.9 * sc) + 0.4 * px;
  float trunk = clamp(0.5 + (tw - ax) / px, 0.0, 1.0) * step(s, 1.0);
  // Dense tiered spire at the crown, ending in the leader.
  float srim;
  float spire = s > 0.68 ? for_tree(p, x0 + sway, yb + 0.71 * hgt, 0.3 * hgt, wmax * 0.2, 8.0, srim) : 0.0;
  float cov = max(trunk, spire);
  // bark: vertical furrows broken into scaly plates, the side toward the key light lighter
  float bu = dx / tw;
  float bcol = bu * 1.6 + 0.25 * sin(p.y * 95.0 + seed);
  float plate = abs(fract(bcol) - 0.5);
  float brow = abs(fract(p.y / 0.011 + 0.5 * floor(bcol)) - 0.5);
  float bv = smoothstep(1.5 * px, 4.0 * px, tw * 0.6);
  float bark = mix(0.55, (0.75 - 0.3 * bu * for_lx) * (1.0 - 0.55 * smoothstep(0.34, 0.5, plate) - 0.4 * smoothstep(0.42, 0.5, brow)), bv);
  tex = bark * trunk + spire * (0.3 + srim);
  float cone = 0.0;
  float cb = 0.0;
  float sp = wmax * 0.2;
  float k0 = floor((p.y - yb) / sp - side * 0.5);
  for (int j = 0; j < 3; j++) {
    float k = k0 + float(j);
    float yk = yb + (k + side * 0.5) * sp;
    float sk = (yk - yb) / hgt;
    if (sk > 0.03 && sk < 0.985) {
      float r1 = hash11(k * 3.71 + side * 17.0 + seed * 5.0);
      float r2 = fract(r1 * 23.1 + 0.4);
      float len = wmax * pow(1.0 - sk, 0.85) * (0.5 + 0.6 * r2) + 0.006;
      float th = sp * (0.95 + 0.35 * r1) * (0.55 + 0.45 * smoothstep(0.99, 0.8, sk));
      float bob = 0.0012 * sin(t * 0.7 + k * 1.7 + seed) * sk;
      float up;
      float bt;
      float c = for_bough(ax, p.y, yk + bob, len, th, k * 1.3 + side * 3.0 + seed, px, up, bt);
      float r = c * (clamp(1.0 - up / 2.5, 0.0, 1.0) + 0.12 * exp(-up / 9.0)) * (1.0 - trunk) * mix(1.0, smoothstep(0.35, 0.95, ax / len), for_gw);
      rim = max(rim * (1.0 - c), r);
      tex = mix(tex, bt, c * (1.0 - spire));
      cb = max(cb, c);
      // cones hang under the tips of the upper boughs
      vec2 cq = (vec2(ax, p.y) - vec2(len * (0.55 + 0.3 * r2), yk + bob - th * 0.4)) / vec2(0.0024, 0.0056);
      float cn = clamp(0.5 + (1.0 - length(cq)) * 0.0024 / px, 0.0, 1.0) * step(0.5, sk) * step(0.62, r1) * (1.0 - spire);
      cone = max(cone * (1.0 - c), cn);
      cb = max(cb, cn);
    }
  }
  rim = max(rim * (1.0 - spire), srim * 1.4 * (1.0 - cb));
  float sg = for_lx < 0.0 ? 1.0 : -1.0;
  rim += trunk * (1.0 - spire) * (1.0 - cb) * clamp(1.0 - (sg * dx + tw) / (2.0 * px), 0.0, 1.0) * 0.3;
  cov = max(cov, cb);
  cb2 = vec2(cone, trunk * (1.0 - spire) * (1.0 - cb));
  // rims all round by moonlight / high sun; only the sun-facing boughs catch a low sun
  float fsd = (2.0 * side - 1.0) * for_lx;
  rim *= mix(0.65 + 0.35 * fsd, 1.4 * step(0.0, fsd), for_gw * (1.0 - for_kf));
  return cov;
}

vec3 scene_forest(vec2 uv, vec3 sky) {
  float asp = sc_aspect();
  float px = 1.0 / u_res.y;
  float span = for_span();
  float energy = clamp(u_energy, 0.0, 1.0);
  float t = u_time;

  // Time of day, computed once: daylight, sunrise / sunset warmth, which light is the key
  // (hs: 0 the moon .. 1 the sun), the key colour, and the real sky just above the horizon.
  float dw = clamp(u_day, 0.0, 1.0);
  float gw = clamp(u_golden, 0.0, 1.0);
  float hw = clamp(dw + gw, 0.0, 1.0);
  float hs = smoothstep(0.0, 0.35, dw + gw);
  float nv = sc_nightVis();
  float lamps = sc_lights();
  vec3 K = sc_keyColor();
  vec3 H = for_skyAt(vec2(uv.x, 0.3));
  for_dw = dw;
  for_hw = hw;
  for_lx = mix(-1.0, clamp((u_sun.x - 0.5) * 5.0, -1.0, 1.0), hs);
  for_kf = smoothstep(0.02, 0.55, u_sunElev);
  for_gq = smoothstep(0.2, 0.55, gw) * (1.0 - 0.5 * for_kf);
  // Valley mist: thick at sunrise, burning off toward midday; a warm haze lingers at dusk.
  float fa = mix(1.0, mix(0.24, 1.05, u_dawn * (1.0 - smoothstep(0.12, 0.7, u_sunElev))) + 0.5 * gw, hw);

  // Palette (theme uniforms at night so focus / break / idle all work; sunlit materials by day).
  vec3 acc = mix(u_a0, u_a2, 0.5);
  vec3 base = mix(u_c1, u_c2, 0.5);
  vec3 moonTint = mix(vec3(0.84, 0.91, 1.0), u_a1, 0.1);
  vec3 hz = base * 0.55 + acc * 0.045;
  hz = mix(hz, vec3(sc_luma(hz)), 0.25) * (0.78 + 0.3 * energy);
  vec3 dark = u_c0 * 0.32 + base * 0.065;
  vec3 warm = vec3(1.0, 0.62, 0.3);
  for_dkN = dark;
  for_hzN = hz;
  // Distant ridges read cooler and paler through the moonlit air.
  for_hzF = mix(hz, vec3(sc_luma(hz)) * vec3(0.85, 1.0, 1.12), 0.35) + moonTint * 0.012;
  // Daylight foliage (lightly theme-tinted conifer green): deep blue-green in shade and a muted,
  // warm olive where it faces the sun by day. Around sunrise / sunset the shade turns cool violet
  // (blue-lavender at dawn) and only the sun-facing crowns and rims glow orange-gold (rose-peach at dawn).
  vec3 alb = mix(vec3(0.13, 0.2, 0.09), base * 1.2 + acc * 0.05, 0.1);
  float sunUp = smoothstep(-0.04, 0.1, u_sunElev);
  // Soft cloud shadows drifting over the hills by day.
  vec2 pc = sc_world(uv, 0.3);
  float cs = 1.0 - 0.45 * dw * smoothstep(0.45, 0.72, vnoise(vec2(pc.x * 2.6 - t * 0.011, pc.y * 7.0 + 3.0))) * step(uv.y, 0.6);
  // (gp: the sunrise / sunset colouring takes over quickly near the horizon, so a mid-morning sun
  // still reads as warm-tinted green rather than khaki)
  float gp = smoothstep(0.25, 0.85, gw);
  for_sh = mix(alb * vec3(0.3, 0.42, 0.85), mix(vec3(0.075, 0.05, 0.12), vec3(0.06, 0.065, 0.15), u_dawn), gp);
  for_li = mix(alb * mix(vec3(1.9, 1.55, 0.88), vec3(2.3, 1.45, 0.62), smoothstep(0.0, 0.5, gw)), mix(vec3(1.05, 0.46, 0.15), vec3(1.0, 0.58, 0.45), u_dawn), gp) * sunUp * cs;
  for_amb = mix(sc_ambient(), mix(vec3(0.42, 0.28, 0.42), vec3(0.34, 0.34, 0.56), u_dawn), gw * 0.7);
  for_key = K * sunUp * cs;
  for_gw = gw;
  // Aerial perspective. Far air is the real sky just above the horizon, glowing toward the sun at
  // sunrise / sunset; the mid-distance air is cooler and deeper (shadowed valleys), mauve at dusk and
  // lavender at dawn.
  // (H2: the sky right behind the far crests, so distant ridges settle just under it, never paler)
  vec3 H2 = for_skyAt(vec2(uv.x, 0.47));
  float hl = sc_luma(H);
  float h2l = sc_luma(H2);
  float sx = exp(-abs(uv.x - u_sun.x) * 2.2) * gw * hs;
  // (Ks: a low sun's glow in the air, a deeper gold than its key light)
  vec3 Ks = K * mix(vec3(1.0), vec3(1.1, 0.76, 0.5), gw);
  for_hzD = H2 * 0.9 + (H2 - h2l) * 0.5 * gw + Ks * sx * 0.3;
  for_hzC = mix(H2 * 0.68, h2l * mix(vec3(0.82, 0.6, 1.1), vec3(0.68, 0.74, 1.25), u_dawn) * 0.75, gw) + Ks * sx * 0.08;

  // Moon high on the left; soft rays fan from the key light (the moon at night, the sun by day).
  vec2 pm = sc_world(uv, 0.05);
  vec2 mc = vec2(-0.33 * asp, 0.79 + 0.05 * (1.0 - smoothstep(0.6, 1.2, asp)));
  vec2 dm = pm - mc;
  float md = length(dm);
  float ml = exp(-md * 1.7) * nv;
  vec2 sunW = vec2((u_sun.x - 0.5) * asp, u_sun.y);
  vec2 dr = pm - (hs > 0.5 ? sunW : mc);
  float mr = length(dr);
  float ang = atan(dr.y, dr.x);
  float ray = 0.6 * sc_n1(ang * 7.0 + t * 0.02) + 0.4 * sc_n1(ang * 17.0 + 7.0 - t * 0.03);
  float amp = (2.0 * hs - 1.0) * (2.0 * hs - 1.0) * mix(1.0, 0.3 + 1.1 * gw, hs);
  // down from the moon at night; by day fanning sideways from a low sun, steeper as it climbs
  float rs = -dr.y / max(mr, 1e-3);
  ray = smoothstep(0.35, 0.9, ray) * mix(smoothstep(0.05, 0.45, rs), smoothstep(-0.3, 0.05, rs) * smoothstep(mix(0.8, 1.6, for_kf), mix(0.4, 1.2, for_kf), rs), hs)
      * smoothstep(0.03, 0.25, mr) * exp(-mr * mix(1.1, 0.8, hs)) * amp;
  // Sunlight glowing through the mist around a low sun.
  vec3 sg = Ks * exp(-length(pm - sunW) * 2.2) * hs * (0.1 + 0.6 * gw);
  // Mist: moonlit silver at night, sky-white by day; around sunrise / sunset it glows warm gold
  // toward the sun and turns lavender (dawn) or rose (dusk) away from it, a little richer than the
  // sky it is lit by.
  vec3 fogG = mix(hl * mix(vec3(1.1, 0.78, 1.02), vec3(1.0, 0.84, 1.15), u_dawn) * 1.4, Ks * 0.95 + H * 0.45, min(sx * 1.6, 1.0));
  fogG = max(mix(vec3(sc_luma(fogG)), fogG, 1.3), 0.0);
  vec3 fogCol = mix(mix(hz * 1.75, vec3(sc_luma(hz * 1.75)) * vec3(0.88, 1.0, 1.08), 0.3) + moonTint * (0.025 + ml * 0.13),
                    mix(H * 0.85 + K * 0.2, fogG, gw * 0.9), hw);
  // (a low sun's rim is a deeper, more saturated gold than its key light)
  vec3 rimCol = mix(hz * 0.8 + acc * 0.05 + moonTint * (0.03 + ml * 0.16), K * (0.16 + 0.6 * gw) * mix(vec3(1.0), vec3(1.15, 0.8, 0.5), for_gq), hw);
  // (mist down among the trees lies in their shade: dimmer and cooler than the open valley fog)
  for_mc = mix(fogCol, for_hzC * 1.3, 0.5 * hw);
  float fb = min(fa, 1.15);
  for_mz = clamp(mix(0.42, 0.1 + 0.55 * gw, hw) * fb, 0.0, 1.0);

  vec3 col = sky;
  float mist = smoothstep(0.62, 0.3, uv.y);
  col = mix(col, mix(hz * 1.3 + moonTint * (0.02 + ml * 0.07), H * 1.05 + K * (0.04 + 0.25 * sx), hw), mist * mix(0.6, 0.3, hw) * fa);
  // (strongest through the morning mist)
  ray *= 1.0 + 1.2 * u_dawn * gw * hs;
  col += mix(moonTint, K * 0.6, hs) * ray * (0.022 + 0.07 * mist) * (1.0 + 2.5 * gw * hs);
  col = for_moon(col, dm, md, moonTint, px, nv);

  // Birds by day: a small flock crossing now and then and a hawk circling over the left woods.
  float bv = smoothstep(0.1, 0.5, dw + 0.5 * gw);
  if (bv > 0.0 && uv.y > 0.55) {
    vec2 pb = sc_world(uv, 0.1);
    float ph = fract(t / 140.0 + 0.8);
    vec2 fc = vec2((ph * 1.9 - 0.62) * asp, 0.74 + 0.02 * sin(t * 0.21));
    float bc = 0.0;
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      vec2 o = vec2(-0.034 * fi + 0.012 * sin(fi * 2.7), 0.013 * sin(fi * 1.9 + 0.5) + 0.002 * sin(t * 0.8 + fi));
      bc = max(bc, for_bird(pb, fc + o, 0.0062 - 0.0006 * fi, t * (6.5 + fi * 0.9) + fi * 1.7, px));
    }
    float ha = t * 0.33;
    vec2 hc = vec2(-0.26 * asp + 0.05 * cos(ha), 0.69 + 0.016 * sin(ha));
    bc = max(bc * step(ph, 0.63), for_bird(pb, hc, 0.017, 0.35 + 0.12 * sin(ha * 2.0), px));
    col = mix(col, vec3(0.04, 0.045, 0.06) + H * 0.2, bc * bv);
  }

  // Foreground spruces on the right edge (only the edge one on narrow screens, so the inner one
  // never crosses the timer ring on phones).
  vec2 pp = sc_world(uv, 1.0);
  bool narrow = asp < 1.0;
  float pw = 0.17 * clamp(asp / 1.6, 0.45, 1.0);
  float px0 = 0.5 * asp - (narrow ? 0.03 : 0.05);
  float px1 = px0 - pw * 1.15;
  bool nearPine = pp.x > (narrow ? px0 - pw * 1.1 : px1 - pw * 0.8);

  if (uv.y < 0.6) {
    vec2 p0 = sc_world(uv, 0.04);
    vec2 p5 = sc_world(uv, 0.85);
    float cabX = -min(0.5, (0.5 * asp - 0.12) / span) * span;

    // Ground lines (designed masses: far dome right, shoulder left, a spur falling in from the
    // right, a near shoulder on the left with the cabin clearing).
    float s0;
    float g0 = for_ground(p0.x, 0.39, 0.05, vec3(0.05, 0.45, 0.25), vec3(0.06, -0.6, 0.3), 0.06, 0.3, s0);
    float g5 = for_g5(p5.x);

    float cv;
    float lit;
    float fd;
    // Distant range, barely there, its crest a fine saw of tiny spires (they settle into a smooth
    // line before they get too small to draw cleanly).
    float c0x = p0.x * 120.0;
    float hz0 = hash11(floor(c0x) * 3.7);
    float tz0 = 1.0 - abs(2.0 * fract(c0x) - 1.0);
    float spz = 0.0036 * hz0 * hz0 * tz0 * tz0 * smoothstep(3.0 * px, 8.0 * px, 1.0 / 120.0);
    col = mix(col, mix(for_lit(1.0, 1.0, 1.1, 0.5), fogCol, 0.45), for_below(p0.y, g0 + spz, px * 1.4) * mix(0.3, 0.5, hw));

    // The four forested ridges, far to near, each behind a drifting fog bank (one loop body keeps
    // the compile small). Ground lines: see for_ridgeGround. Per ridge: B = fog (level, level mix),
    // C = fog (thickness, drift, density, lit tops), D = (fog god-ray gain, moon glow, rim gain, -),
    // ST = forest (trees per unit, tallest, width, tiers), TN = aerial depths (see for_ridge).
    float gc = for_ground(cabX, 0.105, 0.09, vec3(0.17, -1.0, 0.38), vec3(0.06, 0.42, 0.2), 0.035, 4.0, s0);
    // Below a nearer ridge's ground line the ridges behind it are hidden: they are lifted far out of
    // the way so their tree rows and fog take their cheap early exits (no extra branching,
    // which the D3D compiler handles badly in this loop). hid: behind the near ridge, hid2: behind
    // the third.
    float s3;
    float hid = step(sc_world(uv, 0.62).y, for_ridgeGround(uv, 3.0, cabX, gc, s3) - 2.0 * px);
    float hid2 = max(hid, step(sc_world(uv, 0.42).y, for_ridgeGround(uv, 2.0, cabX, gc, s3) - 2.0 * px));
    vec2 p4 = p0;
    float g4 = 0.0;
    float wglow = 0.0;
    float land = 0.0;
    float tr4 = 0.0;
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      vec2 B = for_pick(vec4(0.0), vec4(0.3, 0.75, 0.0, 0.0), vec4(0.235, 0.75, 0.0, 0.0), vec4(0.13, 0.7, 0.0, 0.0), fi).xy;
      vec4 C = for_pick(vec4(0.0), vec4(0.04, 0.010, 0.6, 0.35), vec4(0.06, 0.013, 0.74, 0.4), vec4(0.05, 0.017, 0.62, 0.35), fi);
      vec4 D = for_pick(vec4(0.0, 0.04, 0.3, 0.0), vec4(0.8, 0.03, 0.4, 1.0), vec4(1.1, 0.02, 0.36, 1.0), vec4(0.8, 0.0, 0.6, 1.0), fi);
      vec4 ST = for_pick(vec4(150.0, 0.018, 0.3, 5.0), vec4(100.0, 0.028, 0.27, 6.0), vec4(66.0, 0.04, 0.25, 7.0), vec4(42.0, 0.065, 0.24, 8.0), fi);
      vec4 TN = for_pick(vec4(0.76, 0.86, 1.0, 1.0), vec4(0.58, 0.68, 0.6, 1.0), vec4(0.38, 0.48, 0.0, 0.0), vec4(0.18, 0.28, 0.0, 0.0), fi);
      float nearR = step(2.5, fi);
      float sl;
      float g = for_ridgeGround(uv, fi, cabX, gc, sl);
      vec2 p = sc_world(uv, for_pick(vec4(0.12), vec4(0.25), vec4(0.42), vec4(0.62), fi).x) + vec2(0.0, 10.0 * (fi < 1.5 ? hid2 : hid * (1.0 - nearR)));
      float wg = exp(-length((p - vec2(cabX - 0.0085, gc + 0.0105)) * vec2(0.7, 1.0)) / 0.05) * lamps * nearR;
      if (fi > 0.5) {
        fd = for_fog(p, mix(g - 0.01, B.x, B.y), C.x, fi, C.y, lit);
        col = mix(col, fogCol * (0.8 + C.w * lit + ray * D.x) + sg + warm * wg * 0.12, min(fd * C.z * fb, 0.9));
      }
      // Fire lookout on the far crest, standing behind the ridge's front trees (a warm window at night).
      if (fi > 0.5 && fi < 1.5) {
        float tX = max(-0.72 * span, 0.1 - 0.5 * asp);
        float gT = for_ground(tX, 0.3, 0.04, vec3(0.15, -0.72, 0.36), vec3(0.03, 0.4, 0.25), 0.045, 2.0, s0);
        vec2 tq = p - vec2(tX, gT - 0.006);
        if (abs(tq.x) < 0.012 && tq.y > -0.01 && tq.y < 0.056) {
          float tw;
          float tl;
          float tc = for_tower(tq, px, tw, tl);
          col = mix(col, for_lit(0.36, 0.6, 0.8, (0.25 + 0.6 * tl) * for_kf) * vec3(0.8, 0.72, 0.68) + rimCol * tl * 0.25, tc);
          col = mix(col, mix(for_lit(0.3, 0.6, 1.0, 0.0) + H * 0.12, warm * 1.1, lamps), tw);
        }
      }
      // Each ridge's own opening (see for_trees): the cabin's clearing on the near ridge, and on the
      // lookout hill the cliff of a slender waterfall dropping into the valley mist (the next
      // ridge's fog swallows its foot).
      vec4 opn = for_pick(vec4(-9.0, 0.01, 0.0, 1.0), vec4(-0.36 * span, 0.016, 3.1, 1.3), vec4(-9.0, 0.01, 0.0, 1.0), vec4(cabX, 0.034, 0.0, 1.2), fi);
      float trc;
      col = for_ridge(col, p, g, sl, ST, fi + 1.0, opn, TN, moonTint * ml * D.y,
                      rimCol * D.z + warm * wg * 0.25, cv, trc);
      land = max(land, cv);
      p4 = p;
      g4 = g;
      wglow = wg;
      tr4 = trc;
    }

    // The cabin in the near ridge's clearing.
    vec3 R4 = for_lit(0.17, 0.0, 1.0, 0.5 * for_kf);
    // Light pool on the ground in front of the cabin.
    vec2 lp = vec2((p4.x - cabX + 0.004) / 0.045, (p4.y - gc + 0.004) / 0.01);
    col += warm * exp(-dot(lp, lp)) * 0.12 * cv * lamps;
    vec2 q = vec2(p4.x - cabX, p4.y - gc);
    // The path from the door winds down the clearing and on between the trees, lanterns along it.
    if (abs(q.x) < 0.1 && q.y < 0.0 && q.y > -0.12) {
      vec2 pa = for_pathAt(-q.y);
      float path = clamp(0.5 + (pa.y * (0.85 + 0.25 * sin(q.y * 610.0)) - abs(q.x - pa.x)) / px, 0.0, 1.0) * smoothstep(0.0, 0.004, -q.y) * (1.0 - tr4) * cv;
      col = mix(col, mix(col * 1.25 + 0.01, vec3(0.32, 0.27, 0.2) * (for_amb * 0.9 + for_key * 0.6 * for_kf), hw), path * 0.75);
      vec2 l1 = for_pathAt(0.032);
      vec2 l2 = for_pathAt(0.07);
      float lg = exp(-length(q - vec2(l1.x + l1.y + 0.005, -0.032 + 0.008)) / 0.004) + exp(-length(q - vec2(l2.x - l2.y - 0.006, -0.07 + 0.009)) / 0.005);
      col += warm * lg * lamps * 0.5 * (1.0 - 0.7 * tr4);
    }
    if (abs(q.x) < 0.2 && q.y > -0.02 && q.y < 0.3) {
      float win;
      float rl;
      float wall;
      float cab = for_cabin(q, px, win, rl, wall);
      float fl = 0.9 + 0.1 * sin(t * 1.3) * sin(t * 0.71 + 1.0);
      vec3 wallC = mix(mix(R4 * 0.8, vec3(0.05, 0.035, 0.025), 0.35), vec3(0.13, 0.095, 0.07) * (for_amb + for_key * 0.6 * for_kf), dw)
                 * (0.8 + 0.2 * sin(q.y * 1800.0));
      // (by day a weathered, mossy shingle roof)
      col = mix(col, mix(mix(R4 * 0.75, vec3(0.1, 0.1, 0.075) * (for_amb + for_key * 0.8 * for_kf), dw), wallC, wall), cab);
      col += rimCol * rl * 0.7;
      col = mix(col, mix(vec3(0.02, 0.025, 0.03) + H * 0.1, warm * 1.35 * fl, lamps), clamp(win, 0.0, 1.0));
      col += warm * wglow * 0.06 * fl;
      // the yard: woodpile, split-rail fence and the lantern by the door
      vec2 ym;
      float yd = for_yard(q, g4 - gc, px, ym);
      vec3 wood = vec3(0.12, 0.09, 0.07) * (for_amb + for_key * 0.6 * for_kf) + R4 * 0.3 * (1.0 - hw);
      col = mix(col, mix(wood, vec3(0.5, 0.38, 0.25) * (for_amb + for_key * 0.7 * for_kf) + warm * wglow * 0.15, ym.x), yd);
      col = mix(col, mix(wood * 1.3, warm * 1.6 * fl, lamps), ym.y);
      col += warm * exp(-length(q - vec2(0.0175, 0.0172)) / 0.006) * 0.25 * lamps * fl;
      // A deer grazing at the clearing's edge from first light to dusk.
      float deer = for_deer(vec2(q.x - 0.042, p4.y - g4 + 0.0015), px) * smoothstep(0.08, 0.4, hw);
      col = mix(col, vec3(0.3, 0.18, 0.1) * (for_amb * 0.6 + for_key * 0.55) + rimCol * 0.15, deer);
      float sm = for_smoke(p4, vec2(cabX + 0.011, gc + 0.047));
      col = mix(col, fogCol * 1.15 + moonTint * 0.03 * nv, clamp(sm, 0.0, 1.0) * 0.55);
    }
    // A low sun hidden behind the hills floods the air over the ridges around it with light.
    float sd = length((pm - sunW) * vec2(0.75, 1.3));
    // Its shafts slant down through the morning mist over the valleys.
    // (only through the air over the far valleys: on the near hill's solid forest they read as bands)
    col += Ks * (exp(-sd * 5.0) * 0.4 + exp(-sd * 1.8) * 0.14 + ray * 0.09 * fb * (1.0 - 0.85 * cv)) * gw * hs * land;
    fd = for_fog(p5, mix(g5, 0.05, 0.6), 0.06, 4.0, 0.022, lit);
    col = mix(col, fogCol * (0.8 + 0.3 * lit + ray * 1.2) + sg, min(fd * 0.55 * fb, 0.9));

    // Foreground bank: mossy ground with a few half-buried stones, a fallen log (mushrooms at its
    // sawn end), then ferns, grass, fireweed and wildflowers (fern tops catch the light by day).
    if (p5.y < g5 + 0.1) {
      float fwc;
      float stn;
      float ssh;
      float gb = for_bankGround(p5, g5, px, stn, ssh);
      float c5 = for_brush(p5, g5, px, fwc);
      // Mossy mottling and, by day, sun flecks on the ferns.
      float mo = vnoise(p5 * vec2(90.0, 150.0) + vec2(t * 0.03, 0.0));
      float up5 = smoothstep(g5, g5 + 0.09, p5.y);
      vec3 bank = for_lit(0.0, 0.0, mix(0.5, mix(0.45, 0.85, for_kf), hw) * (1.0 + 0.25 * (mo - 0.5) * hw),
                          (0.4 + 0.9 * up5 + 0.7 * smoothstep(0.62, 0.78, mo) * smoothstep(0.0, 0.2, up5)) * for_kf);
      // (light on the props: sky fill from above, the key light, and moonlight at night)
      vec3 Lsky = for_amb * 0.8 + moonTint * 0.1 * nv;
      vec3 Lkey = for_key * (0.3 + 0.7 * for_kf) + moonTint * 0.28 * nv;
      col = mix(col, bank, gb);
      col = mix(col, vec3(0.3, 0.29, 0.27) * (Lsky * (0.5 + 0.5 * ssh) + Lkey * ssh), stn);
      // The fallen log, from off the left edge to its sawn end.
      // (its ends rest on the smooth part of the bank's ground line)
      float lr = 0.0165;
      float lax = -0.5 * asp - 0.05;
      float lbx = -0.5 * asp + 0.3 * min(1.0, asp / 1.6);
      vec2 lu = min(abs(vec2(lax, lbx) / span), 1.25);
      vec2 lh = 0.03 + 0.06 * lu * sqrt(lu) + 0.5 * lr;
      if (p5.x < lbx + 0.06) {
        vec4 lm;
        float fun;
        float lg = for_log(p5, vec2(lax, lh.x), vec2(lbx, lh.y), lr, px, lm, fun);
        float up = 0.5 + 0.5 * lm.x;
        float fk = clamp(0.45 + 0.55 * lm.x - 0.3 * for_lx * lm.z, 0.0, 1.0);
        vec3 alb = mix(mix(vec3(0.17, 0.14, 0.11), vec3(0.13, 0.19, 0.06), lm.y), vec3(0.55, 0.42, 0.28), lm.z) * lm.w;
        vec3 lc = alb * (Lsky * (0.35 + 0.65 * up) + Lkey * fk);
        lc = mix(lc, vec3(0.78, 0.62, 0.42) * (Lsky + Lkey * 0.7), fun);
        col = mix(col, lc, lg);
        col += rimCol * smoothstep(0.8, 1.0, lm.x) * (1.0 - lm.z) * 0.35 * lg;
        // fly agarics at its foot
        // (three of them in slots along the ground: only the one whose slot holds p is drawn)
        float sx = p5.x - lbx;
        if (sx > 0.004 && sx < 0.05 && p5.y < g5 + 0.035) {
          float si = step(0.0185, sx) + step(0.037, sx);
          vec3 sp = for_pick(vec4(0.012, 0.014, 0.0072, 0.0), vec4(0.027, 0.021, 0.0095, 0.0), vec4(0.0425, 0.009, 0.0052, 0.0), vec4(0.0), si).xyz;
          float cp;
          float fl;
          float csh;
          float ms = for_shroom(p5, vec2(lbx + sp.x, g5 - 0.002), sp.y, sp.z, px, cp, fl, csh);
          vec3 sc = mix(vec3(0.85, 0.82, 0.74), mix(vec3(0.75, 0.1, 0.05), vec3(0.95, 0.93, 0.85), fl), cp);
          col = mix(col, sc * (Lsky * (0.6 + 0.4 * csh) + Lkey * (0.3 + 0.7 * csh)), ms);
        }
      }
      col = mix(col, bank, c5);
      col = mix(col, vec3(0.82, 0.24, 0.56) * (for_amb * 0.5 + for_key * (0.2 + 0.5 * for_kf)) + rimCol * 0.2, fwc * smoothstep(0.1, 0.5, hw));
      // Wildflowers.
      float fhd;
      vec3 fcl;
      float fst = for_flower(p5, g5, px, fhd, fcl);
      col = mix(col, bank * 1.15, fst);
      col = mix(col, fcl * (Lsky * 0.7 + Lkey * 0.8) + rimCol * 0.15, fhd);
    }
  }

  // The birch framing the left edge: weeping twigs from its crown hang into the top-left corner,
  // its pale trunk (in the shade of that crown up high, so the logo stays legible) has a broken
  // branch stub where an owl perches at night.
  vec2 pz = sc_world(uv, 0.95);
  float xl = -0.5 * asp;
  if (pz.x < xl + 0.34) {
    float bfx = xl + (narrow ? 0.03 : 0.05);
    vec3 Lb = for_amb * 0.8 + moonTint * 0.07 * nv;
    if (pz.y > 0.62) {
      float lfv;
      float tg = for_twigs(pz, pz.x - xl, 0.3 * clamp(asp / 1.6, 0.45, 1.0), px, lfv);
      // leaves glow a little where the sky shines through them by day
      vec3 leafC = vec3(0.3, 0.4, 0.1) * (Lb + for_key * 0.5) + H * 0.12 * hw + moonTint * 0.015 * nv;
      col = mix(col, mix(vec3(0.1, 0.085, 0.075) * (Lb + for_key * 0.3), leafC, lfv), tg);
    }
    if (pz.x < bfx + 0.075) {
      vec3 bb;
      float bw0 = narrow ? 0.0095 : 0.0135;
      float bc = for_birch(pz, bfx, bw0, vec2(bfx + 0.0075 + bw0, 0.47), px, bb);
      if (bc > 0.0) {
        float nz = sqrt(max(1.0 - bb.x * bb.x, 0.0));
        float lit = max(0.55 * bb.x * for_lx + 0.75 * nz, 0.0);
        vec3 bark = mix(vec3(0.74, 0.73, 0.69), vec3(0.07, 0.065, 0.06), bb.y);
        // (deep in the crown's shade up high and dark at the foot, where the logo and the footer links sit)
        vec3 bcol = bark * (Lb * (0.4 + 0.35 * nz) + (for_key * (0.3 + 0.7 * for_kf) + moonTint * 0.16 * nv) * lit) * mix(1.0, 0.2, smoothstep(0.66, 0.92, pz.y)) * mix(0.35, 1.0, smoothstep(0.02, 0.1, pz.y));
        col = mix(col, bcol * (1.0 - 0.35 * bb.z), bc);
        col += rimCol * 0.4 * smoothstep(0.6, 0.95, bb.x * sign(for_lx)) * bc * (1.0 - bb.y);
      }
      // the owl on the stub at night (gone by dawn)
      float ov = smoothstep(0.4, 0.9, nv);
      if (ov > 0.0) {
        float oe;
        float oc = for_owl(pz, vec2(bfx + 0.04, 0.4805), px, oe) * ov;
        col = mix(col, for_dkN * 0.9 + moonTint * 0.02, oc);
        col += vec3(1.0, 0.72, 0.25) * 0.35 * oe * ov;
      }
    }
  }

  if (nearPine) {
    // The two spruces share one loop body (inner one first; phones show only the edge one).
    float ta = 0.45;
    for (int i = 0; i < 2; i++) {
      float fr = float(i);
      if (fr < 0.5 && narrow) continue;
      float pr;
      float ptx;
      vec2 pcb;
      float pc = for_bigPine(sc_world(uv, 0.9 + 0.1 * fr), mix(px1, px0, fr), -0.02 - 0.01 * fr, mix(0.7, 0.97, fr), pw * mix(0.72, 1.0, fr), 4.0 - 3.0 * fr, pr, ptx, pcb);
      if (pc > 0.0) {
        float back = clamp(sc_luma(col) * 7.0, 0.2, 1.0);
        float nsh = mix(mix(1.0, mix(0.6, 1.0, for_kf), hw), mix(0.3, mix(0.4, 0.8, for_kf), hw), fr);
        col = mix(col, for_lit(0.1 - 0.1 * fr, 0.0, nsh * (1.0 + ta * (ptx - 0.35)), (0.1 - 0.05 * fr + 1.1 * ptx) * mix(0.2, 1.0, for_kf) * (1.0 - 0.75 * for_gq)), pc);
        col += rimCol * pr * (0.8 + 0.3 * fr) * back;
        // bare trunk between the boughs (grey-brown bark) and the cones (dark red-brown)
        vec3 Lp = for_amb * mix(1.0, 0.6, fr) + for_key * (0.2 + 0.5 * for_kf) * (1.0 - 0.75 * for_gq) + moonTint * 0.05 * nv;
        col = mix(col, vec3(0.2, 0.15, 0.12) * ptx * Lp * 1.6, pcb.y * hw);
        col = mix(col, col * vec3(1.2, 0.85, 0.65) + vec3(0.26, 0.13, 0.08) * Lp * 0.5 + rimCol * 0.08, pcb.x);
      }
    }
  }
  return col;
}
`,
};
