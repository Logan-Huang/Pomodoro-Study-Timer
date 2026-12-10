// The frame shader for painted scenes. The painting itself is baked once into three textures
// (paint/engine.js); every frame this only relights and animates it, so the cost per frame is a
// couple of dozen texture reads however detailed the painting is:
//   u_g0  rgb daylight colour                      a coverage
//   u_g1  r,g facing (nx, ny)   b distance          a coverage
//   u_g2  r direct light  g translucency  b lamp    a coverage
// (all premultiplied by coverage). From those: sun or moon light for the time of day, haze taken
// from the live sky, lamps after dark, a mirror for water, foliage that sways, shafts of light.
//
// A painting's `look` sets the u_p* values below (see LOOK_DEFAULTS).

export const LOOK_DEFAULTS = {
  water: -1, // waterline, 0..1 up the screen (-1 = no water): bare canvas below it becomes water
  ripple: 1, // how much the reflection wobbles (0 = ice)
  waves: 0, // rolling swell lines (open sea)
  mirror: 0.85, // how reflective the water is
  waterTint: '#3d7f86', // the water's own colour
  waterBody: 0.35, // how much of that colour shows instead of reflection, toward the viewer
  haze: 0.85, // how fully the farthest paint (d = 1) dissolves into the sky
  hazeAt: 0.4, // where up the sky (0..1) the haze takes its colour from
  hazeGold: 0.25, // extra haze at sunrise / sunset
  nightLift: 0, // extra ambient light at night
  sway: 2.5, // foliage sway, pixels at 1080p
  rays: 1, // shafts of light through gaps
  bloom: 1, // glare washing over the scene near the sun
  lamp: '#ffb866', // colour of emissive paint after dark
  flicker: 0.6, // how much lamps flicker
  lampGlow: 1, // the soft halo of light in the air around lamps after dark
  moon: null, // [x in screen heights from the centre, y 0..1, radius in screen heights, brightness] or null
  saturation: 1,
  exposure: 1,
  shade: 1, // strength of the ambient (sky) light
};

export const PAINT_UNIFORMS = ['u_g0', 'u_g1', 'u_g2', 'u_gs', 'u_pWater', 'u_pTint', 'u_pHaze', 'u_pFx', 'u_pLamp', 'u_pMoon', 'u_pGrade'];

