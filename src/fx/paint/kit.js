// The painter's kit. A scene ("painting") is drawn once, back to front, out of brush dabs: small
// textured quads stamped by the hundred thousand into three "material" textures (paint/engine.js).
// The frame shader (paint/composite.js) then relights that painting for the time of day, hazes it
// with the live sky, mirrors it in water, sways its foliage and throws light shafts through it.
//
// So a painting never says how bright something is right now. Each dab records:
//   c / c2   its colour in clear daylight (c at the dab's base, c2 at its tip; hex or [r,g,b] 0..1)
//   a        opacity
//   d        distance, 0 (right here) .. 1 (far away): how much of the sky's haze it takes on
//   lit      how much direct sun/moon reaches it, 0 (in cast shade) .. 1
//   tr       translucency 0..1: thin things (leaves, petals, grass) glow when the light is behind
//            them, and they sway in the wind by the same amount
//   em       emissive 0..1: glows after dark (windows, lanterns, embers) in the scene's lamp colour
//   nx, ny   which way the surface faces on screen (-1..1 each); the side facing the sun warms up
//   tone     how strongly the brush's own light/dark grain shows (default 1)
//
// Space: x in screen heights from the centre (the visible range is env.x0..env.x1), y from 0 at
// the bottom of the screen to 1 at the top. Sizes are in the same units; env.px is one pixel.

export const STRIDE = 40; // bytes per dab
export const CHUNK = 8192; // dabs per draw call

/** Brush ids. 0-3 are exact shapes drawn by the shader; the rest are sprites (paint/brush.js). */
export const SPR = {
  RECT: 0, TRI: 1, DISC: 2, SOFT: 3,
  DAB: 4, DAB2: 5, KNIFE: 6, LEAF: 7, LEAF2: 8, SPRIG: 9, SPRIG2: 10, NEEDLE: 11, NEEDLE2: 12,
  BLADE: 13, TUFT: 14, REED: 15, STROKE: 16, DRY: 17, BARK: 18, PETAL: 19, FLOWER: 20, DAISY: 21,
  SPARK: 22, PUFF: 23, ROCK: 24, ROCK2: 25, SPECK: 26, SPECK2: 27, HATCH: 28, RING: 29, TWIG: 30, TWIG2: 31,
  CUSTOM: 32, // a painting's own sprites are CUSTOM + 0 .. CUSTOM + 31
};

/** What a batch of dabs writes. Everything but PAINT only retouches paint that is already there. */
export const MODE = {
  PAINT: 0, // colour and material, covering what is underneath
  GLAZE: 1, // colour only (a wash, a stain, a cast shadow's tint)
  LIGHT: 2, // `lit` only: st.lit 1 = a patch of sun, 0 = a cast shadow
  GLOW: 3, // `em` only: lamplight pooling on whatever is there
  DEPTH: 4, // `d` only: mist (pushes paint back into the haze)
  TRANS: 5, // `tr` only
};

/* ---------- colour ---------- */

const hexCache = new Map();

