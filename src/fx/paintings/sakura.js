// Sakura: cherry blossom in a moonlit valley. A great old cherry leans out over a still pond from
// the left, its heavy banded limbs arching across the top of the picture under a crown of flowers;
// paper lanterns hang from its low limb and a stone lantern stands on the mossy bank among fallen
// petals and irises. Across the water a vermilion torii stands in the shallows before a far shore of
// spreading and weeping cherries and cloud-pruned pines; behind, a terraced garden hill with a
// lantern path up to a five-tier pagoda, foothills in the valley haze, and a lone snow peak.

import { SPR, MODE, mixc, mul, lerp, clamp, smooth, n1, fbm1, fbm2, ridge1, curve, along } from '../paint/kit.js';

const TAU = Math.PI * 2;
const WATER = 0.255;
const C = SPR.CUSTOM;
const S = { BLOSSOM: C, BLOSSOM2: C + 1, CLUSTER: C + 2, BUD: C + 3, BLOOMS: C + 4, WEEP: C + 5, LENTICEL: C + 6, IRIS: C + 7, PINEPAD: C + 8, SHIDE: C + 9, SPRAY: C + 10, ROPE: C + 11 };

/* ---------- colour ---------- */

function ramp(stops, n = 48) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    let j = 0;
    while (j < stops.length - 2 && t > stops[j + 1][0]) j++;
    const [t0, c0] = stops[j];
    const [t1, c1] = stops[j + 1];
    out.push(mixc(c0, c1, clamp((t - t0) / (t1 - t0))));
  }
  return out;
}
const pickR = (R, k) => R[k <= 0 ? 0 : k >= 1 ? R.length - 1 : (k * (R.length - 1) + 0.5) | 0];

// Scratch colours: put() copies them straight into the dab, so one pair serves every dab.
const CA = [0, 0, 0];
const CB = [0, 0, 0];
function tint(st, a, ka, b, kb) {
  CA[0] = a[0] * ka;
  CA[1] = a[1] * ka;
  CA[2] = a[2] * ka;
  CB[0] = b[0] * kb;
  CB[1] = b[1] * kb;
  CB[2] = b[2] * kb;
  st.c = CA;
  st.c2 = CB;
}

const BLOOM = ramp([[0, '#7c4566'], [0.2, '#ab6283'], [0.4, '#d996ae'], [0.6, '#eebfcd'], [0.8, '#f8dfe5'], [1, '#fff8f4']]);
const BLOOM_BACK = ramp([[0, '#6d4566'], [0.5, '#b98aa3'], [1, '#e8cbd6']]);
const FAR_BLOOM = ramp([[0, '#b38499'], [0.5, '#dfb2c1'], [1, '#f7e2e8']]);
const GRASS = ramp([[0, '#3a5630'], [0.35, '#56773d'], [0.7, '#7f9c52'], [1, '#b0c27c']]);
const BARK = { base: '#433331', dark: '#231b1b', light: '#8d7d79', gloss: '#b3a7a6', moss: '#6c8538', mossL: '#a8b65e', young: '#5b4340' };
const VERMILION = '#d8462a';

/* ---------- the brushes this painting adds ---------- */

function petalPath(g, w, len, notch) {
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-w * 0.75, len * 0.25, -w * 1.08, len * 0.8, -w * 0.46, len);
  g.quadraticCurveTo(-w * 0.14, len * 1.03, 0, len * (1 - notch));
  g.quadraticCurveTo(w * 0.14, len * 1.03, w * 0.46, len);
  g.bezierCurveTo(w * 1.08, len * 0.8, w * 0.75, len * 0.25, 0, 0);
  g.closePath();
}

// A five-petal cherry flower: notched petals deeper toward the eye, a dark centre and stamens.
function flower(g, T, R, x, y, rad, sq, rot, tone) {
  g.save();
  g.translate(x, y);
  g.scale(1, sq);
  g.rotate(rot);
  for (let i = 0; i < 5; i++) {
    g.save();
    g.rotate((i / 5) * TAU + (R() - 0.5) * 0.22);
    const len = rad * (0.9 + R() * 0.14);
    const gr = g.createLinearGradient(0, 0, 0, len);
    gr.addColorStop(0, T(tone - 0.18));
    gr.addColorStop(0.45, T(tone));
    gr.addColorStop(1, T(tone + 0.08));
    petalPath(g, rad * 0.56, len, 0.13);
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = T(tone - 0.16, 0.5);
    g.lineWidth = rad * 0.04;
    g.stroke();
    g.strokeStyle = T(tone - 0.08, 0.3);
    g.lineWidth = rad * 0.02;
    g.beginPath();
    g.moveTo(0, len * 0.1);
    g.lineTo(0, len * 0.75);
    g.stroke();
    g.restore();
  }
  g.fillStyle = T(tone - 0.32);
  g.beginPath();
  g.arc(0, 0, rad * 0.17, 0, TAU);
  g.fill();
  g.lineWidth = rad * 0.03;
  for (let i = 0; i < 13; i++) {
    const a = R() * TAU;
    const l = rad * (0.24 + R() * 0.16);
    g.strokeStyle = T(tone + 0.12, 0.75);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * l, Math.sin(a) * l);
    g.stroke();
    g.fillStyle = T(tone + 0.32, 0.95);
    g.beginPath();
    g.arc(Math.cos(a) * l, Math.sin(a) * l, rad * 0.045, 0, TAU);
    g.fill();
  }
  g.restore();
}

function stalk(g, T, x0, y0, x1, y1, w, tone) {
  g.strokeStyle = T(tone);
  g.lineWidth = w;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x0, y0);
  g.quadraticCurveTo((x0 + x1) / 2 + (y1 - y0) * 0.12, (y0 + y1) / 2, x1, y1);
  g.stroke();
}

function bud(g, T, x, y, a, s, tone) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  const gr = g.createLinearGradient(0, -s, 0, s);
  gr.addColorStop(0, T(tone - 0.12));
  gr.addColorStop(1, T(tone + 0.14));
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(0, s * 0.3, s * 0.55, s, 0, 0, TAU);
  g.fill();
  g.fillStyle = T(0.2);
  g.beginPath();
  g.moveTo(-s * 0.5, -s * 0.2);
  g.lineTo(0, -s * 0.9);
  g.lineTo(s * 0.5, -s * 0.2);
  g.closePath();
  g.fill();
  g.restore();
}

function lobes(g, T, x, y, r, tone) {
  g.fillStyle = T(tone);
  for (let k = 0; k < 5; k++) {
    const b = (k / 5) * TAU + x * 7;
    g.beginPath();
    g.arc(x + Math.cos(b) * r * 0.5, y + Math.sin(b) * r * 0.5, r * 0.55, 0, TAU);
    g.fill();
  }
  g.fillStyle = T(tone - 0.25);
  g.beginPath();
  g.arc(x, y, r * 0.18, 0, TAU);
  g.fill();
}

const SPRITES = [
  // BLOSSOM: an open flower, face on.
  (g, T, R) => flower(g, T, R, 0, 0, 0.94, 1, 0.3, 0.56),
  // BLOSSOM2: a flower turned away on its stalk.
  (g, T, R) => {
    stalk(g, T, 0.05, -0.95, 0, -0.05, 0.07, 0.3);
    flower(g, T, R, 0, 0.22, 0.8, 0.55, 0.5, 0.55);
  },
  // CLUSTER: four flowers and a bud on stalks from one spur.
  (g, T, R) => {
    const fl = [
      [-0.45 + R() * 0.1, -0.05 + R() * 0.15, 0.36, 0.7, 0.47],
      [0.42 + R() * 0.1, 0.02 + R() * 0.15, 0.36, 0.85, 0.5],
      [0.05 + R() * 0.1, 0.5 + R() * 0.1, 0.4, 1, 0.58],
      [-0.08 + R() * 0.1, -0.22 + R() * 0.1, 0.33, 0.6, 0.53],
    ];
    for (const f of fl) stalk(g, T, 0, -0.95, f[0], f[1], 0.045, 0.32);
    stalk(g, T, 0, -0.95, -0.62, 0.55, 0.04, 0.32);
    bud(g, T, -0.62, 0.62, 0.5, 0.14, 0.42);
    for (const f of fl) flower(g, T, R, f[0], f[1], f[2], f[3], R() * 3, f[4]);
  },
  // BUD: a spur of buds, some opening.
  (g, T, R) => {
    const b = [[-0.4, 0.3, 0.5], [0.35, 0.42, -0.45], [0, 0.72, 0.05], [0.12, 0.05, -0.2]];
    for (const p of b) stalk(g, T, 0, -0.95, p[0], p[1], 0.05, 0.3);
    for (const p of b) bud(g, T, p[0], p[1], p[2], 0.2 + R() * 0.05, 0.4 + R() * 0.1);
  },
  // BLOOMS: a far-off puff of blossom, tiny flowers lit from above.
  (g, T, R) => {
    const pts = [];
    for (let i = 0; i < 90; i++) {
      const a = R() * TAU;
      const d = Math.sqrt(R());
      pts.push([Math.cos(a) * d * 0.86, Math.sin(a) * d * 0.72 - 0.06, 0.07 + R() * 0.06]);
    }
    pts.sort((p, q) => p[1] - q[1]);
    for (const [x, y, r] of pts) lobes(g, T, x, y, r, 0.3 + ((y + 0.8) / 1.5) * 0.42 + (R() - 0.5) * 0.16);
  },
  // WEEP: one hanging strand of a weeping cherry, flowers thickening toward the tip.
  (g, T, R) => {
    g.strokeStyle = T(0.3, 0.9);
    g.lineWidth = 0.025;
    g.beginPath();
    g.moveTo(0, -0.95);
    g.quadraticCurveTo(0.22, 0, 0.08, 0.95);
    g.stroke();
    for (let i = 0; i < 20; i++) {
      const t = i / 19;
      const x = (1 - t) * (1 - t) * 0 + 2 * (1 - t) * t * 0.22 + t * t * 0.08;
      const y = -0.95 + 1.9 * t;
      const s = (i % 2 ? 1 : -1) * (0.08 + 0.06 * t);
      lobes(g, T, x + s, y, 0.07 + 0.05 * t, 0.42 + R() * 0.25);
    }
  },
  // LENTICEL: the horizontal bands and breathing pores of cherry bark (stamp across a limb).
  (g, T, R) => {
    for (let i = 0; i < 9; i++) {
      const y = -0.9 + R() * 1.8;
      g.fillStyle = T(R() < 0.5 ? 0.3 : 0.68, 0.22);
      g.fillRect(-1, y, 2, 0.05 + R() * 0.12);
    }
    for (let i = 0; i < 26; i++) {
      const y = R() * 1.8 - 0.9;
      const x = (R() - 0.5) * 1.3;
      g.fillStyle = T(R() < 0.55 ? 0.12 : 0.85, 0.8);
      g.beginPath();
      g.ellipse(x, y, 0.12 + R() * 0.4, 0.018 + R() * 0.03, 0, 0, TAU);
      g.fill();
    }
  },
  // IRIS: three falls drooping, three standards up.
  (g, T, R) => {
    const fall = (a, l, tone) => {
      g.save();
      g.translate(0, 0.05);
      g.rotate(a);
      g.fillStyle = T(tone);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-0.3, -l * 0.3, -0.34, -l * 0.9, 0, -l);
      g.bezierCurveTo(0.34, -l * 0.9, 0.3, -l * 0.3, 0, 0);
      g.fill();
      g.fillStyle = T(0.9, 0.8);
      g.beginPath();
      g.ellipse(0, -l * 0.35, 0.05, l * 0.18, 0, 0, TAU);
      g.fill();
      g.restore();
    };
    fall(-1.2, 0.85, 0.42);
    fall(1.15, 0.8, 0.4);
    fall(0.05, 0.92, 0.36);
    const std = (a, tone) => {
      g.save();
      g.translate(0, 0.1);
      g.rotate(a);
      g.fillStyle = T(tone);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-0.22, 0.3, -0.18, 0.7, 0, 0.82);
      g.bezierCurveTo(0.18, 0.7, 0.22, 0.3, 0, 0);
      g.fill();
      g.restore();
    };
    std(0.35, 0.56);
    std(-0.35, 0.6);
    std(0, 0.64);
  },
  // PINEPAD: one cloud-pruned pad of a garden pine, needle tufts lit on top.
  (g, T, R) => {
    g.lineCap = 'round';
    for (let i = 0; i < 110; i++) {
      const x = (R() - 0.5) * 1.8;
      const lim = 0.55 * Math.max(0, 1 - (x / 0.92) ** 2);
      const y = (R() - 0.35) * 2 * lim * 0.8;
      const tone = 0.22 + ((y + 0.5) / 1.0) * 0.55 + (R() - 0.5) * 0.12;
      g.strokeStyle = T(tone, 0.9);
      g.lineWidth = 0.035;
      for (let k = 0; k < 5; k++) {
        const a = -1.2 + k * 0.6 + (R() - 0.5) * 0.3;
        g.beginPath();
        g.moveTo(x, y - 0.06);
        g.lineTo(x + Math.sin(a) * 0.17, y - 0.06 + Math.cos(a) * 0.17);
        g.stroke();
      }
    }
  },
  // SHIDE: a zigzag paper streamer.
  (g, T) => {
    g.fillStyle = T(0.72);
    g.beginPath();
    g.moveTo(-0.15, 0.95);
    g.lineTo(0.25, 0.95);
    g.lineTo(0.25, 0.45);
    g.lineTo(0.45, 0.45);
    g.lineTo(0.45, -0.1);
    g.lineTo(0.25, -0.1);
    g.lineTo(0.25, -0.55);
    g.lineTo(0.4, -0.55);
    g.lineTo(0.4, -0.95);
    g.lineTo(0.0, -0.95);
    g.lineTo(0.0, -0.45);
    g.lineTo(-0.2, -0.45);
    g.lineTo(-0.2, 0.05);
    g.lineTo(0.0, 0.05);
    g.lineTo(0.0, 0.45);
    g.lineTo(-0.15, 0.45);
    g.closePath();
    g.fill();
    g.strokeStyle = T(0.45, 0.6);
    g.lineWidth = 0.04;
    g.stroke();
  },
  // SPRAY: a zigzag twig carrying flowers and buds, the tip still in bud.
  (g, T, R) => {
    const pts = [[0, -0.95], [0.1, -0.5], [-0.06, -0.08], [0.08, 0.3], [0.0, 0.62]];
    g.lineCap = 'round';
    for (let i = 0; i < pts.length - 1; i++) {
      g.strokeStyle = T(0.22);
      g.lineWidth = 0.07 - i * 0.012;
      g.beginPath();
      g.moveTo(pts[i][0], pts[i][1]);
      g.lineTo(pts[i + 1][0], pts[i + 1][1]);
      g.stroke();
    }
    bud(g, T, 0.0, 0.72, 0.1, 0.13, 0.42);
    for (let i = 1; i < 5; i++) {
      const [x, y] = pts[i];
      const s = i % 2 ? 1 : -1;
      const n = i === 4 ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const ox = s * (0.2 + k * 0.18) + (R() - 0.5) * 0.08;
        stalk(g, T, x, y, x + ox, y + 0.05 + k * 0.08, 0.03, 0.3);
        flower(g, T, R, x + ox, y + 0.06 + k * 0.08, 0.2 + 0.03 * (4 - i), 0.6 + R() * 0.4, R() * 3, 0.48 + R() * 0.12);
      }
    }
  },
  // ROPE: twisted straw rope, laid along its length.
  (g, T) => {
    g.fillStyle = T(0.55);
    g.fillRect(-0.6, -1, 1.2, 2);
    g.strokeStyle = T(0.28, 0.9);
    g.lineWidth = 0.09;
    for (let y = -1.2; y < 1.2; y += 0.26) {
      g.beginPath();
      g.moveTo(-0.6, y);
      g.quadraticCurveTo(0, y + 0.1, 0.6, y + 0.28);
      g.stroke();
    }
    g.fillStyle = T(0.85, 0.35);
    g.fillRect(-0.45, -1, 0.25, 2);
  },
];

/* ---------- where things are ---------- */

function layout(env) {
  const por = env.portrait;
  // How wide the landscape tree is drawn: full at 16:9 and wider, narrower toward 4:3.
  const kx = por ? 1 : clamp(env.W / 1.78, 0.62, 1);
  return {
    por,
    kx,
    tx: por ? env.x0 - 0.01 : Math.max(-0.72, env.x0 + 0.16 * kx), // the cherry's trunk
    torii: por ? env.x1 - 0.09 : Math.min(0.4, env.x1 - 0.2),
    moon: por ? env.x1 - 0.075 : Math.min(0.47, env.x1 - 0.12),
  };
}

