// Alpine lake (theme: aurora): northern lights over a snowy alpine lake.
// A stand of great snow-laden spruces rises from the drifts of the right bank, near enough to see
// every tier, needle spray, hanging branchlet and pillow of snow; a smaller spruce, a broken snag
// with a snowy owl, granite, fox tracks and young spruces hold the left bank. Across the still lake:
// a log cabin with lit windows, a woodpile, a sauna hut, a door lantern, a snowy dock and a red
// canoe; a moose drinking; loons; pancake ice by the near shores. Behind: two folds of forested
// foothills (avalanche chutes, a frozen waterfall, valley mist between them), then the snow massif
// (rock buttresses and strata, couloirs, hanging glaciers, a refuge hut) deep in the haze, softest
// behind the timer. The lake mirrors it all, and the live sky's aurora.

import { SPR, MODE, rgb, mixc, mul, lerp, clamp, smooth, hash1, n1, fbm1, fbm2, ridge1, curve } from '../paint/kit.js';

const WATER = 0.27; // the far shoreline
const TAU = Math.PI * 2;

/* ---------- palette (daylight colours) ---------- */

// Snow is painted a little below white, so the light can model it: sunlit faces still come out
// white, faces turned away go blue.
const SNOW = rgb('#e6ebf3');
const SNOW_WARM = rgb('#f1eee8');
const SNOW_SH = rgb('#b5c0d9'); // blue-violet shade
const SNOW_DEEP = rgb('#919fc1');
const NEEDLE = { deep: rgb('#112219'), dark: rgb('#1a3226'), mid: rgb('#294a39'), light: rgb('#44694f'), tip: rgb('#6f9168') };
const BARK = rgb('#4a3a30');
const BARK_LIT = rgb('#7a6450');
const GRANITE = rgb('#8d8c90');
const ROCK = rgb('#43464f');
const ROCK_LIT = rgb('#726c6c');

/* ---------- custom brushes ---------- */

const CU = SPR.CUSTOM;
const S = { CAP: CU, SPRAY: CU + 1, GRANITE: CU + 2, LOG: CU + 3, CONE: CU + 4, CONESNOW: CU + 5, CONE2: CU + 6, CONE2SNOW: CU + 7, MOOSE: CU + 8, ICICLE: CU + 9, LOON: CU + 10, LUMP: CU + 11, HANG: CU + 12 };

// A cushion of snow: lumps along a gently sagging underside, lit from above.
function capSprite(g, T, R) {
  for (let i = 0; i < 10; i++) {
    const x = -0.82 + i * 0.182 + (R() - 0.5) * 0.06;
    const e = Math.sin(((x + 1) / 2) * Math.PI);
    const y = -0.3 + e * 0.2 + (R() - 0.5) * 0.08;
    const rx = 0.2 + e * 0.12 + R() * 0.06;
    const ry = 0.22 + e * 0.42 + R() * 0.1;
    const gr = g.createLinearGradient(0, y - ry, 0, y + ry);
    gr.addColorStop(0, T(0.32));
    gr.addColorStop(0.6, T(0.52));
    gr.addColorStop(1, T(0.68));
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, TAU);
    g.fill();
  }
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.moveTo(-1.1, -1.1);
  g.lineTo(1.1, -1.1);
  g.lineTo(1.1, -0.5);
  g.bezierCurveTo(0.5, -0.68, -0.5, -0.68, -1.1, -0.5);
  g.closePath();
  g.fill();
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 50; i++) {
    g.fillStyle = T(R() < 0.5 ? 0.85 : 0.3, 0.14);
    g.beginPath();
    g.arc(R() * 1.8 - 0.9, R() * 1.1 - 0.5, 0.015 + R() * 0.03, 0, TAU);
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';
}

// A spruce spray side-on: a curved axis, side twigs raked toward the tip, needles on every twig.
function spraySprite(g, T, R) {
  g.lineCap = 'round';
  const ax = (t) => Math.sin(t * 2.5) * 0.05;
  for (let k = 0; k < 10; k++) {
    const t = 0.03 + k * 0.096;
    const y = -0.92 + t * 1.8;
    const x = ax(t);
    for (const s of [-1, 1]) {
      const len = (0.62 - t * 0.36) * (0.8 + R() * 0.35);
      const a = 0.85 + (R() - 0.5) * 0.3;
      const dx = s * Math.sin(a);
      const dy = Math.cos(a);
      g.strokeStyle = T(0.3, 0.9);
      g.lineWidth = 0.024;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + dx * len, y + dy * len);
      g.stroke();
      const base = Math.atan2(dy, dx);
      for (let m = 1; m <= 7; m++) {
        const f = m / 7.4;
        const px = x + dx * len * f;
        const py = y + dy * len * f;
        for (const q of [-1, 1]) {
          const na = base + q * (0.7 + R() * 0.35);
          const nl = 0.09 + R() * 0.06;
          g.strokeStyle = T(0.26 + R() * 0.42 + f * 0.12, 0.92);
          g.lineWidth = 0.024;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl);
          g.stroke();
        }
      }
    }
  }
  for (let m = 0; m < 22; m++) {
    const t = m / 21;
    const y = -0.92 + t * 1.86;
    const x = ax(t);
    const s = m % 2 ? 1 : -1;
    g.strokeStyle = T(0.3 + R() * 0.4, 0.9);
    g.lineWidth = 0.026;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + s * (0.08 + R() * 0.05), y + 0.1 + R() * 0.05);
    g.stroke();
  }
  g.strokeStyle = T(0.28);
  g.lineWidth = 0.04;
  g.beginPath();
  g.moveTo(0, -0.95);
  for (let t = 0; t <= 1.001; t += 0.1) g.lineTo(ax(t), -0.92 + t * 1.86);
  g.stroke();
}

// A rounded granite boulder: lit crown, darker flank, feldspar speckle, lichen, cracks.
function graniteSprite(g, T, R) {
  const n = 9;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (R() - 0.5) * 0.35;
    const r = 0.8 + (R() - 0.5) * 0.3;
    let y = Math.sin(a) * r * 0.82;
    if (y < -0.5) y = -0.5 + (y + 0.5) * 0.3;
    if (y > 0.45) y = 0.45 + (y - 0.45) * 0.55;
    pts.push([Math.cos(a) * r, y]);
  }
  const path = () => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  };
  path();
  const gr = g.createLinearGradient(0, -0.6, 0, 0.6);
  gr.addColorStop(0, T(0.36));
  gr.addColorStop(0.6, T(0.52));
  gr.addColorStop(1, T(0.66));
  g.fillStyle = gr;
  g.fill();
  g.save();
  path();
  g.clip();
  g.fillStyle = T(0.2, 0.22);
  g.beginPath();
  g.moveTo(0.15 + R() * 0.2, 1);
  g.lineTo(1, 1);
  g.lineTo(1, -1);
  g.lineTo(-0.2, -1);
  g.closePath();
  g.fill();
  for (let i = 0; i < 260; i++) {
    g.fillStyle = T(R() < 0.45 ? 0.12 : 0.9, 0.3 + R() * 0.35);
    g.beginPath();
    g.arc(R() * 2 - 1, R() * 2 - 1, 0.01 + R() * 0.02, 0, TAU);
    g.fill();
  }
  for (let i = 0; i < 7; i++) {
    g.fillStyle = T(0.68, 0.22);
    g.beginPath();
    g.ellipse(R() * 1.4 - 0.7, R() * 1.0 - 0.3, 0.06 + R() * 0.1, 0.05 + R() * 0.08, R() * 3, 0, TAU);
    g.fill();
  }
  g.strokeStyle = T(0.1, 0.7);
  g.lineWidth = 0.025;
  for (let i = 0; i < 2; i++) {
    let x = (R() - 0.5) * 1.0;
    let y = 0.7;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += (R() - 0.5) * 0.25;
      y -= 0.22 + R() * 0.1;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();
}

// A sawn log end: bark rim, rings, a check.
function logSprite(g, T, R) {
  g.fillStyle = T(0.22);
  g.beginPath();
  g.arc(0, 0, 0.94, 0, TAU);
  g.fill();
  g.fillStyle = T(0.68);
  g.beginPath();
  g.arc(0, 0, 0.8, 0, TAU);
  g.fill();
  g.strokeStyle = T(0.5, 0.7);
  g.lineWidth = 0.045;
  for (let r = 0.14; r < 0.8; r += 0.13) {
    g.beginPath();
    g.arc((R() - 0.5) * 0.05, (R() - 0.5) * 0.05, r, 0, TAU);
    g.stroke();
  }
  g.strokeStyle = T(0.3, 0.7);
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0.72, 0.3);
  g.stroke();
}

// Small conifers seen far off: drooping tiers, and (a second sprite) the snow lying on those tiers.
function coneTiers(n, wid) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    out.push({ y: -0.8 + t * 1.6, w: wid * (0.95 * Math.pow(1 - t, 0.9) + 0.05), h: 0.36 * (1 - t * 0.5) });
  }
  return out;
}
function coneSprite(n, wid, snow) {
  return (g, T) => {
    const tiers = coneTiers(n, wid);
    const skirt = (tr, k) => {
      g.beginPath();
      g.moveTo(0, tr.y + tr.h * 0.25);
      g.lineTo(-tr.w, tr.y - tr.h * 0.75);
      const m = 6;
      for (let j = 1; j < m; j++) g.lineTo(-tr.w + (2 * tr.w * j) / m, tr.y - tr.h * (0.42 + 0.28 * ((j + k) % 2)));
      g.lineTo(tr.w, tr.y - tr.h * 0.75);
      g.closePath();
    };
    g.lineJoin = 'round';
    g.lineCap = 'round';
    if (!snow) {
      g.fillStyle = T(0.25);
      g.fillRect(-0.05, -1, 0.1, 0.4);
      tiers.forEach((tr, k) => {
        skirt(tr, k);
        const gr = g.createLinearGradient(0, tr.y - tr.h, 0, tr.y + tr.h * 0.25);
        gr.addColorStop(0, T(0.32));
        gr.addColorStop(1, T(0.62));
        g.fillStyle = gr;
        g.fill();
      });
    } else {
      tiers.forEach((tr, k) => {
        g.strokeStyle = T(0.55);
        g.lineWidth = 0.1 * (1 - (k / n) * 0.4);
        g.beginPath();
        g.moveTo(-tr.w * 0.95, tr.y - tr.h * 0.66);
        g.quadraticCurveTo(-tr.w * 0.4, tr.y - tr.h * 0.1, 0, tr.y + tr.h * 0.2);
        g.quadraticCurveTo(tr.w * 0.4, tr.y - tr.h * 0.1, tr.w * 0.95, tr.y - tr.h * 0.66);
        g.stroke();
        if (k + 1 < n) {
          g.globalCompositeOperation = 'destination-out';
          skirt(tiers[k + 1], k + 1);
          g.fill();
          g.globalCompositeOperation = 'source-over';
        }
      });
    }
  };
}

