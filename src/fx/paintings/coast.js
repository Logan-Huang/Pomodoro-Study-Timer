// Coast: a moonlit sea and its rocky shore. The viewer stands on the granite at the bottom left:
// stepped slabs split by joints into lit and shadowed planes, zoned the way a real shore is (wrack,
// barnacles, black lichen, orange lichen, grey lichen and sea pinks on top), surf foaming round
// their feet. Behind, a stratified headland runs out to sea under a turf cap: a striped lighthouse
// and a keeper's cottage, a fence, gorse and sheep on the slope, a sea cave, a thin waterfall, a
// seabird colony and sea stacks at its end. On the open sea to the right: a fishing boat at
// anchor, a red buoy, a sloop on the horizon and hazy islands; the moon by night and the setting
// sun at dusk lay their glitter paths down the right of the picture.

import { SPR, MODE, rgb, mixc, mul, lerp, clamp, smooth, n1, fbm1, fbm2 } from '../paint/kit.js';

const HOR = 0.31; // the sea's horizon (the waterline)
const HB = 0.297; // where the headland and its stacks stand in the sea
const TAU = Math.PI * 2;

/* ---------- brushes of our own ---------- */

const C0 = SPR.CUSTOM;
const S = { BEAM: C0, FOAM: C0 + 1, THREAD: C0 + 2, WING: C0 + 3, GRAN: C0 + 4, STRAT: C0 + 5, WRACK: C0 + 6, BARN: C0 + 7, GRASS: C0 + 8, POM: C0 + 9, SPRAY: C0 + 10, LICHEN: C0 + 11, STREAK: C0 + 12 };

const sprites = [
  // BEAM: a cone of light widening from its base and fading toward the tip.
  (g, T) => {
    for (let i = 0; i < 7; i++) {
      const w = 0.2 + i * 0.12;
      const gr = g.createLinearGradient(0, -1, 0, 1);
      gr.addColorStop(0, T(0.5, 0.2));
      gr.addColorStop(0.35, T(0.5, 0.11));
      gr.addColorStop(1, T(0.5, 0));
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(-0.03, -1);
      g.lineTo(-w, 1);
      g.lineTo(w, 1);
      g.lineTo(0.03, -1);
      g.closePath();
      g.fill();
    }
  },
  // FOAM: a lacy patch of foam, holes and all.
  (g, T, R) => {
    for (let i = 0; i < 44; i++) {
      const a = R() * TAU;
      const d = Math.sqrt(R()) * 0.62;
      g.fillStyle = T(0.5 + R() * 0.38, 0.5);
      g.beginPath();
      g.ellipse(Math.cos(a) * d * 1.35, Math.sin(a) * d * 0.7, 0.1 + R() * 0.2, 0.05 + R() * 0.12, (R() - 0.5) * 0.6, 0, TAU);
      g.fill();
    }
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 95; i++) {
      g.fillStyle = `rgba(0,0,0,${0.55 + R() * 0.45})`;
      g.beginPath();
      g.ellipse((R() * 2 - 1) * 0.95, (R() * 2 - 1) * 0.6, 0.025 + R() * 0.07, 0.018 + R() * 0.045, R() * 3, 0, TAU);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  },
  // THREAD: strands of foam drawn out across the water (they run along x).
  (g, T, R) => {
    g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      let y = (R() - 0.5) * 1.3;
      let x = -0.95 + R() * 0.3;
      g.strokeStyle = T(0.55 + R() * 0.35, 0.5 + R() * 0.4);
      g.lineWidth = 0.025 + R() * 0.035;
      g.beginPath();
      g.moveTo(x, y);
      while (x < 0.9) {
        x += 0.08 + R() * 0.12;
        y += (R() - 0.5) * 0.12;
        if (R() < 0.12) {
          g.stroke();
          g.beginPath();
          x += 0.05 + R() * 0.15;
          g.moveTo(x, y);
        } else g.lineTo(x, y);
      }
      g.stroke();
    }
  },
  // WING: a gull's wing from the shoulder (base) to the dark tip.
  (g, T) => {
    g.beginPath();
    g.moveTo(-0.3, -0.95);
    g.quadraticCurveTo(-0.6, 0.05, -0.08, 0.96);
    g.quadraticCurveTo(0.22, 0.25, 0.32, -0.95);
    g.closePath();
    g.fillStyle = T(0.6);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = T(0.08);
    g.fillRect(-1, 0.52, 2, 1);
    g.fillStyle = T(0.85, 0.6);
    g.fillRect(-1, -1, 0.72, 2);
    g.restore();
  },
  // GRAN: a patch of granite: feldspar, quartz and mica flecks in a soft-edged mass.
  (g, T, R) => {
    const gr = g.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    gr.addColorStop(0, T(0.5, 1));
    gr.addColorStop(0.62, T(0.5, 0.85));
    gr.addColorStop(1, T(0.5, 0));
    g.fillStyle = gr;
    g.fillRect(-1, -1, 2, 2);
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 340; i++) {
      const x = R() * 2 - 1;
      const y = R() * 2 - 1;
      const s = 0.025 + R() * 0.07;
      const v = R();
      g.fillStyle = T(v < 0.16 ? 0.1 : v < 0.45 ? 0.64 : v < 0.8 ? 0.42 : 0.88, 0.75);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + s, y + (R() - 0.5) * s);
      g.lineTo(x + s * (0.3 + R() * 0.5), y + s * (0.6 + R() * 0.5));
      g.closePath();
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  },
  // STRAT: bedded rock, thin layers of varied grey, soft at the edges.
  (g, T, R) => {
    let y = -1;
    while (y < 1) {
      const h = 0.04 + R() * 0.16;
      g.fillStyle = T(0.34 + R() * 0.32, 1);
      g.fillRect(-1, y, 2, h);
      g.fillStyle = T(0.16, 0.6);
      g.fillRect(-1, y, 2, 0.02);
      g.fillStyle = T(0.82, 0.4);
      g.fillRect(-1, y + 0.02, 2, 0.015);
      y += h;
    }
    for (let i = 0; i < 70; i++) {
      g.fillStyle = T(R() < 0.5 ? 0.2 : 0.8, 0.25);
      g.fillRect(R() * 2 - 1, R() * 2 - 1, 0.1 + R() * 0.4, 0.015 + R() * 0.02);
    }
    g.globalCompositeOperation = 'destination-in';
    const gx = g.createLinearGradient(-1, 0, 1, 0);
    gx.addColorStop(0, T(0, 0));
    gx.addColorStop(0.2, T(0, 1));
    gx.addColorStop(0.8, T(0, 1));
    gx.addColorStop(1, T(0, 0));
    g.fillStyle = gx;
    g.fillRect(-1, -1, 2, 2);
    const gy = g.createLinearGradient(0, -1, 0, 1);
    gy.addColorStop(0, T(0, 0));
    gy.addColorStop(0.2, T(0, 1));
    gy.addColorStop(0.8, T(0, 1));
    gy.addColorStop(1, T(0, 0));
    g.fillStyle = gy;
    g.fillRect(-1, -1, 2, 2);
    g.globalCompositeOperation = 'source-over';
  },
  // WRACK: a frond of bladder wrack: forked straps with air bladders, from its holdfast.
  (g, T, R) => {
    const frond = (x, y, a, len, w, lvl) => {
      const ex = x - Math.sin(a) * len;
      const ey = y + Math.cos(a) * len;
      g.strokeStyle = T(0.36 + R() * 0.22);
      g.lineWidth = w;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo((x + ex) / 2 + (R() - 0.5) * 0.15, (y + ey) / 2, ex, ey);
      g.stroke();
      if (R() < 0.75) {
        g.fillStyle = T(0.6);
        g.beginPath();
        g.ellipse((x + ex) / 2 + w * 0.5, (y + ey) / 2, w * 0.75, w * 1.15, 0, 0, TAU);
        g.fill();
      }
      if (lvl > 0) {
        frond(ex, ey, a - 0.3 - R() * 0.2, len * 0.8, w * 0.85, lvl - 1);
        frond(ex, ey, a + 0.3 + R() * 0.2, len * 0.8, w * 0.85, lvl - 1);
      }
    };
    frond(0, -0.98, (R() - 0.5) * 0.2, 0.46, 0.13, 3);
  },
  // BARN: a crust of barnacles: little volcanoes, pale rims round dark mouths.
  (g, T, R) => {
    for (let i = 0; i < 28; i++) {
      const a = R() * TAU;
      const d = Math.sqrt(R()) * 0.75;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d * 0.8;
      const r = 0.08 + R() * 0.12;
      g.fillStyle = T(0.35, 0.9);
      g.beginPath();
      g.ellipse(x, y - r * 0.18, r * 1.08, r * 0.95, 0, 0, TAU);
      g.fill();
      g.fillStyle = T(0.78 + R() * 0.16, 1);
      g.beginPath();
      g.ellipse(x, y, r, r * 0.85, 0, 0, TAU);
      g.fill();
      g.fillStyle = T(0.14, 1);
      g.beginPath();
      g.ellipse(x, y + r * 0.1, r * 0.34, r * 0.24, 0, 0, TAU);
      g.fill();
    }
  },
  // GRASS: a tuft of fine sea grass, long thin blades arching out.
  (g, T, R) => {
    g.lineCap = 'round';
    for (let i = 0; i < 20; i++) {
      const lean = (R() - 0.5) * 1.4;
      const len = 1.1 + R() * 0.8;
      const x0 = (R() - 0.5) * 0.25;
      g.strokeStyle = T(0.3 + R() * 0.42);
      g.lineWidth = 0.022 + R() * 0.022;
      g.beginPath();
      g.moveTo(x0, -0.98);
      g.quadraticCurveTo(x0 + lean * 0.3, -0.98 + len * 0.6, x0 + lean * 0.8, -0.98 + len * (0.92 - Math.abs(lean) * 0.22));
      g.stroke();
    }
  },
  // POM: a thrift flower head, a ball of tiny five-petalled florets lit from above.
  (g, T, R) => {
    for (let i = 0; i < 48; i++) {
      const a = R() * TAU;
      const d = Math.sqrt(R()) * 0.7;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      const v = 0.4 + (y + 0.7) * 0.18 + (R() - 0.5) * 0.15;
      const r = 0.09 + R() * 0.05;
      g.fillStyle = T(v);
      for (let k = 0; k < 5; k++) {
        const b = (k / 5) * TAU + a;
        g.beginPath();
        g.arc(x + Math.cos(b) * r * 0.8, y + Math.sin(b) * r * 0.8, r * 0.6, 0, TAU);
        g.fill();
      }
      g.fillStyle = T(v + 0.25);
      g.beginPath();
      g.arc(x, y, r * 0.3, 0, TAU);
      g.fill();
    }
  },
  // SPRAY: a burst of spray: fine drops over a soft mist, densest low down.
  (g, T, R) => {
    for (let i = 0; i < 14; i++) {
      const y = -0.8 + R() * 1.4;
      const x = (R() - 0.5) * (0.4 + (y + 1) * 0.5);
      const r = 0.15 + R() * 0.25;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, T(0.6, 0.35));
      gr.addColorStop(1, T(0.5, 0));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    for (let i = 0; i < 150; i++) {
      const y = -0.9 + Math.pow(R(), 0.7) * 1.8;
      const x = (R() - 0.5) * (0.3 + (y + 1) * 0.6);
      g.fillStyle = T(0.55 + R() * 0.3, 0.5 + R() * 0.5);
      g.beginPath();
      g.arc(x, y, 0.012 + R() * 0.03, 0, TAU);
      g.fill();
    }
  },
  // LICHEN: crusty rosettes of lobes with paler growing rims.
  (g, T, R) => {
    for (let k = 0; k < 3; k++) {
      const cx = (R() - 0.5) * 0.6;
      const cy = (R() - 0.5) * 0.5;
      const sz = 0.5 + R() * 0.5;
      for (let i = 0; i < 26; i++) {
        const a = R() * TAU;
        const d = (0.1 + R() * 0.42) * sz;
        g.fillStyle = T(0.36 + (d / sz) * 0.6, 0.85);
        g.beginPath();
        g.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, (0.06 + R() * 0.08) * sz, (0.05 + R() * 0.07) * sz, a, 0, TAU);
        g.fill();
      }
    }
  },
  // STREAK: a broken horizontal glint, for lights trembling on the water.
  (g, T, R) => {
    g.save();
    g.scale(1, 0.16);
    for (let i = 0; i < 7; i++) {
      const x = (R() - 0.5) * 1.2;
      const y = (R() - 0.5) * 3;
      const w = 0.15 + R() * 0.4;
      const gr = g.createRadialGradient(x, y, 0, x, y, w);
      gr.addColorStop(0, T(0.5, 0.9));
      gr.addColorStop(1, T(0.5, 0));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, w, 0, TAU);
      g.fill();
    }
    g.restore();
  },
];

/* ---------- colours (as they are in clear daylight) ---------- */

const K = (h) => rgb(h);
const GR = { top: K('#c4b3a0'), front: K('#ab988a'), side: K('#857a70'), dark: K('#2e2723'), wet: K('#4b433d'), pink: K('#c29282'), grey: K('#8f8b87'), pale: K('#dccfbf') };
const ZONE = { barn: K('#cbc4b4'), black: K('#2a2725'), orange: K('#e3982a'), yellow: K('#d8c050'), grey: K('#b2bb9f'), white: K('#e9e6dc'), alga: K('#76a23c') };
const WRACK = [K('#5b5226'), K('#6f6430'), K('#4a4220'), K('#80703a')];
const ROCK = { a: K('#b2a081'), b: K('#8f8270'), c: K('#c8b693'), d: K('#6e6455'), e: K('#a08a70'), lit: K('#dccaa6'), shade: K('#565466'), wet: K('#3f3a35'), rust: K('#a36a45') };
const TURF = { dark: K('#465f2e'), mid: K('#6c8a45'), light: K('#93a65c'), dry: K('#aaa36b'), earth: K('#5e4c33'), bracken: K('#9a7443'), heather: K('#86687f') };
const SEA = { slick: K('#a9cdd0'), dark: K('#1b5562'), shallow: K('#3fc4b4'), foam: K('#f4f6f3'), haze: K('#c0d4d6'), deep: K('#174a57') };
const PINK = [K('#f29bbd'), K('#e47fa8'), K('#f7b9d0'), K('#d86a97'), K('#fbd0df')];

/* ---------- layout (fixed world x; framing anchored to the screen edges) ---------- */

const LAYOUTS = new WeakMap();
function layout(env) {
  let L = LAYOUTS.get(env);
  if (L) return L;
  const port = env.W < 0.8;
  L = {
    port,
    hs: port ? 0.115 : 0, // the headland slides right on a phone so the lighthouse stays in view, beside the timer
    gs: port ? 0.6 : clamp((env.W - 0.35) / 1.43, 0.66, 1), // granite: horizontal scale
    gShift: port ? 0.33 : 0,
    rs: port ? 0.55 : clamp((env.W - 0.35) / 1.43, 0.7, 1),
    moonX: Math.min(0.5, env.x1 - 0.085),
    boatX: Math.min(0.43, env.x1 - 0.09),
    boatY: 0.218,
    buoyX: port ? 0.12 : 0.17,
    buoyY: port ? 0.15 : 0.135,
  };
  L.gx = (u) => env.x0 + (u - L.gShift) * L.gs;
  L.rx = (v) => env.x1 - v * L.rs;
  L.lhX = -0.305 + L.hs;
  L.cotX = -0.39 + L.hs;
  LAYOUTS.set(env, L);
  return L;
}

/* ---------- small helpers ---------- */

function hashish(n) {
  const s = Math.sin(n * 91.17 + 3.1) * 43758.5453;
  return s - Math.floor(s);
}

// Piecewise-linear profile through [[x, y], ...].
function pw(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      const a = pts[i - 1];
      const b = pts[i];
      const t = (x - a[0]) / (b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * (t * t * (3 - 2 * t) * 0.5 + t * 0.5);
    }
  }
  return pts[pts.length - 1][1];
}

// A point along a polyline, t 0..1 by index.
function onStrip(strip, t) {
  const k = clamp(t) * (strip.length - 1);
  const i = Math.min(strip.length - 2, Math.floor(k));
  const f = k - i;
  return [lerp(strip[i][0], strip[i + 1][0], f), lerp(strip[i][1], strip[i + 1][1], f)];
}

/* ---------- the sea's own marks: haze, slicks, wavelets, whitecaps ---------- */