/** '#rgb' / '#rrggbb' or [r,g,b] -> [r,g,b] in 0..1. */
export function rgb(c) {
  if (typeof c !== 'string') return c;
  let v = hexCache.get(c);
  if (!v) {
    const h = c.replace('#', '');
    const f = h.length === 3 ? h.replace(/./g, (x) => x + x) : h;
    const n = parseInt(f, 16) || 0;
    v = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    hexCache.set(c, v);
  }
  return v;
}

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Mix two colours. */
export function mixc(a, b, t) {
  a = rgb(a);
  b = rgb(b);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Scale a colour's brightness. */
export function mul(c, k) {
  c = rgb(c);
  return [c[0] * k, c[1] * k, c[2] * k];
}

export function hsl(h, s, l) {
  h = ((h % 1) + 1) % 1;
  const f = (n) => {
    const k = (n + h * 12) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

export function toHsl(c) {
  const [r, g, b] = rgb(c);
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  if (d < 1e-6) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h /= 6;
  return [h < 0 ? h + 1 : h, Math.min(1, s), l];
}

/** Shift a colour: dh in turns (0.02 = a little warmer/cooler), ds and dl added to sat / lightness. */
export function shift(c, dh = 0, ds = 0, dl = 0) {
  const [h, s, l] = toHsl(c);
  return hsl(h + dh, clamp(s + ds), clamp(l + dl));
}

/* ---------- noise (pure functions of position: the same world on every screen) ---------- */

export function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
export function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7 + 74.7) * 43758.5453123;
  return s - Math.floor(s);
}
/** Smooth 1D noise, 0..1. */
export function n1(x) {
  const i = Math.floor(x);
  let f = x - i;
  f = f * f * (3 - 2 * f);
  return hash1(i) + (hash1(i + 1) - hash1(i)) * f;
}
/** Fractal 1D noise, ~0..1 (oct octaves). */
export function fbm1(x, oct = 4) {
  let v = 0;
  let a = 0.5;
  for (let i = 0; i < oct; i++) {
    v += a * n1(x);
    x = x * 2.07 + 17.3;
    a *= 0.5;
  }
  return v / (1 - a * 2);
}
/** Smooth 2D noise, 0..1. */
export function n2(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm2(x, y, oct = 4) {
  let v = 0;
  let a = 0.5;
  for (let i = 0; i < oct; i++) {
    v += a * n2(x, y);
    const nx = 0.8 * x - 0.6 * y;
    y = (0.6 * x + 0.8 * y) * 2.03 + 11.7;
    x = nx * 2.03 + 5.2;
    a *= 0.5;
  }
  return v / (1 - a * 2);
}
/** Ridged 1D noise (sharp crests), ~0..1: mountain skylines. */
export function ridge1(x, oct = 5) {
  let v = 0;
  let a = 0.55;
  let w = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(n1(x) * 2 - 1);
    n *= n;
    v += a * n * w;
    w = clamp(n * 1.4);
    x = x * 2.13 + 31.7;
    a *= 0.5;
  }
  return v;
}

/** A smooth curve through pts [[x,y],...]: `sub` points per span (Catmull-Rom). */
export function curve(pts, sub = 6) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(pts[n - 1]);
  return out;
}

/** The point a fraction t (0..1) of the way along a polyline, and the direction there. */
export function along(pts, t) {
  const k = clamp(t) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(k));
  const f = k - i;
  const a = pts[i];
  const b = pts[i + 1];
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, a: Math.atan2(-(b[0] - a[0]), b[1] - a[1]) };
}

/* ---------- the painter ---------- */

const NO = {};

export class Painter {
  /**
   * @param {{W:number,x0:number,x1:number,px:number}} env
   * @param {(buf:ArrayBuffer, count:number, mode:number) => void} emit draws a full batch
   */
  constructor(env, emit) {
    this.env = env;
    this.emit = emit;
    this.buf = new ArrayBuffer(CHUNK * STRIDE);
    this.f = new Float32Array(this.buf);
    this.u = new Uint8ClampedArray(this.buf);
    this.n = 0;
    this.total = 0;
    this.m = MODE.PAINT;
    this.s = 0x9e3779b9;
    this.cullX = env.W * 0.5;
    this.px = env.px;
  }

  /* -- random numbers (seeded: the same painting every time) -- */

