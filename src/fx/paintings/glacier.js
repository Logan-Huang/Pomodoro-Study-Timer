// Glacier (theme: midnight): snowy peaks under a silver moon, a high, cold, silent place above the
// clouds. The dominant subject is the near snowfield, rendered from a heightfield of wind-sculpted
// drifts (steep lee faces toward us, sastrugi, a lit lip on every crest) and then laid again in
// brush strokes, with real hollows for the bootprints and a hare's tracks. A climbers' camp sits on
// it: a dome tent glowing from the lantern inside, a climber in the vestibule with a steaming mug, a
// stove, a snow-block wall, skis and poles planted beside it, an ice axe, a pack, and a skier's
// linked turns coming down to it. Big faceted granite boulders with snow cushions frame the left,
// a pair of snow-laden spruces the right. In the middle distance a frozen tarn of black ice
// (cracked, dusted with blown snow) mirrors the sky: its waterline is set at the horizon, so the ice
// shows the stars, the aurora and the peaks the way a level mirror would, while the shore and the
// cloud sea are painted over it. On the far shore stand spruce stands, erratic boulders and a stone
// hut with lit windows and chimney smoke; beyond it a sea of cloud fills the valley, and two
// glaciated massifs rise out of it (faces split by aretes, rock ribs and walls under the summits,
// cirque glaciers with a bergschrund and a crevasse field, spindrift banners, a roped team of three
// with headlamps on an arete, a bivouac hut's lit window), with a nearer serrated ridge and a hazy
// far range with a lone peak between them. The moving layer adds alpenglow on the summits and a
// violet dusk over the valley at sunrise and sunset, lamp halos after dark, and choughs by day.

import { SPR, MODE, rgb, mixc, lerp, clamp, smooth, n1, fbm1, fbm2, ridge1, curve } from '../paint/kit.js';

const H = 0.44; // the horizon: far edge of the cloud sea, and the tarn's mirror line
const FAR = 0.284; // the tarn's far shore
const TC = -0.12; // tarn centre
const HW = 0.36; // tarn half-width

const CS = SPR.CUSTOM;
const CRACK = CS;
const WISP = CS + 1;
const FADE = CS + 2;
const LUMP = CS + 3;
const STREAK = CS + 4;
const STREAK2 = CS + 5;
const VEIL = CS + 6;

const SNOW = '#f3f5fa';
const SNOW_SH = '#dcdff2';
const SNOW_DEEP = '#c2c4e6';
const SNOW_WARM = '#fdf8ef';
const CLOUD = '#f1f3f9';
const CLOUD_SH = '#a9b3cf';

/* ---------- brushes of our own ---------- */

function rockStreak(g, T, R, wide) {
  const n = 14;
  const L = [];
  const Rt = [];
  for (let i = 0; i <= n; i++) {
    const y = 0.95 - (1.9 * i) / n;
    const t = i / n;
    const w = wide * Math.pow(Math.sin(Math.PI * (0.04 + t * 0.92)), 0.55) * (0.6 + R() * 0.7);
    const lean = (t - 0.5) * 0.25;
    L.push([lean - w * (0.6 + R() * 0.5) + (R() - 0.5) * 0.16, y]);
    Rt.push([lean + w * (0.6 + R() * 0.5) + (R() - 0.5) * 0.16, y]);
  }
  const path = () => {
    g.beginPath();
    L.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    for (let i = Rt.length - 1; i >= 0; i--) g.lineTo(Rt[i][0], Rt[i][1]);
    g.closePath();
  };
  path();
  g.fillStyle = T(0.45);
  g.fill();
  g.save();
  path();
  g.clip();
  // Lit left flank, dark right flank, a few joints.
  g.fillStyle = T(0.72, 0.8);
  g.beginPath();
  L.forEach(([x, y], i) => (i ? g.lineTo(x * 0.35, y) : g.moveTo(x * 0.35, y)));
  for (let i = L.length - 1; i >= 0; i--) g.lineTo(L[i][0] - 0.1, L[i][1]);
  g.fill();
  g.fillStyle = T(0.24, 0.8);
  g.beginPath();
  Rt.forEach(([x, y], i) => (i ? g.lineTo(x * 0.3, y) : g.moveTo(x * 0.3, y)));
  for (let i = Rt.length - 1; i >= 0; i--) g.lineTo(Rt[i][0] + 0.1, Rt[i][1]);
  g.fill();
  g.strokeStyle = T(0.18, 0.6);
  g.lineWidth = 0.035;
  for (let i = 0; i < 5; i++) {
    const y = 0.8 - R() * 1.6;
    g.beginPath();
    g.moveTo(-0.8, y);
    g.lineTo(0.8, y - 0.1 + R() * 0.2);
    g.stroke();
  }
  g.restore();
  // Ledges of snow across it.
  g.globalCompositeOperation = 'destination-out';
  g.strokeStyle = T(0, 1);
  for (let i = 0; i < 3; i++) {
    const y = 0.6 - R() * 1.3;
    g.lineWidth = 0.05 + R() * 0.06;
    g.beginPath();
    g.moveTo(-1, y + (R() - 0.5) * 0.2);
    g.lineTo(R() * 0.6, y);
    g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
}

const sprites = [
  // CRACK: a jagged crack with a few short branches, base to tip.
  (g, T, R) => {
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const pts = [[0, -0.95]];
    let x = 0;
    let y = -0.95;
    let ang = 0;
    for (let i = 0; i < 9; i++) {
      ang = clamp(ang + (R() - 0.5) * 0.9, -0.5, 0.5);
      x += Math.sin(ang) * 0.21;
      y += Math.cos(ang) * 0.21;
      pts.push([x, y]);
    }
    g.strokeStyle = T(0.5, 1);
    g.lineWidth = 0.07;
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.stroke();
    g.lineWidth = 0.04;
    for (let k = 0; k < 3; k++) {
      const p = pts[2 + ((R() * 6) | 0)];
      const a2 = (R() < 0.5 ? 1 : -1) * (0.8 + R() * 0.6);
      g.beginPath();
      g.moveTo(p[0], p[1]);
      g.lineTo(p[0] + Math.sin(a2) * 0.2, p[1] + Math.cos(a2) * 0.2);
      g.lineTo(p[0] + Math.sin(a2 + 0.3) * 0.36, p[1] + Math.cos(a2 + 0.3) * 0.36);
      g.stroke();
    }
  },
  // WISP: a long soft streak, dense at the base, fraying into threads toward the tip.
  (g, T, R) => {
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const x0 = (R() - 0.5) * 0.3;
      const x1 = x0 * 2.4 + (R() - 0.5) * 0.5;
      const y0 = -0.95 + R() * 0.25;
      const y1 = 0.2 + R() * 0.75;
      const gr = g.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, T(0.5, 0));
      gr.addColorStop(0.15, T(0.5 + R() * 0.25, 0.4));
      gr.addColorStop(1, T(0.5, 0));
      g.strokeStyle = gr;
      g.lineWidth = 0.03 + R() * 0.08;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo((x0 + x1) / 2 + (R() - 0.5) * 0.2, (y0 + y1) / 2, x1, y1);
      g.stroke();
    }
  },
  // FADE: full at the top edge, fading smoothly to nothing at the bottom, soft at the sides.
  (g, T) => {
    const gr = g.createLinearGradient(0, 1, 0, -1);
    gr.addColorStop(0, T(0.5, 1));
    gr.addColorStop(0.2, T(0.5, 0.82));
    gr.addColorStop(0.55, T(0.5, 0.36));
    gr.addColorStop(1, T(0.5, 0));
    g.fillStyle = gr;
    g.fillRect(-1, -1, 2, 2);
    g.globalCompositeOperation = 'destination-in';
    const gx = g.createLinearGradient(-1, 0, 1, 0);
    gx.addColorStop(0, T(0, 0));
    gx.addColorStop(0.5, T(0, 1));
    gx.addColorStop(1, T(0, 0));
    g.fillStyle = gx;
    g.fillRect(-1, -1, 2, 2);
    g.globalCompositeOperation = 'source-over';
  },
  // LUMP: a pillow of settled snow, rounded on top, lit along its upper edge.
  (g, T, R) => {
    g.beginPath();
    g.moveTo(-0.95, -0.5);
    let x = -0.95;
    while (x < 0.9) {
      const w = 0.35 + R() * 0.4;
      const nx = Math.min(0.95, x + w);
      const top = 0.45 + R() * 0.45 - Math.abs((x + nx) / 2) * 0.3;
      g.bezierCurveTo(x + w * 0.1, top, nx - w * 0.1, top, nx, 0.1 + R() * 0.2);
      x = nx;
    }
    g.lineTo(0.95, -0.55);
    g.quadraticCurveTo(0, -0.8, -0.95, -0.5);
    const gr = g.createLinearGradient(0, -0.8, 0, 0.9);
    gr.addColorStop(0, T(0.36));
    gr.addColorStop(0.6, T(0.5));
    gr.addColorStop(1, T(0.66));
    g.fillStyle = gr;
    g.fill();
  },
  // STREAK, STREAK2: a rib of rock showing through snow, dragged down the fall line: thick and
  // jagged above, tapering below, lit along its left flank, broken by thin ledges of snow.
  (g, T, R) => rockStreak(g, T, R, 0.55),
  (g, T, R) => rockStreak(g, T, R, 0.8),
  // VEIL: full at the bottom edge, fading smoothly to nothing at the top, even across.
  (g, T) => {
    const gr = g.createLinearGradient(0, -1, 0, 1);
    gr.addColorStop(0, T(0.5, 1));
    gr.addColorStop(0.5, T(0.5, 0.55));
    gr.addColorStop(1, T(0.5, 0));
    g.fillStyle = gr;
    g.fillRect(-1, -1, 2, 2);
  },
];

/* ---------- helpers ---------- */

// What the moving layer needs from the bake: the massifs' skylines (for the alpenglow), the lamps
// (for their halos after dark), the hut (its smoke and its window's reflection in the ice).
const GLOW = { env: null, cols: [], lamps: [], hut: null, tent: null, mug: null, pot: null, crowns: [] };

/** Fills between bot(x) and top(x), seamless, with anti-aliased top and bottom edges. */
function band(P, top, bot, o) {
  const dx = o.step || P.px * 3;
  const cb = rgb(o.cb);
  const ct = rgb(o.ct || o.cb);
  const yb = o.yb;
  const yt = o.yt;
  const at = (y) => mixc(cb, ct, clamp((y - yb) / (yt - yb || 1e-6)));
  const st = { d: o.d || 0, lit: o.lit === undefined ? 1 : o.lit, aa: false, nx: o.nx || 0, ny: o.ny === undefined ? 0.4 : o.ny, tone: o.tone, em: o.em };
  const xe = Math.min(o.x1 === undefined ? 9 : o.x1, P.cullX + dx);
  let xa = Math.max(o.x0 === undefined ? -9 : o.x0, -P.cullX - dx);
  let ta = top(xa);
  let ba = bot(xa);
  while (xa < xe) {
    const xb = xa + dx;
    const tb = top(xb);
    const bb = bot(xb);
    const tlo = Math.min(ta, tb);
    const thi = Math.max(ta, tb);
    const bhi = Math.max(ba, bb);
    const blo = Math.min(ba, bb);
    if (tlo > bhi) {
      st.c = at(bhi);
      st.c2 = at(tlo);
      P.rect(xa, bhi, xb, tlo, st);
    }
    if (thi > tlo && thi > bhi) {
      const l2 = Math.max(tlo, bhi);
      st.c = at(l2);
      st.c2 = at(thi);
      if (tb >= ta) P.tri(xb, l2, xa, l2, xb, thi, st);
      else P.tri(xa, l2, xb, l2, xa, thi, st);
    }
    if (bhi > blo && tlo > blo) {
      const u2 = Math.min(bhi, tlo);
      st.c = at(u2);
      st.c2 = at(blo);
      if (ba < bb) P.tri(xa, u2, xb, u2, xa, blo, st);
      else P.tri(xb, u2, xa, u2, xb, blo, st);
    }
    xa = xb;
    ta = tb;
    ba = bb;
  }
}

/** f sampled once into a table, read back with linear interpolation. */
function table(f, xa, xb, step) {
  const n = Math.ceil((xb - xa) / step) + 2;
  const v = new Float32Array(n);
  for (let i = 0; i < n; i++) v[i] = f(xa + i * step);
  return (x) => {
    const k = (x - xa) / step;
    if (k <= 0) return v[0];
    if (k >= n - 1) return v[n - 1];
    const i = k | 0;
    return v[i] + (v[i + 1] - v[i]) * (k - i);
  };
}

/** A skyline through control points with ridged detail (gendarmes and notches). */
function skyline(pts, jag, jf, seed) {
  return (x) => {
    let i = 0;
    while (i < pts.length - 2 && pts[i + 1][0] < x) i++;
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const t = clamp((x - x0) / (x1 - x0));
    const y = y0 + (y1 - y0) * t;
    return y + jag * (ridge1(x * jf + seed, 4) - 0.45) + jag * 0.35 * (fbm1(x * jf * 3.3 + seed, 2) - 0.5);
  };
}

/** The near snowfield's far edge: the tarn's near shore in the middle, rising to the sides. */
function nearTop(x) {
  const left = 0.304 + 0.1 * smooth(-0.45, -1.1, x);
  const right = 0.298 + 0.05 * smooth(0.25, 1.05, x);
  const side = lerp(left, right, smooth(TC - 0.25, TC + 0.25, x));
  const u = (x - TC) / HW;
  const dip = Math.abs(u) < 1 ? 0.112 * Math.pow(1 - u * u, 0.7) * (0.86 + 0.28 * fbm1(x * 5.3 + 1.9, 3)) : 0;
  return side - dip + 0.006 * (fbm1(x * 9 + 2.3, 3) - 0.5);
}
const farShore = (x) => FAR + 0.003 * (fbm1(x * 11 + 5, 3) - 0.5);
const lipTop = (x) => FAR + 0.014 + 0.012 * fbm1(x * 4.1 + 1.7, 3) + 0.01 * smooth(0.15, 0.55, Math.abs(x - TC));
const nearD = (y) => clamp((y - 0.02) / 0.3) * 0.26;

/* ---------- the far range and the serrated ridge ---------- */

function farRange(P, kx) {
  const sk = skyline([[-1.5, 0.47], [-0.5, 0.5], [-0.3, 0.52], [-0.14, 0.545], [-0.04, 0.575], [0.02, 0.6], [0.05, 0.625], [0.075, 0.618], [0.11, 0.59], [0.16, 0.565], [0.24, 0.54], [0.4, 0.52], [1.5, 0.48]], 0.012, 7, 3.3);
  const h = table((x) => H + (sk(x / kx) - H) * 0.62, -1.6, 1.6, 0.002);
  const d = 0.84;
  P.ridge(h, H - 0.06, { cb: '#97a2bb', ct: '#c3ccde', yb: H, yt: 0.56, d, lit: 1, slope: 0.9 });
  // Faces in broad soft planes, the lone peak split by its arete; faint ribs of rock.
  P.seed(5);
  const st = { d, tone: 0.3 };
  for (let i = 0; i < 2600; i++) {
    const x = P.r(-1.05, 1.05);
    const top = h(x);
    const y = top - Math.pow(P.rnd(), 1.1) * (top - H + 0.03);
    const room = top - y;
    if (room < 0.003) continue;
    const arete = (0.058 + (0.555 - y) * 0.5) * kx;
    const right = x > arete && x < 0.45 * kx;
    st.c = mixc('#d3dae8', '#a9b3c9', P.rnd() * 0.7);
    st.nx = right ? 0.62 : -0.35;
    st.ny = 0.3;
    st.lit = 1;
    st.a = 0.7;
    const sz = Math.min(0.03, room * 1.6);
    P.soft(x, y, sz * 0.6, sz * 0.7, st);
  }
  for (let i = 0; i < 90; i++) {
    const x = P.r(-1.05, 1.05);
    const top = h(x);
    const w = P.r(0.002, 0.005);
    const len = w * P.r(2.5, 4.5);
    const y = top - Math.pow(P.rnd(), 1.6) * 0.08 - len * 0.5;
    const right = x > 0.06 * kx && x < 0.45 * kx;
    st.c = '#9aa3b8';
    st.nx = right ? 0.5 : -0.3;
    st.a = 0.35;
    P.dab(x, y, w, len, right ? -0.25 : 0.2, STREAK, st);
  }
}