// The near bank the cherry stands on: its water's edge.
function bankH(x, L) {
  const r = (x - L.tx) / L.kx;
  return 0.215 - 0.24 * smooth(-0.08, 0.62, r) + 0.03 * (1 - smooth(-0.7, -0.1, r)) + 0.02 * (fbm1(x * 6 + 2, 3) - 0.5) + 0.007 * (n1(x * 31 + 5) - 0.5);
}

// How far a point sits from the timer's ring (< 1 inside the keep-clear zone).
let RING = [0.27, 0.26, 0.54];
const ringD = (x, y) => (x / RING[0]) ** 2 + ((y - RING[2]) / RING[1]) ** 2;

/* ---------- far away ---------- */

// The far snow massif: a main summit right of centre, a shoulder and a col to its left, a lesser
// eastern top and a long western ridge, crests roughened by ridged noise.
const cone = (x, c, wl, wr) => Math.max(0, 1 - Math.abs(x - c) / (x < c ? wl : wr));
const peakH = (x) => {
  const m = Math.max(
    0.172 * Math.pow(cone(x, 0.25, 0.21, 0.28), 1.5),
    0.088 * Math.pow(cone(x, 0.1, 0.2, 0.19), 1.3),
    0.068 * Math.pow(cone(x, 0.5, 0.13, 0.22), 1.2),
    0.045 * cone(x, -0.2, 0.32, 0.28),
  );
  return 0.36 + m + (0.022 * (ridge1(x * 7 + 1.9, 4) - 0.45) + 0.006 * (n1(x * 41) - 0.5)) * Math.min(1, m * 12);
};
const snowLine = (x) => 0.443 + 0.022 * fbm1(x * 6 + 1, 3) + 0.01 * (fbm1(x * 29, 2) - 0.5);

function peak(P, env) {
  const d = 0.87;
  P.ridge(peakH, 0.32, { cb: '#86849f', ct: '#a2a0bd', yb: 0.36, yt: 0.52, d, lit: 0.9, slope: 0.55, span: 0.03 });
  // Snowfields over the upper slopes, and couloirs of snow running down below the line.
  const dx = env.px * 2;
  const st = { d, lit: 1, aa: false };
  for (let x = -0.5; x < 0.8; x += dx) {
    const top = peakH(x);
    const g = fbm1(x * 34 + 7, 2);
    const line = snowLine(x) - (g > 0.62 ? (g - 0.62) * 0.11 : 0);
    if (top <= line + 0.002) continue;
    const sl = (peakH(x + 0.012) - peakH(x - 0.012)) / 0.024;
    st.nx = clamp(-sl * 0.9, -0.85, 0.85);
    st.ny = 0.45;
    st.c = '#d4d7e6';
    st.c2 = '#f4f5fb';
    P.rect(x, line, x + dx, top, st);
  }
  // Rock ribs: from points along the crest, down the fall line, branching as they spread out,
  // each with a lit and a shaded flank.
  P.seed(5);
  const rib = (x, y, a, len, w, gen) => {
    const pts = [[x, y]];
    const step = 0.007;
    for (let s = 0; s < len; s += step) {
      a = clamp(a + P.r(-0.15, 0.15), -0.6, 0.6);
      x += Math.sin(a) * step;
      y -= Math.cos(a) * step;
      pts.push([x, y]);
      if (y < 0.405) break;
      if (gen < 2 && P.rnd() < 0.07) rib(x, y, a + P.r(0.35, 0.7) * (P.rnd() < 0.5 ? -1 : 1), (len - s) * 0.6, w * 0.65, gen + 1);
    }
    if (pts.length > 2) roundLimb(P, pts, (t) => w * (0.3 + 0.7 * Math.sin(Math.PI * (0.12 + 0.88 * t))), "#a3a1bd", { k: 3, d, lit: 0.85, sub: 4 });
  };
  for (let x = -0.2; x < 0.68; x += P.r(0.006, 0.018)) {
    const top = peakH(x);
    if (top < 0.445) continue;
    const sl = (peakH(x + 0.01) - peakH(x - 0.01)) / 0.02;
    // Ribs lean away from the summit they fall from.
    rib(x, top - 0.003, clamp(-sl * 0.3, -0.35, 0.35), P.r(0.02, 0.08) * Math.min(1, (top - 0.44) * 14), P.r(0.0025, 0.0055), 0);
  }
  // Wind streaks and shadowed runnels in the snow.
  P.seed(3);
  P.mode(MODE.GLAZE);
  const ws = { a: 0.3 };
  for (let i = 0; i < 260; i++) {
    const x = P.r(-0.1, 0.65);
    const top = peakH(x);
    const line = snowLine(x);
    if (top < line + 0.006) continue;
    const y = P.r(line, top - 0.003);
    const sl = (peakH(x + 0.01) - peakH(x - 0.01)) / 0.02;
    const len = P.r(0.006, 0.02);
    const rot = -clamp(sl * 0.3, -0.4, 0.4);
    ws.c = P.rnd() < 0.6 ? "#b9bdd4" : "#fbfbff";
    ws.c2 = ws.c;
    P.sprout(x, y - len * 0.5, P.r(0.0015, 0.004), len, rot, SPR.STROKE, ws);
  }
  P.mode(MODE.PAINT);
  // Gullies and faces on the rock below the snow.
  P.seed(4);
  P.mode(MODE.GLAZE);
  const gs = { a: 0.4 };
  for (let i = 0; i < 240; i++) {
    const x = P.r(-0.35, 0.75);
    const top = Math.min(peakH(x), snowLine(x));
    if (top < 0.385) continue;
    const y = top - P.r(0.002, 0.04);
    const sl = (peakH(x + 0.012) - peakH(x - 0.012)) / 0.024;
    const len = P.r(0.012, 0.04);
    const rot = -clamp(sl * 0.45, -0.6, 0.6);
    gs.c = P.rnd() < 0.6 ? '#73718f' : '#aeacc6';
    gs.c2 = gs.c;
    P.sprout(x + Math.sin(rot) * len * 0.5, y - Math.cos(rot) * len, P.r(0.003, 0.008), len, rot, SPR.DRY, gs);
  }
  P.mode(MODE.PAINT);
  // A forested skirt along its foot, its upper edge ragged, fading down into the valley mist.
  P.seed(6);
  const skirt = (x) => Math.min(peakH(x) - 0.008, 0.392 + 0.016 * fbm1(x * 9 + 2, 3));
  const fs = { d: 0.84, ny: 0.5, tr: 0.15 };
  for (let i = 0; i < 2600 * env.W; i++) {
    const x = P.r(env.x0 - 0.02, env.x1 + 0.02);
    const top = skirt(x);
    if (top < 0.35) continue;
    const f = Math.pow(P.rnd(), 1.3);
    const y = top - f * (top - 0.345);
    const c = mixc('#4b5f6c', '#71858e', clamp(1 - f * 1.2 + P.r(-0.2, 0.2)));
    fs.c = mul(c, 0.92);
    fs.c2 = c;
    fs.lit = 0.95 - f * 0.4;
    fs.nx = P.r(-0.4, 0.4);
    const s = P.r(0.005, 0.01);
    P.dab(x, y + s * 0.3, s * 1.2, s, 0, P.rnd() < 0.7 ? SPR.PUFF : SPR.SPECK2, fs);
  }
  P.mode(MODE.DEPTH);
  for (let i = 0; i < 30; i++) P.soft(P.r(env.x0 - 0.2, env.x1 + 0.2), P.r(0.35, 0.372), P.r(0.12, 0.3), P.r(0.01, 0.02), { d: 0.95, a: 0.7 });
  P.mode(MODE.PAINT);
}

function ranges(P, env) {
  const h1 = (x) => 0.345 + 0.04 * ridge1(x * 2.3 + 11, 4) + 0.01 * fbm1(x * 9, 2);
  P.ridge(h1, 0.28, { cb: '#8288ac', ct: '#9b9ebf', yb: 0.3, yt: 0.4, d: 0.8, lit: 0.85, slope: 0.35 });
  P.mode(MODE.DEPTH);
  P.seed(7);
  for (let i = 0; i < 30; i++) P.soft(P.r(env.x0 - 0.2, env.x1 + 0.2), P.r(0.33, 0.355), P.r(0.15, 0.35), P.r(0.012, 0.025), { d: 0.92, a: 0.6 });
  P.mode(MODE.PAINT);
  // Foothills in the valley haze, furred with woods and a few clouds of blossom.
  const h2 = (x) => 0.316 + 0.028 * fbm1(x * 3.1 + 4, 4) + 0.006 * n1(x * 22);
  P.ridge(h2, 0.27, { cb: '#7a9196', ct: '#8ca3a4', yb: 0.29, yt: 0.35, d: 0.68, lit: 0.85, slope: 0.6 });
  P.seed(8);
  const st = { d: 0.66, tr: 0.2 };
  for (let i = 0; i < 1700 * env.W; i++) {
    const x = P.r(env.x0 - 0.05, env.x1 + 0.05);
    const f = Math.pow(P.rnd(), 1.5);
    const y = h2(x) - f * 0.03;
    const s = P.r(0.006, 0.012);
    const pink = fbm2(x * 6, y * 20, 2) > 0.6 && P.rnd() < 0.55;
    const c = pink ? mixc('#d8b6c6', '#efd5de', P.rnd()) : mixc('#6c8784', '#9ab1a6', clamp(1 - f + P.r(-0.3, 0.3)));
    st.c = mul(c, 0.9);
    st.c2 = c;
    st.lit = 1 - f * 0.4;
    st.nx = P.r(-0.5, 0.5);
    st.ny = 0.6;
    P.dab(x, y + s * 0.3, s * 1.3, s, 0, pink ? S.BLOOMS : SPR.PUFF, st);
  }
  P.mode(MODE.DEPTH);
  P.seed(9);
  for (let i = 0; i < 34; i++) P.soft(P.r(env.x0 - 0.2, env.x1 + 0.2), P.r(0.29, 0.305), P.r(0.12, 0.3), P.r(0.008, 0.016), { d: 0.85, a: 0.7 });
  P.mode(MODE.PAINT);
}

// Patchwork hills: fields and hedges, a few blossom trees.
function patchwork(P, env) {
  const h = (x) => 0.291 + 0.013 * fbm1(x * 2.2 + 9, 3);
  P.ridge(h, WATER, { cb: '#7f9a6b', ct: '#97ad7c', yb: 0.27, yt: 0.3, d: 0.56, lit: 0.95, slope: 0.4 });
  P.seed(11);
  const fields = ['#a3b673', '#8ea862', '#b8bd7e', '#7f9d64', '#9fb08a', '#c4c08a'];
  const st = { d: 0.55, lit: 1, ny: 0.7, tone: 0.5 };
  for (let i = 0; i < 520 * env.W; i++) {
    const x = P.r(env.x0 - 0.05, env.x1 + 0.05);
    const y = h(x) - P.r(0.002, 0.03);
    const c = fields[(fbm2(x * 9, y * 30, 2) * 6) | 0] || fields[0];
    st.c = c;
    st.c2 = c;
    P.dab(x, y, P.r(0.025, 0.05), P.r(0.003, 0.006), (h(x + 0.01) - h(x - 0.01)) * 2, SPR.KNIFE, st);
  }
  const hedge = { d: 0.54, c: '#556f4c', lit: 0.8, ny: 0.6 };
  const bloom = { d: 0.54, c: '#e6c3cf', lit: 1 };
  for (let i = 0; i < 260 * env.W; i++) {
    const x = P.r(env.x0, env.x1);
    const y = h(x) - P.r(0.004, 0.03);
    const b = P.rnd() < 0.15;
    P.dab(x, y, P.r(0.006, 0.012), 0.004, 0, b ? S.BLOOMS : SPR.SPECK2, b ? bloom : hedge);
  }
}

/* ---------- woods: blossom, pine and fresh green, as far-off masses ---------- */

const WOOD_KIND = [
  { c: ramp([[0, '#9c7088'], [0.5, '#d6a6b8'], [1, '#f6dfe6']], 16), spr: S.BLOOMS, tr: 0.55 },
  { c: ramp([[0, '#2f4636'], [0.5, '#46634a'], [1, '#78946a']], 16), spr: S.PINEPAD, tr: 0.2 },
  { c: ramp([[0, '#4f6c3a'], [0.5, '#7f9f55'], [1, '#bcd283']], 16), spr: SPR.PUFF, tr: 0.6 },
];

// Fills below the line top(x), down `deep`, with crowns: kind by patches of noise (k: seed).
function woodland(P, top, x0, x1, deep, n, d, k, sz) {
  const st = { d };
  for (let i = 0; i < n; i++) {
    const x = P.r(x0, x1);
    const f = Math.pow(P.rnd(), 1.3);
    const y = top(x) - f * deep;
    const z = fbm2(x * 7 + k, y * 9, 2);
    const kind = WOOD_KIND[z > 0.5 ? 0 : z < 0.38 ? 1 : 2];
    const v = clamp(0.95 - f * 0.7 + P.r(-0.2, 0.15));
    const c = pickR(kind.c, v);
    tint(st, c, 0.9, c, 1.05);
    st.lit = 0.5 + 0.5 * v;
    st.tr = kind.tr;
    st.nx = P.r(-0.5, 0.5);
    st.ny = 0.55;
    const s = sz * P.r(0.7, 1.3);
    P.dab(x, y + s * 0.25, s * (kind.spr === S.PINEPAD ? 1.7 : 1.3), s * (kind.spr === S.PINEPAD ? 0.6 : 1), P.r(-0.15, 0.15), kind.spr, st);
  }
}

/* ---------- the garden hill and its pagoda ---------- */

const HILL_X = 0.62;
const hillH = (x) => 0.27 + 0.148 * Math.exp(-Math.pow(Math.abs((x - HILL_X) / 0.23), 2.4)) + 0.003 * fbm1(x * 40, 2);