function seaWash(P, env, L) {
  P.seed(11);
  const xa = env.x0 - 0.2;
  const xb = env.x1 + 0.2;
  // Air over the far water: the horizon melts into the sky.
  for (let x = xa; x < xb; x += 0.08) P.soft(x, HOR - 0.005, 0.2, 0.012, { c: SEA.haze, a: 0.5, d: 1 });
  for (let x = xa; x < xb; x += 0.1) P.soft(x, HOR - 0.028, 0.24, 0.03, { c: SEA.haze, a: 0.18, d: 0.95 });
  // Deeper water further out darkens; long wind slicks lie pale across it.
  for (let x = xa; x < xb; x += 0.12) P.soft(x, HOR - 0.07, 0.25, 0.05, { c: SEA.deep, a: 0.12, d: 0.5 });
  // Swell: rows of long, low waves coming in, closer together toward the horizon. Each row is a
  // broken line, its back catching the sky over a darker trough; wind draws foam along some crests.
  P.seed(14);
  const sw = { lit: 1 };
  const rows = 46;
  for (let k = 0; k < rows; k++) {
    const t = Math.pow((k + P.r(0.2, 0.8)) / rows, 1.55); // 0 at the horizon
    const y0 = HOR - 0.004 - t * 0.29;
    if (y0 < 0.005) continue;
    const amp = lerp(0.0004, 0.004, t);
    const fq = P.r(5, 11) / lerp(0.4, 1, t);
    const ph = P.r(0, TAU);
    const seg = lerp(0.012, 0.05, t);
    const th = lerp(0.0007, 0.0042, t);
    const dd = lerp(0.85, 0.12, t);
    const foamy = P.rnd() < 0.3;
    for (let x = xa; x < xb; x += seg * P.r(0.6, 1)) {
      const y = y0 + amp * Math.sin(x * fq + ph);
      const slope = amp * fq * Math.cos(x * fq + ph);
      const br = fbm1(x * lerp(9, 3, t) + k * 3.7, 2);
      if (br < 0.42) continue;
      const k2 = (br - 0.42) / 0.58;
      sw.d = dd;
      sw.c = SEA.deep;
      sw.a = (0.05 + 0.12 * k2) * lerp(0.7, 1, t);
      sw.ny = -0.3;
      P.dab(x, y - th * 0.9, th, seg * 1.3, Math.PI / 2 + Math.atan(slope), SPR.STROKE, sw);
      sw.c = mixc(SEA.slick, SEA.foam, 0.2);
      sw.a = (0.04 + 0.1 * k2) * lerp(0.6, 1, t);
      sw.ny = 0.9;
      P.dab(x, y + th * 0.4, th * 0.7, seg * 1.2, Math.PI / 2 + Math.atan(slope), SPR.KNIFE, sw);
      if (foamy && br > 0.6) {
        sw.c = SEA.foam;
        sw.a = P.r(0.25, 0.6) * lerp(0.6, 1, t);
        sw.ny = 0.6;
        P.dab(x + P.r(-0.3, 0.3) * seg, y + th * 0.6, th * 1.2, seg * P.r(0.3, 0.8), Math.PI / 2 + Math.atan(slope) + P.r(-0.05, 0.05), S.THREAD, sw);
      }
    }
  }
  // Wavelets: dark troughs and lit backs, small toward the horizon, broad in front.
  P.seed(13);
  const wv = { lit: 1 };
  for (let i = 0; i < 3200; i++) {
    const t = Math.pow(P.rnd(), 1.15);
    const y = HOR - 0.003 - t * 0.3;
    if (y < 0) continue;
    const x = P.r(xa, xb);
    const s = lerp(0.003, 0.03, t * t) * P.r(0.6, 1.4);
    const back = P.rnd() < 0.45;
    wv.c = back ? mixc(SEA.slick, SEA.foam, P.r(0, 0.4)) : SEA.deep;
    wv.a = back ? P.r(0.06, 0.16) : P.r(0.08, 0.2);
    wv.d = lerp(0.85, 0.08, t);
    wv.ny = back ? 0.85 : -0.2;
    P.dab(x, y, s * 0.28, s * P.r(1.6, 3), Math.PI / 2 + P.r(-0.08, 0.08), back ? SPR.KNIFE : SPR.STROKE, wv);
  }
  // Whitecaps on the breeze: short broken crests, smaller and paler with distance.
  P.seed(12);
  const wc = { c: SEA.foam, lit: 1, ny: 0.6 };
  for (let i = 0; i < 420; i++) {
    const t = Math.pow(P.rnd(), 1.3);
    const y = HOR - 0.006 - t * 0.24;
    const x = P.r(xa, xb);
    if (fbm2(x * 3.1, y * 22, 2) < 0.52) continue;
    const s = lerp(0.0035, 0.024, t) * P.r(0.6, 1.3);
    wc.a = P.r(0.3, 0.7);
    wc.d = lerp(0.8, 0.12, t);
    P.dab(x, y, s * 2.2, s * 0.42, P.r(-0.05, 0.05), S.FOAM, wc);
    if (P.rnd() < 0.6) P.dab(x - s * 1.6, y - s * 0.12, s * 0.22, s * 3.4, Math.PI / 2, S.THREAD, { ...wc, a: wc.a * 0.45 });
  }
}

/* ---------- far: islands and a sloop ---------- */

function islands(P, env, L) {
  const isl = [
    [0.27, 0.52, 0.026, 3.1, 0.88],
    [0.56, 0.64, 0.011, 7.7, 0.92],
    [-0.13, -0.03, 0.007, 5.2, 0.95],
  ];
  for (const [a, b, h, k, d] of isl) {
    const hf = (x) => {
      if (x <= a || x >= b) return HOR - 0.01;
      const t = (x - a) / (b - a);
      const shape = Math.pow(Math.sin(t * Math.PI), 0.6) * (0.75 + 0.35 * fbm1(x * 30 + k, 3)) * (1 - 0.3 * t);
      return HOR - 0.002 + h * shape;
    };
    P.ridge(hf, HOR - 0.002, { cb: '#71898c', ct: '#93a8a4', yb: HOR, yt: HOR + h, d, lit: 0.9, slope: 0.9 });
  }
  // A sloop, far out, white sail leaning to the breeze.
  const sx = 0.205;
  const st = { d: 0.66, lit: 1 };
  P.quad(sx - 0.009, HOR - 0.0015, sx + 0.008, HOR - 0.0015, sx - 0.007, HOR + 0.0012, { ...st, c: '#2d3a44' });
  P.tri(sx - 0.0005, HOR + 0.001, sx + 0.0075, HOR + 0.001, sx + 0.0005, HOR + 0.02, { ...st, c: '#f3efe6', nx: 0.4 });
  P.tri(sx - 0.007, HOR + 0.001, sx - 0.0015, HOR + 0.001, sx - 0.0012, HOR + 0.016, { ...st, c: '#e4ded2', nx: -0.4 });
}

/* ---------- the headland ---------- */

// Cliff edge and the crest of the slope behind it, in headland x (before the phone's shift).
const HL_T = [[-1.8, 0.51], [-1.1, 0.505], [-0.85, 0.49], [-0.68, 0.47], [-0.56, 0.448], [-0.47, 0.428], [-0.41, 0.414], [-0.37, 0.418], [-0.33, 0.421], [-0.27, 0.416], [-0.235, 0.405], [-0.205, 0.393], [-0.19, 0.383]];
const HL_R = [[-1.8, 0.56], [-1.15, 0.578], [-0.92, 0.588], [-0.8, 0.574], [-0.67, 0.536], [-0.56, 0.492], [-0.48, 0.462], [-0.42, 0.447], [-0.36, 0.442], [-0.3, 0.433], [-0.24, 0.414], [-0.205, 0.396], [-0.19, 0.383]];
const HL_END = [[-0.19, 0.383], [-0.1865, 0.374], [-0.1845, 0.356], [-0.179, 0.351], [-0.1765, 0.333], [-0.1705, 0.326], [-0.1675, 0.305], [-0.166, 0.292]];

// Buttresses: [left gully, prow, right gully, prow slant, how far it juts].
const BT = (() => {
  const out = [];
  let x = -1.85;
  let i = 0;
  while (x < -0.19) {
    const big = hashish(i * 4.1 + 0.7) < 0.55;
    const w = big ? 0.07 + 0.09 * hashish(i * 3.7) : 0.03 + 0.035 * hashish(i * 3.7);
    let x1 = x + w;
    if (x1 > -0.225) x1 = -0.19;
    const deep = hashish(i * 8.3 + 5) < 0.42;
    out.push([x, x + (x1 - x) * (0.25 + 0.5 * hashish(i * 5.1 + 1)), x1, (hashish(i * 2.3 + 4) - 0.5) * 0.9, 0.35 + 0.65 * hashish(i * 6.7 + 2), deep]);
    x = x1;
    i++;
  }
  out.push([-0.19, -0.19, -0.16, 0, 0.8, false]); // the seaward end, turned to the open sea
  return out;
})();
function btAt(u) {
  let lo = 0;
  let hi = BT.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (BT[m][2] < u) lo = m + 1;
    else hi = m;
  }
  return BT[lo];
}

// Rock beds: [base above HB, thickness, kind].
// Hard beds (kind > 0.45) jut out with lit lips and shadowed undersides; soft ones are recessed.
const STRATA = (() => {
  const out = [];
  let y = 0;
  let k = 0;
  while (y < 0.32) {
    const kind = hashish(k * 7.3 + 2);
    const h = kind > 0.45 ? 0.007 + 0.016 * hashish(k * 1.9 + 0.4) : 0.003 + 0.007 * hashish(k * 1.9 + 0.4);
    out.push([y, h, kind]);
    y += h;
    k++;
  }
  return out;
})();
const BEDC = [ROCK.a, ROCK.b, ROCK.c, ROCK.d, ROCK.e];
const bedCol = (i) => BEDC[Math.floor(STRATA[i][2] * 4.999)];
const bedY = (u, i) => HB + STRATA[i][0] + 0.034 * clamp((-0.19 - u) / 1.3) + 0.004 * (fbm1(u * 3.1 + 0.4, 2) - 0.5) + 0.0018 * (fbm1(u * 9 + i * 1.7, 2) - 0.5);

function headShape(L) {
  const hs = L.hs;
  const edge = (x) => {
    const u = x - hs;
    if (u > -0.19) return pw(HL_END, u);
    const b = btAt(u);
    const wv = Math.min(u - b[0], b[2] - u) / ((b[2] - b[0]) * 0.5 + 1e-6);
    const notch = 0.007 * b[4] * (1 - smooth(0, 0.6, wv));
    return pw(HL_T, u) - notch + 0.006 * (fbm1(u * 26 + 3, 3) - 0.5) + 0.002 * (n1(u * 170) - 0.5);
  };
  const ridge = (x) => {
    const u = x - hs;
    if (u > -0.19) return edge(x);
    return Math.max(edge(x) + 0.0015, pw(HL_R, u) + 0.006 * (fbm1(u * 9 + 8, 3) - 0.5) + 0.0012 * (n1(u * 230) - 0.5));
  };
  const surf = (x, f) => lerp(edge(x), ridge(x), f);
  return { edge, ridge, surf };
}
const dAt = (u) => lerp(0.2, 0.3, clamp((u + 0.9) / 0.72)); // nearer inland, farther at the point

// Which way the cliff faces at headland x (and height y): the buttress planes and their gullies.
function facet(u, y) {
  const b = btAt(u);
  const [g0, pr, g1, slant, jut] = b;
  const prow = pr + slant * (y - HB) * 0.6 + 0.004 * (hashish(Math.floor((y - HB) / 0.011) * 3.1 + pr * 40) - 0.5);
  const wv = clamp(Math.min(u - g0, g1 - u) / ((g1 - g0) * 0.5 + 1e-6));
  const recess = (1 - smooth(0, 0.3, wv)) * jut * (b[5] ? 1 : 0.35);
  if (g0 >= -0.19) return { nx: 0.65, recess: 0, side: 1, jut };
  const side = u < prow ? -1 : 1;
  return { nx: side * (0.45 + 0.4 * jut) * (1 - recess * 0.4), recess, side, jut };
}

function headland(P, env, L) {
  const { edge, ridge } = headShape(L);
  const hs = L.hs;
  const step = P.px * 2;
  const xa = -P.cullX - 0.01;
  const xb = -0.165 + hs;
  // 1. Under-layer: the cliff in its own mid tone, each column turned the way its facet faces.
  const st = { lit: 1, aa: false };
  for (let x = xa; x < xb; x += step) {
    const u = x - hs;
    const top = edge(x);
    if (top <= HB) continue;
    const f = facet(u, (top + HB) / 2);
    st.d = dAt(u);
    st.c = mixc(f.side < 0 ? ROCK.a : mixc(ROCK.d, ROCK.shade, 0.3), ROCK.shade, f.recess * 0.5);
    st.c2 = st.c;
    st.nx = f.nx;
    st.ny = 0.05;
    st.lit = 1 - f.recess * 0.5;
    P.rect(x, HB, x + step * 1.1, top, st);
    const rid = ridge(x);
    if (rid > top) {
      const k = clamp((rid - top) * 25);
      const c = mixc(TURF.mid, TURF.light, 0.25 + 0.4 * k);
      P.rect(x, top - P.px, x + step * 1.1, rid, { c: mixc(c, TURF.dark, 0.25), c2: c, d: st.d + 0.02, ny: 0.75, nx: -0.1, lit: 1, tr: 0.1, aa: false });
    }
  }
  // Soft anti-aliased crest along the skyline.
  for (let x = xa; x < xb; x += step) {
    const a = ridge(x);
    const b = ridge(x + step);
    const lo = Math.min(a, b) - P.px;
    const cst = { c: TURF.light, d: dAt(x - hs) + 0.02, ny: 0.7, lit: 1 };
    if (b >= a) P.tri(x + step, lo, x, lo, x + step, b, cst);
    else P.tri(x, lo, x + step, lo, x, a, cst);
  }
}

