// The air between the viewer and the scenery, on a DPR-aware 2D canvas above the WebGL landscape:
// ambient bokeh motes, the theme's weather and celebration bursts.
//
// Each weather is a small ecosystem of species, drawn back to front, at several depths:
//   snow (aurora, midnight): far flakes that settle into the landscape, nearer flakes that resolve
//     into six-armed crystals (dendrites, ferns, stellar and sectored plates, clumps) turning and
//     tilting as they fall and now and then glinting, defocused flakes right in front of the lens,
//     spindrift streaming along the ground in gusts and, strongest on the glacier, diamond dust
//     glittering in the cold air. The snowfall thickens and thins over minutes.
//   fireflies (forest): fireflies over the meadow at dusk and night, pale moths by moonlight; by day
//     pollen in the sun, dandelion seeds trailing their filaments, tumbling leaves and now and then
//     a butterfly; a swarm of midges dancing in the low golden light.
//   petals (sakura): petals of several shapes tumbling and showing their paler undersides, whole
//     blossoms and young leaves among them, flurries shaken loose from the tree by gusts, and by day
//     a dragonfly hunting over the pond.
//   dust (sunset): dust glowing in the backlight, larger grains tumbling and glinting, sand hopping
//     along the ground and streaming off it in gusts, and once in a while a far dust devil.
//   sparkle (ocean): glints gathered into a glitter path under the moon by night and a high sun by
//     day, spray thrown up off the foreground rocks, salt haze drifting past the lens.
// Every theme also gets slow drifts of mist or haze low over its landscape (strongest in the
// morning): large soft sprites at several depths.
//
// Every weather particle lives at a depth z (0 far .. 1 near) that sets its size, speed, focus,
// opacity and pointer parallax (matching the scenery's sc_world parallax, stronger in front of it).
// One shared wind field moves everything: a slowly wandering breeze plus gusts that travel across
// the screen from left to right; particles follow it with inertia. The time of day (setDaylight)
// sets the light (cool dim moonlight, neutral sun, warm low sun, backlit glow toward the sun) and
// which species show. Particles dim softly around the timer ring and the transport controls; the
// celebration's rings fade out above and below the ring, so they never cross the phase chips or the
// transport controls.
//
// Everything is drawn from pre-rendered sprites, built when the palette, the light bucket or the
// theme changes (their shapes are seeded, so they do not change with the light) and packed into one
// atlas per weather (each separate source image costs a fixed overhead every frame). The far
// snowfall is drawn as patches of many tiny flakes, one draw each. The frame loop only positions
// sprites (no paths, gradients or filters, no allocation) and sleeps when nothing moves.

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const sstep = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));
const pickIndex = (n) => Math.floor(Math.random() * n);
const mixRgb = (a, b, t) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
const scaleRgb = (c, k) => c.map((v) => Math.round(clamp(v * k, 0, 255)));
const litRgb = (c, l, k = 1) => c.map((v, i) => Math.round(clamp(((v * l[i]) / 255) * k, 0, 255)));
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.41;

function hexToRgb(hex) {
  const h = String(hex || '#ffffff').replace('#', '');
  const full = h.length === 3 ? h.replace(/./g, (c) => c + c) : h.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Seeded random (mulberry32): sprite shapes stay the same when sprites are rebuilt for new light. */
function seeded(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEFAULT_COLORS = ['#a78bfa', '#22d3ee', '#f472b6'];
const WEATHER_KINDS = new Set(['none', 'snow', 'fireflies', 'petals', 'dust', 'sparkle']);
const KIND_THEME = { snow: 'aurora', fireflies: 'forest', petals: 'sakura', dust: 'sunset', sparkle: 'ocean' };
const MAX_PARTICLES = 380; // ambient motes still shown + every weather species (counts are tuned at 1920x1080)
const AMBIENT_SHARE = 0.25; // share of ambient motes kept while a weather is active
const FADE_S = 1.2; // weather crossfade duration
const WHITE = [255, 255, 255];

/** A species' count for a viewport of area A (css px^2): n at 1920x1080, growing more slowly than the
 *  area so smaller viewports keep more of their density (and big ones do not cost much more). */
const per = (A, n, lo, hi) => clamp(Math.round(n * Math.pow(A / 2073600, 0.4)), lo, hi);

// Where each theme's landscape puts things (fractions of the viewport height, from the top): the band
// its mist lies in, where the foreground ground starts, and how strong each part of the weather is.
// frame: how far in from the left and the right (fractions of the width) the scene's nearest framing
// trees, rocks and plants reach at the mist's height; the mist lies beyond them, so it keeps clear of
// those margins instead of smearing across their silhouettes.
const NO_FRAME = [0, 0];
const SITES = {
  aurora: { mist: [0.58, 0.73], mistA: 1, frame: [0.15, 0.32], ground: 0.86, snow: 1, drift: 0.45, diamond: 0.3 },
  midnight: { mist: [0.5, 0.62], mistA: 0.95, frame: [0.02, 0.2], ground: 0.76, snow: 0.8, drift: 1.25, diamond: 1 },
  forest: { mist: [0.54, 0.7], mistA: 1, frame: [0.13, 0.28] },
  sakura: { mist: [0.64, 0.74], mistA: 0.8, frame: [0.19, 0.03] },
  sunset: { mist: [0.74, 0.87], mistA: 0.85, frame: [0.3, 0.29], ground: 0.86, warm: 1 },
  ocean: { mist: [0.64, 0.74], mistA: 0.85, frame: [0.3, 0], sea: 0.69 },
};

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

// ------------------------------------------------------------------ sprites (built once, drawn every frame)
// Canvas filters (used only while building sprites, never per frame) are missing in older Safari.
const CANVAS_FILTER = typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;

/** A sprite canvas. `u` is its width per unit of particle size (padding for blur makes it wider);
 *  img / sx / sy make it drawable like a region of an atlas (see packSprites). */
function spriteCanvas(width, height, paint) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(width));
  c.height = Math.max(1, Math.ceil(height));
  const g = c.getContext('2d');
  if (g) paint(g, c.width, c.height);
  c.u = c.width;
  c.img = c;
  c.sx = 0;
  c.sy = 0;
  return c;
}

/**
 * Packs every sprite canvas in a set into one atlas and swaps each for a region of it: drawing from
 * many different small canvases costs noticeably more per draw than drawing regions of one.
 * Regions are padded so smoothing never picks up a neighbour.
 */
function packSprites(set) {
  const list = [];
  const walk = (o) => {
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (v && v.img === v) list.push([o, k, v]);
      else if (v && typeof v === 'object' && !v.img) walk(v);
    }
  };
  walk(set);
  if (list.length < 2) return set;
  const PAD = 4;
  let area = 0;
  let widest = 0;
  for (const [, , c] of list) {
    area += (c.width + PAD) * (c.height + PAD);
    widest = Math.max(widest, c.width + PAD * 2);
  }
  const W = Math.max(widest, 256, Math.min(2048, 2 ** Math.ceil(Math.log2(Math.sqrt(area) * 1.15))));
  list.sort((a, b) => b[2].height - a[2].height);
  const at = [];
  let x = PAD;
  let y = PAD;
  let row = 0;
  for (const [, , c] of list) {
    if (x + c.width + PAD > W) {
      x = PAD;
      y += row + PAD;
      row = 0;
    }
    at.push(x, y);
    x += c.width + PAD;
    row = Math.max(row, c.height);
  }
  const atlas = document.createElement('canvas');
  atlas.width = W;
  atlas.height = Math.max(256, y + row + PAD);
  const g = atlas.getContext('2d');
  if (!g) return set;
  list.forEach(([o, k, c], i) => {
    g.drawImage(c, at[i * 2], at[i * 2 + 1]);
    o[k] = { img: atlas, sx: at[i * 2], sy: at[i * 2 + 1], width: c.width, height: c.height, u: c.u, r0: c.r0 };
  });
  return set;
}

/** A patch of far snowflakes (soft points of a few sizes, evenly spread): one draw for many flakes. */
function patchSprite(col, seed, S) {
  const R = seeded(seed);
  const pts = [];
  for (let tries = 0; pts.length < 13 && tries < 400; tries++) {
    const x = 0.05 + 0.9 * R();
    const y = 0.05 + 0.9 * R();
    if (pts.every(([px, py]) => (px - x) ** 2 + (py - y) ** 2 > 0.022)) pts.push([x, y]);
  }
  return spriteCanvas(S, S, (g) => {
    for (const [x, y] of pts) {
      const r = S * (0.005 + 0.012 * R() * R());
      const a = 0.3 + 0.7 * R();
      const gr = g.createRadialGradient(x * S, y * S, 0, x * S, y * S, r * 2.2);
      gr.addColorStop(0, rgba(col, a));
      gr.addColorStop(0.35, rgba(col, a * 0.75));
      gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr;
      g.fillRect(x * S - r * 2.2, y * S - r * 2.2, r * 4.4, r * 4.4);
    }
  });
}

/** A defocused copy of a sprite (wider by the blur's padding; `u` is kept). */
function soften(src, blur) {
  const pad = Math.ceil(blur * 2.6);
  const c = spriteCanvas(src.width + pad * 2, src.height + pad * 2, (g) => {
    if (CANVAS_FILTER) {
      g.filter = `blur(${blur}px)`;
      g.drawImage(src, pad, pad);
      return;
    }
    for (let i = 0; i < 8; i++) {
      g.globalAlpha = 0.2;
      g.drawImage(src, pad + Math.cos((i / 8) * TAU) * blur, pad + Math.sin((i / 8) * TAU) * blur);
    }
    g.globalAlpha = 0.4;
    g.drawImage(src, pad, pad);
  });
  c.u = src.u;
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
const glowAlpha = (t) => Math.exp(-((t / 0.32) ** 2)) * (1 - sstep(0.8, 1, t));

/** Soft elliptical blob of colour (sprite building only). */
function blob(g, cx, cy, rx, ry, col, a, rot = 0) {
  g.save();
  g.translate(cx, cy);
  g.rotate(rot);
  g.scale(rx, ry);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  gr.addColorStop(0, rgba(col, a));
  gr.addColorStop(0.45, rgba(col, a * 0.6));
  gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}

/** A drift of mist: overlapping soft lobes along a band, tapered ends, a few long strands. */
function mistSprite(col, seed) {
  const R = seeded(seed);
  const W = 320;
  const H = 112;
  return spriteCanvas(W, H, (g) => {
    for (let i = 0; i < 18; i++) {
      const t = (i + R()) / 18;
      const env = Math.sin(Math.PI * t);
      blob(g, W * (0.08 + 0.84 * t), H * (0.52 + (R() - 0.5) * 0.4 * env), W * (0.06 + 0.08 * R()) * (0.6 + 0.6 * env), H * (0.12 + 0.16 * R()) * (0.45 + 0.75 * env), col, 0.14 + 0.16 * env);
    }
    for (let i = 0; i < 5; i++) blob(g, W * (0.25 + 0.5 * R()), H * (0.4 + 0.3 * R()), W * (0.2 + 0.12 * R()), H * (0.035 + 0.03 * R()), col, 0.16, (R() - 0.5) * 0.08);
  });
}

/** A column of whirling dust (the dust devil's body): soft, widening upward. */
function columnSprite(col) {
  return spriteCanvas(48, 128, (g) => {
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      blob(g, 24 + Math.sin(t * 5) * 3, 120 - t * 108, 5 + 13 * t, 12, col, 0.22 * (1 - 0.5 * t));
    }
  });
}

/** Six-fold snow crystal in white; alpha carries the structure (tinted afterwards). */
function paintCrystal(g, S, type, seed) {
  const R = seeded(seed);
  const L = S * 0.44;
  const lw = Math.max(0.9, S * 0.03);
  g.translate(S / 2, S / 2);
  g.rotate(R() * TAU);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  const line = (x0, y0, x1, y1, wd, a) => {
    g.globalAlpha = a;
    g.lineWidth = wd;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  };
  const hexAt = (cx, cy, r, fillA, strokeA, wd, rot = 0) => {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = rot + (i * TAU) / 6;
      g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.closePath();
    if (fillA) {
      g.globalAlpha = fillA;
      g.fill();
    }
    if (strokeA) {
      g.globalAlpha = strokeA;
      g.lineWidth = wd;
      g.stroke();
    }
  };
  const s60 = Math.sin(Math.PI / 3);
  const branch = (t, len, wd, a) => {
    const bx = t * L;
    line(bx, 0, bx + len * 0.5, -len * s60, wd, a);
    line(bx, 0, bx + len * 0.5, len * s60, wd, a);
  };
  // The six arms share one design (they grow in the same air), drawn once per arm.
  let arm;
  if (type === 'dendrite' || type === 'fern') {
    const fern = type === 'fern';
    const bs = [];
    const n = fern ? 8 : 4;
    for (let i = 0; i < n; i++) {
      const t = fern ? 0.18 + i * 0.095 + R() * 0.03 : 0.26 + i * 0.17 + R() * 0.05;
      const len = L * (fern ? 0.3 * (1 - t * 0.82) : 0.36 - 0.075 * i) * (0.8 + 0.4 * R());
      bs.push([t, len]);
    }
    arm = () => {
      line(0, 0, L, 0, lw * (fern ? 0.85 : 1), 1);
      for (let i = 0; i < bs.length; i++) {
        const [t, len] = bs[i];
        branch(t, len, lw * (fern ? 0.6 : 0.8), 0.95);
        if (!fern && i < 2) {
          // twigs on the longer branches, parallel to the arm
          const tx = t * L + len * 0.25;
          const ty = len * 0.5 * s60;
          line(tx, -ty, tx + len * 0.35, -ty, lw * 0.55, 0.8);
          line(tx, ty, tx + len * 0.35, ty, lw * 0.55, 0.8);
        }
      }
    };
  } else if (type === 'stellar') {
    const bl = L * (0.18 + 0.06 * R());
    arm = () => {
      line(0, 0, L * 0.7, 0, lw, 1);
      branch(0.42, bl, lw * 0.8, 0.9);
      hexAt(L * 0.8, 0, L * 0.17, 0.42, 0.95, lw * 0.7, Math.PI / 6);
    };
  } else if (type === 'plate') {
    hexAt(0, 0, L * 0.74, 0.26, 0.9, lw, 0);
    hexAt(0, 0, L * 0.46, 0, 0.45, lw * 0.7, 0);
    arm = () => {
      line(L * 0.1, 0, L * 0.74, 0, lw * 0.75, 0.6);
      line(L * 0.5, 0, L * 0.62, -L * 0.1, lw * 0.5, 0.5);
      line(L * 0.5, 0, L * 0.62, L * 0.1, lw * 0.5, 0.5);
    };
  } else {
    // clump: several small crystals stuck together, as the big flakes of a mild snowfall are
    g.globalAlpha = 0.22;
    g.beginPath();
    g.arc(0, 0, L * 0.42, 0, TAU);
    g.fill();
    for (let j = 0; j < 4; j++) {
      g.save();
      const a = R() * TAU;
      const d = L * (0.15 + 0.3 * R());
      g.translate(Math.cos(a) * d, Math.sin(a) * d);
      g.rotate(R() * TAU);
      const k = 0.42 + 0.18 * R();
      for (let i = 0; i < 6; i++) {
        g.rotate(TAU / 6);
        line(0, 0, L * k, 0, lw * 0.8, 0.9);
        line(L * k * 0.5, 0, L * k * 0.72, -L * k * 0.2, lw * 0.6, 0.8);
        line(L * k * 0.5, 0, L * k * 0.72, L * k * 0.2, lw * 0.6, 0.8);
      }
      g.restore();
    }
    return;
  }
  for (let i = 0; i < 6; i++) {
    g.save();
    g.rotate((i * TAU) / 6);
    arm();
    g.restore();
  }
  hexAt(0, 0, L * 0.11, 0.9, 0, 0, Math.PI / 6);
}