function serratedRidge(P, kx) {
  const h = table((x) => 0.432 + 0.03 * ridge1((x / kx) * 4.6 + 7.7, 5) + 0.07 * smooth(0.1, 0.55, Math.abs(x / kx + 0.02)), -1.6, 1.6, 0.0015);
  P.ridge(h, H - 0.05, { cb: '#7d869c', ct: '#b4bdd0', yb: H - 0.02, yt: 0.52, d: 0.86, lit: 0.85, slope: 0.9 });
  P.seed(7);
  const st = { d: 0.86, a: 0.9 };
  for (let i = 0; i < 2200; i++) {
    const x = P.r(-1.2, 1.2);
    const top = h(x);
    const y = top - Math.pow(P.rnd(), 1.4) * 0.06 - 0.002;
    const snow = fbm2(x * 30, y * 50, 2) > 0.46;
    st.c = snow ? '#eef1f7' : '#6a7186';
    const dh = (h(x + 0.003) - h(x - 0.003)) / 0.006;
    st.nx = clamp(-dh * 0.7, -0.8, 0.8);
    st.ny = 0.25;
    st.lit = 0.95;
    P.dab(x, y, P.r(0.003, 0.006), P.r(0.01, 0.024), clamp(dh * 0.3, -0.4, 0.4), snow ? SPR.STROKE : SPR.KNIFE, st);
  }
}

/* ---------- the two massifs ---------- */

function massif(P, env, M) {
  const xa = Math.max(M.xa, env.x0 - 0.08);
  const xb = Math.min(M.xb, env.x1 + 0.08);
  if (xb <= xa) return;
  const h = table(skyline(M.pts, M.jag, M.jf, M.seed), xa - 0.05, xb + 0.05, 0.0012);
  const { d, base } = M;
  let top0 = 0;
  let sx = 0;
  for (const p of M.pts) {
    if (p[1] > top0) {
      top0 = p[1];
      sx = p[0];
    }
  }
  band(P, h, () => base, { x0: xa, x1: xb, cb: SNOW_SH, ct: SNOW, yb: base, yt: top0, d, lit: 0.9, ny: 0.3 });

  // Aretes divide the massif into its big faces; the first point sits on the skyline.
  const ar = M.aretes.map((pts) => curve([[pts[0][0], h(pts[0][0]) - 0.001], ...pts.slice(1)], 6));
  const arX = (a, y) => {
    if (y > a[0][1]) return NaN;
    for (let i = 0; i < a.length - 1; i++) {
      if (a[i + 1][1] <= y) return a[i][0] + ((a[i + 1][0] - a[i][0]) * (a[i][1] - y)) / (a[i][1] - a[i + 1][1] || 1e-6);
    }
    return a[a.length - 1][0];
  };
  const F = { side: 1, ft: 0 };
  const xsA = [];
  let rowY = -1;
  // Which face a point is on: side +1 faces right, -1 left; ft 0 on an arete .. 1 in the trough.
  const face = (px, py) => {
    if (Math.abs(py - rowY) > 0.003) {
      rowY = py;
      xsA.length = 0;
      for (const a of ar) {
        const v = arX(a, py);
        if (v === v) xsA.push(v);
      }
      xsA.sort((p, q) => p - q);
    }
    let aL = -9;
    let aR = 9;
    for (const v of xsA) {
      if (v < px) aL = v;
      else {
        aR = v;
        break;
      }
    }
    if (aL < -8 && aR > 8) {
      F.side = px < sx ? -1 : 1;
      F.ft = 0.5;
    } else if (aL < -8) {
      F.side = -1;
      F.ft = clamp((aR - px) / 0.14);
    } else if (aR > 8) {
      F.side = 1;
      F.ft = clamp((px - aL) / 0.14);
    } else {
      const tr = lerp(aL, aR, 0.5 + 0.16 * (n1(aL * 37.3) - 0.5));
      F.side = px < tr ? 1 : -1;
      F.ft = F.side > 0 ? (px - aL) / (tr - aL) : (aR - px) / (aR - tr);
    }
    return F;
  };

  // 1. The snow faces: broad smooth planes, lit or turned away by their aretes.
  P.seed(M.seed);
  const st = { d, tone: 0.3 };
  const g = 0.0075;
  for (let y = base; y < top0; y += g) {
    for (let x = xa; x < xb; x += g) {
      const px = x + P.r(-0.45, 0.45) * g;
      const py = y + P.r(-0.45, 0.45) * g;
      const room = h(px) - py;
      if (room < 0.0025) continue;
      const sz = Math.min(0.022, room * 1.6);
      face(px, py);
      const alt = clamp((py - base) / (top0 - base));
      const wob = fbm2(px * 9 + M.seed, py * 9, 2) - 0.5;
      st.nx = clamp(F.side * lerp(0.74, 0.3, F.ft) + wob * 0.45, -0.92, 0.92);
      st.ny = clamp(0.1 + 0.3 * F.ft + 0.3 * (1 - alt) + wob * 0.35, -0.25, 0.8);
      st.c = mixc(SNOW, SNOW_SH, clamp(0.25 + wob * 0.7 + (1 - alt) * 0.15));
      st.lit = 1;
      P.dab(px, py, sz, sz * 1.2, F.side * 0.15 + P.r(-0.25, 0.25), SPR.DAB, st);
    }
  }

  // 2. Rock: ribs of jagged streaks down the aretes and the faces, knots of it near the crest.
  const rock = rgb(M.rock);
  const rockDark = rgb(M.rockDark);
  const rust = rgb(M.rust);
  const rk = { d, tone: 1 };
  let chainK = 0;
  const chain = (pts, w0, w1, gap) => {
    const k = chainK++;
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    let s = 0;
    let i = 0;
    let segS = 0;
    while (s < total && i < pts.length - 1) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const L = Math.hypot(x1 - x0, y1 - y0) || 1e-6;
      if (s - segS > L) {
        segS += L;
        i++;
        continue;
      }
      const f = (s - segS) / L;
      const t = s / total;
      const x = lerp(x0, x1, f);
      const y = lerp(y0, y1, f);
      const w = lerp(w0, w1, t) * P.r(0.7, 1.3);
      const len = w * P.r(2.6, 4.2);
      s += len * 0.55;
      if (fbm1(s * 40 + k * 7.7, 2) < gap) continue;
      const yc = y - len * 0.4;
      if (yc + len * 0.5 > h(x) - 0.001 || yc < base) continue;
      face(x, yc);
      const n = P.rnd();
      let c = mixc(rock, rockDark, clamp(0.2 + n * 0.5));
      if (n > 0.85) c = mixc(c, rust, 0.5);
      rk.c = c;
      rk.nx = clamp(F.side * 0.55 + P.r(-0.2, 0.2), -0.9, 0.9);
      rk.ny = P.r(-0.1, 0.3);
      rk.lit = 1;
      // Up the rib: from (x1,y1) toward (x0,y0).
      const rot = Math.atan2(-(x0 - x1), y0 - y1) + P.r(-0.12, 0.12);
      P.dab(x, yc, w, len, rot, P.rnd() < 0.5 ? STREAK : STREAK2, rk);
    }
  };
  P.seed(M.seed + 1);
  for (const a of ar) chain(a, 0.012, 0.018, 0.25);
  for (let x = xa; x < xb; x += P.r(0.007, 0.022)) {
    const top = h(x);
    if (top < base + 0.05) continue;
    face(x, top - 0.01);
    const alt = clamp((top - base) / (top0 - base));
    const L = (top - base) * P.r(0.12, 0.6) * (0.4 + alt * 0.7);
    const lean = F.side * P.r(0.02, 0.24);
    const pts = [];
    const k = P.r(0, 9);
    for (let j = 0; j <= 5; j++) {
      const t = j / 5;
      pts.push([x + lean * L * t + 0.014 * (fbm1(t * 3 + k, 2) - 0.5) * t, top - 0.002 - L * t]);
    }
    const w0 = P.r(0.004, 0.014) * (0.5 + alt * 0.9);
    chain(pts, w0, w0 * P.r(0.3, 0.8), P.r(0.18, 0.45));
  }
  // Ribs branching off the aretes, slanting down the faces.
  for (const a of ar) {
    for (let i = 2; i < a.length - 2; i += 2) {
      for (const side of [-1, 1]) {
        if (P.rnd() < 0.45) continue;
        const [x0, y0] = a[i];
        const L = P.r(0.04, 0.12);
        const ang = side * P.r(0.4, 0.9);
        const pts = [];
        for (let j = 0; j <= 4; j++) pts.push([x0 + Math.sin(ang) * L * (j / 4), y0 - Math.cos(ang) * L * (j / 4)]);
        chain(pts, P.r(0.004, 0.008), P.r(0.003, 0.006), 0.35);
      }
    }
  }
  // Knots of rock breaking through the snow, more toward the crest.
  P.seed(M.seed + 3);
  for (let i = 0; i < M.outcrops; i++) {
    const x = P.r(xa, xb);
    const top = h(x);
    if (top < base + 0.04) continue;
    const y = top - Math.pow(P.rnd(), 1.8) * (top - base) * 0.9 - 0.006;
    face(x, y);
    const w = P.r(0.003, 0.009);
    const len = w * P.r(1.8, 3.5);
    if (y + len * 0.5 > h(x)) continue;
    rk.c = mixc(rock, rockDark, P.r(0.1, 0.7));
    rk.nx = clamp(F.side * 0.55 + P.r(-0.3, 0.3), -0.9, 0.9);
    rk.ny = P.r(-0.1, 0.3);
    P.dab(x, y, w, len, F.side * 0.15 + P.r(-0.3, 0.3), P.rnd() < 0.5 ? STREAK : STREAK2, rk);
  }

  // Walls of rock on the steepest faces under the summits, broken by snow on every ledge.
  P.seed(M.seed + 7);
  for (const [wx0, wx1, frac] of M.walls) {
    for (let x = Math.max(wx0, xa); x < Math.min(wx1, xb); x += 0.0042) {
      const top = h(x);
      const u = (x - wx0) / (wx1 - wx0);
      const depth = (top - base) * frac * (0.45 + 0.75 * fbm1(x * 9 + M.seed, 3)) * Math.pow(Math.sin(Math.PI * u), 0.4);
      face(x, top - 0.01);
      for (let y = top - 0.003; y > top - depth; y -= P.r(0.005, 0.009)) {
        const q = (top - y) / depth;
        if (fbm2(x * 70 + M.seed, y * 50, 2) < 0.3 + 0.45 * q) continue;
        const w = P.r(0.005, 0.011);
        const len = w * P.r(1.8, 3.2);
        if (y + len * 0.4 > h(x) - 0.001) continue;
        const n = P.rnd();
        rk.c = mixc(rock, rockDark, clamp(0.3 + n * 0.5));
        rk.nx = clamp(F.side * 0.6 + P.r(-0.25, 0.25), -0.9, 0.9);
        rk.ny = P.r(-0.15, 0.25);
        rk.lit = 1;
        P.dab(x + P.r(-0.002, 0.002), y - len * 0.3, w, len, F.side * 0.12 + P.r(-0.15, 0.15), n < 0.5 ? STREAK : STREAK2, rk);
      }
    }
  }

  // 3. Cirque glaciers: a bowl of snow under the headwall narrowing into a tongue, the
  //    bergschrund at its head, crevasse arcs where it steepens.
  P.seed(M.seed + 4);
  for (const G of M.glaciers) {
    const cl = curve(G.pts, 8);
    const n = cl.length;
    const at = (t) => {
      const k = clamp(t) * (n - 1);
      const i = Math.min(n - 2, Math.floor(k));
      const f = k - i;
      return [lerp(cl[i][0], cl[i + 1][0], f), lerp(cl[i][1], cl[i + 1][1], f)];
    };
    const wAt = (t) => lerp(G.w0, G.w1, Math.pow(t, 0.6)) * (1 + 0.16 * (n1(t * 7 + G.pts[0][0] * 10) - 0.5));
    const gs = { d, tone: 0.25 };
    for (let i = 0; i < G.n; i++) {
      const t = P.rnd();
      const u = P.r(-1, 1);
      const [cx, cy] = at(t);
      const w = wAt(t);
      const x = cx + u * w;
      // The head curves up at its sides against the headwall.
      const y = cy + G.cup * u * u * (1 - t) + P.r(-0.003, 0.003);
      if (y > h(x) - 0.012) continue;
      gs.c = mixc(SNOW, '#dbe6f0', clamp(t * 0.5 + P.r(-0.1, 0.1)));
      gs.lit = 1;
      gs.nx = clamp(u * 0.45 + (G.nx || 0), -0.9, 0.9);
      gs.ny = 0.55 - Math.abs(u) * 0.2;
      gs.a = 0.75 * Math.min(1, (1 - Math.abs(u)) * 2.5) * Math.min(1, 0.2 + t * 4);
      const sz = P.r(0.008, 0.014);
      P.dab(x, y, sz * 1.6, sz, Math.atan(u * 0.4), SPR.DAB, gs);
    }
    // Bergschrund across the head.
    gs.a = 1;
    for (let u = -0.95; u < 0.95; u += 0.02) {
      const [cx, cy] = at(0.04);
      const w = wAt(0.04);
      const x = cx + u * w;
      const y = cy + G.cup * u * u * 0.96 - 0.002 * (n1(x * 150) - 0.5);
      if (y > h(x) - 0.008) continue;
      const len = w * 0.03;
      const ang = Math.atan(2 * G.cup * u / w);
      if (n1(u * 4 + G.pts[0][0] * 30) < 0.28) continue;
      gs.c = '#4a6488';
      gs.lit = 0.4;
      gs.ny = -0.3;
      gs.nx = 0;
      gs.tone = 0.8;
      P.dab(x, y, 0.0016, len * 2.2, ang + Math.PI / 2, SPR.RECT, gs);
      gs.c = SNOW_WARM;
      gs.lit = 1;
      gs.ny = 0.9;
      P.dab(x, y - 0.002, 0.001, len * 1.5, ang + Math.PI / 2, SPR.RECT, gs);
    }
    // Crevasses: a field of blue rifts where the ice steepens, short and broken, each with the
    // light catching its upper lip and its far wall in blue shadow.
    const nc = Math.round(G.rows * 9);
    for (let k = 0; k < nc; k++) {
      const t = lerp(G.cr[0], G.cr[1], Math.pow(P.rnd(), 0.8));
      const [cx, cy] = at(t);
      const w = wAt(t);
      const u = P.r(-0.75, 0.75);
      const x = cx + u * w;
      const y = cy + G.cup * u * u * (1 - t) - 0.008 * (1 - u * u) * t + P.r(-0.002, 0.002);
      if (y > h(x) - 0.012) continue;
      const len = w * P.r(0.12, 0.3);
      const ang = Math.atan(2 * (G.cup * (1 - t) + 0.008 * t) * u / w) + P.r(-0.12, 0.12);
      const th = P.r(0.0016, 0.0032);
      gs.c = mixc('#2b4f7c', '#4f78a6', P.rnd());
      gs.lit = 0.35;
      gs.ny = -0.25;
      gs.nx = 0;
      gs.a = 0.9;
      gs.tone = 0.6;
      P.dab(x, y, th, len, ang + Math.PI / 2, SPR.DISC, gs);
      gs.c = SNOW_WARM;
      gs.lit = 1;
      gs.ny = 0.9;
      gs.a = 0.9;
      P.dab(x - Math.sin(ang) * th * 0.6, y + Math.cos(ang) * th * 0.6, th * 0.45, len * 0.9, ang + Math.PI / 2, SPR.DISC, gs);
      gs.a = 1;
    }
  }

  // 4. The crest: a thin bright rim against the sky, cornices on the lit side.
  P.seed(M.seed + 5);
  const rim = { d, lit: 1, tone: 0.4 };
  for (let x = xa; x < xb; x += 0.0018) {
    const y = h(x);
    if (y < base + 0.03) continue;
    const dh = (h(x + 0.002) - h(x - 0.002)) / 0.004;
    rim.nx = clamp(-dh * 0.6, -0.85, 0.85);
    rim.ny = 0.7;
    rim.c = SNOW_WARM;
    rim.a = 0.9;
    P.dab(x, y - 0.0012, 0.003, 0.0022, Math.atan(dh), SPR.RECT, rim);
  }

  // 5. Spindrift banners streaming off the summits on the wind.
  P.seed(M.seed + 6);
  const sp = { d: d - 0.02, lit: 1, tr: 0.6, c: '#f6f8fc', ny: 0.4 };
  for (const bx of M.banners) {
    const y0 = h(bx);
    for (let i = 0; i < 30; i++) {
      const len = P.r(0.04, 0.2);
      sp.a = P.r(0.1, 0.32) * (1 - len * 2);
      P.sprout(bx + P.r(-0.008, 0.004), y0 - P.r(0.0, 0.01), P.r(0.01, 0.03), len, -Math.PI / 2 - P.r(0.0, 0.32), WISP, sp);
    }
  }
  // The skyline, kept for the alpenglow at sunrise and sunset.
  for (let x = xa; x < xb; x += 0.008) GLOW.cols.push(x, h(x), h(x + 0.008), d);
  if (M.party) party(P, h, M);
  return h;
}