function cliffFace(P, env, L) {
  const { edge } = headShape(L);
  const hs = L.hs;
  const xa = -P.cullX - 0.01;
  const xb = -0.166 + hs;
  // 2. The beds, laid in with long horizontal strokes. A hard bed's lip juts into the light and its
  // underside is in shadow; the soft beds between are recessed and darker.
  P.seed(201);
  const st = { lit: 1, tone: 1 };
  for (let i = 0; i < STRATA.length; i++) {
    const h = STRATA[i][1];
    const hard = STRATA[i][2] > 0.45;
    const base = bedCol(i);
    let x = xa + P.r(0, 0.01);
    while (x < xb) {
      const u = x - hs;
      const y0 = bedY(u, i);
      const top = edge(x);
      const w = h * P.r(1.4, 2.6) + 0.005;
      const rows = Math.max(1, Math.round(h / 0.004));
      for (let r = 0; r < rows; r++) {
        const f = (r + 0.5) / rows; // 0 bottom .. 1 top of the bed
        const y = y0 + h * f;
        if (y + h / rows > top - 0.0015) break;
        const fc = facet(u, y);
        const hz = y - HB;
        let c = mixc(base, fc.side < 0 ? ROCK.lit : ROCK.shade, fc.side < 0 ? P.r(0.18, 0.38) : P.r(0.42, 0.6));
        if (!hard) c = mixc(c, ROCK.shade, 0.18);
        if (hz < 0.007) c = mixc(c, ROCK.wet, 0.8);
        else if (hz < 0.018 + 0.005 * n1(x * 40)) c = mixc(c, ZONE.orange, 0.32);
        c = mixc(c, ROCK.shade, fc.recess * 0.55);
        if (P.rnd() < 0.05) c = mixc(c, ROCK.rust, 0.5);
        st.c = c;
        st.c2 = mul(c, 1.05);
        st.d = dAt(u);
        st.nx = fc.nx + P.r(-0.1, 0.1);
        st.ny = hard ? lerp(-0.45, 0.55, f) : -0.15;
        st.lit = (1 - fc.recess * 0.5) * (hard ? 1 : 0.65);
        st.a = P.r(0.7, 0.95);
        P.dab(x + w * 0.5, y, (h / rows) * 1.5, w, Math.PI / 2 + P.r(-0.03, 0.03), P.pick([S.STRAT, SPR.STROKE, SPR.KNIFE, SPR.DRY]), st);
      }
      x += w * P.r(0.55, 0.85);
    }
  }
  // Ledges along the hard beds: a lit lip, a dark shadow under the overhang, broken here and there.
  P.seed(203);
  const ledge = { lit: 1, ny: 0.9 };
  const part = { lit: 0.25, ny: -0.6 };
  for (let i = 1; i < STRATA.length; i++) {
    if (STRATA[i - 1][2] <= 0.45 || STRATA[i - 1][1] < 0.012) continue;
    const yTop = (u) => bedY(u, i);
    let x = xa + P.r(0, 0.05);
    while (x < xb) {
      const x2 = Math.min(xb, x + P.r(0.02, 0.09));
      const y1 = yTop(x - hs);
      const y2 = yTop(x2 - hs);
      if (y1 < edge(x) - 0.004 && y2 < edge(x2) - 0.004) {
        const d = dAt(x - hs);
        part.d = d;
        part.c = mixc(ROCK.wet, ROCK.shade, P.r(0, 0.4));
        part.a = P.r(0.5, 0.85);
        P.line(x, y1 - P.px * 1.2, x2, y2 - P.px * 1.2, P.px * P.r(1.5, 3.5), part);
        ledge.d = d;
        ledge.c = mixc(ROCK.lit, GR.pale, P.r(0, 0.6));
        ledge.a = P.r(0.45, 0.85);
        P.line(x, y1 + P.px * 0.6, x2, y2 + P.px * 0.6, P.px * P.r(0.8, 1.6), ledge);
        // Thrift and grass find a hold on the ledges; dark stains run down from them.
        if (P.rnd() < 0.3) {
          for (let k = 0; k < 7; k++) {
            const gx = lerp(x, x2, P.rnd());
            const c = mixc(TURF.dark, TURF.light, P.rnd());
            P.sprout(gx, lerp(y1, y2, (gx - x) / (x2 - x + 1e-6)) + P.px, P.r(0.003, 0.006), P.r(0.003, 0.006), P.r(-0.4, 0.4), SPR.TUFT, { c: mul(c, 0.8), c2: c, d, tr: 0.4, lit: 1 });
          }
          if (P.rnd() < 0.4) P.dab(lerp(x, x2, 0.5), y1 + 0.004, 0.004, 0.004, 0, S.POM, { c: PINK[1], c2: PINK[2], d, lit: 1, tone: 0.6 });
        }
        if (P.rnd() < 0.4) {
          const sx = lerp(x, x2, P.rnd());
          const len = P.r(0.01, 0.04);
          P.dab(sx, y1 - len * 0.5, P.r(0.002, 0.005), len, P.r(-0.03, 0.03), SPR.DRY, { c: ROCK.wet, d, lit: 0.8, a: P.r(0.12, 0.3) });
        }
      }
      x = x2 + P.r(0.03, 0.14);
    }
  }
  // Fine grain over everything: chips of light and dark along the beds.
  P.seed(205);
  const gr = { tone: 1 };
  const n = Math.round(12000 * (xb - xa));
  for (let i = 0; i < n; i++) {
    const x = P.r(xa, xb);
    const top = edge(x);
    const y = P.r(HB, top);
    if (y > top - 0.002) continue;
    const u = x - hs;
    const f = facet(u, y);
    const lit = P.rnd() < 0.5;
    gr.d = dAt(u);
    gr.c = lit ? ROCK.lit : ROCK.shade;
    gr.a = P.r(0.12, 0.35);
    gr.nx = f.nx;
    gr.ny = lit ? 0.5 : -0.3;
    gr.lit = 1 - f.recess * 0.5;
    const s = P.r(0.003, 0.008);
    P.dab(x, y, s * 0.4, s * 2, Math.PI / 2 + P.r(-0.15, 0.15), P.pick([SPR.HATCH, SPR.KNIFE, SPR.SPECK2]), gr);
  }
  // Prows: a broken bright edge where a buttress turns from the light, stepping from bed to bed.
  P.seed(207);
  for (const [g0, pr, g1, slant, jut, deep] of BT) {
    const xp = pr + hs;
    if (g1 + hs < xa || g0 + hs > xb) continue;
    const d = dAt(pr);
    const topP = edge(xp);
    for (let i = 0; i < STRATA.length; i++) {
      const y0 = bedY(pr, i);
      const y1 = i + 1 < STRATA.length ? bedY(pr, i + 1) : topP;
      if (y0 > topP - 0.004) break;
      if (P.rnd() < 0.25) continue;
      const fy = (y0 + y1) / 2;
      const px = xp + slant * (fy - HB) * 0.6 + 0.004 * (hashish(Math.floor((fy - HB) / 0.011) * 3.1 + pr * 40) - 0.5);
      P.line(px - P.px, y0 + P.px, px - P.px, Math.min(y1, topP - 0.003) - P.px, P.px * P.r(1.2, 2.2) * (0.5 + jut), { c: ROCK.lit, d, a: 0.4 + jut * 0.35, nx: -0.4, ny: 0.2 });
    }
    // A deep gully: a dark cleft, wider toward the top where the weather gets at it, with green
    // in its shelter.
    if (deep && g0 < -0.19) {
      const xg = g0 + hs;
      const topG = edge(xg);
      const dg = dAt(g0);
      const cleft = { lit: 0.2, d: dg };
      for (let yy = HB + 0.001; yy < topG - 0.001; yy += 0.0022) {
        const f = (yy - HB) / (topG - HB);
        const ww = (0.002 + 0.008 * jut) * (0.5 + 0.9 * f) * (0.6 + 0.8 * n1(yy * 90 + g0 * 30));
        const wob = 0.004 * (n1(yy * 30 + g0 * 11) - 0.5);
        cleft.c = mixc(K('#2a2621'), ROCK.wet, P.r(0, 0.5));
        cleft.a = P.r(0.7, 0.95);
        P.dab(xg + wob, yy, ww, 0.0045, P.r(-0.15, 0.15), P.rnd() < 0.5 ? SPR.DAB2 : SPR.KNIFE, cleft);
        if (P.rnd() < 0.18 * jut) {
          const c = mixc(TURF.dark, TURF.mid, P.rnd());
          P.dab(xg + wob + P.r(-1, 1) * ww, yy, ww * 1.6, 0.004, P.r(0, TAU), SPR.SPRIG, { c, d: dg, lit: 0.6, tr: 0.3 });
        }
      }
    }
  }
  // Joints: uneven vertical fractures that cross a few beds at a time, offset where each bed meets
  // the next, with a lit lip on one side.
  P.seed(209);
  const fr = { lit: 0.3, c: K('#2f2924') };
  const frl = { c: ROCK.lit };
  const nf = Math.round(42 * (xb - xa));
  for (let k = 0; k < nf; k++) {
    let x = P.r(xa, xb - 0.005);
    const u0 = x - hs;
    let i = (P.rnd() * STRATA.length * 0.8) | 0;
    const span = 1 + ((P.rnd() * 4) | 0);
    const d = dAt(u0);
    fr.d = d;
    frl.d = d;
    fr.a = P.r(0.55, 0.9);
    frl.a = P.r(0.25, 0.5);
    const w = P.px * P.r(1.2, 2.6);
    for (let j = 0; j < span && i < STRATA.length - 1; j++, i++) {
      const y0 = bedY(x - hs, i);
      const y1 = bedY(x - hs, i + 1);
      if (y1 > edge(x) - 0.004) break;
      const lean = P.r(-0.0015, 0.0015);
      P.line(x, y0, x + lean, y1, w, fr);
      P.line(x - w, y0, x + lean - w, y1, w * 0.6, frl);
      x += lean + P.r(-0.004, 0.004);
    }
  }
  // Stains running down the face: rust from the iron in the beds, green where water seeps.
  P.seed(210);
  const sn = { lit: 1 };
  for (let k = 0; k < Math.round(60 * (xb - xa)); k++) {
    const x = P.r(xa, xb);
    const top = edge(x);
    const y0 = P.r(HB + 0.02, top - 0.004);
    const len = P.r(0.015, 0.06);
    sn.d = dAt(x - hs);
    sn.c = P.rnd() < 0.6 ? ROCK.rust : P.rnd() < 0.5 ? K('#5d6b3e') : ROCK.wet;
    sn.a = P.r(0.15, 0.35);
    P.dab(x, Math.max(HB + len * 0.5, y0 - len * 0.5), P.r(0.003, 0.008), len, P.r(-0.03, 0.03), SPR.DRY, sn);
  }
  // Turf caught on the wider ledges.
  P.seed(211);
  for (let i = 2; i < STRATA.length; i++) {
    if (STRATA[i - 1][2] <= 0.45) continue;
    let x = xa + P.r(0, 0.1);
    while (x < xb) {
      const len = P.r(0.01, 0.05);
      const x2 = Math.min(xb, x + len);
      if (P.rnd() < 0.3 && bedY(x2 - hs, i) < edge(x2) - 0.008) {
        const d = dAt(x - hs);
        for (let gx = x; gx < x2; gx += 0.0018) {
          const gy = bedY(gx - hs, i);
          const c = mixc(TURF.dark, TURF.light, P.rnd() * 0.8);
          P.sprout(gx, gy - 0.0006, P.r(0.003, 0.005), P.r(0.003, 0.006), P.r(-0.5, 0.5), P.rnd() < 0.7 ? SPR.TUFT : SPR.SPRIG, { c: mul(c, 0.85), c2: c, d, tr: 0.35, lit: 1, ny: 0.6 });
          if (P.rnd() < 0.06) P.dab(gx, gy + 0.003, 0.0035, 0.0035, 0, S.POM, { c: PINK[1], c2: PINK[2], d, lit: 1, tone: 0.6 });
        }
      }
      x = x2 + P.r(0.02, 0.09);
    }
  }
  // Shade in the gullies and under the turf lip.
  P.mode(MODE.LIGHT);
  for (const [g0, , , , jut, deep] of BT) {
    const x = g0 + hs;
    if (!deep || x < xa || x > xb || g0 >= -0.19) continue;
    const top = edge(x);
    P.soft(x, (top + HB) / 2, 0.006 + 0.008 * jut, (top - HB) * 0.6, { lit: 0.25, a: 0.45 + 0.3 * jut });
  }
  for (let x = xa; x < xb; x += 0.008) P.soft(x, edge(x) - 0.005, 0.012, 0.0055, { lit: 0.3, a: 0.6 });
  P.mode(MODE.PAINT);
}

function turf(P, env, L) {
  const { edge, ridge } = headShape(L);
  const hs = L.hs;
  const xa = -P.cullX - 0.01;
  const xb = -0.166 + hs;
  P.seed(221);
  // Patchwork of greens, drier on the crowns, a darker lip at the cliff edge.
  const st = { lit: 1, ny: 0.75, tr: 0.2 };
  const n = Math.round(5200 * (xb - xa));
  for (let i = 0; i < n; i++) {
    const x = P.r(xa, xb);
    const top = edge(x);
    const rid = ridge(x);
    if (rid - top < 0.003) continue;
    const f = P.rnd();
    const y = lerp(top + 0.0015, rid - 0.001, f);
    const u = x - hs;
    const p = fbm2(u * 9, y * 30, 3);
    let c = mixc(TURF.mid, p > 0.55 ? TURF.light : TURF.dark, Math.abs(p - 0.5) * 1.6);
    if (p > 0.66) c = mixc(c, TURF.dry, 0.55);
    const q = fbm2(u * 14 + 40, y * 40, 3);
    if (q > 0.64) c = mixc(c, TURF.bracken, clamp((q - 0.64) * 6));
    else if (q < 0.3) c = mixc(c, TURF.heather, clamp((0.3 - q) * 5) * 0.8);
    st.c = mul(c, 0.9);
    st.c2 = c;
    st.d = dAt(u) + 0.02;
    st.a = P.r(0.5, 0.9);
    const s = P.r(0.003, 0.007);
    P.dab(x, y, s * 1.4, s, P.r(-0.3, 0.3), P.pick([SPR.DAB2, SPR.TUFT, SPR.SPECK, SPR.DAB]), st);
  }
  // A dry-stone wall climbing the slope, and the earthy lip where the turf breaks off.
  P.seed(223);
  const wallU = -0.62;
  for (let f = 0; f <= 1; f += 0.025) {
    const x = wallU + hs - f * 0.05;
    const y = lerp(edge(x), ridge(x), f);
    P.dab(x, y + 0.002, 0.004, 0.003, P.r(-0.3, 0.3), SPR.ROCK, { c: '#a9a291', d: dAt(wallU) + 0.02, lit: 1, tone: 0.7 });
  }
  for (let x = xa; x < xb - 0.004; x += P.r(0.0015, 0.0035)) {
    const top = edge(x);
    const u = x - hs;
    const d = dAt(u);
    P.dab(x, top - 0.0014, P.r(0.004, 0.008), P.r(0.0022, 0.0038), P.r(-0.2, 0.2), SPR.DAB2, { c: mixc(TURF.earth, TURF.dark, P.r(0, 0.6)), d, lit: 0.7, ny: -0.2 });
    const c = mixc(TURF.dark, TURF.light, P.rnd());
    P.sprout(x, top + 0.001, P.r(0.003, 0.006), P.r(0.004, 0.011), Math.PI + P.r(-0.6, 0.6), P.rnd() < 0.6 ? SPR.TUFT : SPR.BLADE, { c: mul(c, 0.8), c2: c, d, tr: 0.4, lit: 0.9 });
  }
  // Tussocks breaking the skyline.
  for (let x = xa; x < xb - 0.004; x += P.r(0.002, 0.005)) {
    const top = ridge(x);
    const d = dAt(x - hs) + 0.02;
    const c = mixc(TURF.mid, TURF.dry, P.rnd() * 0.7);
    P.sprout(x, top - 0.001, P.r(0.004, 0.008), P.r(0.004, 0.009), P.r(-0.4, 0.4), P.rnd() < 0.7 ? SPR.TUFT : S.GRASS, { c: mul(c, 0.8), c2: c, d, tr: 0.5, lit: 1, ny: 0.5 });
  }
}

/* ---------- on the headland: lighthouse, cottage, fence, gorse, sheep ---------- */

function onHeadland(P, env, L) {
  const { surf } = headShape(L);
  const hs = L.hs;
  // Gorse: dark spiny mounds starred with yellow, mostly on the steeper ground.
  P.seed(301);
  for (let i = 0; i < 30; i++) {
    const x = hs + P.r(-1.2, -0.45);
    const y = surf(x, P.r(0.12, 0.9));
    const d = dAt(x - hs) + 0.02;
    const r = P.r(0.006, 0.014);
    P.clump(x, y + r * 0.4, r * 1.3, r * 0.72, { n: 34, spr: [SPR.NEEDLE2, SPR.SPRIG, SPR.DAB2], size: [r * 0.4, r * 0.7], dark: '#2c4321', mid: '#45662b', light: '#6c8b3a', d, tr: 0.25, lit: 0.5 });
    for (let k = 0; k < 16; k++) P.dab(x + P.r(-1, 1) * r * 1.1, y + r * 0.4 + P.r(-0.5, 0.9) * r * 0.7, r * 0.17, r * 0.17, 0, SPR.SPECK2, { c: P.rnd() < 0.7 ? '#f4c430' : '#ffe27a', d, lit: 1, a: 0.9 });
  }
  // Post-and-wire fence along the cliff top.
  P.seed(303);
  const posts = [];
  for (let x = hs - 1.3; x < L.lhX - 0.03; x += P.r(0.011, 0.016)) posts.push([x, surf(x, 0.3 + 0.08 * Math.sin(x * 9))]);
  for (const [x, y] of posts) P.line(x, y - 0.001, x + P.r(-0.0009, 0.0009), y + 0.0075, P.px * 2.2, { c: '#5a4a38', d: dAt(x - hs) + 0.01, lit: 0.9 });
  for (const h of [0.0035, 0.0065]) {
    for (let i = 0; i + 1 < posts.length; i++) {
      const [ax, ay] = posts[i];
      const [bx, by] = posts[i + 1];
      P.line(ax, ay + h, bx, by + h - 0.0004, P.px * 0.8, { c: '#4a4a48', d: dAt(ax - hs) + 0.01, lit: 0.9, a: 0.7 });
    }
  }
  // Sheep grazing: woolly backs, dark faces.
  P.seed(305);
  for (const sx of [-0.76, -0.715, -0.64, -0.595, -0.53, -0.505]) {
    const x = sx + hs + P.r(-0.01, 0.01);
    const y = surf(x, P.r(0.4, 0.88));
    const s = 0.0055;
    const d = dAt(sx) + 0.02;
    const face = P.rnd() < 0.5 ? -1 : 1;
    P.line(x - s * 0.5, y + s * 0.2, x - s * 0.5, y - s * 0.25, P.px * 1.3, { c: '#2a2523', d });
    P.line(x + s * 0.45, y + s * 0.2, x + s * 0.45, y - s * 0.25, P.px * 1.3, { c: '#2a2523', d });
    P.disc(x, y + s * 0.6, s, s * 0.62, { c: '#ebe5d9', c2: '#d9d2c4', radial: true, d, lit: 1, ny: 0.3 });
    P.dab(x - s * 0.1, y + s * 0.85, s * 1.3, s * 0.65, 0, SPR.PUFF, { c: '#fbf8f0', d, lit: 1, ny: 0.8, a: 0.85 });
    P.disc(x + face * s * 1.05, y + s * 0.5 - (P.rnd() < 0.5 ? s * 0.45 : 0), s * 0.36, s * 0.28, { c: '#2a2523', d, lit: 1 });
  }
  // A worn path from the cottage along the slope.
  P.seed(307);
  for (let i = 0; i < 220; i++) {
    const t = P.rnd();
    const x = lerp(L.cotX - 0.02, hs - 0.78, t) + Math.sin(t * 9) * 0.01;
    const y = surf(x, lerp(0.35, 0.75, t)) + P.r(-0.001, 0.001);
    P.dab(x, y, P.r(0.003, 0.006), P.r(0.0012, 0.002), P.r(-0.2, 0.2), SPR.DAB2, { c: mixc('#bba57e', '#9f8b66', P.rnd()), d: dAt(x - hs) + 0.02, lit: 1, ny: 0.8, a: 0.7 });
  }
  cottage(P, L, surf);
  lighthouse(P, L, surf);
}