// A bull moose side-on, facing left, head lowered to drink.
function mooseSprite(g, T) {
  g.fillStyle = T(0.42);
  g.lineCap = 'round';
  g.strokeStyle = T(0.42);
  // legs: the front pair splayed to reach the water, the hind pair with a hock
  const leg = (pts, w) => {
    g.lineWidth = w;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  leg([[-0.3, 0.0], [-0.36, -0.5], [-0.42, -0.94]], 0.08);
  leg([[-0.16, 0.0], [-0.18, -0.5], [-0.2, -0.94]], 0.08);
  leg([[0.4, 0.05], [0.5, -0.38], [0.44, -0.94]], 0.09);
  leg([[0.54, 0.05], [0.62, -0.4], [0.58, -0.94]], 0.08);
  // barrel, rump, the high hump of the shoulders
  g.beginPath();
  g.ellipse(0.14, 0.08, 0.46, 0.2, 0.03, 0, TAU);
  g.fill();
  g.beginPath();
  g.ellipse(0.5, 0.12, 0.17, 0.17, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.ellipse(-0.2, 0.2, 0.24, 0.22, -0.2, 0, TAU);
  g.fill();
  // the neck, down to a long head at the water
  g.beginPath();
  g.moveTo(-0.3, 0.36);
  g.quadraticCurveTo(-0.62, 0.1, -0.74, -0.38);
  g.lineTo(-0.58, -0.44);
  g.quadraticCurveTo(-0.44, -0.08, -0.12, 0.04);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(-0.6, -0.36);
  g.quadraticCurveTo(-0.82, -0.46, -0.86, -0.72);
  g.quadraticCurveTo(-0.8, -0.8, -0.72, -0.72);
  g.quadraticCurveTo(-0.62, -0.56, -0.52, -0.46);
  g.closePath();
  g.fill();
  // palmate antlers, tilted forward with the lowered head
  g.beginPath();
  g.ellipse(-0.46, -0.24, 0.2, 0.07, 0.7, 0, TAU);
  g.fill();
  g.beginPath();
  g.ellipse(-0.78, -0.26, 0.17, 0.06, -0.5, 0, TAU);
  g.fill();
  for (const [x, y, a] of [[-0.34, -0.1, 0.9], [-0.4, -0.06, 1.3], [-0.9, -0.14, -0.9], [-0.84, -0.12, -1.3]]) leg([[x, y], [x + Math.cos(a) * 0.12, y + Math.sin(a) * 0.12]], 0.035);
  // the bell under the throat
  g.beginPath();
  g.ellipse(-0.56, -0.18, 0.04, 0.1, 0.4, 0, TAU);
  g.fill();
  g.globalCompositeOperation = 'source-atop';
  const gr = g.createLinearGradient(0, -0.2, 0, 0.42);
  gr.addColorStop(0, T(0.28, 0.6));
  gr.addColorStop(1, T(0.7, 0.6));
  g.fillStyle = gr;
  g.fillRect(-1, -1, 2, 2);
  g.fillStyle = T(0.82, 0.75);
  g.fillRect(-0.48, -1, 1.5, 0.62); // the pale lower legs
  g.globalCompositeOperation = 'source-over';
}

// A row of icicles hanging from the top edge.
function icicleSprite(g, T, R) {
  for (let i = 0; i < 15; i++) {
    const x = -0.93 + i * 0.133 + (R() - 0.5) * 0.05;
    const w = 0.025 + R() * 0.035;
    const len = Math.min(1.9, 0.2 + Math.pow(R(), 2) * 1.7);
    const gr = g.createLinearGradient(0, 1, 0, 1 - len);
    gr.addColorStop(0, T(0.72));
    gr.addColorStop(1, T(0.45, 0.7));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(x - w, 1);
    g.lineTo(x + w, 1);
    g.lineTo(x + (R() - 0.5) * 0.02, 1 - len);
    g.closePath();
    g.fill();
  }
}

// A common loon on the water, facing left: black head, white chequered back, white necklace.
function loonSprite(g, T, R) {
  g.fillStyle = T(0.2);
  g.beginPath();
  g.moveTo(-0.55, -0.2);
  g.quadraticCurveTo(0.1, -0.42, 0.95, -0.12);
  g.quadraticCurveTo(0.6, 0.18, 0.0, 0.12);
  g.quadraticCurveTo(-0.45, 0.1, -0.55, -0.2);
  g.fill();
  g.beginPath();
  g.moveTo(-0.42, 0.0);
  g.quadraticCurveTo(-0.5, 0.35, -0.6, 0.55);
  g.lineTo(-0.38, 0.55);
  g.quadraticCurveTo(-0.26, 0.3, -0.2, 0.05);
  g.fill();
  g.beginPath();
  g.ellipse(-0.53, 0.6, 0.13, 0.11, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(-0.62, 0.62);
  g.lineTo(-0.95, 0.56);
  g.lineTo(-0.62, 0.55);
  g.fill();
  g.fillStyle = T(0.95);
  for (let i = 0; i < 26; i++) g.fillRect(-0.2 + R() * 0.9, -0.12 + R() * 0.2, 0.05, 0.035);
  g.fillRect(-0.5, 0.36, 0.18, 0.04);
}

// An irregular mass of snow: dollops of several sizes, lit from above, with a ragged underside.
function lumpSprite(g, T, R) {
  const blobs = [];
  for (let i = 0; i < 18; i++) {
    const x = -0.82 + R() * 1.64;
    const e = 1 - Math.abs(x) / 0.95;
    const r = 0.1 + R() * 0.2 * (0.45 + e);
    blobs.push([x, -0.36 + R() * 0.22 + e * 0.34 * R(), r]);
  }
  blobs.sort((a, b) => a[1] - b[1]);
  for (const [x, y, r] of blobs) {
    const gr = g.createLinearGradient(0, y - r, 0, y + r);
    gr.addColorStop(0, T(0.4));
    gr.addColorStop(0.55, T(0.5));
    gr.addColorStop(1, T(0.6));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 11; i++) {
    g.beginPath();
    g.ellipse(-0.95 + i * 0.19 + R() * 0.08, -0.66 - R() * 0.12, 0.1 + R() * 0.05, 0.14 + R() * 0.1, 0, 0, TAU);
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';
}

// A curtain of hanging spruce branchlets falling from the top edge, needles all along them.
function hangSprite(g, T, R) {
  g.lineCap = 'round';
  for (let k = 0; k < 7; k++) {
    const x0 = -0.8 + k * 0.27 + (R() - 0.5) * 0.12;
    const len = 1.0 + R() * 0.85;
    const sw = (R() - 0.5) * 0.35;
    for (let m = 0; m < 15; m++) {
      const f = m / 14;
      const x = x0 + sw * f * f;
      const y = 0.95 - f * len;
      for (const s of [-1, 1]) {
        const a = -Math.PI / 2 + s * (0.55 + R() * 0.55);
        const nl = (0.07 + R() * 0.07) * (1 - f * 0.35);
        g.strokeStyle = T(0.24 + R() * 0.38 + (1 - f) * 0.12, 0.92);
        g.lineWidth = 0.028;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * nl, y + Math.sin(a) * nl);
        g.stroke();
      }
    }
    g.strokeStyle = T(0.28);
    g.lineWidth = 0.03;
    g.beginPath();
    g.moveTo(x0, 0.95);
    g.quadraticCurveTo(x0 + sw * 0.3, 0.95 - len * 0.5, x0 + sw, 0.95 - len);
    g.stroke();
  }
}

/* ---------- helpers ---------- */

// A colour near c: brightness and a little warm/cool drift.
function J(P, c, k = 0.08, h = 0.03) {
  const v = 1 + (P.rnd() - 0.5) * 2 * k;
  const r = (P.rnd() - 0.5) * 2 * h;
  return [c[0] * v * (1 + r), c[1] * v, c[2] * v * (1 - r)];
}

/* ---------- the snow massif ---------- */

/// The massif: separate mountains standing at different distances, painted far to near, so each
// nearer flank runs diagonally across the one behind it. x, y: the summit; l, r: how steeply each
// flank falls; e: the flank's curve; d: distance; lean: the arete's lean; glacier: the face (-1 left,
// 1 right) that carries a hanging glacier; hut: a refuge on a shoulder.
const MOUNTAINS = [
  { x: -1.32, y: 0.6, l: 0.5, r: 0.55, e: 0.8, d: 0.64 },
  { x: 0.05, y: 0.545, l: 0.45, r: 0.5, e: 0.95, d: 0.68 },
  { x: 1.26, y: 0.6, l: 0.5, r: 0.55, e: 0.8, d: 0.62 },
  { x: 0.23, y: 0.585, l: 0.55, r: 0.6, e: 0.9, d: 0.64 },
  { x: -0.16, y: 0.61, l: 0.5, r: 0.62, e: 0.88, d: 0.6, lean: -0.2 },
  { x: -0.99, y: 0.665, l: 0.58, r: 0.52, e: 0.82, d: 0.55, lean: 0.12 },
  { x: 0.95, y: 0.685, l: 0.52, r: 0.55, e: 0.8, d: 0.54, lean: -0.1 },
  { x: -0.37, y: 0.705, l: 0.72, r: 0.55, e: 0.84, d: 0.52, lean: -0.12, hut: [0.08] },
  { x: 0.43, y: 0.665, l: 0.64, r: 0.5, e: 0.78, d: 0.5, lean: 0.15, glacier: -1 },
  { x: 0.68, y: 0.745, l: 0.56, r: 0.62, e: 0.78, d: 0.47, lean: -0.2 },
  { x: -0.6, y: 0.8, l: 0.5, r: 0.66, e: 0.74, d: 0.45, lean: 0.2, glacier: 1 },
  // lower shoulders standing in front of the big peaks' feet
  { x: -0.83, y: 0.535, l: 0.62, r: 0.55, e: 0.9, d: 0.4, lean: 0.1 },
  { x: -0.25, y: 0.49, l: 0.55, r: 0.62, e: 0.95, d: 0.43 },
  { x: 0.56, y: 0.52, l: 0.6, r: 0.55, e: 0.9, d: 0.41, lean: -0.1 },
];
const MOON_X = -0.4; // the moon (and the noon sun) stand over the massif's left shoulder

// Cumulative lengths along a polyline, and the point a length s along it.
function lengths(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return cum;
}
function atLen(pts, cum, s) {
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (cum[m] < s) lo = m;
    else hi = m;
  }
  const f = clamp((s - cum[lo]) / (cum[hi] - cum[lo] || 1e-9));
  return [lerp(pts[lo][0], pts[hi][0], f), lerp(pts[lo][1], pts[hi][1], f)];
}

// Fills the band between two paired polylines a[i] .. b[i] with triangles whose anti-aliased
// edges lie on a and b (the rungs between them are seamless). style(i, st) sets st for rung i.
function strip(P, a, b, st, style) {
  for (let i = 0; i + 1 < a.length; i++) {
    style(i, st);
    const c1 = st.c;
    const c2 = st.c2;
    P.tri(a[i][0], a[i][1], b[i][0], b[i][1], b[i + 1][0], b[i + 1][1], st);
    st.c = mixc(c1, c2, 0.5);
    P.tri(b[i + 1][0], b[i + 1][1], a[i][0], a[i][1], a[i + 1][0], a[i + 1][1], st);
  }
}

// Each mountain is two faces of clean snow meeting at an arete: the band between the arete and
// the skyline of that flank, filled as a ladder of rungs, a spur splitting it into two facets. The
// face turned from the moon is painted deeper and bluer and takes less light, so the form holds by
// moonlight; the light still warms whichever face it reaches at dawn and dusk. Rock is gathered
// along the aretes, into buttresses low on each face and one long rib broken by snow ledges; the
// rest stays clean snow. Each mountain's foot is misted before the nearer ones are painted over it.
function massif(P, env, mts, o) {
  const x0 = env.x0 - 0.1;
  const x1 = env.x1 + 0.1;
  const bottom = o.base - 0.012;
  const ov = 0.0015;
  const st = { aa: false, tone: 1 };
  const rk = { aa: false, tone: 1 };
  const ln = { tone: 0.6 };
  const sk = { tone: 0.7 };
  const dMid = (x) => (o.dMid || 0) * (1 - smooth(0.1, 0.42, Math.abs(x - 0.04)));
  mts.forEach((p, mi) => {
    const seed = o.seed + mi * 37;
    // a shoulder or sub-summit on each flank, so the skyline steps down rather than running straight
    const sh = [-1, 1].map((s, k) => [s * lerp(0.07, 0.2, hash1(seed + k)), lerp(0.045, 0.12, hash1(seed + k + 7))]);
    const e = p.e - 0.08;
    const hOf = (x) => {
      const dx = x - p.x;
      let v = p.y - (dx < 0 ? p.l : p.r) * Math.pow(Math.abs(dx), e);
      for (const [so, drop] of sh) {
        const dd = dx - so;
        v = Math.max(v, p.y - drop - 1.15 * (dd < 0 ? p.l : p.r) * Math.pow(Math.abs(dd), e));
      }
      const alt = clamp((v - o.base) / 0.3);
      return v + (0.026 * (ridge1(x * 6.5 + seed * 0.13, 5) - 0.45) + 0.014 * (fbm1(x * 13 + seed, 3) - 0.5)) * (0.3 + alt) + 0.002 * (n1(x * 90 + seed) - 0.5);
    };
    // the summit, and the skyline down each flank to where it sinks below the hills
    let sx = p.x;
    for (let x = p.x - 0.04; x <= p.x + 0.04; x += 0.002) if (hOf(x) > hOf(sx)) sx = x;
    const S = [sx, hOf(sx)];
    if (S[0] < x0 - 0.5 || S[0] > x1 + 0.5) return;
    const flank = (side) => {
      const out = [S];
      let x = sx;
      for (;;) {
        x += side * 0.002;
        const y = hOf(x);
        if (y < bottom || x < x0 || x > x1) {
          out.push([x, bottom]);
          break;
        }
        out.push([x, y]);
      }
      return out;
    };
    const ar = [S];
    for (let y = S[1] - 0.005; y > bottom; y -= 0.005) {
      const hg = S[1] - y;
      ar.push([S[0] + (p.lean || 0) * hg + 0.26 * (fbm1(y * 5 + p.x * 3, 2) - 0.5) * hg, y]);
    }
    ar.push([ar[ar.length - 1][0], bottom]);
    const arCum = lengths(ar);
    const moonSide = p.x > MOON_X ? -1 : 1;
    const faces = [];
    for (const side of [-1, 1]) {
      const O = flank(side);
      const cum = lengths(O);
      const Lo = cum[cum.length - 1];
      const La = arCum[arCum.length - 1];
      const I = O.map((_, i) => atLen(ar, arCum, (cum[i] / Lo) * La));
      const lit = side === moonSide;
      const last = O.length - 1;
      faces.push({ O, I, side, lit, n: O.length, at: (i, f) => {
        i = i < 0 ? 0 : i > last ? last : i;
        return [lerp(I[i][0], O[i][0], f), lerp(I[i][1], O[i][1], f)];
      } });
    }

    // the planes
    P.seed(seed);
    for (const F of faces) {
      const { O, I, side, n } = F;
      const iS = Math.floor(n * P.r(0.3, 0.55));
      const fsEnd = P.r(0.4, 0.65);
      F.fs = (i) => (i < iS ? 1 : lerp(1, fsEnd, Math.pow((i - iS) / Math.max(1, n - 1 - iS), 0.7)));
      const Ish = side < 0 ? I.map((q) => [q[0] + ov, q[1]]) : I;
      const A = [];
      const A2 = [];
      for (let i = 0; i < n; i++) {
        const fs = F.fs(i);
        if (fs >= 1) {
          A.push(O[i]);
          A2.push(O[i]);
        } else {
          const q = F.at(i, fs);
          const ux = O[i][0] - I[i][0];
          const uy = O[i][1] - I[i][1];
          const ul = Math.hypot(ux, uy) || 1;
          A.push([q[0] + (ux / ul) * ov, q[1] + (uy / ul) * ov]);
          A2.push(q);
        }
      }
      // the moonlit face pale and fully lit; the face turned away deeper, bluer, half in shade
      F.nxA = side * (F.lit ? 0.62 : 0.88);
      F.nyA = F.lit ? 0.3 : 0.08;
      F.nxB = side * (F.lit ? 0.84 : 0.97);
      F.nyB = F.lit ? 0.12 : 0.0;
      const style = (nx, ny, outer) => (i, s) => {
        const t = i / (n - 1);
        const c = F.lit ? mixc(mixc(SNOW_WARM, SNOW, 0.6), SNOW_SH, Math.pow(t, 1.3) * 0.55 + (outer ? 0.06 : 0)) : mixc(mixc(SNOW_SH, '#aab7d4', 0.5), SNOW_DEEP, 0.15 + Math.pow(t, 1.1) * 0.5 + (outer ? 0.08 : 0));
        s.c = mixc(c, SNOW_DEEP, 0.05);
        s.c2 = c;
        s.lit = (F.lit ? lerp(1, 0.72, Math.pow(t, 1.3)) : lerp(0.62, 0.42, t)) * (outer ? 0.95 : 1);
        s.nx = nx;
        s.ny = ny;
        s.d = p.d + dMid((I[i][0] + O[i][0]) / 2);
        s.a = 1;
      };
      strip(P, Ish, A, st, style(F.nxA, F.nyA, false));
      if (iS < n - 1) strip(P, A2.slice(iS - 1), O.slice(iS - 1), st, ((sty) => (i, s) => sty(i + iS - 1, s))(style(F.nxB, F.nyB, true)));
    }

    // a few soft washes, cooler or warmer, as a painter would lay them
    P.mode(MODE.GLAZE);
    for (const F of faces) {
      for (let k = 0; k < 3; k++) {
        const q = F.at((P.rnd() * (F.n - 1)) | 0, P.r(0.1, 0.9));
        P.soft(q[0], q[1], P.r(0.03, 0.07), P.r(0.02, 0.04), { c: F.lit ? '#f1e7dc' : '#9fb0d6', a: P.r(0.15, 0.28) }, P.r(-0.6, 0.6));
      }
    }
    P.mode(MODE.PAINT);

    // rock and snow features in each face's own (rung, across) coordinates
    for (const F of faces) {
      const { O, I, side, n } = F;
      if (n < 20) continue;
      const rd = (i) => {
        const ux = O[i][0] - I[i][0];
        const uy = O[i][1] - I[i][1];
        const l = Math.hypot(ux, uy) || 1e-6;
        return [ux / l, uy / l, l];
      };
      const rockStyle = (nx, ny, lit) => (i, s) => {
        const c = mixc(ROCK, ROCK_LIT, (F.lit ? 0.45 : 0.15) + 0.25 * n1(i * 0.05 + nx * 5));
        s.c = mul(c, 0.82);
        s.c2 = c;
        s.nx = nx;
        s.ny = ny;
        s.lit = lit * (F.lit ? 1 : 0.6) * lerp(1, 0.7, i / n);
        s.d = p.d + dMid(I[i][0]);
        s.a = 1;
      };
      // Rock along a fall line f(i), half-width w(i) (world): angular (its edges kinked at a coarse
      // step), its flanks facing two ways, broken by snow ledges into long pieces.
      const rib = (iA, iB, fAt, wAt) => {
        const sd = P.r(0, 100);
        const kink = (m, k) => {
          const a = Math.floor(m / 9);
          const t = m / 9 - a;
          return lerp(n1(a * 1.7 + sd + k), n1((a + 1) * 1.7 + sd + k), t);
        };
        let i = iA;
        while (i < iB) {
          const j = Math.min(iB, i + 25 + ((P.rnd() * 70) | 0));
          const Lp = [];
          const Cp = [];
          const Rp = [];
          for (let m = i; m <= j; m++) {
            const [ux, uy] = rd(m);
            const c = F.at(m, fAt(m));
            const e = Math.min(1, (m - i + 1) / 5, (j - m + 1) / 3);
            const w = wAt(m) * e;
            const wl = w * (0.45 + 1.1 * kink(m, 0));
            const wr = w * (0.45 + 1.1 * kink(m, 40));
            Lp.push([c[0] - ux * wl, c[1] - uy * wl]);
            Cp.push(c);
            Rp.push([c[0] + ux * wr, c[1] + uy * wr]);
          }
          if (Lp.length > 1) {
            strip(P, Lp, Cp, rk, rockStyle(-side * 0.45, 0.1, 0.85));
            strip(P, Cp, Rp, rk, rockStyle(side * 0.95, 0.0, 1));
          }
          i = j + 2 + ((P.rnd() * 3) | 0);
        }
      };
      // the arete's spine of rock, wider low down
      const sA = Math.floor(n * 0.05);
      const sB = Math.floor(n * P.r(0.5, 0.75));
      rib(sA, sB, () => 0, (m) => {
        const [, , l] = rd(m);
        return Math.min(l * 0.08, lerp(0.002, F.lit ? 0.007 : 0.012, (m - sA) / (sB - sA)));
      });
      // the buttress low on the face, by the arete
      const bA = Math.floor(n * P.r(0.4, 0.55));
      const bw = P.r(0.08, 0.14);
      rib(bA, n - 2, (m) => 0.5 * bw * smooth(bA, n, m), (m) => {
        const [, , l] = rd(m);
        return l * 0.5 * bw * smooth(bA, n, m) + 0.001;
      });
      // one long rib down the face
      if (P.rnd() < 0.75) {
        const f0 = P.r(0.45, 0.7);
        const iA = Math.floor(n * P.r(0.15, 0.3));
        const iB = Math.floor(n * P.r(0.7, 0.9));
        const ph = P.r(0, 50);
        const wmax = P.r(0.009, 0.017);
        rib(iA, iB, (m) => f0 + 0.06 * (fbm1(m * 0.01 + ph, 2) - 0.5), (m) => wmax * lerp(0.3, 1, Math.pow((m - iA) / (iB - iA + 1), 0.7)));
      }
      // a couloir of smooth snow between the arete and the rib
      const cs = { aa: false, tone: 1 };
      if (P.rnd() < 0.7) {
        const fc = P.r(0.22, 0.36);
        const iA = Math.floor(n * P.r(0.08, 0.25));
        const iB = Math.floor(n * P.r(0.7, 0.9));
        const Lp = [];
        const Rp = [];
        for (let m = iA; m <= iB; m++) {
          const [ux, uy] = rd(m);
          const c = F.at(m, fc + 0.02 * Math.sin(m * 0.02));
          const w = lerp(0.0012, 0.007, Math.pow((m - iA) / (iB - iA), 0.8));
          Lp.push([c[0] - ux * w, c[1] - uy * w]);
          Rp.push([c[0] + ux * w, c[1] + uy * w]);
        }
        strip(P, Lp, Rp, cs, (i, s) => {
          const t = (i + iA) / n;
          const c = F.lit ? mixc(SNOW, SNOW_SH, 0.3 + t * 0.4) : mixc(SNOW_SH, SNOW_DEEP, 0.35 + t * 0.4);
          s.c = c;
          s.c2 = mixc(c, SNOW, 0.25);
          s.nx = side * 0.3;
          s.ny = 0.4;
          s.lit = (F.lit ? 0.9 : 0.55) * lerp(1, 0.7, t);
          s.d = p.d + dMid(Lp[i][0]);
          s.a = 1;
        });
      }
      // faint strokes down the fall line, in the colour of the plane beneath
      const ns = Math.round(n * 1.2);
      for (let q = 0; q < ns; q++) {
        const i = (P.rnd() * (n - 12)) | 0;
        const f = P.r(0.05, 0.95);
        const j = Math.min(n - 1, i + 5 + ((P.rnd() * 12) | 0));
        const a = F.at(i, f);
        const b = F.at(j, f + P.r(-0.01, 0.01));
        const outer = f > F.fs(i);
        const t = i / n;
        const c = P.rnd() < 0.5 ? (F.lit ? SNOW_WARM : SNOW_SH) : SNOW_DEEP;
        sk.c = c;
        sk.c2 = c;
        sk.nx = outer ? F.nxB : F.nxA;
        sk.ny = outer ? F.nyB : F.nyA;
        sk.lit = F.lit ? lerp(1, 0.72, t) : lerp(0.62, 0.42, t);
        sk.d = p.d + dMid(a[0]);
        sk.a = P.r(0.08, 0.18);
        P.line(a[0], a[1], b[0], b[1], P.r(0.0014, 0.003), sk, SPR.STROKE);
      }
      // the cornice: a lit lip along the high skyline, a blue shadow under its overhang
      for (let i = 0; i + 1 < n - 1; i++) {
        const alt = (O[i][1] - o.base) / (p.y - o.base);
        if (alt < 0.5) continue;
        ln.c = SNOW_WARM;
        ln.c2 = SNOW_WARM;
        ln.lit = 1;
        ln.nx = side * 0.3;
        ln.ny = 0.95;
        ln.d = p.d + dMid(O[i][0]);
        ln.a = 1;
        P.line(O[i][0], O[i][1] - 0.0009, O[i + 1][0], O[i + 1][1] - 0.0009, 0.0018, ln);
        ln.c = SNOW_DEEP;
        ln.c2 = SNOW_DEEP;
        ln.lit = 0.5;
        ln.ny = -0.4;
        ln.a = 0.45;
        P.line(O[i][0], O[i][1] - 0.0034, O[i + 1][0], O[i + 1][1] - 0.0034, 0.0022, ln);
      }
    }

    // a hanging glacier: a tongue of old ice draped from high on the face, crevassed, ending in a
    // cliff of blue seracs over a dark rock wall
    for (const F of faces) {
      if (p.glacier !== F.side || F.n < 60) continue;
      const n = F.n;
      const iA = Math.floor(n * 0.07);
      const iB = Math.floor(n * 0.22);
      const fa = 0.3;
      const fb = 0.72;
      const edge = (f) => iB + Math.round(n * 0.025 * Math.sin(((f - fa) / (fb - fa)) * Math.PI));
      const top = [];
      const bot = [];
      for (let f = fa; f <= fb + 1e-6; f += 0.02) {
        const e = edge(f);
        top.push(F.at(Math.min(n - 1, e + 1), f));
        bot.push(F.at(Math.min(n - 1, e + 2 + Math.round(n * 0.005 * n1(f * 30))), f));
      }
      strip(P, top, bot, rk, (i, s) => {
        const c = mixc(ROCK, ROCK_LIT, F.lit ? 0.4 : 0.15);
        s.c = mul(c, 0.8);
        s.c2 = c;
        s.nx = F.side * 0.9;
        s.ny = -0.1;
        s.lit = F.lit ? 0.9 : 0.55;
        s.d = p.d + dMid(top[i][0]);
        s.a = 1;
      });
      const it = [];
      const ib = [];
      for (let f = fa; f <= fb + 1e-6; f += 0.02) {
        it.push(F.at(iA + Math.round(n * 0.03 * Math.abs(Math.sin(f * 7))), f));
        ib.push(F.at(edge(f), f));
      }
      strip(P, it, ib, rk, (i, s) => {
        s.c = F.lit ? rgb('#dce9f3') : rgb('#a9bfd8');
        s.c2 = s.c;
        s.nx = F.nxA * 0.8;
        s.ny = 0.45;
        s.lit = F.lit ? 1 : 0.6;
        s.d = p.d + dMid(it[i][0]);
        s.a = 1;
      });
      const cr = { c: '#7392b3', lit: 0.8, a: 0.75, tone: 0.8 };
      for (let r = 0; r < 5; r++) {
        const i = Math.round(lerp(iA + n * 0.04, iB - 2, (r + 0.5) / 5));
        const f0 = P.r(fa + 0.02, fa + 0.15);
        const f1 = P.r(fb - 0.15, fb - 0.02);
        let prev = F.at(i, f0);
        for (let f = f0 + 0.04; f <= f1; f += 0.04) {
          const q = F.at(i + ((P.rnd() * 3) | 0) - 1, f);
          cr.nx = F.side * 0.6;
          cr.d = p.d + dMid(q[0]);
          if (P.rnd() > 0.15) P.line(prev[0], prev[1], q[0], q[1], 0.0011, cr, SPR.DRY);
          prev = q;
        }
      }
      const sr = { tone: 1 };
      for (let f = fa + 0.01; f < fb; f += 0.011) {
        const e = edge(f);
        const a = F.at(e - 1, f);
        const b = F.at(Math.min(n - 1, e + 2), f + P.r(-0.004, 0.004));
        const c = P.rnd() < 0.7 ? mixc('#4f86b8', '#9cc4e2', P.rnd()) : mixc('#d9e8f2', SNOW, P.rnd());
        sr.c = mul(c, 0.85);
        sr.c2 = c;
        sr.nx = F.side * 0.7;
        sr.ny = -0.05;
        sr.lit = 0.95;
        sr.d = p.d + dMid(a[0]);
        sr.a = 1;
        P.line(a[0], a[1], b[0], b[1], P.r(0.003, 0.005), sr, SPR.KNIFE);
      }
    }

    if (p.hut) {
      const hx = S[0] + p.hut[0];
      const hy = hOf(hx) - 0.002;
      const d = p.d + dMid(hx);
      P.rect(hx - 0.004, hy - 0.001, hx + 0.004, hy + 0.0045, { c: '#7a5a46', d, lit: 0.9, nx: 0.3 });
      P.tri(hx - 0.0055, hy + 0.0045, hx + 0.0055, hy + 0.0045, hx, hy + 0.0085, { c: SNOW, d, lit: 1, ny: 0.8 });
      P.rect(hx - 0.0015, hy + 0.001, hx + 0.0005, hy + 0.003, { c: '#ffd48a', d: d * 0.8, em: 1, lit: 1 });
    }

    // mist in the cols: this mountain's foot sinks into the air before nearer ones are painted
    P.mode(MODE.DEPTH);
    const hgt = S[1] - o.base;
    for (let x = S[0] - hgt * 1.4; x <= S[0] + hgt * 1.4; x += 0.05) {
      P.soft(x + P.r(-0.02, 0.02), o.base + hgt * P.r(0.08, 0.2), P.r(0.08, 0.14), hgt * P.r(0.22, 0.32), { d: Math.min(0.95, p.d + 0.3), a: P.r(0.45, 0.65) });
    }
    P.mode(MODE.PAINT);
  });

  // The whole range's foot dissolves into the haze rising from the valley.
  P.mode(MODE.DEPTH);
  P.seed(o.seed + 999);
  for (let k = 0; k < 6; k++) {
    for (let x = x0; x < x1; x += 0.07) P.soft(x + P.r(-0.03, 0.03), o.base + k * 0.018, P.r(0.09, 0.14), 0.03, { d: 0.95, a: 0.55 * (1 - k / 6) });
  }
  P.mode(MODE.PAINT);
}

/* ---------- forested foothills ---------- */

// Two folds of forested hills between the massif and the lake, low in the middle (where the far
// saddle shows behind the timer) and climbing toward the sides; mist lies between them.
const hillFar = (x) => 0.35 + 0.085 * smooth(0.1, 0.8, Math.abs(x + 0.02)) + 0.035 * (fbm1(x * 2.1 + 8.3, 4) - 0.4);
const rangeTop = (x) => 0.322 + 0.06 * smooth(0.15, 0.9, Math.abs(x + 0.06)) + 0.03 * (fbm1(x * 2.6 + 3.3, 4) - 0.4);

// Avalanche chutes: [x at the crest, half-width at the foot, how far down they run, drift].
const CHUTES_FAR = [[-0.74, 0.016, 0.085, 0.12], [-0.53, 0.02, 0.1, -0.1], [-0.36, 0.012, 0.07, 0.08], [0.37, 0.018, 0.09, -0.12], [0.63, 0.014, 0.08, 0.1], [0.92, 0.018, 0.09, -0.08]];
const CHUTES_NEAR = [[-0.62, 0.014, 0.05, 0.1], [0.5, 0.012, 0.045, -0.1]];

// Forest on a fold of hills: trees in groves and clumps with snowy clearings between, the odd
// golden larch and bare snag standing out, avalanche chutes cut clean down from the crest.
function hills(P, env, top, o) {
  const { d, base, seed } = o;
  const x0 = env.x0 - 0.05;
  const x1 = env.x1 + 0.05;
  P.ridge(top, base, { cb: o.cb, ct: o.ct, yb: base, yt: base + 0.12, d, lit: 0.7, slope: 0.5, span: 0.04 });
  const chutes = o.chutes || [];
  const chuteAt = (x, y) => {
    for (const [cx, w, len, dr] of chutes) {
      const tc = top(cx);
      const f = (tc - y) / len;
      if (f < -0.05 || f > 1) continue;
      if (Math.abs(x - cx - dr * (tc - y)) < lerp(0.25, 1, clamp(f)) * w) return true;
    }
    return false;
  };
  // the chutes: smooth strips of snow, a shaded edge on one side
  const sn = { aa: false, d, tone: 1 };
  for (const [cx, w, len, dr] of chutes) {
    if (cx < x0 - 0.05 || cx > x1 + 0.05) continue;
    const tc = top(cx) - 0.002;
    const L = [];
    const R = [];
    for (let k = 0; k <= 16; k++) {
      const f = k / 16;
      const y = tc - f * len;
      const c = cx + dr * (tc - y);
      const ww = (0.12 + 0.88 * Math.pow(f, 1.4) + 0.5 * smooth(0.8, 1, f)) * w * (0.85 + 0.3 * n1(f * 9 + cx * 20));
      L.push([c - ww, y]);
      R.push([c + ww, y]);
    }
    strip(P, L, R, sn, (i, s) => {
      const c = mixc(SNOW_SH, SNOW, 0.75 - (i / 16) * 0.3);
      s.c = c;
      s.c2 = c;
      s.nx = 0.15;
      s.ny = 0.5;
      s.lit = 0.95;
      s.a = 1;
    });
  }
  // trees: the crest first, rows coming forward
  P.seed(seed + 1);
  const tree = { d, tr: 0.15 };
  const snow = { d, lit: 1, ny: 0.7 };
  const snag = { d, lit: 0.9, c: '#8c847a' };
  const rows = o.rows;
  for (let r = 0; r < rows; r++) {
    const f = r / (rows - 1);
    const n = Math.round((x1 - x0) / (o.s * lerp(0.2, 0.3, f)));
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + P.rnd()) / n) * (x1 - x0);
      const tp = top(x);
      const y = lerp(tp - o.s * 0.15, base + 0.004, Math.pow(f, 0.85)) + P.r(-0.3, 0.3) * o.s * 0.3;
      if (chuteAt(x, y)) continue;
      // groves and clearings: the crest stays wooded, lower down the forest opens into meadows
      const grove = fbm2(x * 7 + seed, y * 12, 3);
      if (grove < 0.3 + 0.16 * f) continue;
      const tall = smooth(0.45, 0.8, grove);
      const h = o.s * P.r(0.6, 1.1) * lerp(0.75, 1.35, tall) * lerp(0.95, 1.2, f);
      const w = h * P.r(0.3, 0.44);
      const sl = top(x + 0.01) - top(x - 0.01);
      tree.nx = clamp(-sl * 12 + P.r(-0.5, 0.5), -0.8, 0.8);
      tree.lit = lerp(0.6, 1, clamp((y - base) / (tp - base + 0.001)));
      const kind = P.rnd();
      if (kind < 0.012 && tall > 0.3) {
        // a bare snag above the canopy
        snag.d = d;
        P.line(x, y, x + P.r(-0.002, 0.002), y + h * 1.25, Math.max(0.0012, w * 0.08), snag);
        P.line(x, y + h * 0.8, x + P.r(-1, 1) * w * 0.4, y + h * 0.95, Math.max(0.0008, w * 0.04), snag);
        continue;
      }
      const golden = o.larch && fbm2(x * 3 + seed * 2, y * 5, 2) > 0.62 && P.rnd() < 0.45;
      tree.c = golden ? J(P, mixc('#b9822a', '#d9a840', P.rnd()), 0.1) : J(P, mixc(o.t0, o.t1, P.rnd()), 0.1);
      tree.c2 = golden ? mixc(tree.c, '#f0c860', 0.4) : mixc(tree.c, '#3d6150', 0.4);
      const v = P.rnd() < 0.5;
      P.sprout(x, y, w, h, P.r(-0.04, 0.04), v ? S.CONE : S.CONE2, tree);
      snow.c = mixc(SNOW_SH, SNOW, P.r(0.2, 0.9));
      snow.c2 = SNOW;
      snow.nx = tree.nx;
      snow.a = golden ? P.r(0.15, 0.35) : P.r(0.4, 0.85);
      P.sprout(x, y, w, h, 0, v ? S.CONESNOW : S.CONE2SNOW, snow);
    }
  }
}