/** A tinted snow crystal sprite with a faint luminous body (the ice scatters light). */
function crystalSprite(type, seed, S, col) {
  const shape = spriteCanvas(S, S, (g) => paintCrystal(g, S, type, seed));
  return spriteCanvas(S, S, (g) => {
    const c = S / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, S * 0.42);
    gr.addColorStop(0, 'rgba(255,255,255,0.3)');
    gr.addColorStop(0.45, 'rgba(255,255,255,0.09)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    g.drawImage(shape, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = rgba(col, 1);
    g.fillRect(0, 0, S, S);
  });
}

/** Twinkle: bright core with a long horizontal and a shorter vertical ray. */
function starSprite(c, S = 48) {
  return spriteCanvas(S, S, (g) => {
    const m = S / 2;
    g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(m, m, 0, m, m, S * 0.2);
    gr.addColorStop(0, rgba(WHITE, 1));
    gr.addColorStop(0.3, rgba(c, 0.5));
    gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    const th = Math.max(1, S / 30);
    const ray = (horiz, len, a) => {
      const lg = horiz ? g.createLinearGradient(m - len, 0, m + len, 0) : g.createLinearGradient(0, m - len, 0, m + len);
      lg.addColorStop(0, rgba(c, 0));
      lg.addColorStop(0.5, rgba(WHITE, a));
      lg.addColorStop(1, rgba(c, 0));
      g.fillStyle = lg;
      if (horiz) g.fillRect(m - len, m - th / 2, len * 2, th);
      else g.fillRect(m - th / 2, m - len, th, len * 2);
    };
    ray(true, S * 0.48, 0.75);
    ray(false, S * 0.32, 0.5);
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

/** Streamers of blown snow or sand: fine parallel threads with soft ends and a few specks. */
function ribbonSprite(c, seed) {
  const R = seeded(seed);
  const W = 160;
  const H = 22;
  const raw = spriteCanvas(W, H, (g) => {
    for (let i = 0; i < 7; i++) {
      const y = H / 2 + (R() - 0.5) * H * 0.5;
      const x0 = R() * W * 0.3;
      const len = W * (0.35 + 0.55 * R());
      const a = 0.25 + 0.5 * R();
      const lg = g.createLinearGradient(x0, 0, x0 + len, 0);
      lg.addColorStop(0, rgba(c, 0));
      lg.addColorStop(0.35, rgba(c, a));
      lg.addColorStop(0.8, rgba(c, a * 0.6));
      lg.addColorStop(1, rgba(c, 0));
      g.fillStyle = lg;
      g.fillRect(x0, y - 0.6 - R(), len, 1.2 + R() * 2);
    }
    g.fillStyle = rgba(c, 0.7);
    for (let i = 0; i < 12; i++) {
      g.beginPath();
      g.arc(W * (0.2 + 0.75 * R()), H / 2 + (R() - 0.5) * H * 0.6, 0.6 + R() * 0.7, 0, TAU);
      g.fill();
    }
  });
  return soften(raw, 0.7);
}

// Cherry-blossom petal outlines in a 64 x 40 box (base at the left, notched tip at the right).
const PETALS = [
  { len: 54, wid: 12, notch: 7, asym: 0, curl: 0 }, // the classic notched petal
  { len: 50, wid: 14.5, notch: 4, asym: 1.5, curl: 0 }, // broad, with a shallow notch
  { len: 56, wid: 10, notch: 6, asym: -1, curl: 0.7 }, // narrow, one edge curled over
  { len: 46, wid: 13, notch: 9.5, asym: 0, curl: 0.35 }, // heart-shaped, deeply notched
];

function petalPath(g, s, x0 = 4, y0 = 20) {
  const L = s.len;
  const W = s.wid;
  g.beginPath();
  g.moveTo(x0, y0);
  g.bezierCurveTo(x0 + L * 0.12, y0 - W * 0.95, x0 + L * 0.62, y0 - W * 1.12, x0 + L, y0 - W * 0.42);
  g.quadraticCurveTo(x0 + L - s.notch * 0.35, y0 - W * 0.1 + s.asym * 0.5, x0 + L - s.notch, y0 + s.asym);
  g.quadraticCurveTo(x0 + L - s.notch * 0.35, y0 + W * 0.1 + s.asym * 0.5, x0 + L, y0 + W * 0.42);
  g.bezierCurveTo(x0 + L * 0.62, y0 + W * 1.12, x0 + L * 0.12, y0 + W * 0.95, x0, y0);
  g.closePath();
}

/** Paints one petal (front: deep at the base, pale at the tip, veined; back: paler with a satin sheen). */
function paintPetal(g, s, base, back) {
  const deep = back ? mixRgb(base, [150, 100, 130], 0.2) : mixRgb(base, [214, 70, 130], 0.3);
  const body = back ? mixRgb(base, WHITE, 0.3) : base;
  const light = mixRgb(base, WHITE, back ? 0.5 : 0.62);
  petalPath(g, s);
  const grad = g.createRadialGradient(6, 20, 1, 14, 20, s.len * 0.95);
  grad.addColorStop(0, rgba(deep, 1));
  grad.addColorStop(0.36, rgba(body, 1));
  grad.addColorStop(1, rgba(light, 1));
  g.fillStyle = grad;
  g.fill();
  g.save();
  g.clip();
  if (s.curl) {
    // a curled edge: a shaded fold along the upper rim with a lit crease
    g.globalAlpha = (back ? 0.2 : 0.3) * (s.curl / 0.7);
    g.fillStyle = rgba(mixRgb(deep, [90, 40, 80], 0.35), 1);
    g.beginPath();
    g.ellipse(4 + s.len * 0.58, 20 - s.wid * 1.05, s.len * 0.47, s.wid * 0.45, -0.04, 0, TAU);
    g.fill();
    g.globalAlpha = 0.45 * s.curl;
    g.strokeStyle = rgba(mixRgb(light, WHITE, 0.4), 1);
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(4 + s.len * 0.16, 20 - s.wid * 0.55);
    g.quadraticCurveTo(4 + s.len * 0.55, 20 - s.wid * 0.64, 4 + s.len * 0.93, 20 - s.wid * 0.3);
    g.stroke();
  }
  if (back) {
    const sh = g.createLinearGradient(0, 20 - s.wid, 0, 20 + s.wid);
    sh.addColorStop(0, 'rgba(255,255,255,0)');
    sh.addColorStop(0.42, 'rgba(255,255,255,0.24)');
    sh.addColorStop(0.6, 'rgba(255,255,255,0.05)');
    sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalAlpha = 1;
    g.fillStyle = sh;
    g.fillRect(0, 0, 64, 40);
  }
  // veins fanning out from the base
  g.globalAlpha = back ? 0.09 : 0.17;
  g.strokeStyle = rgba(mixRgb(deep, [170, 50, 110], 0.4), 1);
  g.lineWidth = 0.7;
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.moveTo(6, 20);
    g.quadraticCurveTo(4 + s.len * 0.45, 20 + i * s.wid * 0.28, 4 + s.len * 0.86, 20 + i * s.wid * 0.4);
    g.stroke();
  }
  g.restore();
  g.globalAlpha = 1;
  petalPath(g, s);
  g.lineWidth = 1.1;
  g.strokeStyle = rgba(light, back ? 0.3 : 0.6);
  g.stroke();
}

function petalSprite(shape, base, back, q) {
  const c = spriteCanvas(64 * q, 40 * q, (g) => {
    g.scale(q, q);
    paintPetal(g, PETALS[shape], base, back);
  });
  c.u = 64 * q;
  return c;
}

/** A whole five-petalled blossom (front: stamens; back: the calyx). */
function blossomSprite(base, back, q) {
  const S = 64 * q;
  const c = spriteCanvas(S, S, (g) => {
    g.scale(q, q);
    const s = { len: 27, wid: 8.5, notch: 3.5, asym: 0, curl: 0 };
    for (let i = 0; i < 5; i++) {
      g.save();
      g.translate(32, 32);
      g.rotate((i * TAU) / 5 + 0.2);
      g.translate(-1, -20);
      paintPetal(g, s, base, back);
      g.restore();
    }
    if (back) {
      // calyx: five small green-brown sepals and the stalk
      g.fillStyle = 'rgb(108,96,70)';
      for (let i = 0; i < 5; i++) {
        g.save();
        g.translate(32, 32);
        g.rotate((i * TAU) / 5 + 0.83);
        g.beginPath();
        g.ellipse(5, 0, 5, 1.8, 0, 0, TAU);
        g.fill();
        g.restore();
      }
      g.strokeStyle = 'rgb(96,78,60)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(32, 32);
      g.lineTo(44, 50);
      g.stroke();
      return;
    }
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 6);
    gr.addColorStop(0, 'rgba(206,214,140,1)');
    gr.addColorStop(1, rgba(mixRgb(base, [200, 60, 110], 0.5), 0.9));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(32, 32, 5, 0, TAU);
    g.fill();
    g.strokeStyle = rgba(mixRgb(base, [190, 70, 110], 0.6), 0.85);
    g.lineWidth = 0.6;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + 0.1;
      const r = 8 + (i % 3) * 1.4;
      g.beginPath();
      g.moveTo(32 + Math.cos(a) * 3, 32 + Math.sin(a) * 3);
      g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
      g.stroke();
      g.fillStyle = 'rgba(232,206,120,0.95)';
      g.beginPath();
      g.arc(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 0.9, 0, TAU);
      g.fill();
    }
  });
  c.u = S;
  return c;
}

/** A leaf with its midrib and veins: `round` birch-like (forest) or a long young sakura leaf. */
function leafSprite(col, dark, round, back, q) {
  const W = 56;
  const H = round ? 40 : 28;
  const c = spriteCanvas(W * q, H * q, (g) => {
    g.scale(q, q);
    const m = H / 2;
    const tip = W - 3;
    const bw = round ? 15 : 9;
    const path = () => {
      g.beginPath();
      g.moveTo(9, m);
      g.bezierCurveTo(12, m - bw, tip * (round ? 0.62 : 0.6), m - bw * (round ? 1.05 : 1), tip, m);
      g.bezierCurveTo(tip * (round ? 0.62 : 0.6), m + bw * (round ? 1.05 : 1), 12, m + bw, 9, m);
      g.closePath();
    };
    path();
    const gr = g.createLinearGradient(0, m - bw, 0, m + bw);
    gr.addColorStop(0, rgba(back ? mixRgb(col, WHITE, 0.18) : col, 1));
    gr.addColorStop(1, rgba(dark, 1));
    g.fillStyle = gr;
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = rgba(mixRgb(col, WHITE, back ? 0.35 : 0.2), back ? 0.55 : 0.4);
    g.lineWidth = 0.8;
    for (let i = 1; i <= 5; i++) {
      const x = 9 + (tip - 9) * (i / 6.4);
      const r = bw;
      g.beginPath();
      g.moveTo(x, m);
      g.lineTo(x + r * 0.8, m - r);
      g.moveTo(x, m);
      g.lineTo(x + r * 0.8, m + r);
      g.stroke();
    }
    g.restore();
    g.lineWidth = 1.1;
    g.strokeStyle = rgba(mixRgb(col, WHITE, 0.3), back ? 0.75 : 0.55);
    g.beginPath();
    g.moveTo(2, m + 1);
    g.lineTo(tip - 2, m);
    g.stroke();
    path();
    g.lineWidth = 0.7;
    g.strokeStyle = rgba(dark, 0.5);
    g.stroke();
  });
  c.u = W * q;
  return c;
}