function cottage(P, L, surf) {
  const x = L.cotX;
  const y = surf(x, 0.55) - 0.002;
  const d = dAt(x - L.hs) + 0.01;
  const w = 0.042;
  const h = 0.0155;
  const gw = 0.012; // gable end, turned to the left
  const rh = 0.011; // roof rise
  const wall = { d, lit: 1 };
  const slate = '#4f565f';
  // An outbuilding beyond the house: a low store with a red door and its own slate roof.
  const ox = x + w + 0.005;
  const ow = 0.015;
  const oh = 0.0085;
  P.rect(ox, y - 0.0005, ox + ow, y + oh, { ...wall, c: '#ddd5c6', c2: '#e8e1d3' });
  P.quad(ox - 0.0012, y + oh - 0.0004, ox + ow + 0.0012, y + oh - 0.0004, ox - 0.0012, y + oh + 0.0045, { d, c: slate, c2: '#6a727c', ny: 0.5, lit: 1 });
  P.rect(ox + ow * 0.38, y - 0.0005, ox + ow * 0.38 + 0.0036, y + 0.0062, { d, c: '#a1352a', lit: 1 });
  P.rect(ox + ow * 0.75, y + 0.0035, ox + ow * 0.75 + 0.0022, y + 0.0058, { d, c: '#ffd88a', em: 0.8, lit: 0.2 });
  // Gable end and its window.
  P.quad(x - gw, y + 0.001, x, y, x - gw, y + h + 0.001, { ...wall, c: '#d7cfc0', nx: -0.7 });
  P.tri(x - gw, y + h + 0.001, x, y + h, x - gw * 0.5, y + h + rh, { ...wall, c: '#d7cfc0', c2: '#cfc7b8', nx: -0.7 });
  P.rect(x - gw * 0.65, y + 0.006, x - gw * 0.65 + 0.0034, y + 0.0108, { d, c: '#ffd88a', em: 1, lit: 0.2 });
  P.rect(x - gw * 0.65 - 0.0004, y + 0.0058, x - gw * 0.65 + 0.0038, y + 0.0062, { d, c: '#f6f3ec', lit: 1 });
  // The long front wall, whitewashed, weathered at the foot.
  P.rect(x, y, x + w, y + h, { ...wall, c: '#e8e1d4', c2: '#f3eee4' });
  for (let i = 0; i < 18; i++) P.dab(x + P.r(0, w), y + P.r(0.001, 0.006), P.px * P.r(2, 4), P.r(0.002, 0.006), 0, SPR.DRY, { d, c: '#a99f8e', lit: 1, a: P.r(0.15, 0.35) });
  P.rect(x, y, x + w, y + 0.0012, { d, c: '#8f877a', lit: 1 });
  // Door with a lintel; sash windows that burn after dark.
  P.rect(x + w * 0.42, y, x + w * 0.42 + 0.0042, y + 0.0095, { d, c: '#2e4c5c', lit: 1 });
  P.rect(x + w * 0.42 - 0.0005, y + 0.0095, x + w * 0.42 + 0.0047, y + 0.0108, { d, c: '#cfc7b8', lit: 1 });
  for (const f of [0.12, 0.26, 0.62, 0.78]) {
    const wx = x + w * f;
    P.rect(wx - 0.0004, y + 0.0047, wx + 0.0049, y + 0.0113, { d, c: '#f8f5ee', lit: 1 });
    P.rect(wx, y + 0.0051, wx + 0.0045, y + 0.0109, { d, c: '#ffd88a', em: 1, lit: 0.2 });
    P.line(wx + 0.00225, y + 0.0051, wx + 0.00225, y + 0.0109, P.px * 0.9, { d, c: '#f8f5ee', a: 0.9 });
    P.line(wx, y + 0.008, wx + 0.0045, y + 0.008, P.px * 0.9, { d, c: '#f8f5ee', a: 0.9 });
    P.rect(wx - 0.0006, y + 0.0043, wx + 0.0051, y + 0.0049, { d, c: '#bdb4a4', lit: 1 });
  }
  // The slate roof: coursed, a ridge capping along the top, a verge at the gable.
  const r0 = [x - 0.001, y + h - 0.0005];
  const r1 = [x + w + 0.003, y + h - 0.0005];
  const r2 = [x - gw * 0.5, y + h + rh];
  P.quad(r0[0], r0[1], r1[0], r1[1], r2[0], r2[1], { d, c: slate, c2: '#69717c', ny: 0.55, lit: 1 });
  for (let k = 1; k < 7; k++) {
    const t = k / 7;
    P.line(lerp(r0[0], r2[0], t), lerp(r0[1], r2[1], t), lerp(r1[0], r1[0] + (r2[0] - r0[0]), t), lerp(r1[1], r2[1], t), P.px * 0.8, { d, c: '#3a4047', a: 0.55 });
  }
  for (let k = 0; k < 40; k++) {
    const t = P.rnd();
    const v = P.rnd();
    P.dab(lerp(lerp(r0[0], r1[0], t), lerp(r2[0], r2[0] + w + 0.004, t), v), lerp(r0[1], r2[1], v), 0.002, 0.0009, 0, SPR.RECT, { d, c: P.rnd() < 0.5 ? '#5e6670' : '#444a52', lit: 1, ny: 0.55, a: 0.7 });
  }
  P.line(r2[0], r2[1], r2[0] + w + 0.004, r2[1], P.px * 2.2, { d, c: '#8b8f93', lit: 1, ny: 0.8 });
  P.line(x - gw, y + h + 0.001, r2[0], r2[1], P.px * 1.6, { d, c: '#3c4249', lit: 1 });
  P.line(x, y + h, r2[0], r2[1], P.px * 1.4, { d, c: '#3c4249', lit: 1, a: 0.8 });
  // Chimney stacks at each end, each with a pair of pots.
  for (const [cxs, top] of [[r2[0] + 0.0012, r2[1] + 0.006], [r2[0] + w + 0.0015, r2[1] + 0.006]]) {
    P.rect(cxs - 0.0024, r2[1] - 0.003, cxs + 0.0024, top, { d, c: '#cfc6b6', c2: '#ddd5c6', lit: 1, nx: -0.3 });
    P.rect(cxs - 0.0029, top - 0.0008, cxs + 0.0029, top + 0.0004, { d, c: '#8d8578', lit: 1 });
    for (const px of [-0.0012, 0.0012]) P.rect(cxs + px - 0.0007, top + 0.0004, cxs + px + 0.0007, top + 0.0028, { d, c: '#b5643c', c2: '#c87a4e', lit: 1 });
  }
  // Lamplight from the windows on the yard.
  P.mode(MODE.GLOW);
  P.soft(x + w * 0.45, y + 0.003, w * 0.7, 0.008, { em: 0.4, a: 0.8 });
  P.mode(MODE.PAINT);
  // A dry-stone wall round the yard, and a washing line.
  for (let i = 0; i < 70; i++) {
    const t = i / 69;
    P.dab(lerp(x - 0.026, x + w + 0.024, t), y - 0.0028 + P.r(-0.0006, 0.0006), P.r(0.0022, 0.0034), P.r(0.0018, 0.0026), P.r(-0.3, 0.3), SPR.ROCK, { c: P.pick(['#a9a08e', '#8f8778', '#bdb3a0']), d, lit: 1, tone: 0.7, ny: 0.4 });
  }
  const lx0 = x - 0.024;
  const lx1 = x - 0.014;
  P.line(lx0, y - 0.002, lx0, y + 0.007, P.px, { d, c: '#5a4a38' });
  P.line(lx1, y - 0.002, lx1, y + 0.007, P.px, { d, c: '#5a4a38' });
  P.line(lx0, y + 0.0068, lx1, y + 0.0066, P.px * 0.7, { d, c: '#6a6a66', a: 0.8 });
  for (const [f, col] of [[0.2, '#f4f1ea'], [0.45, '#d65c4c'], [0.7, '#f4f1ea'], [0.88, '#7c9bc4']]) P.rect(lerp(lx0, lx1, f) - 0.0007, y + 0.0045, lerp(lx0, lx1, f) + 0.0007, y + 0.0066, { d, c: col, lit: 1, tr: 0.4 });
}

function lighthouse(P, L, surf) {
  const x = L.lhX;
  const y0 = surf(x, 0.5) - 0.003;
  const d = dAt(x - L.hs);
  const H = 0.098;
  const w0 = 0.0125; // half widths at the foot and the top
  const w1 = 0.0085;
  const NS = 10;
  // A stone plinth and steps.
  P.rect(x - w0 - 0.003, y0 - 0.002, x + w0 + 0.003, y0 + 0.004, { d, c: '#b9b2a6', c2: '#cfc8bb', lit: 1, nx: -0.2 });
  P.rect(x - w0 - 0.0035, y0 + 0.0035, x + w0 + 0.0035, y0 + 0.0048, { d, c: '#8e877c', lit: 1, ny: 0.6 });
  // The tower: banded, each band drawn as a curve of narrow strips turning from the light.
  const band = (ya, yb, col) => {
    const ha = lerp(w0, w1, (ya - y0) / H);
    const hb = lerp(w0, w1, (yb - y0) / H);
    for (let j = 0; j < NS; j++) {
      const a0 = -Math.PI / 2 + (Math.PI * j) / NS;
      const a1 = -Math.PI / 2 + (Math.PI * (j + 1)) / NS;
      const am = (a0 + a1) / 2;
      const s0 = Math.sin(a0);
      const s1 = Math.sin(a1);
      const arc = 0.0007 * Math.cos(am); // rings above the eye bow upward at the front
      const c = mul(col, 0.8 + 0.2 * Math.cos(am));
      P.quad(x + s0 * ha, ya + arc, x + s1 * ha + 0.00005, ya + arc, x + s0 * hb, yb + arc, { c, d, nx: Math.sin(am) * 0.92, ny: 0.05, lit: 1, aa: j > 0 && j < NS - 1 ? false : undefined });
    }
  };
  const nb = 7;
  for (let i = 0; i < nb; i++) band(y0 + 0.0048 + ((H - 0.0048) * i) / nb, y0 + 0.0048 + ((H - 0.0048) * (i + 1)) / nb + 0.0004, rgb(i % 2 ? '#c63d33' : '#f3efe7'));
  // An arched door in a stone surround; small windows climbing the stair.
  P.rect(x - 0.0034, y0 + 0.0048, x + 0.0034, y0 + 0.0148, { d, c: '#cfc8bb', lit: 1 });
  P.rect(x - 0.0024, y0 + 0.0048, x + 0.0024, y0 + 0.0125, { d, c: '#2f4a3e', lit: 1 });
  P.disc(x, y0 + 0.0125, 0.0024, 0.0016, { d, c: '#2f4a3e', lit: 1 });
  for (const [fy, fx] of [[0.36, -0.25], [0.56, 0.2], [0.76, -0.12]]) {
    const wy = y0 + H * fy;
    const wx = x + fx * lerp(w0, w1, fy) * 2;
    P.rect(wx - 0.0017, wy - 0.0026, wx + 0.0017, wy + 0.0026, { d, c: '#f1ece3', lit: 1 });
    P.rect(wx - 0.0012, wy - 0.0021, wx + 0.0012, wy + 0.0021, { d, c: '#33414d', em: 0.35, lit: 0.6 });
  }
  // Corbels under the gallery, the gallery deck and its railing.
  const yg = y0 + H;
  const gw = w1 + 0.0034;
  P.rect(x - w1 - 0.0012, yg - 0.003, x + w1 + 0.0012, yg, { d, c: '#e7e2d8', lit: 1 });
  for (let k = -3; k <= 3; k++) P.line(x + (k / 3.5) * w1, yg - 0.003, x + (k / 3.5) * w1, yg, P.px * 1.2, { d, c: '#7d786f', a: 0.7 });
  P.rect(x - gw, yg, x + gw, yg + 0.0022, { d, c: '#2c2f33', c2: '#3a3e44', ny: 0.4, lit: 1 });
  for (let i = 0; i <= 12; i++) {
    const rx = x - gw + (i * gw * 2) / 12;
    P.line(rx, yg + 0.0022, rx, yg + 0.0066, P.px * 0.8, { d, c: '#2c2f33' });
  }
  P.line(x - gw, yg + 0.0066, x + gw, yg + 0.0066, P.px * 1.2, { d, c: '#2c2f33' });
  P.line(x - gw, yg + 0.0045, x + gw, yg + 0.0045, P.px * 0.7, { d, c: '#2c2f33', a: 0.7 });
  // The lantern: glazing with its bars crossing, the light within; a copper-green dome, a ball
  // ventilator and a vane.
  const ly0 = yg + 0.0022;
  const ly1 = yg + 0.0142;
  const lw = 0.006;
  P.rect(x - lw, ly0, x + lw, ly1, { d, c: '#fff3c8', c2: '#ffe9a6', em: 1, lit: 0.3 });
  for (const f of [-1, -0.5, 0, 0.5, 1]) P.line(x + f * lw, ly0, x + f * lw, ly1, P.px * 1.1, { d, c: '#30302e', a: 0.85 });
  P.line(x - lw, ly0, x + lw, ly1, P.px * 0.8, { d, c: '#30302e', a: 0.5 });
  P.line(x - lw, ly1, x + lw, ly0, P.px * 0.8, { d, c: '#30302e', a: 0.5 });
  P.rect(x - lw - 0.0006, ly1 - 0.0004, x + lw + 0.0006, ly1 + 0.0009, { d, c: '#2b2e31' });
  P.disc(x, ly1 + 0.0009, lw + 0.0006, 0.0052, { d, c: '#3d5a52', c2: '#5c8277', ny: 0.6, lit: 1 });
  P.disc(x, ly1 + 0.0066, 0.0013, 0.0013, { d, c: '#3d5a52', lit: 1, ny: 0.5 });
  P.line(x, ly1 + 0.0078, x, ly1 + 0.0125, P.px * 1.1, { d, c: '#2b2e31' });
  P.line(x - 0.002, ly1 + 0.0112, x + 0.0028, ly1 + 0.0112, P.px * 0.9, { d, c: '#2b2e31' });
  P.mode(MODE.GLOW);
  P.soft(x, yg + 0.006, 0.016, 0.014, { em: 0.6, a: 0.9 });
  P.mode(MODE.PAINT);
}

/* ---------- the headland's foot: cave, waterfall, colony, stacks, surf ---------- */

const STACKS = [
  [-0.148, 0.019, 0.357, 1],
  [-0.121, 0.012, 0.334, 0],
  [-0.1, 0.008, 0.318, 0],
  [-0.084, 0.006, 0.303, 0],
];

function headFoot(P, env, L) {
  const { edge } = headShape(L);
  const hs = L.hs;
  // Sea cave: a dark arch, a lit rim, the sea running into it.
  const cx = -0.465 + hs;
  const d = dAt(-0.465);
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI;
    pts.push([cx + Math.cos(a) * 0.016 * (1 + 0.1 * Math.sin(i * 2.1)), HB + Math.sin(a) * 0.032 * (1 + 0.08 * Math.cos(i * 1.7))]);
  }
  pts.push([cx - 0.016, HB - 0.001], [cx + 0.016, HB - 0.001]);
  P.poly(pts, { c: '#2a2826', d, lit: 0.1 });
  P.disc(cx + 0.002, HB + 0.009, 0.0095, 0.011, { c: '#141414', d, lit: 0 });
  P.seed(400);
  for (let i = 0; i < 18; i++) {
    const a = (i / 17) * Math.PI;
    P.dab(cx + Math.cos(a) * 0.017, HB + Math.sin(a) * 0.033, 0.003, 0.002, a, SPR.DAB2, { c: ROCK.lit, d, lit: 1, a: 0.7, nx: Math.cos(a) * 0.5, ny: Math.sin(a) * 0.5 });
  }
  // A thin waterfall where the little valley meets the cliff; a dark wet stain either side.
  const wx = -0.41 + hs;
  const wt = edge(wx) - 0.002;
  P.mode(MODE.GLAZE);
  P.soft(wx, (wt + HB) / 2, 0.006, (wt - HB) * 0.55, { c: ROCK.wet, a: 0.7 });
  P.mode(MODE.PAINT);
  P.seed(401);
  for (let y = wt; y > HB + 0.002; y -= 0.0018) {
    const wob = Math.sin(y * 300) * 0.0006 + (wt - y) * 0.02;
    P.dab(wx + wob, y, P.px * 2.6, 0.004, P.r(-0.05, 0.05), SPR.STROKE, { c: '#eef4f4', d, lit: 1, a: P.r(0.5, 0.9) });
  }
  P.dab(wx + (wt - HB) * 0.02, HB + 0.004, 0.012, 0.008, 0, SPR.PUFF, { c: '#f4f7f6', d, lit: 1, a: 0.8 });
  // The seabird colony: birds dotted along the ledges near the point, whitewash dripping below them.
  P.seed(403);
  for (let i = 1; i < STRATA.length; i++) {
    if (STRATA[i - 1][2] <= 0.45) continue;
    for (let k = 0; k < 14; k++) {
      const u = P.r(-0.3, -0.172);
      const x = u + hs;
      const y = bedY(u, i);
      if (y > edge(x) - 0.006 || fbm1(u * 45 + i * 2.7, 2) < 0.5) continue;
      const d = dAt(u);
      // A wash of white spilling over the ledge, in uneven drips.
      for (let m = 0; m < 3; m++) P.dab(x + P.r(-0.003, 0.003), y - P.r(0.003, 0.012), P.px * P.r(1.5, 4), P.r(0.004, 0.022), P.r(-0.05, 0.05), SPR.DRY, { c: '#ecebe4', d, lit: 1, a: P.r(0.25, 0.6) });
      P.line(x - 0.003, y + P.px * 0.5, x + 0.003, y + P.px * 0.5, P.px * 1.5, { c: '#f2f1ea', d, lit: 1, a: 0.7 });
      if (P.rnd() < 0.6) {
        const bx = x + P.r(-0.002, 0.002);
        P.disc(bx, y + 0.0011, 0.0007, 0.0012, { c: '#f4f4f0', d, lit: 1, ny: 0.3 });
        P.disc(bx + 0.0002, y + 0.0022, 0.00045, 0.00045, { c: '#26262a', d });
      }
    }
  }
  // Sea stacks off the point.
  P.seed(405);
  for (const [sx0, sw, top, turfCap] of STACKS) {
    const sx = sx0 + hs;
    const dd = 0.41;
    const nb = 14;
    const yAt = (i) => lerp(HB - 0.001, top, i / nb);
    const half = (i) => sw * 0.5 * (1 - 0.22 * (i / nb) + 0.1 * Math.sin(i * 1.3 + sx0 * 50));
    const mid = (i) => sx + sw * 0.08 * Math.sin(i * 0.7);
    for (let i = 0; i < nb; i++) {
      const tone = hashish(i * 3.3 + sx0 * 17);
      const c = i < 2 ? ROCK.wet : i < 3 ? mixc(ROCK.b, ZONE.orange, 0.3) : tone < 0.4 ? ROCK.a : tone < 0.7 ? ROCK.b : ROCK.c;
      P.quad(sx - half(i), yAt(i), mid(i), yAt(i), sx - half(i + 1), yAt(i + 1) + 0.0004, { c, d: dd, nx: -0.6, lit: 1 });
      P.quad(mid(i), yAt(i), sx + half(i), yAt(i), mid(i + 1), yAt(i + 1) + 0.0004, { c: mul(c, 0.88), d: dd, nx: 0.6, lit: 1 });
      P.line(sx - half(i), yAt(i), sx + half(i), yAt(i), P.px * 1.2, { c: ROCK.shade, d: dd, a: 0.6 });
      P.line(sx - half(i), yAt(i) + P.px * 1.5, mid(i), yAt(i) + P.px * 1.5, P.px, { c: ROCK.lit, d: dd, a: 0.5, ny: 0.8 });
    }
    P.disc(sx, top, sw * 0.36, 0.002, { c: ROCK.lit, d: dd, ny: 0.8 });
    if (turfCap) {
      P.disc(sx, top + 0.001, sw * 0.42, 0.0042, { c: TURF.mid, d: dd, ny: 0.8, lit: 1 });
      for (let k = 0; k < 18; k++) P.sprout(sx + P.r(-0.45, 0.45) * sw, top + 0.002, 0.003, 0.004, P.r(-0.6, 0.6), SPR.TUFT, { c: TURF.dark, c2: TURF.light, d: dd, tr: 0.4 });
    }
    for (let k = 0; k < Math.round(sw * 900); k++) {
      const by = lerp(HB + 0.008, top, P.r(0.2, 1));
      const bx = sx + P.r(-0.4, 0.4) * sw;
      P.dab(bx, by - 0.004, P.px * 2, P.r(0.004, 0.012), 0, SPR.DRY, { c: '#f1efe8', d: dd, lit: 1, a: P.r(0.3, 0.6) });
      P.disc(bx, by + 0.001, 0.001, 0.0014, { c: '#f8f8f6', d: dd, lit: 1 });
    }
  }
  // Fallen blocks and talus heaped at the cliff foot, lit on their tops, wet at the waterline.
  P.seed(406);
  for (let c = 0; c < 22; c++) {
    const u0 = P.r(-1.3, -0.18);
    const x0 = u0 + hs;
    if (x0 < -P.cullX - 0.03 || x0 > P.cullX) continue;
    const d = dAt(u0) + 0.01;
    const n = 4 + ((P.rnd() * 9) | 0);
    for (let k = 0; k < n; k++) {
      const s = P.r(0.003, 0.011) * (k < 2 ? 1.4 : 1);
      const x = x0 + P.r(-0.025, 0.025);
      const y = HB - 0.001 + s * 0.35 + P.r(0, 0.006) * (1 - k / n);
      const pts = [];
      const m = 5 + ((P.rnd() * 3) | 0);
      for (let j = 0; j < m; j++) {
        const a = (j / m) * TAU + P.r(-0.25, 0.25);
        pts.push([x + Math.cos(a) * s * P.r(0.8, 1.15), y + Math.sin(a) * s * 0.65 * P.r(0.8, 1.15)]);
      }
      const base = mixc(bedCol((P.rnd() * STRATA.length) | 0), ROCK.wet, P.r(0.1, 0.45));
      P.poly(pts, { c: mul(base, 0.8), d, lit: 0.9, nx: 0.3 });
      P.poly(pts.map(([px, py]) => [px - s * 0.12, py + s * 0.12]).filter((p, j) => j < m), { c: mixc(base, ROCK.lit, 0.25), d, lit: 1, ny: 0.6, nx: -0.2, a: 0.9 });
      P.line(x - s * 0.8, y - s * 0.35, x + s * 0.8, y - s * 0.42, P.px * 1.2, { c: ROCK.wet, d, a: 0.6 });
    }
  }
  // Surf along the foot of the cliff and round the stacks.
  P.seed(407);
  const xb = -0.08 + hs;
  for (let x = -P.cullX; x < xb; x += P.r(0.0015, 0.005)) {
    const u = x - hs;
    if (u > -0.166 && u < -0.158) continue;
    const near = u < -0.166 || STACKS.some(([s, w]) => Math.abs(u - s) < w * 0.7);
    if (!near && P.rnd() < 0.85) continue;
    const s = P.r(0.004, 0.012);
    P.dab(x, HB - 0.001 + P.r(-0.0015, 0.0025), s * 1.6, s * 0.5, P.r(-0.1, 0.1), P.rnd() < 0.5 ? S.FOAM : SPR.PUFF, { c: SEA.foam, d: 0.38, lit: 1, a: P.r(0.5, 0.9), ny: 0.5 });
  }
  for (let i = 0; i < 50; i++) {
    const x = P.r(-P.cullX, xb);
    P.dab(x, HB - P.r(0.002, 0.012), P.r(0.0015, 0.003), P.r(0.02, 0.07), Math.PI / 2, S.THREAD, { c: SEA.foam, d: 0.4, lit: 1, a: P.r(0.2, 0.5) });
  }
  // Sea mist low along the foot of the cliffs.
  P.mode(MODE.DEPTH);
  P.seed(409);
  for (let i = 0; i < 22; i++) {
    const x = P.r(-P.cullX, -0.1 + hs);
    P.soft(x, HB + P.r(0.0, 0.022), P.r(0.06, 0.16), P.r(0.008, 0.02), { d: P.r(0.6, 0.8), a: P.r(0.3, 0.6) });
  }
  P.mode(MODE.PAINT);
}