function waterfall(P) {
  // A slender fall off the far fold: a thread of water down a dark cleft, half locked in ice.
  const wx = -0.27;
  const top = hillFar(wx) - 0.006;
  const bot = rangeTop(wx) - 0.004;
  P.seed(305);
  const cliff = { d: 0.42, lit: 0.75 };
  for (let i = 0; i < 160; i++) {
    const y = P.r(bot, top + 0.004);
    const w = 0.004 + 0.012 * (1 - Math.abs((y - (top + bot) / 2) / (top - bot + 0.01)) * 1.6);
    const x = wx + (top - y) * 0.04 + P.r(-1, 1) * Math.max(0.003, w);
    cliff.c = mixc(ROCK, '#3e434f', P.rnd());
    cliff.c2 = cliff.c;
    cliff.nx = x < wx ? -0.6 : 0.6;
    cliff.a = 0.85;
    P.dab(x, y, P.r(0.003, 0.006), P.r(0.006, 0.014), P.r(-0.15, 0.15), SPR.KNIFE, cliff);
  }
  const ice = { d: 0.42, lit: 0.9, ny: 0.2 };
  for (let i = 0; i < 70; i++) {
    const y = P.r(bot, top);
    const x = wx + P.g() * 0.0035 + (top - y) * 0.04;
    ice.c = mixc('#a9c7de', SNOW, P.rnd());
    ice.c2 = ice.c;
    ice.nx = P.r(-0.5, 0.5);
    P.dab(x, y, P.r(0.002, 0.005), P.r(0.008, 0.02), P.r(-0.08, 0.08), SPR.STROKE, ice);
  }
  P.line(wx, top, wx + (top - bot) * 0.04, bot, 0.0018, { c: '#eef6fb', d: 0.4, lit: 1, a: 0.9 });
}

