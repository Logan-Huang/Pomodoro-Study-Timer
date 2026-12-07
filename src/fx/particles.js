// The air between the viewer and the scenery, on a DPR-aware 2D canvas above the WebGL landscape:
// ambient bokeh motes, the theme's weather (snow, fireflies with drifting pollen by day, sakura
// petals, desert dust, sea glints) and celebration bursts.
//
// Every weather particle lives at a depth z (0 far .. 1 near) that sets its size, speed, focus
// (crisp far away, soft bokeh up close), opacity and pointer parallax (matching the scenery's
// sc_world parallax, stronger in front of it). One shared wind field moves everything: a slowly
// wandering breeze plus gusts that travel across the screen from left to right; particles follow
// it with inertia. The time of day (setDaylight) sets the light: cool dim moonlight, neutral sun,
// warm low sun, and which weather shows (fireflies at dusk and night, pollen by day). Particles
// dim softly around the timer ring and the transport controls so the UI stays calm.
//
// Everything is drawn from pre-rendered sprites (rebuilt only when the palette or the light
// bucket changes) in a single rAF loop that sleeps when nothing moves.

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const sstep = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));
const pickIndex = (n) => Math.floor(Math.random() * n);
const mixRgb = (a, b, t) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.41;

function hexToRgb(hex) {
  const h = String(hex || '#ffffff').replace('#', '');
  const full = h.length === 3 ? h.replace(/./g, (c) => c + c) : h.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const DEFAULT_COLORS = ['#a78bfa', '#22d3ee', '#f472b6'];
const WEATHER_KINDS = new Set(['none', 'snow', 'fireflies', 'petals', 'dust', 'sparkle']);
const MAX_PARTICLES = 160; // ambient motes still shown + weather particles
const AMBIENT_SHARE = 0.25; // share of ambient motes kept while a weather is active
const FADE_S = 1.2; // weather crossfade duration
const WHITE = [255, 255, 255];

// Light falling on the air: cool dim moonlight -> neutral daylight, warmed by a low sun.
const MOON = [176, 194, 236];
const SUN = [255, 251, 244];
const GOLD = [255, 184, 128];
const lightRgb = (day, golden) => mixRgb(mixRgb(MOON, SUN, smooth(clamp(day, 0, 1))), GOLD, clamp(golden, 0, 1) * 0.75);

// Smooth 1D value noise (wind, wander, flutter): non-periodic, cheap, no allocation.
const NOISE = new Float32Array(512);
for (let i = 0; i < 512; i++) NOISE[i] = Math.random() * 2 - 1;
function noise1(x) {
  const fl = Math.floor(x);
  const f = x - fl;
  const a = NOISE[fl & 511];
  const b = NOISE[(fl + 1) & 511];
  return a + (b - a) * f * f * (3 - 2 * f);
}

// Canvas filters (used only while building sprites, never per frame) are missing in older Safari.
const CANVAS_FILTER = typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;

function spriteCanvas(width, height, paint) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d');
  if (g) paint(g, width, height);
  return c;
}