/* ---------- the buoy ---------- */

function buoy(P, L) {
  const x = L.buoyX;
  const y = L.buoyY;
  const d = 0.18;
  const s = 0.011;
  P.soft(x, y - s * 0.05, s * 1.6, s * 0.25, { c: '#1f4f55', d, a: 0.5 });
  P.quad(x - s * 0.45, y, x + s * 0.45, y, x - s * 0.38, y + s * 1.25, { c: '#c4352c', d, nx: 0, lit: 1 });
  P.quad(x - s * 0.45, y, x - s * 0.1, y, x - s * 0.38, y + s * 1.25, { c: '#d64a3a', d, nx: -0.7, lit: 1 });
  P.quad(x + s * 0.15, y, x + s * 0.45, y, x + s * 0.09, y + s * 1.25, { c: '#9a2620', d, nx: 0.7, lit: 1 });
  P.rect(x - s * 0.42, y + s * 0.5, x + s * 0.42, y + s * 0.62, { c: '#f2eee6', d, lit: 1 });
  P.rect(x - s * 0.06, y + s * 1.25, x + s * 0.06, y + s * 1.9, { c: '#2c2c2e', d });
  P.rect(x - s * 0.22, y + s * 1.9, x + s * 0.22, y + s * 2.2, { c: '#c4352c', d });
  P.disc(x, y + s * 2.35, s * 0.13, s * 0.13, { c: '#ffe6a0', d, em: 0.6 });
  P.seed(451);
  for (let i = 0; i < 10; i++) P.dab(x + P.r(-1, 1) * s * 0.9, y + P.r(-0.1, 0.1) * s, s * P.r(0.4, 0.8), s * 0.22, 0, S.FOAM, { c: SEA.foam, d, lit: 1, a: 0.8 });
}

/* ---------- granite: the near shore ---------- */

// [u0, u1, y0, y1, d, k (how far back the block runs), tilt, sea level here, zone height, roundness]
const LEFT = [
  // the high stack at the back, against the sky
  [-0.1, 0.19, 0.25, 0.47, 0.13, 0.16, 0.02, 0.2, 0.034, 0.5],
  [0.15, 0.31, 0.29, 0.415, 0.12, 0.16, -0.07, 0.2, 0.034, 0.58],
  [-0.1, 0.13, 0.15, 0.33, 0.1, 0.18, -0.03, 0.15, 0.04, 0.42],
  [0.1, 0.34, 0.16, 0.305, 0.1, 0.18, 0.05, 0.15, 0.04, 0.45],
  [0.3, 0.45, 0.15, 0.268, 0.09, 0.18, -0.06, 0.14, 0.042, 0.55],
  // the middle shelf
  [-0.1, 0.2, 0.05, 0.195, 0.065, 0.17, 0.02, -0.01, 0.054, 0.4],
  [0.17, 0.38, 0.065, 0.18, 0.06, 0.18, 0.06, 0.0, 0.055, 0.42],
  [0.35, 0.52, 0.07, 0.155, 0.055, 0.18, -0.03, 0.035, 0.056, 0.5],
  [0.48, 0.6, 0.08, 0.13, 0.055, 0.18, 0.05, 0.075, 0.056, 0.6],
  // the ledge at our feet
  [-0.1, 0.25, -0.08, 0.11, 0.02, 0.24, -0.02, -0.12, 0.07, 0.36],
  [0.22, 0.46, -0.07, 0.085, 0.02, 0.25, 0.03, -0.09, 0.07, 0.4],
  [0.43, 0.62, -0.06, 0.053, 0.02, 0.25, -0.04, -0.02, 0.07, 0.48],
  // boulders out in the water
  [0.8, 0.845, 0.115, 0.135, 0.1, 0.14, 0.05, 0.115, 0.05, 0.6],
  [0.62, 0.705, 0.085, 0.127, 0.07, 0.15, 0.1, 0.085, 0.055, 0.6],
  [0.665, 0.775, 0.012, 0.064, 0.03, 0.16, -0.08, 0.012, 0.065, 0.6],
];
const RIGHT = [
  [0.3, 0.335, 0.077, 0.09, 0.09, 0.14, 0.06, 0.077, 0.05, 0.6],
  [0.21, 0.305, 0.018, 0.06, 0.05, 0.16, 0.05, 0.018, 0.06, 0.55],
  [-0.08, 0.14, -0.05, 0.14, 0.03, 0.15, -0.03, -0.01, 0.065, 0.42],
  [0.1, 0.24, -0.06, 0.09, 0.025, 0.15, 0.04, -0.02, 0.068, 0.46],
];

// Tide pools: [block seed, along its top 0..1, back into it 0..1, size].
const POOLS = [
  [9, 0.7, 0.45, 0.13],
  [10, 0.4, 0.5, 0.2],
  [11, 0.52, 0.5, 0.24],
  [52, 0.45, 0.5, 0.2],
];

function placeBlocks(L, list, right) {
  const out = list.map((r, i) => {
    const [a, b, y0, y1, d, k, tilt, ys, zs, round] = r;
    const x0 = right ? L.rx(b) : L.gx(a);
    const x1 = right ? L.rx(a) : L.gx(b);
    return { x0, x1, y0, y1, d, k, tilt, ys, zs, round, seed: i + (right ? 50 : 0) };
  });
  // Does an earlier (farther) block stand behind this one's top? Then the crease there is in shade.
  out.forEach((b, i) => {
    const yb = b.y1 + (HOR - b.y1) * b.k;
    b.behind = out.slice(0, i).some((o) => Math.min(o.x1, b.x1) - Math.max(o.x0, b.x0) > (b.x1 - b.x0) * 0.3 && o.y0 < yb && o.y1 > yb);
  });
  return out;
}

// Granite colour for a height above the local sea (in zone heights) and a mottle 0..1: wet and
// weedy at the foot, a pale crust of barnacles, a band of black lichen, orange lichen, grey above.
const ORANGE_FLUSH = K('#d29a62');
function zoneTint(c, hz, m) {
  const h = hz + (m - 0.5) * 0.4;
  const wet = (1 - smooth(0.3, 0.62, h)) * 0.72;
  const barn = smooth(0.4, 0.6, h) * (1 - smooth(0.85, 1.05, h)) * 0.32;
  const black = smooth(0.92, 1.06, h) * (1 - smooth(1.25, 1.45, h)) * 0.5;
  const orange = smooth(1.3, 1.5, h) * (1 - smooth(1.9, 2.4, h)) * 0.22;
  const grey = smooth(2.1, 2.6, h) * 0.12;
  let r = c[0];
  let g = c[1];
  let bl = c[2];
  const mixIn = (t, k) => {
    r += (t[0] - r) * k;
    g += (t[1] - g) * k;
    bl += (t[2] - bl) * k;
  };
  if (wet > 0) mixIn(GR.wet, wet);
  if (barn > 0) mixIn(ZONE.barn, barn);
  if (black > 0) mixIn(ZONE.black, black);
  if (orange > 0) mixIn(ORANGE_FLUSH, orange);
  if (grey > 0) mixIn(ZONE.grey, grey);
  return [r, g, bl];
}

// Granite as cut stone. Each face of a block (front, top if we look down on it, the side toward the
// middle of the picture) is split by joints into cells: sparse upright joints and closer sheeting
// joints, cut recursively. Every cell is drawn as a flat face inside two rings of bevel planes,
// pulled back from its neighbours so the dark joint shows between them, with shade cast under each
// overhang. Then colour-only marks (MODE.GLAZE, which leaves the way the stone faces alone) give it
// grain, crystals, hairline cracks, lichens and the shore's bands.

const JOINT = K('#191513');
const FELD = [K('#f1e7d8'), K('#ead5c2'), K('#ddb39c'), K('#f6efe4')];
const QUARTZ = [K('#cfcdc8'), K('#b9b8b4'), K('#dcdcd6')];
const MICA = [K('#191614'), K('#2a2420')];
const MOTTLE = [K('#c49786'), K('#928d88'), K('#d9cbb8'), K('#7c7068'), K('#b9a48c')];
const ORANGES = [K('#f2a51e'), K('#e8861a'), K('#f6c23b'), K('#de7414')];
const CRUSTS = [K('#a8b597'), K('#c7ccb6'), K('#eeede5'), K('#d2d6c4'), K('#c7cf55')];

// The part of polygon `poly` where nx * x + ny * y <= c.
function clipHalf(poly, nx, ny, c) {
  const out = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const da = nx * a[0] + ny * a[1] - c;
    const db = nx * b[0] + ny * b[1] - c;
    if (da <= 0) out.push(a);
    if (da <= 0 !== db <= 0) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

// Split a face into blocks along joints: recursive cuts across whichever way the piece is too
// long, each a little slanted, so joints run on as long lines that end in T-junctions, the way a
// granite's joint sets do. Each block keeps the cuts that bound it (n.x <= c) and a lean of its own.
function jointCells(P, dom, cw, ch, gap) {
  const out = [];
  const rec = (poly, joints, depth) => {
    let x0 = 1e9;
    let x1 = -1e9;
    let y0 = 1e9;
    let y1 = -1e9;
    for (const p of poly) {
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      y0 = Math.min(y0, p[1]);
      y1 = Math.max(y1, p[1]);
    }
    const W = x1 - x0;
    const H = y1 - y0;
    if ((W < cw * 1.35 && H < ch * 1.35) || depth > 8 || (depth > 1 && P.rnd() < 0.12)) {
      out.push({ poly, joints, s: { tx: P.r(-0.22, 0.22), ty: P.r(-0.06, 0.2), tone: P.r(-0.1, 0.07), warm: P.rnd() } });
      return;
    }
    const across = W / cw > H / ch;
    const ang = (across ? P.r(-0.3, 0.3) : Math.PI / 2 + P.r(-0.18, 0.18));
    const nx = Math.cos(ang);
    const ny = Math.sin(ang);
    let mn = 1e9;
    let mx = -1e9;
    for (const p of poly) {
      const v = nx * p[0] + ny * p[1];
      mn = Math.min(mn, v);
      mx = Math.max(mx, v);
    }
    const c = lerp(mn, mx, P.r(0.22, 0.78));
    const g = gap * (P.rnd() < 0.25 ? P.r(0.25, 0.5) : P.r(0.7, 2));
    const A = clipHalf(poly, nx, ny, c - g / 2);
    const B = clipHalf(poly, -nx, -ny, -(c + g / 2));
    if (A.length >= 3) rec(A, [...joints, [nx, ny, c - g / 2]], depth + 1);
    if (B.length >= 3) rec(B, [...joints, [-nx, -ny, -(c + g / 2)]], depth + 1);
  };
  rec(dom, [], 0);
  return out;
}

// Insert points along a polygon's edges so a curved mapping bends them too.
function subdiv(poly, maxLen) {
  const out = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / maxLen));
    for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  }
  return out;
}