// A five-storey pagoda: dark timber storeys with railed balconies, broad tiled roofs whose eaves
// sag and then sweep up to sharp corners hung with wind bells, and a bronze spire of nine rings.
function pagoda(P, x, y0, H, d) {
  const wood = '#583a30';
  const post = '#43291f';
  const plaster = '#e3d9c7';
  const roof = '#383a41';
  const rail = '#6e4535';
  // Stone plinth and its steps.
  P.rect(x - H * 0.16, y0 - 0.003, x + H * 0.16, y0 + H * 0.03, { c: '#948f84', c2: '#b9b3a6', d, lit: 0.9, ny: 0.4 });
  P.rect(x - H * 0.05, y0 - 0.006, x + H * 0.05, y0 - 0.002, { c: '#aaa497', d, lit: 0.9, ny: 0.6 });
  let y = y0 + H * 0.03;
  const story = H * 0.13;
  for (let i = 0; i < 5; i++) {
    const f = 1 - i * 0.075;
    const bw = H * 0.082 * f;
    const bh = story * (i === 0 ? 0.5 : 0.34);
    // Walls: timber frame, plaster panels, posts, a lit door.
    P.rect(x - bw, y, x + bw, y + bh, { c: wood, d, lit: 0.55 });
    P.rect(x - bw * 0.86, y + bh * 0.45, x - bw * 0.42, y + bh * 0.85, { c: plaster, d, lit: 0.55, nx: -0.3 });
    P.rect(x + bw * 0.42, y + bh * 0.45, x + bw * 0.86, y + bh * 0.85, { c: plaster, d, lit: 0.45, nx: 0.3 });
    for (const u of [-1, -0.36, 0.36, 1]) P.rect(x + u * bw - bw * 0.06, y, x + u * bw + bw * 0.06, y + bh, { c: post, d, lit: 0.5 });
    P.rect(x - bw * 0.24, y + bh * 0.08, x + bw * 0.24, y + bh * 0.82, { c: '#7a4a32', d, lit: 0.5, em: 0.9 });
    P.rect(x - bw * 0.02, y + bh * 0.08, x + bw * 0.02, y + bh * 0.82, { c: post, d, lit: 0.5 });
    // A railed balcony round the storey: a deck, a top rail, the posts between.
    const rwd = bw * (i === 0 ? 1.55 : 1.35);
    const t1 = Math.max(H * 0.006, 0.0011);
    const rh = Math.max(bh * 0.4, 0.0042);
    P.rect(x - rwd, y - t1 * 0.6, x + rwd, y + t1 * 0.6, { c: '#2e2522', d, lit: 0.5 });
    for (let k = 0; k <= 10; k++) {
      const px = x - rwd + (k / 10) * rwd * 2;
      P.rect(px - t1 * 0.35, y, px + t1 * 0.35, y + rh, { c: rail, d, lit: 0.75 });
    }
    P.rect(x - rwd, y + rh - t1 * 0.5, x + rwd, y + rh + t1 * 0.5, { c: '#8a5a44', d, lit: 0.9, ny: 0.5 });
    P.rect(x - rwd, y + rh * 0.45, x + rwd, y + rh * 0.45 + t1 * 0.45, { c: rail, d, lit: 0.8 });
    y += bh;
    // Bracket sets under the eave, the ends of rafters catching the light.
    P.rect(x - bw * 1.25, y, x + bw * 1.25, y + story * 0.12, { c: '#24201d', d, lit: 0.3 });
    const ry = y + story * 0.1;
    const rw = H * 0.205 * (1 - i * 0.06);
    const rt = story * 0.55;
    const nb = H * 0.082 * (f - 0.075) * 1.1;
    for (let k = -9; k <= 9; k++) {
      const u = k / 9.5;
      const ex = x + u * rw * 0.96;
      const ey = ry + rt * (0.02 + 0.5 * Math.pow(Math.abs(u), 4));
      P.rect(ex - H * 0.002, ey - H * 0.004, ex + H * 0.002, ey, { c: '#8c7f70', d, lit: 0.8 });
    }
    // The roof: a sagging eave that sweeps up to sharp corners, the tiled slope above it.
    const pts = [];
    for (let k = -10; k <= 10; k++) {
      const u = k / 10;
      pts.push([x + u * rw, ry + rt * (0.02 + 0.52 * Math.pow(Math.abs(u), 4))]);
    }
    pts.push([x + rw * 1.04, ry + rt * 0.66]);
    pts.push([x + rw * 0.82, ry + rt * 0.64]);
    pts.push([x + nb * 1.4, ry + rt * 0.94]);
    pts.push([x + nb, ry + rt]);
    pts.push([x - nb, ry + rt]);
    pts.push([x - nb * 1.4, ry + rt * 0.94]);
    pts.push([x - rw * 0.82, ry + rt * 0.64]);
    pts.push([x - rw * 1.04, ry + rt * 0.66]);
    P.poly(pts, { c: roof, d, lit: 0.9, ny: 0.65 });
    for (let k = -6; k <= 6; k++) {
      const u = k / 6.8;
      P.line(x + u * rw * 0.84, ry + rt * (0.06 + 0.5 * Math.pow(Math.abs(u), 4)), x + u * nb * 1.3, ry + rt * 0.95, H * 0.0026, { c: '#23252b', d, lit: 0.8, a: 0.6 });
    }
    // Pale fascia along the eave, hip ridges up to the storey above, a bell at each corner.
    for (let k = -10; k < 10; k++) {
      const a = pts[k + 10];
      const b = pts[k + 11];
      P.line(a[0], a[1], b[0], b[1], H * 0.006, { c: '#85868e', d, lit: 1, ny: 0.3 });
    }
    for (const s of [-1, 1]) {
      P.line(x + s * rw * 1.03, ry + rt * 0.64, x + s * nb * 1.2, ry + rt * 0.97, H * 0.006, { c: '#6c6d75', d, lit: 1, ny: 0.6 });
      P.line(x + s * rw * 1.03, ry + rt * 0.64, x + s * rw * 1.03, ry + rt * 0.5, H * 0.0025, { c: '#3a3430', d, lit: 0.8 });
      P.disc(x + s * rw * 1.03, ry + rt * 0.46, H * 0.006, H * 0.008, { c: '#8a7442', d, lit: 0.9 });
    }
    y = ry + rt * 0.92;
  }
  // The spire: its base, nine bronze rings, the water flame and the jewel.
  const sw = H * 0.007;
  P.rect(x - sw * 2.6, y, x + sw * 2.6, y + H * 0.022, { c: '#4a4448', d, lit: 0.8, ny: 0.4 });
  P.rect(x - sw, y, x + sw, y + H * 0.3, { c: '#5d5140', d, lit: 0.8 });
  for (let k = 0; k < 9; k++) {
    const yy = y + H * (0.035 + k * 0.019);
    const r = sw * (2.8 - k * 0.08);
    P.rect(x - r, yy, x + r, yy + H * 0.006, { c: '#7d6b4c', d, lit: 0.95, ny: 0.5 });
  }
  for (const s of [-1, 1]) P.line(x, y + H * 0.215, x + s * sw * 3, y + H * 0.255, H * 0.003, { c: '#7d6b4c', d, lit: 0.95 });
  P.disc(x, y + H * 0.235, sw * 2.2, sw * 2.6, { c: '#7b6a4b', d, lit: 0.9 });
  P.disc(x, y + H * 0.285, sw * 1.3, sw * 1.7, { c: '#8a7752', d, lit: 1 });
  P.line(x, y + H * 0.3, x, y + H * 0.32, sw * 0.8, { c: '#8a7752', d, lit: 1 });
}

function gardenHill(P, env) {
  const d = 0.46;
  P.ridge(hillH, WATER, { cb: '#526f46', ct: '#7a9562', yb: 0.27, yt: 0.42, d, lit: 0.9, slope: 0.9 });
  P.seed(13);
  // Woods over the hill, thinning into a clearing at the top where the pagoda stands.
  const top = (x) => hillH(x) + 0.004;
  const st = { d: d - 0.005 };
  const n = 2600;
  for (let i = 0; i < n; i++) {
    const x = P.r(HILL_X - 0.42, HILL_X + 0.42);
    const f = Math.pow(P.rnd(), 1.2);
    const y = top(x) - f * 0.16;
    if (y < 0.268) continue;
    const clear = Math.abs(x - HILL_X) < 0.06 && y > hillH(x) - 0.025;
    if (clear && P.rnd() < 0.85) continue;
    const z = fbm2(x * 9 + 3, y * 11, 2);
    const kind = WOOD_KIND[z > 0.55 ? 0 : z < 0.42 ? 1 : 2];
    const v = clamp(0.9 - f * 0.5 + P.r(-0.25, 0.15));
    const c = pickR(kind.c, v);
    tint(st, c, 0.9, c, 1.05);
    st.lit = 0.5 + 0.5 * v;
    st.tr = kind.tr;
    st.nx = P.r(-0.5, 0.5);
    st.ny = 0.55;
    const s = P.r(0.008, 0.016);
    P.dab(x, y, s * (kind.spr === S.PINEPAD ? 1.8 : 1.3), s * (kind.spr === S.PINEPAD ? 0.6 : 1), P.r(-0.15, 0.15), kind.spr, st);
  }
  // A formal garden at the foot: stone-walled terraces of clipped shrubs and azaleas.
  for (let k = 0; k < 3; k++) {
    const ty = 0.277 + k * 0.016;
    const xa = HILL_X - 0.3 + k * 0.03;
    const xb = HILL_X - 0.12 - k * 0.02;
    for (let x = xa; x < xb; x += 0.0025) P.rect(x, ty - 0.004, x + 0.0026, ty, { c: mixc('#a8a494', '#c9c4b3', P.rnd()), d: d - 0.01, lit: 0.8, ny: -0.2 });
    for (let x = xa + 0.004; x < xb; x += P.r(0.006, 0.011)) {
      const s = P.r(0.005, 0.009);
      const az = P.rnd() < 0.4;
      const c = az ? mixc('#c46a78', '#dc8c96', P.rnd()) : mixc('#3e5c3d', '#5a7b4b', P.rnd());
      P.dab(x, ty + s * 0.4, s * 1.4, s, 0, az ? S.BLOOMS : SPR.PUFF, { c: mul(c, 0.9), c2: az ? '#eeb0b6' : '#86a66a', d: d - 0.01, lit: 0.9, ny: 0.6 });
    }
  }
  // The lantern path climbing to the pagoda.
  const path = [[HILL_X - 0.2, 0.27], [HILL_X - 0.08, 0.3], [HILL_X - 0.14, 0.33], [HILL_X - 0.035, 0.362], [HILL_X - 0.09, 0.39], [HILL_X - 0.012, 0.41]];
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i];
    const [bx, by] = path[i + 1];
    // Stone steps, glimpsed between the trees.
    const len = Math.hypot(bx - ax, by - ay);
    for (let f = 0; f < 1; f += 0.0035 / len) {
      if (fbm1((ax + f * (bx - ax)) * 60 + i * 7, 2) < 0.32) continue;
      const sx = lerp(ax, bx, f);
      const sy = lerp(ay, by, f);
      P.rect(sx - 0.003, sy - 0.0011, sx + 0.003, sy + 0.0011, { c: P.rnd() < 0.5 ? '#d6ccb4' : '#b9b09a', d: d - 0.02, lit: 1, ny: 0.8 });
      P.rect(sx - 0.003, sy - 0.0016, sx + 0.003, sy - 0.0011, { c: '#6f675a', d: d - 0.02, lit: 0.6 });
    }
    for (let k = 0; k < 2; k++) {
      const f = (k + 0.5) / 2;
      const lx = lerp(ax, bx, f) + 0.004;
      const ly = lerp(ay, by, f) + 0.001;
      P.rect(lx - 0.0012, ly, lx + 0.0012, ly + 0.0045, { c: '#a49d8e', d: d - 0.03, lit: 0.8 });
      P.rect(lx - 0.0018, ly + 0.0045, lx + 0.0018, ly + 0.0068, { c: '#f2d9a8', d: d - 0.03, lit: 0.8, em: 1 });
      P.rect(lx - 0.0024, ly + 0.0068, lx + 0.0024, ly + 0.0084, { c: '#6f6a62', d: d - 0.03, lit: 0.9 });
    }
    // Trees overhang the path here and there.
    for (let k = 0; k < 6; k++) {
      const f = P.rnd();
      const c = pickR(WOOD_KIND[P.rnd() < 0.5 ? 1 : 2].c, P.r(0.3, 0.8));
      P.dab(lerp(ax, bx, f) + P.r(-0.01, 0.01), lerp(ay, by, f) + P.r(0.0, 0.01), 0.012, 0.01, 0, SPR.PUFF, { c, d: d - 0.025, lit: 0.8, tr: 0.4 });
    }
  }
  // Old cedars and a pine about the pagoda.
  for (const [px, s] of [[HILL_X - 0.075, 0.038], [HILL_X + 0.078, 0.042], [HILL_X - 0.135, 0.034]]) farCedar(P, px, hillH(px) - 0.008, s, d - 0.01);
  farCherry(P, HILL_X + 0.118, hillH(HILL_X + 0.118) - 0.006, 0.042, d - 0.01, false);
  farCherry(P, HILL_X - 0.105, hillH(HILL_X - 0.105) - 0.006, 0.036, d - 0.01, true);
  farPine(P, HILL_X + 0.165, hillH(HILL_X + 0.165) - 0.006, 0.05, d - 0.01);
  farPine(P, HILL_X + 0.045, hillH(HILL_X + 0.045) - 0.004, 0.032, d - 0.01);
  pagoda(P, HILL_X, hillH(HILL_X) - 0.008, 0.165, d - 0.02);
  P.mode(MODE.DEPTH);
  P.seed(14);
  for (let i = 0; i < 18; i++) P.soft(HILL_X + P.r(-0.4, 0.4), P.r(0.272, 0.3), P.r(0.08, 0.2), P.r(0.008, 0.016), { d: 0.7, a: 0.7 });
  P.mode(MODE.PAINT);
}

/* ---------- the far shore ---------- */

const shoreH = (x) => WATER + 0.014 + 0.007 * fbm1(x * 4.3 + 1, 3);

function farCherry(P, x, y0, s, d, weeping) {
  const bark = { c: '#4a3836', d, lit: 0.7 };
  const cy = y0 + s * (weeping ? 0.85 : 0.62);
  P.limb([[x, y0], [x + s * 0.04, y0 + s * 0.22], [x - s * 0.02, y0 + s * 0.38]], s * 0.11, s * 0.065, bark);
  for (let k = 0; k < 4; k++) {
    const a = (k - 1.5) * 0.7 + P.r(-0.2, 0.2);
    P.limb([[x, y0 + s * 0.32], [x - Math.sin(a) * s * 0.35, y0 + s * (0.45 + Math.cos(a) * 0.1)], [x - Math.sin(a) * s * 0.75, cy - s * 0.05]], s * 0.045, s * 0.015, bark);
  }
  const rx = s * (weeping ? 0.62 : 1.1);
  const ry = s * (weeping ? 0.42 : 0.4);
  const st = { d, tr: 0.55 };
  // Sub-clumps, each lit from above.
  const nsub = weeping ? 4 : 6;
  const subs = [];
  for (let j = 0; j < nsub; j++) subs.push([P.r(-0.75, 0.75), P.r(-0.35, 0.55), P.r(0.35, 0.55)]);
  subs.sort((a, b) => a[1] - b[1]);
  for (const [sx, sy, sr] of subs) {
    const n = Math.round(14 + sr * s * 900);
    for (let i = 0; i < n; i++) {
      const a = P.rnd() * TAU;
      const q = Math.sqrt(P.rnd());
      const ux = Math.cos(a) * q;
      const uy = Math.sin(a) * q;
      const k = clamp(0.2 + 0.45 * (uy * 0.5 + 0.5) + 0.25 * (sy + 0.35) + P.r(-0.15, 0.15));
      const c = pickR(FAR_BLOOM, k);
      tint(st, c, 0.9, c, 1.04);
      st.lit = 0.45 + 0.55 * k;
      st.nx = (sx + ux * sr) * 0.6;
      st.ny = 0.3 + uy * 0.5;
      const sz = s * P.r(0.13, 0.22);
      P.dab(x + (sx + ux * sr) * rx, cy + (sy + uy * sr * 0.8) * ry, sz * 1.2, sz, 0, S.BLOOMS, st);
    }
  }
  if (weeping) {
    for (let i = 0; i < 24 + s * 260; i++) {
      const a = P.r(-1.35, 1.35);
      const hx = x + Math.sin(a) * rx;
      const hy = cy + Math.cos(a) * ry * 0.9;
      const len = s * P.r(0.35, 0.75) * (0.5 + 0.5 * Math.abs(Math.sin(a)));
      const c = pickR(FAR_BLOOM, P.r(0.25, 0.85));
      P.sprout(hx, hy, len * 0.22, len, Math.PI + P.r(-0.1, 0.1) - Math.sin(a) * 0.1, S.WEEP, { c: mul(c, 0.9), c2: c, d, lit: 0.8, tr: 0.6 });
    }
  }
}

function farPine(P, x, y0, s, d) {
  const bark = { c: '#4b3c34', d, lit: 0.75 };
  const lean = P.r(-0.35, 0.35) * s;
  const pts = [[x, y0], [x + lean * 0.5 + s * 0.07, y0 + s * 0.28], [x + lean - s * 0.06, y0 + s * 0.58], [x + lean * 1.3 + s * 0.03, y0 + s * 0.86]];
  P.limb(pts, s * 0.075, s * 0.035, bark);
  const st = { d, lit: 0.85, ny: 0.6, tr: 0.2 };
  const pads = [];
  for (let k = 0; k < 5; k++) {
    const p = along(curve(pts, 4), Math.min(1, 0.32 + k * 0.16));
    const side = k % 2 ? 1 : -1;
    const ex = p.x + side * s * P.r(0.2, 0.42) * (1 - k * 0.12);
    const ey = p.y + s * P.r(-0.02, 0.06);
    P.limb([[p.x, p.y], [lerp(p.x, ex, 0.5), ey + s * 0.04], [ex, ey]], s * 0.03, s * 0.012, bark);
    pads.push([ex, ey, s * P.r(0.32, 0.46) * (1.1 - k * 0.12)]);
  }
  pads.push([pts[3][0], pts[3][1] + s * 0.04, s * 0.32]);
  for (const [ex, ey, pw] of pads) {
    for (let j = 0; j < 3; j++) {
      const c = mixc('#2f4a38', '#4a6646', P.rnd());
      st.c = c;
      st.c2 = mixc(c, '#8aa46a', 0.6);
      st.lit = 0.6 + j * 0.2;
      P.dab(ex + P.r(-0.2, 0.2) * pw, ey + pw * (0.08 + j * 0.06), pw * (1 - j * 0.2), pw * 0.4, P.r(-0.1, 0.1), S.PINEPAD, st);
    }
  }
}

function farGreen(P, x, y0, s, d) {
  const bark = { c: '#4d4236', d, lit: 0.75 };
  P.limb([[x, y0], [x + s * 0.05, y0 + s * 0.4], [x - s * 0.02, y0 + s * 0.8]], s * 0.06, s * 0.025, bark);
  for (let i = 0; i < 56; i++) {
    const a = P.r(-1.45, 1.45);
    const hx = x + Math.sin(a) * s * 0.42;
    const hy = y0 + s * (0.78 + Math.cos(a) * 0.22);
    const c = mixc('#7f9a5c', '#b6c68a', P.rnd());
    P.sprout(hx, hy, s * 0.14, s * P.r(0.45, 0.8), Math.PI + P.r(-0.08, 0.08), SPR.NEEDLE2, { c: mul(c, 0.82), c2: c, d, lit: 0.85, tr: 0.75 });
  }
}