  /** Reseeds; call at the start of each feature so one feature's changes don't reshuffle the rest. */
  seed(n) {
    this.s = (Math.imul((n | 0) + 0x7f4a7c15, 0x9e3779b1) >>> 0) || 1;
    return this;
  }
  rnd() {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Uniform in a..b. */
  r(a = 0, b = 1) {
    return a + (b - a) * this.rnd();
  }
  /** Roughly normal, mean 0, sd 1. */
  g() {
    return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.732;
  }
  pick(arr) {
    return arr[(this.rnd() * arr.length) | 0];
  }
  /** A colour near c: hue, saturation and lightness each nudged by up to the given amounts. */
  vary(c, dh = 0.015, ds = 0.06, dl = 0.06) {
    return shift(c, (this.rnd() - 0.5) * 2 * dh, (this.rnd() - 0.5) * 2 * ds, (this.rnd() - 0.5) * 2 * dl);
  }

  /* -- batches -- */

  mode(m) {
    if (m !== this.m) {
      this.flush();
      this.m = m;
    }
    return this;
  }
  flush() {
    if (this.n) {
      this.emit(this.buf, this.n, this.m);
      this.total += this.n;
      this.n = 0;
    }
  }

  /** The raw dab: centre o, half-axes u (across) and v (base to tip). Everything else calls this. */
  put(ox, oy, ux, uy, vx, vy, spr, st = NO) {
    const ex = Math.abs(ux) + Math.abs(vx);
    if (ox - ex > this.cullX || ox + ex < -this.cullX) return;
    const ey = Math.abs(uy) + Math.abs(vy);
    if (oy - ey > 1 || oy + ey < 0) return;
    if (this.n === CHUNK) this.flush();
    const i = this.n++;
    const f = this.f;
    const u = this.u;
    let k = i * 10;
    f[k] = ox;
    f[k + 1] = oy;
    f[k + 2] = ux;
    f[k + 3] = uy;
    f[k + 4] = vx;
    f[k + 5] = vy;
    k = i * 40 + 24;
    const c = st.c ? rgb(st.c) : GREY;
    const c2 = st.c2 ? rgb(st.c2) : c;
    u[k] = spr;
    u[k + 1] = (st.a === undefined ? 1 : st.a) * 255;
    u[k + 2] = (st.d || 0) * 255;
    u[k + 3] = (st.aa === false ? 0 : 1) + (st.radial ? 2 : 0);
    u[k + 4] = c[0] * 255;
    u[k + 5] = c[1] * 255;
    u[k + 6] = c[2] * 255;
    u[k + 7] = (st.lit === undefined ? 1 : st.lit) * 255;
    u[k + 8] = c2[0] * 255;
    u[k + 9] = c2[1] * 255;
    u[k + 10] = c2[2] * 255;
    u[k + 11] = (st.tr || 0) * 255;
    u[k + 12] = ((st.nx || 0) * 0.5 + 0.5) * 255;
    u[k + 13] = ((st.ny || 0) * 0.5 + 0.5) * 255;
    u[k + 14] = (st.em || 0) * 255;
    u[k + 15] = (st.tone === undefined ? 1 : st.tone) * 255;
  }

  /* -- shapes -- */

  /** A brush sprite w wide and h tall, centred on x,y; rot turns it counter-clockwise (radians). */
  dab(x, y, w, h, rot, spr, st) {
    const c = Math.cos(rot) * 0.5;
    const s = Math.sin(rot) * 0.5;
    this.put(x, y, c * w, s * w, -s * h, c * h, spr, st);
  }
  /** As dab(), but x,y is the sprite's base (a blade's root, a leaf's stem end). */
  sprout(x, y, w, h, rot, spr, st) {
    const c = Math.cos(rot) * 0.5;
    const s = Math.sin(rot) * 0.5;
    this.put(x - s * h, y + c * h, c * w, s * w, -s * h, c * h, spr, st);
  }
  /** Axis-aligned rectangle (c at the bottom, c2 at the top). st.aa: false for seamless tiling. */
  rect(x0, y0, x1, y1, st) {
    this.put((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, 0, 0, (y1 - y0) / 2, SPR.RECT, st);
  }
  /** Any four-sided shape given as origin corner a, then b (along) and c (up): a parallelogram. */
  quad(ax, ay, bx, by, cx, cy, st, spr = SPR.RECT) {
    const ux = (bx - ax) / 2;
    const uy = (by - ay) / 2;
    const vx = (cx - ax) / 2;
    const vy = (cy - ay) / 2;
    this.put(ax + ux + vx, ay + uy + vy, ux, uy, vx, vy, spr, st);
  }
  /** Triangle a, b, c (c at a,b; c2 at c). */
  tri(ax, ay, bx, by, cx, cy, st) {
    const ux = (bx - ax) / 2;
    const uy = (by - ay) / 2;
    const vx = (cx - ax) / 2;
    const vy = (cy - ay) / 2;
    this.put(ax + ux + vx, ay + uy + vy, ux, uy, vx, vy, SPR.TRI, st);
  }
  /** Hard-edged ellipse. st.radial: c at the centre, c2 at the rim. */
  disc(x, y, rx, ry = rx, st, rot = 0) {
    this.dab(x, y, rx * 2, ry * 2, rot, SPR.DISC, st);
  }
  /** Soft blob fading to nothing at rx, ry: glows, mist, shadow, washes. */
  soft(x, y, rx, ry = rx, st, rot = 0) {
    this.dab(x, y, rx * 2, ry * 2, rot, SPR.SOFT, st);
  }
  /** A straight stroke w wide from 0 to 1 (c at the start, c2 at the end). spr: any upright brush. */
  line(x0, y0, x1, y1, w, st, spr = SPR.RECT) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const l = Math.hypot(dx, dy) || 1e-6;
    const k = (w * 0.5) / l;
    this.put((x0 + x1) / 2, (y0 + y1) / 2, dy * k, -dx * k, dx / 2, dy / 2, spr, st);
  }

  /**
   * A tapering round limb (trunk, branch, root, post) through pts [[x,y],...], w0 wide at the
   * start and w1 at the end. Its two flanks face opposite ways, so the sunward one catches the light.
   * o.round: how round it reads (0 flat .. 1, default 0.8). o.width: (t) => width at t = 0..1 along
   * it, instead of the straight taper from w0 to w1 (a flared foot, a swollen joint).
   */
  limb(pts, w0, w1, st, o = NO) {
    if (o.smooth !== false && pts.length > 2) pts = curve(pts, o.smooth || 6);
    const n = pts.length - 1;
    const round = o.round === undefined ? 0.8 : o.round;
    const sa = { ...st };
    const sb = { ...st };
    const sc = { ...st, nx: 0, ny: 0 };
    for (let i = 0; i < n; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const dx = x1 - x0;
      const dy = y1 - y0;
      const l = Math.hypot(dx, dy) || 1e-6;
      const w = o.width ? o.width((i + 0.5) / n) : lerp(w0, w1, (i + 0.5) / n);
      const px = -dy / l; // unit normal on the left of the direction of travel
      const py = dx / l;
      const ex = (dx / l) * w * 0.12; // overlap the joints a little
      const ey = (dy / l) * w * 0.12;
      const q = w * 0.25;
      sa.nx = px * round;
      sa.ny = py * round;
      sb.nx = -px * round;
      sb.ny = -py * round;
      this.line(x0 - ex, y0 - ey, x1 + ex, y1 + ey, w, sc);
      this.line(x0 + px * q - ex, y0 + py * q - ey, x1 + px * q + ex, y1 + py * q + ey, w * 0.5, sa);
      this.line(x0 - px * q - ex, y0 - py * q - ey, x1 - px * q + ex, y1 - py * q + ey, w * 0.5, sb);
    }
  }

  /**
   * A flat-coloured polygon with clean edges: pts [[x,y],...] in order around it. Any shape whose
   * every corner can be seen from its middle (roofs, walls, sails, rock faces, snow patches).
   */
  poly(pts, st) {
    let cx = 0;
    let cy = 0;
    for (const p of pts) {
      cx += p[0];
      cy += p[1];
    }
    cx /= pts.length;
    cy /= pts.length;
    const s = { ...st, c2: st.c, aa: false };
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      this.tri(cx, cy, a[0], a[1], b[0], b[1], s);
    }
  }