function boulder(P, b) {
  const seed = b.seed * 7.31 + 1.3;
  const cx = (b.x0 + b.x1) / 2;
  const hw = (b.x1 - b.x0) / 2;
  const hh = (b.y1 - b.y0) / 2;
  const ct = Math.cos(b.tilt);
  const sn = Math.sin(b.tilt);
  const z = lerp(1, 0.72, clamp(b.d / 0.12));
  const d = b.d;
  const e = b.round;
  const eb = Math.max(0.16, e * 0.45);
  const map = (u, v) => {
    const px = u * hw;
    const py = (v + 1) * hh;
    return [cx + px * ct - py * sn, b.y0 + px * sn + py * ct];
  };
  const rot = (nx, ny) => [nx * ct - ny * sn, nx * sn + ny * ct];
  const lumpAt = (a) => 1 + 0.08 * (n1(a * 2.1 + seed) - 0.5) + 0.035 * (n1(a * 7 + seed) - 0.5);
  const shape = (a, k) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const l = lumpAt(a) * k;
    return [Math.sign(c) * Math.pow(Math.abs(c), e) * l, Math.sign(s) * Math.pow(Math.abs(s), s > 0 ? e : eb) * l];
  };
  const N = 90;
  const pts = [];
  for (let i = 0; i < N; i++) {
    const [u, v] = shape((i / N) * TAU, 1);
    pts.push(map(u, v));
  }
  const inside = (u, v) => Math.pow(Math.abs(u), 2 / e) + Math.pow(Math.abs(v), 2 / (v > 0 ? e : eb)) < 0.9;
  const ks = b.k * 0.6; // the side runs back less far than the top
  const back = (p, t) => [p[0] - p[0] * b.k * t, p[1] + (HOR - p[1]) * b.k * t];
  const backS = (p, t) => [p[0] - p[0] * ks * t, p[1] + (HOR - p[1]) * ks * t];
  const idx = (a0, a1) => {
    const out = [];
    for (let i = Math.ceil((a0 / TAU) * N); i <= Math.floor((a1 / TAU) * N); i++) out.push(pts[((i % N) + N) % N]);
    return out;
  };
  const topStrip = idx(0.03 * Math.PI, 0.97 * Math.PI).reverse(); // left to right
  const sideRight = cx < 0;
  const sideStrip = sideRight ? idx(-0.47 * Math.PI, 0.45 * Math.PI) : idx(0.55 * Math.PI, 1.47 * Math.PI).reverse();
  const sideSign = sideRight ? 1 : -1;
  const zone = (y) => (y - b.ys) / b.zs;
  const topVisible = b.y1 < HOR - 0.006;
  const behind = !!b.behind;
  const topDepth = topVisible ? (HOR - b.y1) * b.k : 0;
  const sideDepth = Math.abs(cx) * ks;

  // The three faces: how a point (p, q) of each lands on the screen, and which way it faces.
  const cw = 0.12 + 0.08 * P.rnd();
  const frontDom = [];
  for (let i = 0; i < 40; i++) {
    const [u, v] = shape((i / 40) * TAU, 1.012);
    frontDom.push([(u + 1) * hw, (v + 1) * hh]);
  }
  const faces = [];
  faces.push({
    cw,
    ch: cw * P.r(0.32, 0.5),
    dom: frontDom,
    base: GR.front,
    lit: 1,
    b1: 0.0024 * z,
    b2: 0.0062 * z,
    toWorld: (p, q) => map(p / hw - 1, q / hh - 1),
    sub: 0,
    // A cell leans by where it sits on the block, so the block reads as a rounded mass of facets.
    lean: (p, q) => {
      const u = p / hw - 1;
      const v = q / hh - 1;
      return [u * 0.32 + Math.sign(u) * smooth(0.6, 1, Math.abs(u)) * 0.25, v * 0.22 + smooth(0.45, 1, v) * 0.35 - smooth(0.6, 1, -v) * 0.25];
    },
    normal: (s) => rot(s.tx + s.lx, s.ty + 0.04 + s.ly),
    bevel: (nx, ny, k, s) => rot(nx * k + (s.tx + s.lx) * (1 - k), ny * k + (s.ty + 0.04 + s.ly) * (1 - k) * 0.7),
    overhang: (nx, ny) => ny > 0.55,
  });
  if (topVisible) {
    faces.push({
      cw: cw * 1.15,
      ch: topDepth * P.r(0.6, 1.2),
      dom: [[0, 0], [hw * 2, 0], [hw * 2, topDepth], [0, topDepth]],
      base: GR.top,
      lit: 1,
      b1: 0.002 * z,
      b2: 0.005 * z,
      toWorld: (p, q) => back(onStrip(topStrip, p / (hw * 2)), q / topDepth),
      sub: 0.008,
      normal: (s) => rot(s.tx * 0.5, 0.8),
      bevel: (nx, ny, k, s) => rot(nx * 0.65 * k + s.tx * 0.5 * (1 - k), 0.8 + (ny < 0 ? ny * 0.62 : ny * 0.12) * k),
      overhang: () => false,
      backEdge: behind,
    });
  }
  if (sideDepth > 0.003) {
    faces.push({
      cw: sideDepth * 1.5,
      ch: cw * 0.7,
      dom: [[0, 0], [sideDepth, 0], [sideDepth, hh * 2], [0, hh * 2]],
      base: GR.side,
      lit: 0.85,
      b1: 0.0018 * z,
      b2: 0.0045 * z,
      toWorld: (p, q) => backS(onStrip(sideStrip, q / (hh * 2)), p / sideDepth),
      sub: 0.008,
      normal: (s) => rot(sideSign * 0.74, s.ty * 0.3),
      bevel: (nx, ny, k, s) => rot(sideSign * (0.74 + nx * 0.42 * k), ny * 0.6 * k + s.ty * 0.3 * (1 - k)),
      overhang: (nx, ny) => ny > 0.55,
    });
  }

  // Joints: the silhouette first, in the dark of the joints; the cells will cover all but the gaps.
  const sidePoly = [...sideStrip, ...sideStrip.map((p) => backS(p, 1)).reverse()];
  const topPoly = [...topStrip, ...topStrip.map((p) => back(p, 1)).reverse()];
  if (sideDepth > 0.003) P.poly(sidePoly, { c: JOINT, d, lit: 0.2, nx: sideSign * 0.7 });
  if (topVisible) P.poly(topPoly, { c: JOINT, d, lit: 0.2, ny: 0.6 });
  P.poly(pts, { c: JOINT, d, lit: 0.2 });

  // The cells.
  const shades = [];
  const st = { d, lit: 1 };
  const gap = 0.0016 * z;
  for (const f of [faces[2], faces[1], faces[0]]) {
    if (!f) continue;
    const draw = (poly, nrm, c) => {
      const w = (f.sub ? subdiv(poly, f.sub) : poly).map(([p, q]) => f.toWorld(p, q));
      st.c = c;
      st.nx = nrm[0];
      st.ny = nrm[1];
      st.lit = f.lit;
      P.poly(w, st);
    };
    for (const cell of jointCells(P, f.dom, f.cw, f.ch, gap)) {
      const { poly, s, joints } = cell;
      let mx = 0;
      let my = 0;
      for (const p of poly) {
        mx += p[0];
        my += p[1];
      }
      const [wx, wy] = f.toWorld(mx / poly.length, my / poly.length);
      const ln = f.lean ? f.lean(mx / poly.length, my / poly.length) : [0, 0];
      s.lx = ln[0];
      s.ly = ln[1];
      let c = mixc(f.base, s.warm > 0.55 ? GR.pink : GR.grey, 0.22 + 0.35 * Math.abs(s.warm - 0.55));
      c = mul(c, 1 + s.tone);
      c = zoneTint(c, zone(wy), 0.5);
      const cb = mixc(c, GR.pale, 0.14);
      const E = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const bb = poly[(i + 1) % poly.length];
        const dx = bb[0] - a[0];
        const dy = bb[1] - a[1];
        const l = Math.hypot(dx, dy);
        if (l < 1e-5) continue;
        const nx = dy / l;
        const ny = -dx / l;
        const cc = nx * a[0] + ny * a[1];
        let joint = false;
        for (const j of joints) {
          if (nx * j[0] + ny * j[1] > 0.999 && Math.abs(cc - j[2]) < 1e-4) {
            joint = true;
            break;
          }
        }
        E.push({ nx, ny, c: cc, joint });
      }
      // Two rings of bevel (gentle, then steep at the very edge), then the flat face.
      for (const [w, k, col] of [[f.b2, 0.42, c], [f.b1, 0.86, cb]]) {
        for (const ed of E) {
          const strip = clipHalf(poly, -ed.nx, -ed.ny, -ed.c + w);
          if (strip.length >= 3) draw(strip, f.bevel(ed.nx, ed.ny, k, s), col);
        }
      }
      let inner = poly;
      for (const ed of E) {
        inner = clipHalf(inner, ed.nx, ed.ny, ed.c - f.b2);
        if (inner.length < 3) break;
      }
      if (inner.length >= 3) draw(inner, f.normal(s), c);
      // Shade cast under an overhang onto the top of this cell; and at the back of a top face that
      // runs in under the next block.
      for (const ed of E) {
        const under = (ed.joint && f.overhang(ed.nx, ed.ny)) || (f.backEdge && !ed.joint && ed.ny > 0.9);
        if (!under) continue;
        const strip = clipHalf(poly, -ed.nx, -ed.ny, -ed.c + f.b2 * (f.backEdge && !ed.joint ? 2.6 : 1.7));
        if (strip.length >= 3) shades.push((f.sub ? subdiv(strip, f.sub) : strip).map(([p, q]) => f.toWorld(p, q)));
      }
      void wx;
    }
  }
  P.mode(MODE.LIGHT);
  for (const sp of shades) P.poly(sp, { lit: 0.12, a: 0.85 });
  // Shade where the block sits on what is below.
  for (let s = 0; s <= 6; s++) {
    const [x, y] = map(lerp(-0.85, 0.85, s / 6), -0.9);
    P.soft(x, y, hw * 0.3, hh * 0.18, { lit: 0.25, a: 0.6 });
  }
  P.mode(MODE.PAINT);
  return { pts, topStrip, sideStrip, topVisible, topDepth, sideDepth, faces, map, inside, hw, hh, cx, z, zone, back, backS };
}

// Surface of the stone, colour only (it keeps the facets' lighting): mottling, grain, crystals of
// feldspar, quartz and mica, hairline cracks, rain stains, and the shore's bands: wet weedy rock,
// barnacles, a black band, vivid orange lichen, grey-green crusts.
function stoneSkin(P, b, g) {
  const { map, inside, hw, hh, z, zone } = g;
  const d = b.d;
  // Uniform points over the block's visible faces, weighted by area.
  const areaF = hw * hh * 4 * 0.86;
  const areaT = g.topVisible ? hw * 2 * g.topDepth : 0;
  const areaS = hh * 2 * g.sideDepth;
  const areaAll = areaF + areaT + areaS;
  const PT = [0, 0];
  const sample = () => {
    const r = P.rnd() * areaAll;
    if (r < areaF) {
      for (let t = 0; t < 8; t++) {
        const u = P.r(-1, 1);
        const v = P.r(-1, 1);
        if (inside(u, v)) {
          const p = map(u, v);
          PT[0] = p[0];
          PT[1] = p[1];
          return PT;
        }
      }
      return null;
    }
    const p = r < areaF + areaT ? g.back(onStrip(g.topStrip, P.rnd()), P.r(0.03, 0.95)) : g.backS(onStrip(g.sideStrip, P.r(0.03, 0.97)), P.r(0.03, 0.95));
    PT[0] = p[0];
    PT[1] = p[1];
    return PT;
  };
  const onScreen = (x) => x > -P.cullX - 0.02 && x < P.cullX + 0.02;
  const gz = { a: 1, tone: 1 };
  P.mode(MODE.GLAZE);
  // Broad mottling.
  let n = Math.round((areaAll / (0.017 * z) ** 2) * 1.4);
  for (let i = 0; i < n; i++) {
    const p = sample();
    if (!p || !onScreen(p[0])) continue;
    gz.c = MOTTLE[(P.rnd() * MOTTLE.length) | 0];
    gz.a = P.r(0.1, 0.24);
    gz.tone = 0.5;
    const s = 0.02 * z * P.r(0.6, 1.4);
    P.dab(p[0], p[1], s, s * 0.8, P.r(0, TAU), S.GRAN, gz);
  }
  // Grain: little knife marks of lighter and darker stone.
  n = Math.round((areaAll / (0.0058 * z) ** 2) * 1.1);
  for (let i = 0; i < n; i++) {
    const p = sample();
    if (!p || !onScreen(p[0])) continue;
    const lite = P.rnd() < 0.5;
    gz.c = lite ? GR.pale : mixc(GR.side, JOINT, 0.35);
    gz.a = P.r(0.12, 0.3);
    gz.tone = 0.8;
    const s = 0.006 * z * P.r(0.6, 1.5);
    P.dab(p[0], p[1], s, s * 0.55, b.tilt + P.r(-0.5, 0.5), P.rnd() < 0.6 ? SPR.KNIFE : SPR.HATCH, gz);
  }
  // Crystals: blocky feldspar, glassy quartz, black mica.
  n = Math.round((areaAll / (0.0027 * z) ** 2) * 1.0);
  gz.tone = 0;
  for (let i = 0; i < n; i++) {
    const p = sample();
    if (!p || !onScreen(p[0])) continue;
    const k = P.rnd();
    if (k < 0.42) {
      gz.c = FELD[(P.rnd() * FELD.length) | 0];
      gz.a = P.r(0.55, 0.9);
      const s = 0.0026 * z * P.r(0.6, 1.4);
      P.dab(p[0], p[1], s, s * P.r(0.45, 0.8), P.r(0, Math.PI), SPR.RECT, gz);
    } else if (k < 0.7) {
      gz.c = QUARTZ[(P.rnd() * QUARTZ.length) | 0];
      gz.a = P.r(0.45, 0.8);
      const s = 0.0019 * z * P.r(0.6, 1.4);
      P.dab(p[0], p[1], s, s * P.r(0.6, 1), P.r(0, Math.PI), SPR.DISC, gz);
    } else {
      gz.c = MICA[(P.rnd() * MICA.length) | 0];
      gz.a = P.r(0.55, 0.9);
      const s = 0.0014 * z * P.r(0.6, 1.4);
      P.dab(p[0], p[1], s, s * P.r(0.5, 0.9), P.r(0, Math.PI), P.rnd() < 0.5 ? SPR.DISC : SPR.RECT, gz);
    }
  }
  // Hairline cracks wandering over the faces, with a pale lip on one side.
  const ck = { c: JOINT, tone: 0 };
  const lip = { c: GR.pale, tone: 0 };
  n = Math.round(areaAll / (0.0019 / z));
  for (let i = 0; i < n; i++) {
    const p = sample();
    if (!p || !onScreen(p[0])) continue;
    let x = p[0];
    let y = p[1];
    let ang = b.tilt + (P.rnd() < 0.55 ? 0 : Math.PI / 2) + P.r(-0.5, 0.5);
    const steps = 4 + ((P.rnd() * 9) | 0);
    const w = P.px * P.r(1, 1.8);
    ck.a = P.r(0.5, 0.85);
    lip.a = P.r(0.2, 0.4);
    for (let k = 0; k < steps; k++) {
      const len = 0.0045 * z * P.r(0.5, 1.4);
      ang += P.r(-0.45, 0.45);
      const x2 = x + Math.cos(ang) * len;
      const y2 = y + Math.sin(ang) * len;
      P.line(x, y, x2, y2, w, ck);
      P.line(x - Math.sin(ang) * w, y + Math.cos(ang) * w, x2 - Math.sin(ang) * w, y2 + Math.cos(ang) * w, w * 0.7, lip);
      if (P.rnd() < 0.12) {
        const ba = ang + (P.rnd() < 0.5 ? 1 : -1) * P.r(0.6, 1.2);
        P.line(x2, y2, x2 + Math.cos(ba) * len * 0.8, y2 + Math.sin(ba) * len * 0.8, w * 0.8, ck);
      }
      x = x2;
      y = y2;
    }
  }
  // Rain stains running down from the shoulders.
  const stn = { c: K('#4a413b'), tone: 0.8 };
  n = Math.round(hw * 60);
  for (let i = 0; i < n; i++) {
    const u = P.r(-0.85, 0.85);
    const len = P.r(0.15, 0.7);
    const [x, y] = map(u, 0.88 - len);
    if (!onScreen(x)) continue;
    stn.a = P.r(0.08, 0.2);
    P.dab(x, y, 0.004 * z * P.r(0.6, 1.5), len * hh * 2, b.tilt + P.r(-0.04, 0.04), SPR.DRY, stn);
  }
  // The shore's bands, painted boldly where the block reaches down to the sea.
  const zb = { tone: 1 };
  n = Math.round((areaAll / (0.0068 * z) ** 2) * 1.0);
  const wrack = [];
  for (let i = 0; i < n; i++) {
    const p = sample();
    if (!p || !onScreen(p[0])) continue;
    const x = p[0];
    const y = p[1];
    const h = zone(y) + (fbm2(x * 34 + b.seed, y * 34, 2) - 0.5) * 0.55;
    if (h < 0.62) {
      // Wet and dark, glossy, weedy.
      zb.c = P.rnd() < 0.7 ? K('#2a2521') : K('#3c4a2c');
      zb.a = P.r(0.35, 0.7);
      zb.tone = 0.6;
      P.dab(x, y, 0.009 * z * P.r(0.6, 1.4), 0.006 * z, P.r(-0.3, 0.3), SPR.KNIFE, zb);
      if (P.rnd() < 0.3) {
        zb.c = K('#dde7ea');
        zb.a = P.r(0.25, 0.55);
        zb.tone = 0;
        P.dab(x, y, 0.0012 * z, 0.006 * z * P.r(0.5, 1.2), Math.PI / 2 + P.r(-0.2, 0.2), SPR.STROKE, zb);
      }
      if (P.rnd() < 0.22) wrack.push(x, y);
    } else if (h < 1.02) {
      zb.c = mixc(K('#ddd7ca'), K('#b4ada0'), P.rnd());
      zb.a = P.r(0.65, 0.95);
      zb.tone = 1;
      const s = 0.0075 * z * P.r(0.6, 1.4);
      P.dab(x, y, s, s * 0.85, P.r(0, TAU), S.BARN, zb);
      if (P.rnd() < 0.08) {
        zb.c = K('#1e2430');
        zb.a = 0.85;
        P.dab(x, y, 0.0035 * z, 0.0065 * z, P.r(0, TAU), SPR.LEAF, zb);
      }
    } else if (h < 1.36) {
      zb.c = P.rnd() < 0.8 ? K('#1c1a19') : K('#2c2a27');
      zb.a = P.r(0.5, 0.85);
      zb.tone = 0.7;
      P.dab(x, y, 0.009 * z * P.r(0.6, 1.4), 0.005 * z, P.r(-0.4, 0.4), P.rnd() < 0.6 ? SPR.DAB : SPR.KNIFE, zb);
    } else if (h < 2.15) {
      const pn = fbm2(x * 13 + 3 + b.seed, y * 13, 3);
      if (pn > 0.56 || P.rnd() < 0.04) {
        zb.c = ORANGES[(P.rnd() * ORANGES.length) | 0];
        zb.a = P.r(0.75, 0.95);
        zb.tone = 0.5;
        const s = (pn > 0.56 ? 0.016 : 0.007) * z * P.r(0.6, 1.6);
        P.dab(x, y, s, s * 0.85, P.r(0, TAU), S.LICHEN, zb);
      }
    } else if (fbm2(x * 15 + 7 + b.seed, y * 15, 3) > 0.55 || P.rnd() < 0.06) {
      zb.c = CRUSTS[(P.rnd() * CRUSTS.length) | 0];
      zb.a = P.r(0.4, 0.75);
      zb.tone = 0.5;
      const s = 0.013 * z * P.r(0.5, 1.7);
      P.dab(x, y, s, s * 0.85, P.r(0, TAU), S.LICHEN, zb);
      if (P.rnd() < 0.15) {
        zb.c = ORANGES[(P.rnd() * ORANGES.length) | 0];
        zb.a = P.r(0.6, 0.9);
        P.dab(x + P.r(-1, 1) * s, y, s * 0.45, s * 0.4, P.r(0, TAU), S.LICHEN, zb);
      }
    }
  }
  P.mode(MODE.PAINT);
  // Wrack draped over the wet rock.
  for (let i = 0; i < wrack.length; i += 2) {
    const c = WRACK[(P.rnd() * 4) | 0];
    const s = 0.024 * z * P.r(0.6, 1.4);
    P.sprout(wrack[i], wrack[i + 1] + s * 0.35, s * 0.75, s, Math.PI + P.r(-0.45, 0.45), S.WRACK, { c: mul(c, 0.75), c2: c, d, lit: 0.85, tr: 0.25, ny: 0.2 });
  }
}

// Pebbles, shells and drift collected in the crease at the back of a low top face, and limpets on
// the wet rock.
function strandline(P, b, g) {
  if (!g.topVisible || g.zone(b.y1) > 3.2) return;
  const z = g.z;
  const n = Math.round(g.hw * 110);
  for (let i = 0; i < n; i++) {
    const [x, y] = g.back(onStrip(g.topStrip, P.r(0.08, 0.92)), P.r(0.72, 0.94));
    if (x < -P.cullX || x > P.cullX) continue;
    const k = P.rnd();
    const s = 0.004 * z * P.r(0.6, 1.6);
    if (k < 0.55) P.dab(x, y + s * 0.3, s * 1.4, s, P.r(-0.3, 0.3), P.rnd() < 0.5 ? SPR.ROCK : SPR.ROCK2, { c: P.pick(['#8e8a85', '#bdb4a6', '#6f6a66', '#d8d0c2', '#a48d76']), d: b.d, lit: 1, ny: 0.5, tone: 0.8 });
    else if (k < 0.75) P.dab(x, y + s * 0.3, s * 1.1, s * 0.9, P.r(0, TAU), SPR.PETAL, { c: P.pick(['#f1ebe2', '#e8cfc4', '#efe2cf']), d: b.d, lit: 1, ny: 0.6, tone: 0.8 });
    else if (k < 0.88) P.dab(x, y + s * 0.2, s * 0.6, s * 1.3, P.r(0, TAU), SPR.LEAF, { c: '#1f2633', c2: '#3a4a6a', d: b.d, lit: 1, ny: 0.6 });
    else P.dab(x, y, s * 2, s * 0.6, P.r(-0.5, 0.5), SPR.TWIG, { c: '#6b5a44', d: b.d, lit: 1, ny: 0.6 });
  }
}