/* ---------- far-shore larches and snags ---------- */

function larch(P, x, y0, h, w, d) {
  P.line(x, y0 - 0.002, x, y0 + h, Math.max(0.0012, w * 0.07), { c: '#5a4636', d, lit: 0.7 });
  // drooping tiers of twigs, then the gold
  const tw = { c: '#6b5440', d, lit: 0.8 };
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9;
    const ty = y0 + h * (0.12 + 0.82 * t);
    const r = w * (1 - t) + 0.002;
    for (const s of [-1, 1]) P.line(x, ty, x + s * r, ty - r * 0.35, 0.0007, tw);
  }
  const st = { d, tr: 0.55 };
  for (let i = 0; i < 90; i++) {
    const t = Math.pow(P.rnd(), 0.85);
    const ty = y0 + h * (0.1 + 0.88 * t);
    const r = w * (1 - t) + 0.002;
    const u = P.r(-1, 1);
    const c = J(P, mixc('#c98a22', '#f0c050', P.rnd()), 0.12);
    st.c = mul(c, 0.85);
    st.c2 = c;
    st.lit = lerp(0.75, 1, t);
    st.nx = u * 0.8;
    P.dab(x + u * r, ty - Math.abs(u) * r * 0.3, r * P.r(0.35, 0.7), r * P.r(0.3, 0.55), P.r(-0.5, 0.5), P.rnd() < 0.6 ? SPR.SPECK : SPR.DAB2, st);
  }
  const sn = { d, c: SNOW, lit: 1, ny: 0.8, a: 0.7 };
  for (let i = 0; i < 7; i++) {
    const t = P.rnd();
    const r = w * (1 - t);
    P.dab(x + P.r(-0.8, 0.8) * r, y0 + h * (0.1 + 0.85 * t), r * 0.5, r * 0.16, 0, S.CAP, sn);
  }
}

// A dead spruce, silvered: stubs of branches shortening toward a broken top.
function snag(P, x, y0, h, d) {
  const c = '#b2a99c';
  P.limb([[x, y0 - 0.002], [x + 0.001, y0 + h * 0.5], [x - 0.001, y0 + h]], 0.0034, 0.0013, { c, d, lit: 0.95 }, { round: 0.7 });
  const br = { c: '#9d9488', d, lit: 0.9 };
  for (let i = 0; i < 14; i++) {
    const t = 0.2 + (i / 14) * 0.75;
    const by = y0 + h * t;
    const s = i % 2 ? 1 : -1;
    const l = (1 - t) * 0.016 * P.r(0.5, 1.2) + 0.002;
    P.line(x, by, x + s * l, by - l * P.r(0.1, 0.5), 0.0008, br);
  }
  P.dab(x, y0 + h * 0.4, 0.004, 0.0015, 0, S.CAP, { c: SNOW, d, lit: 1, ny: 0.9, a: 0.8 });
}
/* ---------- far shore and the cabin ---------- */

const shoreTop = (x) => WATER + 0.011 + 0.006 * fbm1(x * 6 + 1.7, 3);

// Where the framing trees and the cabin go. On a portrait phone the trees shrink and step to the
// edges so the lake, the cabin and the massif still show between them.
function layout(env) {
  const p = env.portrait;
  const k = p ? 0.5 : 1;
  const cab = p ? Math.max(-0.42, env.x0 + 0.1) : -0.42;
  const sx = p ? env.x1 + 0.015 : Math.min(0.6, env.x1 - 0.22);
  return { k, cab, sx, lx: env.x0 + (p ? 0.0 : 0.04), moose: p ? Math.min(0.14, env.x1 - 0.06) : 0.14 };
}

function farShore(P, env, L) {
  const d = 0.22;
  P.ridge(shoreTop, WATER - 0.0006, { cb: '#c9d3e4', ct: '#eef2f8', yb: WATER, yt: WATER + 0.016, d, lit: 0.92, slope: 0.4 });
  // mist pooled along the far shore
  P.mode(MODE.DEPTH);
  P.seed(400);
  for (let x = env.x0 - 0.2; x < env.x1 + 0.2; x += 0.07) P.soft(x + P.r(-0.03, 0.03), WATER + 0.035 + P.r(-0.01, 0.015), P.r(0.12, 0.22), P.r(0.012, 0.025), { d: 0.78, a: P.r(0.45, 0.75) });
  P.mode(MODE.PAINT);

  // Trees along the shore, in loose groups, leaving room for the cabin and the moose.
  P.seed(410);
  const x0 = env.x0 - 0.05;
  const x1 = env.x1 + 0.05;
  const keep = (x) => Math.abs(x - (L.cab + 0.02)) > 0.11 && Math.abs(x - L.moose) > 0.035;
  // Clumps of spruce, tallest in the middle, with open shore between; golden larches and grey snags
  // among them and standing alone in the gaps.
  const trees = [];
  let cx = x0 + P.r(0, 0.05);
  while (cx < x1) {
    const n = 2 + ((P.rnd() * 7) | 0);
    const peakH = P.r(0.06, 0.125);
    for (let j = 0; j < n; j++) {
      const f = n === 1 ? 0.5 : j / (n - 1);
      const tx = cx + j * P.r(0.007, 0.016);
      if (!keep(tx)) continue;
      const h = peakH * (0.35 + 0.65 * Math.sin(f * Math.PI)) * P.r(0.75, 1.1);
      const r = P.rnd();
      trees.push([tx, shoreTop(tx) - P.r(0, 0.006), r < 0.08 ? 1 : r < 0.22 ? 2 : 0, h]);
    }
    cx += n * 0.012 + P.r(0.035, 0.14);
    if (P.rnd() < 0.4) {
      const lx = cx - P.r(0.012, 0.03);
      if (keep(lx)) trees.push([lx, shoreTop(lx) - 0.003, P.rnd() < 0.45 ? 1 : 2, P.r(0.055, 0.095)]);
    }
  }
  trees.sort((a, b) => b[3] - a[3]); // the tall ones behind
  let k = 0;
  for (const [x, y0, kind, h] of trees) {
    P.seed(430 + k++);
    if (kind === 1) snag(P, x, y0, h * 1.1, d);
    else if (kind === 2) larch(P, x, y0, h * 0.95, h * 0.2, d);
    else spruce(P, { x, y0, top: y0 + h, R: h * P.r(0.19, 0.26), d, seed: 1000 + k, gap0: 0.0042, gap1: 0.0075, snowT: 0.0015, skirt: 0.04, lit: 0.95 });
  }
  // Boulders and drifts on the shore, reeds and an ice rim at the waterline.
  P.seed(420);
  const rk = { d, lit: 0.9, ny: 0.4, tone: 1 };
  const cap = { d, lit: 1, ny: 0.8 };
  for (let i = 0; i < 26 * (x1 - x0); i++) {
    const x = P.r(x0, x1);
    if (Math.abs(x - L.cab) < 0.06 || fbm1(x * 7 + 3, 2) < 0.45) continue; // in scattered groups
    const s = P.r(0.003, 0.013) * (P.rnd() < 0.15 ? 1.5 : 1);
    rk.c = J(P, GRANITE, 0.12);
    rk.nx = P.r(-0.4, 0.4);
    P.dab(x, WATER + s * 0.25, s * 1.4, s, P.r(-0.2, 0.2), S.GRANITE, rk);
    cap.c = mixc(SNOW_SH, SNOW, 0.6);
    cap.c2 = SNOW;
    P.dab(x, WATER + s * 0.62, s * 1.3, s * 0.55, P.r(-0.1, 0.1), S.CAP, cap);
  }
  const reed = { d, tr: 0.5, ny: 0.4, lit: 0.95 };
  for (let i = 0; i < 16; i++) {
    const x = P.r(x0, x1);
    if (Math.abs(x - L.cab - 0.08) < 0.05) continue;
    const n = 3 + ((P.rnd() * 5) | 0);
    for (let j = 0; j < n; j++) {
      const c = J(P, mixc('#a88d5a', '#cdb47a', P.rnd()), 0.1);
      reed.c = mul(c, 0.7);
      reed.c2 = c;
      const h = P.r(0.01, 0.018);
      P.sprout(x + P.r(-0.01, 0.01), WATER - 0.002, h * 0.28, h, P.r(-0.25, 0.25), P.rnd() < 0.5 ? SPR.REED : SPR.BLADE, reed);
    }
  }
  // the shore ice: a thin white shelf at the waterline
  const ice = { d, lit: 1, ny: 0.9 };
  for (let x = x0; x < x1; x += 0.006) {
    if (fbm1(x * 9 + 4, 2) < 0.4) continue;
    ice.c = mixc('#dfe8f1', SNOW, P.rnd());
    ice.c2 = ice.c;
    P.dab(x, WATER - 0.0012, P.r(0.008, 0.016), P.r(0.0016, 0.003), 0, SPR.DISC, ice);
  }
}