// Lighting shared by the frame shader and the moving sprites drawn over it.
export const PAINT_LIGHT = `
uniform sampler2D u_g0;
uniform sampler2D u_g1;
uniform sampler2D u_g2;
uniform vec4 u_pWater; // waterline, ripple, waves, mirror
uniform vec4 u_pTint;  // water colour, body
uniform vec4 u_pHaze;  // density, sample height, golden boost, night lift
uniform vec4 u_pFx;    // sway, rays, bloom, lamp glow
uniform vec4 u_pLamp;  // lamp colour, flicker
uniform vec4 u_pMoon;  // x, y, radius, brightness
uniform vec4 u_pGrade; // saturation, (free), exposure, shade

vec3 pt_K;        // key light (sun or moon) colour x strength
vec3 pt_A;        // ambient (sky) light
vec2 pt_src;      // where the key light is on screen (uv)
float pt_lights;  // lamps: 1 at night .. 0 by day
float pt_night;   // moonlight: 1 in full night .. 0 from dusk on

void pt_setup() {
  float g = clamp(u_golden, 0.0, 1.0);
  float sunAmt = smoothstep(-0.10, 0.06, u_sunElev);
  float moonAmt = 1.0 - smoothstep(-0.30, -0.06, u_sunElev);
  pt_night = moonAmt;
  vec3 sunK = mix(vec3(1.16, 0.64, 0.30), vec3(0.88, 0.80, 0.64), smoothstep(0.02, 0.38, u_sunElev));
  vec3 moonK = mix(vec3(0.50, 0.60, 0.84), u_a1, 0.2) * 0.40 * max(u_pMoon.w, 0.35);
  pt_K = sunK * sunAmt + moonK * moonAmt;
  vec2 moonAt = u_pMoon.z > 0.0 ? u_pMoon.xy : vec2(0.72, 0.9);
  pt_src = mix(moonAt, u_sun, sunAmt);
  // Night ambient: the theme's palette, mostly drained of colour, over a little cold blue.
  vec3 pal = mix(u_c1, u_c2, 0.5);
  vec3 nightA = (mix(vec3(dot(pal, vec3(0.3, 0.5, 0.2))), pal, 0.45) * 0.55 + vec3(0.020, 0.030, 0.050)) * (1.0 + u_pHaze.w);
  pt_A = mix(mix(nightA, vec3(0.46, 0.55, 0.70), u_day), vec3(0.60, 0.44, 0.48), g * 0.6) * u_pGrade.w;
  pt_lights = 1.0 - smoothstep(0.2, 0.7, u_day);
}

// A painted (display) colour back to the light it stands for, so that after the shared tone map a
// surface in plain daylight comes out the colour it was painted.
vec3 pt_unmap(vec3 c) {
  c = min(c, vec3(0.972));
  return -log(1.0 - pow(c, vec3(1.0417))) * 0.7407;
}

// Paint of daylight colour alb, facing/distance m1 and light/translucency/lamp m2, lit for now.
vec3 pt_light(vec3 alb, vec3 m1, vec3 m2, vec2 uv, float aspect) {
  vec2 n2 = m1.xy * 2.0 - 1.0;
  vec3 N = vec3(n2, sqrt(max(1.0 - dot(n2, n2), 0.0)));
  vec2 toL = vec2((pt_src.x - uv.x) * aspect, pt_src.y - uv.y);
  float dl = length(toL);
  vec3 L = normalize(vec3(toL / max(dl, 0.001) * 0.8, 0.6));
  float diff = max(dot(N, L), 0.0);
  float prox = exp(-dl * dl * 1.4);
  // By moonlight colours drain toward a cold grey, and leaves no longer glow through.
  alb = mix(alb, vec3(dot(alb, vec3(0.3, 0.55, 0.15))) * vec3(0.80, 0.93, 1.12), 0.5 * pt_night);
  vec3 light = pt_A * (0.8 + 0.2 * N.y) + pt_K * m2.x * (diff * 1.25 + m2.y * (0.2 + 1.1 * prox) * (1.0 - 0.6 * pt_night));
  float fl = 1.0 - u_pLamp.a * 0.3 * vnoise(vec2(u_time * 3.1, uv.x * 9.0 + uv.y * 7.0));
  light += u_pLamp.rgb * m2.z * (0.25 + 2.6 * pt_lights) * fl;
  return alb * light;
}

vec3 pt_skyRaw(vec2 uv) {
  vec4 t = texture2D(u_skyTex, clamp(uv, 0.0, 1.0));
  return 2.0 * t.rgb * t.rgb;
}

// The haze colour for a column of the screen: the live sky at the look's haze height, averaged
// sideways, so aurora rays and passing clouds tint the distance without striping it.
vec3 pt_hazeCol(float x) {
  float y = u_pHaze.y;
  return (pt_skyRaw(vec2(x, y)) * 2.0 + pt_skyRaw(vec2(x - 0.09, y)) + pt_skyRaw(vec2(x + 0.09, y))) * 0.25;
}

float pt_hazeAmt(float depth) {
  return clamp(depth * u_pHaze.x * (1.0 + u_pHaze.z * clamp(u_golden, 0.0, 1.0)), 0.0, 0.97);
}

vec3 pt_grade(vec3 col) {
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  return mix(vec3(l), col, u_pGrade.x) * u_pGrade.z;
}
`;