// A roped team of three on an arete, their headlamps lit, and a bivouac hut's window high above.
function party(P, h, M) {
  const d = M.d - 0.01;
  const [x0, x1] = M.party;
  const pts = [];
  for (let i = 0; i < 3; i++) {
    const x = lerp(x0, x1, i / 2);
    pts.push([x, h(x) - 0.001]);
  }
  const rope = { c: '#d9573f', d, lit: 0.9, a: 0.85 };
  for (let i = 0; i < 2; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    P.limb([[ax, ay + 0.004], [(ax + bx) / 2, (ay + by) / 2 + 0.0015], [bx, by + 0.004]], 0.0007, 0.0007, rope, { round: 0 });
  }
  const coats = ['#c23a2e', '#2f5d9a', '#d8a12a'];
  pts.forEach(([x, y], i) => {
    const s = 0.0075;
    P.limb([[x - 0.0012, y], [x - 0.0006, y + s * 0.45]], s * 0.22, s * 0.2, { c: '#22252b', d, lit: 0.8 }, { round: 0.3 });
    P.limb([[x + 0.0012, y], [x + 0.0006, y + s * 0.45]], s * 0.22, s * 0.2, { c: '#22252b', d, lit: 0.8 }, { round: 0.3 });
    P.dab(x, y + s * 0.68, s * 0.5, s * 0.5, 0, SPR.DISC, { c: coats[i], d, lit: 1, nx: -0.4 });
    P.dab(x + 0.0012, y + s * 0.66, s * 0.36, s * 0.46, 0, SPR.DISC, { c: '#3c3f46', d, lit: 0.8 });
    P.dab(x - 0.0004, y + s * 1.05, s * 0.32, s * 0.32, 0, SPR.DISC, { c: '#2a2a2e', d, lit: 0.9 });
    P.dab(x - 0.0014, y + s * 1.07, s * 0.14, s * 0.12, 0, SPR.DISC, { c: '#fff6dc', d, lit: 1, em: 1 });
    P.line(x + 0.002, y - 0.0005, x + 0.003, y + s * 0.95, 0.0006, { c: '#9aa0a8', d, lit: 1 });
    GLOW.lamps.push(x - 0.0014, y + s * 1.07, 0.006, d);
  });
  if (M.bivouac) {
    const [bx, by] = M.bivouac;
    const w = 0.014;
    const hh = 0.009;
    P.rect(bx - w / 2, by, bx + w / 2, by + hh, { c: '#8f8a84', c2: '#a49e96', d, lit: 0.9, nx: -0.4 });
    P.tri(bx - w * 0.62, by + hh, bx + w * 0.62, by + hh, bx, by + hh + 0.007, { c: '#c9ced6', c2: '#eef1f6', d, lit: 1, ny: 0.6, nx: -0.3 });
    P.rect(bx - w * 0.3, by + hh * 0.3, bx - w * 0.05, by + hh * 0.7, { c: '#ffd08a', d, lit: 0.6, em: 1 });
    P.rect(bx - w * 0.6, by - 0.002, bx + w * 0.6, by + 0.0008, { c: SNOW, d, lit: 1, ny: 0.8 });
    GLOW.lamps.push(bx - w * 0.18, by + hh * 0.5, 0.012, d);
  }
}

/** A massif drawn in toward the middle by k (for portrait screens). */
function squeeze(M, k) {
  if (k === 1) return M;
  const px = (p) => [p[0] * k, ...p.slice(1)];
  return {
    ...M,
    pts: M.pts.map(px),
    aretes: M.aretes.map((a) => a.map(px)),
    glaciers: M.glaciers.map((G) => ({ ...G, pts: G.pts.map(px), w0: G.w0 * k * 1.4, w1: G.w1 * k * 1.4, cup: G.cup * k * 1.4 })),
    banners: M.banners.map((x) => x * k),
    walls: M.walls.map(([a, b, f]) => [a * k, b * k, f]),
    party: M.party && M.party.map((x) => x * k),
    bivouac: M.bivouac && [M.bivouac[0] * k, M.bivouac[1]],
    xa: M.xa * k,
    xb: M.xb * k,
    jf: M.jf / k,
  };
}

const LEFT = {
  seed: 11,
  pts: [[-1.6, 0.56], [-1.3, 0.62], [-1.1, 0.665], [-0.98, 0.7], [-0.9, 0.738], [-0.85, 0.722], [-0.79, 0.742], [-0.71, 0.78], [-0.655, 0.81], [-0.605, 0.836], [-0.57, 0.825], [-0.53, 0.796], [-0.48, 0.748], [-0.43, 0.706], [-0.39, 0.694], [-0.355, 0.66], [-0.3, 0.6], [-0.25, 0.545], [-0.19, 0.5], [-0.13, 0.465], [-0.06, 0.44], [0.02, 0.42]],
  aretes: [
    [[-0.605], [-0.615, 0.7], [-0.6, 0.56], [-0.57, 0.42]],
    [[-0.9], [-0.89, 0.62], [-0.86, 0.48], [-0.84, 0.4]],
    [[-0.39], [-0.375, 0.58], [-0.34, 0.47], [-0.31, 0.4]],
  ],
  glaciers: [{ pts: [[-0.745, 0.6], [-0.74, 0.53], [-0.725, 0.45], [-0.71, 0.36]], w0: 0.07, w1: 0.03, cup: 0.03, n: 1800, rows: 4, cr: [0.35, 0.8], nx: 0.15 }],
  banners: [-0.605, -0.9],
  walls: [[-0.74, -0.61, 0.5], [-0.6, -0.5, 0.42], [-0.97, -0.86, 0.45], [-0.42, -0.36, 0.3]],
  jag: 0.016,
  jf: 19,
  base: 0.33,
  xa: -1.6,
  xb: 0.02,
  d: 0.44,
  rock: '#5f5854',
  rockDark: '#3b3638',
  rust: '#76594a',
  dip: -0.1,
  outcrops: 260,
};

const RIGHT = {
  seed: 23,
  pts: [[-0.02, 0.42], [0.06, 0.44], [0.12, 0.47], [0.18, 0.515], [0.235, 0.57], [0.28, 0.63], [0.315, 0.672], [0.345, 0.656], [0.38, 0.664], [0.42, 0.705], [0.46, 0.765], [0.5, 0.83], [0.53, 0.88], [0.556, 0.906], [0.585, 0.895], [0.625, 0.86], [0.67, 0.822], [0.72, 0.8], [0.77, 0.792], [0.815, 0.812], [0.86, 0.796], [0.92, 0.75], [1.0, 0.705], [1.12, 0.66], [1.3, 0.61], [1.6, 0.56]],
  aretes: [
    [[0.315], [0.315, 0.56], [0.3, 0.46], [0.28, 0.4]],
    [[0.556], [0.57, 0.76], [0.6, 0.6], [0.63, 0.4]],
    [[0.815], [0.83, 0.66], [0.86, 0.48], [0.88, 0.4]],
    [[1.12], [1.13, 0.5], [1.14, 0.4]],
  ],
  glaciers: [
    { pts: [[0.44, 0.62], [0.445, 0.55], [0.44, 0.47], [0.43, 0.36]], w0: 0.075, w1: 0.03, cup: 0.035, n: 2200, rows: 5, cr: [0.3, 0.82], nx: -0.1 },
    { pts: [[0.73, 0.66], [0.735, 0.58], [0.745, 0.49], [0.755, 0.36]], w0: 0.05, w1: 0.024, cup: 0.025, n: 1500, rows: 4, cr: [0.35, 0.8], nx: -0.2 },
  ],
  banners: [0.556, 0.815],
  walls: [[0.47, 0.555, 0.45], [0.557, 0.66, 0.5], [0.27, 0.33, 0.4], [0.77, 0.87, 0.4], [0.9, 1.05, 0.35]],
  party: [0.255, 0.285],
  bivouac: [0.655, 0.735],
  jag: 0.018,
  jf: 17,
  base: 0.33,
  xa: -0.02,
  xb: 1.6,
  d: 0.38,
  rock: '#5c5552',
  rockDark: '#383335',
  rust: '#735848',
  dip: 0.08,
  outcrops: 320,
};

/* ---------- the sea of cloud ---------- */

// The sea of cloud: the valley's shadowed air far below, and on it billowing domes of every size,
// gathered in banks rather than rows, nearer ones larger. Each dome is soft lobes with no grain: a
// blue-violet underside, a body, a luminous crown. Wisps lift off the tallest; against the massifs
// the domes pile up and the mountains' feet dissolve into them.
function cloudSea(P, env) {
  P.seed(31);
  const pile = (x) => 0.034 * smooth(0.2, 0.68, Math.abs(x));
  const calmAt = (x) => smooth(0.36, 0.05, Math.abs(x)); // behind the timer
  const bot = (x) => farShore(x) + 0.004;
  const top = (x) => H - 0.01 + pile(x) * 0.8;
  band(P, top, bot, { cb: '#8a93b8', ct: '#aeb6d0', yb: FAR, yt: H, d: 0.6, lit: 0.5, ny: 0.3 });
  // Deeper air toward the horizon: hazier and a little brighter (only on the cloud itself).
  const strips = (fn) => {
    for (let x = env.x0 - 0.05; x < env.x1 + 0.05; x += 0.02) {
      const t0 = Math.min(top(x), top(x + 0.02)) - 0.002;
      for (let y = FAR; y < t0; y += 0.006) fn(x, y, Math.min(y + 0.0062, t0), clamp((y - FAR) / (H - FAR)));
    }
  };
  P.mode(MODE.DEPTH);
  strips((x, y, y1, f) => P.rect(x, y, x + 0.0202, y1, { d: lerp(0.5, 0.86, f), aa: false }));
  P.mode(MODE.LIGHT);
  strips((x, y, y1, f) => P.rect(x, y, x + 0.0202, y1, { lit: lerp(0.4, 0.75, f), aa: false }));
  P.mode(MODE.PAINT);

  // The domes, far to near.
  const domes = [];
  const n = Math.round(1000 * (env.x1 - env.x0 + 0.3));
  for (let i = 0; i < n; i++) {
    const t = Math.pow(P.rnd(), 0.7);
    const x = P.r(env.x0 - 0.15, env.x1 + 0.15);
    const bank = fbm2(x * 3.4 + 7, t * 5.5 + 2, 3);
    if (bank < 0.4 && P.rnd() < 0.75) continue;
    const y0 = lerp(H - 0.004, FAR + 0.016, Math.pow(t, 1.15)) + pile(x) * (1 - t * 0.7);
    const s = lerp(0.006, 0.046, Math.pow(t, 1.3)) * P.r(0.5, 1.7) * (0.6 + bank * 0.8);
    domes.push([x, y0 + P.r(-0.35, 0.35) * s, s, t]);
  }
  domes.sort((a, b) => b[1] - a[1]);
  const und = { tr: 0, c: '#8c8cc2' };
  const body = { tr: 0.25 };
  const crown = { tr: 0.5, c: '#ffffff' };
  GLOW.crowns = [];
  for (const [x, y, s, t] of domes) {
    if (y - s * 0.7 < bot(x)) continue;
    const d = lerp(0.8, 0.42, t);
    const calm = calmAt(x) * (1 - t * 0.3);
    und.d = body.d = crown.d = d;
    // Blue-violet underside, broad and low.
    und.lit = 0.25;
    und.ny = -0.3;
    und.nx = 0;
    und.a = 0.5;
    P.soft(x + s * 0.12, y - s * 0.38, s * 1.55, s * 0.5, und);
    // The dome: a few soft lobes, tallest in the middle.
    const lobes = 3 + ((P.rnd() * 3) | 0);
    for (let k = 0; k < lobes; k++) {
      const off = lobes === 1 ? 0 : k / (lobes - 1) - 0.5;
      const r = s * P.r(0.5, 0.75) * (1 - Math.abs(off) * 0.5);
      body.c = mixc(CLOUD, '#d6dbec', P.rnd() * 0.6);
      body.lit = 0.78 * (1 - 0.5 * calm);
      body.ny = 0.35 + (0.5 - Math.abs(off)) * 0.4;
      body.nx = off * 0.9;
      body.a = 0.85;
      P.soft(x + off * s * 1.5 + P.r(-0.1, 0.1) * s, y + s * 0.22 * (1 - Math.abs(off) * 1.4), r, r * 0.78, body);
    }
    // The crown, catching the light.
    crown.lit = 1;
    crown.ny = 0.85;
    crown.nx = P.r(-0.45, 0.05);
    crown.a = 0.78 * (1 - 0.88 * calm);
    P.soft(x - s * 0.12, y + s * 0.42, s * 0.8, s * 0.3, crown);
    if (t > 0.35 && s > 0.022 && GLOW.crowns.length < 640) GLOW.crowns.push(x - s * 0.12, y + s * 0.42, s * 0.9, d, calm);
  }
  // Wisps lifting off the tallest domes, and veils of mist over the massifs' feet.
  const wp = { lit: 1, ny: 0.5, tr: 0.5, c: '#f4f6fb' };
  for (let i = 0; i < 60; i++) {
    const x = P.r(env.x0 - 0.1, env.x1 + 0.1);
    const t = P.rnd();
    const y = lerp(H, FAR + 0.03, t) + pile(x) * (1 - t);
    wp.d = lerp(0.8, 0.45, t);
    wp.a = P.r(0.06, 0.18) * (1 - 0.6 * calmAt(x));
    P.sprout(x, y, P.r(0.015, 0.04), P.r(0.03, 0.09), P.r(-0.5, 0.2), WISP, wp);
  }
  for (let i = 0; i < 46; i++) {
    const x = (P.rnd() < 0.5 ? -1 : 1) * P.r(0.16, 1.1);
    wp.d = 0.5;
    wp.a = P.r(0.08, 0.2);
    P.sprout(x, H + pile(x) - 0.012, P.r(0.03, 0.07), P.r(0.04, 0.11), P.r(-0.35, 0.35) + (x > 0 ? -0.2 : 0.2), WISP, wp);
  }
  // The far edge of the cloud: no line, only a soft luminous mist the mountains' feet sink into.
  const edge = { lit: 0.75, ny: 0.4, tr: 0.3, c: '#c7cee3' };
  for (let x = env.x0 - 0.1; x < env.x1 + 0.1; x += 0.022) {
    edge.d = 0.82;
    edge.a = 0.75;
    P.soft(x + P.r(-0.01, 0.01), top(x) + P.r(-0.002, 0.004), P.r(0.035, 0.06), P.r(0.01, 0.018), edge);
  }
  const mist = { lit: 1, ny: 0.4, tr: 0.4, c: '#eef1f8' };
  for (let i = 0; i < 40; i++) {
    const x = (P.rnd() < 0.5 ? -1 : 1) * P.r(0.15, 1.1);
    mist.d = 0.55;
    mist.a = P.r(0.12, 0.3);
    P.soft(x, H + pile(x) + P.r(-0.01, 0.025), P.r(0.06, 0.15), P.r(0.012, 0.03), mist);
  }
  P.mode(MODE.DEPTH);
  for (let x = env.x0 - 0.1; x < env.x1 + 0.1; x += 0.03) P.soft(x, top(x) + 0.006, 0.05, 0.022, { d: 0.88, a: 0.8 });
  for (let i = 0; i < 80; i++) {
    const x = P.r(env.x0 - 0.2, env.x1 + 0.2);
    if (Math.abs(x) < 0.12) continue;
    P.soft(x, P.r(0.43, 0.53), P.r(0.06, 0.16), P.r(0.02, 0.05), { d: 0.72, a: P.r(0.3, 0.65) });
  }
  // Behind the timer: everything pressed back into a bluer haze and out of the light, so nothing
  // there reads near white at any hour.
  P.soft(0, 0.5, 0.34, 0.16, { d: 0.95, a: 0.6 });
  P.soft(0, 0.4, 0.32, 0.08, { d: 0.95, a: 0.5 });
  P.mode(MODE.LIGHT);
  P.soft(0, 0.4, 0.38, 0.1, { lit: 0.3, a: 0.75 });
  P.soft(0, 0.5, 0.32, 0.1, { lit: 0.35, a: 0.65 });
  P.mode(MODE.GLAZE);
  P.soft(0, 0.44, 0.38, 0.14, { c: '#8f9cc4', a: 0.6 });
  P.mode(MODE.PAINT);
}