// A Japanese cedar: a tall dark spire, a few together make the shore's vertical accents.
const CEDAR = ramp([[0, '#24382c'], [0.5, '#3a5440'], [1, '#6d8662']], 16);
function farCedar(P, x, y0, s, d) {
  const h = s * P.r(1.4, 1.9);
  P.limb([[x, y0], [x + s * 0.01, y0 + h * 0.8]], s * 0.06, s * 0.02, { c: '#4a3a32', d, lit: 0.75 });
  const st = { d, tr: 0.2 };
  for (let i = 0; i < 130; i++) {
    const t = Math.pow(P.rnd(), 0.8);
    const y = y0 + h * (0.18 + t * 0.82);
    const w = s * 0.36 * Math.pow(1 - t, 0.8) + s * 0.05;
    const u = P.r(-1, 1);
    const k = clamp(0.25 + 0.4 * t + (u < 0 ? 0.15 : -0.05) + P.r(-0.15, 0.15));
    const c = pickR(CEDAR, k);
    tint(st, c, 0.85, c, 1.08);
    st.lit = 0.5 + 0.5 * k;
    st.nx = u * 0.6;
    st.ny = 0.4;
    P.sprout(x + u * w * 0.7, y - s * 0.05, w * 0.9, s * 0.18, -u * 0.9, SPR.NEEDLE, st);
  }
}

function farShore(P, env, L) {
  const xa = Math.min(-1.25, env.x0 - 0.1);
  const xb = Math.max(1.25, env.x1 + 0.1);
  // The wood behind the shore, then mist at its feet.
  P.seed(16);
  const back = (x) => shoreH(x) + 0.038 + 0.035 * fbm1(x * 2.6 + 7, 3);
  P.ridge((x) => back(x) - 0.014, WATER, { cb: '#5d7656', ct: '#768d6a', yb: WATER, yt: 0.3, d: 0.44, lit: 0.9, slope: 0.4 });
  woodland(P, back, xa, xb, 0.06, Math.round(2800 * (xb - xa)), 0.42, 5, 0.012);
  P.mode(MODE.DEPTH);
  for (let i = 0; i < 40; i++) P.soft(P.r(xa, xb), P.r(WATER + 0.012, WATER + 0.03), P.r(0.08, 0.22), P.r(0.008, 0.016), { d: 0.66, a: 0.6 });
  P.mode(MODE.PAINT);
  P.ridge(shoreH, WATER, { cb: '#4a6340', ct: '#6b8556', yb: WATER, yt: WATER + 0.025, d: 0.36, lit: 0.8, slope: 0.4 });
  // A tea house with lit windows, just across the water.
  const hx = 0.05;
  const hy = shoreH(hx) - 0.003;
  P.rect(hx - 0.03, hy, hx + 0.03, hy + 0.02, { c: '#5a4235', d: 0.34, lit: 0.7 });
  P.rect(hx - 0.026, hy + 0.003, hx - 0.003, hy + 0.016, { c: '#eadbbd', d: 0.34, lit: 0.6, em: 1 });
  P.rect(hx + 0.003, hy + 0.003, hx + 0.026, hy + 0.016, { c: '#eadbbd', d: 0.34, lit: 0.6, em: 1 });
  for (let k = 0; k < 6; k++) P.rect(hx - 0.026 + k * 0.0092, hy + 0.003, hx - 0.0252 + k * 0.0092, hy + 0.016, { c: '#5a4235', d: 0.34, lit: 0.6 });
  P.poly([[hx - 0.045, hy + 0.019], [hx + 0.045, hy + 0.019], [hx + 0.026, hy + 0.034], [hx - 0.026, hy + 0.034]], { c: '#46424a', d: 0.34, lit: 0.9, ny: 0.6 });
  P.line(hx - 0.045, hy + 0.019, hx + 0.045, hy + 0.019, 0.0015, { c: '#7a7680', d: 0.34, lit: 1 });
  // Trees along the shore, in groves of a kind with gaps between where the far wood shows.
  P.seed(17);
  const items = [];
  for (let x = xa; x < xb; ) {
    const k = P.rnd();
    const n = 1 + ((P.rnd() * (k < 0.5 ? 4 : 2)) | 0);
    const s0 = k < 0.5 ? P.r(0.055, 0.12) : P.r(0.05, 0.09);
    for (let i = 0; i < n; i++) {
      const gx = x + i * s0 * P.r(0.55, 0.95);
      if (Math.abs(gx - hx) < 0.055) continue;
      if (Math.abs(gx - L.torii) < 0.06 && P.rnd() < 0.8) continue;
      items.push({ x: gx, k, s: s0 * P.r(0.75, 1.2), d: P.r(0.31, 0.39), dy: P.r(0, 0.008) });
    }
    x += n * s0 * 0.75 + P.r(0.01, 0.09);
  }
  items.sort((a, b) => b.d - a.d);
  for (const it of items) {
    const y0 = shoreH(it.x) - 0.004 + it.dy;
    const s = it.s * (Math.abs(it.x - HILL_X) < 0.3 ? 0.85 : 1);
    if (it.k < 0.5) farCherry(P, it.x, y0, s, it.d, false);
    else if (it.k < 0.64) farCherry(P, it.x, y0, s * 1.1, it.d, true);
    else if (it.k < 0.8) farPine(P, it.x, y0, s * 0.85, it.d);
    else if (it.k < 0.92) farCedar(P, it.x, y0, s, it.d);
    else farGreen(P, it.x, y0, s, it.d);
  }
  // Grass on the shore, in the trees' shade; clumps of clipped shrubs and azaleas.
  P.seed(18);
  const gst = { d: 0.35, tr: 0.4, ny: 0.5 };
  for (let i = 0; i < 1400 * (xb - xa); i++) {
    const x = P.r(xa, xb);
    const y = P.r(WATER + 0.001, shoreH(x));
    const c = pickR(GRASS, P.r(0.25, 0.75));
    tint(gst, c, 0.8, c, 1.05);
    gst.lit = P.r(0.4, 0.9);
    P.sprout(x, y, 0.006, P.r(0.004, 0.008), P.r(-0.4, 0.4), SPR.TUFT, gst);
  }
  for (let x = xa; x < xb; x += P.r(0.006, 0.016)) {
    if (Math.abs(x - hx) < 0.035 || fbm1(x * 3.3 + 8, 2) < 0.45) continue;
    const s = P.r(0.006, 0.016);
    const az = fbm1(x * 5 + 3, 2) > 0.58;
    const c = az ? mixc('#c06a7a', '#d9909c', P.rnd()) : mixc('#3c5a3c', '#5c7b4c', P.rnd());
    P.dab(x, shoreH(x) - 0.005 + s * 0.35, s * 1.5, s, 0, az ? S.BLOOMS : SPR.PUFF, { c: mul(c, 0.9), c2: az ? '#f0b8c0' : '#8aa96c', d: 0.33, lit: 0.85, ny: 0.6, tr: 0.3 });
  }
  // The shore's edge: an uneven lip of earth and stone, grass leaning over the water, reeds.
  for (let x = env.x0 - 0.02; x < env.x1 + 0.02; x += P.r(0.003, 0.008)) {
    const z = fbm1(x * 13 + 4, 3);
    if (z > 0.45) {
      const s = P.r(0.0025, 0.006);
      P.dab(x, WATER + s * 0.25, s * 1.5, s, 0, P.rnd() < 0.5 ? SPR.ROCK : SPR.ROCK2, { c: mixc('#6f6c66', '#a29d93', P.rnd()), d: 0.33, lit: 0.85, ny: 0.5 });
    } else {
      const c = mixc('#5c7448', '#8ba068', P.rnd());
      P.sprout(x, WATER - 0.0015, 0.008, P.r(0.004, 0.009), P.r(-0.5, 0.5), SPR.TUFT, { c: mul(c, 0.7), c2: c, d: 0.33, lit: 0.85, tr: 0.5, ny: 0.4 });
    }
    if (z < 0.3 && P.rnd() < 0.25) {
      const c = mixc('#6d8450', '#a3b178', P.rnd());
      P.sprout(x, WATER - 0.002, 0.008, P.r(0.012, 0.024), P.r(-0.15, 0.15), SPR.REED, { c: mul(c, 0.7), c2: c, d: 0.32, lit: 0.85, tr: 0.5, ny: 0.4 });
    }
  }
  P.mode(MODE.DEPTH);
  P.seed(19);
  for (let i = 0; i < 30; i++) P.soft(P.r(xa, xb), P.r(WATER + 0.002, WATER + 0.014), P.r(0.08, 0.22), P.r(0.004, 0.009), { d: 0.55, a: 0.5 });
  P.mode(MODE.PAINT);
}

/* ---------- the torii in the shallows ---------- */

function torii(P, env, L) {
  P.seed(30);
  const x = L.torii;
  const y0 = WATER - 0.0015;
  const H = 0.13;
  const half = 0.036;
  const d = 0.26;
  const red = { c: VERMILION, d, lit: 0.9 };
  for (const s of [-1, 1]) {
    const px = x + s * half;
    P.limb([[px + s * 0.002, y0], [px, y0 + H * 0.92]], 0.009, 0.0075, red, { round: 0.9 });
    P.limb([[px + s * 0.002, y0], [px + s * 0.0018, y0 + 0.009]], 0.01, 0.0098, { c: '#26201f', d, lit: 0.8 }, { round: 0.9 });
    // Weathering streaks down the posts.
    for (let k = 0; k < 6; k++) P.line(px + P.r(-0.003, 0.003), y0 + H * P.r(0.1, 0.5), px + P.r(-0.003, 0.003), y0 + H * P.r(0.5, 0.88), 0.0008, { c: '#b83a24', d, lit: 0.9, a: 0.5 });
  }
  // Nuki (tie beam) through the posts, the strut and its tablet.
  P.rect(x - half - 0.015, y0 + H * 0.66, x + half + 0.015, y0 + H * 0.66 + 0.008, { c: VERMILION, c2: '#e45a3a', d, lit: 0.85, ny: 0.3 });
  P.rect(x - half - 0.015, y0 + H * 0.66, x + half + 0.015, y0 + H * 0.66 + 0.0018, { c: '#a8321e', d, lit: 0.5 });
  P.rect(x - 0.0035, y0 + H * 0.7, x + 0.0035, y0 + H * 0.9, { c: VERMILION, d, lit: 0.85 });
  P.rect(x - 0.0085, y0 + H * 0.725, x + 0.0085, y0 + H * 0.865, { c: '#2a2422', d, lit: 0.8 });
  P.rect(x - 0.0065, y0 + H * 0.74, x + 0.0065, y0 + H * 0.85, { c: '#3b3330', d, lit: 0.8 });
  for (let k = 0; k < 3; k++) P.rect(x - 0.003, y0 + H * (0.76 + k * 0.03), x + 0.003, y0 + H * (0.775 + k * 0.03), { c: '#c9a95c', d, lit: 0.9, a: 0.8 });
  // Shimaki and the black kasagi with its upswept ends.
  const ky = y0 + H * 0.9;
  P.rect(x - half - 0.017, ky, x + half + 0.017, ky + 0.0085, { c: VERMILION, d, lit: 0.9, ny: 0.2 });
  const kw = half + 0.033;
  P.poly([[x - kw, ky + 0.0175], [x - kw * 0.7, ky + 0.0098], [x, ky + 0.0085], [x + kw * 0.7, ky + 0.0098], [x + kw, ky + 0.0175], [x + kw * 0.97, ky + 0.022], [x + kw * 0.6, ky + 0.0168], [x, ky + 0.0162], [x - kw * 0.6, ky + 0.0168], [x - kw * 0.97, ky + 0.022]], { c: '#2c2524', d, lit: 0.95, ny: 0.6 });
  P.line(x - kw * 0.97, ky + 0.0215, x + kw * 0.97, ky + 0.0215, 0.0012, { c: '#5b5453', d, lit: 1, a: 0.6 });
  // Straw rope sagging between the posts, paper streamers hanging from it.
  const ry = y0 + H * 0.57;
  const rope = [];
  for (let i = 0; i <= 14; i++) {
    const f = i / 14;
    rope.push([x - half + f * half * 2, ry - Math.sin(f * Math.PI) * 0.01]);
  }
  for (let i = 0; i < rope.length - 1; i++) P.line(rope[i][0], rope[i][1], rope[i + 1][0], rope[i + 1][1], 0.0065, { c: '#cdb67c', d, lit: 0.9, ny: 0.4 }, S.ROPE);
  for (const f of [0.14, 0.38, 0.62, 0.86]) {
    const p = rope[Math.round(f * 14)];
    P.sprout(p[0], p[1] - 0.002, 0.005, 0.017, Math.PI, S.SHIDE, { c: '#f4f1ea', d, lit: 0.95, tr: 0.5 });
  }
  // Where the posts meet the water: a ring of ripples.
  for (const s of [-1, 1]) P.dab(x + s * half, y0 - 0.001, 0.028, 0.0045, 0, SPR.RING, { c: '#c9d5da', d, a: 0.4, lit: 1 });
}

/* ---------- the great cherry ---------- */

// A branch that wanders as it goes: a = 0 up, + leans left (as kit.grow).
function wander(P, x, y, a, len, n, wob, pull) {
  const pts = [[x, y]];
  const step = len / (n - 1);
  for (let i = 1; i < n; i++) {
    a += (P.rnd() - 0.5) * wob;
    a -= a * pull;
    x -= Math.sin(a) * step;
    y += Math.cos(a) * step;
    pts.push([x, y]);
  }
  return pts;
}

// The tree's design: trunk, limbs (the second carries the lanterns), the crown's outline as a
// union of ellipses, where the lanterns hang. On a landscape screen it leans out over the pond
// and arches across the top; on a portrait phone it stands at the left edge and spreads its
// crown over the top, leaving the timer's ring clear.
function treeDesign(L) {
  const tx = L.tx;
  if (L.por) {
    return {
      tw: [0.13, 0.08],
      trunk: [[tx - 0.03, -0.01], [tx - 0.022, 0.12], [tx - 0.01, 0.26], [tx + 0.005, 0.4], [tx + 0.02, 0.53], [tx + 0.04, 0.64]],
      limbs: [
        { pts: [[tx + 0.03, 0.6], [tx + 0.1, 0.72], [tx + 0.22, 0.8], [tx + 0.36, 0.85], [tx + 0.52, 0.9], [tx + 0.7, 0.93]], w0: 0.065, w1: 0.014, kids: 7 },
        { pts: [[tx + 0.015, 0.495], [tx + 0.055, 0.53], [tx + 0.09, 0.542], [tx + 0.105, 0.538]], w0: 0.036, w1: 0.012, kids: 2 },
        { pts: [[tx + 0.035, 0.62], [tx - 0.04, 0.74], [tx - 0.1, 0.86], [tx - 0.12, 1.0]], w0: 0.05, w1: 0.02, kids: 3 },
        { pts: [[tx + 0.04, 0.64], [tx + 0.06, 0.78], [tx + 0.08, 0.9], [tx + 0.1, 1.04]], w0: 0.05, w1: 0.02, kids: 4 },
      ],
      blobs: [
        [tx + 0.12, 0.9, 0.22, 0.12],
        [tx + 0.32, 0.93, 0.2, 0.08],
        [tx + 0.52, 0.95, 0.18, 0.07],
        [tx + 0.68, 0.96, 0.14, 0.06],
        [tx - 0.02, 0.76, 0.1, 0.12],
        [tx + 0.07, 0.575, 0.05, 0.03],
        [tx + 0.2, 0.83, 0.07, 0.04],
        [tx + 0.45, 0.875, 0.06, 0.035],
      ],
      lanterns: [[tx + 0.05, 0.535, 0.045], [tx + 0.085, 0.542, 0.07]],
    };
  }
  // Narrower landscape screens (4:3, 16:10) draw the tree a little narrower so the lantern limb
  // stays clear of the ring.
  const k = L.kx;
  const X = (v) => tx + v * k;
  return {
    tw: [0.15, 0.095],
    trunk: [[X(-0.02), -0.01], [X(-0.014), 0.09], [X(0.002), 0.19], [X(0.035), 0.28], [X(0.08), 0.355], [X(0.12), 0.42]],
    limbs: [
      { pts: [[X(0.1), 0.395], [X(0.2), 0.5], [X(0.33), 0.61], [X(0.5), 0.715], [X(0.72), 0.805], [X(0.98), 0.87], [X(1.22), 0.905]], w0: 0.078, w1: 0.014, kids: 10 },
      { pts: [[X(0.075), 0.35], [X(0.16), 0.415], [X(0.26), 0.452], [X(0.36), 0.46], [X(0.44), 0.448]], w0: 0.052, w1: 0.014, kids: 5 },
      { pts: [[X(0.115), 0.42], [X(0.1), 0.55], [X(0.05), 0.68], [X(0.02), 0.82], [X(0.04), 1.04]], w0: 0.066, w1: 0.022, kids: 6 },
      { pts: [[X(0.05), 0.345], [X(-0.06), 0.44], [X(-0.2), 0.51], [X(-0.36), 0.55], [X(-0.52), 0.575]], w0: 0.054, w1: 0.014, kids: 6 },
      { pts: [[X(0.27), 0.575], [X(0.29), 0.7], [X(0.34), 0.84], [X(0.37), 1.03]], w0: 0.04, w1: 0.015, kids: 4 },
      { pts: [[X(0.07), 0.64], [X(-0.05), 0.74], [X(-0.19), 0.83], [X(-0.33), 0.9]], w0: 0.04, w1: 0.012, kids: 4 },
    ],
    blobs: [
      [X(0.06), 0.87, 0.36 * k, 0.2],
      [X(0.38), 0.87, 0.25 * k, 0.14],
      [X(0.68), 0.945, 0.27 * k, 0.095],
      [X(1.03), 0.935, 0.19 * k, 0.072],
      [X(-0.15), 0.64, 0.2 * k, 0.15],
      [X(0.3), 0.53, 0.14 * k, 0.055],
      [X(0.16), 0.665, 0.14 * k, 0.1],
      // Lobes hanging below the great limb.
      [X(0.5), 0.74, 0.07 * k, 0.05],
      [X(0.86), 0.835, 0.075 * k, 0.045],
      [X(1.16), 0.865, 0.06 * k, 0.04],
      [X(-0.02), 0.52, 0.08 * k, 0.06],
      [X(-0.44), 0.61, 0.13 * k, 0.08],
    ],
    lanterns: [[X(0.2), 0.433, 0.05], [X(0.27), 0.452, 0.075], [X(0.335), 0.459, 0.042], [X(0.395), 0.455, 0.066]],
  };
}
function inCrown(blobs, x, y) {
  let v = -1;
  for (const [cx, cy, rx, ry] of blobs) {
    const q = 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2;
    if (q > v) v = q;
  }
  return v + 0.4 * (fbm2(x * 4.5 + 1.3, y * 4.5 + 0.7, 3) - 0.5);
}