// A tide pool in a hollow of a low top: dark water holding the sky, weed and pebbles in its depths,
// a bright rim of light along the far edge, beadlet anemones on the lip.
function pool(P, b, g, sx, t, size) {
  if (!g.topVisible) return;
  const [x, y] = g.back(onStrip(g.topStrip, sx), t);
  if (x < -P.cullX + 0.03 || x > P.cullX - 0.03) return;
  const d = b.d;
  const rx = g.hw * size;
  const ry = g.topDepth * size * 1.1;
  const ring = (k, jit) => {
    const out = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      const r = 1 + jit * (n1(a * 1.6 + b.seed * 3) - 0.5);
      out.push([x + Math.cos(a) * rx * r * k, y + Math.sin(a) * ry * r * k]);
    }
    return out;
  };
  g.pools.push({ x, y, rx, ry, ring });
  // The worn lip, wet and dark, then the water.
  P.poly(ring(1.12, 0.32), { c: K('#4a423c'), d, lit: 0.8, ny: 0.75 });
  P.poly(ring(1.03, 0.32), { c: K('#221f1d'), d, lit: 0.3, ny: -0.3 });
  P.poly(ring(1, 0.32), { c: K('#21424a'), d, lit: 1, ny: 0.95 });
  P.poly(ring(0.8, 0.3).map(([px, py]) => [px, py - ry * 0.16]), { c: K('#4f6e66'), d, lit: 1, ny: 0.95, a: 0.6 });
  // Sand, pebbles and weed seen through the water, dimmer toward the far side.
  P.seed(b.seed * 17 + 3);
  for (let k = 0; k < 26; k++) {
    const a = P.r(0, TAU);
    const r = Math.sqrt(P.rnd()) * 0.82;
    const py = Math.sin(a) * r;
    P.dab(x + Math.cos(a) * rx * r, y + py * ry, rx * P.r(0.08, 0.2), ry * P.r(0.15, 0.4), P.r(0, TAU), P.pick([SPR.SPRIG, SPR.DAB2, SPR.ROCK, SPR.SPRIG2, SPR.ROCK]), { c: P.pick(['#4a7a3c', '#7a3142', '#7c8470', '#b3a487', '#3d5f4a', '#9c9282']), d, lit: 1, ny: 0.9, a: clamp(0.6 - py * 0.4) });
  }
  // The sky lying on the far half of the water, a glint across it.
  P.dab(x, y + ry * 0.55, rx * 1.6, ry * 0.75, 0, SPR.SOFT, { c: K('#b4cfd8'), d, lit: 1, ny: 0.95, a: 0.55 });
  P.dab(x - rx * 0.12, y + ry * 0.3, rx * 1.1, ry * 0.14, 0, S.STREAK, { c: K('#eef6f7'), d, lit: 1, ny: 0.95, a: 0.55 });
}

function poolDetail(P, b, g, pl) {
  const { x, y, rx, ry } = pl;
  const d = b.d;
  // A rim of light along the far edge where the water meets the rock.
  for (let i = 3; i < 23; i++) {
    const a = (i / 26) * TAU;
    if (Math.sin(a) < 0.2) continue;
    const r = 1 + 0.32 * (n1(a * 1.6 + b.seed * 3) - 0.5);
    const r2 = 1 + 0.32 * (n1((a + 0.24) * 1.6 + b.seed * 3) - 0.5);
    P.line(x + Math.cos(a) * rx * r * 0.97, y + Math.sin(a) * ry * r * 0.94, x + Math.cos(a + 0.24) * rx * r2 * 0.97, y + Math.sin(a + 0.24) * ry * r2 * 0.94, P.px * 1.6, { c: K('#f4f8f7'), d, lit: 1, ny: 0.9, a: 0.75 });
  }
  // Beadlet anemones on the near lip, one open under the water.
  const s = 0.0032 * g.z;
  for (const [a, open] of [[Math.PI * 1.25, false], [Math.PI * 1.6, false], [Math.PI * 1.45, true]]) {
    const k = open ? 0.55 : 0.96;
    const ax = x + Math.cos(a) * rx * k;
    const ay = y + Math.sin(a) * ry * k;
    if (open) P.dab(ax, ay, s * 2.6, s * 2, 0, SPR.DAISY, { c: K('#b8333d'), d, lit: 1, ny: 0.9, a: 0.7 });
    else P.disc(ax, ay + s * 0.4, s, s * 0.75, { c: K('#6e141c'), c2: K('#b52a34'), radial: true, d, lit: 1, ny: 0.4 });
  }
}

// Plants that have found a footing: sea grass and cushions of thrift along the tops.
function topPlants(P, b, g) {
  if (g.zone(b.y1) < 2.3) return;
  const z = g.z;
  const d = b.d;
  const place = (lo, hi) => {
    let [x, y] = onStrip(g.topStrip, P.r(lo, hi));
    if (g.topVisible) {
      const t = P.r(0.15, 0.9);
      x -= x * b.k * t;
      y += (HOR - y) * b.k * t;
    }
    return [x, y];
  };
  const inPool = (x, y) => g.pools && g.pools.some((q) => ((x - q.x) / (q.rx * 1.25)) ** 2 + ((y - q.y) / (q.ry * 1.6)) ** 2 < 1);
  const ng = Math.round(g.hw * 320);
  for (let i = 0; i < ng; i++) {
    const [x, y] = place(0.06, 0.94);
    if (inPool(x, y)) continue;
    if (fbm2(x * 12, y * 12, 2) < 0.38) continue;
    const c = mixc(mixc('#6d8a3e', '#a8b25e', P.rnd()), '#cdbf7c', P.rnd() < 0.3 ? 0.6 : 0);
    const h = 0.03 * z * P.r(0.5, 1.3);
    P.sprout(x, y - 0.002 * z, h * 0.9, h, P.r(-0.35, 0.35), P.rnd() < 0.6 ? S.GRASS : SPR.TUFT, { c: mul(c, 0.7), c2: c, d, tr: 0.55, lit: 1, ny: 0.4 });
  }
  const nt = Math.max(1, Math.round(g.hw * 46));
  for (let i = 0; i < nt; i++) {
    const [x, y] = place(0.1, 0.9);
    if (x < -P.cullX - 0.03 || x > P.cullX + 0.03 || inPool(x, y)) continue;
    if (P.rnd() < 0.26) campion(P, x, y - 0.002 * z, 0.038 * z * P.r(0.7, 1.3), d);
    else thrift(P, x, y - 0.002 * z, 0.046 * z * P.r(0.7, 1.35), d);
  }
}

// Sea campion: a loose mat of blue-green leaves and white flowers with ballooned calyxes.
function campion(P, x, y, s, d) {
  P.clump(x, y + s * 0.18, s * 0.7, s * 0.22, { n: 40, spr: [SPR.LEAF, SPR.LEAF2, SPR.SPRIG], size: [s * 0.14, s * 0.24], dark: '#46624f', mid: '#6f8f78', light: '#9fb8a2', d, tr: 0.35, lit: 0.6 });
  const n = 6 + ((P.rnd() * 6) | 0);
  for (let i = 0; i < n; i++) {
    const fx = x + P.r(-0.65, 0.65) * s;
    const fy = y + s * P.r(0.3, 0.6);
    const r = s * P.r(0.08, 0.11);
    P.dab(fx, fy - r * 0.6, r * 0.7, r * 1.1, P.r(-0.3, 0.3), SPR.DAB2, { c: '#c9b3b8', d, lit: 1, tr: 0.4 });
    P.dab(fx, fy + r * 0.25, r * 2, r * 2, P.r(0, TAU), SPR.FLOWER, { c: '#f4f2ec', c2: '#ffffff', d, lit: 1, tr: 0.6 });
  }
}

function thrift(P, x, y, s, d) {
  P.clump(x, y + s * 0.22, s * 0.55, s * 0.26, { n: 50, spr: [S.GRASS, SPR.TUFT, SPR.NEEDLE2], size: [s * 0.22, s * 0.4], dark: '#3f5a2c', mid: '#5f7d3f', light: '#8ba356', d, tr: 0.35, lit: 0.55 });
  const heads = 5 + ((P.rnd() * 7) | 0);
  for (let i = 0; i < heads; i++) {
    const hx = x + P.r(-0.5, 0.5) * s;
    const hy = y + s * P.r(0.55, 1.05);
    const bx = hx + P.r(-0.12, 0.12) * s;
    P.line(bx, y + s * 0.25, hx, hy, Math.max(P.px * 0.9, s * 0.025), { c: '#6a7d42', d, lit: 1, tr: 0.4 });
    const r = s * P.r(0.09, 0.13);
    const pk = PINK[(P.rnd() * PINK.length) | 0];
    P.dab(hx, hy, r * 2, r * 2, 0, S.POM, { c: mul(pk, 0.82), c2: pk, d, lit: 1, tr: 0.55, tone: 1 });
    for (let k = 0; k < 6; k++) {
      const a = P.r(0, TAU);
      const rr = r * Math.sqrt(P.rnd()) * 0.8;
      P.dab(hx + Math.cos(a) * rr, hy + Math.sin(a) * rr * 0.9 + r * 0.15, r * 0.55, r * 0.55, P.r(0, TAU), SPR.FLOWER, { c: PINK[(P.rnd() * PINK.length) | 0], d, lit: 1, tr: 0.6, a: 0.9 });
    }
  }
}

// Foam where a block stands in the sea, threads trailing off it.
function blockFoam(P, b, g) {
  const z = g.z;
  const bottom = [];
  for (const p of g.pts) if (p[1] < b.ys + b.zs * 0.6) bottom.push(p);
  if (!bottom.length) return;
  const st = { c: SEA.foam, d: b.d + 0.01, lit: 1, ny: 0.6 };
  for (const [x, y] of bottom) {
    for (let k = 0; k < 3; k++) {
      const s = 0.016 * z * P.r(0.6, 1.4);
      st.a = P.r(0.45, 0.9);
      P.dab(x + P.r(-0.01, 0.01), Math.max(y, b.ys) + P.r(-0.004, 0.002) * z, s * 1.8, s * 0.5, P.r(-0.1, 0.1), P.rnd() < 0.6 ? S.FOAM : SPR.PUFF, st);
    }
  }
  for (let k = 0; k < 6; k++) {
    const [x, y] = bottom[(P.rnd() * bottom.length) | 0];
    const len = P.r(0.03, 0.1) * z;
    st.a = P.r(0.3, 0.6);
    P.dab(x + (x < 0 ? len * 0.5 : -len * 0.5), Math.max(y, b.ys) - P.r(0.002, 0.012) * z, 0.006 * z, len, Math.PI / 2 + P.r(-0.08, 0.08), S.THREAD, st);
  }
}

function shallows(P, env, L) {
  P.seed(501);
  for (let i = 0; i < 40; i++) {
    const x = L.gx(P.r(0.5, 0.95));
    const y = P.r(0.0, 0.17);
    P.soft(x, y, P.r(0.06, 0.13), P.r(0.015, 0.03), { c: SEA.shallow, d: 0.1, a: P.r(0.08, 0.16), lit: 1, ny: 0.9 });
  }
  for (let i = 0; i < 16; i++) {
    const x = L.rx(P.r(0.0, 0.42));
    const y = P.r(0.0, 0.1);
    P.soft(x, y, P.r(0.05, 0.1), P.r(0.012, 0.025), { c: SEA.shallow, d: 0.1, a: P.r(0.08, 0.15), lit: 1, ny: 0.9 });
  }
}

/* ---------- things to find ---------- */

function stories(P, env, L) {
  P.seed(701);
  // A grey seal hauled out on the boulder off the point of the rocks, head and tail up like a banana.
  {
    const x = L.gx(0.664);
    const y = 0.13;
    const d = 0.06;
    const s = 0.028 * Math.min(1, L.gs + 0.1);
    const spine = (f) => [x + (f - 0.5) * s * 2, y + s * (0.12 + 0.55 * Math.pow(Math.abs(f - 0.45) * 1.8, 2.2))];
    const thick = (f) => s * (0.08 + 0.2 * Math.sin(Math.min(1, f * 1.1) * Math.PI) ** 0.7);
    for (let i = 0; i <= 16; i++) {
      const f = i / 16;
      const [bx, by] = spine(f);
      const r = thick(f);
      P.disc(bx, by, r * 1.05, r, { c: mixc('#6f7378', '#565a60', f), c2: mixc('#a3a6aa', '#8a8e93', f), d, lit: 1, ny: 0.45, radial: false });
    }
    // Pale belly along the underside, mottling on the back.
    for (let i = 2; i <= 13; i++) {
      const f = i / 16;
      const [bx, by] = spine(f);
      P.disc(bx, by - thick(f) * 0.55, thick(f) * 0.9, thick(f) * 0.35, { c: '#b5b2aa', d, lit: 0.9, ny: -0.2, a: 0.8 });
    }
    for (let k = 0; k < 22; k++) {
      const f = P.r(0.1, 0.85);
      const [bx, by] = spine(f);
      P.disc(bx + P.r(-0.5, 0.5) * thick(f), by + P.r(0, 0.6) * thick(f), s * 0.03, s * 0.022, { c: '#3e4146', d, a: 0.55 });
    }
    // Head at the seaward end: snout, eye, nostril; a fore-flipper; the tail flippers.
    const [hx, hy] = spine(1);
    P.disc(hx + s * 0.06, hy + s * 0.02, s * 0.15, s * 0.12, { c: '#686c71', c2: '#8e9196', d, lit: 1, ny: 0.5 });
    P.disc(hx + s * 0.2, hy - s * 0.01, s * 0.08, s * 0.06, { c: '#5b5e63', d, lit: 1 });
    P.disc(hx + s * 0.08, hy + s * 0.06, s * 0.025, s * 0.025, { c: '#111', d });
    P.disc(hx + s * 0.26, hy, s * 0.012, s * 0.012, { c: '#111', d });
    const [fx, fy] = spine(0.68);
    P.line(fx, fy - s * 0.1, fx + s * 0.12, fy - s * 0.24, s * 0.06, { c: '#4f5257', d, lit: 1 });
    const [tx, ty] = spine(0);
    P.tri(tx, ty, tx - s * 0.22, ty + s * 0.1, tx - s * 0.18, ty - s * 0.06, { c: '#53565b', d, lit: 1 });
    P.mode(MODE.LIGHT);
    P.soft(x, y + 0.001, s * 1.1, s * 0.12, { lit: 0.3, a: 0.6 });
    P.mode(MODE.PAINT);
  }
  // A pair of oystercatchers on the wet ledge by the water: black and white, orange bills, pink legs.
  for (const [u, face, t] of [[0.5, 1, 0.45], [0.53, -1, 0.6]]) {
    const x = L.gx(u);
    const y = lerp(0.053, 0.053 + (HOR - 0.053) * 0.16, t);
    const d = 0.025;
    const s = 0.022;
    P.line(x - s * 0.08, y, x - s * 0.06, y + s * 0.3, s * 0.045, { c: '#e3908e', d, lit: 1 });
    P.line(x + s * 0.06, y, x + s * 0.04, y + s * 0.3, s * 0.045, { c: '#e3908e', d, lit: 1 });
    P.disc(x, y + s * 0.42, s * 0.3, s * 0.15, { c: '#f4f3ef', d, lit: 1, ny: -0.1 });
    P.disc(x - face * s * 0.08, y + s * 0.52, s * 0.36, s * 0.13, { c: '#1c1c1f', d, lit: 1, ny: 0.6 }, -face * 0.18);
    P.disc(x + face * s * 0.27, y + s * 0.62, s * 0.11, s * 0.1, { c: '#1c1c1f', d, lit: 1 });
    P.line(x + face * s * 0.34, y + s * 0.62, x + face * s * 0.7, y + s * 0.55, s * 0.045, { c: '#ea5a24', d, lit: 1 });
    P.disc(x + face * s * 0.3, y + s * 0.65, s * 0.02, s * 0.02, { c: '#e04a1e', d });
  }
  // A pocket of sand at the cave mouth, wet and dark where the sea draws back off it.
  {
    const hs = L.hs;
    const xa = -0.505 + hs;
    const xb = -0.43 + hs;
    const d = dAt(-0.47);
    for (let x = xa; x < xb; x += 0.0015) {
      const f = (x - xa) / (xb - xa);
      const h = 0.0045 * Math.sin(f * Math.PI);
      P.rect(x, HB - 0.002, x + 0.0017, HB - 0.002 + h, { c: '#a99880', c2: '#d8c7a5', d, lit: 1, ny: 0.8 });
    }
    for (let k = 0; k < 30; k++) P.dab(P.r(xa, xb), HB - 0.0015 + P.r(0, 0.002), P.r(0.003, 0.008), 0.0012, 0, SPR.DAB2, { c: P.rnd() < 0.5 ? '#f3f3ee' : '#7f7462', d, lit: 1, a: 0.7 });
  }
  // Wisps of sea mist lying over the bay under the cliffs.
  P.seed(703);
  for (let i = 0; i < 14; i++) {
    const x = P.r(-1.0, -0.12) + L.hs;
    P.soft(x, P.r(0.27, 0.296), P.r(0.08, 0.2), P.r(0.006, 0.012), { c: SEA.haze, d: 0.92, a: P.r(0.1, 0.22), lit: 1 });
  }
}