/* ---------- the far shore: spruce stands, boulders, the stone hut ---------- */

function smallSpruce(P, x, y0, hgt, d) {
  const w = hgt * 0.3;
  P.line(x, y0 - 0.002, x, y0 + hgt * 0.97, Math.max(P.px, hgt * 0.045), { c: '#2e2620', d, lit: 0.6 });
  const tiers = Math.max(5, Math.round(hgt / 0.004));
  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1);
    const by = y0 + hgt * (0.08 + 0.88 * t);
    const bw = w * Math.pow(1 - t, 0.9) * P.r(0.8, 1.2) + 0.0012;
    const c = mixc('#22403a', '#355a4b', P.rnd());
    P.dab(x, by - bw * 0.22, bw * 2.1, bw * 0.85, P.r(-0.08, 0.08), SPR.DAB2, { c, d, lit: 0.65, ny: 0.1, nx: P.r(-0.3, 0.3), tr: 0.15 });
    if (P.rnd() < 0.85) P.dab(x + P.r(-0.25, 0.25) * bw, by + bw * 0.05, bw * P.r(1.1, 1.7), bw * 0.42, P.r(-0.1, 0.1), LUMP, { c: SNOW, d, lit: 1, ny: 0.8 });
  }
}

function farShoreBand(P, env) {
  const d = 0.3;
  band(P, lipTop, farShore, { cb: '#e0e5f0', ct: '#f2f4f9', yb: FAR, yt: FAR + 0.03, d, lit: 0.9, ny: 0.5 });
  P.seed(41);
  const st = { d };
  for (let i = 0; i < 1800; i++) {
    const x = P.r(env.x0 - 0.05, env.x1 + 0.05);
    const top = lipTop(x);
    const y = P.r(farShore(x) + 0.002, top - 0.0015);
    const k = fbm2(x * 22, y * 80, 3);
    st.c = k > 0.5 ? SNOW : mixc(SNOW_SH, SNOW_DEEP, (0.5 - k) * 2);
    st.lit = k > 0.5 ? 1 : 0.35;
    st.ny = k > 0.5 ? 0.7 : -0.1;
    st.nx = (k - 0.5) * 0.6;
    st.a = 0.8;
    st.tone = 0.6;
    P.dab(x, y, P.r(0.01, 0.024), P.r(0.002, 0.004), P.r(-0.08, 0.08), SPR.DAB, st);
  }
  // Erratic boulders and spruce stands along the lip.
  P.seed(43);
  for (let i = 0; i < 22; i++) {
    const x = P.r(-1.2, 1.2);
    const y = lipTop(x) - P.r(0.001, 0.006);
    const s = P.r(0.004, 0.011);
    P.dab(x, y, s * 1.4, s, P.r(-0.2, 0.2), P.rnd() < 0.5 ? SPR.ROCK : SPR.ROCK2, { c: '#7b746d', d, lit: 0.9, ny: 0.3 });
    P.dab(x, y + s * 0.38, s * 1.2, s * 0.42, 0, LUMP, { c: SNOW, d, lit: 1, ny: 0.8 });
  }
  const stands = [-0.66, -0.52, -0.43, 0.04, 0.15, 0.24, -1.0, 0.6, 1.05];
  for (const cx of stands) {
    const n = 3 + ((P.rnd() * 6) | 0);
    for (let j = 0; j < n; j++) {
      const x = cx + P.r(-0.045, 0.045);
      smallSpruce(P, x, lipTop(x) - P.r(0.001, 0.006), P.r(0.02, 0.055), d);
    }
  }
  // The stone hut, its windows lit.
  const hx = -0.3;
  const hy = lipTop(hx) - 0.004;
  const hw = 0.032;
  const hh = 0.017;
  P.rect(hx - hw / 2, hy, hx + hw / 2, hy + hh, { c: '#7d746b', c2: '#8f857a', d, lit: 0.85, nx: -0.3, ny: 0.1 });
  P.seed(45);
  for (let i = 0; i < 70; i++) {
    P.dab(hx + P.r(-0.47, 0.47) * hw, hy + P.r(0.05, 0.95) * hh, P.r(0.003, 0.006), P.r(0.002, 0.0032), 0, SPR.DAB2, { c: P.pick(['#6c645c', '#958a7d', '#5a534d', '#a29686']), d, lit: 0.85, a: 0.9 });
  }
  P.tri(hx - hw * 0.64, hy + hh, hx + hw * 0.64, hy + hh, hx - hw * 0.05, hy + hh + 0.014, { c: '#e9edf6', c2: SNOW, d, lit: 1, ny: 0.7, nx: -0.3 });
  P.rect(hx + hw * 0.22, hy + hh + 0.002, hx + hw * 0.36, hy + hh + 0.013, { c: '#6a625a', d, lit: 0.8 });
  P.rect(hx + hw * 0.2, hy + hh + 0.012, hx + hw * 0.38, hy + hh + 0.0145, { c: SNOW, d, lit: 1 });
  P.rect(hx - hw * 0.3, hy + hh * 0.22, hx - hw * 0.1, hy + hh * 0.62, { c: '#ffcf86', c2: '#ffe2ad', d, lit: 0.6, em: 1 });
  P.rect(hx + hw * 0.08, hy + hh * 0.22, hx + hw * 0.28, hy + hh * 0.62, { c: '#ffcf86', c2: '#ffe2ad', d, lit: 0.6, em: 0.9 });
  P.mode(MODE.GLOW);
  P.soft(hx, hy - 0.001, 0.045, 0.01, { em: 0.4 });
  P.mode(MODE.PAINT);
  GLOW.lamps.push(hx, hy + hh * 0.42, 0.02, d);
  GLOW.hut = [hx, hy, hw, hh, d];
}

/* ---------- the tarn ---------- */

function tarnIce(P) {
  P.seed(51);
  // The far shore's lip, mirrored faintly at the edge of the ice.
  const rf = { d: 0.3, lit: 0.5, ny: -0.2, c: '#4f5a70', a: 0.4 };
  for (let x = TC - HW; x < TC + HW; x += 0.005) P.dab(x, farShore(x) - 0.004, 0.012, 0.009, 0, SPR.SOFT, rf);
  const inIce = (x, y, m) => y > nearTop(x) + m && y < farShore(x) - m;
  // Snow blown onto the ice: an apron along the near shore, and drifts of streaks out on it.
  const sn = { lit: 1, ny: 0.6, c: '#eef1f8' };
  for (let x = TC - HW; x < TC + HW; x += 0.004) {
    const y = nearTop(x);
    if (farShore(x) - y < 0.008) continue;
    sn.d = nearD(y);
    sn.a = P.r(0.15, 0.4);
    P.dab(x, y + 0.002, P.r(0.01, 0.022), P.r(0.003, 0.007), P.r(-0.1, 0.1), SPR.SOFT, sn);
  }
  for (let k = 0; k < 16; k++) {
    const cx = TC + P.r(-0.85, 0.85) * HW;
    const cy = lerp(nearTop(cx), farShore(cx), P.r(0.1, 0.9));
    if (!inIce(cx, cy, 0.004)) continue;
    const per = lerp(1, 0.35, (cy - 0.19) / 0.1);
    for (let i = 0; i < 18; i++) {
      const x = cx + P.g() * 0.03 * per;
      const y = cy + P.g() * 0.004 * per;
      if (!inIce(x, y, 0.002)) continue;
      sn.d = nearD(y) + 0.04;
      sn.a = P.r(0.08, 0.28);
      P.sprout(x, y, P.r(0.004, 0.01) * per, P.r(0.03, 0.09) * per, -Math.PI / 2 + P.r(-0.08, 0.08), WISP, sn);
    }
  }
  // Cracks in the black ice: a few long pressure cracks across it, a web of short ones.
  const ck = { lit: 1, ny: 0.5, c: '#dbe5f1' };
  for (let i = 0; i < 6; i++) {
    let x = TC + P.r(-0.7, 0.4) * HW;
    let y = lerp(nearTop(x), farShore(x), P.r(0.2, 0.8));
    const a = P.r(-0.15, 0.15);
    for (let j = 0; j < 40 && inIce(x, y, 0.002); j++) {
      const per = lerp(1, 0.4, (y - 0.19) / 0.1);
      ck.d = nearD(y) + 0.04;
      ck.a = P.r(0.35, 0.6);
      const L = 0.012 * per;
      P.dab(x, y, Math.max(P.px, 0.0025 * per), L, Math.PI / 2 + a + P.r(-0.5, 0.5), CRACK, ck);
      x += Math.cos(a) * L * 0.8;
      y += Math.sin(a) * L * 0.8 + P.r(-0.0015, 0.0015);
    }
  }
  for (let i = 0; i < 70; i++) {
    const x = TC + P.r(-0.9, 0.9) * HW;
    const t = P.rnd();
    const y = lerp(nearTop(x) + 0.006, farShore(x) - 0.004, t);
    if (!inIce(x, y, 0.003)) continue;
    const per = lerp(1, 0.4, t);
    ck.d = nearD(y) + 0.04;
    ck.a = P.r(0.25, 0.5);
    P.dab(x, y, P.r(0.003, 0.007) * per, P.r(0.03, 0.08) * per, Math.PI / 2 + P.r(-0.4, 0.4), CRACK, ck);
  }
}

// The near field's far edge: where it meets the ice, the snow's lip catching the light; beyond
// the tarn, the crest of the rise with the ground falling away behind it.
function shoreLip(P, env) {
  const lp = { lit: 1, ny: 0.9, c: SNOW_WARM, tone: 0.3, aa: false };
  const sh = { lit: 0.35, ny: -0.2, c: SNOW_SH, tone: 0.3, aa: false };
  for (let x = env.x0 - 0.01; x < env.x1 + 0.01; x += 0.002) {
    const y = nearTop(x + 0.001);
    const ice = farShore(x) - y > 0.004;
    lp.d = sh.d = nearD(y);
    if (!ice) {
      sh.a = 0.22;
      P.rect(x, y - 0.0045, x + 0.0021, y - 0.0012, sh);
    }
    lp.a = ice ? 0.75 : 0.4;
    const th = (0.0012 + 0.0012 * fbm1(x * 40, 2)) * (ice ? 1 : 0.8);
    P.rect(x, y - th, x + 0.0021, y + 0.0003, lp);
  }
}

/* ---------- the near snowfield: a heightfield of drifts, rendered column by column ---------- */

// The ground is seen from about EYE metres up; a point on the base plane at screen height y lies
// zOf(y) metres away. Heights (metres) lift it by h / Z on screen.
const EYE = 3.4;
const HS = 0.452;
const zOf = (y) => EYE / (HS - y);