/** A dandelion seed: a parachute of fine filaments over a beak and seed (side view or from below). */
function fluffSprite(side, seed, fil, sd, S) {
  const R = seeded(seed);
  return spriteCanvas(S, S, (g) => {
    g.scale(S / 64, S / 64);
    const ox = 32;
    const oy = side ? 25 : 32;
    const gr = g.createRadialGradient(ox, oy, 0, ox, oy, 24);
    gr.addColorStop(0, rgba(fil, 0.26));
    gr.addColorStop(1, rgba(fil, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = rgba(fil, 1);
    g.fillStyle = rgba(fil, 1);
    g.lineCap = 'round';
    g.lineWidth = 0.7;
    const n = side ? 21 : 28;
    for (let i = 0; i < n; i++) {
      const a = side ? mix(-Math.PI * 0.95, -Math.PI * 0.05, (i + R() * 0.7) / n) : ((i + R() * 0.6) / n) * TAU;
      const L = (side ? 19 : 17) + R() * 5;
      const ex = ox + Math.cos(a) * L;
      const ey = oy + Math.sin(a) * L * (side ? 0.8 : 1);
      const bend = (R() - 0.5) * 4;
      g.globalAlpha = 0.45 + 0.4 * R();
      g.beginPath();
      g.moveTo(ox, oy);
      g.quadraticCurveTo(ox + Math.cos(a) * L * 0.5 - Math.sin(a) * bend, oy + Math.sin(a) * L * 0.45 + Math.cos(a) * bend, ex, ey);
      g.stroke();
      g.globalAlpha = 0.55;
      g.beginPath();
      g.arc(ex, ey, 1.1, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    if (side) {
      g.strokeStyle = rgba(fil, 0.7);
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(ox, oy);
      g.lineTo(ox, oy + 17);
      g.stroke();
      g.fillStyle = rgba(sd, 1);
      g.beginPath();
      g.ellipse(ox, oy + 21.5, 1.5, 4, 0, 0, TAU);
      g.fill();
    } else {
      g.fillStyle = rgba(sd, 0.95);
      g.beginPath();
      g.arc(ox, oy, 2, 0, TAU);
      g.fill();
    }
  });
}

// Butterflies seen from above: forewing, hindwing, margins and spots.
const BUTTERFLIES = [
  { fore: [246, 244, 234], hind: [240, 238, 224], edge: [70, 70, 78], spot: [72, 72, 80], tip: 1 }, // cabbage white
  { fore: [236, 136, 46], hind: [224, 118, 42], edge: [46, 30, 26], spot: [42, 28, 24], tip: 0 }, // fritillary
  { fore: [128, 178, 240], hind: [112, 160, 232], edge: [40, 52, 96], spot: [244, 246, 255], tip: 0 }, // common blue
  { fore: [244, 230, 122], hind: [238, 222, 112], edge: [156, 144, 64], spot: [214, 124, 44], tip: 0 }, // brimstone
];

function butterflySprite(pat, l, k, q) {
  const t = (c) => litRgb(c, l, k);
  const c = spriteCanvas(56 * q, 48 * q, (g) => {
    g.scale(q, q);
    for (const side of [-1, 1]) {
      g.save();
      g.translate(28, 0);
      g.scale(side, 1);
      g.beginPath();
      g.moveTo(1, 19);
      g.bezierCurveTo(6, 6, 18, 2, 25, 5);
      g.bezierCurveTo(26.5, 12, 22, 20, 15, 24);
      g.lineTo(1, 23);
      g.closePath();
      const gr = g.createRadialGradient(2, 21, 1, 4, 18, 26);
      gr.addColorStop(0, rgba(t(mixRgb(pat.fore, pat.edge, 0.35)), 1));
      gr.addColorStop(0.4, rgba(t(pat.fore), 1));
      gr.addColorStop(1, rgba(t(mixRgb(pat.fore, WHITE, 0.15)), 1));
      g.fillStyle = gr;
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = rgba(t(pat.edge), 0.9);
      if (pat.tip) {
        g.beginPath();
        g.ellipse(25, 6, 7, 5, 0.5, 0, TAU);
        g.fill();
      }
      g.lineWidth = 2.4;
      g.strokeStyle = rgba(t(pat.edge), 0.85);
      g.stroke();
      g.restore();
      g.fillStyle = rgba(t(pat.spot), 0.95);
      g.beginPath();
      g.arc(15, 13, 1.7, 0, TAU);
      g.arc(20, 9, 1.2, 0, TAU);
      g.fill();
      g.beginPath();
      g.moveTo(1, 23);
      g.bezierCurveTo(10, 22.5, 20, 27, 18.5, 34);
      g.bezierCurveTo(15.5, 41, 6, 42, 2, 35);
      g.closePath();
      g.fillStyle = rgba(t(pat.hind), 1);
      g.fill();
      g.lineWidth = 1.2;
      g.strokeStyle = rgba(t(pat.edge), 0.7);
      g.stroke();
      g.fillStyle = rgba(t(pat.spot), 0.8);
      g.beginPath();
      g.arc(11, 32, 1.3, 0, TAU);
      g.fill();
      g.restore();
    }
    const body = t([44, 38, 34]);
    g.fillStyle = rgba(body, 1);
    g.beginPath();
    g.ellipse(28, 25, 1.6, 9, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(28, 15.5, 1.9, 0, TAU);
    g.fill();
    g.strokeStyle = rgba(body, 0.9);
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(27.5, 14.5);
    g.quadraticCurveTo(25, 9, 23, 5);
    g.moveTo(28.5, 14.5);
    g.quadraticCurveTo(31, 9, 33, 5);
    g.stroke();
  });
  c.u = 56 * q;
  return c;
}

/** A moth from above: swept-back, dusty wings with a darker band (soft). */
function mothSprite(col, q) {
  const c = spriteCanvas(40 * q, 34 * q, (g) => {
    g.scale(q, q);
    const dark = scaleRgb(col, 0.62);
    for (const side of [-1, 1]) {
      g.save();
      g.translate(20, 0);
      g.scale(side, 1);
      g.beginPath();
      g.moveTo(1, 10);
      g.bezierCurveTo(8, 8, 16, 12, 19, 22);
      g.bezierCurveTo(13, 25, 6, 26, 1, 24);
      g.closePath();
      g.fillStyle = rgba(col, 1);
      g.fill();
      g.strokeStyle = rgba(dark, 0.8);
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(6, 11);
      g.quadraticCurveTo(10, 18, 7, 24);
      g.stroke();
      g.restore();
    }
    g.fillStyle = rgba(dark, 1);
    g.beginPath();
    g.ellipse(20, 17, 1.8, 8, 0, 0, TAU);
    g.fill();
  });
  const s = soften(c, 0.6);
  s.u = 40 * q;
  return s;
}

/** A dragonfly from above: glassy veined wings, a long segmented body, big eyes. */
function dragonflySprite(bodyCol, l, k, q) {
  const t = (c) => litRgb(c, l, k);
  const c = spriteCanvas(72 * q, 64 * q, (g) => {
    g.scale(q, q);
    const wing = (cx, cy, rx, ry, rot) => {
      g.save();
      g.translate(cx, cy);
      g.rotate(rot);
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, TAU);
      const gr = g.createLinearGradient(-rx, 0, rx, 0);
      gr.addColorStop(0, rgba(t([214, 232, 255]), 0.12));
      gr.addColorStop(0.5, rgba(t([236, 244, 255]), 0.3));
      gr.addColorStop(1, rgba(t([214, 232, 255]), 0.12));
      g.fillStyle = gr;
      g.fill();
      g.lineWidth = 0.6;
      g.strokeStyle = rgba(t(WHITE), 0.5);
      g.stroke();
      g.beginPath();
      g.moveTo(-rx * 0.9, 0);
      g.lineTo(rx * 0.9, 0);
      g.globalAlpha = 0.35;
      g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = rgba(t([60, 50, 46]), 0.8);
      g.fillRect(Math.sign(rx) * rx * 0.72 - 1.2, -ry * 0.45, 2.4, ry * 0.9);
      g.restore();
    };
    wing(20, 13, 16, 3.2, 0.06);
    wing(52, 13, 16, 3.2, -0.06);
    wing(21, 19.5, 15, 3.8, -0.14);
    wing(51, 19.5, 15, 3.8, 0.14);
    const b = t(bodyCol);
    g.fillStyle = rgba(b, 1);
    g.beginPath();
    g.ellipse(36, 16, 3.3, 5.5, 0, 0, TAU);
    g.fill();
    for (let i = 0; i < 9; i++) {
      const y = 22 + i * 4.4;
      const r = 1.6 - i * 0.07;
      g.fillStyle = rgba(i % 2 ? scaleRgb(b, 0.7) : b, 1);
      g.beginPath();
      g.ellipse(36, y, r, 2.5, 0, 0, TAU);
      g.fill();
    }
    g.fillStyle = rgba(t(mixRgb(bodyCol, [30, 40, 50], 0.4)), 1);
    g.beginPath();
    g.arc(34, 9.5, 2.4, 0, TAU);
    g.arc(38, 9.5, 2.4, 0, TAU);
    g.fill();
  });
  c.u = 72 * q;
  return c;
}

/** An irregular sand grain with a lit facet. */
function grainSprite(col, seed) {
  const R = seeded(seed);
  return spriteCanvas(20, 20, (g) => {
    const n = 6;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + R() * 0.6;
      const r = 5 + R() * 4;
      g[i ? 'lineTo' : 'moveTo'](10 + Math.cos(a) * r, 10 + Math.sin(a) * r * 0.8);
    }
    g.closePath();
    const gr = g.createLinearGradient(4, 3, 16, 17);
    gr.addColorStop(0, rgba(mixRgb(col, WHITE, 0.55), 1));
    gr.addColorStop(0.45, rgba(col, 1));
    gr.addColorStop(1, rgba(scaleRgb(col, 0.55), 1));
    g.fillStyle = gr;
    g.fill();
  });
}

/** A puff of spray: a cluster of soft lobes of mist. */
function sprayPuffSprite(col, seed) {
  const R = seeded(seed);
  return spriteCanvas(96, 80, (g) => {
    for (let i = 0; i < 11; i++) {
      const t = R();
      blob(g, 48 + (R() - 0.5) * 50 * (0.4 + t), 62 - t * 46, 10 + 12 * R(), 9 + 10 * R(), col, 0.2 + 0.2 * (1 - t));
    }
  });
}

/** Celebration ring: a glowing line that fades out toward the top and bottom of the circle, so it
 *  never crosses the phase chips above the timer or the transport controls below it. */
function ringSprite(c) {
  const S = 256;
  const r0 = 116;
  const spr = spriteCanvas(S, S, (g) => {
    const gr = g.createRadialGradient(128, 128, r0 - 9, 128, 128, r0 + 9);
    gr.addColorStop(0, rgba(c, 0));
    gr.addColorStop(0.38, rgba(c, 0.28));
    gr.addColorStop(0.5, rgba(mixRgb(c, WHITE, 0.45), 1));
    gr.addColorStop(0.62, rgba(c, 0.28));
    gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    // On the circle, |x - centre| = r0 |cos angle|, so a horizontal mask fades it by angle.
    g.globalCompositeOperation = 'destination-in';
    const m = g.createLinearGradient(0, 0, S, 0);
    for (let i = 0; i <= 24; i++) {
      const x = i / 24;
      const d = Math.abs(x * S - 128) / r0;
      m.addColorStop(x, `rgba(0,0,0,${sstep(0.45, 0.86, d).toFixed(3)})`);
    }
    g.fillStyle = m;
    g.fillRect(0, 0, S, S);
  });
  spr.r0 = r0;
  return spr;
}

/** A spark's streak: a bright head at the right with a fading tail. */
function sparkSprite(c) {
  return spriteCanvas(64, 12, (g) => {
    const gr = g.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, rgba(c, 0));
    gr.addColorStop(0.6, rgba(c, 0.55));
    gr.addColorStop(0.86, rgba(mixRgb(c, WHITE, 0.6), 1));
    gr.addColorStop(1, rgba(WHITE, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 12);
    g.globalCompositeOperation = 'destination-in';
    const v = g.createLinearGradient(0, 0, 0, 12);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(0.5, 'rgba(0,0,0,1)');
    v.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 12);
  });
}

// Snow crystal designs: [habit, seed] (the seed shapes the branches).
const CRYSTALS = [
  ['dendrite', 11],
  ['dendrite', 29],
  ['fern', 7],
  ['fern', 53],
  ['stellar', 5],
  ['plate', 3],
  ['clump', 17],
  ['clump', 41],
];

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
  // Per-frame light factors shared by the species.
  const F = { day: 0, gold: 0, sunUp: 0, sx: 0, sy: 0, morning: 0, sig: 1 };

  // Pointer parallax, eased at the same rate as the scenery's u_mouse.
  const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
  let parX = 0;
  let parY = 0;

  // Wind: breeze multiplier (around 1) plus gusts travelling left to right.
  const wind = { base: 1, phase: 0 };
  let snowfall = 0.85; // snowfall intensity, wandering over minutes

  // Weather: one layer per kind and theme; layers crossfade (fade -> target) when either changes.
  let weatherKey = 'none';
  let layers = [];
  let shareTarget = 1;
  let shareShown = 1;
  let spriteCache = new Map();
  let sprKeyNow = '';
  let ringTimer = 0;
  let site = SITES.aurora; // the site of the layer being stepped or drawn
  let grp = {}; // the state of the species group being stepped or drawn
  const ring = { x: 0, y: 0, r: 1 };
  const ctl = { on: false, x: 0, y: 0, rx: 1, ry: 1 };
  const ui = []; // phase chips and transport controls (celebration sparks dim behind them)

  // Pre-rendered soft radial sprites (motes, bursts) keep per-frame cost low.
  const moteProfile = (t) => (t < 0.35 ? 1 - (t / 0.35) * 0.65 : 0.35 * Math.pow(1 - (t - 0.35) / 0.65, 2));
  function sprite(rgb) {
    const key = rgb.join(',');
    let s = sprites.get(key);
    if (s) return s;
    s = profileSprite(64, () => rgb, moteProfile, 10);
    if (sprites.size > 60) sprites = new Map();
    sprites.set(key, s);
    return s;
  }
  // The ambient motes draw from one small atlas of the palette's colours.
  let moteSprites = [];
  function buildMoteSprites() {
    moteSprites = packSprites(palette.map((c) => profileSprite(64, () => c, moteProfile, 10)));
  }

  function cached(key, make) {
    let s = sprites.get(key);
    if (!s) {
      if (sprites.size > 60) sprites = new Map();
      s = make();
      sprites.set(key, s);
    }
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
    m.ci = pickIndex(palette.length);
    m.spr = moteSprites[m.ci];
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
    ui.length = 0;
    for (const e of document.querySelectorAll('.tv-top > *, .tv-controls')) {
      const b = e.getBoundingClientRect();
      if (b.width > 0 && b.height > 0) ui.push(b);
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

  /** 1 in the open, about 0.2 behind the phase chips and the transport controls. */
  function uiCalm(x, y) {
    let c = 1;
    for (let i = 0; i < ui.length; i++) {
      const b = ui[i];
      const dx = Math.max(b.left - x, x - b.right, 0);
      const dy = Math.max(b.top - y, y - b.bottom, 0);
      c = Math.min(c, 0.2 + 0.8 * sstep(0, 28, Math.max(dx, dy)));
    }
    return c;
  }

  /** Gust strength 0 .. ~1.5 at screen x: gusts sweep across from the left every 15-30 s. */
  function gustAt(x) {
    const g = noise1(wind.phase - (x / w) * 0.55 + 23.9);
    if (g <= 0.12) return 0;
    const v = (g - 0.12) / 0.88;
    return v * v * 1.5;
  }

  const PAR = (z) => 0.45 + 1.6 * z;
  /** Forward scattering: how much a point at (x, y) is backlit by the sun (0 .. 1). */
  const toSun = (x, y) => {
    const dx = x - F.sx;
    const dy = y - F.sy;
    return Math.exp(-(dx * dx + dy * dy) * F.sig);
  };

  function frameLight() {
    F.day = light.day;
    F.gold = light.golden;
    F.sunUp = sstep(-0.06, 0.08, light.elev);
    F.sx = light.sunX * w;
    F.sy = (1 - light.sunY) * h;
    F.sig = 1 / (h * h * 0.4);
    F.morning = light.dawn ? sstep(-0.4, -0.04, light.elev) * (1 - sstep(0.22, 0.58, light.elev)) : 0;
  }

  /** Draws sprite (or atlas region) `s` into the box x, y, wd, ht. */
  const put = (s, x, y, wd, ht) => ctx.drawImage(s.img, s.sx, s.sy, s.width, s.height, x, y, wd, ht);

  /** Draws `spr` centred at (x, y), `d` css px wide (scaled for blur padding). */
  function blit(spr, x, y, d, a) {
    const D = (d * spr.width) / spr.u;
    const H = (D * spr.height) / spr.width;
    ctx.globalAlpha = a > 1 ? 1 : a;
    put(spr, x - D / 2, y - H / 2, D, H);
  }

  /** Draws `spr` centred at (x, y), `d` wide, rotated (cos cs, sin sn) and squashed to fx, fy. */
  function blitRot(spr, x, y, d, cs, sn, fx, fy, a) {
    const D = (d * spr.width) / spr.u;
    const H = (D * spr.height) / spr.width;
    ctx.setTransform(dpr * cs * fx, dpr * sn * fx, -dpr * sn * fy, dpr * cs * fy, dpr * x, dpr * y);
    ctx.globalAlpha = a > 1 ? 1 : a;
    put(spr, -D / 2, -H / 2, D, H);
  }

  const resetTransform = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const q = () => (dpr >= 1.5 ? 1.25 : 1); // sprite resolution for shapes drawn large

  // ---------------------------------------------------------------- weather species
  // A species: id; n(area) -> count; blend; sprites(L) for the palette, the quantised light L and the
  // current site (built lazily, cached); init(p, anywhere) fills a particle in place (anywhere: already
  // on screen; otherwise entering); step(p, k); draw(parts, alpha, spr, still); optionally pre(state,
  // k, parts) once per step for the group, and `still` (the share kept when motion is reduced).

  /** Drifts of mist (or warm dust haze) lying low over the landscape at several depths. */
  const mist = {
    id: 'mist',
    still: 1,
    n: (A) => per(A, 5, 3, 7),
    blend: 'source-over',
    sprites(L) {
      let c = mixRgb(L.rgb, palette[1] || palette[0], 0.1);
      if (site.warm) c = mixRgb(c, [236, 186, 138], 0.5);
      c = scaleRgb(c, mix(0.52, 0.95, L.day) + 0.08 * L.golden);
      return { wisp: [11, 23, 37].map((s) => mistSprite(c, s)) };
    },
    init(p, anywhere) {
      const z = Math.random();
      p.z = z;
      const [y0, y1] = site.mist;
      p.y = h * mix(y0, y1, clamp(z * 0.75 + Math.random() * 0.25, 0, 1));
      // (narrower where the scene has framing trees at its sides, so drifts fit between them)
      const fr = site.frame || NO_FRAME;
      p.wd = w * mix(0.3, 0.7, z) * rand(0.8, 1.2) * (1 - 0.8 * (fr[0] + fr[1]));
      p.ht = h * mix(0.07, 0.17, z) * rand(0.8, 1.2);
      p.x = anywhere ? rand(-0.2 * w, 1.2 * w) : -p.wd * 0.55 - rand(0, 0.3 * w);
      p.wx = mix(3, 13, z);
      p.a = rand(0.55, 1);
      p.v = pickIndex(3);
      p.seed = rand(0, 400);
    },
    step(p, k) {
      p.x += p.wx * (wind.base + 0.5 * gustAt(clamp(p.x, 0, w))) * k;
      if (p.x - p.wd * 0.55 > w) this.init(p, false);
    },
    draw(parts, alpha, spr) {
      const s = alpha * site.mistA * Math.min(1, mix(0.85, 0.42, F.day) + 0.6 * F.morning + 0.2 * F.gold);
      if (s < 0.004) return;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const pz = PAR(p.z) * 0.6;
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        // A drift fades out as its end reaches the framing trees at either side.
        const fr = site.frame || NO_FRAME;
        const edge = (fr[0] > 0 ? clamp((x - p.wd * 0.4 - (fr[0] - 0.1) * w) / (0.1 * w), 0, 1) : 1) * (fr[1] > 0 ? clamp(((1.1 - fr[1]) * w - x - p.wd * 0.4) / (0.1 * w), 0, 1) : 1);
        // backlit by a low sun, the mist glows
        const a = s * edge * p.a * (0.75 + 0.25 * noise1(clock * 0.03 + p.seed)) * (1 + 1.2 * F.gold * F.sunUp * toSun(x, y)) * calm(x, y, 0.45);
        if (a < 0.004) continue;
        ctx.globalAlpha = a > 1 ? 1 : a;
        put(spr.wisp[p.v], x - p.wd / 2, y - p.ht / 2, p.wd, p.ht);
      }
    },
  };

  // -- snow ----------------------------------------------------------------------------------------

  function snowStep(spec, p, k) {
    const g = gustAt(p.x);
    const tx = p.wx * (wind.base + g) + Math.sin(p.ph) * p.fa;
    const ty = p.fall * (1 + 0.16 * Math.cos(p.ph * 1.7 + 1.1) - 0.22 * g);
    const r = Math.min(1, k * p.resp);
    p.vx += (tx - p.vx) * r;
    p.vy += (ty - p.vy) * r;
    p.x += p.vx * k;
    p.y += p.vy * k;
    p.ph += p.fr * k * (0.7 + 0.6 * noise1(clock * 0.13 + p.seed));
    const m = p.m || 50;
    if (p.x > w + m) p.x -= w + 2 * m;
    else if (p.x < -m) p.x += w + 2 * m;
    if (p.y > p.floor || p.y > h + m) spec.init(p, false);
  }

  const snowRgb = (L) => mixRgb(L.rgb, palette[1] || palette[0], 0.07);
  /** Snowfall thins softly: flakes ranked above the current intensity rest. */
  const snowShown = (p, still) => clamp(((still ? 0.86 : snowfall) - p.rank) * 9, 0, 1);

  /** The far snowfall as patches of tiny flakes drifting down together (at that distance flakes
   *  move as one), settling into the distant landscape: hundreds of flakes for a few draws. */
  const farSnow = {
    id: 'farsnow',
    n: (A) => per(A, 26 * site.snow, 10, 32),
    blend: 'source-over',
    sprites(L) {
      const c = snowRgb(L);
      const S = dpr >= 1.5 ? 256 : 160;
      return { patch: [3, 7, 12, 19, 26].map((s) => patchSprite(c, s, S)) };
    },
    init(p, anywhere) {
      const u = Math.random();
      p.z = 0.06 + 0.26 * u;
      p.d = mix(120, 190, u) * sz * rand(0.9, 1.1); // patch size, css px
      p.m = p.d;
      p.fall = mix(12, 24, u) * rand(0.9, 1.1);
      p.wx = mix(3, 10, u);
      p.fa = mix(2, 6, u);
      p.fr = rand(0.4, 0.9);
      p.ph = rand(0, TAU);
      p.resp = 2;
      p.a = rand(0.7, 1);
      p.v = pickIndex(5);
      p.rank = Math.random();
      p.seed = rand(0, 400);
      p.floor = h * (mix(0.62, 0.93, u) + rand(-0.04, 0.04));
      p.x = rand(-p.d, w + p.d);
      p.y = anywhere ? rand(-p.d * 0.4, p.floor) : -p.d * 0.55 - rand(0, h * 0.12);
      p.vx = p.wx * wind.base;
      p.vy = p.fall;
    },
    step(p, k) {
      snowStep(this, p, k);
    },
    draw(parts, alpha, spr, still) {
      const am = alpha * mix(0.8, 1, F.day);
      const fadeLen = h * 0.12;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        if (y < -p.d || y > h + p.d) continue;
        const a = am * p.a * snowShown(p, still) * calm(x, y, 0.45) * (1 - sstep(p.floor - fadeLen, p.floor, p.y));
        if (a < 0.004) continue;
        ctx.globalAlpha = a > 1 ? 1 : a;
        put(spr.patch[p.v], x - p.d / 2, y - p.d / 2, p.d, p.d);
      }
    },
  };

  /** Middle-distance flakes: soft points, nearer ones tiny crystals; the farther ones settle. */
  const flakes = {
    id: 'flakes',
    n: (A) => per(A, 84 * site.snow, 24, 110),
    blend: 'source-over',
    sprites(L) {
      const c = snowRgb(L);
      return {
        crisp: profileSprite(32, () => c, dotAlpha, 10),
        soft: profileSprite(48, () => c, softAlpha, 12),
        mini: [soften(crystalSprite('stellar', 5, 26, c), 0.7), soften(crystalSprite('dendrite', 11, 26, c), 0.7)],
      };
    },
    init(p, anywhere) {
      const u = Math.pow(Math.random(), 1.1);
      p.z = 0.3 + 0.5 * u;
      p.r = mix(2, 5.2, Math.pow(u, 1.3)) * rand(0.85, 1.15) * sz;
      p.fall = mix(26, 62, Math.pow(u, 1.2)) * rand(0.85, 1.15);
      p.wx = mix(10, 26, u);
      p.fa = mix(8, 24, u) * rand(0.6, 1.2);
      p.fr = rand(0.9, 2);
      p.ph = rand(0, TAU);
      p.resp = mix(2.2, 1.4, u);
      p.sk = u < 0.18 ? 0 : u < 0.55 ? 1 : 2; // point / soft point / tiny crystal
      p.v = pickIndex(2);
      p.a = mix(0.75, 1, u) * rand(0.85, 1.1);
      p.floor = u < 0.28 ? h * (mix(0.82, 0.97, u / 0.28) + rand(-0.04, 0.04)) : h * 3;
      p.glint = Math.random() < 0.2 && u > 0.3 ? rand(0, TAU) : -1;
      p.rank = Math.random();
      p.seed = rand(0, 400);
      p.x = rand(-40, w + 40);
      p.y = anywhere ? rand(-10, Math.min(h, p.floor)) : rand(-0.1 * h, -8);
      p.vx = p.wx * wind.base;
      p.vy = p.fall;
    },
    step(p, k) {
      snowStep(this, p, k);
    },
    draw(parts, alpha, spr, still) {
      const am = alpha * mix(0.82, 1, F.day);
      const fadeLen = h * 0.14;
      const back = 1.6 * F.gold * F.sunUp;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        if (y < -20 || y > h + 20) continue; // flakes waiting above the top edge cost nothing
        let a = p.a * am * snowShown(p, still) * calm(x, y, 0.5);
        if (p.floor < h * 2) a *= 1 - sstep(p.floor - fadeLen, p.floor, p.y);
        if (back > 0.01) a *= 1 + back * toSun(x, y);
        if (p.glint >= 0 && F.day > 0.4) {
          const s = Math.sin(p.ph * 2.3 + p.glint);
          if (s > 0.93) a *= 1 + (s - 0.93) * 12 * (F.day - 0.4);
        }
        if (a < 0.004) continue;
        if (p.sk === 2) blit(spr.mini[p.v], x, y, p.r * 3.4, a);
        else blit(p.sk ? spr.soft : spr.crisp, x, y, p.r * (p.sk ? 3.6 : 3.2), a);
      }
    },
  };

  /** Near flakes as crystals, turning and tilting as they fall; now and then a face glints. */
  const crystals = {
    id: 'crystals',
    n: (A) => per(A, 18 * site.snow, 6, 24),
    blend: 'source-over',
    sprites(L) {
      const c = snowRgb(L);
      const S = dpr >= 1.5 ? 72 : 46;
      const crisp = CRYSTALS.map(([t, s]) => crystalSprite(t, s, S, c));
      return { crisp, soft: crisp.map((sp) => soften(sp, S * 0.03)), star: starSprite(mixRgb(c, WHITE, 0.5), 48) };
    },
    init(p, anywhere) {
      const u = Math.random();
      p.z = 0.8 + 0.18 * u;
      p.r = mix(5.5, 15, u * u) * rand(0.85, 1.15) * sz;
      p.fall = mix(50, 92, u) * rand(0.85, 1.15);
      p.wx = mix(26, 42, u);
      p.fa = mix(18, 32, u) * rand(0.6, 1.2);
      p.fr = rand(0.7, 1.5);
      p.ph = rand(0, TAU);
      p.resp = 1.1;
      p.v = pickIndex(CRYSTALS.length);
      p.soft = u > 0.62; // the nearest are a little out of focus
      p.rot = rand(0, TAU);
      p.vr = rand(0.2, 0.8) * (Math.random() < 0.5 ? -1 : 1);
      p.tilt = rand(0, TAU);
      p.vt = rand(0.4, 1.2);
      p.a = rand(0.72, 0.95) * (p.soft ? 0.82 : 1);
      p.gt = rand(1, 12); // seconds to the next glint
      p.gu = -1; // glint progress (-1: none)
      p.rank = Math.random();
      p.seed = rand(0, 400);
      p.floor = h * 3;
      p.x = rand(-40, w + 40);
      p.y = anywhere ? rand(-20, h) : rand(-0.15 * h, -24);
      p.vx = p.wx * wind.base;
      p.vy = p.fall;
    },
    step(p, k) {
      snowStep(this, p, k);
      p.rot += p.vr * k;
      p.tilt += p.vt * k * (0.6 + 0.4 * noise1(clock * 0.2 + p.seed));
      if (p.gu >= 0) {
        p.gu += k / 0.6;
        if (p.gu >= 1) {
          p.gu = -1;
          p.gt = rand(5, 16);
        }
      } else if ((p.gt -= k) <= 0) p.gu = 0;
    },
    draw(parts, alpha, spr, still) {
      const am = alpha * mix(0.8, 1, F.day);
      const back = 1.4 * F.gold * F.sunUp;
      let nGlint = 0;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        if (y < -40 || y > h + 40 || x < -40 || x > w + 40) continue;
        let a = am * p.a * snowShown(p, still) * calm(x, y, 0.88);
        if (back > 0.01) a *= 1 + back * toSun(x, y);
        if (a < 0.004) continue;
        const fl = 0.32 + 0.68 * Math.abs(Math.cos(p.tilt)); // tilting away foreshortens it
        blitRot((p.soft ? spr.soft : spr.crisp)[p.v], x, y, p.r * 2.3, Math.cos(p.rot), Math.sin(p.rot), 1, fl, a * (0.78 + 0.22 * fl));
        if (p.gu >= 0) nGlint++;
      }
      resetTransform();
      if (!nGlint || still) return;
      // A crystal face catching the sun or the moon: a soft flash that rises and falls.
      const gl = mix(0.4, 0.9, F.day) + 0.3 * F.gold;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (p.gu < 0) continue;
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        const e = Math.sin(Math.PI * p.gu);
        const a = am * gl * e * e * snowShown(p, still) * calm(x, y, 0.95);
        if (a < 0.01) continue;
        blit(spr.star, x, y, p.r * (3 + 1.4 * e), a);
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  };

  /** Flakes right in front of the lens: large, soft, quick. */
  const lensFlakes = {
    id: 'lens',
    n: (A) => per(A, 5 * site.snow, 2, 7),
    blend: 'source-over',
    sprites(L) {
      const c = snowRgb(L);
      return { bokeh: profileSprite(64, () => c, bokehAlpha, 14) };
    },
    init(p, anywhere) {
      p.z = 1;
      p.r = rand(12, 20) * sz;
      p.fall = rand(96, 130);
      p.wx = rand(40, 60);
      p.fa = rand(20, 40);
      p.fr = rand(0.6, 1.2);
      p.ph = rand(0, TAU);
      p.resp = 0.9;
      p.a = rand(0.2, 0.32);
      p.rank = Math.random();
      p.seed = rand(0, 400);
      p.floor = h * 3;
      p.x = rand(-40, w + 40);
      p.y = anywhere ? rand(-20, h) : rand(-0.25 * h, -40);
      p.vx = p.wx;
      p.vy = p.fall;
    },
    step(p, k) {
      snowStep(this, p, k);
    },
    draw(parts, alpha, spr, still) {
      const am = alpha * mix(0.8, 1, F.day);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const x = p.x + parX * 2.1;
        const y = p.y + parY * 2.1;
        if (y < -60 || y > h + 60) continue;
        const a = am * p.a * snowShown(p, still) * calm(x, y, 0.85);
        if (a < 0.004) continue;
        blit(spr.bokeh, x, y, p.r * 4.2, a);
      }
    },
  };

  /** Spindrift: snow streaming along the ground while a gust passes. */
  const spindrift = {
    id: 'spindrift',
    n: (A) => Math.round(per(A, 9, 4, 12) * (site.drift || 0)),
    blend: 'source-over',
    sprites(L) {
      const c = scaleRgb(mixRgb(L.rgb, WHITE, 0.25), mix(0.8, 1, L.day));
      return { rib: [3, 8, 21].map((s) => ribbonSprite(c, s)) };
    },
    init(p, anywhere) {
      p.z = rand(0.55, 1);
      p.x = anywhere ? rand(-0.2 * w, w) : rand(-0.5 * w, -80);
      p.y = h * mix(site.ground || 0.86, 1.0, (p.z - 0.55) / 0.45) + rand(-6, 6);
      p.len = mix(70, 200, p.z) * sz * rand(0.8, 1.2);
      p.th = mix(6, 15, p.z) * sz;
      p.wx = mix(70, 170, p.z);
      p.a = rand(0.28, 0.55);
      p.v = pickIndex(3);
      p.vx = p.wx * 0.3;
      p.g = 0;
    },
    step(p, k) {
      const g = gustAt(clamp(p.x, 0, w));
      p.g += (g - p.g) * Math.min(1, k * 2);
      p.vx += (p.wx * (0.15 + 0.95 * g) - p.vx) * Math.min(1, k * 1.2);
      p.x += p.vx * k;
      if (p.x - p.len > w + 20) this.init(p, false);
    },
    draw(parts, alpha, spr, still) {
      const base = alpha * mix(0.4, 1, F.day);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const a = base * p.a * sstep(0.1, 0.7, still ? 0.45 : p.g) * calm(p.x, p.y, 0.6);
        if (a < 0.004) continue;
        const L = p.len * (0.7 + 0.5 * p.g);
        const pz = PAR(p.z);
        ctx.globalAlpha = a > 1 ? 1 : a;
        put(spr.rib[p.v], p.x + parX * pz - L, p.y + parY * pz - p.th / 2, L, p.th);
      }
    },
  };

  /** Diamond dust: ice crystals hanging in still, cold air, glittering slowly in the light. */
  const diamond = {
    id: 'diamond',
    n: (A) => Math.round(per(A, 20, 8, 26) * (site.diamond || 0)),
    blend: 'lighter',
    sprites(L) {
      const c = mixRgb(L.rgb, WHITE, 0.35);
      return { star: starSprite(c, 40), dot: profileSprite(24, () => c, dotAlpha, 8) };
    },
    init(p) {
      p.z = rand(0.35, 0.95);
      p.x = rand(0, w);
      p.y = h * rand(0.28, 0.98);
      p.wx = mix(3, 14, p.z);
      p.bob = mix(2, 6, p.z);
      p.ph = rand(0, TAU);
      p.fr = rand(0.2, 0.5);
      p.per = rand(3.5, 8);
      p.u = Math.random();
      p.s = mix(5, 13, p.z) * sz;
      p.a = rand(0.5, 1);
      p.seed = rand(0, 400);
      p.vx = p.wx;
      p.still = Math.random() < 0.4;
    },
    step(p, k) {
      p.u += k / p.per;
      if (p.u >= 1) {
        p.u -= 1;
        p.per = rand(3.5, 8);
      }
      p.vx += (p.wx * (wind.base + gustAt(clamp(p.x, 0, w))) - p.vx) * Math.min(1, k);
      p.x += p.vx * k;
      p.ph += p.fr * k;
      p.y += Math.cos(p.ph) * p.bob * k;
      if (p.x > w + 20) p.x -= w + 40;
    },
    draw(parts, alpha, spr, still) {
      const lit = alpha * (mix(0.75, 1, F.day) + 0.3 * F.gold);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        let e;
        if (still) e = p.still ? 0.7 : 0.12;
        else {
          const s = Math.sin(Math.PI * p.u);
          e = s * s * s * s * s * s;
        }
        const a = lit * p.a * (0.12 + 0.88 * e) * calm(x, y, 0.95);
        if (a < 0.01) continue;
        if (e > 0.25) blit(spr.star, x, y, p.s * (0.7 + 0.5 * e), a);
        else blit(spr.dot, x, y, p.s * 0.3, a);
      }
    },
  };

  // -- forest --------------------------------------------------------------------------------------

  /** Pollen in the sunlight; toward the sun the specks catch more light. */
  const pollen = {
    id: 'pollen',
    n: (A) => per(A, 22, 10, 30),
    blend: 'source-over',
    sprites(L) {
      const pc = mixRgb(L.rgb, [255, 230, 168], 0.6);
      return {
        pollen: profileSprite(32, () => pc, (t) => (0.9 * Math.exp(-((t / 0.28) ** 2)) + 0.14 * Math.exp(-((t / 0.6) ** 2))) * (1 - sstep(0.85, 1, t)), 12),
        fluff: profileSprite(64, () => pc, bokehAlpha, 14),
      };
    },
    init(p, anywhere) {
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
    },
    step(p, k) {
      const g = gustAt(p.x);
      const tx = p.wx * (wind.base + g) * (0.65 + 0.35 * noise1(clock * 0.2 + p.seed));
      const ty = p.rise + Math.cos(p.ph) * p.bob - g * 6 * (0.5 + p.z);
      const r = Math.min(1, k * 1.5);
      p.vx += (tx - p.vx) * r;
      p.vy += (ty - p.vy) * r;
      p.x += p.vx * k;
      p.y += p.vy * k;
      p.ph += p.fr * k;
      if (p.x > w + 30) this.init(p, false);
      if (p.y < -30) p.y += h + 60;
      else if (p.y > h + 30) p.y -= h + 60;
    },
    draw(parts, alpha, spr) {
      const poA = alpha * sstep(0.3, 0.85, F.day);
      if (poA < 0.004) return;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        const near = p.z > 0.85;
        const fwd = 0.75 + 0.9 * F.sunUp * toSun(x, y);
        // Above the skyline (about half-way up) they would read as daytime stars, so they fade out there.
        const a = p.a * poA * fwd * sstep(0.4 * h, 0.58 * h, y) * (0.78 + 0.22 * Math.sin(p.ph * 2.1 + p.seed)) * calm(x, y, near ? 0.8 : 0.5);
        if (a < 0.004) continue;
        blit(near ? spr.fluff : spr.pollen, x, y, p.r * 5, a);
      }
    },
  };

  /** Dandelion seeds drifting on their parachutes, swinging under them; lit up toward the sun. */
  const seeds = {
    id: 'seeds',
    n: (A) => per(A, 7, 4, 10),
    blend: 'source-over',
    sprites(L) {
      const fil = scaleRgb(mixRgb(mixRgb([250, 246, 236], L.rgb, 0.5), WHITE, 0.1), mix(0.5, 1, L.day));
      const sd = scaleRgb([126, 96, 62], mix(0.35, 1, L.day));
      const S = dpr >= 1.5 ? 72 : 46;
      return { side: [fluffSprite(true, 3, fil, sd, S), fluffSprite(true, 9, fil, sd, S)], top: fluffSprite(false, 4, fil, sd, S) };
    },
    init(p, anywhere) {
      const z = rand(0.3, 1);
      p.z = z;
      p.r = mix(5, 14, z * z) * sz * rand(0.85, 1.15); // parachute radius
      p.x = anywhere ? rand(-20, w + 20) : rand(-90, -30);
      p.y = h * rand(0.3, 0.92);
      p.wx = mix(10, 36, z);
      p.rise = rand(-4, 3);
      p.bob = mix(3, 10, z);
      p.ph = rand(0, TAU);
      p.fr = rand(0.2, 0.45);
      p.rot = 0;
      p.top = Math.random() < 0.3;
      p.v = pickIndex(2);
      p.a = rand(0.65, 0.95);
      p.seed = rand(0, 400);
      p.vx = p.wx * wind.base;
      p.vy = 0;
    },
    step(p, k) {
      const g = gustAt(p.x);
      const tx = p.wx * (wind.base + g) * (0.6 + 0.4 * noise1(clock * 0.15 + p.seed));
      const ty = p.rise + Math.cos(p.ph) * p.bob - g * 10 * (0.4 + p.z);
      const r = Math.min(1, k * 1.2);
      p.vx += (tx - p.vx) * r;
      p.vy += (ty - p.vy) * r;
      p.x += p.vx * k;
      p.y += p.vy * k;
      p.ph += p.fr * k;
      p.rot = 0.3 * noise1(clock * 0.3 + p.seed) + clamp((p.vx - p.wx) * 0.01, -0.3, 0.3);
      if (p.x > w + 50) this.init(p, false);
      if (p.y < -50) p.y += h * 0.6;
      else if (p.y > h + 50) p.y -= h * 0.6;
    },
    draw(parts, alpha, spr) {
      const vis = alpha * mix(0.3, 1, F.day) * sstep(0.08, 0.4, F.day + 0.6 * F.gold);
      if (vis < 0.004) return;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        if (x < -40 || x > w + 40 || y < -40 || y > h + 40) continue;
        const a = vis * p.a * (1 + 0.8 * F.sunUp * toSun(x, y)) * calm(x, y, 0.8);
        if (a < 0.004) continue;
        blitRot(p.top ? spr.top : spr.side[p.v], x, y, p.r * 2.9, Math.cos(p.rot), Math.sin(p.rot), 1, 1, a);
      }
      resetTransform();
    },
  };

  /** Tumbling leaves (petal-like flight: they sink edge-on and sail face-on). */
  function leafSpecies(id, count, cols, round) {
    return {
      id,
      n: count,
      blend: 'source-over',
      sprites(L) {
        const k = mix(0.4, 1, L.day);
        const lit = (c) => litRgb(c, L.rgb, k);
        return {
          front: cols.map((c) => leafSprite(lit(c), lit(scaleRgb(c, 0.6)), round, false, q())),
          back: cols.map((c) => leafSprite(lit(mixRgb(c, [200, 200, 160], 0.3)), lit(scaleRgb(c, 0.75)), round, true, q())),
        };
      },
      init(p, anywhere) {
        const z = rand(0.35, 1);
        p.z = z;
        p.len = mix(8, 18, z) * sz * rand(0.85, 1.15);
        p.fall = mix(16, 46, z) * rand(0.8, 1.2);
        p.wx = mix(12, 52, z);
        p.rot = rand(0, TAU);
        p.vr = rand(0.3, 1.1) * (Math.random() < 0.5 ? -1 : 1);
        p.flip = rand(0, TAU);
        p.vf = rand(0.9, 2);
        p.gl = rand(0, TAU);
        p.gf = rand(0.4, 0.9);
        p.ga = mix(6, 24, z);
        p.axis = Math.random() < 0.5;
        p.a = rand(0.7, 0.95);
        p.v = pickIndex(cols.length);
        p.seed = rand(0, 400);
        p.x = anywhere ? rand(0, w) : rand(-0.1 * w, 0.9 * w);
        p.y = anywhere ? rand(0, h) : rand(-60, -20);
        p.vx = p.wx * wind.base;
        p.vy = p.fall;
      },
      step(p, k) {
        const g = gustAt(clamp(p.x, 0, w));
        const edge = 1 - Math.abs(Math.cos(p.flip));
        const tx = p.wx * (wind.base + g) + Math.cos(p.gl) * p.ga;
        const ty = p.fall * (0.55 + 0.9 * edge - 0.5 * g);
        const r = Math.min(1, k * 1.5);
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
        const am = alpha * mix(0.75, 1, F.day) * sstep(0.05, 0.35, F.day + 0.5 * F.gold);
        if (am < 0.004) return;
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          const pz = PAR(p.z);
          const x = p.x + parX * pz;
          const y = p.y + parY * pz;
          if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
          const c = Math.cos(p.flip);
          const ax = Math.max(0.12, Math.abs(c));
          const a = am * p.a * (0.75 + 0.25 * ax) * calm(x, y, 0.75);
          if (a < 0.004) continue;
          const sp = (c < 0 ? spr.back : spr.front)[p.v];
          blitRot(sp, x, y, p.len * 1.6, Math.cos(p.rot), Math.sin(p.rot), p.axis ? ax : 1, p.axis ? 1 : ax, a);
        }
        resetTransform();
      },
    };
  }

  const forestLeaves = leafSpecies('leaves', (A) => per(A, 6, 3, 8), [[172, 192, 70], [226, 176, 58], [200, 122, 46]], true);
  const sakuraLeaves = leafSpecies('sleaves', (A) => per(A, 2, 1, 3), [[150, 112, 62], [128, 150, 70]], false);

  /** A swarm of midges dancing in a shaft of low golden light. */
  const midges = {
    id: 'midges',
    n: () => 8,
    blend: 'lighter',
    sprites(L) {
      const c = mixRgb(L.rgb, [255, 228, 172], 0.5);
      return { dot: profileSprite(16, () => c, glowAlpha, 8) };
    },
    pre(st, k) {
      if (st.cx === undefined || st.w !== w || st.h !== h) {
        const left = Math.random() < 0.5;
        st.cx = w * (left ? rand(0.08, 0.26) : rand(0.74, 0.92));
        st.cy = h * rand(0.6, 0.76);
        st.w = w;
        st.h = h;
      }
      st.cx += noise1(clock * 0.05 + 7) * 8 * k;
      st.cy += noise1(clock * 0.07 + 19) * 5 * k;
    },
    init(p) {
      p.z = 0.7;
      p.ax = rand(5, 22) * sz;
      p.ay = rand(4, 16) * sz;
      p.fx = rand(1.1, 3.2);
      p.fy = rand(1.4, 3.8);
      p.px = rand(0, TAU);
      p.py = rand(0, TAU);
      p.a = rand(0.45, 1);
    },
    step(p, k) {
      p.px += p.fx * k;
      p.py += p.fy * k;
    },
    draw(parts, alpha, spr) {
      const st = grp;
      if (st.cx === undefined) return;
      const vis = alpha * F.gold * F.sunUp * sstep(0.05, 0.3, F.day + 0.2);
      if (vis < 0.01) return;
      const cx = st.cx + parX * 1.6;
      const cy = st.cy + parY * 1.6;
      const lit = vis * (0.4 + 1.2 * toSun(cx, cy)) * calm(cx, cy, 0.8);
      const d = 4.5 * sz;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const x = cx + Math.sin(p.px) * p.ax + Math.sin(p.px * 2.3 + 1) * p.ax * 0.3;
        const y = cy + Math.sin(p.py) * p.ay;
        blit(spr.dot, x, y, d, lit * p.a);
      }
    },
  };

  /** Fireflies over the meadow at dusk and night: a fast rise, a held glow, a slow fade, long dark
   *  spells, some double flashes, rising a little while lit. */
  const fireflies = {
    id: 'fireflies',
    n: (A) => per(A, 58, 20, 70),
    blend: 'lighter',
    sprites() {
      return {
        glow: profileSprite(
          64,
          (t) => mixRgb([255, 255, 226], [190, 236, 92], sstep(0, 0.2, t)),
          (t) => Math.min(1, Math.exp(-((t / 0.045) ** 2)) + 0.5 * Math.exp(-((t / 0.15) ** 2)) + 0.16 * Math.exp(-((t / 0.42) ** 2))) * (1 - sstep(0.8, 1, t)),
          24,
        ),
        bokeh: profileSprite(64, () => [214, 244, 120], (t) => bokehAlpha(t) * 0.8 + 0.25 * Math.exp(-((t / 0.3) ** 2)), 14),
      };
    },
    init(p, anywhere) {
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
      p.lit = Math.random() < 0.5; // shown glowing in a still frame
    },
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
      const tx = Math.cos(p.th) * p.sp + (p.hx - p.x) * 0.05 + gustAt(clamp(p.x, 0, w)) * 10 * (0.4 + p.z);
      const ty = Math.sin(p.th) * p.sp * 0.55 + (p.hy - p.y) * 0.08 - b * 8 * (0.5 + p.z);
      const r = Math.min(1, k * 1.2);
      p.vx += (tx - p.vx) * r;
      p.vy += (ty - p.vy) * r;
      p.x += p.vx * k;
      p.y += p.vy * k;
    },
    draw(parts, alpha, spr, still) {
      // Fireflies belong to dusk and night; mornings hand over to pollen sooner.
      const ffA = alpha * (1 - (light.dawn ? sstep(0.06, 0.5, F.day) : sstep(0.2, 0.85, F.day)));
      if (ffA < 0.004) return;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const b = still ? (p.lit ? 0.6 : 0) : this.flash(p);
        if (b < 0.01) continue;
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        const a = ffA * b * p.peak * calm(x, y, 0.55);
        if (a < 0.004) continue;
        if (p.z > 0.82) blit(spr.bokeh, x, y, p.size * 0.5, a);
        else blit(spr.glow, x, y, p.size, a);
      }
    },
  };

  /** Flutterers: butterflies by day, moths by moonlight. They come and go, keep to the lower part
   *  of the view, steer clear of the timer, flap and glide. */
  function flutterSpecies(id, opts) {
    return {
      id,
      still: 0.5,
      n: opts.n,
      blend: 'source-over',
      sprites: opts.sprites,
      init(p, anywhere) {
        p.z = rand(0.6, 0.9);
        p.v = pickIndex(opts.kinds);
        p.s = mix(opts.size[0], opts.size[1], (p.z - 0.6) / 0.3) * sz; // wingspan, css px
        p.wait = anywhere && Math.random() < 0.7 ? 0 : rand(opts.gap[0], opts.gap[1]) * (anywhere ? 0.3 : 1);
        p.dir = Math.random() < 0.5 ? 1 : -1;
        p.x = anywhere && !p.wait ? rand(0.08, 0.92) * w : p.dir > 0 ? -30 : w + 30;
        p.y = h * rand(opts.band[0], opts.band[1]);
        p.vx = p.dir * 20;
        p.vy = 0;
        p.flap = rand(0, TAU);
        p.seed = rand(0, 400);
      },
      step(p, k) {
        if (p.wait > 0) {
          p.wait -= k;
          return;
        }
        const s = p.seed;
        let ax = noise1(clock * opts.jit + s) * 90 + p.dir * 14 - p.vx * 0.7;
        let ay = noise1(clock * opts.jit * 1.1 + s + 50) * 80 + (h * (opts.band[0] + opts.band[1]) * 0.5 - p.y) * 0.25 - p.vy * 0.7;
        // keep clear of the timer
        const dx = p.x - ring.x;
        const dy = p.y - ring.y;
        const rr = ring.r * 1.45;
        const d2 = dx * dx + dy * dy;
        if (d2 < rr * rr) {
          const d = Math.sqrt(d2) || 1;
          const f = ((rr - d) / rr) * 260;
          ax += (dx / d) * f;
          ay += (dy / d) * f;
        }
        p.vx += ax * k;
        p.vy += ay * k;
        const glide = sstep(0.25, 0.6, noise1(clock * 0.4 + s * 3));
        p.gl = glide;
        p.flap += k * mix(opts.flap, 5, glide * opts.glides);
        p.x += p.vx * k;
        p.y += p.vy * k;
        if (p.x < -60 || p.x > w + 60 || p.y < h * 0.3 || p.y > h + 40) this.init(p, false);
      },
      draw(parts, alpha, spr, still) {
        const vis = alpha * opts.vis();
        if (vis < 0.01) return;
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          if (p.wait > 0) continue;
          const pz = PAR(p.z);
          const c = Math.cos(p.flap);
          const open = still ? 0.9 : mix(0.2 + 0.8 * (0.5 + 0.5 * c), 0.92, p.gl * opts.glides);
          const x = p.x + parX * pz;
          const y = p.y + parY * pz - (still ? 0 : Math.sin(p.flap) * 1.2 * (1 - p.gl));
          const a = vis * calm(x, y, 0.7);
          if (a < 0.01) continue;
          const sp = Math.hypot(p.vx, p.vy) || 1;
          // the sprite's head points up (-y): rotate it onto the direction of flight
          const cs = -p.vy / sp;
          const sn = p.vx / sp;
          blitRot(spr.wing[p.v], x, y, p.s, cs, sn, open, 1, a);
        }
        resetTransform();
      },
    };
  }

  const butterflies = flutterSpecies('butterflies', {
    n: (A) => (A > 3e6 ? 3 : 2),
    kinds: BUTTERFLIES.length,
    size: [11, 17],
    gap: [15, 50],
    band: [0.6, 0.9],
    jit: 0.6,
    flap: 30,
    glides: 1,
    vis: () => sstep(0.4, 0.75, F.day),
    sprites(L) {
      const k = mix(0.55, 1, L.day);
      return { wing: BUTTERFLIES.map((pat) => butterflySprite(pat, L.rgb, k, q())) };
    },
  });

  const moths = flutterSpecies('moths', {
    n: () => 2,
    kinds: 2,
    size: [9, 13],
    gap: [20, 60],
    band: [0.55, 0.88],
    jit: 1.3,
    flap: 42,
    glides: 0.3,
    vis: () => 0.6 * (1 - sstep(0.1, 0.5, F.day)),
    sprites(L) {
      return { wing: [mothSprite(litRgb([206, 196, 178], L.rgb, 0.8), q()), mothSprite(litRgb([186, 180, 172], L.rgb, 0.7), q())] };
    },
  });

  // -- sakura --------------------------------------------------------------------------------------

  /** Petals tumbling on the breeze. Gusts shake flurries loose from the tree (upper left); far petals
   *  are small, slow and faint, near ones large and out of focus; moonlight cools them. */
  const petals = {
    id: 'petals',
    n: (A) => per(A, 48, 16, 60),
    blend: 'source-over',
    sprites(L) {
      const tint = palette[0];
      const k = mix(0.8, 1, smooth(L.day));
      const lit = [
        [255, 183, 211],
        [250, 200, 222],
      ].map((c) => {
        const base = mixRgb(c, tint, 0.16);
        const tinted = base.map((v, j) => (v * L.rgb[j]) / 255);
        return mixRgb(base, tinted, 0.7).map((v) => Math.round(v * k));
      });
      const Q = q();
      const front = [];
      const back = [];
      for (let s = 0; s < PETALS.length; s++) {
        for (const c of lit) {
          front.push(petalSprite(s, c, false, Q));
          back.push(petalSprite(s, c, true, Q));
        }
      }
      return { front, back, frontBlur: front.map((sp) => soften(sp, 2.4 * Q)), backBlur: back.map((sp) => soften(sp, 2.4 * Q)) };
    },
    init(p, anywhere) {
      const z = Math.pow(Math.random(), 1.15);
      p.z = z;
      p.len = mix(9, 32, Math.pow(z, 1.3)) * sz * rand(0.85, 1.15);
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
      p.v = pickIndex(PETALS.length * 2);
      p.seed = rand(0, 400);
      p.age = 1;
      p.wait = 0;
      if (anywhere) {
        p.x = rand(-0.05 * w, w);
        p.y = rand(-0.05 * h, h);
      } else {
        p.wait = rand(0, 7); // waits until the next gust (or its time) to leave the tree
        p.x = -100;
        p.y = -100;
      }
      p.vx = p.wx * wind.base;
      p.vy = p.fall;
    },
    enter(p) {
      const r = Math.random();
      if (r < 0.4) {
        // let go from the canopy at the upper left, fading in
        p.x = w * rand(0.0, 0.32);
        p.y = h * rand(0.02, 0.34);
        p.age = 0;
      } else if (r < 0.4 + 0.6 * (w / (w + h * 0.8))) {
        p.x = w * (Math.pow(Math.random(), 1.15) * 1.2 - 0.25);
        p.y = rand(-60, -20);
      } else {
        p.x = rand(-60, -20);
        p.y = rand(-0.05 * h, h * 0.75);
      }
      p.vx = p.wx * wind.base;
      p.vy = p.fall * 0.5;
    },
    step(p, k) {
      if (p.wait > 0) {
        p.wait -= k * (1 + 8 * gustAt(w * 0.15));
        if (p.wait <= 0) this.enter(p);
        return;
      }
      if (p.age < 1) p.age = Math.min(1, p.age + k / 0.8);
      const g = gustAt(clamp(p.x, 0, w));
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
      const am = alpha * mix(0.82, 1, F.day);
      const back = 0.7 * F.sunUp * (0.4 + 0.6 * F.gold); // light through the petals toward the sun
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (p.wait > 0) continue;
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
        const c = Math.cos(p.flip);
        const ax = Math.max(0.1, Math.abs(c));
        let a = am * p.a * p.age * (0.7 + 0.3 * ax) * calm(x, y, p.blur ? 0.88 : 0.65);
        if (back > 0.01) a *= 1 + back * toSun(x, y);
        if (a < 0.004) continue;
        const sp = (c < 0 ? (p.blur ? spr.backBlur : spr.back) : p.blur ? spr.frontBlur : spr.front)[p.v];
        blitRot(sp, x, y, p.len, Math.cos(p.rot), Math.sin(p.rot), p.axis ? ax : 1, p.axis ? 1 : ax, a);
      }
      resetTransform();
    },
  };

  /** Whole blossoms: heavier, they fall faster and turn slowly. */
  const blossoms = {
    id: 'blossoms',
    n: (A) => per(A, 3, 2, 4),
    blend: 'source-over',
    sprites(L) {
      const k = mix(0.78, 1, smooth(L.day));
      const base = mixRgb([255, 190, 216], palette[0], 0.12);
      const c = mixRgb(base, litRgb(base, L.rgb), 0.7).map((v) => Math.round(v * k));
      return { front: blossomSprite(c, false, q()), back: blossomSprite(c, true, q()) };
    },
    init(p, anywhere) {
      const z = rand(0.45, 0.95);
      p.z = z;
      p.d = mix(14, 30, z) * sz;
      p.fall = mix(34, 70, z);
      p.wx = mix(12, 40, z);
      p.rot = rand(0, TAU);
      p.vr = rand(0.3, 0.8) * (Math.random() < 0.5 ? -1 : 1);
      p.tilt = rand(0, TAU);
      p.vt = rand(0.4, 0.9);
      p.ph = rand(0, TAU);
      p.a = rand(0.75, 0.95);
      p.x = anywhere ? rand(0, w) : rand(-0.1 * w, 0.6 * w);
      p.y = anywhere ? rand(0, h) : rand(-80, -30);
      p.vx = p.wx;
      p.vy = p.fall;
    },
    step(p, k) {
      const g = gustAt(clamp(p.x, 0, w));
      p.vx += (p.wx * (wind.base + g) + Math.sin(p.ph) * 10 - p.vx) * Math.min(1, k * 1.4);
      p.vy += (p.fall * (1 - 0.3 * g) - p.vy) * Math.min(1, k * 1.4);
      p.x += p.vx * k;
      p.y += p.vy * k;
      p.ph += 0.8 * k;
      p.rot += p.vr * k;
      p.tilt += p.vt * k;
      if (p.x > w + 50 || p.y > h + 50) this.init(p, false);
    },
    draw(parts, alpha, spr) {
      const am = alpha * mix(0.82, 1, F.day);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
        const c = Math.cos(p.tilt);
        const fl = 0.3 + 0.7 * Math.abs(c);
        const a = am * p.a * calm(x, y, 0.8);
        if (a < 0.004) continue;
        blitRot(c < -0.2 ? spr.back : spr.front, x, y, p.d, Math.cos(p.rot), Math.sin(p.rot), 1, fl, a);
      }
      resetTransform();
    },
  };

  /** A dragonfly hunting over the pond by day: hovers, darts to a new spot, now and then leaves. */
  const dragonfly = {
    id: 'dragonfly',
    still: 1,
    n: () => 1,
    blend: 'source-over',
    sprites(L) {
      const k = mix(0.5, 1, L.day);
      return { body: [dragonflySprite([58, 140, 176], L.rgb, k, q()), dragonflySprite([196, 76, 52], L.rgb, k, q())] };
    },
    spot(p) {
      let x = p.x + rand(-240, 240) * sz;
      if (Math.abs(x - w / 2) < ring.r * 1.25) x = w / 2 + Math.sign(x - w / 2 || 1) * ring.r * 1.35;
      p.tx = clamp(x, w * 0.04, w * 0.96);
      p.ty = h * rand(0.77, 0.93);
    },
    init(p, anywhere) {
      p.z = 0.75;
      p.s = rand(24, 30) * sz;
      p.v = pickIndex(2);
      p.wait = anywhere ? rand(0, 8) : rand(25, 70);
      const left = Math.random() < 0.5;
      p.x = left ? -50 : w + 50;
      p.y = h * rand(0.72, 0.86);
      p.vx = 0;
      p.vy = 0;
      p.hd = left ? 0 : Math.PI;
      p.hold = 0;
      p.trips = 3 + pickIndex(6);
      p.leaving = false;
      p.seed = rand(0, 400);
      this.spot(p);
      p.tx = left ? w * rand(0.06, 0.3) : w * rand(0.7, 0.94);
    },
    step(p, k) {
      if (p.wait > 0) {
        p.wait -= k;
        return;
      }
      if ((p.hold -= k) <= 0) {
        if (--p.trips <= 0 && !p.leaving) {
          p.leaving = true;
          p.tx = p.x < w / 2 ? -120 : w + 120;
          p.ty = p.y - rand(20, 80);
        } else if (!p.leaving) this.spot(p);
        p.hold = rand(1.2, 3.6);
      }
      // a stiff, well-damped spring: quick darts that settle into a hover
      p.vx += ((p.tx - p.x) * 40 - p.vx * 11) * k;
      p.vy += ((p.ty - p.y) * 40 - p.vy * 11) * k;
      p.x += p.vx * k;
      p.y += p.vy * k;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 40) {
        const t = Math.atan2(p.vy, p.vx);
        let d = t - p.hd;
        d -= Math.round(d / TAU) * TAU;
        p.hd += d * Math.min(1, k * 10);
      }
      if (p.leaving && (p.x < -80 || p.x > w + 80)) this.init(p, false);
    },
    draw(parts, alpha, spr, still) {
      const vis = alpha * sstep(0.4, 0.75, F.day);
      if (vis < 0.01) return;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (p.wait > 0) continue;
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz + (still ? 0 : Math.sin(clock * 6 + p.seed) * 1.2);
        if (x < -60 || x > w + 60) continue;
        // sprite head points up (-y): heading angle 0 (right) needs a quarter turn
        blitRot(spr.body[p.v], x, y, p.s * 1.4, Math.cos(p.hd + Math.PI / 2), Math.sin(p.hd + Math.PI / 2), 1, 1, vis * calm(x, y, 0.7));
      }
      resetTransform();
    },
  };

  // -- desert --------------------------------------------------------------------------------------

  const warmRgb = (L, i) => mixRgb(mixRgb([[255, 208, 156], [255, 186, 142], [255, 226, 180]][i], palette[i % palette.length], 0.18), L.rgb, 0.3);
  const sandRgb = (L) => mixRgb(mixRgb([232, 196, 152], L.rgb, 0.45), WHITE, 0.15);
  /** Dust glows only in sunlight, much more when backlit by a low sun. */
  const dustLight = () => mix(0.38, 0.8, Math.max(F.day, F.gold));

  /** Fine dust hanging over the sand. */
  const dustMotes = {
    id: 'motes',
    n: (A) => per(A, 68, 24, 86),
    blend: 'lighter',
    sprites(L) {
      return { mote: [0, 1, 2].map((i) => profileSprite(32, () => warmRgb(L, i), moteAlpha, 12)) };
    },
    init(p, anywhere) {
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
      p.seed = rand(0, 400);
      p.x = anywhere ? rand(-10, w + 10) : -10;
      p.y = p.y0;
      p.vx = p.wx * wind.base;
    },
    step(p, k) {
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
      const base = alpha * dustLight();
      const back = 3 * F.gold * F.sunUp;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        const fwd = 1 + back * toSun(x, y);
        const a = base * p.a * fwd * (0.75 + 0.25 * Math.sin(clock * p.tw + p.ph * 3)) * calm(x, y, 0.5);
        if (a < 0.004) continue;
        blit(spr.mote[p.v], x, y, p.r * (4.6 + 0.5 * fwd), a); // backlit motes bloom a little
      }
    },
  };

  /** Larger grains tumbling past close by, their facets flashing as they turn. */
  const grains = {
    id: 'grains',
    n: (A) => per(A, 12, 5, 16),
    blend: 'source-over',
    sprites(L) {
      const c = sandRgb(L);
      return { grain: [2, 5, 9, 14].map((s) => grainSprite(scaleRgb(c, mix(0.55, 1, L.day)), s)), glint: starSprite(mixRgb(c, WHITE, 0.5), 32) };
    },
    init(p, anywhere) {
      p.z = rand(0.6, 1);
      p.y0 = h * mix(0.6, 0.97, (p.z - 0.6) / 0.4) + rand(-0.06, 0.04) * h;
      p.r = mix(1.8, 3.6, (p.z - 0.6) / 0.4) * sz * rand(0.8, 1.2);
      p.wx = mix(30, 70, (p.z - 0.6) / 0.4);
      p.bob = rand(4, 12);
      p.ph = rand(0, TAU);
      p.fr = rand(0.3, 0.8);
      p.rot = rand(0, TAU);
      p.vr = rand(0.8, 2) * (Math.random() < 0.5 ? -1 : 1);
      p.v = pickIndex(4);
      p.a = rand(0.6, 0.9);
      p.seed = rand(0, 400);
      p.x = anywhere ? rand(0, w) : rand(-60, -10);
      p.y = p.y0;
      p.vx = p.wx * 0.5;
    },
    step(p, k) {
      const g = gustAt(clamp(p.x, 0, w));
      p.vx += (p.wx * (0.35 + 0.75 * wind.base * 0.5 + g) - p.vx) * Math.min(1, k * 1.2);
      p.x += p.vx * k;
      p.ph += p.fr * k;
      p.rot += p.vr * (1 + g) * k;
      p.y = p.y0 + Math.sin(p.ph) * p.bob - g * 14;
      if (p.x > w + 20) this.init(p, false);
    },
    draw(parts, alpha, spr, still) {
      // grains only show in daylight (by night they are lost against the sand)
      const vis = alpha * mix(0.4, 1, Math.max(F.day, F.gold)) * sstep(0.1, 0.35, Math.max(F.day, F.gold));
      if (vis < 0.004) return;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        const a = vis * p.a * calm(x, y, 0.6);
        if (a < 0.004) continue;
        blitRot(spr.grain[p.v], x, y, p.r * 2.2, Math.cos(p.rot), Math.sin(p.rot), 1, 1, a);
      }
      resetTransform();
      if (still) return;
      // a facet turning toward the sun flashes softly
      const sun = Math.max(F.day, F.gold) * F.sunUp;
      if (sun < 0.05) return;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const f = Math.cos(p.rot * 1.5 + p.seed);
        if (f < 0.9) continue;
        const e = (f - 0.9) / 0.1;
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        blit(spr.glint, x, y, p.r * 5, vis * sun * e * e * 0.7 * calm(x, y, 0.9));
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  };

  /** Saltation: in a gust, sand grains hop along the ground in low arcs. */
  const hop = {
    id: 'hop',
    still: 0,
    n: (A) => per(A, 16, 8, 22),
    blend: 'source-over',
    sprites(L) {
      return { dot: profileSprite(16, () => scaleRgb(sandRgb(L), mix(0.6, 1, L.day)), dotAlpha, 8) };
    },
    init(p) {
      p.z = rand(0.6, 1);
      p.gy = h * mix(site.ground || 0.86, 0.995, (p.z - 0.6) / 0.4);
      p.x = rand(0, w);
      p.y = p.gy;
      p.vx = 0;
      p.vy = 0;
      p.air = false;
      p.r = mix(1, 1.9, (p.z - 0.6) / 0.4) * sz;
    },
    step(p, k) {
      const g = gustAt(clamp(p.x, 0, w));
      if (!p.air) {
        if (g > 0.35 && Math.random() < k * 2.5 * g) {
          const s = mix(0.6, 1, (p.z - 0.6) / 0.4);
          p.air = true;
          p.vy = -rand(50, 120) * (0.6 + g) * s;
          p.vx = rand(60, 150) * (0.4 + g) * s;
        }
        return;
      }
      p.vy += 320 * k;
      p.x += p.vx * k;
      p.y += p.vy * k;
      if (p.y >= p.gy) {
        p.y = p.gy;
        if (g > 0.3 && Math.random() < 0.6) {
          p.vy = -Math.abs(p.vy) * 0.45 - rand(20, 60);
          p.vx *= 0.8;
        } else p.air = false;
      }
      if (p.x > w + 10) p.x -= w + 20;
    },
    draw(parts, alpha, spr) {
      const vis = alpha * mix(0.45, 1, Math.max(F.day, F.gold));
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (!p.air) continue;
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        const a = vis * 0.85 * sstep(0, 4, p.gy - p.y) * calm(x, y, 0.6);
        if (a < 0.01) continue;
        blit(spr.dot, x, y, p.r * 3, a);
      }
    },
  };

  /** Streamers of sand lifted off the ground while a gust passes. */
  const wisps = {
    id: 'wisps',
    n: (A) => per(A, 10, 5, 13),
    blend: 'source-over',
    sprites(L) {
      const c = sandRgb(L);
      return { rib: [5, 12, 33].map((s) => ribbonSprite(c, s)) };
    },
    init(p, anywhere) {
      p.z = rand(0.6, 1);
      p.x = anywhere ? rand(-0.2 * w, w) : rand(-0.4 * w, -40);
      p.y = h * mix(0.84, 1.0, (p.z - 0.6) / 0.4) + rand(-6, 6);
      p.len = mix(40, 120, (p.z - 0.6) / 0.4) * sz * rand(0.8, 1.2);
      p.th = mix(4, 9, (p.z - 0.6) / 0.4) * sz;
      p.wx = mix(60, 150, (p.z - 0.6) / 0.4);
      p.a = rand(0.18, 0.4);
      p.v = pickIndex(3);
      p.vx = p.wx * 0.3;
      p.g = 0;
    },
    step(p, k) {
      const g = gustAt(clamp(p.x, 0, w));
      p.g += (g - p.g) * Math.min(1, k * 2);
      p.vx += (p.wx * (0.2 + 0.9 * g) - p.vx) * Math.min(1, k * 1.2);
      p.x += p.vx * k;
      if (p.x - p.len > w + 20) this.init(p, false);
    },
    draw(parts, alpha, spr, still) {
      const wa = alpha * mix(0.45, 1, F.day);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const a = wa * p.a * sstep(0.12, 0.8, still ? 0.4 : p.g) * calm(p.x, p.y, 0.6);
        if (a < 0.004) continue;
        const pz = PAR(p.z);
        const L = p.len * (0.7 + 0.5 * p.g);
        ctx.globalAlpha = a > 1 ? 1 : a;
        put(spr.rib[p.v], p.x + parX * pz - L, p.y + parY * pz - p.th / 2, L, p.th);
      }
    },
  };

  /** A few defocused motes close to the viewer. */
  const dustBokeh = {
    id: 'dbokeh',
    n: (A) => per(A, 5, 3, 7),
    blend: 'lighter',
    sprites(L) {
      return { bokeh: [0, 1].map((i) => profileSprite(96, () => warmRgb(L, i), bokehAlpha, 16)) };
    },
    init(p, anywhere) {
      p.z = rand(0.85, 1);
      p.x = rand(-40, w + 40);
      p.y = h * rand(0.48, 0.96);
      p.r = rand(14, 34) * sz;
      p.wx = rand(3, 9);
      p.a = rand(0.05, 0.11);
      p.u = anywhere ? Math.random() : 0;
      p.dur = rand(16, 30);
      p.v = pickIndex(2);
    },
    step(p, k) {
      p.u += k / p.dur;
      p.x += p.wx * wind.base * k;
      if (p.u >= 1 || p.x > w + 60) this.init(p, false);
    },
    draw(parts, alpha, spr) {
      const base = alpha * dustLight();
      const back = 3 * F.gold * F.sunUp;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        const a = base * p.a * Math.sin(Math.PI * clamp(p.u, 0, 1)) * (1 + back * toSun(x, y)) * calm(x, y, 0.8);
        if (a < 0.004) continue;
        blit(spr.bokeh[p.v], x, y, p.r * 2, a);
      }
    },
  };

  /** Once in a while a dust devil whirls up far out on the plain, wanders, and dies away. */
  const devil = {
    id: 'devil',
    still: 0,
    n: () => 18,
    blend: 'lighter',
    sprites(L) {
      const c = warmRgb(L, 0);
      return { mote: profileSprite(24, () => c, moteAlpha, 10), column: columnSprite(scaleRgb(sandRgb(L), mix(0.55, 1, L.day))) };
    },
    pre(st, k) {
      if (st.wait === undefined) st.wait = rand(25, 70);
      if (!st.on) {
        st.wait -= k;
        if (st.wait <= 0 && F.day > 0.3) {
          st.on = true;
          st.t = 0;
          st.dur = rand(16, 26);
          st.x = w * (Math.random() < 0.5 ? rand(0.06, 0.3) : rand(0.7, 0.94));
          st.y = h * rand(0.79, 0.85);
          st.hgt = h * rand(0.07, 0.12);
          st.vx = rand(-8, 10);
        }
        return;
      }
      st.t += k;
      st.x += (st.vx + 5 * wind.base) * k;
      if (st.t >= st.dur) {
        st.on = false;
        st.wait = rand(80, 170);
      }
    },
    init(p) {
      p.u = Math.random();
      p.ph = rand(0, TAU);
      p.om = rand(3, 5.5);
      p.rr = rand(0.7, 1.2);
      p.a = rand(0.4, 1);
      p.z = 0.3;
    },
    step(p, k) {
      if (!grp.on) return;
      p.u += k * 0.09;
      if (p.u > 1) p.u -= 1;
      p.ph += p.om * (1.25 - 0.5 * p.u) * k;
    },
    draw(parts, alpha, spr, still) {
      const st = grp;
      if (!st.on || still) return;
      const env = sstep(0, 3, st.t) * (1 - sstep(st.dur - 4, st.dur, st.t));
      const vis = alpha * env * dustLight();
      if (vis < 0.01) return;
      const bx = st.x + parX * 0.8;
      const by = st.y + parY * 0.8;
      const H = st.hgt;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(1, vis * 0.5 * calm(bx, by - H / 2, 0.7));
      put(spr.column, bx - H * 0.24, by - H * 1.05, H * 0.48, H * 1.1);
      ctx.globalCompositeOperation = 'lighter';
      const back = 1 + 2 * F.gold * F.sunUp * toSun(bx, by);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const rad = mix(0.07, 0.3, p.u) * H * p.rr;
        const lean = Math.sin(p.u * 2.2 + st.t * 0.7) * H * 0.07 * p.u;
        const x = bx + Math.cos(p.ph) * rad + lean;
        const y = by - p.u * H + Math.sin(p.ph) * rad * 0.15;
        const front = 0.5 + 0.5 * Math.sin(p.ph);
        const a = vis * back * p.a * (0.35 + 0.65 * front) * (1 - p.u * 0.6) * calm(x, y, 0.7);
        if (a < 0.01) continue;
        blit(spr.mote, x, y, 5 * sz, a);
      }
    },
  };

  // -- sea -----------------------------------------------------------------------------------------

  /** Where the glitter path lies: under the moon by night, under a well-risen sun by day. The moon's
   *  place mirrors the coast scene (upper left, a little further in on narrow screens). */
  const KEY = { x: 0, wgt: 0, spread: 1 };
  function keyLight() {
    const sunOk = light.sunX > -0.1 && light.sunX < 1.1 ? 1 : 0;
    const sunW = sstep(0.15, 0.4, light.elev) * sunOk;
    const moonW = 1 - sstep(-0.12, 0.05, light.elev);
    if (sunW >= moonW) {
      KEY.x = light.sunX * w;
      KEY.wgt = sunW;
      KEY.spread = 0.5 + clamp(light.elev, 0, 1);
    } else {
      KEY.x = w * mix(0.21, 0.18, sstep(0.55, 1.5, w / h));
      KEY.wgt = moonW * 0.92;
      KEY.spread = 0.55;
    }
    return KEY;
  }

  /** Glints twinkling on the water: smaller and denser toward the horizon, gathered into a path. */
  const glints = {
    id: 'glints',
    n: (A) => per(A, 120, 38, 155),
    blend: 'lighter',
    sprites(L) {
      const c = mixRgb(mixRgb([226, 246, 255], palette[0], 0.15), L.rgb, 0.55);
      return { glint: glintSprite(c) };
    },
    place(p) {
      const yn = Math.pow(Math.random(), 1.45); // 0 horizon .. 1 viewer
      const sea = site.sea || 0.7;
      p.y = h * (sea + 0.006 + (0.995 - sea) * yn);
      p.s = (0.4 + 1.05 * yn) * sz;
      p.z = 0.2 + 0.6 * yn;
      const key = keyLight();
      if (Math.random() < key.wgt * 0.8) {
        const spread = w * (0.012 + 0.1 * yn) * key.spread;
        p.x = key.x + gauss() * spread;
        p.peak = rand(0.75, 1);
      } else {
        p.x = rand(0, w);
        p.peak = rand(0.3, 0.65);
      }
      p.still = Math.random() < 0.42;
    },
    init(p) {
      p.u = Math.random();
      p.period = rand(1.8, 4.5);
      this.place(p);
    },
    step(p, k) {
      p.u += k / p.period;
      p.x += 3 * k;
      if (p.u >= 1) {
        p.u -= 1;
        this.place(p);
      }
    },
    draw(parts, alpha, spr, still) {
      const am = alpha * mix(0.95, 0.85, F.day);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        let b;
        if (still) b = p.still ? p.peak * 0.55 : 0;
        else {
          const e = (p.u - 0.5) / 0.13;
          b = Math.exp(-e * e) * p.peak;
        }
        if (b < 0.02) continue;
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        const d = 40 * p.s;
        ctx.globalAlpha = Math.min(1, am * b * calm(x, y, 0.5));
        put(spr.glint, x - d / 2, y - d * 0.3, d, d * 0.6);
      }
    },
  };

  /** Spray thrown up where the swell breaks on the foreground rocks (bottom corners). */
  const spray = {
    id: 'spray',
    still: 0,
    n: () => 20,
    blend: 'source-over',
    sprites(L) {
      const c = scaleRgb(mixRgb(L.rgb, WHITE, 0.3), mix(0.55, 1, L.day));
      return { puff: [sprayPuffSprite(c, 4), sprayPuffSprite(c, 15)], drop: profileSprite(16, () => c, dotAlpha, 8) };
    },
    pre(st, k, parts) {
      if (st.wait === undefined) st.wait = rand(1, 4);
      if ((st.wait -= k) > 0) return;
      st.wait = rand(4.5, 10);
      const left = Math.random() < 0.5;
      const x0 = w * (left ? rand(0.02, 0.14) : rand(0.86, 0.98));
      const y0 = h * rand(0.9, 0.985);
      const pw = rand(0.7, 1.2);
      let n = 0;
      for (let i = 0; i < parts.length && n < 10; i++) {
        const p = parts[i];
        if (p.life > 0) continue;
        p.kind = n === 0 ? 0 : 1;
        p.x = x0 + (n ? rand(-12, 12) * sz : 0);
        p.y = y0;
        if (n === 0) {
          p.vx = rand(-6, 6) + 4 * wind.base;
          p.vy = -rand(14, 30);
          p.life = p.max = rand(1.8, 2.6);
          p.s0 = rand(34, 54) * sz * pw;
          p.v = pickIndex(2);
        } else {
          p.vx = rand(-70, 70) + 25 * wind.base;
          p.vy = -rand(150, 290) * pw;
          p.life = p.max = rand(0.8, 1.3);
          p.r = rand(1.2, 2.6) * sz;
        }
        n++;
      }
    },
    init(p) {
      p.life = 0;
      p.z = 0.95;
    },
    step(p, k) {
      if (p.life <= 0) return;
      p.life -= k;
      if (p.kind === 0) {
        p.vy *= Math.pow(0.6, k);
      } else p.vy += 520 * k;
      p.x += p.vx * k;
      p.y += p.vy * k;
    },
    draw(parts, alpha, spr, still) {
      if (still) return;
      const vis = alpha * mix(0.5, 1, F.day);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (p.life <= 0) continue;
        const u = 1 - p.life / p.max;
        const x = p.x + parX * 2;
        const y = p.y + parY * 2;
        if (p.kind === 0) {
          const a = vis * 0.5 * sstep(0, 0.12, u) * (1 - sstep(0.25, 1, u));
          const s = p.s0 * (0.6 + 1.4 * Math.sqrt(u));
          ctx.globalAlpha = Math.min(1, a);
          put(spr.puff[p.v], x - s / 2, y - s * 0.8, s, s * 0.833);
        } else {
          blit(spr.drop, x, y, p.r * 3, vis * 0.8 * (1 - u));
        }
      }
    },
  };

  /** Salt haze: fine spray drifting past close to the viewer, catching the light. */
  const salt = {
    id: 'salt',
    n: (A) => per(A, 9, 4, 12),
    blend: 'lighter',
    sprites(L) {
      const c = mixRgb(mixRgb([226, 240, 250], palette[0], 0.1), L.rgb, 0.5);
      return { mote: profileSprite(32, () => c, moteAlpha, 12) };
    },
    init(p, anywhere) {
      p.z = rand(0.6, 1);
      p.y0 = h * rand(0.6, 0.98);
      p.r = mix(1.8, 4, (p.z - 0.6) / 0.4) * sz;
      p.wx = mix(14, 40, (p.z - 0.6) / 0.4);
      p.bob = rand(4, 12);
      p.ph = rand(0, TAU);
      p.fr = rand(0.15, 0.4);
      p.a = rand(0.25, 0.55);
      p.seed = rand(0, 400);
      p.x = anywhere ? rand(0, w) : -10;
      p.y = p.y0;
      p.vx = p.wx;
    },
    step(p, k) {
      const g = gustAt(clamp(p.x, 0, w));
      p.vx += (p.wx * (wind.base + g) - p.vx) * Math.min(1, k);
      p.x += p.vx * k;
      p.ph += p.fr * k;
      p.y = p.y0 + Math.sin(p.ph) * p.bob - g * 10;
      if (p.x > w + 12) this.init(p, false);
    },
    draw(parts, alpha, spr) {
      const vis = alpha * mix(0.45, 0.8, F.day);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const pz = PAR(p.z);
        const x = p.x + parX * pz;
        const y = p.y + parY * pz;
        const a = vis * p.a * (1 + 1.5 * F.sunUp * toSun(x, y)) * calm(x, y, 0.7);
        if (a < 0.004) continue;
        blit(spr.mote, x, y, p.r * 5, a);
      }
    },
  };

  /** Defocused glints right in front of the viewer. */
  const seaBokeh = {
    id: 'sbokeh',
    n: (A) => per(A, 7, 3, 9),
    blend: 'lighter',
    sprites(L) {
      const c = mixRgb(mixRgb([226, 246, 255], palette[0], 0.15), L.rgb, 0.55);
      return { bokeh: profileSprite(64, () => mixRgb(c, WHITE, 0.3), bokehAlpha, 14) };
    },
    init(p, anywhere) {
      p.z = 1;
      const key = keyLight();
      p.x = Math.random() < key.wgt * 0.7 ? key.x + gauss() * w * 0.12 : rand(0, w);
      p.y = h * rand(0.88, 1.02);
      p.r = rand(12, 26) * sz;
      p.u = anywhere ? Math.random() : 0;
      p.dur = rand(3.5, 7);
      p.a = rand(0.08, 0.16);
    },
    step(p, k) {
      p.u += k / p.dur;
      p.x += 2 * k;
      if (p.u >= 1) this.init(p, false);
    },
    draw(parts, alpha, spr) {
      const am = alpha * mix(0.95, 0.85, F.day);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const x = p.x + parX * 2.05;
        const y = p.y + parY * 2.05;
        const e = Math.sin(Math.PI * clamp(p.u, 0, 1));
        const a = am * p.a * e * e * calm(x, y, 0.8);
        if (a < 0.004) continue;
        blit(spr.bokeh, x, y, p.r * 2, a);
      }
    },
  };

  // Each kind's species, back to front; `confetti` picks the kind's own shapes for celebrations.
  const KINDS = {
    snow: { species: [mist, farSnow, flakes, diamond, spindrift, crystals, lensFlakes], confetti: (s) => ({ list: s.crystals && s.crystals.crisp, size: 13, blend: 'source-over' }) },
    fireflies: { species: [mist, pollen, midges, seeds, forestLeaves, fireflies, butterflies, moths], confetti: (s) => ({ list: s.seeds && [s.seeds.side[0], s.seeds.side[1], s.seeds.top], size: 26, blend: 'source-over' }) },
    petals: { species: [mist, petals, blossoms, sakuraLeaves, dragonfly], confetti: (s) => ({ list: s.petals && s.petals.front, size: 20, blend: 'source-over' }) },
    dust: { species: [mist, dustMotes, devil, grains, hop, wisps, dustBokeh], confetti: (s) => ({ list: s.motes && s.motes.mote, size: 12, blend: 'lighter' }) },
    sparkle: { species: [mist, glints, salt, spray, seaBokeh], confetti: (s) => ({ list: s.glints && [s.glints.glint], size: 26, blend: 'lighter' }) },
  };

  // ---------------------------------------------------------------- weather engine

  function layerCounts(layer) {
    site = layer.site;
    const A = Math.max(1, w * h);
    const ns = layer.groups.map((g) => Math.max(0, Math.round(g.sp.n(A))));
    const room = MAX_PARTICLES - Math.ceil(targetCount() * AMBIENT_SHARE);
    const total = ns.reduce((a, b) => a + b, 0);
    const k = total > room ? room / total : 1;
    return ns.map((n, i) => {
      const m = Math.floor(n * k);
      if (!reduced) return m;
      const s = layer.groups[i].sp.still ?? 0.4;
      return s >= 1 ? m : Math.round(m * s);
    });
  }

  function fillLayer(layer, anywhere) {
    const ns = layerCounts(layer);
    site = layer.site;
    for (let i = 0; i < layer.groups.length; i++) {
      const g = layer.groups[i];
      grp = g.st;
      if (g.parts.length > ns[i]) g.parts.length = ns[i];
      while (g.parts.length < ns[i]) {
        const p = {};
        g.sp.init(p, anywhere);
        g.parts.push(p);
      }
    }
  }

  function makeLayer(kind, theme) {
    const def = KINDS[kind];
    const layer = { key: kind + '|' + theme, kind, theme, site: SITES[theme] || SITES[KIND_THEME[kind]], groups: def.species.map((sp) => ({ sp, parts: [], st: {}, spr: null })), fade: 0, target: 1, sprKey: '', built: 0 };
    fillLayer(layer, true);
    return layer;
  }

  const X_KEYS = ['x', 'hx', 'tx', 'cx'];
  const Y_KEYS = ['y', 'hy', 'y0', 'gy', 'floor', 'ty', 'cy'];
  function rescaleWeather(sx, sy) {
    for (const l of layers) {
      for (const g of l.groups) {
        for (const p of [...g.parts, g.st]) {
          for (const k of X_KEYS) if (k in p) p[k] *= sx;
          for (const k of Y_KEYS) if (k in p) p[k] *= sy;
        }
      }
    }
  }

  // Sprites for a whole layer (every species of its kind) per theme, palette, light bucket and
  // resolution, packed into one atlas: each separate source image costs a fixed overhead per frame,
  // so a layer draws from just one. While the light is easing through buckets a layer rebuilds at
  // most about once a second (the tint lags a moment rather than the frame rate stuttering).
  function layerSprites(l, force) {
    const sk = sprKeyNow;
    if (l.sprKey === sk) return;
    const now = performance.now();
    if (l.sprKey && !force && now - l.built < 900) return;
    const key = l.key + '|' + sk;
    let sets = spriteCache.get(key);
    if (!sets) {
      if (spriteCache.size >= 6) spriteCache.delete(spriteCache.keys().next().value);
      site = l.site;
      sets = packSprites(l.groups.map((g) => g.sp.sprites(lightQ)));
      spriteCache.set(key, sets);
    }
    l.groups.forEach((g, i) => (g.spr = sets[i]));
    l.sprKey = sk;
    l.built = now;
  }

  /** One group's sprite set (building the layer's atlas if needed). */
  function spritesFor(l, g) {
    if (!g.spr) layerSprites(l, true);
    return g.spr;
  }

  function settleWeather() {
    for (const l of layers) l.fade = l.target;
    layers = layers.filter((l) => l.fade > 0);
    shareShown = shareTarget;
  }

  function updateLightKey() {
    const dq = Math.round(light.day * 12) / 12;
    const gq = Math.round(light.golden * 6) / 6;
    if (lightQ && dq === lightQ.day && gq === lightQ.golden) return;
    lightKey = dq + ':' + gq;
    lightQ = { day: dq, golden: gq, rgb: lightRgb(dq, gq) };
    updateSprKey();
  }

  /** The key of the sprite sets that match the palette, the light bucket and the resolution. */
  function updateSprKey() {
    sprKeyNow = paletteKey + '|' + lightKey + '|' + (dpr >= 1.5 ? 2 : 1);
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
    snowfall = 0.58 + 0.42 * smooth(clamp(0.5 + 0.9 * noise1(clock * 0.0045 + 51.3), 0, 1));
    frameLight();
    const fadeStep = dt / FADE_S;
    shareShown += clamp(shareTarget - shareShown, -fadeStep, fadeStep);
    let gone = false;
    for (const l of layers) {
      l.fade += clamp(l.target - l.fade, -fadeStep, fadeStep);
      if (l.fade <= 0 && l.target === 0) gone = true;
      site = l.site;
      for (const g of l.groups) {
        grp = g.st;
        const sp = g.sp;
        const parts = g.parts;
        if (sp.pre) sp.pre(grp, k, parts);
        for (let i = 0; i < parts.length; i++) sp.step(parts[i], k);
      }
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
    frameLight();
    for (const l of layers) {
      const alpha = smooth(clamp(l.fade, 0, 1));
      if (alpha <= 0.003) continue;
      layerSprites(l, still);
      site = l.site;
      for (const g of l.groups) {
        if (!g.parts.length) continue;
        grp = g.st;
        ctx.globalCompositeOperation = g.sp.blend;
        g.sp.draw(g.parts, alpha, spritesFor(l, g), still);
      }
    }
    resetTransform();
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
    // Sprites are often drawn smaller than they were painted: filter them smoothly (mipmaps).
    ctx.imageSmoothingQuality = 'medium';
    updateSprKey();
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
      if (s.conf) {
        // confetti flutters: sideways sway, spin and tumble
        s.vx += Math.sin(s.ph) * 30 * dt;
        s.ph += s.fr * dt;
        s.rot += s.vr * dt;
      }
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
        put(m.spr, x - r * 2, y - r * 2, r * 4, r * 4);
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
      const rad = r.r0 + (r.radius - r.r0) * e;
      const d = (rad * 2 * 128) / r.spr.r0;
      ctx.globalAlpha = clamp((1 - k) * (1 - k) * 0.8 * r.power * Math.min(1, r.t * 8), 0, 1);
      ctx.drawImage(r.spr, r.x - d / 2, r.y - d / 2, d, d);
    }
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      const k = clamp(s.life / s.max, 0, 1);
      const fade = uiCalm(s.x, s.y);
      if (s.conf) {
        const a = Math.min(1, 1.6 * k) * Math.min(1, (s.max - s.life) * 4) * fade * s.a;
        if (a < 0.01) continue;
        ctx.globalCompositeOperation = s.blend;
        const fl = 0.3 + 0.7 * Math.abs(Math.cos(s.ph * 0.7));
        blitRot(s.conf, s.x, s.y, s.size, Math.cos(s.rot), Math.sin(s.rot), 1, fl, a);
        ctx.globalCompositeOperation = 'lighter';
        continue;
      }
      const a = (s.ember ? Math.sin(Math.PI * (1 - k)) * 0.8 : Math.pow(k, 0.8)) * fade;
      if (a < 0.01) continue;
      if (!s.ember) {
        const sp = Math.hypot(s.vx, s.vy) || 1;
        const len = clamp(sp * 0.045, 3, 20) * (0.6 + 0.4 * k);
        const th = s.size * (0.8 + k * 0.9);
        ctx.setTransform((dpr * s.vx) / sp, (dpr * s.vy) / sp, (-dpr * s.vy) / sp, (dpr * s.vx) / sp, dpr * s.x, dpr * s.y);
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.drawImage(s.streak, -len, -th * 1.5, len + th, th * 3);
        resetTransform();
      }
      const r = s.size * (s.ember ? 3.2 : 2.6);
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.drawImage(s.spr, s.x - r, s.y - r, r * 2, r * 2);
    }
    resetTransform();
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
  buildMoteSprites();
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
      updateSprKey();
      buildMoteSprites();
      for (const m of motes) {
        m.ci = pickIndex(palette.length);
        m.spr = moteSprites[m.ci];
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
    /**
     * Themed weather drifting over the scenery: 'none' | 'snow' | 'fireflies' | 'petals' | 'dust' |
     * 'sparkle'. `theme` (optional; default: the page's theme) tunes it to the landscape: where its
     * mist lies, and for snow how heavy the fall, the spindrift and the diamond dust are.
     */
    setWeather(kind, theme) {
      if (destroyed) return;
      const next = WEATHER_KINDS.has(kind) ? kind : 'none';
      const th = SITES[theme] ? theme : SITES[root.dataset.theme] ? root.dataset.theme : KIND_THEME[next] || 'aurora';
      const key = next === 'none' ? 'none' : next + '|' + th;
      if (key === weatherKey) return;
      weatherKey = key;
      shareTarget = next === 'none' ? 1 : AMBIENT_SHARE;
      for (const l of layers) l.target = 0;
      if (next !== 'none') {
        let layer = layers.find((l) => l.key === key);
        if (!layer) {
          layer = makeLayer(next, th);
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
     * Celebration at (x, y), normally the timer ring's centre: rings of light expanding sideways from
     * the ring, sparks thrown outward that slow and fall, embers that drift up, and a flourish of the
     * weather's own shapes (crystals, seeds, petals, motes, glints). With reduced motion, a soft glow
     * that swells and fades in place. Plays even when ambient particles are off.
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
          const spr = cached('ring|' + c.join(','), () => ringSprite(c));
          rings.push({ x: cx, y: cy, t: -i * 0.16, dur: 1.5 + i * 0.25, r0: R * 0.79, radius: R * (1.55 + 0.35 * i) * (0.85 + 0.15 * power), power: power / (1 + i * 0.6), spr });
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
            vx: Math.cos(a + swirl) * sp,
            vy: Math.sin(a + swirl) * sp,
            drag: ember ? 0.985 : rand(0.935, 0.962),
            g: ember ? -rand(8, 22) : rand(30, 70),
            life,
            max: life,
            size: ember ? rand(1.3, 2.4) : rand(1.3, 2.8),
            ember,
            spr: sprite(c),
            streak: cached('spark|' + c.join(','), () => sparkSprite(c)),
          });
        }
        // a flourish of the weather's own shapes
        const layer = layers.find((l) => l.target > 0);
        const def = layer && KINDS[layer.kind];
        if (def && ambientVisible()) {
          const set = {};
          for (const g of layer.groups) set[g.sp.id] = spritesFor(layer, g);
          const cf = def.confetti(set);
          if (cf.list && cf.list.length) {
            const m = Math.round(14 * power);
            for (let i = 0; i < m && sparks.length < 380; i++) {
              const a = rand(0, TAU);
              const sp = rand(70, 190) * (0.8 + 0.2 * power);
              const life = rand(2.4, 3.8);
              sparks.push({
                x: cx + Math.cos(a) * R * 0.95,
                y: cy + Math.sin(a) * R * 0.95,
                vx: Math.cos(a) * sp,
                vy: Math.sin(a) * sp - 30,
                drag: 0.955,
                g: 26,
                life,
                max: life,
                size: cf.size * rand(0.75, 1.25) * sz,
                conf: cf.list[pickIndex(cf.list.length)],
                blend: cf.blend,
                a: rand(0.75, 1),
                rot: rand(0, TAU),
                vr: rand(-2.5, 2.5),
                ph: rand(0, TAU),
                fr: rand(2, 4),
              });
            }
          }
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