function planTree(P, env, L) {
  P.seed(500);
  const tx = L.tx;
  const plan = { tx, wood: [], masses: [], backs: [], trunk: null, pts: [] };
  const design = treeDesign(L);
  plan.trunk = design.trunk;
  plan.tw = design.tw;
  const limbs = design.limbs;
  const blobs = design.blobs;
  plan.blobs = blobs;
  plan.limbs = limbs;
  const spawn = (pts, w0, w1, lvl, kids) => {
    plan.wood.push({ pts, w0, w1, lvl });
    const sm = curve(pts, 5);
    for (let i = 0; i < sm.length; i += 2) {
      const t = i / (sm.length - 1);
      plan.pts.push([sm[i][0], sm[i][1], lerp(w0, w1, t), lvl]);
    }
    if (lvl >= 2) return;
    const nk = kids || 3 + ((P.rnd() * 2) | 0);
    for (let i = 0; i < nk; i++) {
      const t = lerp(lvl === 0 ? 0.2 : 0.3, 0.95, (i + P.r(0.15, 0.85)) / nk);
      const p = along(sm, t);
      let side = i % 2 ? 1 : -1;
      if (P.rnd() < 0.2) side = -side;
      const ca = p.a + side * P.r(0.45, 0.9);
      const w = lerp(w0, w1, t) * P.r(0.45, 0.62);
      const len = (lvl === 0 ? P.r(0.11, 0.2) : P.r(0.05, 0.1)) * (1 - 0.3 * t);
      const child = wander(P, p.x, p.y, ca, len, 4, 0.5, 0.05);
      const e = child[child.length - 1];
      if (inCrown(blobs, e[0], e[1]) < -0.6) continue;
      spawn(child, w, w * 0.45, lvl + 1);
    }
  };
  // Old limbs kink and swell: wobble every span but the lantern limb's.
  for (const l of limbs) {
    if (l === limbs[1]) continue;
    const out = [l.pts[0]];
    for (let i = 1; i < l.pts.length; i++) {
      const [ax, ay] = l.pts[i - 1];
      const [bx, by] = l.pts[i];
      const len = Math.hypot(bx - ax, by - ay);
      const o = P.r(-1, 1) * 0.09 * len;
      out.push([(ax + bx) / 2 - ((by - ay) / len) * o, (ay + by) / 2 + ((bx - ax) / len) * o]);
      out.push([bx, by]);
    }
    l.pts = out;
  }
  for (const l of limbs) spawn(l.pts, l.w0, l.w1, 0, l.kids);

  // Masses of blossom on a loose grid through the crown, holes where the sky shows through.
  P.seed(505);
  const gs = 0.046;
  for (let gy = 0.4; gy < 1.12; gy += gs * 0.78) {
    for (let gx = env.x0 - 0.3; gx < env.x1 + 0.1; gx += gs) {
      const x = gx + P.r(-0.45, 0.45) * gs + ((gy * 37) % 1) * gs * 0.5;
      const y = gy + P.r(-0.35, 0.35) * gs;
      const v = inCrown(blobs, x, y);
      if (v < -0.08) continue;
      const hole = fbm2(x * 6.5 + 3, y * 8, 3);
      if (hole < 0.43 - 0.12 * clamp(v)) continue;
      const rd = ringD(x, y);
      if (rd < 1.08) continue;
      let r = P.r(0.03, 0.05) * lerp(0.75, 1.1, clamp(v + 0.3)) * (rd < 1.5 ? 0.75 : 1);
      // How much light reaches it: the crown's top and outer edge are bright, its underside deep.
      const above = inCrown(blobs, x, y + 0.08);
      const shade = clamp(above + 0.25) * 0.45;
      const clumpLight = fbm2(x * 2.4 + 11, y * 2.6, 3);
      const lit = clamp(1 - shade + (clumpLight - 0.5) * 0.8, 0.35, 1);
      // The crown's shadowed inside, everywhere but the sky holes...
      plan.backs.push({ x: x + P.r(-0.012, 0.012), y: y + P.r(-0.005, 0.015), r: r * 1.2, lit: lit * 0.5, kb: -0.3 });
      // ...and the lit clumps in front of it, with pockets where the shade shows.
      if (fbm2(x * 9 + 17, y * 9 + 5, 2) < 0.38) continue;
      plan.masses.push({ x, y, r, lit, v, kb: (clumpLight - 0.5) * 0.5 });
    }
  }
  // Each mass is held by a twig from the nearest wood.
  for (const m of plan.masses) {
    let best = null;
    let bd = 1e9;
    for (const p of plan.pts) {
      const dd = (p[0] - m.x) ** 2 + (p[1] - m.y) ** 2;
      if (dd < bd) {
        bd = dd;
        best = p;
      }
    }
    m.from = best;
    m.dist = Math.sqrt(bd);
  }
  return plan;
}

// One mass of blossom: deep rose shade under it, sub-clumps lit from above, then single flowers,
// buds and the odd bronze leaf fraying out along the lit rim.
const MST = { d: 0, tr: 0.5 };
function bloomMass(P, m, d, back) {
  const { x, y, r, lit } = m;
  const kb = m.kb || 0;
  const st = MST;
  st.d = d;
  const R = back ? BLOOM_BACK : BLOOM;
  const rx = r * 1.3;
  const ry = r * 0.82;
  const cs = back ? 1.2 : 1;
  // Shade under the mass.
  const nc = Math.round((rx * ry * 3.14) / 0.0004 * 0.7) + 2;
  st.radial = false;
  for (let i = 0; i < nc; i++) {
    const a = P.rnd() * TAU;
    const q = Math.sqrt(P.rnd()) * 0.85;
    const ux = Math.cos(a) * q;
    const uy = Math.sin(a) * q * 0.7 - 0.25;
    const k = clamp(0.06 + 0.2 * (uy + 0.6) + P.r(-0.06, 0.06));
    const c = pickR(R, k);
    tint(st, c, 0.9, c, 1.05);
    st.lit = lit * 0.25;
    st.tr = 0.25;
    st.nx = ux * 0.6;
    st.ny = uy * 0.6;
    const s = P.r(0.018, 0.026) * cs;
    P.dab(x + ux * rx, y + uy * ry, s, s, P.rnd() * TAU, P.rnd() < 0.6 ? S.CLUSTER : S.BLOOMS, st);
  }
  // Sub-clumps, bottom first, each brightest at its top.
  const nsub = 3 + ((P.rnd() * 3) | 0);
  const subs = [];
  for (let j = 0; j < nsub; j++) subs.push([P.r(-0.6, 0.6), P.r(-0.35, 0.45), P.r(0.42, 0.62)]);
  subs.sort((a, b) => a[1] - b[1]);
  st.radial = true;
  for (const [sx, sy, sr] of subs) {
    const n = Math.round((sr * sr * rx * ry * 3.14) / 0.00036 * (back ? 2.2 : 3.4)) + 3;
    const top = sy * 0.5 + 0.5;
    for (let i = 0; i < n; i++) {
      const a = P.rnd() * TAU;
      const q = Math.sqrt(P.rnd());
      const ux = Math.cos(a) * q;
      const uy = Math.sin(a) * q;
      const up = uy * 0.5 + 0.5;
      const k = clamp(0.26 + 0.52 * up + 0.16 * top + kb + P.r(-0.1, 0.1));
      tint(st, pickR(R, k - 0.24), 1, pickR(R, k), 1);
      st.lit = lit * lerp(0.35, 1, up);
      st.tr = lerp(0.35, 0.9, up);
      const px = sx + ux * sr;
      const py = sy + uy * sr;
      st.nx = px * 0.7;
      st.ny = py * 0.7 + 0.15;
      const s = P.r(0.013, 0.021) * cs;
      const pick = P.rnd();
      P.dab(x + px * rx, y + py * ry, s, s, P.rnd() * TAU, pick < 0.6 ? S.CLUSTER : pick < 0.8 ? S.BLOSSOM : pick < 0.92 ? S.BLOSSOM2 : S.BUD, st);
    }
  }
  if (back) {
    st.radial = false;
    return;
  }
  // The lit rim: along the top of the clump, most on its sunward (upper left) shoulder.
  const nr = Math.round((r / 0.004) * 1.1);
  for (let i = 0; i < nr; i++) {
    const a = P.rnd() < 0.85 ? 0.4 + 2.4 * Math.sqrt(P.rnd()) : P.rnd() * TAU;
    const q = P.r(0.78, 1.05);
    const ux = Math.cos(a) * q;
    const uy = Math.sin(a) * q * 0.85 + 0.1;
    const pick = P.rnd();
    st.nx = ux * 0.8;
    st.ny = uy * 0.8;
    if (pick < 0.06) {
      const c = P.rnd() < 0.6 ? '#9a5b3e' : '#8a8442';
      st.radial = false;
      tint(st, rgbOf(c), 0.8, rgbOf(c), 1);
      st.lit = lit * 0.9;
      st.tr = 0.7;
      P.sprout(x + ux * rx * 0.95, y + uy * ry * 0.95, 0.006, 0.012, Math.atan2(-ux, uy) + P.r(-0.5, 0.5), SPR.LEAF, st);
      st.radial = true;
      continue;
    }
    const k = clamp(0.7 + 0.3 * P.rnd() + 0.08 * uy);
    tint(st, pickR(R, k - 0.3), 1, pickR(R, k), 1);
    st.lit = lit * lerp(0.75, 1, k);
    st.tr = 0.95;
    const s = P.r(0.008, 0.013);
    P.dab(x + ux * rx, y + uy * ry, s, s, P.rnd() * TAU, pick < 0.5 ? S.BLOSSOM : pick < 0.8 ? S.BLOSSOM2 : S.BUD, st);
  }
  st.radial = false;
}

const rgbCache = new Map();
function rgbOf(c) {
  let v = rgbCache.get(c);
  if (!v) {
    v = mixc(c, c, 0);
    rgbCache.set(c, v);
  }
  return v;
}

const BARK_R = ramp([[0, '#1c1516'], [0.22, '#352728'], [0.45, '#4f3d3b'], [0.65, '#6e5c57'], [0.82, '#8f827c'], [1, '#b8aea9']], 32);
const MOSS_R = ramp([[0, '#2f4420'], [0.5, '#587231'], [1, '#93a64f']], 16);
const LICHEN = ['#9ea58c', '#b7b7a0', '#8f9a7f', '#c4c2ab'];

// Walks a limb's centre line at a fixed step: position, across-vector (to the right of travel),
// width, how far along (0..1), distance along, and the rotation that lays a sprite across it.
function walk(pts, wf, ds, fn) {
  const sm = curve(pts, 8);
  const cum = [0];
  for (let i = 1; i < sm.length; i++) cum.push(cum[i - 1] + Math.hypot(sm[i][0] - sm[i - 1][0], sm[i][1] - sm[i - 1][1]));
  const total = cum[cum.length - 1];
  let seg = 0;
  for (let s = 0; s < total; s += ds) {
    while (seg < sm.length - 2 && cum[seg + 1] < s) seg++;
    const f = (s - cum[seg]) / (cum[seg + 1] - cum[seg] || 1e-6);
    const dx = sm[seg + 1][0] - sm[seg][0];
    const dy = sm[seg + 1][1] - sm[seg][1];
    const l = Math.hypot(dx, dy) || 1e-6;
    const px = dy / l;
    const py = -dx / l;
    const t = s / total;
    fn(sm[seg][0] + dx * f, sm[seg][1] + dy * f, px, py, wf(t), t, s, Math.atan2(-px, py));
  }
}