// A fast hashed value noise for the snowfield (no trig), 0..1.
function ih(i, j) {
  let k = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  k = Math.imul(k ^ (k >>> 13), 1274126177);
  return ((k ^ (k >>> 16)) & 0xffff) / 65535;
}
function vn(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = ih(ix, iy);
  const b = ih(ix + 1, iy);
  const c = ih(ix, iy + 1);
  const d = ih(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

// Marks pressed into the snow (bootprints, a hare's tracks, ski grooves) and mounds heaped on it,
// kept in a grid of half-metre cells so each sample only looks at the marks that reach it.
const MG = { cells: new Map() };
const mkey = (i, j) => (i + 512) * 4096 + j;
function addMark(X, Z, rx, rz, depth, rot, smoothRim) {
  const m = [X, Z, rx, rz, depth, Math.cos(rot), Math.sin(rot), Math.max(rx, rz) * (depth > 0 && !smoothRim ? 1.5 : 1), smoothRim ? 1 : 0];
  const r = m[7];
  for (let i = Math.floor((X - r) * 2); i <= Math.floor((X + r) * 2); i++) {
    for (let j = Math.floor((Z - r) * 2); j <= Math.floor((Z + r) * 2); j++) {
      const k = mkey(i, j);
      let c = MG.cells.get(k);
      if (!c) MG.cells.set(k, (c = []));
      c.push(m);
    }
  }
}
function markH(X, Z) {
  const list = MG.cells.get(mkey(Math.floor(X * 2), Math.floor(Z * 2)));
  if (!list) return 0;
  let dig = 0;
  let heap = 0;
  for (const m of list) {
    const dx = X - m[0];
    const dz = Z - m[1];
    const u = (dx * m[5] + dz * m[6]) / m[2];
    const v = (-dx * m[6] + dz * m[5]) / m[3];
    const r2 = u * u + v * v;
    if (m[4] < 0) {
      if (r2 < 1) heap = Math.max(heap, -m[4] * (1 - r2) * (1 - r2));
    } else if (r2 < 1) dig = Math.max(dig, m[4] * (1 - r2) * (1 - r2));
    else if (r2 < 2.2 && !m[8]) heap = Math.max(heap, m[4] * 0.22 * Math.sin(((r2 - 1) / 1.2) * Math.PI));
  }
  return heap - dig;
}

// Snow height in metres at world X (right), Z (away).
function snowH(X, Z, camp) {
  const wx = vn(X * 0.07, Z * 0.07) - 0.5;
  const wz = vn(X * 0.07 + 17.1, Z * 0.07 + 5.3) - 0.5;
  // Big drifts: crests across the view, a steep lee face toward us, a long windward back.
  const u = (Z * 0.94 - X * 0.34) / 2.7 + wx * 2.3;
  const ui = Math.floor(u);
  const f = u - ui;
  // Away from the camp, and most of all on the left, the drifts relax into long soft swells, so
  // they never stack into terraces in the distance.
  const sx = X / Z;
  const soft = clamp((Z - 11.5) / 9) * (0.5 + 0.5 * smooth(0.3, -0.3, sx));
  const crisp = f < 0.24 ? Math.sin((f / 0.24) * Math.PI * 0.5) : Math.pow(1 - (f - 0.24) / 0.76, 1.5);
  const big = lerp(crisp, 0.5 - 0.5 * Math.cos(f * 6.2832), soft);
  let h = 0.36 * big * (1 - 0.55 * soft) * smooth(0.22, 0.62, vn(X * 0.19 + ui * 3.1, Z * 0.12 + 1.1)) * clamp((36 - Z) / 14);
  // Smaller drifts at another angle, in patches.
  const u2 = (Z * 0.88 + X * 0.47) / 1.3 + wz * 1.8;
  const ui2 = Math.floor(u2);
  const f2 = u2 - ui2;
  const mid = f2 < 0.2 ? Math.pow(f2 / 0.2, 0.8) : Math.pow(1 - (f2 - 0.2) / 0.8, 1.7);
  const em = smooth(0.45, 0.8, vn(X * 0.16 + 9.7 + ui2 * 1.7, Z * 0.16 + 4.4));
  if (em > 0) h += 0.1 * mid * em * clamp((34 - Z) / 12) * (1 - soft);
  // Sastrugi: sharp ribs running with the wind, each its own height, in patches.
  const es = smooth(0.58, 0.86, vn(X * 0.18 + 21, Z * 0.18 + 8)) * clamp((24 - Z) / 8);
  if (es > 0) {
    const us = (X * 0.96 + Z * 0.28) / 0.55 + wz * 5 + vn(X * 0.6, Z * 0.6) * 1.4;
    const usi = Math.floor(us);
    const fs = us - usi;
    const sas = fs < 0.3 ? fs / 0.3 : Math.pow((1 - fs) / 0.7, 2.4);
    h += 0.08 * sas * vn(usi * 0.61, Z * 0.5) * es;
  }
  // Broad swells.
  h += 0.45 * (vn(X * 0.03 + 5, Z * 0.03 + 2) - 0.5);
  // The camp's trodden platform.
  const cx = (X - camp.X) / camp.rx;
  const cz = (Z - camp.Z) / camp.rz;
  const cr = cx * cx + cz * cz;
  if (cr < 1) h = lerp(h, 0.1, (1 - cr) * (1 - cr) * 0.9);
  return h + markH(X, Z);
}

function nearSnow(P, env, camp) {
  const dx = Math.max(0.0017, (env.x1 - env.x0) / 1100);
  const dy = 0.0015;
  const n = Math.ceil(0.44 / dy) + 2;
  const hPrev = new Float32Array(n);
  const hCur = new Float32Array(n);
  const Zs = new Float32Array(n);
  const Ys = new Float32Array(n);
  const lits = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    Ys[k] = -0.03 + k * dy;
    Zs[k] = zOf(Ys[k]);
  }
  const snow = rgb(SNOW_WARM);
  const cool = rgb(SNOW);
  const shade = rgb(SNOW_DEEP);
  const st = { aa: false, tone: 0 };
  const edges = [];
  const spans = []; // per column: [y0, y1, nx, ny, lit, r, g, b, ...]
  const litPrev = new Float32Array(n).fill(1);
  let first = true;
  const SLOPE = 0.42; // how steeply the light comes down over the crests
  for (let x = env.x0 - dx; x < env.x1 + dx; x += dx) {
    const top = nearTop(x + dx * 0.5);
    let kmax = 0;
    for (let k = 0; k < n; k++) {
      if (Ys[k] > top + 0.02) break;
      const Z = Zs[k];
      hCur[k] = snowH((x + dx * 0.5) * Z, Z, camp);
      kmax = k;
    }
    // Shade cast over the crests by a light low beyond them (far to near).
    let sh = -9;
    for (let k = kmax; k >= 0; k--) {
      const dZ = k < kmax ? Zs[k + 1] - Zs[k] : 0;
      sh = Math.max(sh - SLOPE * dZ, hCur[k]);
      lits[k] = 0.12 + 0.88 * clamp(1 - (sh - hCur[k]) / 0.07);
    }
    for (let k = 0; k <= kmax; k++) {
      const l = first ? lits[k] : lits[k] * 0.5 + litPrev[k] * 0.5;
      litPrev[k] = lits[k];
      lits[k] = l;
    }
    const col = [];
    spans.push(col);
    // Near to far: draw what shows above what is already drawn, merging alike samples into spans.
    let ymax = -0.04;
    let y0 = ymax;
    let c0 = null;
    let c1 = null;
    let pnx = 9;
    let pny = 9;
    let plit = 9;
    const flush = () => {
      if (c0 && ymax > y0) {
        st.c = c0;
        st.c2 = c1;
        st.nx = pnx;
        st.ny = pny;
        st.lit = plit;
        st.d = nearD(y0);
        P.rect(x, y0, x + dx, ymax, st);
        col.push(y0, ymax, pnx, pny, plit, c1[0], c1[1], c1[2]);
      }
      y0 = ymax;
      c0 = c1;
    };
    let wasVisible = false;
    const xc = x + dx * 0.5;
    let lastH = hCur[0];
    let lastZ = Zs[0];
    let prevYs = Ys[0] + hCur[0] / Zs[0];
    let prevHX = 0;
    let done = false;
    for (let k = 1; k <= kmax && !done; k++) {
      const Zk = Zs[k];
      const ysK = Ys[k] + hCur[k] / Zk;
      const hXk = first ? 0 : (hCur[k] - hPrev[k]) / (dx * Zk);
      // Where the surface climbs steeply on screen (a lee face toward us), take extra samples.
      const m = ysK - prevYs > 1.6 * dy ? Math.min(6, Math.ceil((ysK - prevYs) / dy)) : 1;
      for (let j = 1; j <= m; j++) {
        let Z = Zk;
        let hj = hCur[k];
        let yb = Ys[k];
        let hX = hXk;
        let lit = lits[k];
        if (j < m) {
          const f = j / m;
          yb = Ys[k - 1] + f * dy;
          Z = zOf(yb);
          hj = snowH(xc * Z, Z, camp);
          hX = lerp(prevHX, hXk, f);
          lit = lerp(lits[k - 1], lits[k], f);
        }
        const hZ = (hj - lastH) / (Z - lastZ);
        lastH = hj;
        lastZ = Z;
        let ys = yb + hj / Z;
        if (ys <= ymax) {
          if (wasVisible) edges.push(x, ymax, Z, hj);
          wasVisible = false;
          continue;
        }
        if (ys > top) ys = top;
        const nx = clamp(-hX * 1.1, -0.9, 0.9);
        const ny = clamp(0.62 - hZ * 1.5, -0.4, 0.95);
        const away = clamp((0.55 - ny) * 1.3);
        const c = mixc(mixc(snow, cool, clamp(0.4 + (vn(x * 7, Z * 0.3) - 0.5) * 0.8)), shade, away * 0.55);
        if (!wasVisible || Math.abs(nx - pnx) > 0.05 || Math.abs(ny - pny) > 0.05 || Math.abs(lit - plit) > 0.08 || ymax - y0 > 0.03) {
          flush();
          c0 = c;
          pnx = nx;
          pny = ny;
          plit = lit;
        }
        wasVisible = true;
        c1 = c;
        ymax = ys;
        if (ys >= top) {
          done = true;
          break;
        }
      }
      prevYs = ysK;
      prevHX = hXk;
    }
    flush();
    hPrev.set(hCur);
    first = false;
  }
  return { edges, spans, dx };
}

// The surface laid again in brush strokes along the drifts, each the colour and light of the snow
// beneath it, so the render becomes paint.
function snowStrokes(P, env, R) {
  const { spans, dx } = R;
  P.seed(67);
  const st = { tone: 0.8 };
  const n = Math.round(26000 * (env.x1 - env.x0));
  for (let i = 0; i < n; i++) {
    const ci = (P.rnd() * spans.length) | 0;
    const col = spans[ci];
    if (!col.length) continue;
    const j = ((P.rnd() * (col.length / 8)) | 0) * 8;
    const y0 = col[j];
    const y1 = col[j + 1];
    const hgt = y1 - y0;
    if (hgt < P.px * 0.8) continue;
    const y = y0 + P.rnd() * hgt;
    const x = env.x0 - dx + ci * dx + P.rnd() * dx;
    const k = clamp((0.44 - y) / 0.44);
    const L = (0.005 + 0.02 * k * k) * P.r(0.6, 1.4);
    const th = Math.min(Math.max(hgt * 0.9, P.px * 1.5), (0.0012 + 0.004 * k * k) * P.r(0.7, 1.3));
    const v = P.r(-0.035, 0.035);
    st.c = [clamp(col[j + 5] + v), clamp(col[j + 6] + v), clamp(col[j + 7] + v * 0.6)];
    st.nx = col[j + 2];
    st.ny = col[j + 3];
    st.lit = col[j + 4];
    st.d = nearD(y);
    st.a = P.r(0.5, 0.85);
    P.dab(x, y, th, L, Math.PI / 2 - col[j + 2] * 0.25 + P.r(-0.08, 0.08), P.rnd() < 0.6 ? SPR.STROKE : SPR.DAB, st);
  }
}

// Lips of light along the crests the renderer found, and the glitter of the crust.
function snowLights(P, env, edges) {
  const lp = { lit: 1, ny: 0.95, tone: 0.3, c: SNOW_WARM };
  for (let i = 0; i < edges.length; i += 4) {
    const x = edges[i];
    const y = edges[i + 1];
    const Z = edges[i + 2];
    const th = Math.max(P.px * 1.2, 0.012 / Z);
    lp.d = nearD(y);
    lp.a = 0.85;
    P.rect(x, y - th, x + 0.0015, y + th * 0.3, lp);
  }
}

function sparkle(P, env) {
  P.seed(81);
  const st = { lit: 1, ny: 0.9, c: '#ffffff' };
  for (let i = 0; i < 4200; i++) {
    const x = P.r(env.x0, env.x1);
    const y = Math.pow(P.rnd(), 1.3) * (nearTop(x) - 0.004);
    const k = clamp((0.44 - y) / 0.44);
    const s = P.px * (0.9 + 2.2 * k * P.rnd());
    st.d = nearD(y);
    st.a = P.r(0.5, 1);
    st.nx = P.r(-0.5, 0.5);
    P.dab(x, y, s, s, 0, SPR.DISC, st);
  }
  for (let i = 0; i < 120; i++) {
    const x = P.r(env.x0, env.x1);
    const y = Math.pow(P.rnd(), 1.6) * 0.16;
    const s = P.r(0.004, 0.011);
    st.d = nearD(y);
    st.a = P.r(0.5, 0.9);
    P.dab(x, y, s, s, P.r(0, 0.8), SPR.SPARK, st);
  }
}

/* ---------- boulders: granite blocks cut into planes ---------- */

function boulder(P, B) {
  const { x: cx, y: by, w, h } = B;
  const d = B.d || 0;
  P.seed(B.seed);
  const j = (v) => v + P.r(-0.03, 0.03);
  const pt = (u, v) => [cx + j(u) * w, by + j(v) * h];
  // The block: a left bevel catching the light, a broad front face, a right flank in shadow, a top.
  const A = pt(-0.5, -0.05);
  const Bl = pt(-0.52, 0.4);
  const C = pt(-0.38, 0.78);
  const D = pt(-0.12, 0.92);
  const E = pt(0.24, 0.86);
  const F = pt(0.44, 0.56);
  const G = pt(0.5, -0.05);
  const Ef = pt(0.16, 0.8); // where the top, the front and the right flank meet
  const Gf = pt(0.27, -0.05);
  const Cm = pt(-0.12, 0.84); // the top's front edge
  const Ai = pt(-0.4, -0.05);
  const Bi = pt(-0.4, 0.33);
  const Mr = pt(0.23, 0.38); // the break across the front
  const Mm = pt(-0.06, 0.44);
  const granite = rgb(B.c || '#b5ada3');
  const planes = [
    { pts: [A, Bl, C, Bi, Ai], nx: -0.8, ny: 0.2, k: -0.08 },
    { pts: [Bi, C, Cm, Ef, Mr, Mm], nx: -0.25, ny: 0.4, k: 0.0 },
    { pts: [Ai, Bi, Mm, Mr, Gf], nx: -0.12, ny: -0.2, k: 0.2 },
    { pts: [Gf, Mr, Ef, E, F, G], nx: 0.78, ny: 0.0, k: 0.32 },
    { pts: [C, D, E, Ef, Cm], nx: -0.1, ny: 0.88, k: -0.1 },
  ];
  // A chip broken off the lower face.
  const ch = [pt(-0.34, 0.03), pt(-0.22, 0.22), pt(-0.06, 0.12), pt(-0.12, -0.05)];
  planes.push({ pts: ch, nx: -0.3, ny: 0.15, k: 0.12 });
  for (const p of planes) {
    const c = mixc(granite, '#7a736d', clamp(0.25 + p.k + P.r(-0.04, 0.04)));
    p.c = c;
    P.poly(p.pts, { c, d, lit: p.nx > 0.5 ? 0.55 : 1, nx: p.nx, ny: p.ny });
  }
  const inPoly = (pts, x, y) => {
    let inside = false;
    for (let i = 0, k = pts.length - 1; i < pts.length; k = i++) {
      const [xi, yi] = pts[i];
      const [xk, yk] = pts[k];
      if (yi > y !== yk > y && x < ((xk - xi) * (y - yi)) / (yk - yi) + xi) inside = !inside;
    }
    return inside;
  };
  const planeAt = (x, y) => {
    for (let i = planes.length - 1; i >= 0; i--) if (inPoly(planes[i].pts, x, y)) return planes[i];
    return null;
  };
  const rx = () => cx + P.r(-0.55, 0.55) * w;
  const ry = () => by + P.r(-0.05, 1.02) * h;
  // Each plane darkening toward the snow it stands in, lighter toward its upper edge; mottling.
  P.mode(MODE.GLAZE);
  for (let i = 0; i < 10; i++) P.dab(cx + (i / 9 - 0.5) * w, by + h * 0.12, w * 0.2, h * 0.28, Math.PI, FADE, { c: '#5f5852', a: 0.45 });
  const mot = Math.round((B.grain || 600) * 0.4);
  const tones = ['#cfc6ba', '#8a827b', '#a39a90', '#bfa999', '#d8d2c8'];
  for (let i = 0; i < mot; i++) {
    const x = rx();
    const y = ry();
    if (!planeAt(x, y)) continue;
    const s = w * P.r(0.03, 0.09);
    P.dab(x, y, s * 1.4, s * P.r(0.6, 1), P.r(-0.5, 0.5), SPR.DAB, { c: P.pick(tones), a: P.r(0.12, 0.3), tone: 0.5 });
  }
  P.mode(MODE.PAINT);
  // Crystals: black mica, white feldspar, a pink one here and there.
  const g = { d, tone: 1 };
  const grains = Math.round(B.grain || 600);
  for (let i = 0; i < grains; i++) {
    const x = rx();
    const y = ry();
    const p = planeAt(x, y);
    if (!p) continue;
    g.nx = p.nx;
    g.ny = p.ny;
    g.lit = p.nx > 0.5 ? 0.55 : 1;
    const pick = P.rnd();
    g.c = pick < 0.45 ? '#2c2826' : pick < 0.82 ? '#ece6dc' : '#c99d8e';
    g.a = P.r(0.45, 0.85);
    const s = w * P.r(0.008, 0.018);
    P.dab(x, y, s, s, P.r(0, 6), SPR.SPECK2, g);
  }
  // The edges between the planes: a lit arris, a dark crease.
  const ed = { d };
  const edge = (a, b, light) => {
    ed.c = light ? '#e6dfd3' : '#36302d';
    ed.lit = light ? 1 : 0.5;
    ed.ny = 0.6;
    ed.nx = light ? -0.4 : 0.3;
    ed.a = light ? 0.75 : 0.6;
    P.line(a[0], a[1], b[0], b[1], Math.max(P.px, w * (light ? 0.006 : 0.005)), ed);
  };
  edge(C, Bi, true);
  edge(Bi, Ai, true);
  edge(Ef, Mr, false);
  edge(Mr, Gf, false);
  edge(Bi, Mm, true);
  edge(Mm, Mr, true);
  ed.a = 0.35;
  edge(ch[0], ch[1], true);
  edge(ch[1], ch[2], false);
  // Sheeting joints across the front face, snow lodged along them; vertical cracks; water streaks.
  const fr = [...planes[1].pts, ...planes[2].pts];
  const onFront = (x, y) => inPoly(planes[1].pts, x, y) || inPoly(planes[2].pts, x, y);
  for (let k = 0; k < (B.joints || 0); k++) {
    const y0 = by + h * P.r(0.15, 0.62);
    const tilt = P.r(-0.22, 0.22) * h;
    const u0 = P.r(-0.42, -0.1);
    const u1 = u0 + P.r(0.25, 0.6);
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      pts.push([cx + w * lerp(u0, u1, u), y0 + tilt * u + h * 0.025 * (fbm1(u * 4 + k * 3.3, 2) - 0.5) * 2]);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      if (!onFront(x0, y1) || !onFront(x2, y2) || fbm1(i * 0.7 + k * 5, 2) < 0.32) continue;
      P.line(x0, y1, x2, y2, Math.max(P.px, w * P.r(0.004, 0.009)), { c: '#29231f', d, lit: 0.4, a: 0.85 });
      P.line(x0, y1 + w * 0.006, x2, y2 + w * 0.006, Math.max(P.px, w * 0.004), { c: '#e3dbcf', d, lit: 1, ny: 0.7, a: 0.7 });
      if (P.rnd() < 0.6) P.dab((x0 + x2) / 2, y1 + w * 0.01, w * P.r(0.03, 0.06), w * 0.014, Math.atan2(y2 - y1, x2 - x0), LUMP, { c: SNOW, d, lit: 1, ny: 0.85 });
    }
  }
  const ck = { d, lit: 0.4, c: '#2a2523', a: 0.85 };
  for (let i = 0; i < B.cracks; i++) {
    const x = cx + P.r(-0.36, 0.3) * w;
    const y = by + P.r(0.08, 0.55) * h;
    if (!planeAt(x, y)) continue;
    P.dab(x, y, w * 0.05, h * P.r(0.15, 0.4), P.r(-0.3, 0.3), CRACK, ck);
  }
  for (let i = 0; i < (B.streaks || 6); i++) {
    const x = cx + P.r(-0.3, 0.2) * w;
    const y = by + h * P.r(0.45, 0.7);
    if (!onFront(x, y)) continue;
    P.dab(x, y, w * P.r(0.015, 0.035), h * P.r(0.25, 0.45), 0, SPR.DRY, { c: '#3d3732', d, lit: 0.8, nx: -0.2, a: 0.3 });
  }
  // Lichen: rosettes of orange and sulphur and grey-green on the lit faces.
  const li = { d, lit: 1, tone: 0.8 };
  for (let k = 0; k < (B.lichen || 6); k++) {
    const lx = cx + P.r(-0.48, 0.15) * w;
    const ly = by + P.r(0.12, 0.62) * h;
    const p = planeAt(lx, ly);
    if (!p || p.nx > 0.5) continue;
    const col = P.pick(['#d9952f', '#c98a2a', '#b7be52', '#a9b59a']);
    const r = w * P.r(0.025, 0.06);
    for (let i = 0; i < 16; i++) {
      const a = P.r(0, 6.28);
      const q = Math.sqrt(P.rnd()) * r;
      li.c = mixc(col, '#f0e2a0', P.rnd() * 0.3);
      li.nx = p.nx;
      li.ny = p.ny;
      li.a = P.r(0.6, 0.95);
      const s = w * P.r(0.01, 0.025);
      P.dab(lx + Math.cos(a) * q, ly + Math.sin(a) * q * 0.8, s, s * 0.8, P.r(0, 6), P.rnd() < 0.6 ? SPR.SPECK : SPR.DAB2, li);
    }
  }
  // The snow cap: a cushion over the top, its front rounding over the edge and hanging a little,
  // lit on top, shaded on its curve, a few icicles under the overhang.
  const capPts = curve([[C[0] - w * 0.02, C[1] + h * 0.01], D, E, [E[0] + (F[0] - E[0]) * 0.55, lerp(E[1], F[1], 0.55)]], 10);
  const front = curve([[C[0] - w * 0.02, C[1] - h * 0.01], Cm, Ef, [E[0] + (F[0] - E[0]) * 0.55, lerp(E[1], F[1], 0.55) - h * 0.02]], 10);
  const cap = B.cap;
  const yAt = (arr, x) => {
    for (let i = 0; i < arr.length - 1; i++) {
      const [x0, y0] = arr[i];
      const [x1, y1] = arr[i + 1];
      if (x >= x0 && x <= x1) return lerp(y0, y1, (x - x0) / (x1 - x0 || 1e-6));
    }
    return x < arr[0][0] ? arr[0][1] : arr[arr.length - 1][1];
  };
  const xa = capPts[0][0];
  const xb = capPts[capPts.length - 1][0];
  const swell = (x) => Math.pow(Math.sin(Math.PI * clamp((x - xa) / (xb - xa))), 0.45);
  const capTop = (x) => yAt(capPts, x) + h * cap * 0.35 * swell(x) * (0.8 + 0.4 * fbm1(x * 9 / w + B.seed, 2));
  const capBot = (x) => yAt(front, x) - h * cap * 0.3 * swell(x) * (0.7 + 0.6 * fbm1(x * 7 / w + 4, 2));
  const step = Math.max(P.px * 2, w * 0.004);
  P.mode(MODE.LIGHT);
  for (let x = xa; x < xb; x += w * 0.02) P.dab(x, capBot(x) - h * 0.05, w * 0.05, h * 0.12, 0, FADE, { lit: 0.15, a: 0.85 });
  P.mode(MODE.PAINT);
  band(P, capTop, (x) => Math.min(capBot(x), capTop(x)), { x0: xa, x1: xb, step, cb: SNOW, ct: SNOW_WARM, yb: by + h * 0.6, yt: by + h * 1.1, d, lit: 1, ny: 0.85 });
  band(P, (x) => Math.min(capTop(x), capBot(x) + h * cap * 0.18 * swell(x) + h * 0.006), (x) => Math.min(capBot(x), capTop(x)), { x0: xa, x1: xb, step, cb: '#cdcfea', ct: SNOW_SH, yb: by + h * 0.5, yt: by + h, d, lit: 0.45, ny: -0.15 });
  const cl = { d, tone: 0.35 };
  for (let x = xa + w * 0.03; x < xb - w * 0.03; x += w * P.r(0.03, 0.06)) {
    const sl = (capTop(x + w * 0.01) - capTop(x - w * 0.01)) / (w * 0.02);
    if (Math.abs(sl) > 0.9) continue;
    const s = w * P.r(0.04, 0.08) * swell(x);
    cl.c = mixc(SNOW, SNOW_WARM, P.rnd());
    cl.lit = 1;
    cl.ny = 0.85;
    cl.nx = ((x - cx) / w) * 0.8;
    P.dab(x, capTop(x) - s * 0.15, s * 1.6, s * 0.5, Math.atan(sl), LUMP, cl);
  }
  const ic = { d, tone: 0 };
  for (let i = 0; i < (B.icicles || 0); i++) {
    const x = lerp(xa, xb, P.r(0.12, 0.85));
    const y = capBot(x) + h * 0.004;
    const L = h * Math.pow(P.rnd(), 1.6) * 0.1 + h * 0.012;
    const W = w * P.r(0.006, 0.012);
    ic.c = '#d8e6f4';
    ic.c2 = '#f6fbff';
    ic.lit = 0.85;
    ic.nx = -0.3;
    ic.ny = 0;
    ic.tr = 0.4;
    P.tri(x - W, y, x + W, y, x + W * 0.2, y - L, ic);
  }
  // Snow banked against the foot, dry grass standing through it.
  const ft = { d, tone: 0.3 };
  for (let i = 0; i < 22; i++) {
    const x = cx + P.r(-0.56, 0.52) * w;
    const s = w * P.r(0.04, 0.08);
    ft.c = mixc(SNOW, SNOW_WARM, P.rnd());
    ft.ny = 0.7;
    ft.nx = (x - cx) / w;
    ft.lit = 0.95;
    P.dab(x, by - h * 0.05 + s * 0.18 + P.r(0, 0.02) * h, s * 2.2, s * 0.6, P.r(-0.1, 0.1), LUMP, ft);
  }
  const gr = { d, tr: 0.6, lit: 1, ny: 0.3 };
  for (let i = 0; i < (B.grass || 0); i++) {
    const side = P.rnd() < 0.55 ? -1 : 1;
    const x = cx + side * w * P.r(0.38, 0.66);
    const y = by - h * P.r(0.02, 0.08);
    const c = mixc('#b89a5e', '#d8c38a', P.rnd());
    gr.c = mixc(c, '#6d5a36', 0.45);
    gr.c2 = c;
    gr.d = d;
    const L = h * P.r(0.08, 0.2);
    P.sprout(x, y, L * 0.5, L, P.r(-0.35, 0.35) + side * 0.1, P.rnd() < 0.7 ? SPR.TUFT : SPR.BLADE, gr);
  }
}