function cabin(P, env, L) {
  const d = 0.22;
  const cx = L.cab;
  const y0 = shoreTop(cx) - 0.003;
  const wl = cx - 0.04;
  const wr = cx + 0.036;
  const wt = y0 + 0.03;
  const ridgeY = y0 + 0.058;
  const gx = cx + 0.062; // far corner of the gable wall
  P.seed(500);

  // Lamp light pooled on the snow (before the lamps themselves, which must keep their own glow).
  P.mode(MODE.GLOW);
  P.soft(wr - 0.004, y0 + 0.001, 0.045, 0.014, { em: 0.6, a: 1 });
  P.soft(cx - 0.018, y0 + 0.004, 0.02, 0.008, { em: 0.35, a: 0.9 });
  P.soft(cx + 0.012, y0 + 0.004, 0.02, 0.008, { em: 0.35, a: 0.9 });
  P.soft(cx + 0.12, y0 + 0.002, 0.018, 0.007, { em: 0.3, a: 0.8 });
  P.mode(MODE.PAINT);

  // Woodpile against the left wall, under a drift of snow.
  const lg = { d, lit: 0.85, nx: -0.2 };
  for (let r = 0; r < 4; r++) {
    for (let k = 0; k < 7; k++) {
      lg.c = J(P, mixc('#b08860', '#d1ab7e', P.rnd()), 0.1);
      lg.c2 = lg.c;
      P.dab(wl - 0.026 + k * 0.0036 + (r % 2) * 0.0018, y0 + 0.002 + r * 0.0032, 0.0036, 0.0036, P.rnd() * 6, S.LOG, lg);
    }
  }
  P.dab(wl - 0.014, y0 + 0.0155, 0.032, 0.007, 0, S.CAP, { d, c: SNOW_SH, c2: SNOW, lit: 1, ny: 0.8 });

  // Gable wall, facing right.
  const logsSide = { d, lit: 0.9, nx: 0.75, ny: 0 };
  P.poly([[wr, y0], [gx, y0 + 0.004], [gx, wt + 0.003], [cx + 0.05, ridgeY], [wr, wt]], { c: '#6a4a32', d, lit: 0.9, nx: 0.75 });
  for (let k = 0; k < 9; k++) {
    const yb = y0 + k * 0.0034;
    const c = J(P, mixc('#5f4230', '#86603f', P.rnd()), 0.08);
    logsSide.c = mul(c, 0.8);
    logsSide.c2 = c;
    P.quad(wr, yb, gx, yb + 0.004, wr, yb + 0.003, logsSide);
  }
  // Front wall: round logs, darker in the joints.
  for (let k = 0; k < 9; k++) {
    const yb = y0 + k * 0.0034;
    const c = J(P, mixc('#6a4a32', '#8e6845', P.rnd()), 0.08);
    P.rect(wl, yb, wr, yb + 0.0036, { c: mul(c, 0.7), c2: mixc(c, '#b08a62', 0.3), d, lit: 0.95, ny: 0.2 });
    P.dab(wl - 0.0012, yb + 0.0018, 0.0034, 0.0034, k, S.LOG, { c: '#c09a6c', d, lit: 0.9, nx: -0.4 });
    P.dab(wr + 0.0010, yb + 0.0018, 0.0034, 0.0034, k + 1, S.LOG, { c: '#b8925f', d, lit: 0.9, nx: 0.4 });
  }
  // Windows, a door, the lantern.
  const win = (x, y, w, h) => {
    P.rect(x - w / 2 - 0.0012, y - h / 2 - 0.0012, x + w / 2 + 0.0012, y + h / 2 + 0.0012, { c: '#d9c7a8', d, lit: 0.95 });
    P.rect(x - w / 2, y - h / 2, x + w / 2, y + h / 2, { c: '#ffc56e', c2: '#ffe3a6', d, lit: 1, em: 1 });
    P.rect(x - 0.0005, y - h / 2, x + 0.0005, y + h / 2, { c: '#3b2a20', d, lit: 0.8 });
    P.rect(x - w / 2, y - 0.0005, x + w / 2, y + 0.0005, { c: '#3b2a20', d, lit: 0.8 });
    P.dab(x, y - h / 2 - 0.0018, w * 1.35, 0.003, 0, S.CAP, { c: SNOW_SH, c2: SNOW, d, lit: 1, ny: 0.8 });
  };
  win(cx - 0.018, y0 + 0.016, 0.011, 0.011);
  win(cx + 0.008, y0 + 0.016, 0.011, 0.011);
  P.rect(wr - 0.013, y0, wr - 0.004, y0 + 0.021, { c: '#4a3021', c2: '#5d3c28', d, lit: 0.9 });
  P.rect(wr - 0.0115, y0 + 0.013, wr - 0.0055, y0 + 0.018, { c: '#ffc56e', d, lit: 1, em: 0.8 });
  P.line(wr - 0.0028, y0 + 0.02, wr - 0.0005, y0 + 0.02, 0.0008, { c: '#2a2420', d, lit: 0.8 });
  P.disc(wr - 0.0014, y0 + 0.0175, 0.0016, 0.0022, { c: '#ffd28a', c2: '#ffeebe', d, lit: 1, em: 1 });

  // Roof: the front plane under deep snow, a cornice along the eave, icicles.
  P.quad(wl - 0.006, wt, wr + 0.004, wt, wl + 0.004, ridgeY, { c: SNOW_SH, c2: SNOW, d, lit: 1, ny: 0.6, nx: -0.15 });
  P.poly([[wr + 0.004, wt], [gx + 0.004, wt + 0.002], [cx + 0.05 + 0.004, ridgeY + 0.001], [cx + 0.046, ridgeY]], { c: mixc(SNOW_SH, SNOW, 0.4), d, lit: 1, ny: 0.4, nx: 0.6 });
  const rs = { d, lit: 1, ny: 0.7 };
  for (let i = 0; i < 40; i++) {
    const u = P.rnd();
    const v = P.rnd();
    const x = lerp(wl - 0.006, wr + 0.004, u) + v * 0.01;
    const y = lerp(wt, ridgeY, v);
    rs.c = mixc(SNOW_SH, SNOW, P.r(0.4, 1));
    rs.c2 = SNOW;
    rs.nx = P.r(-0.3, 0.3);
    P.dab(x, y, P.r(0.006, 0.014), P.r(0.003, 0.006), P.r(-0.1, 0.1), SPR.DAB2, rs);
  }
  for (let x = wl - 0.004; x < wr + 0.004; x += 0.006) P.dab(x, wt + 0.0005, 0.009, 0.0045, P.r(-0.05, 0.05), S.CAP, { c: SNOW_SH, c2: SNOW, d, lit: 1, ny: 0.5 });
  P.dab((wl + wr) / 2, wt - 0.0035, wr - wl + 0.008, 0.007, 0, S.ICICLE, { c: '#d8e6f0', d, lit: 1, ny: -0.2 });
  // Stone chimney with a snow cap.
  const chx = wl + 0.018;
  P.rect(chx - 0.0035, ridgeY - 0.012, chx + 0.0035, ridgeY + 0.008, { c: '#6f6a66', c2: '#8c8680', d, lit: 0.9, nx: 0.2 });
  for (let k = 0; k < 6; k++) P.rect(chx - 0.0035, ridgeY - 0.008 + k * 0.0026, chx + 0.0035, ridgeY - 0.0074 + k * 0.0026, { c: '#4d4844', d, lit: 0.9, a: 0.6 });
  P.dab(chx, ridgeY + 0.0088, 0.009, 0.004, 0, S.CAP, { c: SNOW_SH, c2: SNOW, d, lit: 1, ny: 0.8 });

  // Sauna hut by the water, with its stovepipe.
  const sx = cx + 0.12;
  const sy = shoreTop(sx) - 0.003;
  P.rect(sx - 0.018, sy, sx + 0.014, sy + 0.018, { c: '#5f4230', c2: '#7f5a3c', d, lit: 0.9 });
  for (let k = 0; k < 6; k++) P.rect(sx - 0.018, sy + k * 0.003, sx + 0.014, sy + k * 0.003 + 0.0009, { c: '#3e2a1e', d, lit: 0.85, a: 0.7 });
  P.rect(sx + 0.014, sy + 0.001, sx + 0.024, sy + 0.017, { c: '#55392a', d, lit: 0.9, nx: 0.7 });
  P.rect(sx - 0.006, sy + 0.007, sx + 0.002, sy + 0.012, { c: '#ffb860', d, lit: 1, em: 0.85 });
  P.quad(sx - 0.022, sy + 0.017, sx + 0.017, sy + 0.017, sx - 0.016, sy + 0.03, { c: SNOW_SH, c2: SNOW, d, lit: 1, ny: 0.6 });
  P.rect(sx + 0.008, sy + 0.024, sx + 0.0105, sy + 0.036, { c: '#2d2b2a', d, lit: 0.8 });
  P.dab(sx - 0.002, sy + 0.017, 0.042, 0.005, 0, S.ICICLE, { c: '#d8e6f0', d, lit: 1 });

  // The dock, reaching into the lake, snow on its boards; posts and their reflections.
  const dx = cx + 0.088;
  const post = { c: '#3a2c22', d, lit: 0.7 };
  for (let k = 0; k < 4; k++) {
    const yy = WATER - 0.004 - k * 0.0075;
    const half = 0.008 + k * 0.0012;
    P.rect(dx - half, yy - 0.004, dx - half + 0.0016, yy, post);
    P.rect(dx + half - 0.0016, yy - 0.004, dx + half, yy, post);
    P.rect(dx - half, yy - 0.009, dx - half + 0.0016, yy - 0.004, { c: '#2a2a2c', d, lit: 0.6, a: 0.35 });
    P.rect(dx + half - 0.0016, yy - 0.009, dx + half, yy - 0.004, { c: '#2a2a2c', d, lit: 0.6, a: 0.35 });
  }
  P.poly([[dx - 0.008, WATER + 0.001], [dx + 0.008, WATER + 0.001], [dx + 0.0125, WATER - 0.027], [dx - 0.0125, WATER - 0.027]], { c: '#6b4e38', d, lit: 0.9, ny: 0.6 });
  for (let k = 0; k < 10; k++) {
    const y = WATER - 0.0255 + k * 0.0027;
    const half = lerp(0.0125, 0.008, k / 10);
    P.rect(dx - half, y, dx + half, y + 0.0011, { c: '#4a3628', d, lit: 0.8, a: 0.6 });
  }
  const ds = { d, lit: 1, ny: 0.8 };
  for (let i = 0; i < 24; i++) {
    const t = P.rnd();
    const half = lerp(0.0125, 0.008, t);
    ds.c = mixc(SNOW_SH, SNOW, P.r(0.4, 1));
    ds.c2 = SNOW;
    P.dab(dx + P.r(-0.7, 0.7) * half, WATER - 0.027 + t * 0.027, P.r(0.006, 0.012), P.r(0.002, 0.004), 0, SPR.DAB2, ds);
  }
  // footprints down the dock
  for (let k = 0; k < 8; k++) P.disc(dx + (k % 2 ? 0.002 : -0.002), WATER - 0.004 - k * 0.0028, 0.0011, 0.0006, { c: SNOW_DEEP, d, lit: 0.7, a: 0.8 });

  // The canoe, upturned on the snow beside the dock, snow along its keel.
  const kx = dx - 0.032;
  const ky = shoreTop(kx) - 0.004;
  P.poly([[kx - 0.024, ky + 0.003], [kx - 0.016, ky + 0.0005], [kx + 0.016, ky + 0.0005], [kx + 0.024, ky + 0.003], [kx + 0.014, ky + 0.0055], [kx - 0.014, ky + 0.0055]], { c: '#b3372a', d, lit: 0.95, ny: 0.6 });
  P.rect(kx - 0.02, ky + 0.0005, kx + 0.02, ky + 0.0015, { c: '#6e2018', d, lit: 0.8 });
  P.dab(kx, ky + 0.0062, 0.03, 0.0035, 0, S.CAP, { c: SNOW_SH, c2: SNOW, d, lit: 1, ny: 0.8 });

  // A path trodden from the door to the dock.
  for (let k = 0; k < 14; k++) {
    const t = k / 13;
    P.disc(lerp(wr - 0.008, dx, t) + P.r(-0.001, 0.001), lerp(y0 - 0.001, WATER + 0.002, t), 0.0012, 0.0006, { c: SNOW_DEEP, d, lit: 0.7, a: 0.7 });
  }
}

function moose(P, L) {
  const d = 0.22;
  const h = 0.032;
  const x = L.moose;
  P.dab(x, WATER + 0.35 * h, h * 1.25, h, 0, S.MOOSE, { c: '#4a3a2e', d, lit: 0.9, nx: -0.3 });
  // rings where the muzzle touches the water
  for (let k = 0; k < 3; k++) P.dab(x - h * 0.5, WATER - 0.0015 - k * 0.0008, 0.006 + k * 0.006, 0.0012 + k * 0.0009, 0, SPR.RING, { c: '#d8e4ee', d, lit: 1, a: 0.5 - k * 0.12 });
}

/* ---------- the lake ---------- */

function lake(P, env, L) {
  // Loons with their wakes.
  P.seed(600);
  const loons = [[-0.06, 0.2, 0.022], [0.035, 0.186, 0.017]];
  for (const [x, y, s] of loons) {
    const wake = { c: '#dfe9f2', lit: 1, a: 0.35, d: 0.2 };
    for (let k = 1; k < 9; k++) {
      const f = k / 8;
      wake.a = 0.4 * (1 - f);
      P.line(x + s * 0.35, y - s * 0.12, x + s * 0.35 + f * s * 4, y - s * 0.12 + f * s * 0.35, s * 0.05, wake);
      P.line(x + s * 0.35, y - s * 0.12, x + s * 0.35 + f * s * 4, y - s * 0.12 - f * s * 0.5, s * 0.05, wake);
    }
    P.soft(x + s * 0.1, y - s * 0.35, s * 0.9, s * 0.22, { c: '#151a20', a: 0.45, d: 0.2, lit: 0.5 });
    P.dab(x, y, s * 2, s, 0, S.LOON, { c: '#3a3e44', d: 0.2, lit: 0.9 });
  }
  // Pancake ice by the near shores: irregular plates with raised white rims, crowding the banks.
  P.seed(610);
  const B = banks(env, L);
  const rim = { lit: 1, ny: 0.8 };
  const pan = { lit: 0.95, ny: 0.9 };
  for (let i = 0; i < 90; i++) {
    const nearR = P.rnd() < 0.5;
    const x = nearR ? B.xr + P.r(-0.12, 0.1) : B.xl + P.r(-0.1, 0.14);
    const y = P.r(0.004, 0.11);
    if (y > B.h(x) + 0.03 || y < B.h(x) - 0.01) continue;
    const s = lerp(0.026, 0.01, y / 0.12) * P.r(0.6, 1.25);
    const pts = [];
    const pts2 = [];
    const k = 7 + ((P.rnd() * 4) | 0);
    for (let j = 0; j < k; j++) {
      const a = (j / k) * TAU;
      const r = s * P.r(0.8, 1.1);
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r * 0.3]);
      pts2.push([x + Math.cos(a) * r * 0.82, y + 0.0006 + Math.sin(a) * r * 0.24]);
    }
    const d = lerp(0, 0.15, y / 0.12);
    rim.c = mixc('#e4ecf3', SNOW, P.rnd());
    rim.d = d;
    rim.a = 0.95;
    P.poly(pts, rim);
    pan.c = mixc('#8fa9bd', '#bacbd8', P.rnd());
    pan.d = d;
    pan.a = P.r(0.55, 0.8);
    P.poly(pts2, pan);
  }
}