// A limb laid down as a round form: strips running along it, each facing its own way, so a clear
// light side and shade side follow the form as the sun or moon moves; its edges and underside a
// shade darker, since the sky lights it from above.
function roundLimb(P, pts, wf, c, o = {}) {
  const sm = curve(pts, o.sub || 6);
  const n = sm.length - 1;
  const K = o.k || 7;
  const base = rgbOf(c);
  const st = { lit: o.lit === undefined ? 0.85 : o.lit, d: o.d || 0 };
  // A normal and a width at every vertex, so the strips run smoothly through bends and flares.
  const vx = [];
  const vy = [];
  const vw = [];
  for (let i = 0; i <= n; i++) {
    const a = sm[Math.max(0, i - 1)];
    const b = sm[Math.min(n, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1e-6;
    vx.push(-dy / l);
    vy.push(dx / l);
    vw.push(wf(i / n));
  }
  const us = [];
  for (let j = 0; j < K; j++) us.push((j / (K - 1)) * 2 - 1);
  us.sort((a, b) => Math.abs(b) - Math.abs(a));
  const g = ((K - 1) / K) * 0.5;
  for (const u of us) {
    for (let i = 0; i < n; i++) {
      const px = (vx[i] + vx[i + 1]) * 0.5;
      const py = (vy[i] + vy[i + 1]) * 0.5;
      const w = (vw[i] + vw[i + 1]) * 0.5;
      const down = Math.max(0, -py * u);
      const k = (1 - 0.42 * u * u) * (1 - 0.35 * down);
      tint(st, base, k, base, k);
      st.nx = px * u * 0.95;
      st.ny = py * u * 0.95;
      const ax = sm[i][0] + vx[i] * u * vw[i] * g;
      const ay = sm[i][1] + vy[i] * u * vw[i] * g;
      const bx = sm[i + 1][0] + vx[i + 1] * u * vw[i + 1] * g;
      const by = sm[i + 1][1] + vy[i + 1] * u * vw[i + 1] * g;
      const ex = (bx - ax) * 0.08;
      const ey = (by - ay) * 0.08;
      P.line(ax - ex, ay - ey, bx + ex, by + ey, (w / K) * 1.9, st);
    }
  }
}

// The skin of bark, glazed over a round limb (colour only, so the form's light is kept): value
// patches laid with the knife along the limb, lenticels as short horizontal dashes of every length
// in loose irregular bands, furrows, plates and cracks where the bark is old (o.rough(t)), crusts of
// lichen, velvet moss on the upper side of a lying limb and the weather side and foot of the trunk.
function barkSkin(P, pts, wf, o) {
  const seed = o.seed || 0;
  const st = { a: 1, tone: 1 };
  P.mode(MODE.GLAZE);
  walk(pts, wf, o.ds || 0.0024, (ax, ay, px, py, w, t, s, rot) => {
    const W = w * 0.92;
    const qx = (u) => ax + px * u * W * 0.5;
    const qy = (u) => ay + py * u * W * 0.5;
    const axial = rot + Math.PI / 2;
    const rough = o.rough ? o.rough(t) : 0;
    let c;
    if (P.rnd() < 0.42) {
      const u = P.r(-0.7, 0.7);
      const pz = fbm2(s * 9 + seed, u * 1.5 + seed, 2);
      c = pickR(BARK_R, clamp(0.15 + pz * 0.8 + P.r(-0.1, 0.1)));
      tint(st, c, 1, c, 1);
      st.a = P.r(0.28, 0.5);
      const z = W * P.r(0.15, 0.38) * (1 - Math.abs(u) * 0.5);
      P.dab(qx(u), qy(u), z, z * P.r(1.6, 3.2), axial + P.r(-0.25, 0.25), P.rnd() < 0.5 ? SPR.KNIFE : SPR.DAB2, st);
    }
    const dens = 0.3 + 0.7 * smooth(0.3, 0.75, n1(s * 37 + seed * 3)) * (1 - rough * 0.6);
    if (P.rnd() < dens) {
      const nd = 1 + ((P.rnd() * 2.6) | 0);
      for (let j = 0; j < nd; j++) {
        const u = P.r(-0.85, 0.85);
        const len = W * P.r(0.03, 0.24) * (1 - u * u * 0.6);
        const pale = P.rnd() < 0.3;
        c = pickR(BARK_R, pale ? P.r(0.7, 0.92) : P.r(0.0, 0.14));
        tint(st, c, 1, c, 1);
        st.a = P.r(0.75, 1);
        const x = qx(u);
        const y = qy(u);
        P.dab(x, y, Math.max(P.px * 1.7, len * P.r(0.07, 0.14)), len, rot + P.r(-0.07, 0.07), SPR.DISC, st);
        if (!pale && P.rnd() < 0.35) {
          c = pickR(BARK_R, P.r(0.68, 0.85));
          tint(st, c, 1, c, 1);
          st.a = 0.45;
          P.dab(x - py * P.px * 1.8, y + px * P.px * 1.8, P.px * 1.2, len * 0.75, rot, SPR.DISC, st);
        }
      }
    }
    if (rough > 0) {
      if (P.rnd() < rough * 0.8) {
        const u = P.r(-0.82, 0.82);
        c = pickR(BARK_R, P.r(0.0, 0.1));
        tint(st, c, 1, c, 1);
        st.a = P.r(0.55, 0.85);
        P.dab(qx(u), qy(u), P.r(0.0015, 0.0035), P.r(0.012, 0.045), axial + P.r(-0.15, 0.15), P.rnd() < 0.6 ? SPR.DRY : SPR.STROKE, st);
      }
      if (P.rnd() < rough * 0.45) {
        const u = P.r(-0.7, 0.7);
        c = pickR(BARK_R, P.r(0.55, 0.82));
        tint(st, c, 1, c, 1);
        st.a = P.r(0.3, 0.45);
        P.dab(qx(u), qy(u), W * P.r(0.07, 0.15), P.r(0.01, 0.026), axial + P.r(-0.1, 0.1), SPR.KNIFE, st);
      }
      if (P.rnd() < rough * 0.25) {
        const u = P.r(-0.7, 0.7);
        c = pickR(BARK_R, 0.03);
        tint(st, c, 1, c, 1);
        st.a = 0.7;
        P.dab(qx(u), qy(u), P.px * 1.5, W * P.r(0.05, 0.14), rot + P.r(-0.3, 0.3), SPR.RECT, st);
      }
    }
    if (P.rnd() < (o.lichen || 0.04)) {
      const u = P.r(-0.75, 0.75);
      const n = 3 + ((P.rnd() * 6) | 0);
      for (let j = 0; j < n; j++) {
        c = rgbOf(LICHEN[(P.rnd() * 4) | 0]);
        tint(st, c, 1, c, 1);
        st.a = P.r(0.55, 0.85);
        const z = W * P.r(0.03, 0.08);
        P.dab(qx(u) + P.g() * W * 0.05, qy(u) + P.g() * W * 0.05, z, z, P.rnd() * TAU, P.rnd() < 0.5 ? SPR.SPECK2 : SPR.DAB, st);
      }
    }
    if (o.moss) {
      const m = fbm1(s * 10 + seed * 5, 3) + (o.trunk ? 0.2 * (1 - smooth(0, 0.35, t)) : 0);
      if (m > 0.5 && P.rnd() < 0.85) {
        const up = o.trunk ? -1 : py > 0 ? 1 : -1;
        const n = 1 + (((m - 0.5) * 16) | 0);
        for (let j = 0; j < n; j++) {
          const u = up * P.r(0.15, 0.92);
          const z = W * P.r(0.03, 0.09) * (1.15 - Math.abs(u) * 0.6);
          c = pickR(MOSS_R, clamp(0.25 + Math.abs(u) * 0.45 + P.r(-0.2, 0.25)));
          tint(st, c, 0.9, c, 1.05);
          st.a = P.r(0.7, 0.9);
          P.dab(qx(u), qy(u), z * 1.5, z, rot + P.r(-0.5, 0.5), P.rnd() < 0.35 ? SPR.DAB2 : P.rnd() < 0.5 ? SPR.SPECK2 : SPR.SPECK, st);
        }
      }
    }
  });
  P.mode(MODE.PAINT);
}

// Short spur twigs and the stubs of lost branches, here and there along a limb.
function spursAndScars(P, pts, wf, nSpur, nScar) {
  const sm = curve(pts, 6);
  const twig = { c: '#3a2b2a', lit: 0.8 };
  for (let i = 0; i < nSpur; i++) {
    const t = P.r(0.15, 0.95);
    const p = along(sm, t);
    const w = wf(t);
    const side = P.rnd() < 0.5 ? -1 : 1;
    const bx = p.x + Math.cos(p.a) * side * w * 0.42;
    const by = p.y + Math.sin(p.a) * side * w * 0.42;
    const ang = p.a - side * (Math.PI / 2 - P.r(0.3, 0.9));
    const pts2 = wander(P, bx, by, ang, P.r(0.012, 0.03), 3, 0.9, 0);
    P.limb(pts2, Math.min(0.004, w * 0.12), 0.0015, twig, { round: 0.6, smooth: false });
  }
  for (let i = 0; i < nScar; i++) {
    const t = P.r(0.2, 0.85);
    const p = along(sm, t);
    const w = wf(t);
    const side = P.rnd() < 0.5 ? -1 : 1;
    const bx = p.x + Math.cos(p.a) * side * w * 0.3;
    const by = p.y + Math.sin(p.a) * side * w * 0.3;
    const ang = p.a - side * (Math.PI / 2 - P.r(0.25, 0.6));
    const len = w * P.r(0.14, 0.24);
    const ex = bx - Math.sin(ang) * len;
    const ey = by + Math.cos(ang) * len;
    const sw = w * P.r(0.14, 0.19);
    roundLimb(P, [[bx, by], [ex, ey]], (u) => sw * (1.15 - u * 0.25), BARK.base, { k: 5 });
    P.disc(ex, ey, sw * 0.5, sw * 0.24, { c: '#2c2120', lit: 0.7 }, ang);
    P.disc(ex, ey, sw * 0.38, sw * 0.16, { c: '#6f625a', c2: '#4a3f3a', radial: true, lit: 0.85, ny: 0.3 }, ang);
  }
}

function* greatCherry(P, env, L, plan) {
  const { wood, masses, trunk, tx } = plan;

  // The far side and the shadowed inside of the crown, behind the limbs.
  P.seed(510);
  for (const b of plan.backs.slice().sort((a, b) => b.y - a.y)) {
    if (ringD(b.x, b.y) < 1.2) continue;
    bloomMass(P, b, 0.06, true);
  }
  yield;

  // Twigs out to every mass.
  P.seed(515);
  const tw = { c: '#3a2b2a', lit: 0.75 };
  for (const m of masses) {
    if (!m.from || m.dist < m.r * 0.4) continue;
    const [fx, fy, fw] = m.from;
    const a = Math.atan2(-(m.x - fx), m.y - fy);
    const pts = wander(P, fx, fy, a, m.dist, 4, 0.7, 0);
    pts[pts.length - 1] = [m.x, m.y];
    P.limb(pts, Math.min(fw * 0.5, 0.008), 0.0016, tw, { round: 0.6 });
    // Zigzag spur twigs past the mass.
    if (P.rnd() < 0.5) {
      const b = wander(P, m.x, m.y, a + P.r(-0.6, 0.6), m.r * P.r(1.2, 1.8), 4, 1.2, 0);
      P.limb(b, 0.0022, 0.0009, tw, { round: 0.5, smooth: false });
    }
  }
  yield;

  // The wood: every limb laid as a round form, then barked; twigs and small branches plainly.
  P.seed(520);
  for (const b of wood) {
    if (b.lvl === 0) continue;
    if (b.lvl === 1 && b.w0 > 0.012) {
      const wf = (t) => lerp(b.w0, b.w1, t);
      roundLimb(P, b.pts, wf, '#45343a', { k: 5 });
      barkSkin(P, b.pts, wf, { seed: b.pts[0][0] * 50, ds: 0.003, lichen: 0.05, moss: true });
    } else {
      const c = b.lvl === 2 ? '#3d2e2c' : '#45343a';
      P.limb(b.pts, Math.max(b.w0, 0.002), Math.max(b.w1, 0.0014), { c, lit: 0.8 }, { round: 0.7 });
    }
  }
  for (const b of wood) {
    if (b.lvl !== 0) continue;
    // Swollen where it leaves the trunk, uneven along its length.
    const seed = b.pts[1][0] * 40;
    const wf = (t) => lerp(b.w0, b.w1, t) * (1 + 0.12 * (n1(t * 11 + seed) - 0.5)) + b.w0 * 0.3 * (1 - smooth(0, 0.14, t));
    const sm = curve(b.pts, 6);
    const bst = { c: BARK.base, lit: 0.8 };
    for (let k = 0; k < 30; k++) {
      const t = P.rnd();
      const p = along(sm, t);
      const w = wf(t);
      const side = P.rnd() < 0.5 ? -1 : 1;
      const z = w * P.r(0.12, 0.26);
      bst.nx = Math.cos(p.a) * side * 0.9;
      bst.ny = Math.sin(p.a) * side * 0.9;
      P.dab(p.x + Math.cos(p.a) * side * w * 0.44, p.y + Math.sin(p.a) * side * w * 0.44, z * 1.8, z, p.a + Math.PI / 2 + P.r(-0.3, 0.3), SPR.DAB2, bst);
    }
    roundLimb(P, b.pts, wf, BARK.base, { k: 7 });
    barkSkin(P, b.pts, wf, { seed, moss: true, lichen: 0.1, rough: (t) => 0.45 * (1 - smooth(0, 0.5, t)) + 0.18 });
    spursAndScars(P, b.pts, wf, Math.round(b.w0 * 110), P.rnd() < 0.6 ? 1 : 0);
  }
  yield;
  // Roots gripping the bank.
  for (let i = 0; i < 7; i++) {
    const s = (i / 6 - 0.5) * 2;
    const ex = tx + s * P.r(0.11, 0.17) * L.kx;
    const pts = [[tx + s * 0.03, 0.07], [tx + s * 0.075 * L.kx, 0.035 + P.r(-0.01, 0.01)], [ex, 0.008 + P.r(-0.01, 0.01)], [ex + s * 0.05, -0.02]];
    const wf = (t) => lerp(0.042, 0.012, t);
    roundLimb(P, pts, wf, BARK.base, { k: 5 });
    barkSkin(P, pts, wf, { seed: i * 7, moss: true, trunk: true, ds: 0.003, lichen: 0.06, rough: () => 0.5 });
  }
  // The trunk: twisting strands of wood, fluted like an old cherry's, flared at the foot, then one
  // skin of bark over them all: rough plates and furrows low down, smoother banded bark higher up.
  const tw0 = (t) => lerp(plan.tw[0], plan.tw[1], t) + 0.07 * (1 - smooth(0, 0.22, t));
  const tsm = curve(trunk, 4);
  for (let j = 0; j < 4; j++) {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const p = along(tsm, t);
      const w = tw0(t);
      const off = ((j - 1.5) / 1.5) * 0.27 * w + 0.09 * w * Math.sin(t * 5.2 + j * 1.9);
      pts.push([p.x + Math.cos(p.a) * off, p.y + Math.sin(p.a) * off]);
    }
    const sw = (t) => tw0(t) * (j === 1 || j === 2 ? 0.52 : 0.45);
    roundLimb(P, pts, sw, j % 2 ? BARK.base : '#4a3836', { k: 6, sub: 3 });
  }
  barkSkin(P, trunk, tw0, { seed: 3, moss: true, trunk: true, lichen: 0.09, rough: (t) => 0.9 * (1 - smooth(0.05, 0.75, t)) + 0.15 });
  spursAndScars(P, trunk, tw0, 5, 1);
  yield;

  // Flowers sprouting straight from the old wood.
  P.seed(540);
  const fst = { tr: 0.8, radial: true };
  for (const b of [{ pts: trunk, w0: 0.13, w1: 0.085 }, ...wood.filter((w) => w.lvl === 0)]) {
    const sm = curve(b.pts, 6);
    for (let i = 0; i < 22; i++) {
      const t = P.r(0.25, 1);
      const p = along(sm, t);
      const w = lerp(b.w0, b.w1, t);
      const side = P.rnd() < 0.5 ? -1 : 1;
      const x = p.x + Math.cos(p.a) * side * w * 0.46;
      const y = p.y + Math.sin(p.a) * side * w * 0.46;
      if (ringD(x, y) < 1.1) continue;
      const k = P.r(0.5, 0.95);
      tint(fst, pickR(BLOOM, k - 0.3), 1, pickR(BLOOM, k), 1);
      fst.lit = 0.8;
      fst.nx = Math.cos(p.a) * side * 0.7;
      fst.ny = Math.sin(p.a) * side * 0.7;
      const s = P.r(0.012, 0.02);
      P.sprout(x, y, s, s, p.a - side * P.r(0.5, 1.3), P.rnd() < 0.6 ? S.CLUSTER : S.SPRAY, fst);
    }
  }
  yield;

  // Each clump shades what lies under it: the crown's inside, the limbs and twigs.
  P.seed(548);
  P.mode(MODE.LIGHT);
  for (const m of masses) P.soft(m.x + m.r * 0.2, m.y - m.r * 0.75, m.r * 1.7, m.r * 0.85, { lit: 0.15, a: 0.6 });
  for (let i = 0; i < 160; i++) {
    const m = masses[(P.rnd() * masses.length) | 0];
    const s = P.r(0.004, 0.012);
    P.soft(m.x + P.r(-2, 2) * m.r, m.y - P.r(0.5, 2) * m.r, s * 1.6, s, { lit: 1, a: P.r(0.5, 0.9) });
  }
  P.mode(MODE.PAINT);

  // The crown in front, top first, so each clump's lit top lies over the shade under the one above.
  P.seed(550);
  const order = masses.slice().sort((a, b) => b.y - a.y);
  let i = 0;
  for (const m of order) {
    bloomMass(P, m, 0, false);
    if (++i % 60 === 0) yield;
  }
  yield;

  // Blossom along the low limb: clusters riding on it, sprays hanging between the lanterns.
  P.seed(555);
  const low = curve(plan.limbs[1].pts, 8);
  const lst = { tr: 0.85, radial: true };
  for (let i = 0; i < 70; i++) {
    const t = P.r(0.3, 1);
    const p = along(low, t);
    const w = lerp(plan.limbs[1].w0, plan.limbs[1].w1, t);
    const below = P.rnd() < 0.45;
    const k = P.r(0.45, 0.95);
    tint(lst, pickR(BLOOM, k - 0.3), 1, pickR(BLOOM, k), 1);
    lst.lit = below ? 0.55 : 0.95;
    lst.nx = P.r(-0.4, 0.4);
    lst.ny = below ? -0.4 : 0.6;
    const s = P.r(0.014, 0.022);
    const y = p.y + (below ? -w * 0.4 : w * 0.4);
    if (ringD(p.x, y) < 1.15) continue;
    P.sprout(p.x, y, s, s * 1.1, below ? Math.PI + P.r(-0.5, 0.5) : P.r(-0.7, 0.7), P.rnd() < 0.5 ? S.CLUSTER : S.SPRAY, lst);
  }
  // Sprays hanging from the crown's underside.
  P.seed(560);
  const hst = { tr: 0.85, radial: true };
  for (const m of masses) {
    if (inCrown(plan.blobs, m.x, m.y - 0.06) > -0.15 || P.rnd() < 0.3) continue;
    const n = 1 + ((P.rnd() * 3) | 0);
    let x = m.x + P.r(-0.5, 0.5) * m.r;
    let y = m.y - m.r * 0.5;
    for (let j = 0; j < n; j++) {
      if (ringD(x, y) < 1.15) break;
      const k = P.r(0.4, 0.92);
      tint(hst, pickR(BLOOM, k - 0.3), 1, pickR(BLOOM, k), 1);
      hst.lit = (0.5 + 0.35 * k) * m.lit;
      hst.nx = P.r(-0.3, 0.3);
      hst.ny = -0.3;
      const sz = P.r(0.015, 0.022);
      P.sprout(x, y, sz, sz * 1.1, Math.PI + P.r(-0.35, 0.35), P.rnd() < 0.5 ? S.SPRAY : S.CLUSTER, hst);
      x += P.r(-0.006, 0.006);
      y -= sz * 0.7;
    }
  }
}

/* ---------- lanterns ---------- */

const lanternSpots = (L) => treeDesign(L).lanterns;

function lanterns(P, env, L) {
  for (const [x, ty, drop] of lanternSpots(L)) {
    const y = ty - drop;
    P.line(x, ty, x, y + 0.02, 0.0012, { c: '#2a2220', lit: 0.6 });
    const w = 0.0145;
    const h = 0.021;
    P.disc(x, y, w, h, { c: '#f3e6cb', c2: '#e9c58e', radial: true, lit: 0.85, tr: 0.6, em: 1, nx: -0.2, ny: 0.1 });
    for (let k = -4; k <= 4; k++) {
      const yy = y + (k / 5) * h;
      const ww = w * Math.sqrt(1 - (k / 5) ** 2);
      P.line(x - ww, yy, x + ww, yy, 0.001, { c: '#b98a5c', a: 0.5, lit: 0.8, em: 0.6 });
    }
    P.disc(x + w * 0.35, y, w * 0.55, h * 0.9, { c: '#c9a274', a: 0.35, lit: 0.8, em: 0.5 });
    P.rect(x - w * 0.62, y + h * 0.92, x + w * 0.62, y + h * 1.1, { c: '#2b2321', lit: 0.8, ny: 0.5 });
    P.rect(x - w * 0.62, y - h * 1.1, x + w * 0.62, y - h * 0.92, { c: '#2b2321', lit: 0.8 });
    P.line(x, y - h * 1.1, x, y - h * 1.45, 0.0014, { c: '#c23c2c', lit: 0.8 });
  }
  // Lamplight on the blossom and bark around them.
  P.mode(MODE.GLOW);
  for (const [x, ty, drop] of lanternSpots(L)) {
    P.soft(x, ty - drop + 0.02, 0.14, 0.11, { em: 0.45, a: 1 });
    P.soft(x, ty - drop + 0.01, 0.07, 0.06, { em: 0.7, a: 1 });
    P.soft(x, ty - drop, 0.03, 0.035, { em: 0.9, a: 1 });
  }
  P.mode(MODE.PAINT);
}

function stoneLantern(P, x, y, s) {
  const st = { c: '#85817a', lit: 0.85 };
  const R = (x0, y0, x1, y1, c, o = {}) => P.rect(x + x0 * s, y + y0 * s, x + x1 * s, y + y1 * s, { ...st, c, ...o });
  // Each block: a lit left face, a shadowed right face.
  const block = (x0, y0, x1, y1, c) => {
    R(x0, y0, x1, y1, c);
    R(x0, y0, x0 + (x1 - x0) * 0.3, y1, mixc(c, '#c9c4b8', 0.3), { nx: -0.6 });
    R(x0 + (x1 - x0) * 0.72, y0, x1, y1, mul(c, 0.72), { nx: 0.6 });
  };
  block(-0.2, 0, 0.2, 0.07, '#7c786f');
  block(-0.13, 0.07, 0.13, 0.11, '#86827a');
  block(-0.06, 0.11, 0.06, 0.42, '#8a867d');
  P.poly([[x - 0.17 * s, y + 0.42 * s], [x + 0.17 * s, y + 0.42 * s], [x + 0.13 * s, y + 0.49 * s], [x - 0.13 * s, y + 0.49 * s]], { ...st, ny: 0.5 });
  block(-0.115, 0.49, 0.115, 0.7, '#807c74');
  R(-0.075, 0.52, 0.075, 0.67, '#e6d6b2', { lit: 0.6, em: 1 });
  R(-0.01, 0.52, 0.01, 0.67, '#6d6961', { lit: 0.8 });
  R(-0.075, 0.585, 0.075, 0.6, '#6d6961', { lit: 0.8 });
  P.poly([[x - 0.3 * s, y + 0.72 * s], [x - 0.16 * s, y + 0.8 * s], [x, y + 0.86 * s], [x + 0.16 * s, y + 0.8 * s], [x + 0.3 * s, y + 0.72 * s], [x + 0.27 * s, y + 0.7 * s], [x, y + 0.705 * s], [x - 0.27 * s, y + 0.7 * s]], { ...st, c: '#7d7970', ny: 0.7 });
  P.poly([[x - 0.3 * s, y + 0.72 * s], [x + 0.3 * s, y + 0.72 * s], [x + 0.27 * s, y + 0.7 * s], [x - 0.27 * s, y + 0.7 * s]], { ...st, c: '#4f4c47', lit: 0.5 });
  P.disc(x - 0.29 * s, y + 0.735 * s, 0.022 * s, 0.022 * s, { ...st, c: '#7d7970' });
  P.disc(x + 0.29 * s, y + 0.735 * s, 0.022 * s, 0.022 * s, { ...st, c: '#7d7970' });
  R(-0.04, 0.86, 0.04, 0.9, '#7d7970');
  P.disc(x, y + 0.935 * s, 0.045 * s, 0.055 * s, { ...st, c: '#878279', radial: true, c2: '#6a665f' });
  // Pitting, lichen, and moss thick on the cap.
  P.seed(77);
  for (let i = 0; i < 160; i++) {
    const yy = y + P.r(0, 0.9) * s;
    const wide = yy > y + 0.7 * s ? 0.27 * (1 - (yy - y - 0.7 * s) / (0.2 * s)) + 0.03 : yy < y + 0.07 * s ? 0.19 : yy < y + 0.11 * s ? 0.12 : yy > y + 0.49 * s ? 0.11 : yy > y + 0.42 * s ? 0.15 : 0.055;
    const moss = (yy > y + 0.7 * s && P.rnd() < 0.7) || (yy < y + 0.1 * s && P.rnd() < 0.5);
    const c = moss ? mixc('#4e6a2c', '#8fa04e', P.rnd()) : P.rnd() < 0.4 ? '#b9b69a' : P.rnd() < 0.5 ? '#5f5b54' : '#a29d92';
    P.dab(x + P.r(-wide, wide) * s, yy, P.r(0.015, 0.045) * s, P.r(0.012, 0.03) * s, 0, moss ? SPR.DAB : SPR.SPECK2, { c, lit: 0.8, a: 0.85, tr: moss ? 0.2 : 0 });
  }
  P.mode(MODE.GLOW);
  P.soft(x, y + 0.6 * s, 0.4 * s, 0.32 * s, { em: 0.45, a: 1 });
  P.soft(x, y + 0.05 * s, 0.7 * s, 0.2 * s, { em: 0.35, a: 1 });
  P.mode(MODE.PAINT);
}

/* ---------- the near bank ---------- */

function* nearBank(P, env, L) {
  const h = (x) => bankH(x, L);
  P.ridge(h, 0, { cb: '#4a6834', ct: '#759355', yb: 0, yt: 0.22, d: 0.02, lit: 0.9, slope: 0.4 });
  // Grass in rows, larger toward the viewer.
  P.seed(61);
  const st = { tr: 0.55, ny: 0.5 };
  const x0 = env.x0 - 0.05;
  const x1 = Math.min(env.x1 + 0.05, L.tx + 0.7 * L.kx);
  for (let r = 0; r < 36; r++) {
    const t = r / 35;
    const tt = t * t;
    const bh = lerp(0.008, 0.03, tt);
    const n = Math.round((x1 - x0) / (bh * lerp(0.45, 0.28, tt)));
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + P.rnd()) / n) * (x1 - x0);
      const top = h(x);
      if (top < 0.004) continue;
      const y = lerp(top - 0.004, 0.0, tt) + P.r(-0.4, 0.4) * bh * 0.4;
      if (y > top) continue;
      const patch = fbm2(x * 5.1, y * 22 + 7, 3);
      const k = clamp(0.72 - tt * 0.4 + (patch - 0.5) * 0.9);
      const c = pickR(GRASS, k);
      tint(st, c, 0.66, c, 1.12);
      st.d = lerp(0.08, 0, tt);
      st.lit = 0.9;
      st.nx = P.r(-0.3, 0.3);
      P.sprout(x, y - bh * 0.1, bh * P.r(0.9, 1.4), bh * P.r(0.8, 1.3), P.r(-0.3, 0.3), P.rnd() < 0.7 ? SPR.TUFT : P.rnd() < 0.6 ? SPR.BLADE : SPR.SPRIG, st);
    }
  }
  yield;
  // Fallen petals drifted through the grass, thickest under the tree.
  P.seed(63);
  const pst = { tr: 0.4, ny: 0.6 };
  const np = 6000 * Math.min(1.5, env.W);
  for (let i = 0; i < np; i++) {
    const x = P.r(x0, x1);
    const top = h(x);
    if (top < 0.004) continue;
    const y = P.r(0, top);
    const drift = fbm2(x * 3.6 + 1, y * 9, 3) + 0.22 * (1 - smooth(0.04, 0.3, Math.abs(x - L.tx - 0.08)));
    if (drift < 0.6 && P.rnd() < 0.96) continue;
    const near = 1 - y / 0.25;
    const k = P.r(0.42, 0.85);
    const c = pickR(BLOOM, k);
    tint(pst, c, 0.9, c, 1);
    pst.lit = 0.85;
    pst.nx = P.r(-0.3, 0.3);
    const s = lerp(0.0025, 0.007, near) * P.r(0.7, 1.2);
    P.dab(x, y, s, s * 0.75, P.rnd() * TAU, SPR.PETAL, pst);
  }
  yield;
  // The tree's shade on the bank, broken by sun coins.
  P.mode(MODE.LIGHT);
  P.soft(L.tx + 0.1, 0.08, 0.4, 0.11, { lit: 0.25, a: 0.85 });
  P.seed(65);
  for (let i = 0; i < 140; i++) {
    const s = P.r(0.006, 0.02);
    P.soft(L.tx + 0.1 + P.g() * 0.18, 0.08 + P.g() * 0.04, s * 2, s * 0.6, { lit: 1, a: P.r(0.4, 0.9) });
  }
  P.mode(MODE.PAINT);
}