/* ---------- the camp ---------- */

function tent(P, tx, ty, s) {
  const rw = s * 0.5;
  const rh = s * 0.56;
  const d = 0.03;
  P.seed(91);
  // Vestibule: the fly pulled out to the left over the door.
  P.poly([[tx - rw * 1.5, ty - s * 0.005], [tx - rw * 0.66, ty + rh * 0.8], [tx - rw * 0.4, ty + rh * 0.62], [tx - rw * 0.3, ty - s * 0.005]], { c: '#e09232', d, lit: 1, nx: -0.75, ny: 0.35, em: 0.3 });
  // The dome: a crisp outline, then smooth nylon in many soft touches with a rounded normal.
  const dome = [];
  for (let j = 0; j <= 24; j++) {
    const a = (Math.PI * j) / 24;
    dome.push([tx + Math.cos(a) * rw, ty + Math.sin(a) * rh]);
  }
  dome.push([tx - rw, ty - s * 0.01], [tx + rw, ty - s * 0.01]);
  P.poly(dome, { c: '#e39a32', d, lit: 1, ny: 0.2, em: 0.5 });
  const st = { d, tone: 0.15 };
  for (let i = 0; i < 2400; i++) {
    const a = P.r(0, Math.PI);
    const r = Math.sqrt(P.rnd()) * 0.93;
    const x = tx + Math.cos(a) * rw * r;
    const y = ty + Math.sin(a) * rh * r;
    const sag = Math.abs(Math.sin((x - tx) / rw * 4.6 + 0.5)) < 0.3 ? 0.08 : 0;
    st.nx = Math.cos(a) * r * 0.9;
    st.ny = Math.sin(a) * r * 0.65 - 0.15;
    st.lit = 1;
    st.c = mixc('#f2aa38', '#d27c22', clamp(0.25 + st.nx * 0.25 + sag + P.r(-0.05, 0.05)));
    st.em = clamp(1.05 - r * 0.6 - sag);
    st.a = 0.85;
    const sz = s * P.r(0.05, 0.08);
    P.dab(x, y, sz, sz, 0, SPR.DISC, st);
  }
  // Sheen on the taut nylon toward the light.
  for (let i = 0; i < 5; i++) {
    const a0 = P.r(1.7, 2.5);
    const a1 = a0 - P.r(0.25, 0.45);
    const r = P.r(0.55, 0.85);
    P.line(tx + Math.cos(a0) * rw * r, ty + Math.sin(a0) * rh * r, tx + Math.cos(a1) * rw * r, ty + Math.sin(a1) * rh * r, s * 0.012, { c: '#ffe2a6', d, lit: 1, nx: -0.5, ny: 0.6, a: 0.45 });
  }
  // Pole sleeves arching over the dome.
  for (const k of [-0.62, 0.05, 0.62]) {
    const pts = [];
    for (let j = 0; j <= 14; j++) {
      const a = (Math.PI * j) / 14;
      pts.push([tx + rw * (Math.cos(a) * (1 - Math.abs(k) * 0.35) + k * Math.sin(a) * 0.62), ty + rh * Math.sin(a) * (1 - Math.abs(k) * 0.1)]);
    }
    for (let j = 0; j < pts.length - 1; j++) {
      P.line(pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1], s * 0.014, { c: '#b66a1f', d, lit: 1, nx: Math.cos((Math.PI * (j + 0.5)) / 14) * 0.7, ny: 0.4, em: 0.18 });
    }
  }
  // Door: the flap half unzipped, rolled back, the lit inside.
  const dx = tx - rw * 0.32;
  P.poly([[dx - rw * 0.27, ty], [dx - rw * 0.25, ty + rh * 0.48], [dx, ty + rh * 0.66], [dx + rw * 0.24, ty + rh * 0.48], [dx + rw * 0.26, ty]], { c: '#ffe0a0', d, lit: 0.5, em: 1, ny: 0 });
  P.soft(dx, ty + rh * 0.26, rw * 0.2, rh * 0.25, { c: '#fff3d6', d, lit: 0.5, em: 1, a: 0.8 });
  P.poly([[dx - rw * 0.27, ty], [dx - rw * 0.25, ty + rh * 0.48], [dx - rw * 0.06, ty + rh * 0.63], [dx - rw * 0.03, ty + rh * 0.3], [dx - rw * 0.13, ty]], { c: '#cd7d26', d, lit: 0.85, em: 0.45, nx: -0.4 });
  P.limb([[dx - rw * 0.05, ty + rh * 0.62], [dx + rw * 0.1, ty + rh * 0.6], [dx + rw * 0.24, ty + rh * 0.47]], s * 0.035, s * 0.03, { c: '#bb6e22', d, lit: 0.9, em: 0.3 });
  // The zip, round the open door.
  P.limb([[dx + rw * 0.26, ty], [dx + rw * 0.25, ty + rh * 0.3], [dx + rw * 0.22, ty + rh * 0.47]], s * 0.008, s * 0.008, { c: '#6b3a12', d, lit: 0.8 }, { round: 0 });
  // Guy lines and pegs.
  const gy = { d, lit: 1, c: '#ece6da', a: 0.85 };
  for (const [ax, ay, bx, by] of [[tx + rw * 0.78, ty + rh * 0.58, tx + rw * 1.5, ty - s * 0.03], [tx - rw * 0.7, ty + rh * 0.7, tx - rw * 1.75, ty - s * 0.04], [tx + rw * 0.15, ty + rh * 0.98, tx + rw * 1.25, ty + s * 0.005]]) {
    P.line(ax, ay, bx, by, Math.max(P.px * 0.9, s * 0.005), gy);
    P.line(bx, by - s * 0.01, bx, by + s * 0.02, s * 0.012, { c: '#9aa0a8', d, lit: 1 });
  }
  // Snow along the valance and a dusting on top.
  const sn = { d, lit: 1, ny: 0.8 };
  for (let i = 0; i < 30; i++) {
    const x = tx + P.r(-1.45, 1.05) * rw;
    const sz = s * P.r(0.07, 0.14);
    sn.c = mixc(SNOW, SNOW_WARM, P.rnd());
    P.dab(x, ty + sz * 0.05, sz * 1.7, sz * 0.5, P.r(-0.1, 0.1), LUMP, sn);
  }
  for (let i = 0; i < 9; i++) {
    const a = P.r(0.75, 2.2);
    sn.c = SNOW;
    P.dab(tx + Math.cos(a) * rw * 0.95, ty + Math.sin(a) * rh * 0.96, s * 0.09, s * 0.025, a - Math.PI / 2, LUMP, sn);
  }
}