/* ---------- near banks ---------- */

// The near banks. Their crest is the near shoreline; the spruces stand right on it, so the bank,
// painted after them, buries their lowest boughs.
function banks(env, L) {
  const k = env.portrait ? 0.55 : 1;
  const sx = L.sx;
  const xr = sx - 0.38 * k;
  const xl = env.x0 + 0.44 * k;
  const hR = (x) => lerp(-0.03, 0.125, smooth(xr, sx - 0.04 * k, x)) + 0.07 * smooth(sx + 0.02, sx + 0.34, x) + 0.012 * (fbm1(x * 4.3 + 2, 3) - 0.5);
  const hL = (x) => lerp(-0.03, 0.115, smooth(xl, env.x0 + 0.1 * k, x)) + 0.012 * (fbm1(x * 5.1 + 7, 3) - 0.5);
  return { xr, xl, h: (x) => Math.max(hR(x), hL(x), -0.05) };
}

function nearSnow(P, env, L, B) {
  const x0 = env.x0 - 0.05;
  const x1 = env.x1 + 0.05;
  P.ridge(B.h, 0, { cb: mixc(SNOW_SH, SNOW, 0.6), ct: SNOW, yb: 0, yt: 0.16, d: 0.02, lit: 1, slope: 0.6 });

  // Drifts: broad swells, each a lit windward back above a blue lee, so the forms turn with the sun.
  P.seed(700);
  const st = { d: 0.02 };
  for (let i = 0; i < 70; i++) {
    const x = P.r(x0, x1);
    const top = B.h(x);
    if (top < 0.04) continue;
    const y = P.r(0.01, top - 0.02);
    const rx = P.r(0.05, 0.12);
    const ry = P.r(0.012, 0.022);
    const c = mixc(SNOW_SH, SNOW_DEEP, P.r(0, 0.3));
    st.c = c;
    st.c2 = c;
    st.nx = P.r(0.3, 0.6);
    st.ny = -0.1;
    st.lit = 0.8;
    st.a = P.r(0.3, 0.5);
    P.soft(x + rx * 0.15, y - ry * 0.6, rx, ry, st, P.r(-0.1, 0.1));
    st.c = mixc(SNOW, SNOW_WARM, P.rnd());
    st.c2 = st.c;
    st.nx = P.r(-0.5, -0.2);
    st.ny = 0.85;
    st.lit = 1;
    st.a = P.r(0.4, 0.6);
    P.soft(x, y + ry * 0.4, rx * 0.9, ry * 0.7, st, P.r(-0.1, 0.1));
  }
  // Wind ripples: short crisp lines in sets.
  P.seed(702);
  const rp = { d: 0.02, a: 0.3 };
  for (let i = 0; i < 140; i++) {
    const x = P.r(x0, x1);
    const top = B.h(x);
    if (top < 0.03) continue;
    const y = P.r(0.004, top - 0.012);
    const n = 3 + ((P.rnd() * 4) | 0);
    const w = P.r(0.02, 0.05) * (1.2 - y * 3);
    const ang = P.r(-0.12, 0.12);
    for (let j = 0; j < n; j++) {
      const yy = y + j * 0.0035;
      rp.c = SNOW_SH;
      rp.lit = 0.6;
      rp.nx = 0.4;
      rp.ny = 0;
      P.line(x - w / 2, yy, x + w / 2, yy + ang * w, 0.0012, rp, SPR.DRY);
      rp.c = SNOW_WARM;
      rp.lit = 1;
      rp.nx = -0.2;
      rp.ny = 0.9;
      P.line(x - w / 2, yy + 0.0013, x + w / 2, yy + 0.0013 + ang * w, 0.0009, rp, SPR.DRY);
    }
  }
  // Grain: the surface is never one flat white.
  P.seed(704);
  const gr = { d: 0.02, a: 0.5, ny: 0.8 };
  for (let i = 0; i < 2600; i++) {
    const x = P.r(x0, x1);
    const top = B.h(x);
    if (top < 0.01) continue;
    const y = P.r(0, top - 0.004);
    const c = P.rnd() < 0.5 ? SNOW_SH : SNOW_WARM;
    gr.c = c;
    gr.c2 = c;
    gr.lit = P.r(0.7, 1);
    gr.nx = P.r(-0.5, 0.5);
    const s = P.r(0.006, 0.016) * (1.1 - y * 2.5);
    P.dab(x, y, s, s * 0.6, P.r(-0.3, 0.3), SPR.SPECK, gr);
  }

  // A ski trail: two grooves sweeping across the right bank toward the shore, pole marks beside.
  {
    P.seed(712);
    const k = L.k;
    const path = curve([[env.x1 + 0.03, 0.025], [L.sx + 0.16 * k, 0.045], [L.sx - 0.02 * k, 0.07], [L.sx - 0.22 * k, 0.065]], 10);
    const gv = { d: 0.02 };
    for (let i = 0; i + 1 < path.length; i++) {
      const [ax, ay] = path[i];
      const [bx, by] = path[i + 1];
      if (ay > B.h(ax) - 0.012 || by > B.h(bx) - 0.012) continue;
      const sp = 0.0045 * (1.2 - ay * 4); // the two skis, closer together farther off
      for (const o2 of [-sp / 2, sp / 2]) {
        gv.c = SNOW_DEEP;
        gv.c2 = SNOW_DEEP;
        gv.lit = 0.55;
        gv.nx = 0.3;
        gv.ny = -0.2;
        gv.a = 0.55;
        P.line(ax, ay + o2, bx, by + o2, 0.0016 * (1.2 - ay * 3), gv);
        gv.c = SNOW_WARM;
        gv.c2 = SNOW_WARM;
        gv.lit = 1;
        gv.ny = 0.9;
        gv.a = 0.7;
        P.line(ax, ay + o2 + 0.0011, bx, by + o2 + 0.0011, 0.0008, gv);
      }
      if (i % 3 === 0) {
        for (const s of [-1, 1]) P.disc(ax + P.r(-0.003, 0.003), ay + s * sp * 2.2, 0.0018 * (1.2 - ay * 3), 0.0011, { c: SNOW_DEEP, d: 0.02, lit: 0.6, a: 0.6 });
      }
    }
  }

  // The spruces' shadows lying blue across the snow, broken by coins of light through the boughs.
  const sh = [[L.sx + 0.02, 0.06, 0.34, 0.075], [L.sx + 0.32, 0.12, 0.2, 0.05], [env.x0 + 0.06, 0.06, 0.2, 0.05]];
  P.mode(MODE.GLAZE);
  for (const [x, y, rx, ry] of sh) P.soft(x, y, rx, ry, { c: '#9fb0d6', a: 0.45 });
  P.mode(MODE.LIGHT);
  for (const [x, y, rx, ry] of sh) P.soft(x, y, rx * 1.05, ry * 1.1, { lit: 0.25, a: 0.85 });
  P.seed(706);
  for (const [x, y, rx, ry] of sh) {
    for (let i = 0; i < 40 * rx; i++) {
      const s = P.r(0.006, 0.02);
      P.soft(x + P.g() * rx * 0.45, y + P.g() * ry * 0.4, s * 2, s * 0.5, { lit: 1, a: P.r(0.4, 0.85) });
    }
  }
  P.mode(MODE.PAINT);

  // The lip against the water: an overhanging edge of snow, a thin shelf of ice below it.
  P.seed(705);
  const lip = { d: 0.03, lit: 1, ny: 0.8 };
  const ice = { d: 0.03, lit: 1, ny: 0.9 };
  for (let x = x0; x < x1; x += 0.005) {
    const top = B.h(x);
    if (top < 0.0) continue;
    ice.c = mixc('#c8d8e6', SNOW, P.rnd());
    ice.c2 = ice.c;
    ice.a = 0.8;
    if (fbm1(x * 7, 2) > 0.45) P.dab(x, top + 0.0015, P.r(0.01, 0.02), 0.003, P.r(-0.05, 0.05), SPR.DISC, ice);
    lip.c = mixc(SNOW_SH, SNOW, 0.5);
    lip.c2 = SNOW_WARM;
    lip.nx = P.r(-0.3, 0.3);
    // where boughs come down into it the snow heaps up in mounds over their ends
    const under = Math.max(smooth(0.42, 0.1, Math.abs(x - L.sx - 0.06)), smooth(0.2, 0.05, Math.abs(x - env.x0 - 0.04)));
    const s = lerp(0.006, 0.022, under * P.r(0.5, 1));
    P.dab(x, top - s * 0.25, P.r(1.6, 2.6) * s, s, P.r(-0.12, 0.12), P.rnd() < 0.5 ? S.CAP : S.LUMP, lip);
  }

  // Dry grass and seed heads poking through the snow; reeds at the water's edge.
  P.seed(710);
  const gs = { d: 0.02, tr: 0.5, ny: 0.4 };
  for (let i = 0; i < 90; i++) {
    const x = P.r(x0, x1);
    const top = B.h(x);
    if (top < 0.02) continue;
    const y = P.r(0.0, top - 0.004);
    if (fbm1(x * 6 + y * 20, 2) < 0.45) continue;
    const n = 3 + ((P.rnd() * 6) | 0);
    const h0 = P.r(0.015, 0.035) * (1.3 - y * 3);
    for (let j = 0; j < n; j++) {
      const c = J(P, mixc('#9a7f4e', '#d2b77c', P.rnd()), 0.1);
      gs.c = mul(c, 0.7);
      gs.c2 = c;
      gs.lit = P.r(0.8, 1);
      gs.nx = P.r(-0.5, 0.5);
      const h = h0 * P.r(0.6, 1.2);
      P.sprout(x + P.r(-0.008, 0.008), y - 0.002, h * 0.35, h, P.r(-0.4, 0.4), P.rnd() < 0.6 ? SPR.BLADE : SPR.REED, gs);
    }
  }
  const rd = { d: 0.03, tr: 0.5, ny: 0.4, lit: 0.95 };
  for (let i = 0; i < 18; i++) {
    const x = P.rnd() < 0.5 ? P.r(B.xl - 0.12, B.xl + 0.02) : P.r(B.xr - 0.02, B.xr + 0.16);
    const top = B.h(x);
    if (top < 0.0) continue;
    const n = 4 + ((P.rnd() * 6) | 0);
    for (let j = 0; j < n; j++) {
      const c = J(P, mixc('#a88d5a', '#d8bf86', P.rnd()), 0.1);
      rd.c = mul(c, 0.7);
      rd.c2 = c;
      const h = P.r(0.03, 0.07);
      P.sprout(x + P.r(-0.012, 0.012), top - 0.003, h * 0.5, h, P.r(-0.2, 0.2), SPR.REED, rd);
    }
  }
}

// A granite boulder half sunk in the drifts: two facets (the flank away from the light darker),
// a lumpy cap of snow, snow banked against its foot.
function boulder(P, x, y, s, o = {}) {
  const d = o.d || 0.02;
  const lit = o.lit === undefined ? 0.95 : o.lit;
  const c = J(P, GRANITE, 0.1);
  const w = s * P.r(1.3, 1.7);
  const rot = P.r(-0.15, 0.15);
  // its shadow on the snow
  P.mode(MODE.GLAZE);
  P.soft(x + w * 0.35, y - s * 0.4, w * 0.9, s * 0.3, { c: '#9aaad0', a: 0.5 });
  P.mode(MODE.LIGHT);
  P.soft(x + w * 0.35, y - s * 0.4, w * 0.9, s * 0.3, { lit: 0.3, a: 0.7 });
  P.mode(MODE.PAINT);
  P.dab(x, y, w, s, rot, S.GRANITE, { c, d, lit, nx: P.r(-0.3, 0.3), ny: 0.3, tone: 1 });
  P.dab(x + P.r(-0.1, 0.05) * s, y + s * 0.28, w * P.r(0.8, 0.95), s * 0.5, P.r(-0.08, 0.08), S.LUMP, { c: SNOW_SH, c2: SNOW, d, lit: 1, ny: 0.85 });
  P.dab(x, y - s * 0.45, w * 1.4, s * 0.45, 0, S.CAP, { c: mixc(SNOW_SH, SNOW, 0.4), c2: SNOW, d, lit: lit * 0.95, ny: 0.7 });
}

/* ---------- the great spruces ---------- */

// A spruce painted tier by tier. Each tier is a few drooping bough lobes (behind the trunk, out to
// each side, and coming toward us), each with its needle sprays, a fringe of hanging branchlets and
// a pillow of snow along its back. o: x, y0 (ground), top, R (half-width at the skirt), d, seed,
// gap0 / gap1 (tier spacing at the top / bottom), snowT (snow thickness), lean, lit.
function spruce(P, o) {
  P.seed(o.seed);
  const H = o.top - o.y0;
  const cb = o.y0 + H * (o.skirt === undefined ? 0.02 : o.skirt);
  const sc = o.R / 0.3;
  const lit0 = o.lit === undefined ? 1 : o.lit;
  const rAt = (y) => {
    const t = clamp((y - cb) / (o.top - cb));
    return o.R * Math.pow(1 - t, 0.88) * (0.84 + 0.28 * fbm1(y * 11 + o.seed * 0.37, 2)) + 0.003;
  };
  const tx = (y) => o.x + (o.lean || 0) * (y - o.y0);
  const tiers = [];
  for (let y = o.top - 0.004; y > cb; ) {
    const t = (y - cb) / (o.top - cb);
    const gap = lerp(o.gap1, o.gap0, t) * P.r(0.65, 1.35);
    tiers.push([y, gap]);
    y -= gap;
  }
  tiers.reverse();
  const back = [];
  const front = [];
  for (const [ty, gap] of tiers) {
    const r = rAt(ty);
    const big = r > 0.014 * Math.max(sc, 0.3);
    for (const s of P.rnd() < 0.5 ? [-1, 1] : [1, -1]) {
      if (big) back.push({ y: ty + gap * P.r(0.05, 0.35), u0: s * 0.02, u1: s * P.r(0.4, 0.8), r, gap, z: 1, sn: P.r(0.5, 1.2) });
      const q = P.rnd();
      const reach = q < 0.15 ? P.r(0.45, 0.72) : q > 0.9 ? P.r(1.1, 1.3) : P.r(0.8, 1.08);
      if (P.rnd() > 0.06) front.push({ y: ty + P.r(-0.15, 0.15) * gap, u0: 0, u1: s * reach, r, gap, z: 0, sn: P.r(0.45, 1.3) });
    }
    if (big) {
      // boughs coming toward us, hiding the trunk and breaking the herringbone of the side boughs
      const k = r > 0.12 ? 3 : r > 0.05 ? 2 : 1;
      for (let j = 0; j < k; j++) {
        const s = P.rnd() < 0.5 ? -1 : 1;
        const u0 = P.r(-0.22, 0.22);
        front.push({ y: ty - gap * P.r(0.1, 0.5), u0, u1: u0 + s * P.r(0.2, 0.5), r, gap, z: -1, sn: P.r(0.6, 1.3) });
      }
    }
  }
  // the trunk, seen low down (inside the crown the dark core hides it)
  const trunk = [];
  for (let k = 0; k <= 6; k++) {
    const y = lerp(o.y0 - 0.06 * sc, o.top, k / 6);
    trunk.push([tx(y) + 0.003 * sc * (n1(y * 9 + o.seed) - 0.5), y]);
  }
  P.limb(trunk, 0.034 * sc, 0.003, { c: mul(BARK, 0.8), d: o.d, lit: 0.3 * lit0 }, { round: 0.9 });
  if (sc > 0.3) {
    const bk = { d: o.d, lit: 0.45 * lit0 };
    for (let i = 0; i < 260 * sc; i++) {
      const y = P.r(o.y0 - 0.05, lerp(o.y0, o.top, 0.5));
      const w = lerp(0.034, 0.004, (y - o.y0) / H) * sc;
      const side = P.r(-0.45, 0.45);
      bk.c = J(P, P.rnd() < 0.6 ? BARK : BARK_LIT, 0.12);
      bk.c2 = bk.c;
      bk.nx = side * 1.6;
      bk.a = 0.75;
      P.dab(tx(y) + side * w, y, w * P.r(0.08, 0.2), P.r(0.01, 0.03) * sc, P.r(-0.1, 0.1), SPR.BARK, bk);
    }
  }
  // A dark core, so gaps between the boughs look into the tree rather than through it.
  const core = { d: o.d, lit: 0.15 * lit0, tr: 0 };
  const cstep = Math.max(0.006 * sc, 0.003);
  for (let y = cb; y < o.top - 0.02 * sc; y += cstep) {
    const r = rAt(y) * 0.5;
    for (let k = 0; k < 2; k++) {
      core.c = mixc(NEEDLE.deep, NEEDLE.dark, P.rnd());
      core.c2 = core.c;
      P.dab(tx(y) + P.r(-1, 1) * r, y - cstep, r * P.r(0.6, 1) + 0.006 * sc, Math.max(0.03 * sc, 0.006), Math.PI + P.r(-0.3, 0.3), SPR.NEEDLE2, core);
    }
  }
  for (const b of back) lobe(P, o, b, tx, sc, 0.5 * lit0);
  for (const b of front) lobe(P, o, b, tx, sc, lit0);
}