  /**
   * Fills everything from the skyline h(x) down to `base` (hills, ranges, banks, ground), seamless
   * and opaque, with a clean anti-aliased crest. Colour runs from o.cb at height o.yb to o.ct at
   * o.yt; slopes facing the light catch it. Other fields of o are ordinary dab style (d, lit, ...).
   * o.step: column width (default 3 px); o.slope: how strongly slopes face sideways (default 0.6);
   * o.span: the width the slope is measured over (default 0.02), so fine skyline noise doesn't streak.
   */
  ridge(h, base, o) {
    const dx = o.step || this.px * 3;
    const cb = rgb(o.cb || o.c || GREY);
    const ct = rgb(o.ct || o.cb || o.c || GREY);
    const yb = o.yb === undefined ? base : o.yb;
    const yt = o.yt === undefined ? yb + 0.2 : o.yt;
    const sl = o.slope === undefined ? 0.6 : o.slope;
    const at = (y) => mixc(cb, ct, clamp((y - yb) / (yt - yb || 1e-6)));
    const st = { ...o, aa: false };
    const xs = -this.cullX - dx;
    const n = Math.ceil((this.cullX * 2 + dx * 2) / dx);
    const hs = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) hs[i] = h(xs + i * dx);
    const wide = Math.max(1, Math.round((o.span === undefined ? 0.02 : o.span) / dx / 2));
    for (let i = 0; i < n; i++) {
      const xa = xs + i * dx;
      const xb = xa + dx;
      const ha = hs[i];
      const hb = hs[i + 1];
      const lo = Math.min(ha, hb);
      const hi = Math.max(ha, hb);
      const i0 = Math.max(0, i - wide);
      const i1 = Math.min(n, i + 1 + wide);
      const run = (i1 - i0) * dx;
      const rise = hs[i1] - hs[i0];
      const len = Math.hypot(run, rise);
      st.nx = (-rise / len) * sl;
      st.ny = (run / len) * sl;
      if (lo > base) {
        st.c = at(base);
        st.c2 = at(lo);
        this.rect(xa, base, xb, lo, st);
      }
      if (hi > base) {
        st.c = at(Math.max(lo, base));
        st.c2 = at(hi);
        const l2 = Math.max(lo, base);
        if (hb >= ha) this.tri(xb, l2, xa, l2, xb, hi, st);
        else this.tri(xa, l2, xb, l2, xa, hi, st);
      }
    }
  }

  /**
   * A mass of foliage: n leaf dabs filling the ellipse rx, ry around x,y. Dark, shaded leaves go
   * down first and deep inside; lighter, more translucent ones last, toward the top and the rim, so
   * the mass reads as a lit volume. Leaves face outward from the centre, so the sunward side of the
   * mass warms as the sun moves.
   * o: { n, spr: [brush ids], size: [min, max], dark, mid, light (colours), d, tr (of the lightest
   *      leaves), lit (of the darkest), jit (colour variety, default 1), droop (leaves hang, 0..1),
   *      flat (0..1: squash the lit top, for layered boughs) }
   */
  clump(x, y, rx, ry, o) {
    const n = o.n || 60;
    const sprs = o.spr || LEAVES;
    const s0 = (o.size && o.size[0]) || rx * 0.18;
    const s1 = (o.size && o.size[1]) || rx * 0.34;
    const dark = rgb(o.dark);
    const mid = rgb(o.mid || o.dark);
    const light = rgb(o.light || o.mid || o.dark);
    const jit = o.jit === undefined ? 1 : o.jit;
    const tr = o.tr === undefined ? 0.6 : o.tr;
    const lit0 = o.lit === undefined ? 0.35 : o.lit;
    const droop = o.droop || 0;
    const st = { d: o.d || 0, a: o.a === undefined ? 1 : o.a, tone: o.tone, em: o.em };
    for (let i = 0; i < n; i++) {
      const t = i / n; // 0 = first, deepest, darkest .. 1 = last, outermost, lightest
      const ang = this.rnd() * 6.2832;
      // Early leaves anywhere inside; late ones pushed up and out.
      let rad = Math.sqrt(this.rnd()) * lerp(0.85, 1, t);
      let ux = Math.cos(ang) * rad;
      let uy = Math.sin(ang) * rad;
      if (t > 0.45) uy = uy * 0.75 + 0.25 * (t - 0.45) * 1.8 * Math.abs(uy) + 0.12;
      if (uy > 1) uy = 1;
      const up = uy * 0.5 + 0.5; // 0 underside .. 1 top
      const k = clamp(t * 0.75 + up * 0.45 - 0.1 + (this.rnd() - 0.5) * 0.3);
      let c = k < 0.5 ? mixc(dark, mid, k * 2) : mixc(mid, light, k * 2 - 1);
      if (jit) c = shift(c, (this.rnd() - 0.5) * 0.03 * jit, (this.rnd() - 0.5) * 0.12 * jit, (this.rnd() - 0.5) * 0.07 * jit);
      st.c = mul(c, 0.86);
      st.c2 = c;
      st.lit = lerp(lit0, 1, k);
      st.tr = tr * lerp(0.25, 1, k);
      st.nx = ux * 0.75;
      st.ny = uy * 0.75;
      const sz = lerp(s1, s0, t * 0.6) * (0.75 + this.rnd() * 0.5);
      const rot = droop ? Math.PI + (this.rnd() - 0.5) * 2.4 * (1 - droop * 0.6) : this.rnd() * 6.2832;
      this.dab(x + ux * rx, y + uy * ry, sz, sz, rot, sprs[(this.rnd() * sprs.length) | 0], st);
    }
  }

  /**
   * Grows a branching tree skeleton from x,y and returns its twig tips [{x, y, a, w, lvl}] for
   * hanging foliage on. Draws the limbs unless o.draw === false.
   * o: { len, w, ang (0 = straight up, + leans left), levels (default 4), fork [min,max] children,
   *      spread (radians between children), shrink (child length ratio), taper (child width ratio),
   *      bend (wobble), up (pull back toward vertical, 0..1), st (limb style), tipAt (also report
   *      tips from this level on, default 0 = only the last twigs) }
   */
  grow(x, y, o, tips = []) {
    const lv = o.levels === undefined ? 4 : o.levels;
    const rec = (bx, by, ang, len, w, lvl) => {
      const bend = (o.bend === undefined ? 0.25 : o.bend) * (this.rnd() - 0.5);
      const a1 = ang + bend;
      const mx = bx - Math.sin(ang) * len * 0.5;
      const my = by + Math.cos(ang) * len * 0.5;
      const ex = mx - Math.sin(a1) * len * 0.5;
      const ey = my + Math.cos(a1) * len * 0.5;
      const w1 = w * (o.taper === undefined ? 0.62 : o.taper);
      if (o.draw !== false) this.limb([[bx, by], [mx, my], [ex, ey]], w, w1, o.st || NO, o);
      if (lvl <= (o.tipAt || 0)) tips.push({ x: ex, y: ey, a: a1, w: w1, lvl });
      if (lvl <= 0) return;
      const fk = o.fork || [2, 3];
      const kids = fk[0] + ((this.rnd() * (fk[1] - fk[0] + 1)) | 0);
      const spread = o.spread === undefined ? 0.6 : o.spread;
      for (let i = 0; i < kids; i++) {
        const f = kids === 1 ? 0 : i / (kids - 1) - 0.5;
        let ca = a1 + f * spread * 2 + (this.rnd() - 0.5) * spread * 0.6;
        ca *= 1 - (o.up || 0) * 0.35;
        const cl = len * (o.shrink === undefined ? 0.72 : o.shrink) * (0.8 + this.rnd() * 0.4);
        rec(ex, ey, ca, cl, w1, lvl - 1);
      }
    };
    rec(x, y, o.ang || 0, o.len, o.w, lv);
    return tips;
  }
}

const GREY = [0.5, 0.5, 0.5];
const LEAVES = [SPR.LEAF, SPR.LEAF2, SPR.SPRIG, SPR.SPRIG2];