// A climber sitting out in the vestibule with a mug, knees up, lit on one side by the lantern.
function climber(P, x, y, fh) {
  const d = 0.025;
  const dark = { c: '#2a2d36', d, lit: 0.85, nx: -0.4 };
  // Foam pad.
  P.rect(x - fh * 0.42, y - fh * 0.02, x + fh * 0.3, y + fh * 0.04, { c: '#3d6fa6', c2: '#5a8cc0', d, lit: 0.9, ny: 0.7 });
  // Legs, knees drawn up.
  P.limb([[x + fh * 0.05, y + fh * 0.14], [x - fh * 0.12, y + fh * 0.36], [x - fh * 0.24, y + fh * 0.42]], fh * 0.17, fh * 0.15, { c: '#2b3140', d, lit: 0.85 }, { round: 0.7 });
  P.limb([[x - fh * 0.24, y + fh * 0.42], [x - fh * 0.3, y + fh * 0.2], [x - fh * 0.32, y + fh * 0.05]], fh * 0.14, fh * 0.12, { c: '#2b3140', d, lit: 0.85 }, { round: 0.7 });
  P.dab(x - fh * 0.36, y + fh * 0.05, fh * 0.2, fh * 0.1, 0.1, SPR.DISC, dark);
  // Puffy jacket: torso leaning forward over the knees.
  const coat = { c: '#c8422f', d, lit: 1, tone: 0.6 };
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const cx = x + fh * lerp(0.08, -0.02, t) + P.r(-0.05, 0.05) * fh;
    const cy = y + fh * lerp(0.18, 0.72, t);
    coat.nx = P.r(-0.6, 0.4);
    coat.ny = P.r(-0.1, 0.5);
    coat.c = mixc('#c8422f', '#a5301f', P.rnd() * 0.6);
    P.dab(cx, cy, fh * P.r(0.2, 0.28), fh * P.r(0.13, 0.18), P.r(-0.3, 0.3), SPR.DAB2, coat);
  }
  // Arm round the knees, the mug in the hands.
  P.limb([[x + fh * 0.02, y + fh * 0.66], [x - fh * 0.14, y + fh * 0.52], [x - fh * 0.26, y + fh * 0.5]], fh * 0.11, fh * 0.09, { c: '#b5392a', d, lit: 1 }, { round: 0.7 });
  P.rect(x - fh * 0.33, y + fh * 0.48, x - fh * 0.25, y + fh * 0.58, { c: '#8d949d', c2: '#c9ced4', d, lit: 1, nx: -0.4 });
  // Head: a hood with fur trim, turned toward the view.
  P.dab(x - fh * 0.02, y + fh * 0.86, fh * 0.24, fh * 0.25, 0, SPR.DISC, { c: '#a8321f', d, lit: 1, nx: -0.3, ny: 0.4 });
  P.dab(x - fh * 0.07, y + fh * 0.85, fh * 0.14, fh * 0.15, 0, SPR.DISC, { c: '#d9b59a', d, lit: 0.9, nx: -0.6 });
  P.dab(x - fh * 0.05, y + fh * 0.86, fh * 0.2, fh * 0.2, 0, SPR.RING, { c: '#e6dccd', d, lit: 1 });
  P.dab(x, y + fh * 0.99, fh * 0.12, fh * 0.07, 0, SPR.DISC, { c: '#e8c54a', d, lit: 1, ny: 0.7 });
  // Lantern light catching the side toward the door.
  P.mode(MODE.GLOW);
  P.soft(x + fh * 0.12, y + fh * 0.5, fh * 0.2, fh * 0.45, { em: 0.55 });
  P.mode(MODE.PAINT);
  GLOW.mug = [x - fh * 0.29, y + fh * 0.6];
}

// A stove on a square of packed snow, a pot on it.
function stove(P, x, y, s) {
  const d = 0.025;
  P.rect(x - s * 0.5, y, x + s * 0.5, y + s * 0.08, { c: '#7a7f88', c2: '#a7adb5', d, lit: 1, ny: 0.5 });
  P.rect(x - s * 0.18, y + s * 0.08, x + s * 0.18, y + s * 0.3, { c: '#5d636b', c2: '#8e959e', d, lit: 1, nx: -0.4 });
  P.rect(x - s * 0.4, y + s * 0.3, x + s * 0.4, y + s * 0.72, { c: '#9aa1aa', c2: '#c3c9d0', d, lit: 1, nx: -0.4, tone: 0 });
  P.rect(x - s * 0.44, y + s * 0.7, x + s * 0.44, y + s * 0.76, { c: '#6b7179', d, lit: 1, ny: 0.7 });
  P.dab(x, y + s * 0.2, s * 0.3, s * 0.1, 0, SPR.SOFT, { c: '#8fc8ff', d, lit: 0.5, em: 0.8 });
  GLOW.pot = [x, y + s * 0.8];
}

function skisAndPoles(P, x, y, s) {
  const d = 0.03;
  const ski = (bx, lean, col) => {
    const len = s * 1.35;
    const w = s * 0.075;
    const tx = bx - Math.sin(lean) * len;
    const ty = y + Math.cos(lean) * len;
    P.line(bx, y - s * 0.04, tx, ty, w, { c: col, c2: mixc(col, '#ffffff', 0.12), d, lit: 1, nx: -0.4, ny: 0.2 });
    P.line(bx + w * 0.3, y - s * 0.04, tx + w * 0.3, ty, w * 0.35, { c: mixc(col, '#000000', 0.3), d, lit: 0.7, nx: 0.5 });
    P.dab(tx - Math.sin(lean) * w * 0.35, ty + Math.cos(lean) * w * 0.35, w, w * 1.3, lean, SPR.DISC, { c: '#f2ede4', d, lit: 1, ny: 0.5 });
    P.line(lerp(bx, tx, 0.55), lerp(y, ty, 0.55), lerp(bx, tx, 0.75), lerp(y, ty, 0.75), w * 0.5, { c: '#f2ede4', d, lit: 1, nx: -0.4 });
    P.line(lerp(bx, tx, 0.3), lerp(y, ty, 0.3), lerp(bx, tx, 0.38), lerp(y, ty, 0.38), w * 1.15, { c: '#2a2a2e', d, lit: 0.8 });
    P.dab(tx, ty + w * 0.55, w * 1.2, w * 0.5, lean, LUMP, { c: SNOW, d, lit: 1, ny: 0.9 });
  };
  ski(x - s * 0.04, 0.07, '#b43a2c');
  ski(x + s * 0.04, -0.05, '#b43a2c');
  const pole = (bx, lean) => {
    const len = s * 1.15;
    const tx = bx - Math.sin(lean) * len;
    const ty = y + Math.cos(lean) * len;
    P.line(bx, y - s * 0.03, tx, ty, s * 0.018, { c: '#3a3d44', c2: '#7f8590', d, lit: 1, nx: -0.4 });
    P.dab(lerp(bx, tx, 0.07), lerp(y, ty, 0.07), s * 0.11, s * 0.035, -lean, SPR.DISC, { c: '#26282c', d, lit: 0.8 });
    P.line(lerp(bx, tx, 0.86), lerp(y, ty, 0.86), tx, ty, s * 0.03, { c: '#1f2024', d, lit: 0.8 });
    P.dab(tx + s * 0.015, ty - s * 0.06, s * 0.03, s * 0.09, 0.2, SPR.RING, { c: '#2f6db0', d, lit: 1 });
  };
  pole(x + s * 0.2, -0.12);
  pole(x + s * 0.27, -0.2);
  const ax = x - s * 0.35;
  P.line(ax, y - s * 0.02, ax + s * 0.02, y + s * 0.5, s * 0.03, { c: '#5a4a3a', c2: '#2e5f8a', d, lit: 1 });
  P.line(ax - s * 0.09, y + s * 0.5, ax + s * 0.12, y + s * 0.53, s * 0.035, { c: '#8e959e', d, lit: 1, ny: 0.6 });
  P.dab(x + s * 0.55, y + s * 0.14, s * 0.28, s * 0.34, -0.15, SPR.DAB2, { c: '#2f5d8c', d, lit: 1, nx: -0.4, ny: 0.3 });
  P.dab(x + s * 0.55, y + s * 0.29, s * 0.2, s * 0.08, -0.15, LUMP, { c: SNOW, d, lit: 1, ny: 0.8 });
  for (let i = 0; i < 6; i++) P.dab(x + P.r(-0.15, 0.6) * s, y - s * 0.02, s * 0.18, s * 0.06, 0, LUMP, { c: SNOW, d, lit: 0.95, ny: 0.7 });
}

function snowWall(P, x0, x1, y, s) {
  const d = 0.04;
  const blocks = Math.max(2, Math.round((x1 - x0) / (s * 0.2)));
  const st = { d, tone: 0.3 };
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < blocks - row; i++) {
      const t = (i + 0.5 + row * 0.5) / blocks;
      const bx = lerp(x0, x1, t) + P.r(-0.01, 0.01) * s;
      const by = y + Math.sin(t * Math.PI) * s * 0.03 + row * s * 0.07;
      const bw = s * 0.2 * P.r(0.88, 1.05);
      const bh = s * 0.072;
      // The cut face toward us in shade, the top catching the light, rounded by the wind.
      st.c = mixc(SNOW_SH, '#cfd2ec', P.rnd());
      st.lit = 0.4;
      st.nx = -0.15;
      st.ny = -0.1;
      st.a = 1;
      P.dab(bx, by + bh * 0.45, bw, bh * 0.95, P.r(-0.04, 0.04), SPR.DAB, st);
      st.c = SNOW_WARM;
      st.lit = 1;
      st.ny = 0.9;
      st.nx = 0;
      P.dab(bx, by + bh * 0.88, bw * 0.96, bh * 0.32, P.r(-0.04, 0.04), LUMP, st);
    }
  }
}

// A skier's linked turns coming down to the camp: two fine grooves, shaded on their far walls.
function skiTrack(P, pts) {
  const path = curve(pts, 16);
  const grooves = [[], []];
  for (let i = 0; i < path.length; i++) {
    const [x, y] = path[Math.min(i, path.length - 1)];
    const [nx, ny] = path[Math.min(i + 1, path.length - 1)];
    const [px, py] = path[Math.max(i - 1, 0)];
    const a = Math.atan2(ny - py, nx - px);
    const gap = 0.2 / zOf(y);
    for (let k = 0; k < 2; k++) {
      const side = k ? 1 : -1;
      grooves[k].push([x - Math.sin(a) * side * gap * 0.5, y + Math.cos(a) * side * gap * 0.3, Math.max(P.px * 1.1, 0.08 / zOf(y))]);
    }
  }
  const draw = (fn) => {
    for (const g of grooves) for (let i = 0; i < g.length - 1; i++) fn(g[i], g[i + 1]);
  };
  P.mode(MODE.LIGHT);
  draw((p, q) => P.line(p[0], p[1], q[0], q[1], p[2], { lit: 0.18, a: 0.8, aa: false }));
  P.mode(MODE.GLAZE);
  draw((p, q) => P.line(p[0], p[1], q[0], q[1], p[2], { c: SNOW_DEEP, a: 0.65, aa: false }));
  P.mode(MODE.PAINT);
  draw((p, q) => P.line(p[0], p[1] - p[2] * 0.75, q[0], q[1] - q[2] * 0.75, p[2] * 0.4, { c: SNOW_WARM, d: nearD(p[1]), lit: 1, ny: 0.9, a: 0.55, aa: false }));
}

/* ---------- the spruces ---------- */

function spruce(P, x, y0, hgt, wid, d, seed) {
  P.seed(seed);
  const top = y0 + hgt;
  P.limb([[x, y0], [x + 0.002, y0 + hgt * 0.5], [x - 0.002, top - wid * 0.1]], wid * 0.08, wid * 0.015, { c: '#3a2f29', d, lit: 0.6 });
  const needle = { d, tr: 0.22 };
  const snow = { d, tr: 0, tone: 0.4 };
  // Whorls of boughs from the snow up, spaced unevenly, each bowed under its load.
  const tiers = [];
  for (let t = 0; t < 1; ) {
    tiers.push(t);
    t += (wid * 0.1 / hgt) * P.r(0.75, 1.3) * (1 - t * 0.55);
  }
  const bough = (bx, by, side, bw, t) => {
    const droop = P.r(0.3, 0.55);
    const ex = bx + side * bw;
    const ey = by - bw * droop;
    const pts = curve([[bx, by + bw * 0.04], [lerp(bx, ex, 0.45), by - bw * droop * 0.25], [lerp(bx, ex, 0.8), ey + bw * 0.04], [ex, ey - bw * 0.06]], 4);
    const n = pts.length;
    // Needles hanging from the bough, darkest underneath.
    for (let j = 0; j < n; j++) {
      const f = j / (n - 1);
      const [px, py] = pts[j];
      const len = bw * lerp(0.5, 0.26, f) * P.r(0.8, 1.2);
      needle.c = mixc('#18302b', '#28473d', P.rnd());
      needle.lit = 0.4;
      needle.nx = side * 0.5;
      needle.ny = -0.4;
      P.sprout(px, py + len * 0.15, len * 0.75, len, Math.PI + side * P.r(0.15, 0.6), SPR.NEEDLE, needle);
      needle.c = mixc('#2a4a3f', '#3d6452', P.rnd());
      needle.lit = 0.75;
      needle.ny = 0.1;
      P.sprout(px, py + len * 0.12, len * 0.6, len * 0.65, Math.PI + side * P.r(0.8, 1.4), SPR.NEEDLE2, needle);
    }
    // The snow load: a lumpy pad thickest near the trunk, its rounded front in shade.
    for (let j = 0; j < n - 1; j++) {
      const f = j / (n - 1);
      const [px, py] = pts[j];
      const [qx, qy] = pts[j + 1];
      const sz = bw * lerp(0.36, 0.14, f) * P.r(0.8, 1.25) * (0.7 + 0.3 * (1 - t));
      const a = Math.atan2(qy - py, qx - px) + (side < 0 ? Math.PI : 0);
      snow.c = mixc('#c4c7e4', SNOW_SH, P.rnd());
      snow.lit = 0.35;
      snow.ny = -0.2;
      snow.nx = side * 0.3;
      P.dab(px, py + sz * 0.02, sz * 1.5, sz * 0.5, a, LUMP, snow);
      snow.c = mixc(SNOW, SNOW_WARM, P.rnd());
      snow.lit = 1;
      snow.ny = 0.85;
      snow.nx = side * 0.25;
      P.dab(px, py + sz * 0.26, sz * 1.4, sz * 0.5, a, LUMP, snow);
    }
  };
  for (const t of tiers) {
    const by = y0 + hgt * (0.01 + 0.95 * t);
    const bw = wid * Math.pow(1 - t, 0.85) * P.r(0.75, 1.2) + wid * 0.07;
    bough(x, by, -1, bw * P.r(0.85, 1.1), t);
    bough(x, by + P.r(-0.3, 0.3) * wid * 0.05, 1, bw * P.r(0.85, 1.1), t);
    // A bough or two reaching toward us, hiding the trunk and rounding the tree.
    if (P.rnd() < 0.75) {
      const fx = x + P.r(-0.25, 0.25) * bw;
      const fw = bw * P.r(0.25, 0.45);
      for (let j = 0; j < 4; j++) {
        needle.c = mixc('#1c3630', '#2e5144', P.rnd());
        needle.lit = 0.55;
        needle.nx = P.r(-0.3, 0.3);
        needle.ny = -0.2;
        P.sprout(fx + P.r(-0.5, 0.5) * fw, by - fw * 0.05, fw * 0.9, fw * 1.1, Math.PI + P.r(-0.4, 0.4), SPR.NEEDLE, needle);
      }
      snow.c = SNOW_SH;
      snow.lit = 0.35;
      snow.ny = -0.2;
      snow.nx = 0;
      P.dab(fx, by + fw * 0.05, fw * 1.9, fw * 0.55, P.r(-0.15, 0.15), LUMP, snow);
      snow.c = mixc(SNOW, SNOW_WARM, P.rnd());
      snow.lit = 1;
      snow.ny = 0.85;
      P.dab(fx, by + fw * 0.3, fw * 1.8, fw * 0.55, P.r(-0.15, 0.15), LUMP, snow);
    }
  }
  // The leader: a last small spire of needles, capped with snow.
  for (let j = 0; j < 4; j++) {
    const y = top - wid * 0.12 + j * wid * 0.05;
    const w = wid * (0.16 - j * 0.035);
    P.sprout(x, y, w, w * 1.3, P.r(-0.1, 0.1), SPR.NEEDLE, { c: mixc('#1f3a32', '#2e5246', P.rnd()), d, lit: 0.6, tr: 0.2 });
  }
  P.dab(x, top - wid * 0.06, wid * 0.16, wid * 0.07, 0, LUMP, { c: SNOW, d, lit: 1, ny: 0.9 });
  // Snow heaped round the foot.
  for (let i = 0; i < 7; i++) {
    const s = wid * P.r(0.1, 0.22);
    const u = P.r(-0.35, 0.35);
    P.dab(x + u * wid, y0 - 0.006 + s * 0.2 + P.r(0, 0.01), s * 1.8, s * 0.7, P.r(-0.15, 0.15), LUMP, { c: mixc(SNOW, SNOW_SH, P.rnd() * 0.6), d, lit: 0.9, ny: 0.6, nx: u, tone: 0.3 });
  }
}