/* ---------- surf in front of everything ---------- */

function nearSurf(P, env, L) {
  P.seed(601);
  for (let i = 0; i < 80; i++) {
    const t = P.rnd();
    const y = lerp(0.005, 0.2, t * t);
    const x = P.r(L.gx(0.5), env.x1 + 0.1);
    const len = lerp(0.18, 0.06, t) * P.r(0.6, 1.4);
    P.dab(x, y, lerp(0.016, 0.006, t), len, Math.PI / 2 + P.r(-0.06, 0.06), S.THREAD, { c: SEA.foam, d: lerp(0.05, 0.3, t), lit: 1, a: P.r(0.15, 0.4), ny: 0.8 });
  }
}

/* ---------- the painting ---------- */

export default {
  key: 'coast',
  sprites,
  look: (env) => ({
    water: HOR,
    ripple: 1,
    waves: 0.15,
    mirror: 0.58,
    waterTint: '#1e7f8a',
    waterBody: 0.5,
    haze: 0.9,
    hazeAt: 0.33,
    hazeGold: 0.3,
    nightLift: 0.22,
    sway: 1.8,
    rays: 0.9,
    bloom: 1,
    lamp: '#ffc874',
    flicker: 0.25,
    shade: 0.82,
    moon: [layout(env).moonX, 0.78, 0.034, 1.1],
  }),
  *paint(P, env) {
    const L = layout(env);
    seaWash(P, env, L);
    yield;
    islands(P, env, L);
    yield;
    headland(P, env, L);
    yield;
    cliffFace(P, env, L);
    yield;
    turf(P, env, L);
    yield;
    onHeadland(P, env, L);
    yield;
    headFoot(P, env, L);
    yield;
    buoy(P, L);
    shallows(P, env, L);
    yield;
    const paintBlock = (b, plants) => {
      // Wholly off the screen (a phone shows only part of the shore): skip it.
      const reach = Math.abs((b.x0 + b.x1) / 2) * b.k * 0.6 + 0.02;
      if (b.x1 + reach < -P.cullX || b.x0 - reach > P.cullX) return;
      P.seed(b.seed * 101 + 7);
      const g = boulder(P, b);
      P.seed(b.seed * 103 + 9);
      stoneSkin(P, b, g);
      strandline(P, b, g);
      g.pools = [];
      for (const [k, sx, t, size] of POOLS) if (k === b.seed) pool(P, b, g, sx, t, size);
      blockFoam(P, b, g);
      if (plants) topPlants(P, b, g);
      for (const pl of g.pools) poolDetail(P, b, g, pl);
    };
    for (const b of placeBlocks(L, LEFT, false)) {
      paintBlock(b, true);
      yield;
    }
    stories(P, env, L);
    yield;
    for (const b of placeBlocks(L, RIGHT, true)) {
      paintBlock(b, false);
      yield;
    }
    nearSurf(P, env, L);
  },
  animate(D, env, t, light) {
    const L = layout(env);
    const night = clamp(1 - light.day * 1.6);
    // The lighthouse: a slow beam sweeping round, a flash as it faces us, its light on the water.
    if (night > 0.02) {
      const { surf } = headShape(L);
      const x = L.lhX;
      const y = surf(x, 0.5) - 0.003 + 0.098 + 0.008;
      const th = t * 0.45;
      const sn = Math.sin(th);
      const cs = Math.cos(th);
      D.mode(MODE.GLOW);
      const len = 0.6 * Math.abs(sn) + 0.05;
      D.sprout(x, y, 0.05 + 0.1 * Math.abs(sn), len, sn > 0 ? Math.PI / 2 : -Math.PI / 2, S.BEAM, { c: '#ffe2a8', em: 1, lit: 0, d: 0.35, a: 0.35 * night * (0.4 + 0.6 * Math.abs(sn)) });
      const flare = Math.pow(Math.max(0, cs), 8);
      D.soft(x, y, 0.012 + 0.05 * flare, 0.01 + 0.04 * flare, { c: '#ffe8b8', em: 1, lit: 0, d: 0.3, a: night * (0.5 + 0.5 * flare) });
      for (let i = 0; i < 9; i++) {
        const f = i / 8;
        const yy = HB - 0.004 - f * 0.12;
        const w = 0.006 + f * 0.02;
        const fl = 0.5 + 0.5 * Math.sin(t * 3.1 + i * 2.3);
        D.dab(x + Math.sin(t * 1.7 + i) * 0.003, yy, w, 0.004 + f * 0.004, 0, S.STREAK, { c: '#ffe0a0', em: 1, lit: 0, d: 0.25, a: night * (0.35 + 0.65 * flare) * (1 - f * 0.7) * fl });
      }
      D.mode(MODE.PAINT);
    }
    // The buoy's light, a slow pulse.
    {
      const x = L.buoyX;
      const y = L.buoyY + 0.011 * 2.35;
      const ph = (t % 4) / 4;
      const p = ph < 0.15 ? Math.sin((ph / 0.15) * Math.PI) : 0;
      D.mode(MODE.GLOW);
      D.soft(x, y, 0.004 + 0.01 * p, 0.004 + 0.01 * p, { c: '#ff9a6a', em: 1, lit: 0, d: 0.1, a: (0.3 + 0.7 * night) * p });
      for (let i = 0; i < 4; i++) D.dab(x + Math.sin(t * 2 + i) * 0.001, L.buoyY - 0.006 - i * 0.008, 0.008, 0.003, 0, S.STREAK, { c: '#ff9a6a', em: 1, lit: 0, d: 0.1, a: night * p * (1 - i * 0.2) });
      D.mode(MODE.PAINT);
    }
    bayCalm(D, env, L, light);
    boat(D, L, t, night);
    if (light.day > 0.15) {
      const st = { c: '#eef0f2', lit: 1 };
      for (let i = 0; i < 3; i++) {
        const ph = t * (0.05 + i * 0.013) + i * 2.1;
        const gx = L.gx(0.35) + Math.sin(ph) * (0.25 + i * 0.05) + i * 0.08;
        const gy = 0.5 + 0.08 * Math.sin(ph * 1.7 + i) + i * 0.05;
        const s = 0.022 - i * 0.004;
        st.d = 0.1 + i * 0.12;
        const flap = Math.sin(t * (5 + i)) * 0.35 * (0.5 + 0.5 * Math.sin(t * 0.3 + i));
        D.sprout(gx, gy, s * 0.35, s, -Math.PI / 2 - 0.25 + flap, S.WING, st);
        D.sprout(gx, gy, s * 0.35, s, Math.PI / 2 + 0.25 - flap, S.WING, st);
        D.disc(gx, gy - s * 0.05, s * 0.22, s * 0.09, st);
      }
      skein(D, env, t, light);
    }
    life(D, L, t, light, night);
  },
};

// Things that move all day: chimney smoke, the waterfall, surf round the boulders, spray, and by
// night the moon's glitter laid down the water.
const SMOKE = { c: '#d9dad6', lit: 1, d: 0.3, tone: 0.6 };
const FALL = { c: '#f2f7f7', lit: 1, d: 0.25 };
const SURF = { c: '#f6f8f6', lit: 1, ny: 0.6 };
const GLINT = { c: '#e8eefc', lit: 1, em: 0, ny: 0.4 };
function life(D, L, t, light, night) {
  const { edge, surf } = headShape(L);
  // Chimney smoke drifting off to the right.
  {
    const x0 = L.cotX + 0.0375; // the pots on the far chimney
    const y0 = surf(L.cotX, 0.55) - 0.002 + 0.0365;
    for (let i = 0; i < 9; i++) {
      const f = ((t * 0.09 + i / 9) % 1 + 1) % 1;
      SMOKE.d = dAt(L.cotX - L.hs) + 0.01;
      SMOKE.a = 0.4 * Math.sin(f * Math.PI) * (1 - f * 0.5);
      const s = 0.004 + f * 0.016;
      D.dab(x0 + f * f * 0.05 + Math.sin(t * 0.7 + i) * 0.002, y0 + f * 0.045, s * 1.3, s, 0, SPR.PUFF, SMOKE);
    }
  }
  // The waterfall: streaks running down it, a little spray where it lands.
  {
    const wx = -0.41 + L.hs;
    const top = edge(wx) - 0.002;
    const hgt = top - HB;
    FALL.d = dAt(-0.41) + 0.005;
    for (let i = 0; i < 7; i++) {
      const f = ((t * 0.35 + i / 7) % 1 + 1) % 1;
      const y = top - f * hgt;
      FALL.a = 0.7 * Math.sin(f * Math.PI);
      D.dab(wx + (top - y) * 0.02 + Math.sin(y * 300) * 0.0006, y, 0.0016, 0.008, 0, SPR.STROKE, FALL);
    }
    FALL.a = 0.35 + 0.15 * Math.sin(t * 2.3);
    D.dab(wx + hgt * 0.02, HB + 0.004, 0.014, 0.008, 0, SPR.PUFF, FALL);
  }
  // Surf washing in round the boulders and the right-hand rocks, spray bursting off the bigger swells.
  if (!L.blocks) L.blocks = [...placeBlocks(L, LEFT, false), ...placeBlocks(L, RIGHT, true)].filter((b) => b.ys > 0 && b.ys < 0.13);
  L.blocks.forEach((b, i) => {
    const cx = (b.x0 + b.x1) / 2;
    const hw = (b.x1 - b.x0) / 2;
    const T = 6.5 + i * 0.9;
    const p = (((t + i * 2.3) % T) + T) % T / T;
    const z = lerp(1, 0.55, clamp(b.d / 0.12));
    SURF.d = Math.max(0.01, b.d - 0.01);
    const r = 0.35 + p * 0.9;
    const a = smooth(0, 0.15, p) * (1 - smooth(0.35, 1, p));
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI + 0.1 + Math.sin(k * 3.1 + i) * 0.1;
      const x = cx - Math.cos(ang) * hw * (1 + r * 0.45);
      const y = b.ys - Math.sin(ang) * 0.012 * z * r - 0.002;
      SURF.a = a * (0.55 + 0.35 * Math.sin(k * 1.7 + i));
      const s = 0.014 * z * (0.7 + 0.3 * Math.sin(k * 2.3));
      D.dab(x, y, s * 1.9, s * 0.45, Math.sin(k + t * 0.2) * 0.1, S.FOAM, SURF);
    }
    // A burst of spray off the biggest swells.
    if (i % 2 === 0) {
      const q = (((t * 0.11 + i * 0.37) % 1) + 1) % 1;
      if (q < 0.14) {
        const f = q / 0.14;
        SURF.a = 0.8 * Math.sin(f * Math.PI) * (1 - f * 0.4);
        const h = 0.03 + 0.05 * z * f;
        D.sprout(cx + hw * 0.2, b.ys + (b.y1 - b.ys) * 0.5, h * 0.9, h, (i % 4 ? 0.25 : -0.25) * f, S.SPRAY, SURF);
      }
    }
  });
  // The moon's road: glints trembling on the water beneath it.
  if (night > 0.05) {
    const mx = L.moonX;
    D.mode(MODE.GLOW);
    for (let i = 0; i < 64; i++) {
      const f = Math.pow(((i * 0.618) % 1), 1.3);
      const y = HOR - 0.004 - f * (HOR - 0.02);
      const spread = 0.008 + f * 0.11;
      const x = mx + Math.sin(i * 12.9898 + Math.floor(t * 1.3 + i * 0.37) * 3.7) * spread;
      const tw = Math.max(0, Math.sin(t * (2 + (i % 5)) + i * 1.7));
      GLINT.d = 0.05;
      GLINT.a = night * tw * (0.6 + 0.4 * f);
      const s = 0.008 + f * 0.034;
      D.dab(x, y, s * 0.22, s, Math.PI / 2, S.STREAK, GLINT);
    }
    D.mode(MODE.PAINT);
  }
}

// By day the high sun's glitter path runs down the sheltered bay under the cliffs, where it reads
// as smears over the mirrored cliff; a few soft touches of the bay's own colour calm it there, and
// fade away toward evening so the cliff's reflection comes back at dusk and by night.
const BAY = { c: '#2e7c86', lit: 1, ny: 0.9, d: 0.4 };
const BAYS = [[-0.66, 0.255, 0.18, 0.05], [-0.48, 0.245, 0.17, 0.05], [-0.33, 0.25, 0.16, 0.045], [-0.56, 0.205, 0.16, 0.045], [-0.4, 0.2, 0.15, 0.045], [-0.25, 0.21, 0.13, 0.045], [-0.17, 0.235, 0.1, 0.04], [-0.32, 0.17, 0.12, 0.03], [-0.75, 0.28, 0.16, 0.022], [-0.5, 0.282, 0.2, 0.02], [-0.3, 0.282, 0.14, 0.02]];
function bayCalm(D, env, L, light) {
  const k = smooth(0.35, 0.8, light.day) * (1 - 0.6 * light.golden);
  if (k < 0.02) return;
  BAY.a = 0.55 * k;
  for (const [x, y, rx, ry] of BAYS) D.soft(x + L.hs, y, rx, ry, BAY);
}

// A distant skein of geese crossing high over the sea, now and then.
const SKEIN = { c: '#2e3238', lit: 0.6, d: 0.65 };
function skein(D, env, t, light) {
  const T = 150;
  const p = ((t % T) + T) % T / T;
  if (p > 0.5) return;
  const f = p / 0.5;
  const x0 = env.x1 + 0.1 - f * (env.W + 0.3);
  const y0 = 0.7 + 0.04 * Math.sin(f * 3);
  for (let i = 0; i < 11; i++) {
    const side = i % 2 ? 1 : -1;
    const k = Math.ceil(i / 2);
    const x = x0 + k * 0.011;
    const y = y0 + side * k * 0.006 + Math.sin(t * 1.3 + i) * 0.0008;
    const flap = Math.sin(t * 6 + i * 0.9) * 0.4;
    D.dab(x - 0.0018, y, 0.0009, 0.004, 1.2 + flap, SPR.LEAF, SKEIN);
    D.dab(x + 0.0018, y, 0.0009, 0.004, -1.2 - flap, SPR.LEAF, SKEIN);
  }
}

function boat(D, L, t, night) {
  const bx = L.boatX;
  const by = L.boatY;
  const d = 0.3;
  const a = 0.035 * Math.sin(t * 0.8) + 0.012 * Math.sin(t * 1.9);
  const bob = 0.0015 * Math.sin(t * 0.8 + 1.2);
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const P = (x, y) => [bx + x * ca - y * sa, by + bob + x * sa + y * ca];
  const quad = (p0, p1, p3, st) => D.quad(p0[0], p0[1], p1[0], p1[1], p3[0], p3[1], st);
  const s = 0.04;
  const hull = { c: '#2b4f6e', d, lit: 1, nx: 0, ny: 0 };
  quad(P(-s * 0.85, 0), P(s * 0.9, 0), P(-s, s * 0.22), hull);
  D.tri(...P(s * 0.9, 0), ...P(s * 1.08, s * 0.3), ...P(s * 0.75, s * 0.24), hull);
  quad(P(-s, s * 0.18), P(s * 0.95, s * 0.2), P(-s, s * 0.26), { c: '#f0ece2', d, lit: 1 });
  quad(P(-s * 0.6, s * 0.24), P(-s * 0.15, s * 0.24), P(-s * 0.6, s * 0.62), { c: '#eae4d6', d, lit: 1 });
  quad(P(-s * 0.65, s * 0.62), P(-s * 0.1, s * 0.62), P(-s * 0.65, s * 0.7), { c: '#5b5f63', d, lit: 1, ny: 0.5 });
  for (const f of [-0.52, -0.38, -0.25]) quad(P(s * f, s * 0.4), P(s * (f + 0.08), s * 0.4), P(s * f, s * 0.54), { c: '#ffd890', d, em: night, lit: 0.3 });
  const m0 = P(s * 0.25, s * 0.22);
  const m1 = P(s * 0.25, s * 1.6);
  D.line(m0[0], m0[1], m1[0], m1[1], 0.0016, { c: '#3a3633', d, lit: 1 });
  const b1 = P(s * 0.9, s * 0.9);
  D.line(m1[0], m1[1] - 0.004, b1[0], b1[1], 0.0008, { c: '#3a3633', d, lit: 1, a: 0.8 });
  const r0 = P(-s * 0.95, s * 0.28);
  const r1 = P(-s * 0.95, s * 1.1);
  D.line(r0[0], r0[1], r1[0], r1[1], 0.0012, { c: '#3a3633', d, lit: 1 });
  D.tri(...P(-s * 0.93, s * 0.32), ...P(-s * 0.93, s * 1.06), ...P(-s * 0.68, s * 0.36), { c: '#c56a3c', d, lit: 1, tr: 0.5 });
  D.disc(m1[0], m1[1] + 0.001, 0.0016, 0.0016, { c: '#fff0c8', d, em: 1, lit: 0.5 });
  for (let i = 0; i < 4; i++) {
    const y = by - 0.002 - i * 0.004;
    const w = s * (1.8 - i * 0.25);
    D.dab(bx + Math.sin(t * 1.3 + i * 1.7) * 0.002, y, w, 0.0035, 0, S.STREAK, { c: '#16303f', d, lit: 1, a: 0.35 - i * 0.07 });
  }
  if (night > 0.02) {
    D.mode(MODE.GLOW);
    D.soft(m1[0], m1[1], 0.008, 0.008, { c: '#ffe8b8', em: 1, lit: 0, d, a: night * 0.8 });
    for (let i = 0; i < 7; i++) {
      const fl = 0.55 + 0.45 * Math.sin(t * 2.7 + i * 1.9);
      D.dab(m1[0] + Math.sin(t * 1.5 + i) * 0.002, by - 0.006 - i * 0.008, 0.006 + i * 0.001, 0.003, 0, S.STREAK, { c: '#ffe0a0', em: 1, lit: 0, d, a: night * 0.6 * fl * (1 - i * 0.1) });
    }
    D.mode(MODE.PAINT);
  }
}