export const PAINT_SCENE = `
uniform sampler2D u_gs; // the bake's summary at 1/8 size, blurred: r coverage, g lamp light

// The painting at uv, lit and hazed: rgb, coverage.
vec4 pt_shade(vec2 uv, vec3 hazeCol, float aspect) {
  vec4 g0 = texture2D(u_g0, uv);
  if (g0.a < 0.004) return vec4(0.0);
  float ia = 1.0 / g0.a;
  vec3 m1 = min(texture2D(u_g1, uv).rgb * ia, 1.0);
  vec3 m2 = min(texture2D(u_g2, uv).rgb * ia, 1.0);
  vec3 col = pt_light(pt_unmap(g0.rgb * ia), m1, m2, uv, aspect);
  return vec4(mix(col, hazeCol, pt_hazeAmt(m1.z)), g0.a);
}

vec3 pt_moon(vec2 uv, float aspect) {
  if (u_pMoon.z <= 0.0) return vec3(0.0);
  float nv = 1.0 - smoothstep(0.0, 0.3, u_day + u_golden * 0.35);
  if (nv < 0.003) return vec3(0.0);
  vec2 d = vec2((uv.x - u_pMoon.x) * aspect, uv.y - u_pMoon.y);
  float r = u_pMoon.z;
  float l = length(d);
  float aa = 1.5 / u_res.y;
  float disc = smoothstep(r + aa, r - aa, l);
  vec3 tint = mix(vec3(0.92, 0.95, 1.0), u_a1, 0.12);
  vec3 col = tint * disc * (0.86 + 0.14 * vnoise(d / r * 2.6 + 4.0)) * 1.15;
  col += tint * exp(-max(l - r, 0.0) / (r * 2.2)) * 0.32 * (1.0 - disc);
  return col * nv * u_pMoon.w;
}

// Water: the scene above the waterline mirrored and rippled, the water's own colour toward the
// viewer, glitter under the light.
vec3 pt_water(vec2 uv, vec3 hazeCol, float aspect) {
  float wy = u_pWater.x;
  float ry = max(wy - uv.y, 0.0);
  float near = ry / max(wy, 0.001);
  float x = (uv.x - 0.5) * aspect;
  float persp = 1.0 / (0.03 + ry);
  float t = u_time;
  vec2 q = vec2(x * persp * 0.9, ry * persp * 14.0);
  float r1 = vnoise(q + vec2(t * 0.10, -t * 0.22)) - 0.5;
  float r2 = vnoise(q * 2.7 + vec2(-t * 0.16, t * 0.31) + 7.3) - 0.5;
  float rip = r1 + r2 * 0.5;
  float amp = u_pWater.y * (0.003 + 0.02 * near);
  vec2 m = vec2(uv.x + rip * amp * 0.7, wy + ry + rip * amp);
  vec4 s = pt_shade(m, hazeCol, aspect);
  vec3 refl = mix(skyColor(m) + pt_moon(m, aspect), s.rgb, s.a);
  vec3 body = u_pTint.rgb * (pt_A * 1.1 + pt_K * 0.35);
  float fres = u_pWater.w * mix(1.0, 1.0 - u_pTint.a, near);
  vec3 col = mix(body, refl * mix(vec3(1.0), u_pTint.rgb * 1.5, 0.3), fres);
  float sx = (uv.x - pt_src.x) * aspect;
  float path = exp(-sx * sx * (6.0 + 22.0 * (1.0 - near)));
  float gl = smoothstep(0.62, 0.95, vnoise(q * 3.1 + vec2(t * 0.5, -t * 0.9)));
  // (no glitter where the water mirrors land: the cliff stands between it and the light)
  col += pt_K * path * (gl * 1.5 + 0.10) * min(u_pWater.y + 0.25, 1.0) * (1.0 - 0.9 * s.a);
  if (u_pWater.z > 0.0) {
    float w = sin(ry * persp * 60.0 + r1 * 5.0 + x * 2.0 - t * 0.9);
    col += (pt_A + pt_K * 0.6) * smoothstep(0.86, 1.0, w) * u_pWater.z * smoothstep(0.02, 0.2, near) * 0.35;
  }
  return col * (1.0 - 0.22 * exp(-ry * 240.0));
}

// How open the path from this pixel to the light is (averaged), for shafts of light.
float pt_rays(vec2 uv, float aspect) {
  vec2 d = pt_src - uv;
  float len = length(vec2(d.x * aspect, d.y));
  d *= min(1.0, 0.6 / max(len, 0.001));
  float j = hash21(gl_FragCoord.xy);
  float acc = 0.0;
  for (int i = 0; i < 8; i++) {
    acc += texture2D(u_gs, uv + d * ((float(i) + j) * 0.125)).r;
  }
  return (1.0 - acc * 0.125) * exp(-len * 1.3);
}

vec3 sceneColor(vec2 uv, vec3 sky) {
  float aspect = u_res.x / u_res.y;
  pt_setup();
  vec3 hazeCol = pt_hazeCol(uv.x);

  // Foliage sways: translucent paint is read from a point that drifts with the wind.
  float tr = texture2D(u_g2, uv).g;
  float t = u_time;
  vec2 p = vec2(uv.x * aspect, uv.y);
  vec2 wind = vec2(sin(t * 0.9 + p.x * 3.1 + p.y * 2.3) + 0.6 * sin(t * 1.7 + p.x * 7.3 - p.y * 4.1), 0.4 * cos(t * 1.2 + p.x * 4.7 + p.y * 1.3));
  vec4 s = pt_shade(uv + wind * tr * u_pFx.x / vec2(1080.0 * aspect, 1080.0), hazeCol, aspect);

  vec3 base = sky + pt_moon(uv, aspect);
  float wy = u_pWater.x;
  if (uv.y < wy + 2.0 / u_res.y) {
    base = mix(base, pt_water(uv, hazeCol, aspect), clamp((wy - uv.y) * u_res.y + 0.5, 0.0, 1.0));
  }
  vec3 col = mix(base, s.rgb, s.a);

  // Light in the air: shafts where the way to the sun is open, and glare around it.
  vec2 toL = vec2((pt_src.x - uv.x) * aspect, pt_src.y - uv.y);
  float air = pt_rays(uv, aspect) * u_pFx.y * 0.5 + exp(-dot(toL, toL) * 3.0) * u_pFx.z * 0.35;
  col += pt_K * air * mix(0.25, 1.0, s.a);
  // Lamps glow in the air around them.
  col += u_pLamp.rgb * texture2D(u_gs, uv).g * u_pFx.w * (0.1 + 1.5 * pt_lights);
  return pt_grade(col);
}
`;