const LOBE_ND = { tr: 0.25 };
const LOBE_SN = { ny: 0.85, tr: 0.1 };
const LOBE_TW = { tr: 0.2, a: 0.85 };
const LOBE_NE = { tr: 0.35 };
const LOBE_GR = { tone: 0.6 };
const GREENS = [rgb('#2f5a44'), rgb('#3a6248'), rgb('#2c5650'), rgb('#456a45')];

function lobe(P, o, b, tx, sc, shade) {
  const xT = tx(b.y);
  const xa = xT + b.u0 * b.r;
  const span = (b.u1 - b.u0) * b.r;
  const side = span < 0 ? -1 : 1;
  const L = Math.abs(span);
  const droop = L * P.r(0.14, 0.46) + b.gap * 0.12;
  const ya = b.y + b.gap * 0.1;
  const pts = curve([[xa, ya], [xa + span * 0.3, ya - droop * 0.28], [xa + span * 0.68, ya - droop * 0.8], [xa + span, ya - droop + L * P.r(-0.03, 0.15)]], 4);
  const nP = pts.length;
  let len = 0;
  for (let i = 1; i < nP; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const at = (t) => {
    const k = clamp(t) * (nP - 1);
    const i = Math.min(nP - 2, Math.floor(k));
    const f = k - i;
    const a = pts[i];
    const c = pts[i + 1];
    return [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f, c[0] - a[0], c[1] - a[1]];
  };
  const nd = LOBE_ND;
  nd.d = o.d;
  const big = sc > 0.3;
  const fine = Math.max(0.0045 * sc, 0.0036);
  const n = Math.max(2, Math.round(len / fine));
  const dep0 = b.gap * (b.z < 0 ? 0.8 : 1.0);
  const sz0 = Math.max(0.022 * sc, 0.004);
  const green = GREENS[(P.rnd() * GREENS.length) | 0]; // each bough its own green
  // The hanging curtain of branchlets, in the snow's shadow.
  for (let i = 0; i < n; i++) {
    const t = (i + P.rnd()) / n;
    const [x, y] = at(t);
    const hang = dep0 * lerp(1, 0.5, t) * P.r(0.75, 1.2);
    const c = J(P, mixc(NEEDLE.deep, green, P.rnd() * 0.7), 0.1);
    nd.c = mul(c, 0.8);
    nd.c2 = mixc(c, NEEDLE.light, 0.25);
    nd.lit = shade * P.r(0.25, 0.5);
    nd.nx = side * 0.5;
    nd.ny = -0.3;
    if (big && P.rnd() < 0.85) P.dab(x, y - hang * 0.45, hang * P.r(0.5, 0.8), hang, P.r(-0.12, 0.12) - side * 0.1, S.HANG, nd);
    else P.sprout(x, y + hang * 0.1, hang * 0.7, hang, Math.PI + P.r(-0.3, 0.3) - side * 0.12, SPR.NEEDLE2, nd);
  }
  // Sprays along the back of the bough, lighter and lit toward its tip.
  for (let i = 0; i < n; i++) {
    const t = (i + P.rnd()) / n;
    const [x, y, ux, uy] = at(t);
    const s = sz0 * P.r(0.8, 1.2) * lerp(1.1, 0.8, t);
    const c = mixc(mixc(NEEDLE.dark, green, 0.6), t > 0.75 ? NEEDLE.tip : NEEDLE.light, Math.pow(t, 1.2) * P.r(0.4, 1));
    nd.c = J(P, mul(c, 0.85), 0.1);
    nd.c2 = c;
    nd.lit = shade * lerp(0.55, 1, t);
    nd.nx = side * 0.8;
    nd.ny = P.r(0, 0.5);
    P.sprout(x, y - s * 0.35, s * 0.55, s, Math.atan2(-ux, uy) + P.r(-0.5, 0.5), P.rnd() < 0.75 ? S.SPRAY : SPR.NEEDLE, nd);
  }
  // Needle by needle along the outer half of the bough and its lower fringe: crisp strokes that the
  // sprays (soft at this size) cannot give.
  if (sc > 0.45) {
    const ne = LOBE_NE;
    ne.d = o.d;
    const nn = Math.round(len * 900 * Math.min(1, sc));
    for (let i = 0; i < nn; i++) {
      const t = Math.sqrt(P.rnd()) * 0.98;
      const [x, y, ux, uy] = at(t);
      const ul = Math.hypot(ux, uy) || 1;
      const dir = Math.atan2(uy, ux);
      const below = P.rnd() < 0.35;
      const off = below ? -dep0 * lerp(0.9, 0.45, t) * P.r(0.3, 1.05) : P.r(-0.15, 0.25) * dep0;
      const a = dir + (below ? -side * P.r(0.4, 1.4) : P.r(-0.9, 0.9));
      const l = 0.0048 * sc * P.r(0.6, 1.25);
      const px0 = x + (ux / ul) * P.r(-0.004, 0.004);
      const py0 = y + off;
      const c = mixc(mixc(NEEDLE.dark, green, 0.7), NEEDLE.tip, P.rnd() * (0.3 + 0.7 * t));
      ne.c = mul(c, 0.8);
      ne.c2 = c;
      ne.lit = shade * lerp(below ? 0.35 : 0.55, 1, t);
      ne.nx = side * 0.7;
      ne.ny = below ? -0.2 : 0.4;
      P.line(px0, py0, px0 + Math.cos(a) * l, py0 + Math.sin(a) * l - (below ? l * 0.5 : 0), 0.0009 * Math.max(sc, 0.6), ne);
    }
  }
  // cones hanging in twos and threes from the boughs high in the crown
  if (o.cones && b.y > o.cones && b.z === 0 && P.rnd() < 0.3) {
    const [x, y] = at(P.r(0.55, 0.85));
    const n = 1 + ((P.rnd() * 3) | 0);
    for (let k = 0; k < n; k++) {
      const cx = x + (k - (n - 1) / 2) * 0.0055 * sc;
      const h = 0.013 * sc * P.r(0.8, 1.15);
      P.dab(cx, y - dep0 * 0.35 - h * 0.5, h * 0.36, h, P.r(-0.15, 0.15), SPR.DAB2, { c: '#3d2619', c2: '#6a452e', d: o.d, lit: shade * 0.55, nx: side * 0.5, tone: 1 });
    }
  }
  // the feathery tip, reaching past the snow
  {
    const [x, y, ux, uy] = at(0.98);
    const ang = Math.atan2(-ux, uy);
    for (let k = sc < 0.15 ? 2 : 0; k < 3; k++) {
      const s = sz0 * P.r(0.9, 1.4);
      const c = mixc(NEEDLE.light, NEEDLE.tip, P.rnd());
      nd.c = mul(c, 0.85);
      nd.c2 = c;
      nd.lit = shade * 0.95;
      nd.nx = side * 0.85;
      nd.ny = 0.2;
      nd.tr = 0.75;
      P.sprout(x - ux * 0.3, y - uy * 0.3, s * 0.5, s, ang + P.r(-0.45, 0.45), S.SPRAY, nd);
      nd.tr = 0.25;
    }
  }
  // The snow: a pillow along the bough's back (sheltered and thinner near the trunk), lumpy on
  // top, breaking where the green shows through; twigs poke out of it.
  const sn = LOBE_SN;
  sn.d = o.d;
  const tk0 = (o.snowT || 0.012) * (b.sn || 1) * (b.z < 0 ? 1.15 : 1);
  const ns = Math.max(3, Math.round(len / Math.max(tk0 * 0.6, 0.002)));
  const kk = P.r(0, 100);
  for (let i = 0; i < ns; i++) {
    const t = 0.04 + (0.9 * (i + 0.5)) / ns;
    if (fbm1(t * 5 + kk, 2) < 0.26) continue;
    const [x, y, ux, uy] = at(t);
    const prof = lerp(0.5, 1, smooth(0, 0.3, t)) * lerp(1, 0.5, smooth(0.78, 1, t));
    const tk = tk0 * prof * P.r(0.85, 1.12) + 0.0008;
    let rot = side > 0 ? Math.atan2(uy, ux) : Math.atan2(-uy, -ux);
    rot = clamp(rot, -0.55, 0.55);
    sn.c = mixc(SNOW_DEEP, SNOW_SH, P.rnd() * 0.7);
    sn.c2 = mixc(SNOW, SNOW_WARM, P.rnd() * 0.6);
    sn.lit = shade * P.r(0.9, 1);
    sn.nx = side * 0.5 + P.r(-0.15, 0.15);
    sn.ny = 0.75;
    const lump = big && P.rnd() < 0.6;
    P.dab(x, y + tk * (lump ? 0.55 : 0.45), tk * (lump ? 2.3 : 2.6), tk * (lump ? 2.1 : 1.9), rot + P.r(-0.07, 0.07), lump ? S.LUMP : S.CAP, sn);
  }
  if (!big) return;
  // A sugary, crystalline edge: grains of fresh snow along the pillow's crest and its lip.
  const gr = LOBE_GR;
  gr.d = o.d;
  for (let i = 0; i < ns * 1.4; i++) {
    const t = P.r(0.08, 0.95);
    const [x, y] = at(t);
    const tk = tk0 * lerp(0.5, 1, smooth(0, 0.3, t)) * lerp(1, 0.5, smooth(0.78, 1, t));
    const top = P.rnd() < 0.7;
    gr.c = top ? '#ffffff' : '#dfe7f4';
    gr.lit = shade * (top ? 1 : 0.8);
    gr.ny = top ? 0.95 : 0.1;
    gr.nx = side * 0.4;
    gr.a = P.r(0.5, 0.95);
    const s = 0.0016 * sc * P.r(0.6, 1.4);
    P.dab(x + P.r(-0.6, 0.6) * tk, y + (top ? tk * P.r(1.0, 1.35) : tk * P.r(-0.05, 0.15)), s, s, P.r(0, 3), SPR.SPECK2, gr);
  }
  // a dusting caught on the needles below
  for (let i = 0; i < n * 0.6; i++) {
    const t = P.r(0.2, 0.98);
    const [x, y] = at(t);
    gr.c = '#eef3fa';
    gr.lit = shade * 0.85;
    gr.ny = 0.7;
    gr.a = P.r(0.35, 0.7);
    const s = 0.0012 * sc * P.r(0.6, 1.3);
    P.dab(x + P.r(-0.004, 0.004) * sc, y - dep0 * P.r(0.15, 0.8), s, s, 0, SPR.SPECK2, gr);
  }
  // icicles under a few of the low, sunny boughs
  if (o.icicles && b.z === 0 && b.y < o.icicles && P.rnd() < 0.18) {
    const [x, y] = at(P.r(0.45, 0.85));
    const w = 0.022 * sc;
    P.dab(x, y - w * 0.32, w, w * 0.7, P.r(-0.1, 0.1), S.ICICLE, { c: '#cfe0ee', c2: '#f4f8fc', d: o.d, lit: shade, ny: -0.2, nx: side * 0.5, tr: 0.3 });
  }
  // a few dollops on the crest
  const tw = LOBE_TW;
  tw.d = o.d;
  for (let i = 0; i < ns * 0.12; i++) {
    const t = P.r(0.15, 0.95);
    const [x, y] = at(t);
    const tk = tk0 * lerp(0.5, 1, smooth(0, 0.3, t));
    sn.c = mixc(SNOW_SH, SNOW, 0.6);
    sn.c2 = mixc(SNOW, SNOW_WARM, P.rnd());
    sn.ny = 0.95;
    const s = tk * P.r(0.7, 1.2);
    P.dab(x + P.r(-0.5, 0.5) * tk, y + tk * 0.85, s * 1.3, s, P.r(-0.3, 0.3), S.LUMP, sn);
  }
  // twigs poking up and out through the snow
  for (let i = 0; i < ns * 0.25; i++) {
    const t = P.r(0.3, 0.95);
    const [x, y, ux, uy] = at(t);
    const tk = tk0 * lerp(0.5, 1, smooth(0, 0.3, t));
    const c = mixc(NEEDLE.dark, green, P.rnd());
    tw.c = c;
    tw.c2 = mixc(c, NEEDLE.light, 0.4);
    tw.lit = shade * 0.85;
    tw.nx = side * 0.6;
    tw.ny = 0.5;
    const s = sz0 * P.r(0.4, 0.7);
    P.sprout(x, y + tk * 0.6, s * 0.5, s, Math.atan2(-ux, uy) * 0.4 + P.r(-0.5, 0.5), SPR.NEEDLE, tw);
  }
}

/* ---------- the left bank: framing spruce, boulders, owl, tracks ---------- */

function owl(P, x, y, s) {
  const st = { d: 0.02, lit: 0.95, ny: 0.3 };
  st.c = '#d9d6cf';
  st.c2 = '#f2f0ea';
  P.disc(x, y, s * 0.42, s * 0.55, st);
  P.disc(x, y + s * 0.52, s * 0.34, s * 0.3, st);
  P.tri(x - s * 0.3, y + s * 0.7, x - s * 0.18, y + s * 0.7, x - s * 0.27, y + s * 0.84, st);
  P.tri(x + s * 0.18, y + s * 0.7, x + s * 0.3, y + s * 0.7, x + s * 0.27, y + s * 0.84, st);
  const sp = { c: '#5a5148', d: 0.02, lit: 0.9, a: 0.8 };
  P.seed(811);
  for (let i = 0; i < 22; i++) P.disc(x + P.r(-0.32, 0.32) * s, y + P.r(-0.4, 0.3) * s, s * 0.035, s * 0.022, sp);
  P.disc(x - s * 0.13, y + s * 0.55, s * 0.065, s * 0.065, { c: '#e8b830', d: 0.02, lit: 1 });
  P.disc(x + s * 0.13, y + s * 0.55, s * 0.065, s * 0.065, { c: '#e8b830', d: 0.02, lit: 1 });
  P.disc(x - s * 0.13, y + s * 0.55, s * 0.03, s * 0.03, { c: '#111', d: 0.02, lit: 1 });
  P.disc(x + s * 0.13, y + s * 0.55, s * 0.03, s * 0.03, { c: '#111', d: 0.02, lit: 1 });
  P.tri(x - s * 0.03, y + s * 0.47, x + s * 0.03, y + s * 0.47, x, y + s * 0.4, { c: '#3a3530', d: 0.02, lit: 0.9 });
}

function tracks(P, B, env) {
  // A fox's line of prints wandering across the left bank toward the water.
  P.seed(820);
  const st = { c: SNOW_DEEP, d: 0.02, lit: 0.6, a: 0.75 };
  let x = env.x0 + 0.01;
  let y = 0.012;
  for (let k = 0; k < 40; k++) {
    const top = B.h(x);
    if (y > top - 0.03) break; // it turned back before the water
    const s = lerp(0.0045, 0.003, y / 0.15);
    P.disc(x + (k % 2 ? s * 0.6 : -s * 0.6), y, s, s * 0.6, st);
    x += 0.009 + P.r(-0.002, 0.002);
    y += 0.0022 + P.r(-0.0015, 0.0015) + 0.003 * Math.sin(k * 0.4);
  }
}

// A broken snag: a dead trunk, silver-grey and checked, snapped off, with snow on its top.
function stump(P, x, y0, h, w, d = 0.02) {
  const c = rgb('#a39d94');
  P.limb([[x, y0 - 0.01], [x + w * 0.1, y0 + h * 0.5], [x - w * 0.05, y0 + h]], w, w * 0.8, { c, d, lit: 0.95 }, { round: 0.9 });
  const st = { d, lit: 0.9 };
  for (let i = 0; i < 70; i++) {
    const t = P.rnd();
    const side = P.r(-0.45, 0.45);
    st.c = J(P, P.rnd() < 0.5 ? mul(c, 0.6) : mixc(c, '#d8d2c6', 0.5), 0.08);
    st.c2 = st.c;
    st.nx = side * 1.6;
    st.a = 0.8;
    P.dab(x + side * w * (1 - t * 0.2) + w * 0.05 * t, y0 + t * h, w * P.r(0.05, 0.12), h * P.r(0.08, 0.2), P.r(-0.05, 0.05), SPR.DRY, st);
  }
  // the jagged break
  P.tri(x - w * 0.5, y0 + h - w * 0.05, x - w * 0.1, y0 + h - w * 0.05, x - w * 0.35, y0 + h + w * 0.9, { c: mixc(c, '#d8d2c6', 0.3), d, lit: 0.95, nx: -0.5 });
  P.tri(x - w * 0.05, y0 + h - w * 0.05, x + w * 0.4, y0 + h - w * 0.05, x + w * 0.25, y0 + h + w * 0.45, { c: mul(c, 0.85), d, lit: 0.9, nx: 0.5 });
  P.dab(x, y0 + h + w * 0.05, w * 1.4, w * 0.5, 0, S.LUMP, { c: SNOW_SH, c2: SNOW, d, lit: 1, ny: 0.9 });
  // a stub of a branch
  P.limb([[x + w * 0.4, y0 + h * 0.55], [x + w * 1.6, y0 + h * 0.62], [x + w * 2.3, y0 + h * 0.6]], w * 0.25, w * 0.08, { c, d, lit: 0.9 });
  P.dab(x + w * 1.4, y0 + h * 0.64, w * 1.3, w * 0.3, 0.05, S.CAP, { c: SNOW_SH, c2: SNOW, d, lit: 1, ny: 0.9 });
}

/* ---------- moving things ---------- */

const SMOKE = { c: '#d8dde4', lit: 0.8, d: 0.18, a: 0.2 };
const HAWK = { c: '#3a3028', d: 0.5, lit: 0.7 };
const GLINT = { c: '#ffffff', lit: 1, ny: 0.9, d: 0.02 };
const FALL = { c: '#f2f8fc', lit: 1, d: 0.5, a: 0.6 };

export default {
  key: 'alpine',
  // The moon hangs over the massif's shoulder (x in screen heights from the centre).
  look: (env) => ({
    water: WATER,
    ripple: 0.4,
    mirror: 0.9,
    waterTint: '#2b5563',
    waterBody: 0.3,
    haze: 0.85,
    hazeAt: 0.34,
    hazeGold: 0.3,
    nightLift: 0.35,
    sway: 1.2,
    rays: 0.9,
    bloom: 1,
    lamp: '#ffb35c',
    flicker: 0.5,
    lampGlow: 1,
    moon: [env.portrait ? -0.12 : -0.4, env.portrait ? 0.87 : 0.885, 0.028, 1.2],
  }),
  sprites: [capSprite, spraySprite, graniteSprite, logSprite, coneSprite(7, 0.9, false), coneSprite(7, 0.9, true), coneSprite(9, 0.75, false), coneSprite(9, 0.75, true), mooseSprite, icicleSprite, loonSprite, lumpSprite, hangSprite],
  *paint(P, env) {
    const L = layout(env);
    const B = banks(env, L);
    massif(P, env, MOUNTAINS, { base: 0.33, dMid: 0.3, seed: 101 });
    yield;
    P.mode(MODE.DEPTH);
    P.soft(0.04, 0.52, 0.36, 0.14, { d: 0.82, a: 0.7 }); // calm air behind the timer
    P.seed(150);
    for (let x = env.x0 - 0.2; x < env.x1 + 0.2; x += 0.08) P.soft(x, 0.4 + P.r(-0.02, 0.02), P.r(0.12, 0.25), P.r(0.03, 0.06), { d: 0.8, a: P.r(0.4, 0.7) });
    P.mode(MODE.PAINT);
    hills(P, env, hillFar, { d: 0.42, base: WATER, seed: 320, s: 0.021, rows: 18, cb: '#7d8fa3', ct: '#b4c1d1', t0: '#102521', t1: '#1d3a33', chutes: CHUTES_FAR });
    waterfall(P);
    yield;
    P.mode(MODE.DEPTH);
    P.seed(250);
    for (let x = env.x0 - 0.2; x < env.x1 + 0.2; x += 0.07) P.soft(x, 0.335 + P.r(-0.012, 0.012), P.r(0.1, 0.22), P.r(0.015, 0.03), { d: 0.7, a: P.r(0.4, 0.75) });
    P.mode(MODE.PAINT);
    hills(P, env, rangeTop, { d: 0.28, base: WATER, seed: 300, s: 0.032, rows: 20, cb: '#506274', ct: '#7a8ea2', t0: '#0f231e', t1: '#1c3a32', chutes: CHUTES_NEAR, larch: true });
    yield;
    farShore(P, env, L);
    yield;
    cabin(P, env, L);
    moose(P, L);
    yield;
    lake(P, env, L);
    yield;
    // The spruces stand on the crests of the near banks; the banks, painted after, bury their skirts.
    const lx = env.x0;
    const k = L.k;
    spruce(P, { x: L.lx, y0: B.h(L.lx), top: env.portrait ? 0.62 : 0.88, R: 0.235 * k, d: 0.03, seed: 31, gap0: 0.014 * k, gap1: 0.032 * k, snowT: 0.009 * k, skirt: -0.04 });
    yield;
    if (!env.portrait) spruce(P, { x: L.sx + 0.3, y0: B.h(L.sx + 0.3), top: 1.04, R: 0.22, d: 0.06, seed: 11, gap0: 0.014, gap1: 0.032, snowT: 0.01, skirt: -0.03 });
    yield;
    spruce(P, { x: L.sx, y0: B.h(L.sx), top: env.portrait ? 0.98 : 1.22, R: 0.37 * k, d: 0.0, seed: 7, gap0: 0.016 * k, gap1: 0.042 * k, snowT: 0.016 * k, skirt: -0.04, cones: env.portrait ? 0.7 : 0.82, icicles: 0.55 });
    yield;
    nearSnow(P, env, L, B);
    yield;
    // Granite in the drifts and at the water's edge, and young spruces coming up through the snow.
    P.seed(800);
    const on = (x, y) => Math.min(y, B.h(x) - 0.012);
    const b1x = lx + 0.12 * k;
    const b1y = on(b1x, 0.06);
    boulder(P, b1x, b1y, 0.07 * k);
    boulder(P, lx + 0.33 * k, on(lx + 0.33 * k, 0.02), 0.045 * k);
    boulder(P, lx + 0.4 * k, 0.004, 0.035 * k, { d: 0.04 });
    tracks(P, B, env);
    boulder(P, L.sx - 0.2 * k, on(L.sx - 0.2 * k, 0.06), 0.05 * k);
    if (!env.portrait) boulder(P, L.sx + 0.14, 0.04, 0.08);
    const young = [[L.sx - 0.14 * k, 0.06, 0.09, 0.032, 61], [L.sx + 0.24, 0.1, 0.07, 0.026, 62], [lx + 0.27 * k, 0.05, 0.07, 0.024, 63]];
    if (env.portrait) young.splice(1, 1);
    for (const [x, y, h, R, seed] of young) {
      const y0 = on(x, y);
      if (y0 < 0.01) continue;
      spruce(P, { x, y0, top: y0 + h * k, R: R * k, d: 0.015, seed, gap0: 0.006 * k, gap1: 0.0095 * k, snowT: 0.0048 * k, skirt: -0.05 });
      P.seed(seed + 40);
      const w = R * k * 2.6;
      for (let i = 0; i < 6; i++) {
        const f = (i + 0.5) / 6 - 0.5;
        P.dab(x + f * w, y0 + 0.004 * Math.cos(f * 3), w * 0.35, w * 0.16, P.r(-0.1, 0.1) - f * 0.3, P.rnd() < 0.5 ? S.CAP : S.LUMP, { c: mixc(SNOW_SH, SNOW, 0.4), c2: SNOW_WARM, d: 0.02, lit: 1, ny: 0.8, nx: f });
      }
    }
    // a snowy owl keeping watch from a broken snag
    P.seed(806);
    const os = 0.028 * Math.max(k, 0.7);
    const sgx = lx + 0.19 * k;
    const sgy = on(sgx, 0.07);
    const sgh = 0.055 * Math.max(k, 0.7);
    const sgw = 0.024 * Math.max(k, 0.7);
    stump(P, sgx, sgy, sgh, sgw);
    owl(P, sgx - sgw * 0.1, sgy + sgh + sgw * 0.3 + os * 0.55, os);
  },
  animate(D, env, t, light) {
    const L = layout(env);
    // chimney smoke from the cabin and the sauna
    const day = light.day;
    for (let k = 0; k < 2; k++) {
      const bx = k ? L.cab + 0.129 : L.cab - 0.022;
      const by = k ? shoreTop(L.cab + 0.12) + 0.033 : shoreTop(L.cab) + 0.063;
      for (let i = 0; i < 14; i++) {
        const f = ((t * 0.05 + i / 14 + k * 0.37) % 1);
        const x = bx + f * 0.05 + Math.sin(t * 0.3 + i + f * 4) * 0.004 * f;
        const y = by + f * 0.07;
        SMOKE.a = 0.32 * (1 - f) * (k ? 0.7 : 1);
        const s = 0.006 + f * 0.03;
        D.dab(x, y, s, s * 0.8, f * 2 + i, SPR.PUFF, SMOKE);
      }
    }
    // the waterfall's thread
    const wtop = hillFar(-0.27) - 0.006;
    for (let i = 0; i < 6; i++) {
      const f = (t * 0.6 + i / 6) % 1;
      const y = lerp(wtop, rangeTop(-0.27), f);
      D.dab(-0.27 + (wtop - y) * 0.04, y, 0.002, 0.008, 0, SPR.STROKE, FALL);
    }
    // hawks by day
    if (day > 0.35) {
      for (let i = 0; i < 2; i++) {
        const a = t * (0.09 + i * 0.03) + i * 2.5;
        const x = (i ? -0.55 : 0.32) + Math.cos(a) * 0.08;
        const y = (i ? 0.84 : 0.9) + Math.sin(a) * 0.025;
        const s = 0.022 - i * 0.005;
        const tilt = Math.cos(a) * 0.25;
        D.dab(x - s * 0.45, y, s * 0.24, s, Math.PI / 2 - 0.12 + tilt, SPR.LEAF, HAWK);
        D.dab(x + s * 0.45, y, s * 0.24, s, -Math.PI / 2 + 0.12 + tilt, SPR.LEAF, HAWK);
      }
    }
    // glints twinkling on the near snow
    D.mode(MODE.GLOW);
    const B = banks(env, L);
    for (let i = 0; i < 70; i++) {
      const hx = Math.sin(i * 12.9898) * 43758.5453;
      const fx = hx - Math.floor(hx);
      const hy = Math.sin(i * 78.233) * 12345.678;
      const fy = hy - Math.floor(hy);
      const x = lerp(env.x0, env.x1, fx);
      const tw = Math.sin(t * (1.3 + fy * 2) + i * 2.1);
      if (tw < 0.6) continue;
      const top = B.h(x);
      if (top < 0.03) continue;
      const y = fy * (top - 0.01);
      GLINT.a = (tw - 0.6) * 2;
      const s = 0.006 * (1 - y * 2);
      D.dab(x, y, s, s, 0.4, SPR.SPARK, GLINT);
    }
    D.mode(MODE.PAINT);
  },
};
