// Scene: Moonlit glacier (theme: midnight) — snowy peaks under a silver moon, following the clock.
// GLSL rules: GLSL ES 1.00, every helper in this file is prefixed "gla_", entry point scene_glacier(uv, sky).
//
// Layers, far to near: silver moon with maria and rayed craters, a wide glow in the frosty air and a
// faint 22-degree ice halo (upper left, night only), a few alpine choughs by day -> hazy far range with
// a lone central peak -> a nearer serrated ridge stepping down between the massifs -> two glaciated
// massifs framing the valley (lit and shadowed planes from a leaning arete, faceted spurs with rock
// buttresses and cliff bands of bedded rock whose layers bend into chevrons over the relief and carry
// snow on their ledges, snow couloirs fanning down the troughs, glaciers in the cirques with a
// bergschrund and a band of crevasses, shade lifted by light bounced off the cloud sea, silver
// spindrift banners off the summits, a roped team of three on a ridge with headlamps at night, a
// bivouac hut's lit window high on the right massif) -> sea of cloud in the valley (rows of soft domed
// billows, moon-silver crowns and silver linings, slow drift) -> snowy moraines with clustered spruce
// stands (snow on their tiers), erratic boulders and a stone hut with a glowing window and chimney
// smoke -> sculpted snow drifts (moonlit crests settling into blue shade, soft wind swells, a sheen
// toward the key light, lit lips, cornice shadows, fine ripples and a field of sastrugi in perspective,
// a restrained crust sparkle) with a frozen tarn of black ice (mirroring the sky, reflected stars,
// pressure cracks, wind-blown snow), faceted snow-capped boulders with lee drifts (one framing the
// left edge), a climbers' tent glowing from its lantern with skis and poles planted beside it,
// bootprints, a hare's tracks and a skier's linked turns -> snow-laden spruces at the right edge.
//
// Time of day: one key light (the moon up-left at night, the sun while it is up) and one set of
// materials whose parameters blend with daylight, so every layer is shaded once. At sunrise / sunset
// the valley sinks into violet shade (only the drift crests catch the last light) while the summits
// flare with alpenglow; after sunset the moon takes over as the key while the afterglow still paints
// the faces turned to the set sun rose; by day the snow is sunlit white with sky-blue shade that
// mirrors the horizon; at night it is silver moonlight over deep blue. Lights (tent lantern, hut and
// bivouac windows, headlamps) follow sc_lights().
//
// Compile budget: D3D inlines every call and unrolls every loop, so looping helpers are called from as
// few sites as possible and the silhouettes carry analytic slopes instead of extra evaluations. Keep
// texture reads (skyColor, u_skyTex) out of branches: the tarn's sky sample is taken up front.
export default {
  key: 'glacier',
  name: 'Moonlit glacier',
  glsl: `
// ------------------------------------------------------------------ scene: Moonlit glacier (gla_*)
// Lighting state, set once at the top of scene_glacier(). gla_L = key light direction (x right, y up,
// z toward the viewer): the moon up and to the left at night, the sun by day. gla_L2 = the key in the
// silhouette plane (for 2D profiles); gla_lx = 1 when the key lights left-facing slopes .. -1 right-facing;
// gla_X = daylight exposure; gla_W = moon 0 .. sun 1 as the key; gla_rim = crest rim strength;
// gla_shY = height of the mountains' shadow line when the sun is low; gla_sunX = the sun's world x;
// gla_vl = how much key light reaches the valley floor; gla_hz = the sky just above the horizon at
// this pixel's x (mirrored by the snow); gla_Ls = the sun's direction (for the afterglow).
vec3 gla_L;
vec2 gla_L2;
float gla_lx;
float gla_X;
float gla_W;
float gla_rim;
float gla_shY;
float gla_sunX;
float gla_vl;
vec3 gla_hz;
vec3 gla_Ls;

// Smooth max of two (value, slope) pairs; the blended slope is exact inside the blend band.
vec2 gla_smaxD(vec2 a, vec2 b, float k) {
  float h = clamp(0.5 + 0.5 * (a.x - b.x) / k, 0.0, 1.0);
  return vec2(mix(b.x, a.x, h) + k * h * (1.0 - h), mix(b.y, a.y, h));
}

// A designed peak (value, slope): concave flanks, steep near the summit; sl / sr = left / right steepness.
vec2 gla_peakD(float x, float ax, float ay, float sl, float sr) {
  float dx = x - ax;
  float s = dx < 0.0 ? sl : sr;
  float a = abs(dx) + 1e-4;
  float pw = pow(a, 0.85);
  return vec2(ay - s * pw, -0.85 * s * pw / a * sign(dx));
}

// Envelope of the two glaciated massifs (value, slope) at world x.
vec2 gla_envD(float x) {
  float w = x + 0.012 * sin(x * 9.0 + 1.3);
  float dw = 1.0 + 0.108 * cos(x * 9.0 + 1.3);
  vec2 h = vec2(0.176 + 0.012 * sin(w * 3.1 + 1.0), 0.0372 * cos(w * 3.1 + 1.0));
  h = gla_smaxD(h, gla_peakD(w, 0.52, 0.525, 0.92, 0.66), 0.02);
  h = gla_smaxD(h, gla_peakD(w, 0.33, 0.360, 0.95, 0.34), 0.008);
  h = gla_smaxD(h, gla_peakD(w, 0.87, 0.425, 0.78, 0.45), 0.008);
  h = gla_smaxD(h, gla_peakD(w, -0.60, 0.488, 0.66, 0.88), 0.02);
  h = gla_smaxD(h, gla_peakD(w, -0.40, 0.350, 0.34, 1.00), 0.008);
  h = gla_smaxD(h, gla_peakD(w, -0.88, 0.392, 0.80, 0.60), 0.008);
  return vec2(h.x, h.y * dw);
}

// Envelope of the far range with its lone central peak (value only).
float gla_farEnv(float x) {
  float h = 0.200 + 0.018 * sin(x * 5.3 + 2.0) + 0.012 * sin(x * 11.0 + 0.4);
  h = gla_smaxD(vec2(h, 0.0), gla_peakD(x, 0.03, 0.325, 0.62, 0.78), 0.025).x;
  return gla_smaxD(vec2(h, 0.0), gla_peakD(x, -0.075, 0.278, 0.9, 0.5), 0.02).x;
}

// A nearer, lower ridge stepping down between the massifs (value only): serrated crests from ridged
// value noise, rising toward the massifs at the sides.
float gla_midEnv(float x) {
  float r1 = 1.0 - abs(2.0 * sc_n1(x * 6.0 + 4.0) - 1.0);
  float r2 = 1.0 - abs(2.0 * sc_n1(x * 19.0 + 9.0) - 1.0);
  return 0.212 + 0.030 * r1 * r1 + 0.011 * r2 * r2 + 0.03 * smoothstep(0.12, 0.5, abs(x + 0.03));
}

// Ridged 1D noise with its derivative (value, d/dx): crisp gendarmes and notches along the crests.
vec2 gla_ridgeD(float x) {
  vec2 v = vec2(0.0);
  float a = 0.5;
  float w = 1.0;
  float f = 1.0;
  // Five octaves: a sixth added well under a pixel of silhouette for a sixth of the cost.
  for (int i = 0; i < 5; i++) {
    float i0 = floor(x);
    float fr = fract(x);
    float h0 = hash11(i0);
    float h1 = hash11(i0 + 1.0);
    float m = 2.0 * mix(h0, h1, fr * fr * (3.0 - 2.0 * fr)) - 1.0;
    float dm = 12.0 * (h1 - h0) * fr * (1.0 - fr);
    float sa = sqrt(m * m + 0.003);
    float r = 1.0 - sa;
    // The slope only follows the first four octaves: the finest gendarmes are a few pixels wide, and
    // lighting the crest by their slope made it flicker into vertical bars under the notches.
    v += a * w * vec2(r * r, -2.0 * r * m / sa * dm * f * step(float(i), 3.5));
    w = clamp(r * r * 1.7, 0.35, 1.0);
    x = x * 2.11 + 31.7;
    f *= 2.11;
    a *= 0.52;
  }
  return v;
}

// Faceted spur profile across the fall line (cells of width 1 in x): a triangle wave with a random
// crest position per cell and heights that swell and fade along the fall line (v). Planar faces, crisp
// crests and V couloirs, the slope blended over w cells so the creases are anti-aliased.
// Returns (height 0..1, slope, crest weight, rock buttress coverage for half-width rw in cells).
vec4 gla_tri(float x, float v, float w, float rw) {
  float i = floor(x);
  float f = x - i;
  float p0 = 0.3 + 0.4 * hash11(i * 3.1 - 3.1);
  float p1 = 0.3 + 0.4 * hash11(i * 3.1);
  float p2 = 0.3 + 0.4 * hash11(i * 3.1 + 3.1);
  float h0 = 0.2 + 0.8 * sc_n1(v + hash11(i - 1.0) * 37.0);
  float h1 = 0.2 + 0.8 * sc_n1(v + hash11(i) * 37.0);
  float h2 = 0.2 + 0.8 * sc_n1(v + hash11(i + 1.0) * 37.0);
  float sl = mix(h1 / p1, -h1 / (1.0 - p1), smoothstep(p1 - w, p1 + w, f));
  sl = mix(-h0 / (1.0 - p0), sl, smoothstep(-w, w, f));
  sl = mix(sl, h2 / p2, smoothstep(1.0 - w, 1.0 + w, f));
  float h = h1 * (f < p1 ? f / p1 : (1.0 - f) / (1.0 - p1));
  // Buttress: a band of rock along the spur crest, wider where the spur stands proud.
  float bw = rw * smoothstep(0.25, 0.75, h1);
  return vec4(h, sl, h1, (1.0 - smoothstep(bw - w, bw + w, abs(f - p1))) * smoothstep(w, 3.0 * w, bw));
}

// Ridge lean: crest features descend outward from each massif and converge into the central valley;
// the hero aretes themselves slant (right massif down-right, left massif down-left).
float gla_lean(float x) {
  // Right massif: sub-peak 0.33 leans down-left, the hero 0.52 down-right, 0.87 gently down-left.
  float r = mix(0.30, -0.22, smoothstep(0.36, 0.50, x));
  r = mix(r, 0.12, smoothstep(0.74, 0.90, x));
  // Left massif: hero -0.60 leans down-left, sub-peak -0.40 down-right, -0.88 down-right.
  float l = mix(-0.30, 0.16, smoothstep(-0.46, -0.58, x));
  l = mix(l, -0.10, smoothstep(-0.76, -0.90, x));
  return mix(l, r, smoothstep(-0.15, 0.10, x));
}

// Shade a pixel inside the massifs. top / slope = silhouette height and slope above it, eTop = the
// smooth envelope there (sets the glacier level), glow = alpenglow colour (0 outside sunrise / sunset).
vec3 gla_shadeMassif(vec2 p, float top, float slope, float eTop, vec3 lit, vec3 fill, vec3 rock, vec3 haze, vec3 glow) {
  float aa = sc_aa();
  float x = p.x;
  float d = max(top - p.y, 0.0);
  float X = gla_X;
  // Big faces: which side of the leaning, wandering arete this pixel is on (finite difference over
  // ~1.5 px so the arete line itself is anti-aliased).
  float wob = (sc_n1(p.y * 9.0 + x * 3.0) - 0.5) * 0.07 + (sc_n1(p.y * 23.0 - x * 5.0) - 0.5) * 0.025;
  float xw = x + gla_lean(x) * d + wob * clamp(d * 6.0, 0.0, 1.0);
  float e = max(aa, 0.0008);
  vec2 Ea = gla_envD(xw - e);
  vec2 Eb = gla_envD(xw + e);
  float sW = (Eb.x - Ea.x) / (2.0 * e);
  // Inside the ~2 px arete transition the fall-line frame flips; fade the facet detail there so the
  // arete stays one clean line.
  float det = 1.0 - smoothstep(0.25, 0.7, abs(Ea.y - Eb.y));
  // Fall-line coordinates: spurs branch down and outward from the arete like a herringbone, following
  // the envelope slope (continuous through the cols, so no seams where two peaks meet).
  float sC = clamp(sW, -1.2, 1.2);
  float u = x + sC * d * 0.95;
  vec2 gv = vec2(1.0, -sC * 0.95);
  float gl = length(gv);
  vec2 gu = gv / gl;
  float pw = 1.2 / u_res.y * gl;
  float me = sc_n1(d * 5.0 + u * 3.0) - 0.5;
  // Rock buttresses along the big spurs: narrow under the crest, widening and wandering downslope.
  float rw = (0.03 + 0.15 * smoothstep(0.004, 0.14, d)) * (0.5 + 0.9 * sc_n1(d * 16.0 + u * 5.0));
  vec4 T1 = gla_tri(u * 11.0 + 3.0 + 0.45 * me, d * 6.0, pw * 11.0, rw);
  vec4 T2 = gla_tri(u * 27.0 + 11.0 + 0.6 * me, d * 12.0 + 5.0, pw * 27.0, 0.0);

  // Glaciers fill the cirques between the big spurs: a soft-edged, flatter, smoother snow surface
  // that dips in a U across each cirque and climbs toward the bounding ridges.
  float yB = mix(eTop, 0.205, 0.56) + 0.03 * T1.x * T1.x + 0.012 * (sc_n1(u * 9.0 + 4.0) - 0.5);
  float gz = yB - p.y;
  float glac = smoothstep(-0.003, 0.006, gz);

  // Facet normal: flank side + spur tilt across the fall line (flattened on the glaciers, which also
  // face up more).
  vec2 tilt = gu * (T1.y * 11.0 + T2.y * 27.0 * 0.35) * 0.05 * mix(1.0, 0.32, glac) * smoothstep(0.0, 0.02, d) * det;
  vec3 n = normalize(vec3(-0.95 * clamp(sW * 1.8, -1.0, 1.0) - tilt.x, mix(0.26, 0.95, glac) - tilt.y, 1.0));
  float light = smoothstep(mix(-0.15, -0.06, X), mix(1.0, 0.72, X), dot(n, gla_L));
  // Right under the crest the light follows the detailed silhouette (each gendarme lit on its key side).
  float cr = smoothstep(-0.45, 0.45, slope * gla_lx);
  light = mix(cr, light, smoothstep(0.002, 0.009, d));
  // Low sun: the lower slopes already lie in the shadow of the range opposite; the shadow line climbs
  // (ragged along the spurs) as the sun sets, leaving only the summits in the light.
  float shl = smoothstep(gla_shY - 0.012, gla_shY + 0.02, p.y + 0.03 * (T1.x - 0.4));
  light *= mix(1.0, shl, gla_W);

  // Snow: brighter with altitude on the lit planes; the shade is sky-lit blue, lifted toward the base
  // by light bounced up from the cloud sea and the glaciers (so the shadow planes keep their volume).
  float alt = smoothstep(0.20, 0.46, p.y);
  vec3 litS = lit * (mix(0.25, 0.50, X) + mix(0.42, 0.20, X) * alt);
  vec3 shdS = fill * (mix(0.40, 0.22, X) + 0.12 * alt) + haze * mix(0.20, 0.07, X) * (1.0 - alt) + lit * 0.012;
  vec3 col = mix(shdS, litS, light);
  // Glacier ice reads a touch cooler in the shade.
  col *= 1.0 + vec3(-0.06, 0.0, 0.08) * glac * (1.0 - light);

  // Rock: buttresses along the spur crests and broken bands on the steep upper walls, lit with the
  // same facets so each buttress shows a lit and a shaded side (no dark hatching).
  float nB = vnoise(vec2(u * 9.0 + 5.0, d * 22.0 + 3.0 * T1.x));
  float bAA = max(0.015, 20.0 / u_res.y);
  float band = smoothstep(0.65 - bAA, 0.65 + bAA, nB + 0.28 * T1.x - 0.09 + 0.08 * alt) * (1.0 - glac) * smoothstep(0.012, 0.04, d);
  float rockAmt = max(T1.w * det * (1.0 - 0.75 * glac), band) * smoothstep(0.003, 0.014, d);
  // Couloirs: snow gullies down the troughs between the big and the fine spurs, cutting the rock.
  float x1 = u * 11.0 + 3.0 + 0.45 * me;
  float x2 = u * 27.0 + 11.0 + 0.6 * me;
  // Narrow under the crest, fanning out downslope; only some of the fine troughs hold one.
  float cw1 = (0.015 + 0.07 * smoothstep(0.0, 0.16, d)) * (0.3 + sc_n1(d * 11.0 + floor(x1 + 0.5) * 3.7));
  float cw2 = (0.03 + 0.08 * smoothstep(0.0, 0.12, d)) * smoothstep(0.6, 0.8, hash11(floor(x2 + 0.5) * 5.1));
  float coul = max(1.0 - smoothstep(cw1 - pw * 11.0, cw1 + pw * 11.0, abs(fract(x1 + 0.5) - 0.5)),
                   1.0 - smoothstep(cw2 - pw * 27.0, cw2 + pw * 27.0, abs(fract(x2 + 0.5) - 0.5)));
  rockAmt *= 1.0 - coul * det;
  // Strata: the rock is bedded in layers of uneven thickness (dipping gently to the left) that bend
  // into chevrons over the spurs and gullies (the bedding cut by the relief); each darkens toward its
  // overhanging foot, and some carry snow on their ledges in broken dashes. Faded out before the
  // layers reach the pixel.
  float by = p.y - 0.16 * x;
  float sy = by * 85.0 + 1.6 * me + 0.7 * sin(by * 31.0 + x * 4.0) + 2.4 * T1.x + 0.9 * T2.x;
  float sf = fract(sy);
  float spx = 150.0 / u_res.y;
  float sFade = smoothstep(0.30, 0.15, spx) * rockAmt;
  float ldN = sc_n1(x * 38.0 + floor(sy) * 7.3);
  float ldW = 0.03 + 0.10 * smoothstep(0.5, 0.85, ldN);
  float ledge = (1.0 - smoothstep(ldW, ldW + spx, sf)) * smoothstep(0.5, 0.62, ldN) * sFade;
  vec3 rkL = mix(litS * 0.36 + rock * 0.8, rock * 1.25 + litS * 0.12, X);
  vec3 rkS = mix(shdS * 0.62 + rock * 0.3, rock * 0.5 + shdS * 0.32, X);
  // Each layer darkens toward its overhanging foot, deepest just under a snowy ledge.
  vec3 rkC = mix(rkS, rkL, light) * (1.0 - 0.18 * sFade * smoothstep(0.45, 1.0, sf));
  col = mix(mix(col, rkC, rockAmt * 0.92), col * 1.02, ledge * 0.85);
  // Bergschrund: the dark crack where each glacier pulls away from the steep face above it.
  float bq = (gz - 0.0048 - 0.0012 * sin(u * 37.0)) / max(aa * 0.55, 0.0005);
  float berg = exp(-bq * bq) * smoothstep(-0.2, 0.3, sin(u * 13.0 + 2.0) + 0.6 * sin(u * 4.7)) * det * (1.0 - rockAmt);
  // Crevasses: a band of transverse cracks where each glacier steepens below the bergschrund, gently
  // bowed downhill and broken into segments; a shadowed slot with a lit lower lip.
  float cc = gz * 70.0 + 0.9 * sin(u * 17.0 + 1.3) + 0.2 * sin(u * 31.0);
  float cpx = 70.0 * 1.2 / u_res.y;
  float cfr = fract(cc) - 0.5;
  float cvN = sc_n1(u * 40.0 + floor(cc) * 13.0);
  float cvM = smoothstep(0.50, 0.66, cvN) * smoothstep(0.012, 0.024, gz) * smoothstep(0.085, 0.05, gz) * smoothstep(0.16, 0.08, cpx) * det * (1.0 - rockAmt);
  // Lens-shaped: widest mid-segment, tapering to nothing at the ends.
  float cvW = 0.07 * smoothstep(0.50, 0.75, cvN);
  float slot = (1.0 - smoothstep(cvW, cvW + cpx, abs(cfr + 0.03))) * cvM;
  float lip = (1.0 - smoothstep(0.02, 0.02 + cpx, abs(cfr - 0.05 - cvW))) * cvM;
  col = mix(col, shdS * mix(0.50, 0.70, X) + fill * 0.03, max(berg * 0.75, slot * 0.65 * glac));
  col += litS * 0.10 * lip * glac * light;

  // Crest rim light, strongest on the key-facing crest facets.
  float rimD = exp(-d / max(0.0020, aa));
  col += lit * rimD * (0.05 + 0.32 * cr) * (0.35 + 0.65 * alt) * gla_rim;
  // Alpenglow: rose light flooding the sunward planes around sunrise / sunset (lingering faintly in
  // the shade), and a hot rim where the low sun sits right behind a ridge.
  // Once the sun is down (the moon becomes the key) the afterglow still lights the planes facing the
  // set / rising sun, over the whole upper mountain.
  float ag = alt * smoothstep(min(gla_shY, 0.31) - 0.02, min(gla_shY, 0.31) + 0.07, p.y);
  float sunF = mix(smoothstep(-0.25, 0.75, dot(n, gla_Ls)), light, gla_W);
  col += glow * ag * (0.22 + 1.50 * sunF) * (1.0 - 0.45 * rockAmt);
  col += glow * rimD * 3.0 * exp(-abs(x - gla_sunX) * 4.0);
  // Keep the middle calm, fade the bases into valley haze.
  col *= mix(0.58, 1.0, smoothstep(0.08, 0.45, abs(p.x)));
  return mix(col, haze, 0.06 + 0.42 * smoothstep(0.30, 0.19, p.y));
}

vec3 gla_shadeFar(vec2 p, float top, vec3 lit, vec3 fill, vec3 haze, vec3 glow) {
  float d = max(top - p.y, 0.0);
  float x = p.x;
  float e = max(sc_aa(), 0.0008);
  float xw = x + (0.25 * clamp((x - 0.03) * -6.0, -1.0, 1.0) - 0.16 - 0.22 * exp(-pow((x + 0.075) / 0.05, 2.0))) * d
           + (sc_n1(p.y * 14.0 + x * 3.0) - 0.5) * 0.02 * clamp(d * 8.0, 0.0, 1.0);
  float sW = (gla_farEnv(xw + e) - gla_farEnv(xw - e)) / (2.0 * e);
  float side = smoothstep(-0.2, 0.2, sW * gla_lx);
  float sC = clamp(sW, -1.2, 1.2);
  vec2 gv = vec2(1.0, -sC);
  float gl = length(gv);
  vec4 T = gla_tri((x + sC * d) * 30.0 + 7.0, d * 9.0, 1.2 / u_res.y * gl * 30.0, 0.0);
  vec2 tilt = gv / gl * T.y * 0.35 * smoothstep(0.0, 0.01, d);
  vec3 n = normalize(vec3(-0.95 * clamp(sW * 1.8, -1.0, 1.0) - tilt.x, 0.3 - tilt.y, 1.0));
  float light = smoothstep(-0.15, 1.0, dot(n, gla_L));
  light *= mix(1.0, smoothstep(gla_shY - 0.01, gla_shY + 0.02, p.y), gla_W);
  vec3 col = mix(fill * 0.36, lit * mix(0.19, 0.40, gla_X), light);
  col += lit * exp(-d / max(0.0022, sc_aa())) * (0.03 + 0.07 * side) * gla_rim;
  col += glow * 0.6 * smoothstep(0.22, 0.32, p.y);
  return mix(col, haze, mix(0.45, 0.38, gla_X) + 0.40 * smoothstep(0.27, 0.20, p.y));
}

// Spindrift streaming off a summit to the right: a veil that leaves the crest with a crisp upper edge,
// fans out downwind and breaks into fine wind-combed streaks. q = position relative to the summit.
float gla_plume(vec2 q, float len, float t) {
  if (q.x < -0.012 || q.x > len || q.y < -0.06 || q.y > 0.07) return 0.0;
  float u = max(q.x, 0.0) / len;
  // Centre line lifts off the summit, then sags and undulates downwind.
  float c = 0.018 * u + 0.010 * u * u - 0.030 * u * u * u + 0.005 * u * sin(q.x * 12.0 - t * 0.4);
  float w = 0.006 + 0.045 * u;
  float a = (q.y - c) / w;
  float band = exp(-a * a * (a > 0.0 ? 1.2 : 0.5));
  // Torn, wind-combed wisps (about 4:1 along the wind), finer detail riding on larger tufts.
  vec2 fq = vec2(q.x * 9.0 - t * 0.35, (q.y - c) * 38.0 + t * 0.03);
  float n = vnoise(fq) * 0.55 + vnoise(fq * 2.3 + 7.0) * 0.30 + vnoise(fq * 5.1 + 3.0) * 0.15;
  float torn = smoothstep(0.28, 0.78, n + 0.22 * (1.0 - u) - 0.08);
  return band * (0.15 + 0.85 * torn) * smoothstep(-0.012, 0.006, q.x)
       * pow(max(1.0 - u, 0.0), 1.3) * (1.0 + 1.3 * exp(-max(q.x, 0.0) / 0.02));
}

// Rounded billows (cloud tops): 0..1 semicircular bumps of random height, cells of width 1/freq.
float gla_billow(float x, float seed) {
  float c = floor(x);
  float f = fract(x) * 2.0 - 1.0;
  float h = 0.45 + 0.55 * hash11(c * 3.7 + seed);
  return sqrt(max(1.0 - f * f, 0.0)) * h;
}
// The same with how much it faces left (for lighting): (height, left-facing slope).
vec2 gla_billowD(float x, float seed) {
  float c = floor(x);
  float f = fract(x) * 2.0 - 1.0;
  float h = 0.45 + 0.55 * hash11(c * 3.7 + seed);
  float sq = sqrt(max(1.0 - f * f, 0.0));
  return vec2(sq * h, 0.32 * h * f / max(sq, 0.3) * smoothstep(1.0, 0.8, abs(f)));
}

// Moraines (depth 0.62): low in the middle, rolling up toward the massifs.
float gla_hills(float x) {
  float ax = abs(x);
  return 0.122 + 0.020 * sin(x * 4.3 + 0.6) + 0.012 * sin(x * 9.7 + 2.1) + 0.005 * sin(x * 23.0 + 1.0)
       + 0.012 * (sc_n1(x * 6.0 + 2.0) - 0.5) + 0.055 * smoothstep(0.15, 0.62, ax) + 0.03 * smoothstep(0.55, 1.0, ax);
}

// Clustered spruce stands on the moraines: height of the tree line above its base at x (trees come in
// irregular groups with gaps, varied heights, drooping tiers). y = the tallest tree's local offset.
vec2 gla_pines(float x) {
  float dens = 80.0;
  float cell = floor(x * dens);
  vec2 best = vec2(0.0, 1.0);
  for (int k = -1; k <= 1; k++) {
    float c = cell + float(k);
    float r1 = hash11(c * 1.37 + 4.0);
    float r2 = hash11(c * 7.13 + 9.0);
    float stand = sc_n1(c * 0.16 + 3.0) * 1.2 + (sc_n1(c * 0.7) - 0.5) * 0.5;
    float th = 0.032 * mix(0.40, 1.0, r2 * r2) * (0.6 + 0.4 * stand) * step(r1 * 0.5 + 0.32, stand);
    float cx = (c + 0.5 + (r1 - 0.5) * 0.75) / dens;
    float w = th * mix(0.19, 0.30, r2) + 1e-5;
    float dd = (x - cx) / w;
    if (abs(dd) < 1.0) {
      float uu = 1.0 - abs(dd);
      float tiers = 6.0 + floor(r1 * 4.0);
      float hh = th * (uu - 0.62 * fract(uu * tiers + r2) / tiers * (1.0 - uu * 0.6));
      if (hh > best.x) best = vec2(hh, dd);
    }
  }
  return best;
}

// Snow drift profiles at world x: k 0 = back .. 2 = front, laid diagonally.
float gla_swell(float x, float k) {
  if (k < 0.5) return 0.112 + 0.016 * sin(x * 3.1 + 0.5) + 0.012 * sc_n1(x * 4.0 + 7.0) + 0.005 * sc_n1(x * 11.0 + 3.0) + 0.075 * smoothstep(0.30, 1.05, x) + 0.02 * smoothstep(0.45, 1.0, -x);
  if (k < 1.5) return 0.040 + 0.085 * smoothstep(0.30, -0.95, x) + 0.018 * sin(x * 2.3 + 1.2) + 0.011 * sc_n1(x * 5.0 + 19.0) + 0.004 * sc_n1(x * 13.0 + 5.0);
  return 0.002 + 0.066 * smoothstep(-0.10, 0.95, x) + 0.014 * sin(x * 3.3 + 4.0) + 0.010 * sc_n1(x * 5.0 + 31.0) + 0.004 * sc_n1(x * 12.0 + 8.0);
}

// Base tone of a drift face d below its crest (k = drift, lm = how much it faces the key, 0..1): lit
// toward the crest, settling into blue shade toward its base, where the next drift overlaps it. At
// night the lit snow is moon-silver over a deep blue; by day sunlit white over sky-blue shade.
vec3 gla_snowTone(float d, float k, float lm, vec3 lit, vec3 fill, float calm) {
  float X = gla_X;
  float lN = (0.18 + 0.82 * exp(-d / (0.040 + 0.022 * k))) * (0.30 + 0.70 * lm);
  float lD = smoothstep(0.26, 0.56, (0.22 + 0.78 * exp(-d / (0.055 + 0.02 * k))) * mix(0.32 + 0.68 * lm, 0.75, smoothstep(0.0, 0.05, d)));
  // The shade mirrors the sky above the horizon (warm toward a low sun), most on the far drifts.
  vec3 sh = fill * mix(0.62 + 0.05 * k, 0.26, X) + gla_hz * X * (0.16 - 0.04 * k);
  vec3 li = mix(lit * (0.27 + 0.03 * k) + fill * 0.52, lit * 0.54, X);
  // Low sun: the valley lies in the mountains' shadow; only the drift crests catch the last light.
  float lowSun = clamp(gla_W * (1.0 - gla_vl) * 1.5, 0.0, 1.0);
  float l = mix(mix(lN, lD, X) * gla_vl, exp(-d / (0.012 + 0.006 * k)) * (0.25 + 0.75 * lm) * 0.8, lowSun);
  // calm < 1 (the middle of the field by day) leans toward the blue shade rather than grey.
  return mix(sh, li, l * calm);
}

// A snow drift (k, silhouette top, its slope sl): key-lit wind-facing slopes, soft wind-sculpted swells
// across the face, a crisp lit lip with a cornice shadow under it, sastrugi ripples running along the
// surface and a soft blue base; the snow toward the key light glistens (sheen).
vec3 gla_shadeDrift(vec2 pg, float k, float top, float sl, vec3 lit, vec3 fill, vec3 haze, float sheen, float calm) {
  float aa = sc_aa();
  float X = gla_X;
  float d = max(top - pg.y, 0.0);
  float litM = smoothstep(0.30, 0.80, (-gla_L2.x * sl * 2.5 + gla_L2.y) / sqrt(1.0 + sl * sl * 6.25));
  float crest = exp(-d / (0.028 + 0.012 * k));
  // Wind-sculpted swells: one or two broad undulations per drift, wandering along it and dying out
  // in places, that tilt the face toward or away from the key light.
  float sw = d * (100.0 - 28.0 * k) + 2.6 * sc_n1(pg.x * 2.4 + k * 7.0) + pg.x * 2.0;
  float swell = sin(sw) * smoothstep(0.004, 0.025, d) * smoothstep(0.25, 0.75, sc_n1(pg.x * 3.3 + k * 3.0 + 9.0));
  vec3 gc = gla_snowTone(d, k, clamp(litM + 0.30 * swell, 0.0, 1.0), lit, fill, calm) * (1.0 + 0.13 * swell);
  // Sheen: snow between the viewer and the key light glistens, most on and near the crests.
  gc += lit * sheen * (0.06 + 0.13 * crest) * (0.6 + 0.4 * litM) * gla_vl;
  // Cornice: the lip overhangs on the lee stretches and throws a thin shadow.
  float lee = 1.0 - litM;
  float cn = sc_n1(pg.x * 9.0 + k * 7.0);
  float cdep = (0.004 + 0.004 * cn) * (0.4 + 0.6 * lee);
  float cq = (d - cdep) / (0.0035 + 0.003 * cn);
  gc *= 1.0 - 0.24 * exp(-cq * cq) * smoothstep(0.35, 0.7, cn + 0.3 * lee);
  // Sastrugi: fine wind ripples parallel to the crest, breaking up and fading downslope (the low sun
  // rakes them into relief).
  float rw = sc_n1(pg.x * 7.0 + k * 5.0);
  float rp = d * (330.0 - 70.0 * k) + pg.x * 4.0 + 2.5 * rw + 1.5 * sc_n1(pg.x * 23.0 + k);
  float rip = pow(abs(sin(rp)), 6.0);
  float ripM = smoothstep(0.006, 0.02, d) * exp(-d / mix(0.05, 0.08, X)) * smoothstep(0.3, 0.7, rw);
  gc += lit * 0.03 * rip * ripM * (0.3 + 0.7 * litM);
  gc *= 1.0 - mix(0.10, 0.16, X) * pow(abs(sin(rp + 0.9)), 6.0) * ripM;
  // Lit lip.
  gc += lit * exp(-d / max(0.0016, aa * 0.9)) * (0.08 + 0.16 * litM) * gla_rim;
  return mix(gc, haze, 0.10 * smoothstep(0.03, 0.14, pg.y));
}

// Snow-laden spruce. Returns (coverage, snow, snow light, key-side rim) for a tree based at (bx, by)
// with height th: drooping tiers offset between the two sides, a lumpy snow pad on each tier with a
// dark gap under the tier above, needle tufts fringing the outline.
vec4 gla_spruce(vec2 p, float bx, float by, float th, float seed) {
  float v = (by + th - p.y) / th;
  if (v < -0.03 || v > 1.06) return vec4(0.0);
  float aa = sc_aa();
  float vc = clamp(v, 0.0, 1.0);
  float dx = p.x - bx;
  float adx = abs(dx);
  float side = smoothstep(-th * 0.02, th * 0.02, dx);
  float tiers = 10.0 + floor(seed * 4.0);
  float tv = (vc + 0.010 * sin(vc * 29.0 + seed * 5.0)) * tiers + side * 0.22 - adx / th * 2.3;
  float ti = floor(tv);
  float fr = fract(tv);
  float tierW = 0.78 + 0.44 * hash11(ti * 3.3 + seed * 11.0 + step(0.0, dx) * 5.0);
  float w = th * 0.20 * pow(vc, 0.82) * (0.30 + 0.70 * pow(fr, 0.55)) * tierW;
  float nt = sc_n1(p.y / th * 170.0 + seed * 13.0 + side * 7.0);
  w *= 0.90 + 0.20 * nt * smoothstep(0.3, 0.8, fr);
  float cov = (1.0 - smoothstep(w - aa, w + aa, adx)) * smoothstep(-0.03, 0.0, v);
  float trunk = (1.0 - smoothstep(th * 0.016 - aa, th * 0.016 + aa, adx)) * step(0.9, v);
  // The foot of the tree is buried in drifted snow: a crisp, slightly wavy snow line.
  cov = max(cov, trunk) * smoothstep(1.0 + aa / th, 1.0 - aa / th, v + 0.03 * nt - 0.002);
  float aT = aa * tiers / th;
  float clump = sc_n1(dx / th * 38.0 + seed * 9.0 + ti * 7.3);
  float rel = adx / max(w, 1e-4);
  float sEdge = (0.26 + 0.30 * clump) * (1.0 - 0.40 * rel * rel);
  float snow = (1.0 - smoothstep(sEdge - aT, sEdge + aT, fr)) * smoothstep(0.0, aT * 1.5, fr - 0.02);
  snow *= smoothstep(0.02, 0.07, vc);
  snow = max(snow, (1.0 - smoothstep(0.03, 0.09, vc)) * 0.85);
  float padLight = 1.0 - fr / max(sEdge, 0.05) * 0.6;
  float rim = smoothstep(0.45, 1.0, rel) * mix(side, 1.0 - side, 0.5 + 0.5 * gla_lx);
  return vec4(cov, snow * (1.0 - trunk), padLight, rim);
}

// Dry grass stalks poking through the snow in tufts: thin curved blades leaning downwind, darker at
// the base, their tips catching the light. base = snow line height at p.x. Returns (coverage, tip).
vec2 gla_grass(vec2 p, float base, float t) {
  float dens = 260.0;
  float c0 = floor(p.x * dens);
  vec2 g = vec2(0.0);
  float aa = sc_aa();
  for (int k = -1; k <= 1; k++) {
    float c = c0 + float(k);
    float r1 = hash11(c * 3.71 + 1.3);
    float r2 = hash11(c * 1.93 + 7.1);
    float tuft = smoothstep(0.45, 0.7, sc_n1(c * 0.09 + 2.0));
    float h = (0.009 + 0.020 * r2 * r2) * step(0.45, r1) * tuft;
    float v = (p.y - base + 0.002) / max(h, 1e-5);
    if (h > 0.0 && v > 0.0 && v < 1.0) {
      float lean = (r1 - 0.35) * 0.9 + 0.12 * sin(t * 0.6 + c) ;
      float bx = (c + 0.2 + 0.6 * r2) / dens + lean * h * v * v;
      float wd = aa * mix(0.55, 0.25, v);
      float m = 1.0 - smoothstep(wd, wd + aa * 0.8, abs(p.x - bx));
      if (m > g.x) g = vec2(m, v);
    }
  }
  return g;
}

// Is angle th between a and b (radians, a < b, span < pi)? Anti-aliased over e radians.
float gla_arc(float th, float a, float b, float e) {
  float da = th - a;
  float db = b - th;
  da -= 6.2832 * floor((da + 3.1416) / 6.2832);
  db -= 6.2832 * floor((db + 3.1416) / 6.2832);
  return smoothstep(-e, e, da) * smoothstep(-e, e, db);
}

// A snow-capped boulder cut in planes. q = (p - centre) / size, px = one pixel in q units. A convex
// outline of six planes; four facets (top, key side, front, far side) meeting at a ridge point,
// each lit by the key light; a crack; a pillow of snow on top whose rounded lip overhangs a thin shadow;
// the foot swallowed by drifted snow and a lee drift trailing downwind (to the right).
// Returns (rock coverage, snow cap, facet light 0..1, lee drift coverage); crest = the lee drift's lit
// crest line.
vec4 gla_boulder(vec2 q, float px, float seed, out float crest) {
  // Six planes, their offsets varied per boulder.
  float j = seed * 6.0;
  float sd = max(max(dot(q, vec2(0.74, 0.40)) - 0.70 - 0.08 * sin(j), dot(q, vec2(0.10, 0.99)) - 0.78 + 0.06 * sin(j * 1.7)),
                 max(dot(q, vec2(-0.62, 0.70)) - 0.72 - 0.07 * cos(j * 1.3), dot(q, vec2(-0.80, -0.20)) - 0.76));
  sd = max(sd, max(dot(q, vec2(-0.30, -0.95)) - 0.70, dot(q, vec2(0.78, -0.45)) - 0.74 + 0.06 * cos(j)));
  float apron = -0.42 + 0.08 * sin(q.x * 4.0 + seed * 3.0) + 0.04 * sin(q.x * 11.0 + seed) + 0.10 * q.x * q.x;
  float foot = smoothstep(apron - px, apron + px, q.y);
  float rock = smoothstep(px, -px, sd) * foot;
  // Facets around the ridge point.
  vec2 dq = q - vec2(-0.10 + 0.22 * seed, 0.28);
  float th = atan(dq.y, dq.x);
  float e = px / max(length(dq), 0.04);
  float wT = gla_arc(th, 0.30, 2.35, e);
  float wK = gla_arc(th, 2.35, 4.25, e);
  float wF = gla_arc(th, -2.03, -0.85, e);
  float wR = gla_arc(th, -0.85, 0.30, e);
  float lT = smoothstep(-0.2, 0.9, dot(normalize(vec3(0.0, 1.0, 0.45)), gla_L));
  float lK = smoothstep(-0.2, 0.9, dot(normalize(vec3(-0.9, 0.25, 0.6)), gla_L));
  float lF = smoothstep(-0.2, 0.9, dot(normalize(vec3(0.05, -0.15, 1.0)), gla_L));
  float lR = smoothstep(-0.2, 0.9, dot(normalize(vec3(0.9, 0.15, 0.55)), gla_L));
  float light = (wT * lT + wK * lK + wF * lF + wR * lR) / max(wT + wK + wF + wR, 1e-3);
  // A crack across the front and far facets.
  float ck = abs(dot(q, vec2(0.45, 0.89)) + 0.05 - 0.10 * seed + 0.03 * sin(q.x * 14.0 + seed * 5.0));
  light *= 1.0 - 0.55 * (1.0 - smoothstep(0.5 * px, 1.6 * px, ck)) * step(q.y, 0.15);
  // Snow cap: a pillow standing a little proud of the rock, its lumpy lower edge overhanging a thin
  // shadow on the rock below.
  float capY = 0.36 + 0.08 * sin(q.x * 5.0 + seed * 4.0) + 0.04 * sin(q.x * 13.0 + seed * 9.0) - 0.16 * q.x;
  float pil = smoothstep(px, -px, sd - 0.06 - 0.03 * sin(q.x * 9.0 + seed * 2.0)) * foot;
  float cap = pil * smoothstep(capY - px, capY + px, q.y);
  light *= 1.0 - 0.45 * exp(-max(capY - q.y, 0.0) / 0.07) * (1.0 - cap);
  // Lee drift: a ramp of snow from high on the downwind side down to the snowfield.
  float leeTop = mix(capY - 0.22, apron + 0.02, smoothstep(0.55, 2.1, q.x)) + 0.03 * sin(q.x * 6.0 + seed);
  float lee = smoothstep(0.30, 0.60, q.x) * smoothstep(-0.22, -0.02, sd) * smoothstep(2.25, 1.9, q.x) * smoothstep(leeTop + px, leeTop - px, q.y);
  crest = exp(-max(leeTop - q.y, 0.0) / 0.05) * lee;
  return vec4(max(rock, cap), cap, light, lee);
}

// Distance to the segment a-b.
float gla_seg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}

// A small stone mountain hut, its gable end toward the viewer and its side wall receding to the right:
// a deep pillow of snow on the roof overhanging the eaves, a chimney with a snow cap, a plank door, and
// a four-paned window in the side wall that glows from inside at night. q in hut units (base at
// y = 0), ip = half the number of pixels per hut unit (edges are linear ramps about a pixel wide, cheap
// to compile). Returns (colour, coverage).
vec4 gla_hut(vec2 q, float ip, vec3 lf, vec3 fill, vec3 rock, float X, float lamp) {
  // Key light on the gable (front), the side wall and the roof.
  vec3 hl = clamp(vec3(dot(vec3(-0.33, 0.09, 0.94), gla_L), dot(vec3(0.97, 0.10, 0.24), gla_L), dot(vec3(0.30, 0.87, 0.39), gla_L)) * 0.8 + 0.3, 0.0, 1.0) * gla_vl;
  vec3 stone = mix(rock * 0.9 + fill * 0.05, vec3(0.30, 0.27, 0.24), X);
  vec3 snowS = fill * mix(0.60, 0.30, X);
  vec3 snowC = mix(snowS, lf * mix(0.42, 0.50, X) + fill * mix(0.40, 0.08, X), hl.z);
  float ax = abs(q.x + 0.5);
  // Gable end (wall plus triangle) and side wall.
  float front = clamp(0.5 - min(max(ax - 0.6, abs(q.y - 0.475) - 0.475), max(q.y - 1.75 + ax * 1.33, max(ax - 0.6, 0.9 - q.y))) * ip, 0.0, 1.0);
  float side = clamp(0.5 - max(abs(q.x - 0.85) - 0.75, abs(q.y - 0.47) - 0.47) * ip, 0.0, 1.0);
  vec3 c = stone * mix(0.35 + 0.75 * hl.y, 0.40 + 0.80 * hl.x, front);
  float door = clamp(0.5 - max(abs(q.x + 0.55) - 0.19, abs(q.y - 0.34) - 0.34) * ip, 0.0, 1.0);
  c = mix(c, mix(vec3(0.05, 0.045, 0.05), vec3(0.22, 0.13, 0.07), X) * (0.5 + 0.6 * hl.x), door);
  vec2 wq = abs(q - vec2(0.82, 0.54));
  float win = clamp(0.5 - max(wq.x - 0.24, wq.y - 0.19) * ip, 0.0, 1.0);
  float mull = clamp(1.0 - (min(wq.x, wq.y) - 0.03) * ip, 0.0, 1.0);
  c = mix(c, mix(mix(fill * 0.15, vec3(0.16, 0.20, 0.26), X), vec3(1.35, 0.89, 0.43), lamp) * (1.0 - 0.7 * mull), win);
  // Roof: a parallelogram receding from the gable apex, deep in snow that overhangs the eave, plus a
  // thick band of snow along the gable's slopes; a shadow under the eave on the side wall.
  float ey = q.y - 0.95 + 0.02 * (q.x - 0.1);
  float roof = clamp(0.5 - max(max(q.y - 1.83 + 0.03 * (q.x + 0.5), -0.14 - ey), max(0.75 * (1.75 - q.y) - 0.5 - q.x, q.x - 1.72 + 0.35 * ey)) * ip, 0.0, 1.0);
  roof = max(roof, clamp(0.5 - (abs(q.y - 1.77 + ax * 1.33) - 0.10) * ip, 0.0, 1.0) * step(ax, 0.70));
  c = mix(c * (1.0 - 0.35 * clamp(1.0 + ey * 4.0, 0.0, 1.0) * side), snowC, roof);
  // Chimney with a snow cap.
  float chim = clamp(0.5 - max(abs(q.x - 0.70) - 0.11, abs(q.y - 1.80) - 0.26) * ip, 0.0, 1.0);
  c = mix(c, mix(stone * (0.35 + 0.75 * hl.y), snowC, step(1.99, q.y)), chim);
  float cov = max(max(front, side), max(roof, chim));
  // Snow banked against the foot of the walls.
  c = mix(c, mix(snowS, snowC, 0.6), clamp(0.5 - (q.y - 0.13 - 0.05 * sin(q.x * 5.0)) * ip, 0.0, 1.0));
  return vec4(c, cov);
}

// Distant alpine choughs wheeling as a loose flock (p relative to the flock centre): at most one bird
// per grid cell so each pixel evaluates a single bird; wings beat or glide. Returns coverage.
float gla_birds(vec2 p, float t) {
  vec2 cs = vec2(0.052, 0.040);
  vec2 cid = floor(p / cs);
  vec2 cc = (cid + 0.5) * cs;
  float h = hash21(cid + 17.0);
  vec2 fk = cc / vec2(0.15, 0.07);
  float live = step(h, 0.62 * exp(-dot(fk, fk)));
  float h2 = hash21(cid + 5.3);
  vec2 bp = cc + (vec2(h, h2) - 0.5) * cs * 0.3 + 0.007 * vec2(sin(t * 0.21 + h * 30.0), cos(t * 0.17 + h2 * 20.0));
  vec2 q = p - bp;
  float s = 0.0080 * (0.75 + 0.5 * h2);
  float ax = min(abs(q.x) / s, 1.05);
  float aa = sc_aa();
  // Wing line with a bend at the wrist: a V on the up-stroke, an M while gliding, drooping on the
  // down-stroke (some birds glide).
  float flap = sin(t * (3.0 + 3.0 * h2) + h * 40.0) * step(0.3, h2);
  float wy = s * ((0.30 + 0.50 * flap) * min(ax, 0.45) + (-0.10 + 0.70 * flap) * max(ax - 0.45, 0.0));
  float th = aa * (0.55 - 0.35 * ax);
  float cov = (1.0 - smoothstep(th, th + aa * 0.8, abs(q.y - wy))) * (1.0 - smoothstep(0.85, 1.05, ax));
  vec2 bq = (q - vec2(0.0, -s * 0.03)) / vec2(s * 0.22, s * 0.11);
  return max(cov, 1.0 - smoothstep(0.6, 1.2, length(bq))) * live;
}

// The moon's face at q (unit-disc coordinates): bright highlands, hand-placed near-side maria,
// rayed Tycho, bright Copernicus / Kepler / Aristarchus and small crater pits.
float gla_blob(vec2 q, vec2 c, vec2 r) {
  vec2 k = (q - c) / r;
  return exp(-1.4 * dot(k, k));
}
float gla_moonFace(vec2 q) {
  vec2 w = q + 0.11 * (vec2(vnoise(q * 3.1 + 2.0), vnoise(q * 3.1 + 8.5)) - 0.5);
  // Gaussian blobs summed so neighbouring maria merge into the familiar connected chain.
  float m = gla_blob(w, vec2(-0.28, 0.42), vec2(0.30, 0.26));
  m += gla_blob(w, vec2(0.12, 0.42), vec2(0.17, 0.16));
  m += gla_blob(w, vec2(0.30, 0.13), vec2(0.21, 0.18));
  m += gla_blob(w, vec2(-0.62, 0.02), vec2(0.24, 0.46));
  m += gla_blob(w, vec2(-0.20, -0.36), vec2(0.19, 0.15));
  m += gla_blob(w, vec2(-0.52, -0.42), vec2(0.10, 0.10));
  m += gla_blob(w, vec2(0.70, 0.30), vec2(0.12, 0.10));
  m += gla_blob(w, vec2(0.55, -0.12), vec2(0.13, 0.17));
  m += gla_blob(w, vec2(0.35, -0.27), vec2(0.09, 0.09));
  m += gla_blob(w, vec2(-0.05, 0.73), vec2(0.36, 0.06));
  m += 0.6 * gla_blob(w, vec2(0.0, 0.18), vec2(0.09, 0.08));
  float mar = smoothstep(0.28, 0.70, m + 0.20 * (vnoise(q * 6.0 + 1.0) - 0.5));
  float tn = vnoise(q * 11.0 + 5.0);
  float tone = (1.0 - 0.24 * mar * (0.80 + 0.20 * tn)) * (0.965 + 0.035 * tn);
  // A few distinct craters: bright rims, slightly darker floors.
  vec2 k1 = (q - vec2(0.36, -0.52)) / 0.075;
  vec2 k2 = (q - vec2(0.10, -0.62)) / 0.055;
  vec2 k3 = (q - vec2(-0.40, -0.66)) / 0.06;
  float r1 = length(k1);
  float r2 = length(k2);
  float r3 = length(k3);
  tone *= 1.0 - 0.06 * (smoothstep(1.0, 0.6, r1) + smoothstep(1.0, 0.6, r2) + smoothstep(1.0, 0.6, r3));
  tone += 0.07 * (exp(-pow((r1 - 1.0) * 5.0, 2.0)) + exp(-pow((r2 - 1.0) * 5.0, 2.0)) + exp(-pow((r3 - 1.0) * 5.0, 2.0)));
  // Rayed Tycho, bright Copernicus / Kepler / Aristarchus.
  vec2 ty = q - vec2(-0.14, -0.70);
  float ang = atan(ty.y, ty.x);
  float ray = max(sin(ang * 7.0 + 1.0) * 0.5 + sin(ang * 17.0 + 1.3) * 0.3 + sin(ang * 29.0 + 0.7) * 0.2, 0.0);
  tone += 0.07 * ray * ray * exp(-length(ty) * 3.0) + 0.22 * exp(-dot(ty, ty) / 0.0016);
  vec2 cp = q - vec2(-0.30, 0.04);
  tone += 0.16 * exp(-dot(cp, cp) / 0.0022);
  vec2 kp = q - vec2(-0.56, 0.10);
  tone += 0.10 * exp(-dot(kp, kp) / 0.0012);
  vec2 ar = q - vec2(-0.70, 0.30);
  tone += 0.20 * exp(-dot(ar, ar) / 0.0008);
  return tone;
}

vec3 scene_glacier(vec2 uv, vec3 sky) {
  float t = u_time;
  float aspect = sc_aspect();
  float aa = sc_aa();
  float li = 0.78 + 0.3 * u_intensity;

  // ---- time of day: one key light and one set of blended materials for every layer
  float D = clamp(u_day, 0.0, 1.0);
  float G = clamp(u_golden, 0.0, 1.0);
  float nv = sc_nightVis();
  // W: the sun is the key while it is up (the moon takes over again in the blue hour after sunset);
  // X: daylight materials; Xf: sky fill, which stays bright through twilight.
  float W = smoothstep(-0.07, 0.05, u_sunElev) * smoothstep(0.0, 0.5, D + 0.6 * G);
  float X = smoothstep(0.0, 0.9, D + 0.3 * G);
  float Xf = smoothstep(0.0, 0.9, D + 0.6 * G);
  float kI = smoothstep(-0.10, 0.08, u_sunElev);
  float se = clamp(u_sunElev, 0.0, 1.0);
  float sxs = clamp((u_sun.x - 0.5) * 2.6, -1.0, 1.0);
  vec3 Ls = normalize(vec3(sxs * (1.0 - 0.4 * se) - 0.22 * se, 0.14 + 0.85 * se, -0.12 + 0.55 * se));
  gla_L = normalize(mix(vec3(-0.72, 0.50, 0.48), Ls, W));
  gla_Ls = Ls;
  gla_L2 = mix(vec2(-0.80, 0.60), normalize(Ls.xy), W);
  gla_lx = clamp(-gla_L.x * 1.6, -1.0, 1.0);
  gla_X = X;
  gla_W = W;
  gla_rim = 1.0 - 0.7 * X + 0.5 * G;
  gla_shY = 0.36 - 0.9 * u_sunElev;
  gla_sunX = (u_sun.x - 0.5) * aspect;

  // Sunlight: white by day, gold at sunset, rosier at sunrise, lightly theme-tinted.
  vec3 sunC = mix(vec3(1.0, 0.96, 0.90), mix(vec3(1.0, 0.50, 0.26), vec3(1.0, 0.58, 0.56), u_dawn * 0.7), smoothstep(0.0, 0.75, G));
  sunC = mix(sunC, u_a2, 0.08);
  vec3 moonTint = mix(vec3(0.93, 0.95, 1.0), u_a2, 0.45);
  vec3 lit = mix(mix(u_a2, u_a0, 0.28) * li, sunC * (2.0 - 0.4 * G) * kI, W);
  // Shade: palette-dark at night, sky blue by day, violet / lavender around sunset / sunrise and
  // through the blue hour.
  vec3 fillD = mix(vec3(0.95, 1.32, 2.15), mix(vec3(0.58, 0.50, 1.16), vec3(0.52, 0.58, 1.26), u_dawn), G) + u_a1 * 0.08;
  vec3 fill = mix((u_c1 * 0.9 + u_c2 * 0.45 + u_a1 * 0.03 + u_a0 * 0.05) * 0.85, fillD, Xf);
  vec3 rock = mix(u_c0 * 0.45 + u_c1 * 0.18, vec3(0.17, 0.155, 0.15) + u_c1 * 0.3, X);
  // Haze: by day the real sky just above the horizon, so distant layers melt into it.
  vec3 hz = texture2D(u_skyTex, vec2(uv.x, 0.27)).rgb;
  vec3 tzRefl = texture2D(u_skyTex, vec2(uv.x, clamp(0.50 + (0.113 - uv.y) * 4.0, 0.0, 1.0))).rgb;
  gla_hz = 2.0 * hz * hz;
  vec3 haze = mix(mix(u_c1, u_c2, 0.5) * 0.9 + mix(u_a0, u_a2, 0.5) * 0.06, 2.0 * hz * hz * 0.92, Xf);
  // Alpenglow colour: rose at dawn, coral at dusk, strongest as the sun touches the horizon.
  vec3 glow = mix(vec3(0.58, 0.20, 0.28), vec3(0.68, 0.25, 0.24), 1.0 - u_dawn) * G * (1.0 - 0.45 * kI * X);

  // ---- sky: moon with a soft glow lighting the frosty air around it and a faint 22-degree ice halo
  // (night only)
  vec2 pm = sc_world(uv, 0.05);
  vec2 mc = vec2((0.165 - 0.5) * aspect, 0.785);
  float mr = 0.042;
  float md = length(pm - mc);
  vec3 col = sky;
  col += moonTint * (exp(-md / 0.55) * 0.035 + exp(-md / 0.20) * 0.06 + exp(-md / 0.07) * 0.11 + exp(-max(md - mr, 0.0) / 0.014) * 0.16) * li * nv;
  // Ice-crystal halo: a broad, faint ring with a slightly warm inner edge and a cooler outer fringe.
  float hq = (md - 0.27) / 0.022;
  col += (vec3(0.95, 0.80, 0.72) * exp(-hq * hq * 1.6) + mix(u_a0, u_a1, 0.4) * exp(-(hq - 1.2) * (hq - 1.2) * 0.8) * 0.8) * 0.032 * li * nv * smoothstep(0.30, 0.55, pm.y);
  if (md < mr + 2.0 * aa && nv > 0.001) {
    vec2 mq = (pm - mc) / mr;
    float disc = smoothstep(mr + aa * 0.8, mr - aa * 0.8, md);
    float limb = 0.86 + 0.14 * sqrt(max(1.0 - dot(mq, mq), 0.0));
    col = mix(col, moonTint * 1.95 * gla_moonFace(mq) * limb, disc * nv);
  }
  // Where the key light sits along the horizon (moon by night, sun by day).
  float keyX = mix(mc.x, gla_sunX, W);

  // A flock of choughs wheeling above the left massif by day (dark specks against the bright sky).
  float bV = smoothstep(0.30, 0.70, D + 0.5 * G);
  if (bV > 0.01 && uv.y > 0.60 && uv.y < 0.84) {
    vec2 bp = vec2((uv.x - 0.26) * aspect + 0.05 * sin(t * 0.013), uv.y - 0.705 - 0.01 * sin(t * 0.021));
    float b = gla_birds(bp, t);
    col = mix(col, mix(vec3(0.05, 0.055, 0.08), haze, 0.25), b * bV * 0.9);
  }

  // Early-out: nothing but sky (and the moon) above the highest plume.
  if (uv.y > 0.63) return col;

  float sq = mix(1.0, 1.95, smoothstep(1.3, 0.6, aspect));
  vec2 pf = sc_world(uv, 0.12); pf.x *= sq;
  vec2 pM = sc_world(uv, 0.35); pM.x *= sq;
  vec2 ph = sc_world(uv, 0.62); ph.x *= sq;
  vec2 pg = sc_world(uv, 0.92);
  float s0 = gla_swell(pg.x, 0.0);
  float gCov = sc_below(pg.y, s0);
  float hTop = gla_hills(ph.x);
  vec2 pn = gla_pines(ph.x);
  float grove = smoothstep(0.10, 0.28, abs(ph.x));
  float hSil = hTop + pn.x * grove;
  float hCov = sc_below(ph.y, hSil);
  float behind = min(1.0 - gCov, 1.0 - hCov);
  // Low sun: how much of the key the valley floor still gets (it falls into the mountains' shadow).
  float valleyLit = mix(1.0, 0.32 + 0.68 * smoothstep(0.12, 0.32, u_sunElev), W);
  gla_vl = valleyLit;

  if (behind > 0.0) {
    // ---- far range and massifs
    float fTop = gla_farEnv(pf.x) + 0.028 * (gla_ridgeD(pf.x * 6.0 + 11.0).x - 0.32);
    float fCov = sc_below(pf.y, fTop);
    vec2 E = gla_envD(pM.x);
    vec2 R = gla_ridgeD(pM.x * 5.2 + 3.0);
    float ramp = 0.05 * (0.2 + 0.8 * smoothstep(0.18, 0.42, E.x));
    float mTop = E.x + ramp * (R.x - 0.32);
    float mCov = sc_below(pM.y, mTop);
    if (fCov > 0.0 && mCov < 1.0) col = mix(col, gla_shadeFar(pf, fTop, lit, fill, haze, glow), fCov);
    // The nearer ridge between far range and massifs: faces leaning off its crests, lit on the key
    // side, a lit rim, and thick air.
    vec2 pr = sc_world(uv, 0.22); pr.x *= sq;
    if (pr.y < 0.29 && mCov < 1.0) {
      float rTop = gla_midEnv(pr.x);
      float rd = max(rTop - pr.y, 0.0);
      float rxw = pr.x - rd * (0.5 + 0.6 * sin(pr.x * 23.0));
      float rs = (gla_midEnv(rxw + 0.002) - gla_midEnv(rxw - 0.002)) / 0.004;
      float rl = smoothstep(-0.25, 0.25, rs * gla_lx + 0.08 * (sc_n1(pr.x * 60.0 + rd * 90.0) - 0.5));
      rl *= mix(1.0, smoothstep(gla_shY - 0.01, gla_shY + 0.02, pr.y), gla_W);
      vec3 rc = mix(fill * 0.34, lit * mix(0.20, 0.40, X), rl);
      rc += lit * exp(-rd / max(0.0018, aa)) * 0.06 * gla_rim + glow * 0.5 * smoothstep(0.21, 0.27, pr.y);
      col = mix(col, mix(rc, haze, mix(0.36, 0.30, X) + 0.35 * smoothstep(0.25, 0.20, pr.y)), sc_below(pr.y, rTop));
    }
    if (mCov > 0.0) col = mix(col, gla_shadeMassif(pM, mTop, E.y + ramp * R.y * 5.2, E.x, lit, fill, rock, haze, glow), mCov);
    // A bivouac hut on a spur of the right massif: by night one tiny warm window high on the face.
    vec2 bv = (pM - vec2(0.693, 0.318)) * u_res.y;
    col += vec3(1.0, 0.72, 0.42) * (smoothstep(1.6, 0.4, length(bv)) * 0.9 + exp(-length(bv) / 5.0) * 0.06) * sc_lights() * mCov;
    // Sunrise / sunset: the air just above the sunlit summits glows with the alpenglow.
    col += glow * 0.30 * exp(-max(pM.y - mTop, 0.0) / 0.035) * (1.0 - mCov) * smoothstep(0.26, 0.46, mTop);

    // A rope team of three on the gentle west ridge of the left massif's sub-peak, heading for its
    // summit: small figures against the sky by day, a string of headlamps at night (an alpine start).
    float rq = pM.x + 0.432;
    float fy = pM.y - mTop;
    if (abs(rq) < 0.024 && fy > -0.003 && fy < 0.014) {
      float px1 = 1.0 / u_res.y;
      float ci = clamp(floor(rq / 0.0095 + 0.5), -1.0, 1.0);
      float fx = rq - ci * 0.0095 - fy * 0.20;
      // Body (with a pack on the downhill side) and head; feet planted on the crest below.
      float sdB = length(vec2(fx, fy - clamp(fy, 0.0003, 0.0038))) - 0.00085;
      sdB = min(sdB, length(vec2(fx + 0.0009, fy - 0.0032)) - 0.0010);
      float sdH = length(vec2(fx - 0.0002, fy - 0.0053)) - 0.00072;
      float fig = smoothstep(px1, -px1, min(sdB, sdH));
      // The rope between them, sagging between waists.
      float rf = fract(rq / 0.0095 + 0.5);
      float ropeY = 0.0024 - 0.0014 * rf * (1.0 - rf) * 4.0;
      float rope = (1.0 - smoothstep(0.35 * px1, 1.1 * px1, abs(fy - ropeY))) * step(abs(rq), 0.0095) * 0.7;
      vec3 jacket = ci < -0.5 ? vec3(0.62, 0.10, 0.06) : (ci < 0.5 ? vec3(0.75, 0.52, 0.06) : vec3(0.08, 0.22, 0.55));
      vec3 figC = mix(vec3(0.02, 0.022, 0.035), jacket * (0.25 + 0.45 * lit.r * kI) + lit * 0.02, X * step(0.0007, fy) * step(sdB, sdH));
      col = mix(col, figC, max(fig, rope * (1.0 - fig)) * (0.35 + 0.65 * max(X, 1.0 - sc_lights())));
      // Headlamps.
      vec2 hl = vec2(fx - 0.0009, fy - 0.0054);
      col += vec3(1.0, 0.90, 0.72) * (smoothstep(1.4 * px1, 0.3 * px1, length(hl)) * 1.6 + exp(-length(hl) / 0.0028) * 0.10) * sc_lights();
    }

    // Spindrift streaming off the two highest summits: silver at night, white by day, rose at sunset.
    if (uv.y > 0.38) {
      float right = step(0.0, pM.x);
      vec2 apex = mix(vec2(-0.600, 0.484), vec2(0.520, 0.521), right);
      float pl = gla_plume(pM - apex, mix(0.20, 0.30, right), t + 13.0 * (1.0 - right)) * mix(0.75, 1.0, right);
      col += mix(moonTint * 0.44 * li, (sunC * 0.40 + glow * 0.6) * max(kI, 0.35), W) * pl;
    }

    // A sea of cloud filling the valley in three receding rows of billows; the lone far peak rises
    // out of it. Lit on the key-facing shoulders, glowing toward the moon / sun.
    if (uv.y < 0.28) {
      vec2 fp = sc_world(uv, 0.45); fp.x *= sq;
      float drift = t * 0.004;
      float fn = fbm(vec2(fp.x * 3.0 - t * 0.01, fp.y * 12.0 + t * 0.003));
      float mq2 = (fp.x - keyX * sq) / 0.40;
      // Crowns: moon-silver at night (brightest toward the moon), sunlit by day, rose at sunset.
      vec3 cloudTop = mix(mix(haze * 1.6, fill * 0.5, X * 0.5), lit * mix(0.70, 0.52, X) * valleyLit + glow * 0.5, 0.60) * (1.0 + 0.40 * exp(-mq2 * mq2));
      vec3 cBody = mix(haze * 0.80 + fill * 0.16, fill * 0.40 + haze * 0.2, X);
      float side = 0.012 * smoothstep(0.1, 0.6, abs(fp.x));
      for (int r = 0; r < 3; r++) {
        float fr = float(r);
        float bx1 = fp.x * (4.2 + fr * 0.9) + fr * 3.1 - drift * (4.2 + fr * 0.9);
        float bx2 = fp.x * 11.0 + fr * 1.7 + 0.3 - drift * 11.0;
        float bx3 = fp.x * 27.0 + fr * 5.3 - drift * 27.0;
        vec2 B1 = gla_billowD(bx1, 1.0 + fr);
        float rb = 0.196 - fr * 0.016 + side + 0.008 * (fn - 0.5);
        float ftop = rb + 0.022 * B1.x + 0.008 * gla_billow(bx2, 5.0 + fr) + 0.0025 * gla_billow(bx3, 9.0 + fr);
        float fd = ftop - fp.y;
        float cov = smoothstep(-0.0015, 0.004, fd);
        if (cov > 0.0) {
          // Each billow is a soft dome: lit across its crown and key-facing shoulder, turning to shade
          // down its far side and into the creases between billows, with a silver lining on the rim.
          float sd = clamp(0.5 + B1.y * gla_L2.x * 2.8, 0.0, 1.0);
          float tl = exp(-max(fd, 0.0) / (0.016 + 0.004 * fr));
          float crown = exp(-max(fd, 0.0) / 0.008);
          // The upper part of each row stays lighter than its foot, which sinks into the row in front.
          float rowL = smoothstep(rb - 0.03, rb + 0.012, fp.y);
          float sh = (tl * 0.42 + crown * 0.50 * (sd - 0.35) + 0.28 * rowL) * (0.80 + 0.30 * fn);
          vec3 cc = mix(cBody * (1.0 - 0.10 * fr), cloudTop * (1.0 - 0.12 * fr), sh);
          cc += cloudTop * 0.30 * exp(-max(fd, 0.0) / 0.0022) * sd;
          col = mix(col, cc * 0.88, cov * 0.95);
        }
      }
      // Loose wisps hanging just above the cloud tops (thicker valley mist at dawn).
      float wisp = fbm(vec2(fp.x * 5.0 - t * 0.02, fp.y * 30.0));
      float wq = (fp.y - 0.222 - side) / (0.014 + 0.012 * u_dawn * G);
      col += (haze * 0.35 + lit * 0.035) * smoothstep(0.5, 0.8, wisp) * exp(-wq * wq) * (1.0 + 1.5 * u_dawn * G);
    }
  }

  // ---- moraines with spruce stands
  if (hCov > 0.0 && gCov < 1.0) {
    float d = max(hTop - ph.y, 0.0);
    float s = (gla_hills(ph.x + 0.01) - gla_hills(ph.x - 0.01)) / 0.02;
    float litM = smoothstep(0.45, 0.78, (-gla_L2.x * s * 1.6 + gla_L2.y) / sqrt(1.0 + s * s * 2.56));
    vec3 lh = lit * valleyLit;
    // Snow-covered moraines: the same snow as the drifts, a little softer and hazier with distance.
    vec3 hc = gla_snowTone(d * 1.3, 0.0, litM, lit, fill, 1.0);
    hc += lh * exp(-d / max(0.002, aa)) * 0.09 * gla_rim;
    hc *= 1.0 - 0.2 * smoothstep(0.0, 0.04, d);
    // Erratic boulders strewn over the moraines (fewer in the middle): snow-capped, key side lit.
    float bxs = ph.x * 22.0;
    float bi = floor(bxs);
    float bh = hash11(bi * 5.17 + 2.0);
    if (bh < 0.42 * grove && d > 0.002) {
      float bw = 0.0045 + 0.005 * hash11(bi * 3.3 + 1.0);
      vec2 bq = vec2(ph.x - (bi + 0.25 + 0.5 * bh / 0.42) / 22.0, ph.y - hTop + 0.006 + 0.028 * hash11(bi * 1.91 + 7.0)) / vec2(bw, bw * 0.72);
      bq.x += 0.25 * bq.y;
      float bm = smoothstep(1.0, 0.78, length(bq) + 0.08 * sin(atan(bq.y, bq.x) * 3.0 + bh * 9.0)) * smoothstep(-0.55, -0.35, bq.y);
      vec3 bc = mix(rock * 0.40, rock * 1.25 + lh * 0.05, smoothstep(-0.25, 0.25, -bq.x * gla_lx + bq.y * 0.4));
      bc = mix(bc, hc * 1.12 + lh * 0.04, smoothstep(0.42, 0.55, bq.y + 0.12 * sin(bq.x * 6.0 + bh * 20.0)));
      hc = mix(hc, bc, bm);
    }
    // Trees: near-black needles at night, deep spruce green by day, a lit key-side edge.
    float tr = step(0.0005, ph.y - hTop);
    float tks = smoothstep(0.25, 0.95, -pn.y * gla_lx);
    vec3 tc = mix(rock * 0.42, vec3(0.045, 0.080, 0.070), X) + lh * mix(0.075, 0.05, X) * tks;
    // Snow lying on the drooping tiers (bands that sag toward the tips), brighter on the key side;
    // below a few pixels per tier it settles into an even frosting.
    float tpx = 300.0 / u_res.y;
    float tsn = mix(0.22, smoothstep(0.55 - tpx, 0.55 + tpx, fract((ph.y - hTop) * 230.0 + 1.5 * abs(pn.y))) * (1.0 - smoothstep(0.88, 0.98, fract((ph.y - hTop) * 230.0 + 1.5 * abs(pn.y)))), smoothstep(0.45, 0.22, tpx));
    tc = mix(tc, mix(fill * mix(0.42, 0.34, X), lh * 0.34 + fill * mix(0.30, 0.10, X), 0.3 + 0.7 * tks), tsn * 0.85);
    hc = mix(hc, tc, tr);
    hc = mix(hc, haze, 0.16);
    col = mix(col, hc, hCov);
  }

  // ---- a stone hut on the left moraine: a lit window at night, smoke curling from the chimney and
  // leaning downwind, a warm spill of window light on the snow and a blue shadow away from the key.
  vec2 hu = (ph - vec2(-0.605, gla_hills(-0.605) - 0.005)) / 0.019;
  if (hu.x > -2.5 && hu.x < 7.0 && hu.y > -1.2 && hu.y < 9.0 && gCov < 1.0) {
    float lamp = sc_lights();
    vec3 warm = vec3(1.0, 0.62, 0.30);
    vec2 hs = (hu - vec2(0.6 + 1.5 * gla_lx, -0.12)) / vec2(1.9, 0.28);
    col = mix(col, fill * mix(0.40, 0.27, X), 0.32 * exp(-dot(hs, hs)) * hCov);
    vec2 ws = (hu - vec2(1.3, -0.18)) / vec2(1.4, 0.32);
    col += warm * 0.10 * exp(-dot(ws, ws)) * lamp * hCov;
    // Smoke: rising from the chimney, widening and leaning downwind, torn into slow puffs.
    float sh = max(hu.y - 2.05, 0.0);
    float xc = 0.70 + 0.09 * sh * sh + 0.12 * sin(sh * 0.9 - t * 0.15);
    float ssd = (hu.x - xc) / (0.12 + 0.20 * sh);
    float sn = vnoise(vec2((hu.x - xc) * 1.4 / (0.6 + 0.2 * sh), sh - t * 0.20));
    float smoke = exp(-ssd * ssd) * smoothstep(0.0, 0.35, sh) * exp(-sh / 2.6) * (0.35 + 0.85 * sn);
    col = mix(col, mix(haze * 0.9 + lit * 0.32, vec3(0.86, 0.87, 0.90), X), clamp(smoke, 0.0, 1.0) * 0.55);
    vec4 hut = gla_hut(hu, 0.019 * 0.6 * u_res.y, lit * valleyLit, fill, rock, X, lamp);
    col = mix(col, mix(hut.rgb, haze, 0.12), hut.a);
    col += warm * 0.06 * exp(-length(hu - vec2(0.82, 0.54)) / 0.45) * lamp * (1.0 - 0.5 * hut.a);
  }

  // ---- foreground: snow drifts with lit crests
  vec3 lf = lit * valleyLit;
  // Cast shadows on the snow fall to the sky-lit shade colour (blue by day, never a darkened gold).
  vec3 shd = fill * mix(0.40, 0.27, X);
  if (gCov > 0.0) {
    // Sheen toward the key light: a broad glistening under the moon, tighter under the sun.
    float shq = (pg.x - keyX) / mix(0.55, 0.28, W);
    float sheen = exp(-shq * shq);
    // By day the middle of the snowfield (behind the timer controls) stays a calm mid-tone.
    float calm = 1.0 - 0.30 * X * exp(-pg.x * pg.x / 0.10);
    float s1 = gla_swell(pg.x, 1.0);
    float s2 = gla_swell(pg.x, 2.0);
    float c1 = sc_below(pg.y, s1);
    float c2 = sc_below(pg.y, s2);
    // Only the front-most drift is shaded; across its anti-aliased top edge it blends into a cheap
    // shade of the drift behind (that drift's lower, bluer part), or into the scene behind.
    float k = c2 > 0.0 ? 2.0 : (c1 > 0.0 ? 1.0 : 0.0);
    float top = k > 1.5 ? s2 : (k > 0.5 ? s1 : s0);
    float cf = k > 1.5 ? c2 : (k > 0.5 ? c1 : gCov);
    if (k > 0.5) {
      float kB = (k > 1.5 && pg.y < s1) ? 1.0 : 0.0;
      float dB = max((kB > 0.5 ? s1 : s0) - pg.y, 0.0);
      col = gla_snowTone(dB, kB, 0.55, lit, fill, calm);
    }
    float sR = k > 1.5 ? gla_swell(pg.x + 0.05, 2.0) : (k > 0.5 ? gla_swell(pg.x + 0.05, 1.0) : gla_swell(pg.x + 0.05, 0.0));
    float sl = (sR - top) / 0.05;
    col = mix(col, gla_shadeDrift(pg, k, top, sl, lit, fill, haze, sheen, calm), cf);

    // Sastrugi on the near drifts: wind-carved ridges laid out on the ground plane, so they shrink and
    // crowd toward the distance (fading before a row gets under a few pixels). Each is a shallow
    // crescent with a crisp lit crest and a soft blue lee shadow on its near side; rows are staggered
    // and some cells stay smooth.
    if (k > 0.5) {
      float zz = 1.0 / (0.235 - pg.y);
      vec2 sg = vec2(pg.x * zz * 1.7, zz * 3.2);
      float srow = floor(sg.y);
      sg.x += 0.5 * mod(srow, 2.0) + k * 3.7;
      vec2 scell = vec2(floor(sg.x), srow);
      vec2 sfr = sg - scell;
      vec2 sh2 = hash22(scell + k * 11.0);
      float sh3 = fract(sh2.x * 7.31 + sh2.y * 3.1);
      float ax = (sfr.x - 0.30 - 0.4 * sh2.y) / (0.13 + 0.26 * sh3);
      // Each ridge its own: a crescent, a shallow S or a nearly straight crest, tilted a little.
      float dyc = sfr.y - (0.62 + (sh2.y - 0.5) * 0.24 * ax - (0.10 + 0.38 * sh2.x) * ax * ax + (sh3 - 0.5) * 0.30 * ax * ax * ax);
      float pxc = 3.2 * zz * zz / u_res.y;
      float sm = smoothstep(1.0, 0.40, abs(ax)) * step(0.42, sh2.x) * smoothstep(0.32, 0.12, pxc) * smoothstep(0.004, 0.012, top - pg.y);
      float scr = (1.0 - smoothstep(0.5 * pxc, 1.5 * pxc, abs(dyc))) * sm * (0.45 + 0.55 * smoothstep(0.9, -0.9, ax * gla_lx));
      float slee = smoothstep(0.0, -0.03, dyc) * smoothstep(-0.30 * (1.0 - abs(ax)), -0.02, dyc) * sm;
      col = mix(col, col * 0.78 + shd * 0.14, slee * 0.6);
      col += lf * mix(0.09, 0.12, X) * scr * valleyLit;
    }

    // A frozen tarn in the hollow behind the middle drift: wind-polished black ice that mirrors the sky
    // (stars and all at night) and the bright snow bank along its far shore, dusted with streaks of
    // wind-blown snow and crossed by pale pressure cracks.
    float iceM = 0.0;
    vec2 tz = (pg - vec2(0.25, 0.096)) / vec2(0.20, 0.017);
    if (k < 0.5 && abs(tz.x) < 1.2 && abs(tz.y) < 1.3) {
      float tl = length(tz);
      // An irregular shore: the radius wobbles with the direction around the centre.
      vec2 tn = tz / max(tl, 1e-3);
      float rr = tl * (1.0 + 0.07 * (tn.x * tn.y * 2.0) + 0.05 * tn.y * (4.0 * tn.x * tn.x - 1.0) + 0.04 * tn.x);
      float pxr = aa * length(vec2(tz.x / 0.20, tz.y / 0.017)) / max(tl, 1e-3);
      float ice = smoothstep(1.0 + pxr * 0.7, 1.0 - pxr * 0.7, rr);
      // The snow bank's edge along the near shore catches the light.
      float nearS = smoothstep(0.1, -0.7, tz.y);
      col += lf * 0.06 * nearS * exp(-max(rr - 1.0, 0.0) / 0.05) * (1.0 - ice);
      // Nearer ice mirrors higher sky (darker at night, bluer by day), with a scatter of reflected
      // stars at night.
      float fres = mix(0.50, 0.30, X) + 0.30 * smoothstep(-1.0, 1.0, tz.y);
      vec3 iceC = mix(mix(u_c0 * 0.5 + fill * 0.10, vec3(0.10, 0.17, 0.24), X), 2.0 * tzRefl * tzRefl, fres);
      vec2 sgc = pg * 95.0;
      vec2 sid = floor(sgc);
      float shs = hash21(sid + 3.1);
      vec2 sdp = (fract(sgc) - 0.2 - 0.6 * hash22(sid)) / 95.0 * u_res.y;
      iceC += moonTint * smoothstep(1.2, 0.2, length(sdp)) * step(0.90, shs) * (shs - 0.88) * 6.0 * nv * li;
      // The far bank's reflection: a band of snow-light just inside the far shore; a thin shadow under
      // the overhanging snow of the near shore.
      iceC = mix(iceC, col * 0.75, smoothstep(0.35, 0.95, tz.y) * smoothstep(0.7, 0.97, rr) * 0.8);
      iceC *= 1.0 - 0.40 * nearS * smoothstep(0.86, 0.99, rr);
      // Pressure cracks: three long straight fractures (thin in perspective), broken along their length.
      vec3 cd3 = abs(vec3(dot(tz, vec2(0.30, 0.95)) + 0.30, dot(tz, vec2(-0.45, 0.89)) - 0.05, dot(tz, vec2(0.12, 0.99)) - 0.42));
      vec3 cp3 = aa * vec3(length(vec2(0.30 / 0.20, 0.95 / 0.017)), length(vec2(0.45 / 0.20, 0.89 / 0.017)), length(vec2(0.12 / 0.20, 0.99 / 0.017)));
      vec3 cm3 = (1.0 - smoothstep(0.4 * cp3, 1.3 * cp3, cd3)) * smoothstep(0.30, 0.45, vec3(sc_n1(tz.x * 3.1 + 1.0), sc_n1(tz.x * 2.7 + 8.0), sc_n1(tz.x * 3.5 + 4.0)));
      float cr = max(max(cm3.x, cm3.y), cm3.z);
      iceC = mix(iceC, iceC * 1.5 + lf * 0.06 + fill * 0.05, cr * 0.55);
      // Wind-blown snow lying in long streaks, thickest near the shore.
      float sn = vnoise(vec2(tz.x * 2.6 + 3.0, tz.y * 3.0 - tz.x * 1.2)) + 0.55 * rr * rr * rr - 0.18;
      float dust = smoothstep(0.52, 0.72, sn);
      iceM = ice * (1.0 - dust);
      col = mix(col, iceC, iceM);
      col = mix(col, col * 0.86 + fill * 0.04, ice * dust * (1.0 - dust) * 2.0);
    }

    // A line of bootprints wandering down the middle drift from the tent: small dimples, shaded on
    // their upper wall, with a lit lower lip.
    if (pg.x > -0.415 && pg.x < -0.20 && pg.y < s1 && pg.y > s2) {
      float fi = floor((pg.x + 0.415) / 0.0105 + 0.5);
      float xs = -0.415 + fi * 0.0105;
      float dpath = 0.003 + (xs + 0.415) * 0.20 + 0.004 * sin(xs * 23.0) + (mod(fi, 2.0) - 0.5) * 0.0028;
      float sz = 1.0 + 6.0 * (s1 - pg.y);
      vec2 fq = vec2((pg.x - xs) / (0.0024 * sz), ((s1 - pg.y) - dpath) / (0.0010 * sz));
      float fpr = (1.0 - smoothstep(0.55, 1.0, length(fq))) * smoothstep(-0.412, -0.405, pg.x);
      col = mix(col, fill * mix(0.14, 0.24, X), fpr * clamp(0.55 - 0.35 * fq.y, 0.0, 0.8));
      col += lf * 0.05 * fpr * smoothstep(0.1, 0.8, fq.y);
    }

    // A skier's twin tracks linking S-turns down the back drift from the spruces on the right,
    // widening toward the viewer (grooves: a thin shadow line on each side of the track).
    if (k < 0.5 && pg.x > 0.22 && pg.x < 0.78) {
      float dS = s0 - pg.y;
      float ph2 = dS * 230.0 + 0.6;
      float A = 0.007 + 0.20 * dS;
      float xp = 0.71 - dS * 3.2 + A * sin(ph2);
      float fp = -3.2 + 0.20 * sin(ph2) + A * 230.0 * cos(ph2);
      float nrm = sqrt(1.0 + fp * fp);
      float gdx = abs(abs(pg.x - xp) / nrm - 0.0010 - 0.022 * dS);
      float gw = 0.0003 + 0.006 * dS;
      col = mix(col, shd, 0.25 * (1.0 - smoothstep(gw, gw + aa, gdx)) * smoothstep(0.003, 0.010, dS) * smoothstep(0.075, 0.05, dS));
    }

    // Two snow-capped boulders on the left, and a big one framing the left edge of the screen on wide
    // screens and phones (where it does not crowd the others); each pixel belongs to one boulder, by x.
    float bL = -0.5 * aspect;
    bool bOn0 = aspect > 1.72 || aspect < 1.2;
    if (pg.x < max(-0.36, bL + 0.36) && pg.y < 0.16) {
      // Soft blue shadows cast down and away from the key light.
      vec2 bs0 = (pg - vec2(bL + 0.045 + 0.075 * (0.9 * gla_lx + 0.3), 0.022 - 0.030)) / vec2(0.10, 0.020);
      vec2 bs1 = (pg - vec2(-0.60 + 0.042 * (0.9 * gla_lx + 0.3), 0.070 - 0.017)) / vec2(0.055, 0.011);
      vec2 bs2 = (pg - vec2(-0.488 + 0.018 * (0.9 * gla_lx + 0.3), 0.052 - 0.007)) / vec2(0.024, 0.005);
      col = mix(col, shd, 0.36 * min(exp(-dot(bs0, bs0)) * (bOn0 ? 1.0 : 0.0) + exp(-dot(bs1, bs1)) + exp(-dot(bs2, bs2)), 1.0) * gCov);
      float bi = (bOn0 && pg.x < bL + 0.235) ? 0.0 : (pg.x < -0.523 ? 1.0 : 2.0);
      vec3 bb = bi < 0.5 ? vec3(bL + 0.045, 0.022, 0.075) : (bi < 1.5 ? vec3(-0.60, 0.070, 0.042) : vec3(-0.488, 0.052, 0.018));
      vec2 bq = (pg - bb.xy) / bb.z;
      float lcr;
      vec4 bo = gla_boulder(bq, aa / bb.z, bi * 0.31 + 0.2, lcr);
      vec3 snowB = col;
      vec3 grey = mix(rock, vec3(sc_luma(rock)), 0.5);
      vec3 rc = mix(grey * 0.38 + fill * mix(0.20, 0.10, X), grey * 1.35 + lf * mix(0.16, 0.12, X), bo.z * valleyLit);
      // Map lichen on the sunlit rock by day.
      float lich = smoothstep(0.68, 0.74, vnoise(bq * 9.0 + bi * 5.0)) * X * (1.0 - bo.y);
      rc = mix(rc, rc * vec3(1.35, 1.15, 0.65), lich * 0.45);
      vec3 capc = mix(fill * mix(0.60, 0.30, X), lf * mix(0.42, 0.50, X) + fill * mix(0.40, 0.08, X), bo.z);
      col = mix(col, mix(rc, capc, bo.y), bo.x);
      col = mix(col, snowB, bo.w * (1.0 - bo.y));
      col += lf * 0.07 * lcr * (1.0 - bo.y);
    }

    // A hare's tracks hopping across the front drift toward the spruces: groups of four prints (the
    // long hind feet side by side ahead of the two front feet, one behind the other), laid out on the
    // ground plane so the groups shrink and close up with distance.
    if (k > 1.5 && pg.x > 0.17 && pg.x < 0.66 && pg.y < 0.07) {
      float hz = 1.0 / (0.235 - pg.y);
      float hX = pg.x * hz;
      float gX = 0.95 + floor((hX - 0.95) / 0.17 + 0.5) * 0.17;
      vec2 lq = vec2(hX - gX, (hz - 4.35 - (gX - 0.95) * 0.50 - 0.07 * sin(gX * 2.7)) * 0.42);
      float pq = min(min(length((lq - vec2(0.045, 0.026)) / vec2(0.032, 0.018)), length((lq - vec2(0.045, -0.026)) / vec2(0.032, 0.018))),
                     min(length((lq - vec2(-0.040, 0.004)) / vec2(0.015, 0.016)), length((lq - vec2(-0.078, -0.008)) / vec2(0.015, 0.016))));
      float pe = hz * hz * 0.42 / u_res.y / 0.017;
      float hp = (1.0 - smoothstep(1.0 - pe, 1.0 + pe, pq)) * step(0.95, hX) * step(hX, 3.4);
      col = mix(col, fill * mix(0.16, 0.26, X), hp * 0.55);
    }

    // Tufts of dry grass along the lit crest of the middle drift on the left (straw-coloured by day).
    if (pg.x < -0.30 && abs(pg.y - s1) < 0.03 && pg.y > s2) {
      vec2 gr = gla_grass(pg, s1, t);
      vec3 grc = mix(mix(rock * 0.30, rock * 0.8 + lf * 0.10, gr.y * gr.y), mix(vec3(0.16, 0.12, 0.07), vec3(0.62, 0.50, 0.30), gr.y), X);
      col = mix(col, grc, gr.x * 0.9);
    }

    // Crust sparkle: sparse pixel-sized ice glints near the crests, twinkling slowly (and with
    // pointer parallax); more of them in sunshine.
    float d = max(top - pg.y, 0.0);
    float crest = exp(-d / (0.03 + 0.014 * k));
    vec2 gcell = pg.xy * vec2(120.0, 150.0);
    vec2 gid = floor(gcell);
    float gh = hash21(gid + 7.0 + k * 13.0);
    if (gh > 0.972 - 0.03 * sheen - 0.012 * X) {
      vec2 go = hash22(gid) * 0.7 + 0.15;
      vec2 gd = (fract(gcell) - go) / vec2(120.0, 150.0) * u_res.y;
      float gl = smoothstep(1.1, 0.0, length(gd)) + smoothstep(2.6, 0.0, length(gd)) * 0.12;
      float tw = pow(0.5 + 0.5 * sin(t * (0.5 + 1.1 * hash21(gid + 3.3)) + gh * 60.0 + u_mouse.x * 9.0), 4.0);
      col += mix(moonTint, sunC * 1.2 * valleyLit, W) * gl * (0.08 + 1.1 * tw) * (0.7 + 0.4 * u_energy) * mix(crest, 0.6, X) * smoothstep(0.003, 0.01, d) * gCov * (1.0 - iceM);
    }
  }

  // ---- a climbers' tent pitched on the back drift at the left: orange by day, glowing from its
  // lantern at night, with guy lines and a warm pool of light on the snow.
  vec2 tq = pg - vec2(-0.43, s0 - 0.0015);
  if (abs(tq.x) < 0.15 && tq.y > -0.06 && tq.y < 0.04) {
    float lamp = sc_lights() * (0.94 + 0.06 * sin(t * 2.3) * sin(t * 3.7));
    vec3 warm = vec3(1.0, 0.62, 0.30);
    // A warm pool of lantern light on the snow (spread wide and flat by the perspective), and a
    // faint glow in the air around the tent.
    float pool = exp(-length(tq * vec2(1.0, 2.6)) / 0.02) * 0.18 + exp(-length((tq + vec2(0.0, 0.006)) * vec2(1.0, 3.2)) / 0.05) * 0.10;
    pool *= smoothstep(0.15, 0.10, abs(tq.x)) * smoothstep(-0.06, -0.045, tq.y) * smoothstep(0.04, 0.028, tq.y);
    col += warm * pool * lamp * mix(1.0, 0.6, smoothstep(-0.004, 0.008, tq.y));
    // Its shadow on the snow, thrown away from the key light.
    vec2 tsq = (tq - vec2(0.016 * gla_lx, -0.002)) / vec2(0.034, 0.005);
    col = mix(col, shd, 0.40 * X * exp(-dot(tsq, tsq)) * gCov);
    float th = 0.0165;
    float hw = 0.0175;
    float ax = abs(tq.x);
    vec2 en = normalize(vec2(th, hw));
    float sd = dot(vec2(ax, tq.y - th), en);
    float cov = smoothstep(aa, -aa, sd) * smoothstep(-aa, aa, tq.y);
    // Guy lines from the ridge to pegs in the snow.
    vec2 ga = vec2(ax, tq.y) - vec2(0.0, th);
    vec2 gb = vec2(hw * 2.1, 0.0) - vec2(0.0, th);
    float gt = clamp(dot(ga, gb) / dot(gb, gb), 0.0, 1.0);
    float guy = (1.0 - smoothstep(0.3 * aa, 1.1 * aa, length(ga - gb * gt))) * 0.55;
    col = mix(col, mix(rock * 0.5, vec3(0.30, 0.28, 0.27), X), guy * (1.0 - cov));
    float sideR = smoothstep(-aa, aa, tq.x);
    float kl = mix(sideR, 1.0 - sideR, 0.5 + 0.5 * gla_lx);
    // Door: a darker triangle, half zipped open.
    float dsd = dot(vec2(ax, tq.y - th * 0.66), normalize(vec2(th * 0.66, hw * 0.32)));
    float door = smoothstep(aa, -aa, dsd);
    vec3 tc = vec3(0.78, 0.30, 0.10) * (lf * (0.12 + 0.36 * kl) + fill * 0.16) * (1.0 - 0.65 * door);
    tc += warm * lamp * mix(0.55, 1.25, door) * (0.75 + 0.25 * smoothstep(0.0, th, tq.y));
    // Snow piled along the base of the walls.
    tc = mix(tc, fill * mix(0.26, 0.34, X) + lf * 0.12, (1.0 - smoothstep(0.0, 0.0025, tq.y)) * (1.0 - door));
    col = mix(col, tc, cov);
    // A pair of skis and two poles planted upright beside the tent.
    float px1 = 1.0 / u_res.y;
    float skC = smoothstep(px1 * 0.8, -px1 * 0.8, min(gla_seg(tq, vec2(0.0410, -0.0005), vec2(0.0396, 0.0215)), gla_seg(tq, vec2(0.0436, -0.0005), vec2(0.0452, 0.0212))) - 0.00055);
    float plC = smoothstep(px1 * 0.8, -px1 * 0.8, min(gla_seg(tq, vec2(0.0490, -0.0005), vec2(0.0512, 0.0178)), gla_seg(tq, vec2(0.0522, -0.0005), vec2(0.0530, 0.0182))) - 0.00028);
    vec3 night = rock * 0.30 + lf * 0.04;
    col = mix(col, mix(night, vec3(0.62, 0.13, 0.08) * (lf * 0.5 + fill * 0.12) * 1.4, X), skC);
    col = mix(col, mix(night, vec3(0.10, 0.10, 0.12), X), plC * 0.9);
  }

  // Dawn mist pooled over the moraines.
  float mist = u_dawn * G * smoothstep(0.0, 0.03, uv.y - 0.10) * exp(-pow((uv.y - 0.155) / 0.035, 2.0));
  if (mist > 0.001) {
    float mn = vnoise(vec2(pg.x * 6.0 - t * 0.01, uv.y * 40.0));
    col = mix(col, haze * 0.95 + glow * 0.2, mist * (0.35 + 0.45 * mn) * (1.0 - gCov * 0.5));
  }

  // ---- snow-laden spruce cluster at the right edge
  float edge = 0.5 * aspect;
  float scl = clamp(aspect / 1.78, 0.55, 1.0);
  // (On narrow screens the block reaches further left, so the long low-sun shadows are not cut.)
  if (pg.x > edge - 0.48 * scl - 0.45 * (1.0 - scl) && uv.y < 0.54) {
    vec3 needles = mix(rock * 0.32 + u_c2 * 0.05, vec3(0.040, 0.075, 0.065) + u_c2 * 0.1, X);
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float off = fi == 0.0 ? 0.30 : (fi == 1.0 ? 0.215 : (fi == 2.0 ? 0.15 : (fi == 3.0 ? 0.08 : 0.02)));
      float th = fi == 0.0 ? 0.10 : (fi == 1.0 ? 0.15 : (fi == 2.0 ? 0.24 : (fi == 3.0 ? 0.19 : 0.31)));
      float bx = edge - off * scl;
      th *= mix(0.85, 1.0, scl);
      float by = 0.112 + 0.016 * sin(bx * 3.1 + 0.5) + 0.075 * smoothstep(0.30, 1.05, bx) - 0.012;
      float sw = 0.003 * sin(t * 0.35 + fi * 1.7) * smoothstep(0.3, 1.0, (pg.y - by) / th);
      vec2 cs = (pg - vec2(bx + th * (0.06 + 0.2 * G) * gla_lx, by + th * 0.01)) / vec2(th * (0.34 + 0.3 * G), th * 0.045);
      col = mix(col, shd, 0.38 * exp(-dot(cs, cs)) * gCov);
      vec4 tr = gla_spruce(pg - vec2(sw, 0.0), bx, by, th, hash11(fi * 7.3 + 1.0));
      if (tr.x > 0.0) {
        float keySide = smoothstep(-0.02, 0.03, -(pg.x - sw - bx) * gla_lx);
        vec3 tc = needles + lf * 0.07 * tr.w;
        vec3 sc = mix(fill * mix(0.38, 0.30, X) + lf * 0.04, lf * (0.22 + 0.20 * tr.z) * mix(1.0, 1.2, X), 0.2 + 0.8 * keySide);
        tc = mix(tc, sc, tr.y);
        col = mix(col, tc, tr.x);
      }
    }
  }
  return col;
}
`,
};