/** Square radial sprite from a profile: alphaAt(t) and colorAt(t) for t = 0 (centre) .. 1 (edge). */
function profileSprite(size, colorAt, alphaAt, stops = 14) {
  return spriteCanvas(size, size, (g) => {
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    for (let i = 0; i <= stops; i++) {
      const t = Math.pow(i / stops, 1.6); // denser stops near the centre, where profiles are steep
      grad.addColorStop(t, rgba(colorAt(t), clamp(alphaAt(t), 0, 1).toFixed(4)));
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  });
}

// Out-of-focus disc: nearly flat with a wide soft edge (a hint of lens bokeh, never a ring).
const bokehAlpha = (t) => (t < 0.55 ? 0.6 + 0.06 * (t / 0.55) ** 2 : 0.66 * (1 - smooth((t - 0.55) / 0.45)));
// Small point: bright core, smooth shoulder (round and soft, so it never reads as a pin-sharp star).
const dotAlpha = (t) => (t < 0.16 ? 1 : Math.pow(1 - smooth((t - 0.16) / 0.84), 2));
// Slightly soft point (mid distance).
const softAlpha = (t) => Math.exp(-t * t * 5.2) * (1 - t * t);
// Lit speck of dust or pollen: small core inside a faint halo of scattered light.
const moteAlpha = (t) => Math.min(1, Math.exp(-((t / 0.14) ** 2)) + 0.28 * Math.exp(-((t / 0.42) ** 2))) * (1 - sstep(0.85, 1, t));

/** Cherry-blossom petal (base on the left, notched tip on the right) with a lighter rim; `blur` px defocus. */
function petalSprite(base, back, blur) {
  const pad = blur ? Math.ceil(blur * 2.5) : 0;
  return spriteCanvas(64 + pad * 2, 40 + pad * 2, (g) => {
    const deep = back ? mixRgb(base, [120, 60, 96], 0.22) : base;
    const light = mixRgb(base, WHITE, back ? 0.3 : 0.58);
    const paint = (dx, dy) => {
      g.save();
      g.translate(pad + dx, pad + dy);
      g.beginPath();
      g.moveTo(4, 20);
      g.bezierCurveTo(12, 5, 38, 1, 58, 9);
      g.quadraticCurveTo(55, 15, 51, 20);
      g.quadraticCurveTo(55, 25, 58, 31);
      g.bezierCurveTo(38, 39, 12, 35, 4, 20);
      g.closePath();
      const grad = g.createRadialGradient(12, 20, 1, 18, 20, 44);
      grad.addColorStop(0, rgba(mixRgb(deep, [214, 70, 130], 0.25), 1));
      grad.addColorStop(0.45, rgba(deep, 1));
      grad.addColorStop(1, rgba(light, 1));
      g.fillStyle = grad;
      g.fill();
      g.lineWidth = 1.6;
      g.strokeStyle = rgba(light, back ? 0.35 : 0.75);
      g.stroke();
      g.globalAlpha *= back ? 0.12 : 0.2;
      g.strokeStyle = rgba(mixRgb(deep, [170, 50, 110], 0.4), 1);
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(7, 20);
      g.quadraticCurveTo(28, 18.5, 46, 20);
      g.stroke();
      g.restore();
    };
    if (!blur) return paint(0, 0);
    if (CANVAS_FILTER) {
      g.filter = `blur(${blur}px)`;
      return paint(0, 0);
    }
    // No canvas filter support: approximate the defocus with a ring of faint copies.
    for (let i = 0; i < 8; i++) {
      g.globalAlpha = 0.22;
      paint(Math.cos((i / 8) * TAU) * blur, Math.sin((i / 8) * TAU) * blur);
    }
    g.globalAlpha = 0.4;
    paint(0, 0);
  });
}

/** Sea glint: bright core with a long horizontal and a short vertical flare. */
function glintSprite(c) {
  return spriteCanvas(64, 64, (g) => {
    g.globalCompositeOperation = 'lighter';
    let grad = g.createRadialGradient(32, 32, 0, 32, 32, 14);
    grad.addColorStop(0, rgba(WHITE, 1));
    grad.addColorStop(0.22, rgba(c, 0.7));
    grad.addColorStop(0.6, rgba(c, 0.14));
    grad.addColorStop(1, rgba(c, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    grad = g.createLinearGradient(2, 0, 62, 0);
    grad.addColorStop(0, rgba(c, 0));
    grad.addColorStop(0.5, rgba(WHITE, 0.75));
    grad.addColorStop(1, rgba(c, 0));
    g.fillStyle = grad;
    g.fillRect(2, 31, 60, 2);
    grad = g.createLinearGradient(0, 24, 0, 40);
    grad.addColorStop(0, rgba(c, 0));
    grad.addColorStop(0.5, rgba(WHITE, 0.16));
    grad.addColorStop(1, rgba(c, 0));
    g.fillStyle = grad;
    g.fillRect(31.25, 24, 1.5, 16);
  });
}

/** Horizontal wisp of blown sand (drawn stretched along the wind). */
function streakSprite(c) {
  return spriteCanvas(64, 12, (g) => {
    const grad = g.createLinearGradient(0, 0, 64, 0);
    grad.addColorStop(0, rgba(c, 0));
    grad.addColorStop(0.55, rgba(c, 0.8));
    grad.addColorStop(0.8, rgba(c, 0.5));
    grad.addColorStop(1, rgba(c, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 12);
    // Soften top and bottom.
    g.globalCompositeOperation = 'destination-in';
    const v = g.createLinearGradient(0, 0, 0, 12);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(0.5, 'rgba(0,0,0,1)');
    v.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 12);
  });
}

export function initParticles(canvas) {
  if (!canvas) {
    console.warn('[fx] particles: canvas missing');
    return null;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.warn('[fx] particles: 2D context unavailable');
    return null;
  }
  const root = document.documentElement;

  let dpr = 1;
  let w = 0;
  let h = 0;
  let sz = 1; // viewport size scale for weather particles
  let palette = DEFAULT_COLORS.map(hexToRgb);
  let paletteKey = palette.join(';');
  let energy = 0.35;
  let energyShown = 0.35;
  let enabled = true;
  let reduced = root.dataset.reducedMotion === 'true';
  let destroyed = false;
  let rafId = 0;
  let lastTs = 0;
  let clock = rand(0, 400); // a fresh wind and wander pattern every load
  let motes = [];
  let sparks = [];
  let rings = [];
  let glows = [];
  let sprites = new Map();

  // Time of day, eased like the scenery (setDaylight passes the same light object and ms).
  const light = { day: 0, golden: 0, elev: -1, sunX: 0.5, sunY: -0.8, dawn: 0 };
  const LIGHT_KEYS = Object.keys(light);
  let lightFrom = { ...light };
  let lightTo = { ...light };
  let lightStart = 0;
  let lightDur = 0;
  let lightKey = '';
  let lightQ = null; // quantised light the weather sprites are tinted for

  // Pointer parallax, eased at the same rate as the scenery's u_mouse.
  const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
  let parX = 0;
  let parY = 0;

  // Wind: breeze multiplier (around 1) plus gusts travelling left to right.
  const wind = { base: 1, phase: 0 };

  // Weather: one layer per kind; layers crossfade (fade -> target) when the kind changes.
  let weatherKind = 'none';
  let layers = [];
  let shareTarget = 1;
  let shareShown = 1;
  let weatherSprites = new Map();
  let ringTimer = 0;
  const ring = { x: 0, y: 0, r: 1 };
  const ctl = { on: false, x: 0, y: 0, rx: 1, ry: 1 };

  // Pre-rendered soft radial sprites (motes, bursts) keep per-frame cost low.
  function sprite(rgb) {
    const key = rgb.join(',');
    let s = sprites.get(key);
    if (s) return s;
    s = profileSprite(64, () => rgb, (t) => (t < 0.35 ? 1 - (t / 0.35) * 0.65 : 0.35 * Math.pow(1 - (t - 0.35) / 0.65, 2)), 10);
    if (sprites.size > 40) sprites = new Map();
    sprites.set(key, s);
    return s;
  }

  function targetCount() {
    const area = Math.max(1, w * h);
    const n = Math.round(area / 26000);
    const count = clamp(n, 35, 80);
    return reduced ? Math.round(count * 0.4) : count;
  }

  function initMote(m, anywhere) {
    const depth = Math.random();
    m.x = rand(0, w);
    m.y = anywhere ? rand(0, h) : h + rand(10, 80);
    m.depth = depth;
    m.r = 1.5 + depth * depth * 16;
    m.vy = 5 + depth * 16;
    m.sway = rand(10, 34);
    m.swaySpeed = rand(0.05, 0.16);
    m.phase = rand(0, 400);
    m.twSpeed = rand(0.3, 1.1);
    m.base = 0.08 + depth * 0.22;
    m.rank = Math.random(); // motes with rank above the share hide while a weather is on
    m.color = palette[pickIndex(palette.length)];
    m.spr = sprite(m.color);
    return m;
  }

  function seedMotes() {
    const n = targetCount();
    motes.length = Math.min(motes.length, n);
    while (motes.length < n) motes.push(initMote({}, true));
  }

  // Readability: weather dims gently around the timer ring (the digits sit on top of it) and the
  // transport controls.
  function updateRing() {
    const el = document.getElementById('timer-ring');
    const r = el && el.getBoundingClientRect();
    if (r && r.width > 0 && r.height > 0) {
      ring.x = r.left + r.width / 2;
      ring.y = r.top + r.height / 2;
      ring.r = Math.max(40, r.width / 2);
    } else {
      ring.x = w / 2;
      ring.y = h * 0.46;
      ring.r = Math.max(40, Math.min(h * 0.28, w * 0.39));
    }
    const c = document.querySelector('.tv-controls');
    const cr = c && c.getBoundingClientRect();
    ctl.on = !!(cr && cr.width > 0 && cr.height > 0);
    if (ctl.on) {
      ctl.x = cr.left + cr.width / 2;
      ctl.y = cr.top + cr.height / 2;
      ctl.rx = cr.width / 2 + 24;
      ctl.ry = cr.height / 2 + 24;
    }
  }

  function calm(x, y, k) {
    let dx = (x - ring.x) / ring.r;
    let dy = (y - ring.y) / ring.r;
    const d2 = dx * dx + dy * dy;
    let c = d2 > 5 ? 0 : Math.exp(-d2 * 1.3);
    if (ctl.on) {
      dx = (x - ctl.x) / ctl.rx;
      dy = (y - ctl.y) / ctl.ry;
      const e2 = dx * dx + dy * dy;
      if (e2 < 4) c = Math.max(c, Math.exp(-e2 * 1.5) * 0.8);
    }
    return 1 - k * c;
  }

  /** Gust strength 0 .. ~1.5 at screen x: gusts sweep across from the left every 15-30 s. */
  function gustAt(x) {
    const g = noise1(wind.phase - (x / w) * 0.55 + 23.9);
    if (g <= 0.12) return 0;
    const v = (g - 0.12) / 0.88;
    return v * v * 1.5;
  }

  // Screen position of the sun (dust glows toward it; sea glints gather under it).
  const sunPx = () => light.sunX * w;
  const sunPy = () => (1 - light.sunY) * h;

  // ---------------------------------------------------------------- weather kinds
  // Each kind: counts(area) -> [main, aux]; sprites(L) for palette + quantised light L (lazy);
  // init(p, anywhere, aux) fills a particle in place; step(p, k, dt); draw(parts, alpha, spr, still).

  const WEATHER = {
    // Snow: a deep volume of flakes. Far flakes are tiny, slow, crisp and settle into the distant
    // landscape; near ones are large, soft and fly past. Moonlight makes them dim and blue,
    // sunlight crisp and white with the odd glint, a low sun warm.
    snow: {
      counts: (area) => [clamp(Math.round(area / 10500), 48, 126), 0],
      sprites(L) {
        const c = mixRgb(L.rgb, palette[1] || palette[0], 0.07);
        return {
          crisp: profileSprite(32, () => c, dotAlpha, 10),
          soft: profileSprite(64, () => c, softAlpha, 12),
          bokeh: profileSprite(64, () => c, bokehAlpha, 14),
        };
      },
      init(p, anywhere) {
        const z = Math.pow(Math.random(), 1.45);
        p.z = z;
        p.r = mix(1.4, 8, Math.pow(z, 1.6)) * rand(0.85, 1.15) * sz;
        p.fall = mix(12, 76, Math.pow(z, 1.3)) * rand(0.85, 1.15);
        p.wx = mix(3, 30, Math.pow(z, 1.3));
        p.fa = mix(6, 30, z) * rand(0.6, 1.2); // flutter: side-to-side swing as the flake tumbles
        p.fr = rand(0.9, 2);
        p.ph = rand(0, TAU);
        p.resp = mix(2.6, 1.2, z); // small flakes follow the air faster
        p.sk = z < 0.38 ? 0 : z < 0.84 ? 1 : 2; // crisp / soft / bokeh
        p.a = (z < 0.84 ? mix(0.6, 1, z / 0.84) : mix(0.45, 0.25, (z - 0.84) / 0.16)) * rand(0.85, 1.1);
        // Far flakes settle into the landscape well above the bottom edge.
        p.floor = z < 0.5 ? h * (mix(0.58, 0.96, z * 2) + rand(-0.05, 0.05)) : h * 3;
        p.glint = Math.random() < 0.2 && z < 0.8 ? rand(0, TAU) : -1;
        p.seed = rand(0, 400);
        p.x = rand(-30, w + 30);
        p.y = anywhere ? rand(-20, Math.min(h, p.floor)) : rand(-0.12 * h, -12);
        p.vx = p.wx * wind.base;
        p.vy = p.fall;
      },
      step(p, k) {
        const g = gustAt(p.x);
        const tx = p.wx * (wind.base + g) + Math.sin(p.ph) * p.fa;
        const ty = p.fall * (1 + 0.16 * Math.cos(p.ph * 1.7 + 1.1) - 0.22 * g);
        const r = Math.min(1, k * p.resp);
        p.vx += (tx - p.vx) * r;
        p.vy += (ty - p.vy) * r;
        p.x += p.vx * k;
        p.y += p.vy * k;
        p.ph += p.fr * k * (0.7 + 0.6 * noise1(clock * 0.13 + p.seed));
        if (p.x > w + 40) p.x -= w + 80;
        else if (p.x < -40) p.x += w + 80;
        if (p.y > p.floor || p.y > h + 30) this.init(p, false);
      },
      draw(parts, alpha, spr) {
        const day = light.day;
        const am = alpha * mix(0.82, 1, day);
        const fadeLen = h * 0.14;
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          const par = 0.45 + 1.6 * p.z;
          const x = p.x + parX * par;
          const y = p.y + parY * par;
          let a = p.a * am * calm(x, y, p.sk === 2 ? 0.8 : 0.5);
          if (p.z < 0.5) a *= 1 - sstep(p.floor - fadeLen, p.floor, p.y);
          if (p.glint >= 0 && day > 0.4) {
            const s = Math.sin(p.ph * 2.3 + p.glint);
            if (s > 0.93) a *= 1 + (s - 0.93) * 12 * (day - 0.4);
          }
          if (a < 0.004 || y < -30) continue; // flakes waiting above the top edge cost nothing
          const sp = p.sk === 0 ? spr.crisp : p.sk === 1 ? spr.soft : spr.bokeh;
          const d = p.r * (p.sk === 0 ? 3.2 : p.sk === 1 ? 3.6 : 4.2);
          ctx.globalAlpha = a > 1 ? 1 : a;
          ctx.drawImage(sp, x - d / 2, y - d / 2, d, d);
        }
      },
    },

    // Forest: fireflies over the meadow at dusk and night (fast rise, a held glow, slow fade, long
    // dark spells, some double flashes, rising a little while lit); by day, seed fluff and pollen
    // drifting through the sunlight instead.
    fireflies: {
      counts: (area) => [clamp(Math.round(area / 24000), 18, 44), clamp(Math.round(area / 34000), 12, 36)],
      sprites(L) {
        const pc = mixRgb(L.rgb, [255, 230, 168], 0.6);
        return {
          glow: profileSprite(
            64,
            (t) => mixRgb([255, 255, 226], [190, 236, 92], sstep(0, 0.2, t)),
            (t) => Math.min(1, Math.exp(-((t / 0.045) ** 2)) + 0.5 * Math.exp(-((t / 0.15) ** 2)) + 0.16 * Math.exp(-((t / 0.42) ** 2))) * (1 - sstep(0.8, 1, t)),
            24,
          ),
          bokeh: profileSprite(64, () => [214, 244, 120], (t) => bokehAlpha(t) * 0.8 + 0.25 * Math.exp(-((t / 0.3) ** 2)), 14),
          pollen: profileSprite(32, () => pc, (t) => (0.9 * Math.exp(-((t / 0.28) ** 2)) + 0.14 * Math.exp(-((t / 0.6) ** 2))) * (1 - sstep(0.85, 1, t)), 12),
          fluff: profileSprite(64, () => pc, bokehAlpha, 14),
        };
      },
      init(p, anywhere, aux) {
        p.aux = !!aux;
        if (aux) {
          const z = Math.pow(Math.random(), 1.6);
          p.z = z;
          p.x = anywhere ? rand(-20, w + 20) : rand(-60, -20);
          p.y = h * (0.44 + 0.54 * (1 - Math.pow(Math.random(), 1.3))); // over the trees, not the open sky
          p.r = mix(1.8, 6, Math.pow(z, 1.4)) * sz * rand(0.8, 1.2);
          p.wx = mix(4, 32, z);
          p.rise = rand(-3, 2.5) * mix(0.5, 1.6, z);
          p.bob = mix(2, 9, z);
          p.ph = rand(0, TAU);
          p.fr = rand(0.25, 0.6);
          p.a = rand(0.5, 0.9) * (z > 0.85 ? 0.45 : 1);
          p.seed = rand(0, 400);
          p.vx = p.wx * wind.base;
          p.vy = 0;
          return;
        }
        const z = Math.pow(Math.random(), 1.2);
        p.z = z;
        const side = Math.random();
        p.hx = w * (side < 0.42 ? rand(-0.02, 0.38) : side < 0.84 ? rand(0.62, 1.02) : rand(0.3, 0.7));
        p.hy = h * clamp(0.6 + 0.34 * z + rand(-0.05, 0.05), 0.5, 0.97);
        p.x = p.hx + rand(-40, 40);
        p.y = p.hy + rand(-20, 20);
        p.vx = 0;
        p.vy = 0;
        p.th = rand(0, TAU);
        p.sp = mix(7, 18, z) * rand(0.7, 1.3);
        p.seed = rand(0, 400);
        p.size = mix(56, 110, z) * sz * rand(0.85, 1.15);
        p.peak = rand(0.6, 1) * (z > 0.82 ? 0.45 : 1);
        p.dark = rand(1.2, 4.5);
        p.dbl = Math.random() < 0.2;
        p.ft = anywhere ? rand(-p.dark, 2.6) : -p.dark * Math.random();
        p.lit = Math.random() < 0.45; // shown glowing in a still frame
      },
      // Glow envelope over time since the flash began: eased rise, a held glow, slow fade.
      flash(p) {
        const t = p.ft;
        if (t <= 0) return 0;
        let b = t < 0.4 ? smooth(t / 0.4) : t < 0.9 ? 1 : Math.exp(-(t - 0.9) / 0.45);
        if (p.dbl && t > 1.3) {
          const u = t - 1.3;
          b = Math.max(b, (u < 0.3 ? smooth(u / 0.3) : u < 0.6 ? 1 : Math.exp(-(u - 0.6) / 0.4)) * 0.7);
        }
        return b;
      },
      step(p, k) {
        if (p.aux) {
          const g = gustAt(p.x);
          const tx = p.wx * (wind.base + g) * (0.65 + 0.35 * noise1(clock * 0.2 + p.seed));
          const ty = p.rise + Math.cos(p.ph) * p.bob - g * 6 * (0.5 + p.z);
          const r = Math.min(1, k * 1.5);
          p.vx += (tx - p.vx) * r;
          p.vy += (ty - p.vy) * r;
          p.x += p.vx * k;
          p.y += p.vy * k;
          p.ph += p.fr * k;
          if (p.x > w + 30) this.init(p, false, true);
          if (p.y < -30) p.y += h + 60;
          else if (p.y > h + 30) p.y -= h + 60;
          return;
        }
        p.ft += k;
        if (p.ft > (p.dbl ? 3.6 : 3)) {
          p.ft = -p.dark * rand(0.7, 1.3);
          if (Math.random() < 0.3) {
            p.hx = clamp(p.hx + rand(-90, 90) * sz, -0.04 * w, 1.04 * w);
            p.hy = clamp(p.hy + rand(-30, 30) * sz, 0.5 * h, 0.97 * h);
          }
        }
        p.th += noise1(clock * 0.3 + p.seed) * 1.3 * k;
        const b = this.flash(p);
        const tx = Math.cos(p.th) * p.sp + (p.hx - p.x) * 0.05 + gustAt(p.x) * 10 * (0.4 + p.z);
        const ty = Math.sin(p.th) * p.sp * 0.55 + (p.hy - p.y) * 0.08 - b * 8 * (0.5 + p.z);
        const r = Math.min(1, k * 1.2);
        p.vx += (tx - p.vx) * r;
        p.vy += (ty - p.vy) * r;
        p.x += p.vx * k;
        p.y += p.vy * k;
      },
      draw(parts, alpha, spr, still) {
        const day = light.day;
        // Fireflies belong to dusk and night; mornings hand over to pollen sooner.
        const ffA = alpha * (1 - (light.dawn ? sstep(0.06, 0.5, day) : sstep(0.2, 0.85, day)));
        const poA = alpha * sstep(0.3, 0.85, day);
        if (poA > 0.004) {
          ctx.globalCompositeOperation = 'source-over';
          // Specks toward the sun catch more light (forward scattering).
          const sx = sunPx();
          const sy = sunPy();
          const sig = 1 / (h * h * 0.35);
          const sunUp = sstep(-0.05, 0.1, light.elev);
          for (let i = 0; i < parts.length; i++) {
            const p = parts[i];
            if (!p.aux) continue;
            const par = 0.45 + 1.6 * p.z;
            const x = p.x + parX * par;
            const y = p.y + parY * par;
            const near = p.z > 0.85;
            const dx = x - sx;
            const dy = y - sy;
            const fwd = 0.75 + 0.9 * sunUp * Math.exp(-(dx * dx + dy * dy) * sig);
            // Above the skyline (about half-way up) they would read as daytime stars, so they fade out there.
            const a = p.a * poA * fwd * sstep(0.4 * h, 0.58 * h, y) * (0.78 + 0.22 * Math.sin(p.ph * 2.1 + p.seed)) * calm(x, y, near ? 0.8 : 0.5);
            if (a < 0.004) continue;
            const d = p.r * 5;
            ctx.globalAlpha = a > 1 ? 1 : a;
            ctx.drawImage(near ? spr.fluff : spr.pollen, x - d / 2, y - d / 2, d, d);
          }
        }
        if (ffA > 0.004) {
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < parts.length; i++) {
            const p = parts[i];
            if (p.aux) continue;
            const b = still ? (p.lit ? 0.6 : 0) : this.flash(p);
            if (b < 0.01) continue;
            const par = 0.45 + 1.6 * p.z;
            const x = p.x + parX * par;
            const y = p.y + parY * par;
            const a = ffA * b * p.peak * calm(x, y, 0.55);
            if (a < 0.004) continue;
            ctx.globalAlpha = a > 1 ? 1 : a;
            if (p.z > 0.82) {
              const d = p.size * 0.5;
              ctx.drawImage(spr.bokeh, x - d / 2, y - d / 2, d, d);
            } else {
              const d = p.size;
              ctx.drawImage(spr.glow, x - d / 2, y - d / 2, d, d);
            }
          }
        }
      },
    },

    // Sakura: petals tumbling down from the upper left on the breeze. Far petals are small, slow and
    // faint; near ones large and out of focus. Gusts lift and hurry them; moonlight cools them.
    petals: {
      counts: (area) => [clamp(Math.round(area / 40000), 14, 38), 0],
      sprites(L) {
        const tint = palette[0];
        const k = mix(0.8, 1, smooth(L.day));
        const lit = [[255, 183, 211], [247, 158, 196], [255, 210, 227]].map((c, i) => {
          const base = mixRgb(c, tint, i === 2 ? 0.1 : 0.18);
          const tinted = base.map((v, j) => (v * L.rgb[j]) / 255);
          return mixRgb(base, tinted, 0.7).map((v) => Math.round(v * k));
        });
        return {
          front: lit.map((c) => petalSprite(c, false, 0)),
          back: lit.map((c) => petalSprite(c, true, 0)),
          frontBlur: lit.map((c) => petalSprite(c, false, 2.4)),
          backBlur: lit.map((c) => petalSprite(c, true, 2.4)),
        };
      },
      init(p, anywhere) {
        const z = Math.pow(Math.random(), 1.35);
        p.z = z;
        p.len = mix(9, 32, Math.pow(z, 1.4)) * sz * rand(0.85, 1.15);
        p.blur = z > 0.8;
        p.fall = mix(9, 44, z) * rand(0.8, 1.2);
        p.wx = mix(10, 60, z);
        p.rot = rand(0, TAU);
        p.vr = rand(0.25, 1) * (Math.random() < 0.5 ? -1 : 1);
        p.flip = rand(0, TAU);
        p.vf = rand(0.8, 2.1);
        p.gl = rand(0, TAU);
        p.gf = rand(0.5, 1.1);
        p.ga = mix(4, 26, z) * (Math.random() < 0.6 ? 1 : 0.3);
        p.axis = Math.random() < 0.5;
        p.a = (p.blur ? 0.62 : mix(0.42, 0.95, z / 0.8)) * rand(0.85, 1);
        p.v = pickIndex(3);
        p.seed = rand(0, 400);
        if (anywhere) {
          p.x = rand(-0.05 * w, w);
          p.y = rand(-0.05 * h, h);
        } else if (Math.random() < w / (w + h * 0.8)) {
          p.x = w * Math.pow(Math.random(), 1.6) * 0.95 - 0.25 * w;
          p.y = rand(-60, -20);
        } else {
          p.x = rand(-60, -20);
          p.y = rand(-0.05 * h, h * 0.75);
        }
        p.vx = p.wx * wind.base;
        p.vy = p.fall;
      },
      step(p, k) {
        const g = gustAt(p.x);
        // Petals sink faster edge-on, float when they catch the air face-on, and glide side to side.
        const edge = 1 - Math.abs(Math.cos(p.flip));
        const tx = p.wx * (wind.base + g) + Math.cos(p.gl) * p.ga;
        const ty = p.fall * (0.55 + 0.9 * edge - 0.5 * g);
        const r = Math.min(1, k * 1.6);
        p.vx += (tx - p.vx) * r;
        p.vy += (ty - p.vy) * r;
        p.x += p.vx * k;
        p.y += p.vy * k;
        p.rot += (p.vr + Math.sin(p.gl) * 0.8) * k;
        p.flip += p.vf * (0.75 + 0.5 * noise1(clock * 0.25 + p.seed)) * k;
        p.gl += p.gf * k;
        if (p.x > w + 50 || p.y > h + 50) this.init(p, false);
      },
      draw(parts, alpha, spr) {
        const am = alpha * mix(0.82, 1, light.day);
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          const par = 0.45 + 1.6 * p.z;
          const x = p.x + parX * par;
          const y = p.y + parY * par;
          if (x < -40 || y < -40) continue; // petals waiting to blow in from the top / left
          const c = Math.cos(p.flip);
          const ax = Math.max(0.1, Math.abs(c));
          const a = am * p.a * (0.7 + 0.3 * ax) * calm(x, y, p.blur ? 0.8 : 0.5);
          if (a < 0.004) continue;
          const cs = Math.cos(p.rot) * dpr;
          const sn = Math.sin(p.rot) * dpr;
          if (p.axis) ctx.setTransform(cs * ax, sn * ax, -sn, cs, dpr * x, dpr * y);
          else ctx.setTransform(cs, sn, -sn * ax, cs * ax, dpr * x, dpr * y);
          ctx.globalAlpha = a;
          const sp = (c < 0 ? (p.blur ? spr.backBlur : spr.back) : p.blur ? spr.frontBlur : spr.front)[p.v];
          const L = (p.len * sp.width) / 64;
          const H = (p.len * sp.height) / 64;
          ctx.drawImage(sp, -L / 2, -H / 2, L, H);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      },
    },

    // Desert: fine dust hanging over the sand that glows when backlit by a low sun (forward
    // scattering), wisps of sand lifted along the ground by gusts, and a few defocused motes.
    dust: {
      counts: (area) => [clamp(Math.round(area / 16500), 28, 70), clamp(Math.round(area / 90000), 8, 14)],
      sprites(L) {
        const warm = [[255, 208, 156], [255, 186, 142], [255, 226, 180]];
        const tint = (c, i) => mixRgb(mixRgb(c, palette[i % palette.length], 0.18), L.rgb, 0.3);
        const sand = mixRgb(mixRgb([232, 196, 152], L.rgb, 0.45), WHITE, 0.15);
        return {
          mote: warm.map((c, i) => profileSprite(32, () => tint(c, i), moteAlpha, 12)),
          bokeh: [0, 1].map((i) => profileSprite(96, () => tint([255, 196, 150], i), bokehAlpha, 16)),
          streak: streakSprite(sand),
        };
      },
      init(p, anywhere, aux) {
        p.aux = !!aux;
        p.seed = rand(0, 400);
        if (aux) {
          p.wisp = Math.random() < 0.65;
          if (p.wisp) {
            p.z = rand(0.6, 1);
            p.x = anywhere ? rand(-0.2 * w, w) : rand(-0.35 * w, -40);
            p.y = h * mix(0.84, 1.0, p.z) + rand(-6, 6);
            p.len = mix(26, 70, p.z) * sz * rand(0.8, 1.2);
            p.th = mix(2.2, 4.5, p.z) * sz;
            p.wx = mix(60, 150, p.z);
            p.a = rand(0.1, 0.22);
            p.vx = p.wx * 0.3;
            return;
          }
          p.z = rand(0.85, 1);
          p.x = rand(-40, w + 40);
          p.y = h * rand(0.48, 0.96);
          p.r = rand(14, 34) * sz;
          p.wx = rand(3, 9);
          p.a = rand(0.05, 0.11);
          p.u = anywhere ? Math.random() : 0;
          p.dur = rand(16, 30);
          p.v = pickIndex(2);
          return;
        }
        const yy = 1 - Math.pow(Math.random(), 1.5);
        p.y0 = h * (0.4 + 0.6 * yy);
        p.z = clamp(yy * 0.75 + Math.random() * 0.35 - 0.05, 0, 1);
        p.r = mix(1.6, 5, Math.pow(p.z, 1.4)) * sz * rand(0.8, 1.2);
        p.wx = mix(3, 34, p.z);
        p.bob = mix(2, 12, p.z);
        p.ph = rand(0, TAU);
        p.fr = rand(0.12, 0.4);
        p.a = rand(0.35, 0.8);
        p.tw = rand(0.2, 0.6);
        p.lift = 0;
        p.v = pickIndex(3);
        p.x = anywhere ? rand(-10, w + 10) : -10;
        p.y = p.y0;
        p.vx = p.wx * wind.base;
      },
      step(p, k) {
        if (p.aux) {
          if (p.wisp) {
            const g = gustAt(p.x);
            p.g = g;
            const tx = p.wx * (0.2 + 0.9 * g);
            p.vx += (tx - p.vx) * Math.min(1, k * 1.2);
            p.x += p.vx * k;
            if (p.x > w + p.len + 20) this.init(p, false, true);
            return;
          }
          p.u += k / p.dur;
          p.x += p.wx * wind.base * k;
          if (p.u >= 1 || p.x > w + 60) this.init(p, false, true);
          return;
        }
        const g = gustAt(p.x);
        const tx = p.wx * (wind.base + g) * (0.7 + 0.3 * noise1(clock * 0.17 + p.seed));
        p.vx += (tx - p.vx) * Math.min(1, k * 1.4);
        p.x += p.vx * k;
        p.ph += p.fr * k;
        p.lift += (g * 16 * p.z - p.lift) * Math.min(1, k * 0.8);
        p.y = p.y0 + Math.sin(p.ph) * p.bob + noise1(clock * 0.1 + p.seed) * p.bob * 0.8 - p.lift;
        if (p.x > w + 12) p.x -= w + 24;
      },
      draw(parts, alpha, spr) {
        const day = light.day;
        const gold = light.golden;
        const sx = sunPx();
        const sy = sunPy();
        const sig = 1 / (h * h * 0.45);
        const sunUp = sstep(-0.08, 0.05, light.elev);
        const base = alpha * mix(0.38, 0.8, Math.max(day, gold)); // dust only glows in sunlight
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          if (p.aux && p.wisp) continue;
          const par = 0.45 + 1.6 * p.z;
          const x = p.x + parX * par;
          const y = p.y + parY * par;
          const dx = x - sx;
          const dy = y - sy;
          const fwd = 1 + 3 * gold * sunUp * Math.exp(-(dx * dx + dy * dy) * sig);
          if (p.aux) {
            const a = base * p.a * Math.sin(Math.PI * clamp(p.u, 0, 1)) * fwd * calm(x, y, 0.8);
            if (a < 0.004) continue;
            const d = p.r * 2;
            ctx.globalAlpha = a > 1 ? 1 : a;
            ctx.drawImage(spr.bokeh[p.v], x - d / 2, y - d / 2, d, d);
            continue;
          }
          const a = base * p.a * fwd * (0.75 + 0.25 * Math.sin(clock * p.tw + p.ph * 3)) * calm(x, y, 0.5);
          if (a < 0.004) continue;
          const d = p.r * (4.6 + 0.5 * fwd); // backlit motes bloom a little
          ctx.globalAlpha = a > 1 ? 1 : a;
          ctx.drawImage(spr.mote[p.v], x - d / 2, y - d / 2, d, d);
        }
        // Wisps of sand: only while a gust is passing over them.
        ctx.globalCompositeOperation = 'source-over';
        const wa = alpha * mix(0.45, 1, day);
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          if (!p.aux || !p.wisp) continue;
          const a = wa * p.a * sstep(0.12, 0.8, p.g || 0) * calm(p.x, p.y, 0.6);
          if (a < 0.004) continue;
          const par = 0.45 + 1.6 * p.z;
          const L = p.len * (0.7 + 0.5 * (p.g || 0));
          ctx.globalAlpha = a > 1 ? 1 : a;
          ctx.drawImage(spr.streak, p.x + parX * par - L, p.y + parY * par - p.th / 2, L, p.th);
        }
      },
    },

    // Sea: glints twinkling on the water, smaller and denser toward the horizon, gathering into a
    // glitter path under a well-risen sun, cool silver under the night sky; plus a few defocused
    // glints close to the viewer.
    sparkle: {
      counts: (area) => [clamp(Math.round(area / 12000), 30, 100), clamp(Math.round(area / 150000), 3, 8)],
      sprites(L) {
        const c = mixRgb(mixRgb([226, 246, 255], palette[0], 0.15), L.rgb, 0.55);
        return {
          glint: glintSprite(c),
          bokeh: profileSprite(64, () => mixRgb(c, WHITE, 0.3), bokehAlpha, 14),
        };
      },
      place(p) {
        const yn = Math.pow(Math.random(), 1.5); // 0 horizon .. 1 viewer
        p.y = h * (0.705 + 0.29 * yn);
        p.s = (0.45 + 1.0 * yn) * sz;
        p.z = 0.2 + 0.6 * yn;
        // A glitter path only under a well-risen sun (a low one hides behind the coast and haze).
        const sunUp = sstep(0.15, 0.4, light.elev) * (light.sunX > -0.1 && light.sunX < 1.1 ? 1 : 0);
        if (Math.random() < sunUp * 0.6) {
          const spread = w * (0.025 + 0.15 * yn) * (0.5 + clamp(light.elev, 0, 1));
          p.x = sunPx() + gauss() * spread;
          p.peak = rand(0.75, 1);
        } else {
          p.x = rand(0, w);
          p.peak = rand(0.35, 0.75);
        }
        p.still = Math.random() < 0.3;
      },
      init(p, anywhere, aux) {
        p.aux = !!aux;
        if (aux) {
          p.z = 1;
          const sunUp = sstep(0.15, 0.4, light.elev);
          p.x = Math.random() < sunUp * 0.7 ? sunPx() + gauss() * w * 0.12 : rand(0, w);
          p.y = h * rand(0.88, 1.02);
          p.r = rand(12, 26) * sz;
          p.u = anywhere ? Math.random() : 0;
          p.dur = rand(3.5, 7);
          p.a = rand(0.08, 0.16);
          return;
        }
        p.u = Math.random();
        p.period = rand(1.8, 4.5);
        this.place(p);
      },
      step(p, k) {
        if (p.aux) {
          p.u += k / p.dur;
          p.x += 2 * k;
          if (p.u >= 1) this.init(p, false, true);
          return;
        }
        p.u += k / p.period;
        p.x += 3 * k;
        if (p.u >= 1) {
          p.u -= 1;
          this.place(p);
        }
      },
      draw(parts, alpha, spr, still) {
        const am = alpha * mix(0.95, 0.85, light.day);
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          const par = 0.45 + 1.6 * p.z;
          const x = p.x + parX * par;
          const y = p.y + parY * par;
          if (p.aux) {
            const e = Math.sin(Math.PI * clamp(p.u, 0, 1));
            const a = am * p.a * e * e * calm(x, y, 0.8);
            if (a < 0.004) continue;
            const d = p.r * 2;
            ctx.globalAlpha = a;
            ctx.drawImage(spr.bokeh, x - d / 2, y - d / 2, d, d);
            continue;
          }
          let b;
          if (still) b = p.still ? p.peak * 0.55 : 0;
          else {
            const e = (p.u - 0.5) / 0.13;
            b = Math.exp(-e * e) * p.peak;
          }
          if (b < 0.02) continue;
          const d = 30 * p.s;
          ctx.globalAlpha = am * b * calm(x, y, 0.5);
          ctx.drawImage(spr.glint, x - d / 2, y - d * 0.3, d, d * 0.6);
        }
      },
    },
  };
  for (const key of Object.keys(WEATHER)) WEATHER[key].blend = key === 'snow' || key === 'petals' ? 'source-over' : 'lighter';

  function weatherCounts(kind) {
    const def = WEATHER[kind];
    if (!def) return [0, 0];
    let [n, m] = def.counts(Math.max(1, w * h));
    const room = MAX_PARTICLES - Math.ceil(targetCount() * AMBIENT_SHARE);
    m = Math.min(m, room);
    n = Math.max(0, Math.min(n, room - m));
    if (reduced) {
      n = Math.round(n * 0.4);
      m = Math.round(m * 0.5);
    }
    return [n, m];
  }

  function fillLayer(layer, anywhere) {
    const def = WEATHER[layer.kind];
    const [n, m] = weatherCounts(layer.kind);
    const main = layer.parts.filter((p) => !p.aux).slice(0, n);
    const aux = layer.parts.filter((p) => p.aux).slice(0, m);
    while (main.length < n) {
      const p = {};
      def.init(p, anywhere, false);
      main.push(p);
    }
    while (aux.length < m) {
      const p = {};
      def.init(p, anywhere, true);
      aux.push(p);
    }
    layer.parts = aux.concat(main); // aux (bokeh, pollen, wisps) draws behind
  }

  const X_KEYS = ['x', 'hx'];
  const Y_KEYS = ['y', 'hy', 'y0', 'floor'];
  function rescaleWeather(sx, sy) {
    for (const l of layers) {
      for (const p of l.parts) {
        for (const k of X_KEYS) if (k in p) p[k] *= sx;
        for (const k of Y_KEYS) if (k in p) p[k] *= sy;
      }
    }
  }

  // Sprites per kind, palette and light bucket; each layer keeps its set until one of those changes.
  function weatherSpritesFor(layer) {
    if (layer.spr && layer.sprPal === paletteKey && layer.sprLight === lightKey) return layer.spr;
    const key = layer.kind + '|' + paletteKey + '|' + lightKey;
    let s = weatherSprites.get(key);
    if (!s) {
      if (weatherSprites.size > 16) weatherSprites = new Map();
      s = WEATHER[layer.kind].sprites(lightQ);
      weatherSprites.set(key, s);
    }
    layer.spr = s;
    layer.sprPal = paletteKey;
    layer.sprLight = lightKey;
    return s;
  }

  function settleWeather() {
    for (const l of layers) l.fade = l.target;
    layers = layers.filter((l) => l.fade > 0);
    shareShown = shareTarget;
  }

  function updateLightKey() {
    const dq = Math.round(light.day * 12) / 12;
    const gq = Math.round(light.golden * 6) / 6;
    const key = dq + ':' + gq;
    if (key === lightKey && lightQ) return;
    lightKey = key;
    lightQ = { day: dq, golden: gq, rgb: lightRgb(dq, gq) };
  }

  function stepLight() {
    if (lightDur <= 0) return;
    const t = clamp((performance.now() - lightStart) / lightDur, 0, 1);
    const e = smooth(t);
    for (const k of LIGHT_KEYS) light[k] = k === 'dawn' ? lightTo.dawn : mix(lightFrom[k], lightTo[k], e);
    if (t >= 1) lightDur = 0;
    updateLightKey();
  }

  function stepWeather(dt) {
    const k = dt * (0.9 + energyShown * 0.2);
    wind.base = 0.8 + 0.32 * noise1(clock * 0.019 + 3.7) + 0.14 * noise1(clock * 0.061 + 11.3);
    wind.phase = clock * 0.085;
    const fadeStep = dt / FADE_S;
    shareShown += clamp(shareTarget - shareShown, -fadeStep, fadeStep);
    let gone = false;
    for (const l of layers) {
      l.fade += clamp(l.target - l.fade, -fadeStep, fadeStep);
      if (l.fade <= 0 && l.target === 0) gone = true;
      const def = WEATHER[l.kind];
      const parts = l.parts;
      for (let i = 0; i < parts.length; i++) def.step(parts[i], k, dt);
    }
    if (gone) layers = layers.filter((l) => l.fade > 0 || l.target > 0);
    if (layers.length) {
      ringTimer -= dt;
      if (ringTimer <= 0) {
        ringTimer = 1.5;
        updateRing();
      }
    }
  }

  function drawWeather(still) {
    for (const l of layers) {
      const alpha = smooth(clamp(l.fade, 0, 1));
      if (alpha <= 0.003) continue;
      const def = WEATHER[l.kind];
      ctx.globalCompositeOperation = def.blend;
      def.draw(l.parts, alpha, weatherSpritesFor(l), still);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
  }

  // ---------------------------------------------------------------- core loop

  function resize() {
    const ow = w;
    const oh = h;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth || 1;
    h = window.innerHeight || 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sz = clamp(Math.sqrt(w * h) / 1100, 0.75, 1.3);
    seedMotes();
    if (ow && oh && (ow !== w || oh !== h)) rescaleWeather(w / ow, h / oh);
    for (const l of layers) fillLayer(l, true);
    updateRing();
    render(true);
  }

  let resizeTimer = 0;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 150);
  }

  function onPointer(ev) {
    mouse.tx = ev.clientX / (w || 1);
    mouse.ty = 1 - ev.clientY / (h || 1);
  }

  function hasBurst() {
    return sparks.length > 0 || rings.length > 0 || glows.length > 0;
  }

  function ambientVisible() {
    return enabled && root.dataset.particles !== 'off';
  }

  function needsLoop() {
    if (destroyed || document.hidden) return false;
    if (hasBurst()) return true;
    return ambientVisible() && !reduced;
  }

  function step(dt) {
    clock += dt;
    energyShown += (energy - energyShown) * Math.min(1, dt * 1.5);
    stepLight();
    if (!reduced) {
      const r = Math.min(1, dt * 2);
      mouse.x += (mouse.tx - mouse.x) * r;
      mouse.y += (mouse.ty - mouse.y) * r;
    }
    const speed = 0.55 + energyShown * 0.9;
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.y -= m.vy * speed * dt;
      m.phase += m.swaySpeed * dt;
      if (m.y < -m.r * 2) initMote(m, false);
    }
    if (ambientVisible() && !reduced) stepWeather(dt);
    else settleWeather();
    let n = 0;
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) continue;
      const drag = Math.pow(s.drag, dt * 60);
      s.vx *= drag;
      s.vy = s.vy * drag + s.g * dt;
      s.px = s.x;
      s.py = s.y;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      sparks[n++] = s;
    }
    sparks.length = n;
    n = 0;
    for (let i = 0; i < rings.length; i++) {
      rings[i].t += dt;
      if (rings[i].t < rings[i].dur) rings[n++] = rings[i];
    }
    rings.length = n;
    n = 0;
    for (let i = 0; i < glows.length; i++) {
      glows[i].t += dt;
      if (glows[i].t < glows[i].dur) glows[n++] = glows[i];
    }
    glows.length = n;
  }

  function render(staticFrame) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const still = staticFrame || reduced;
    parX = reduced ? 0 : -(mouse.x - 0.5) * 0.045 * h;
    parY = reduced ? 0 : (mouse.y - 0.5) * 0.012 * h;
    if (ambientVisible()) {
      const boost = 0.75 + energyShown * 0.55;
      const dayDim = 1 - light.day * 0.85;
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        // While a weather is active only ~25% of the motes stay, fading by rank.
        const vis = shareShown >= 1 ? 1 : clamp((shareShown + 0.06 - m.rank) * 12, 0, 1);
        if (vis <= 0) continue;
        const tw = still ? 0.8 : 0.6 + 0.4 * Math.sin(clock * m.twSpeed + m.phase * 3);
        const a = clamp(m.base * tw * boost * (reduced ? 0.7 : 1), 0, 0.6) * vis * dayDim;
        if (a < 0.004) continue;
        const par = 0.3 + 1.2 * m.depth;
        const x = m.x + (reduced ? 0 : noise1(m.phase) * m.sway) + parX * par;
        const y = m.y + parY * par;
        const r = m.r * (0.9 + 0.2 * energyShown);
        ctx.globalAlpha = a;
        ctx.drawImage(m.spr, x - r * 2, y - r * 2, r * 4, r * 4);
      }
      if (layers.length) drawWeather(still);
    }
    // Soft glow (the whole celebration when motion is reduced).
    for (let i = 0; i < glows.length; i++) {
      const g = glows[i];
      const k = g.t / g.dur;
      const a = Math.sin(Math.PI * k) * 0.55 * g.power;
      ctx.globalAlpha = clamp(a, 0, 1);
      const r = g.radius * (1 + g.grow * k);
      ctx.drawImage(g.spr, g.x - r, g.y - r, r * 2, r * 2);
    }
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      if (r.t < 0) continue;
      const k = r.t / r.dur;
      const e = 1 - Math.pow(1 - k, 3);
      ctx.globalAlpha = clamp((1 - k) * (1 - k) * 0.7 * r.power * Math.min(1, r.t * 8), 0, 1);
      ctx.lineWidth = 1 + (1 - k) * 2;
      ctx.strokeStyle = r.css;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.radius - r.r0) * e, 0, TAU);
      ctx.stroke();
    }
    ctx.lineCap = 'round';
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      const k = clamp(s.life / s.max, 0, 1);
      const a = s.ember ? Math.sin(Math.PI * (1 - k)) * 0.8 : Math.pow(k, 0.8);
      ctx.globalAlpha = clamp(a, 0, 1);
      if (!s.ember) {
        ctx.strokeStyle = s.css;
        ctx.lineWidth = s.size * (0.4 + k * 0.6);
        ctx.beginPath();
        ctx.moveTo(s.px, s.py);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }
      const r = s.size * (s.ember ? 3.2 : 2.6);
      ctx.drawImage(s.spr, s.x - r, s.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function frame(ts) {
    rafId = 0;
    if (!needsLoop()) {
      lastTs = 0;
      settleWeather();
      render(true);
      return;
    }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    step(dt);
    render(false);
    rafId = requestAnimationFrame(frame);
  }

  function ensureLoop() {
    if (rafId || !needsLoop()) return;
    lastTs = 0;
    rafId = requestAnimationFrame(frame);
  }

  function refresh() {
    if (rafId) return;
    if (needsLoop()) ensureLoop();
    else {
      settleWeather();
      render(true);
    }
  }

  function onVisibility() {
    if (document.hidden) {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      lastTs = 0;
    } else ensureLoop();
  }

  updateLightKey();
  resize();
  window.addEventListener('resize', onResize);
  window.addEventListener('pointermove', onPointer, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  ensureLoop();

  return {
    setColors(hex) {
      if (!Array.isArray(hex) || !hex.length) return;
      palette = hex.map(hexToRgb);
      paletteKey = palette.join(';');
      for (const m of motes) {
        m.color = palette[pickIndex(palette.length)];
        m.spr = sprite(m.color);
      }
      refresh();
    },
    setEnergy(v) {
      energy = clamp(Number(v) || 0, 0, 1);
      if (reduced) energyShown = energy;
      refresh();
    },
    setEnabled(on) {
      enabled = !!on;
      refresh();
      if (enabled) ensureLoop();
    },
    setReducedMotion(on) {
      reduced = !!on;
      if (reduced) {
        mouse.x = mouse.tx = 0.5;
        mouse.y = mouse.ty = 0.5;
      }
      seedMotes();
      for (const l of layers) fillLayer(l, true);
      if (reduced && rafId && !hasBurst()) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      refresh();
      ensureLoop();
    },
    /**
     * Daylight 0..1 from the time of day, plus (optionally) the full lightAt() object for the low-sun
     * warmth and the sun position, eased over `ms` like the scenery. Moonlight cools and dims the
     * weather; glowing motes and fireflies fade out in the sun.
     */
    setDaylight(v, info, ms = 0) {
      const next = {
        day: clamp(Number(v) || 0, 0, 1),
        golden: clamp(Number(info?.golden) || 0, 0, 1),
        elev: clamp(Number.isFinite(Number(info?.elevation)) ? Number(info.elevation) : Number(v) * 2 - 1, -1, 1),
        sunX: Number.isFinite(Number(info?.sun?.[0])) ? Number(info.sun[0]) : 0.5,
        sunY: Number.isFinite(Number(info?.sun?.[1])) ? Number(info.sun[1]) : -0.8,
        dawn: info?.dawn ? 1 : 0,
      };
      lightFrom = { ...light };
      lightTo = next;
      lightStart = performance.now();
      lightDur = reduced || !needsLoop() || !(ms > 0) ? 0 : ms;
      if (lightDur === 0) {
        Object.assign(light, next);
        updateLightKey();
        refresh();
      }
    },
    /** Themed weather drifting over the scenery: 'none' | 'snow' | 'fireflies' | 'petals' | 'dust' | 'sparkle'. */
    setWeather(kind) {
      if (destroyed) return;
      const next = WEATHER_KINDS.has(kind) ? kind : 'none';
      if (next === weatherKind) return;
      weatherKind = next;
      shareTarget = next === 'none' ? 1 : AMBIENT_SHARE;
      for (const l of layers) l.target = 0;
      if (next !== 'none') {
        let layer = layers.find((l) => l.kind === next);
        if (!layer) {
          layer = { kind: next, parts: [], fade: 0, target: 1 };
          fillLayer(layer, true);
          layers.push(layer);
        }
        layer.target = 1;
        updateRing();
      }
      // Crossfade only when it can be seen animating; otherwise switch at once.
      if (!needsLoop() || reduced) settleWeather();
      refresh();
      ensureLoop();
    },
    /**
     * Celebration at (x, y), normally the timer ring's centre: rings of light expanding from the
     * ring, sparks thrown outward that slow and fall, embers that drift up. With reduced motion,
     * a soft glow that swells and fades in place. Plays even when ambient particles are off.
     */
    burst(x, y, opts = {}) {
      if (destroyed) return;
      const cx = Number.isFinite(x) ? x : w / 2;
      const cy = Number.isFinite(y) ? y : h / 2;
      const count = clamp(Math.round(Number(opts.count) || 80), 0, 200);
      const power = clamp(Number(opts.power) || 1, 0.2, 2);
      const cols = Array.isArray(opts.colors) && opts.colors.length ? opts.colors.map(hexToRgb) : palette;
      const col = (i) => cols[i % cols.length];
      updateRing();
      const R = ring.r;
      if (reduced) {
        glows.push({ x: cx, y: cy, t: 0, dur: 2.6, radius: R * 1.9, grow: 0, power: Math.min(1, 0.75 * power), spr: sprite(col(0)) });
        glows.push({ x: cx, y: cy, t: 0, dur: 2.2, radius: R * 1.35, grow: 0, power: Math.min(1, 0.5 * power), spr: sprite(col(1)) });
      } else {
        glows.push({ x: cx, y: cy, t: 0, dur: 1.4, radius: R * 1.4, grow: 0.3, power: Math.min(1, 0.32 * power), spr: sprite(col(0)) });
        for (let i = 0; i < 3; i++) {
          const c = col(i);
          rings.push({ x: cx, y: cy, t: -i * 0.16, dur: 1.5 + i * 0.25, r0: R, radius: R * (1.5 + 0.3 * i) * (0.85 + 0.15 * power), power: power / (1 + i * 0.6), css: `rgb(${c[0]},${c[1]},${c[2]})` });
        }
        const n = Math.min(count, 360 - sparks.length);
        for (let i = 0; i < n; i++) {
          const ember = i < n * 0.3;
          const a = rand(0, TAU);
          const r0 = R * rand(0.97, 1.03);
          const sp = ember ? rand(15, 70) : rand(60, 320) * (0.7 + 0.3 * power);
          const swirl = rand(-0.25, 0.25);
          const c = col(pickIndex(cols.length));
          const life = ember ? rand(2.2, 4.2) : rand(0.9, 1.9);
          const sx = cx + Math.cos(a) * r0;
          const sy = cy + Math.sin(a) * r0;
          sparks.push({
            x: sx,
            y: sy,
            px: sx,
            py: sy,
            vx: Math.cos(a + swirl) * sp,
            vy: Math.sin(a + swirl) * sp,
            drag: ember ? 0.985 : rand(0.935, 0.962),
            g: ember ? -rand(8, 22) : rand(30, 70),
            life,
            max: life,
            size: ember ? rand(1.3, 2.4) : rand(1.3, 2.8),
            ember,
            css: `rgb(${c[0]},${c[1]},${c[2]})`,
            spr: sprite(c),
          });
        }
      }
      ensureLoop();
    },
    /** Steps the simulation by `seconds` at once (previews / tests), then draws a frame. */
    advance(seconds) {
      if (destroyed) return;
      let left = clamp(Number(seconds) || 0, 0, 120);
      while (left > 0) {
        const dt = Math.min(1 / 60, left);
        step(dt);
        left -= dt;
      }
      render(false);
    },
    destroy() {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      ctx.clearRect(0, 0, w, h);
    },
  };
}