// Moving sprites (paint/engine.js draws them over the finished frame, lit the same way).
export const SPRITE_MAIN = `
uniform float u_alpha;
varying vec2 v_q;
varying vec2 v_uv;
varying vec4 v_c0;  // base colour, alpha
varying vec4 v_c1;  // tip colour, sprite
varying vec3 v_f;   // edge aa, radial gradient, grain
varying vec3 v_px;  // pixels per unit of q: across x, across y, across the diagonal
varying vec3 v_m1;  // nx, ny, distance
varying vec3 v_m2;  // lit, translucency, lamp

void main() {
  float cov;
  float tone = 0.5;
  pt_cover(v_q, v_uv, v_c1.a, v_f.x, v_px, cov, tone);
  float a = cov * v_c0.a;
  if (a < 0.004) discard;
  vec2 uv = gl_FragCoord.xy / u_res;
  float aspect = u_res.x / u_res.y;
  pt_setup();
  float g = v_f.y > 0.5 ? clamp(length(v_q), 0.0, 1.0) : v_q.y * 0.5 + 0.5;
  vec3 alb = clamp(mix(v_c0.rgb, v_c1.rgb, g) * (1.0 + (tone - 0.5) * 1.2 * v_f.z), 0.0, 1.0);
  vec3 col = pt_light(pt_unmap(alb), v_m1, v_m2, uv, aspect);
  col = mix(col, pt_hazeCol(uv.x), pt_hazeAmt(v_m1.z));
  // Hidden behind paint that is nearer than the sprite.
  vec4 g1 = texture2D(u_g1, uv);
  float hid = g1.a * step(g1.b / max(g1.a, 0.004), v_m1.z - 0.02);
  gl_FragColor = vec4(fx_post(pt_grade(col), uv), a * (1.0 - hid) * u_alpha);
}
`;

// Brush coverage and grain, shared by the bake and the moving sprites. Sprites 0-3 are exact
// shapes (rectangle, triangle, ellipse, soft blob), anti-aliased from their size in pixels; the rest
// come from the atlas.
export const BRUSH_GLSL = `
uniform sampler2D u_atlas;
void pt_cover(vec2 q, vec2 uv, float spr, float aa, vec3 px, out float cov, out float tone) {
  tone = 0.5;
  if (spr > 3.5) {
    vec4 s = texture2D(u_atlas, uv);
    vec2 e = abs(q);
    cov = s.a * (1.0 - smoothstep(0.92, 1.0, max(e.x, e.y)));
    tone = s.r / max(s.a, 0.004);
    return;
  }
// One pixel in q units along each axis.
  vec2 fw = 1.0 / max(px.xy, vec2(0.001));
  if (spr < 0.5) {
    vec2 e = (1.0 - abs(q)) / fw;
    cov = mix(1.0, clamp(min(e.x, e.y), 0.0, 1.0), aa);
  } else if (spr < 1.5) {
    cov = clamp(-(q.x + q.y) * px.z + 0.5, 0.0, 1.0);
    vec2 e = (1.0 + q) / fw;
    cov *= mix(1.0, clamp(min(e.x, e.y), 0.0, 1.0), aa);
  } else if (spr < 2.5) {
    float l = length(q);
    cov = clamp((1.0 - l) / max(length(q / max(l, 1e-4) * fw), 1e-5), 0.0, 1.0);
  } else {
    float k = max(1.0 - dot(q, q), 0.0);
    cov = k * k;
  }
}
`;