// The bank's edge, painted after the pond so nothing on the water covers it.
function bankEdge(P, env, L) {
  const h = (x) => bankH(x, L);
  const x0 = env.x0 - 0.05;
  const x1 = Math.min(env.x1 + 0.05, L.tx + 0.7 * L.kx);
  // Earth lip, stones and irises along the water's edge.
  P.seed(67);
  // A dark lip of wet earth under the overhanging turf.
  const lip = { lit: 0.45, d: 0.05, ny: -0.2, aa: false };
  for (let x = x0; x < x1; x += 0.003) {
    const top = h(x);
    if (top < 0.002) continue;
    lip.c = mixc('#3a3226', '#4f4231', n1(x * 40));
    lip.c2 = '#2e281f';
    P.rect(x, top - 0.0045 - 0.003 * n1(x * 70 + 1), x + 0.0031, top - 0.0004, lip);
  }
  for (let x = x0; x < x1; x += P.r(0.002, 0.006)) {
    const top = h(x);
    if (top < 0.002) continue;
    const z = fbm1(x * 21 + 3, 2);
    if (z > 0.62) {
      const s = P.r(0.006, 0.014);
      P.dab(x, top - s * 0.05, s * 1.5, s * 0.6, P.r(-0.15, 0.15), P.rnd() < 0.5 ? SPR.ROCK : SPR.ROCK2, { c: mixc('#6f6a62', '#948e83', P.rnd()), lit: 0.8, ny: 0.4, d: 0.04 });
    }
    const c = pickR(GRASS, P.r(0.35, 0.9));
    P.sprout(x, top - 0.003, P.r(0.008, 0.014), P.r(0.01, 0.022), P.r(-0.5, 0.5), P.rnd() < 0.7 ? SPR.TUFT : SPR.BLADE, { c: mul(c, 0.7), c2: c, tr: 0.6, lit: 0.9, d: 0.04, ny: 0.4 });
  }
  for (let i = 0; i < 18; i++) {
    const x = L.tx + P.r(-0.2, 0.6) * L.kx;
    const top = h(x);
    if (top < 0.01) continue;
    const s = P.r(0.012, 0.028);
    P.dab(x, top - s * 0.1, s * 1.3, s * 0.8, P.r(-0.15, 0.15), P.rnd() < 0.5 ? SPR.ROCK : SPR.ROCK2, { c: mixc('#857f76', '#a39d92', P.rnd()), lit: 0.85, ny: 0.4, d: 0.04 });
  }
  const lx = L.tx + 0.33 * L.kx;
  stoneLantern(P, lx, h(lx) - 0.035, 0.19);
  // Irises.
  P.seed(69);
  for (let i = 0; i < 14; i++) {
    const x = L.tx + P.r(0.16, 0.56) * L.kx;
    if (Math.abs(x - lx) < 0.035) continue;
    const top = h(x);
    if (top < 0.006) continue;
    const y = top - P.r(0.0, 0.012);
    const hgt = P.r(0.05, 0.085);
    for (let k = 0; k < 6; k++) {
      const c = mixc('#4c7a3c', '#86a85a', P.rnd());
      P.sprout(x + P.r(-0.006, 0.006), y, 0.007, hgt * P.r(0.7, 1.05), P.r(-0.22, 0.22), SPR.BLADE, { c: mul(c, 0.7), c2: c, tr: 0.5, lit: 0.9, d: 0.03 });
    }
    if (P.rnd() < 0.8) {
      const fx = x + P.r(-0.004, 0.004);
      const fy = y + hgt * P.r(0.85, 1.05);
      P.line(x, y, fx, fy, 0.0016, { c: '#56783e', lit: 0.9, d: 0.03 });
      P.dab(fx, fy + 0.008, 0.018, 0.02, P.r(-0.2, 0.2), S.IRIS, { c: '#4a4c98', c2: '#6c64b4', lit: 0.9, tr: 0.6, d: 0.03 });
    }
  }
}

/* ---------- on the water ---------- */

function pond(P, env, L) {
  // Lily pads in perspective.
  P.seed(71);
  for (let i = 0; i < 70; i++) {
    const x = P.r(env.x0, env.x1);
    const t = P.rnd();
    const y = lerp(WATER - 0.02, 0.015, t * t);
    if (y < bankH(x, L) + 0.01) continue;
    if (fbm1(x * 2.7 + 5, 2) < 0.48) continue;
    if (Math.abs(x) < 0.16 && y < 0.12) continue;
    const s = lerp(0.008, 0.03, t * t);
    const c = mixc('#3f7a43', '#6c9e4e', P.rnd());
    const d = lerp(0.25, 0.05, t);
    const a0 = P.r(-1, 1);
    // Its shadow in the water, the pad, the slit, veins, a pale rim where it curls.
    P.disc(x + s * 0.06, y - s * 0.07, s * 1.03, s * 0.32, { c: '#22343a', a: 0.3, lit: 0.5, d });
    P.disc(x, y, s, s * 0.3, { c: mul(c, 0.85), c2: mixc(c, '#9cc067', 0.45), radial: true, lit: 1, ny: 0.8, d, tr: 0.2 });
    for (let k = 0; k < 7; k++) {
      const a = a0 + 0.45 + k * 0.78;
      P.line(x, y, x + Math.cos(a) * s * 0.88, y + Math.sin(a) * s * 0.27, Math.max(s * 0.035, 0.0008), { c: '#a7c97a', a: 0.3, lit: 1, d });
    }
    P.line(x, y, x + Math.cos(a0) * s, y + Math.sin(a0) * s * 0.3, Math.max(s * 0.07, 0.001), { c: '#1f3330', lit: 0.5, d });
    P.dab(x, y + s * 0.18, s * 1.25, s * 0.12, 0, SPR.SOFT, { c: '#c8dc9a', a: 0.25, lit: 1, d });
    if (P.rnd() < 0.18) P.dab(x - s * 0.2, y + s * 0.18, s * 0.45, s * 0.32, 0, SPR.FLOWER, { c: '#f2d9df', c2: '#fffaf6', lit: 1, tr: 0.5, d });
  }
  // Rafts of fallen petals drifting on the pond, and a few strays.
  P.seed(73);
  const st = { tr: 0.3, ny: 0.9 };
  const rafts = 9;
  for (let k = 0; k < rafts; k++) {
    const cy = P.r(0.02, WATER - 0.03);
    const t = 1 - cy / WATER;
    const xa = P.r(env.x0 - 0.2, env.x1 - 0.2);
    const len = P.r(0.12, 0.4);
    const n = Math.round(len * lerp(420, 900, t));
    const b1 = P.r(-0.02, 0.02);
    const b2 = P.r(-0.008, 0.008);
    const ph = P.r(0, 6);
    for (let i = 0; i < n; i++) {
      const f = P.rnd();
      const x = xa + f * len;
      // Thick in the middle of the drift, frayed at its ends, wandering as the water turns.
      const body = Math.sin(f * Math.PI) * (0.55 + 0.45 * n1(f * 5 + k * 3));
      const y = cy + b1 * Math.sin(f * 3.1 + ph) + b2 * Math.sin(f * 11 + ph) + P.g() * lerp(0.003, 0.014, t) * body;
      if (y < bankH(x, L) - 0.002 || y > WATER - 0.002 || y < 0) continue;
      const tt = 1 - y / WATER;
      const s = lerp(0.0014, 0.006, Math.pow(tt, 1.3)) * P.r(0.7, 1.3);
      const c = pickR(BLOOM, P.r(0.45, 0.88));
      tint(st, c, 0.95, c, 1);
      st.lit = 1;
      st.d = lerp(0.3, 0.02, tt);
      P.dab(x, y, s, s * 0.45, P.r(-1, 1), SPR.PETAL, st);
    }
  }
  for (let i = 0; i < 700 * env.W; i++) {
    const x = P.r(env.x0, env.x1);
    const tt = Math.sqrt(P.rnd());
    const y = WATER * (1 - tt);
    if (y < bankH(x, L) - 0.002) continue;
    const s = lerp(0.0014, 0.006, Math.pow(tt, 1.3)) * P.r(0.7, 1.3);
    const c = pickR(BLOOM, P.r(0.45, 0.88));
    tint(st, c, 0.95, c, 1);
    st.d = lerp(0.3, 0.02, tt);
    P.dab(x, y, s, s * 0.45, P.r(-1, 1), SPR.PETAL, st);
  }
}