/* ---------- the painting ---------- */

// Styles reused by the moving layer every frame.
const AN = {
  black: [0, 0, 0],
  alp: { lit: 1, ny: 0.35, aa: false, d: 0.4 },
  veil: { c: '#8d80c2', lit: 0, ny: 0.3, d: 0, tone: 0 },
  halo: { c: '#ffffff', lit: 0, em: 1, d: 0 },
  smoke: { c: '#d9dbe2', lit: 0.8, ny: 0.4, tone: 0.4 },
  bird: { c: '#1d1e22', d: 0.3, lit: 0.6 },
  bill: { c: '#f0c21b', d: 0.3, lit: 1 },
};
const ALPEN = Array.from({ length: 16 }, (_, i) => mixc('#000000', '#ff9478', Math.pow(i / 15, 1.7)));

// The big granite boulder framing the left edge.
const bigRock = (env) =>
  env.portrait
    ? { x: env.x0 + 0.03, y: 0.015, w: 0.22, h: 0.17, seed: 3, cracks: 4, lichen: 5, cap: 0.1, grain: 2000, icicles: 5, grass: 14, joints: 2, streaks: 4 }
    : { x: Math.min(-0.68, env.x0 + 0.2), y: 0.015, w: 0.44, h: 0.3, seed: 3, cracks: 8, lichen: 10, cap: 0.1, grain: 5200, icicles: 7, grass: 34, joints: 3, streaks: 8 };

const camp = (env) => {
  const tx = Math.min(0.36, env.x1 - 0.17);
  const ty = env.portrait ? 0.075 : 0.135;
  const Z = zOf(ty);
  return { tx, ty, s: 0.17, w: { X: tx * Z, Z, rx: 2.6, rz: 1.5 } };
};

// Tracks pressed into the snow and drifts heaped against the rocks, in world metres.
function pressMarks(env, C) {
  MG.cells.clear();
  const toW = ([x, y]) => [x * zOf(y), zOf(y)];
  const walk = (pts, stride, fn) => {
    const w = curve(pts, 12).map(toW);
    let acc = 0;
    let next = 0;
    let i = 0;
    for (let j = 0; j < w.length - 1; j++) {
      const [x0, z0] = w[j];
      const [x1, z1] = w[j + 1];
      const L = Math.hypot(x1 - x0, z1 - z0);
      while (next <= acc + L) {
        const f = (next - acc) / (L || 1);
        fn(lerp(x0, x1, f), lerp(z0, z1, f), Math.atan2(z1 - z0, x1 - x0), i++);
        next += stride;
      }
      acc += L;
    }
  };
  // Bootprints from the bottom of the picture to the tent door.
  walk([[-0.06, -0.05], [0.0, 0.02], [0.09, 0.068], [0.19, 0.1], [C.tx - C.s * 0.36, C.ty - 0.003]], 0.4, (X, Z, a, i) => {
    const side = i % 2 ? 1 : -1;
    addMark(X - Math.sin(a) * side * 0.13, Z + Math.cos(a) * side * 0.13, 0.16, 0.065, 0.13, a);
  });

  // A hare's tracks across the foreground: long hind feet side by side, the fore feet in line.
  walk([[0.47, 0.025], [0.6, 0.045], [0.72, 0.058], [0.86, 0.08]], 0.75, (X, Z, a) => {
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    for (const side of [-1, 1]) addMark(X + cs * 0.14 - sn * side * 0.06, Z + sn * 0.14 + cs * side * 0.06, 0.08, 0.03, 0.06, a);
    addMark(X - cs * 0.06, Z - sn * 0.06, 0.03, 0.025, 0.05, a);
    addMark(X - cs * 0.17 + sn * 0.02, Z - sn * 0.17 - cs * 0.02, 0.03, 0.025, 0.05, a);
  });
  // Drifts heaped in the lee of the boulders.
  const lee = (x, y, len, hgt) => {
    const [X, Z] = toW([x, y]);
    for (let i = 0; i < 6; i++) addMark(X + len * (0.15 + i * 0.16), Z + 0.15, len * (0.42 - i * 0.04), 0.9 - i * 0.08, -hgt * (1 - i * 0.15), 0.08);
  };
  const B = bigRock(env);
  lee(B.x + B.w * 0.48, 0.03, B.w * 5.2, 0.55 * (B.h / 0.27));
  // The wind scoop: a moat the wind has carved along the boulder's foot.
  const [sX, sZ] = toW([B.x - B.w * 0.1, B.y - 0.006]);
  addMark(sX, sZ, B.w * 0.45 * sZ, 0.45, 0.3, 0, true);
  lee(-0.29, 0.072, 1.0, 0.22);
}

export default {
  key: 'glacier',
  look: {
    water: H,
    ripple: 0.05,
    waves: 0,
    mirror: 0.92,
    waterTint: '#1a2738',
    waterBody: 0.3,
    haze: 0.85,
    hazeAt: 0.44,
    hazeGold: 0.3,
    nightLift: 0.3,
    sway: 1.2,
    rays: 0.6,
    bloom: 1,
    lamp: '#ffab4f',
    flicker: 0.35,
    moon: [-0.3, 0.86, 0.034, 1.1],
  },
  sprites,
  *paint(P, env) {
    GLOW.env = env;
    GLOW.cols = [];
    GLOW.lamps = [];
    // On a portrait phone the far world is drawn in closer, so the summits still frame the view.
    const kx = env.portrait ? 0.38 : 1;
    farRange(P, env.portrait ? 0.6 : 1);
    serratedRidge(P, env.portrait ? 0.6 : 1);
    yield;
    massif(P, env, squeeze(LEFT, kx));
    yield;
    massif(P, env, squeeze(RIGHT, kx));
    yield;
    cloudSea(P, env);
    yield;
    farShoreBand(P, env);
    tarnIce(P);
    yield;
    const C = camp(env);
    const { tx, ty, s } = C;
    pressMarks(env, C);
    const RS = nearSnow(P, env, C.w);
    yield;
    snowStrokes(P, env, RS);
    snowLights(P, env, RS.edges);
    shoreLip(P, env);
    skiTrack(P, [[0.66, 0.292], [0.55, 0.276], [0.6, 0.252], [0.46, 0.232], [0.53, 0.205], [0.4, 0.182], [0.3, 0.158], [tx - s * 1.22, ty + 0.003]]);
    sparkle(P, env);
    yield;
    // Cast shade of the camp and the trees on the snow.
    P.mode(MODE.LIGHT);
    P.soft(tx + s * 0.2, ty - s * 0.05, s * 0.75, s * 0.12, { lit: 0.15, a: 0.85 });
    P.mode(MODE.GLAZE);
    P.soft(tx + s * 0.2, ty - s * 0.05, s * 0.75, s * 0.12, { c: SNOW_DEEP, a: 0.5 });
    P.mode(MODE.PAINT);
    yield;
    boulder(P, bigRock(env));
    boulder(P, { x: -0.36, y: 0.07, w: 0.15, h: 0.09, seed: 5, cracks: 2, lichen: 4, cap: 0.2, grain: 1200, icicles: 4, grass: 12, joints: 1, streaks: 3 });
    boulder(P, { x: 0.06, y: 0.218, w: 0.05, h: 0.028, seed: 7, cracks: 1, lichen: 1, d: 0.2, cap: 0.35, grain: 90, joints: 0, streaks: 0 });
    yield;
    snowWall(P, tx - s * 1.75, tx - s * 1.3, ty + s * 0.02, s);
    tent(P, tx, ty, s);
    stove(P, tx - s * 0.98, ty - s * 0.06, s * 0.1);
    skisAndPoles(P, tx - s * 1.25, ty - 0.004, s * 0.6);
    climber(P, tx - s * 0.66, ty - s * 0.03, s * 0.34);
    // Lantern light pooling on the snow at night.
    P.mode(MODE.GLOW);
    P.soft(tx - s * 0.16, ty - s * 0.06, s * 1.5, s * 0.32, { em: 0.28 });
    P.soft(tx - s * 0.16, ty - s * 0.03, s * 0.6, s * 0.13, { em: 0.45 });
    P.soft(tx, ty + s * 0.2, s * 1.3, s * 0.7, { em: 0.1 });
    P.mode(MODE.PAINT);
    yield;
    if (env.portrait) {
      spruce(P, env.x1 + 0.03, 0.06, 0.62, 0.15, 0.02, 113);
    } else {
      const sx = Math.max(0.7, env.x1 - 0.1);
      spruce(P, sx - 0.15, 0.18, 0.36, 0.1, 0.04, 111);
      spruce(P, sx, 0.05, 0.85, 0.2, 0.02, 113);
    }
    GLOW.lamps.push(tx - s * 0.32, ty + s * 0.18, s * 0.5, 0.02);
    GLOW.tent = [tx, ty, s];
  },
  animate(D, env, t, light) {
    if (GLOW.env !== env) return;
    const g = light.golden;
    const lamps = clamp(1 - light.day * 2.2);
    // Sunrise and sunset: the summits flare with alpenglow while the valley sinks into violet shade.
    if (g > 0.03 && lamps < 0.9) {
      const k = Math.min(1, g * 1.4);
      D.mode(MODE.GLOW);
      const st = AN.alp;
      st.nx = light.dawn ? -0.6 : 0.6;
      st.a = 0.5 * k;
      const ys = 0.5;
      const cols = GLOW.cols;
      for (let i = 0; i < cols.length; i += 4) {
        const x = cols[i];
        const ta = cols[i + 1];
        const tb = cols[i + 2];
        const lo = Math.min(ta, tb) - 0.0015;
        if (lo < ys + 0.015) continue;
        st.d = 0.075;
        st.c = ALPEN[Math.min(15, ((lo - ys) / 0.38) * 15) | 0];
        st.c2 = AN.black;
        D.dab(x + 0.004, (ys + lo) / 2, 0.0087, lo - ys, Math.PI, VEIL, st);
      }
      D.mode(MODE.PAINT);
      const v = AN.veil;
      v.a = 0.34 * k;
      D.dab(0, 0.15, env.W + 0.6, 0.32, 0, VEIL, v);
    }
    // After dark: halos round the lamps, the hut's window drawn down the black ice.
    if (lamps > 0.02) {
      D.mode(MODE.GLOW);
      const h = AN.halo;
      for (let i = 0; i < GLOW.lamps.length; i += 4) {
        h.d = GLOW.lamps[i + 3];
        h.a = 0.16 * lamps;
        const r = GLOW.lamps[i + 2];
        D.soft(GLOW.lamps[i], GLOW.lamps[i + 1], r, r, h);
      }
      if (GLOW.hut) {
        const [hx, , , , d] = GLOW.hut;
        h.d = d;
        h.a = 0.3 * lamps;
        D.soft(hx, FAR - 0.022, 0.006, 0.024, h);
        h.a = 0.14 * lamps;
        D.soft(hx, FAR - 0.03, 0.014, 0.036, h);
      }
      D.mode(MODE.PAINT);
    }
    // Steam off the mug and the pot.
    const sm = AN.smoke;
    for (const src of [GLOW.mug, GLOW.pot]) {
      if (!src) continue;
      sm.d = 0.02;
      for (let i = 0; i < 6; i++) {
        const a = (t * 0.11 + i / 6 + src[0] * 7) % 1;
        sm.a = 0.28 * (1 - a) * Math.min(1, a * 5);
        const r = 0.002 + a * 0.008;
        D.dab(src[0] + Math.sin(t * 1.3 + i * 2.1) * 0.003 * a + a * 0.008, src[1] + a * 0.04, r * 1.4, r * 2, Math.sin(t + i) * 0.4, SPR.PUFF, sm);
      }
    }
    // Smoke from the hut's chimney, leaning away on the wind.
    if (GLOW.hut) {
      const [hx, hy, hw, hh, d] = GLOW.hut;
      const cx = hx + hw * 0.29;
      const cy = hy + hh + 0.015;
      sm.d = d;
      for (let i = 0; i < 12; i++) {
        const a = (t * 0.045 + i / 12) % 1;
        sm.a = 0.32 * (1 - a) * Math.min(1, a * 6);
        const r = 0.003 + a * 0.016;
        D.dab(cx + a * 0.05 + Math.sin(t * 0.7 + i) * 0.002 * a, cy + a * 0.045, r * 2, r * 1.6, 0, SPR.PUFF, sm);
      }
    }
    // Alpine choughs wheeling by day.
    if (light.day > 0.35) {
      const b = AN.bird;
      for (let i = 0; i < 5; i++) {
        const w = 0.16 + i * 0.03;
        const ph = t * w + i * 1.9;
        const x = -0.3 + Math.cos(ph) * (0.09 + i * 0.015) + Math.sin(t * 0.05 + i) * 0.04;
        const y = 0.66 + Math.sin(ph) * 0.025 + i * 0.012;
        const flap = Math.sin(t * (7 + i) + i * 1.7);
        const s = 0.0075;
        const dir = Math.sin(ph) > 0 ? -1 : 1;
        D.dab(x, y, s * 0.55, s * 0.28, 0, SPR.DISC, b);
        D.dab(x - s * 0.45, y + flap * s * 0.15, s * 0.26, s, 1.57 - 0.3 + flap * 0.55, SPR.LEAF, b);
        D.dab(x + s * 0.45, y + flap * s * 0.15, s * 0.26, s, -1.57 + 0.3 - flap * 0.55, SPR.LEAF, b);
        D.dab(x + dir * s * 0.33, y + s * 0.02, s * 0.16, s * 0.08, 0, SPR.DISC, AN.bill);
      }
    }
  },
};