/* ---------- a ferryman's boat near the far shore ---------- */

const BOAT = (L) => [L.por ? -0.05 : -0.13, WATER - 0.02, 0.075];

function boat(P, L, flip) {
  const [x, y, b] = BOAT(L);
  const Y = (v) => (flip ? y - v * 0.85 : y + v);
  const d = 0.29;
  const st = (c, o) => ({ c: flip ? mul(c, 0.65) : c, d, lit: flip ? 0.45 : 0.85, a: flip ? 0.45 : 1, ...o });
  // The hull: a long low crescent, a pale gunwale.
  P.poly([[x - b * 0.5, Y(0.012)], [x - b * 0.38, Y(0.003)], [x - b * 0.15, Y(0)], [x + b * 0.32, Y(0)], [x + b * 0.47, Y(0.005)], [x + b * 0.5, Y(0.0105)], [x + b * 0.1, Y(0.0095)], [x - b * 0.3, Y(0.0105)]], st('#4b3a2f', { ny: 0.2 }));
  P.line(x - b * 0.49, Y(0.0115), x + b * 0.49, Y(0.0102), 0.0012, st('#8a735a'));
  // A lantern on a post at the bow.
  P.line(x - b * 0.36, Y(0.009), x - b * 0.36, Y(0.032), 0.0008, st('#3a2e26'));
  P.disc(x - b * 0.36, Y(0.026), 0.0032, 0.0045, st('#f1dfbd', { em: 1, lit: 0.7 }));
  // The ferryman: straw hat, indigo coat, his pole slanting into the water.
  const fx = x + b * 0.3;
  P.line(flip ? fx - 0.0185 : fx - 0.022, Y(flip ? 0 : -0.012), fx + 0.004, Y(0.052), 0.0011, st('#6b5a44'));
  P.tri(fx - 0.0055, Y(0.009), fx + 0.0055, Y(0.009), fx, Y(0.034), st('#3c4664'));
  P.rect(fx - 0.0035, Y(0.009), fx + 0.0035, Y(0.03), st('#38425e'));
  P.disc(fx, Y(0.034), 0.0028, 0.003, st('#c9a588'));
  P.tri(fx - 0.009, Y(0.035), fx + 0.009, Y(0.035), fx, Y(0.042), st('#c8a86a', { ny: 0.6 }));
  P.line(fx - 0.002, Y(0.024), fx - 0.007, Y(0.03), 0.0016, st('#38425e'));
  if (!flip) for (let k = 0; k < 3; k++) P.dab(x + b * (k - 1) * 0.35, y - 0.0012, b * 0.42, 0.003, 0, SPR.RING, { c: "#cfd9de", d, a: 0.14, lit: 1 });
}

/* ---------- the heron ---------- */

// A grey heron, side on, facing left; flip draws its reflection hanging below the feet.
function heron(P, x, y, s, flip) {
  const X = (u) => x + u * s;
  const Y = (v) => (flip ? y - v * s * 0.92 : y + v * s);
  const R = (r) => (flip ? -r : r);
  const st = (c, o) => ({ c: flip ? mul(c, 0.7) : c, lit: flip ? 0.5 : 0.85, d: 0.05, a: flip ? 0.42 : 1, ...o });
  const legs = '#8a7650';
  P.line(X(-0.025), Y(0), X(-0.005), Y(0.41), s * 0.013, st(legs));
  P.line(X(0.035), Y(0), X(0.022), Y(0.41), s * 0.013, st(legs));
  P.line(X(-0.025), Y(0.005), X(-0.075), Y(0), s * 0.01, st(legs));
  P.line(X(0.035), Y(0.005), X(-0.01), Y(0.0), s * 0.01, st(legs));
  // Body, wing and the dark flight feathers folded at the tail.
  P.disc(X(0.07), Y(0.52), s * 0.2, s * 0.095, st('#a2a8af', { ny: 0.3 }), R(-0.38));
  P.disc(X(0.1), Y(0.55), s * 0.16, s * 0.065, st('#7f8790', { ny: 0.6 }), R(-0.35));
  P.tri(X(0.15), Y(0.48), X(0.29), Y(0.37), X(0.22), Y(0.52), st('#3c4048'));
  // Plumes hanging at the breast.
  for (let k = 0; k < 5; k++) P.line(X(-0.07 + k * 0.012), Y(0.5), X(-0.08 + k * 0.014), Y(0.4 - k * 0.01), s * 0.008, st('#d9dad8'));
  // The S of the neck, its black streak, the head and its crest.
  P.limb([[X(-0.05), Y(0.53)], [X(-0.1), Y(0.62)], [X(-0.055), Y(0.73)], [X(-0.08), Y(0.85)]], s * 0.06, s * 0.036, st('#e3e4e2'), { round: 0.7 });
  P.line(X(-0.092), Y(0.56), X(-0.105), Y(0.66), s * 0.009, st('#2a2b30'));
  P.disc(X(-0.083), Y(0.865), s * 0.038, s * 0.03, st('#ecedec'));
  P.line(X(-0.075), Y(0.878), X(0.04), Y(0.885), s * 0.009, st('#1d1e22'));
  P.line(X(0.0), Y(0.883), X(0.07), Y(0.87), s * 0.005, st('#1d1e22'));
  P.tri(X(-0.11), Y(0.875), X(-0.11), Y(0.852), X(-0.25), Y(0.858), st('#dcb35a'));
  P.disc(X(-0.096), Y(0.868), s * 0.006, s * 0.006, st('#d8b04a'));
}

function farEdge(P, env, L) {
  if (L.por) return;
  // A low spit of mossy stones at the right-hand edge, irises and reeds, a heron fishing from it.
  P.seed(81);
  const xr = env.x1;
  const hx = Math.min(0.68, xr - 0.19);
  // Reeds behind.
  for (let i = 0; i < 34; i++) {
    const x = xr - P.r(0.0, 0.26) * P.r(0.4, 1);
    const y = P.r(0.03, 0.065);
    const hgt = P.r(0.07, 0.17);
    const c = mixc('#5b7d3e', '#a3b66a', P.rnd());
    P.sprout(x, y, hgt * 0.4, hgt, P.r(-0.2, 0.12), P.rnd() < 0.6 ? SPR.REED : SPR.BLADE, { c: mul(c, 0.7), c2: c, tr: 0.6, lit: 0.9, d: 0.05, ny: 0.4 });
  }
  // The heron wades just off the stones.
  heron(P, hx - 0.01, 0.049, 0.17, true);
  heron(P, hx - 0.01, 0.05, 0.17, false);
  // Stones: wet and dark at the waterline, moss on top; their reflections under them.
  const stones = [];
  for (let i = 0; i < 9; i++) {
    const x = lerp(hx + 0.05, xr + 0.03, i / 8) + P.r(-0.015, 0.015);
    const s = P.r(0.03, 0.055) * (1 - Math.abs(x - hx - 0.12) * 1.1);
    if (s < 0.012) continue;
    stones.push([x, P.r(0.022, 0.04) - s * 0.15, s]);
  }
  stones.sort((a, b) => b[1] - a[1]);
  for (const [x, y, s] of stones) {
    P.dab(x, y - s * 0.32, s * 1.5, s * 0.45, 0, SPR.ROCK2, { c: '#3d4448', lit: 0.4, a: 0.4, d: 0.05, ny: -0.5 });
    P.dab(x, y, s * 1.5, s * 0.75, P.r(-0.1, 0.1), P.rnd() < 0.5 ? SPR.ROCK : SPR.ROCK2, { c: mixc('#77736b', '#9b968b', P.rnd()), lit: 0.85, ny: 0.5, d: 0.04 });
    P.dab(x, y - s * 0.24, s * 1.4, s * 0.16, 0, SPR.SOFT, { c: '#3b3a36', lit: 0.6, a: 0.7, d: 0.04 });
    for (let k = 0; k < 6; k++) P.dab(x + P.r(-0.5, 0.5) * s, y + s * P.r(0.15, 0.3), s * P.r(0.2, 0.4), s * P.r(0.1, 0.18), 0, SPR.DAB, { c: mixc('#5d7a34', '#93a650', P.rnd()), lit: 0.9, ny: 0.8, d: 0.04, a: 0.9 });
  }
  // Irises in front.
  for (let i = 0; i < 7; i++) {
    const x = xr - P.r(0.01, 0.17);
    const y = P.r(0.0, 0.03);
    const hgt = P.r(0.07, 0.12);
    for (let k = 0; k < 7; k++) {
      const c = mixc('#4c7a3c', '#8aac5c', P.rnd());
      P.sprout(x + P.r(-0.008, 0.008), y, 0.008, hgt * P.r(0.6, 1.05), P.r(-0.25, 0.2), SPR.BLADE, { c: mul(c, 0.7), c2: c, tr: 0.5, lit: 0.9, d: 0.02 });
    }
    const n = 1 + ((P.rnd() * 2) | 0);
    for (let k = 0; k < n; k++) {
      const fx = x + P.r(-0.008, 0.008);
      const fy = y + hgt * P.r(0.9, 1.15);
      P.line(x, y, fx, fy, 0.0018, { c: '#56783e', lit: 0.9, d: 0.02 });
      P.dab(fx, fy + 0.011, 0.026, 0.028, P.r(-0.2, 0.2), S.IRIS, { c: '#4a4c98', c2: '#6c64b4', lit: 0.9, tr: 0.6, d: 0.02 });
    }
  }
}

// Styles for the moving sprites, made once and reused every frame.
const AN = {
  lamp: { c: '#f3e1c0', c2: '#f9d29a', em: 1, lit: 0.8, d: 0.2, a: 1 },
  cap: { c: '#3a2d28', lit: 0.6, d: 0.2, a: 1 },
  glow: { c: '#ffd9a8', em: 1, lit: 0, d: 0.22, a: 0 },
  ring: { c: '#e5edf2', lit: 1, d: 0.15, a: 0 },
  bird: { c: '#2d2a30', d: 0.5, lit: 0.6 },
};

/* ---------- mist and air ---------- */

function valleyMist(P, env) {
  P.mode(MODE.DEPTH);
  P.seed(91);
  for (let i = 0; i < 36; i++) P.soft(P.r(env.x0 - 0.2, env.x1 + 0.2), P.r(0.27, 0.32), P.r(0.15, 0.35), P.r(0.01, 0.025), { d: 0.75, a: 0.45 });
  P.mode(MODE.PAINT);
}

export default {
  key: 'sakura',
  look: (env) => {
    const L = layout(env);
    return {
      water: WATER,
      ripple: 0.7,
      mirror: 0.86,
      waterTint: '#4f7486',
      waterBody: 0.3,
      haze: 0.9,
      hazeAt: 0.36,
      hazeGold: 0.3,
      nightLift: 0.3,
      sway: 2.2,
      rays: 1.6,
      bloom: 1.25,
      lamp: '#ffb36b',
      flicker: 0.5,
      moon: [L.moon, L.por ? 0.705 : 0.76, L.por ? 0.03 : 0.036, 1],
    };
  },
  sprites: SPRITES,
  *paint(P, env) {
    const L = layout(env);
    RING = L.por ? [0.19, 0.19, 0.526] : [0.27, 0.26, 0.54];
    peak(P, env);
    yield;
    ranges(P, env);
    yield;
    patchwork(P, env);
    valleyMist(P, env);
    yield;
    gardenHill(P, env);
    yield;
    farShore(P, env, L);
    yield;
    torii(P, env, L);
    yield;
    const plan = planTree(P, env, L);
    yield* nearBank(P, env, L);
    yield;
    pond(P, env, L);
    boat(P, L, true);
    boat(P, L, false);
    bankEdge(P, env, L);
    yield;
    farEdge(P, env, L);
    yield;
    yield* greatCherry(P, env, L, plan);
    yield;
    lanterns(P, env, L);
  },
  animate(D, env, t, light) {
    const L = layout(env);
    const lights = 1 - smooth(0.2, 0.7, light.day);
    // Floating lanterns released on the pond at dusk, drifting slowly.
    if (lights > 0.02) {
      const st = AN.lamp;
      const cap = AN.cap;
      const gst = AN.glow;
      st.a = lights;
      cap.a = lights;
      for (let i = 0; i < 6; i++) {
        const y = 0.07 + i * 0.027 + 0.004 * Math.sin(i * 3.1);
        const span = env.x1 - env.x0 + 0.3;
        const x = env.x0 - 0.15 + ((i * 0.37 + t * 0.0016 * (1 + (i % 3) * 0.3)) % 1) * span;
        if (y < bankH(x, L) + 0.01) continue;
        const s = lerp(0.016, 0.008, (y - 0.07) / 0.16);
        D.mode(MODE.GLOW);
        gst.a = lights * 0.5;
        D.soft(x, y - s * 2.2, s * 1.1, s * 3.2, gst);
        gst.a = lights * 0.35;
        D.soft(x, y, s * 3, s * 1.2, gst);
        D.mode(MODE.PAINT);
        D.rect(x - s * 0.62, y - s * 0.12, x + s * 0.62, y + s * 0.02, cap);
        D.rect(x - s * 0.5, y, x + s * 0.5, y + s * 0.8, st);
        D.rect(x - s * 0.04, y + s * 0.05, x + s * 0.04, y + s * 0.75, cap);
        D.rect(x - s * 0.62, y + s * 0.78, x + s * 0.62, y + s * 0.95, cap);
      }
      // The stone lantern's and the boat lantern's light streaked down the water.
      D.mode(MODE.GLOW);
      const sx = L.tx + 0.33 * L.kx;
      gst.a = lights * 0.4;
      D.soft(sx, bankH(sx, L) - 0.06, 0.012, 0.05, gst);
      const [bx, by, bb] = BOAT(L);
      gst.a = lights * 0.45;
      D.soft(bx - bb * 0.36, by - 0.022, 0.005, 0.022, gst);
      gst.a = lights * 0.25;
      D.soft(bx - bb * 0.36, by + 0.026, 0.02, 0.016, gst);
      D.mode(MODE.PAINT);
    }
    // The ring of a rising fish, now and then.
    const cyc = Math.floor(t / 9);
    const ph = (t % 9) / 2.6;
    if (ph < 1) {
      const fx = lerp(-0.1, 0.35, n1(cyc * 3.7));
      const fy = lerp(0.06, 0.2, n1(cyc * 5.3 + 2));
      if (fy > bankH(fx, L) + 0.015) {
        const st = AN.ring;
        st.a = (1 - ph) * 0.55;
        for (let k = 0; k < 2; k++) {
          const r = (0.008 + ph * 0.05) * (1 - k * 0.4);
          D.dab(fx, fy, r * 2, r * 0.5, 0, SPR.RING, st);
        }
      }
    }
    // Birds crossing by day, above the timer.
    if (light.day > 0.3) {
      const st = AN.bird;
      for (let i = 0; i < 4; i++) {
        const sp = 0.011 + i * 0.002;
        const x = (((t * sp + i * 0.31) % 1.4) - 0.7) * env.W * 1.2;
        const y = 0.78 + 0.03 * Math.sin(t * 0.2 + i * 2.1) + i * 0.022;
        const flap = Math.sin(t * 7 + i * 1.7) * 0.6;
        const s = 0.01;
        D.dab(x - s * 0.45, y, s * 0.28, s, 1.57 - 0.35 + flap * 0.5, SPR.LEAF, st);
        D.dab(x + s * 0.45, y, s * 0.28, s, -1.57 + 0.35 - flap * 0.5, SPR.LEAF, st);
      }
    }
  },
};
