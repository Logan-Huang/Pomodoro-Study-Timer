// Forest: "Misty pine woods and fireflies". A great old oak stands on the far bank of a still pond
// at the right, one continuous growth of wood: buttressed roots, a furrowed trunk with knots, a
// scar and a burl, heavy boughs that swell out of it at their collars, curve and fork; its bark
// plates catch the sun on whichever side it is. The crown is built in lit masses of small bunches
// of leaves (dark interiors, translucent rims, sky holes crossed by limbs, hanging sprays). A rope
// swing and a lantern hang from its low bough. Behind a rolling, flowering meadow, spruces and firs
// (a golden larch and a silver snag among them) step back bough by bough into the fog, light
// slanting between their trunks; through the valley in the middle a waterfall threads down a
// wooded slope and a fire lookout stands on a far crest under soft blue ranges, mist lying between
// them. On a knoll to the left a log cabin (lit window, smoking chimney, woodpile, split-rail
// fence) sends a lantern-lit path down to a gravel landing and stepping stones; a doe and her fawn
// graze in the meadow. Pale birches and a dark spruce frame the left. In the foreground a fallen
// mossy log (sawn end, bracket fungi, fly agarics) lies among ferns, fireweed, daisies, harebells
// and buttercups; lily pads float on the pond. Moving: chimney smoke, the waterfall, birds and a
// circling hawk by day, an owl by night.

import { SPR, MODE, rgb, mixc, mul, lerp, clamp, smooth, n1, fbm1, fbm2, ridge1, curve, along } from '../paint/kit.js';

const WATER = 0.158;
const PI = Math.PI;
const TAU = PI * 2;

/* ---------- custom brushes ---------- */

const CU = SPR.CUSTOM;
const FROND = CU, SPIRE = CU + 1, BOUGH = CU + 2, CAP = CU + 3, BELL = CU + 4, SPIKE = CU + 5, CLUSTER = CU + 6, HANG = CU + 7;
const LILY = CU + 8, RINGS = CU + 9, GRASS = CU + 10, MOSS = CU + 11, SPRAY = CU + 12, CLUSTER2 = CU + 13, PLATE = CU + 14;
const PLATE2 = CU + 15;

function leafPath(g, L, W) {
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-W * 1.3, L * 0.22, -W * 0.9, L * 0.78, 0, L);
  g.bezierCurveTo(W * 0.9, L * 0.78, W * 1.3, L * 0.22, 0, 0);
  g.closePath();
}

// A leaf with its stem end at x,y pointing along rot (0 = up, + = counter-clockwise).
function leafAt(g, T, x, y, rot, L, W, tone) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const gr = g.createLinearGradient(0, 0, 0, L);
  gr.addColorStop(0, T(tone - 0.13));
  gr.addColorStop(1, T(tone + 0.14));
  leafPath(g, L, W);
  g.fillStyle = gr;
  g.fill();
  g.save();
  leafPath(g, L, W);
  g.clip();
  g.fillStyle = T(0.1, 0.22);
  g.fillRect(0, 0, W * 2, L);
  g.restore();
  g.strokeStyle = T(tone + 0.3, 0.45);
  g.lineWidth = Math.max(0.012, W * 0.09);
  g.beginPath();
  g.moveTo(0, L * 0.06);
  g.lineTo(0, L * 0.86);
  g.stroke();
  g.restore();
}

const SPRITES = [
  // FROND: a fern frond, base at the bottom, curling a little at the tip.
  (g, T, R) => {
    g.lineCap = 'round';
    const P = (t) => [0.2 * t * t * t - 0.03 * t, -0.95 + 1.9 * t];
    g.strokeStyle = T(0.3);
    g.lineWidth = 0.035;
    g.beginPath();
    for (let i = 0; i <= 20; i++) {
      const [x, y] = P(i / 20);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
    for (let i = 0; i < 24; i++) {
      const t = 0.05 + (i / 23) * 0.9;
      const [x, y] = P(t);
      const len = 0.62 * Math.min(1, t * 3.4) * Math.pow(1 - t, 0.7) + 0.05;
      for (const s of [-1, 1]) {
        const beta = 0.28 + t * 0.45 + (R() - 0.5) * 0.12;
        const rot = -s * (PI / 2 - beta);
        g.save();
        g.translate(x, y);
        g.rotate(rot);
        const lobes = 7;
        for (let k = 0; k < lobes; k++) {
          const f = (k + 0.5) / lobes;
          const r = len * 0.13 * (1 - f * 0.65);
          g.fillStyle = T(0.4 + f * 0.22 + (R() - 0.5) * 0.12);
          g.beginPath();
          g.ellipse(((k % 2) - 0.5) * r * 0.4, f * len, r * 1.05, r * 0.8, 0, 0, TAU);
          g.fill();
        }
        g.restore();
      }
    }
  },
  // SPIRE: a far conifer, tier on tier to a fine point.
  (g, T, R) => {
    g.fillStyle = T(0.28);
    g.fillRect(-0.035, -1, 0.07, 0.3);
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      const y = -0.82 + t * 1.62;
      const w = 0.46 * Math.pow(1 - t, 0.95) + 0.035;
      g.fillStyle = T(0.32 + t * 0.22 + R() * 0.08);
      g.beginPath();
      g.moveTo(0, y + 0.2);
      g.quadraticCurveTo(-w * 0.45, y + 0.08, -w, y - 0.07);
      for (let k = 0; k <= 7; k++) g.lineTo(-w + (2 * w * k) / 7, y - 0.03 - R() * 0.07 + Math.sin((k / 7) * PI) * 0.03);
      g.quadraticCurveTo(w * 0.45, y + 0.08, 0, y + 0.2);
      g.fill();
    }
    g.fillStyle = T(0.5);
    g.beginPath();
    g.moveTo(-0.03, 0.75);
    g.lineTo(0, 0.99);
    g.lineTo(0.03, 0.75);
    g.fill();
  },
  // BOUGH: a spruce bough side-on, as a drooping mass: base (at the trunk) at the bottom, tip at the
  // top; the upper side (-x) bristles short and light, the lower side (+x) hangs in a dark fringe.
  (g, T, R) => {
    g.lineCap = 'round';
    const up = (t) => [-0.1 - 0.12 * Math.sin(t * PI) * (1 - t), -0.95 + t * 1.9];
    const lo = (t) => [0.08 + 0.5 * Math.sin(Math.pow(t, 0.8) * PI) * (1 - t * 0.5), -0.95 + t * 1.88];
    g.fillStyle = T(0.3);
    g.beginPath();
    for (let i = 0; i <= 16; i++) {
      const [x, y] = up(i / 16);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    for (let i = 16; i >= 0; i--) {
      const [x, y] = lo(i / 16);
      g.lineTo(x, y);
    }
    g.closePath();
    g.fill();
    // Inner texture, raked toward the tip.
    for (let i = 0; i < 90; i++) {
      const t = R();
      const [ux] = up(t);
      const [lx, y] = lo(t);
      const x = lerp(ux, lx, R());
      const l = 0.08 + R() * 0.14;
      g.strokeStyle = T(0.18 + R() * 0.3, 0.8);
      g.lineWidth = 0.025 + R() * 0.02;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + l * 0.35, y + l);
      g.stroke();
    }
    // The hanging fringe.
    for (let i = 0; i < 80; i++) {
      const t = Math.pow(R(), 0.9);
      const [x, y] = lo(t);
      const l = (0.08 + R() * 0.22) * (1 - t * 0.5);
      g.strokeStyle = T(0.12 + R() * 0.26, 0.9);
      g.lineWidth = 0.025 + R() * 0.025;
      g.beginPath();
      g.moveTo(x - 0.05, y);
      g.quadraticCurveTo(x + l * 0.6, y + l * 0.1, x + l, y + l * (0.2 + R() * 0.4));
      g.stroke();
    }
    // Light bristles along the top.
    for (let i = 0; i < 70; i++) {
      const t = R();
      const [x, y] = up(t);
      const l = (0.06 + R() * 0.14) * (1 - t * 0.4);
      g.strokeStyle = T(0.55 + R() * 0.35, 0.95);
      g.lineWidth = 0.026 + R() * 0.022;
      g.beginPath();
      g.moveTo(x + 0.06, y);
      g.lineTo(x - l * 0.7, y + l);
      g.stroke();
    }
  },
  // CAP: a domed cap (toadstool, bracket fungus), flat underneath.
  (g, T) => {
    const path = () => {
      g.beginPath();
      g.moveTo(-0.96, -0.45);
      g.bezierCurveTo(-0.98, 0.45, -0.45, 0.94, 0, 0.94);
      g.bezierCurveTo(0.45, 0.94, 0.98, 0.45, 0.96, -0.45);
      g.quadraticCurveTo(0, -0.7, -0.96, -0.45);
      g.closePath();
    };
    const gr = g.createLinearGradient(0, -0.6, 0, 0.94);
    gr.addColorStop(0, T(0.22));
    gr.addColorStop(0.35, T(0.48));
    gr.addColorStop(1, T(0.66));
    path();
    g.fillStyle = gr;
    g.fill();
    g.save();
    path();
    g.clip();
    const hl = g.createRadialGradient(-0.3, 0.55, 0, -0.3, 0.55, 0.6);
    hl.addColorStop(0, T(0.95, 0.55));
    hl.addColorStop(1, T(0.95, 0));
    g.fillStyle = hl;
    g.fillRect(-1, -1, 2, 2);
    g.fillStyle = T(0.15, 0.5);
    g.fillRect(-1, -0.75, 2, 0.32);
    g.restore();
  },
  // BELL: a harebell: a thin arching stem with nodding bells (stem in c, bells in c2).
  (g, T, R) => {
    g.lineCap = 'round';
    g.strokeStyle = T(0.4);
    g.lineWidth = 0.035;
    g.beginPath();
    g.moveTo(0, -0.98);
    g.bezierCurveTo(0.05, -0.2, -0.05, 0.4, 0.3, 0.62);
    g.stroke();
    const bell = (x, y, s, rot) => {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.scale(s, s);
      g.fillStyle = T(0.55 + R() * 0.15);
      g.beginPath();
      g.moveTo(-0.1, 0.05);
      g.bezierCurveTo(-0.3, -0.05, -0.32, -0.4, -0.38, -0.55);
      g.lineTo(-0.2, -0.48);
      g.lineTo(0, -0.58);
      g.lineTo(0.2, -0.48);
      g.lineTo(0.38, -0.55);
      g.bezierCurveTo(0.32, -0.4, 0.3, -0.05, 0.1, 0.05);
      g.closePath();
      g.fill();
      g.fillStyle = T(0.8, 0.5);
      g.fillRect(-0.18, -0.35, 0.08, 0.3);
      g.restore();
    };
    g.beginPath();
    g.moveTo(0.3, 0.62);
    g.quadraticCurveTo(0.42, 0.7, 0.44, 0.52);
    g.stroke();
    bell(0.44, 0.52, 1, 0.25);
    g.beginPath();
    g.moveTo(0.02, 0.2);
    g.quadraticCurveTo(-0.25, 0.4, -0.32, 0.3);
    g.stroke();
    bell(-0.32, 0.3, 0.8, -0.3);
  },
  // SPIKE: a fireweed raceme: open four-petalled flowers on little stalks below, buds toward the tip.
  (g, T, R) => {
    g.lineCap = 'round';
    g.strokeStyle = T(0.3);
    g.lineWidth = 0.035;
    g.beginPath();
    g.moveTo(0, -0.98);
    g.lineTo(0.02, 0.95);
    g.stroke();
    for (let i = 0; i < 20; i++) {
      const t = i / 19;
      const y = -0.8 + t * 1.7;
      const open = t < 0.6;
      const side = i % 2 ? 1 : -1;
      if (open) {
        const reach = (0.42 - t * 0.35) * (0.8 + R() * 0.3);
        const x = side * reach;
        const fy = y + 0.05;
        g.strokeStyle = T(0.35);
        g.lineWidth = 0.025;
        g.beginPath();
        g.moveTo(0.01, y - 0.06);
        g.lineTo(x * 0.85, fy);
        g.stroke();
        const s = 0.17 - t * 0.08;
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * TAU + 0.6 + R() * 0.3;
          g.fillStyle = T(0.48 + R() * 0.3);
          g.beginPath();
          g.ellipse(x + Math.cos(a) * s * 0.55, fy + Math.sin(a) * s * 0.55, s * 0.52, s * 0.32, a, 0, TAU);
          g.fill();
        }
        g.fillStyle = T(0.9);
        g.beginPath();
        g.arc(x, fy, s * 0.13, 0, TAU);
        g.fill();
      } else {
        const x = side * 0.05;
        const s = 0.07 - (t - 0.6) * 0.09;
        g.fillStyle = T(0.25 + R() * 0.15);
        g.beginPath();
        g.ellipse(x, y, Math.max(0.025, s * 0.7), Math.max(0.04, s * 1.5), side * 0.3, 0, TAU);
        g.fill();
      }
    }
  },
  // CLUSTER: a twig end with seven broad leaves, overlapping, each its own tone.
  (g, T, R) => {
    g.strokeStyle = T(0.3);
    g.lineWidth = 0.035;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, -0.95);
    g.quadraticCurveTo(0.06, -0.55, 0, -0.25);
    g.stroke();
    for (let i = 0; i < 7; i++) {
      const a = ((i + 0.5) / 7 - 0.5) * 3.6 + (R() - 0.5) * 0.3;
      const L = 0.5 + R() * 0.28;
      leafAt(g, T, (R() - 0.5) * 0.1, -0.3 + R() * 0.12, a, L, L * 0.42, 0.34 + R() * 0.3);
    }
  },
  // HANG: a drooping leafy shoot (use rot = PI to hang it).
  (g, T, R) => {
    g.strokeStyle = T(0.3);
    g.lineWidth = 0.03;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, -0.95);
    g.quadraticCurveTo(0.12, 0, 0.04, 0.9);
    g.stroke();
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const y = -0.82 + t * 1.55;
      const x = 0.24 * t * (1 - t) + 0.04 * t;
      const side = i % 2 ? 1 : -1;
      const L = 0.44 * (1 - t * 0.45) * (0.85 + R() * 0.3);
      leafAt(g, T, x, y, side * (1.0 - t * 0.35) + (R() - 0.5) * 0.3, L, L * 0.42, 0.36 + R() * 0.28);
    }
    leafAt(g, T, 0.04, 0.55, (R() - 0.5) * 0.3, 0.4, 0.17, 0.56);
  },
  // LILY: a lily pad from above: a notched disc with veins.
  (g, T) => {
    g.fillStyle = T(0.5);
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 0.95, PI / 2 + 0.2, PI / 2 - 0.2 + TAU);
    g.closePath();
    g.fill();
    g.strokeStyle = T(0.66, 0.6);
    g.lineWidth = 0.035;
    for (let i = 0; i < 13; i++) {
      const a = PI / 2 + 0.35 + (i / 12) * (TAU - 0.7);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * 0.86, Math.sin(a) * 0.86);
      g.stroke();
    }
    g.strokeStyle = T(0.28, 0.7);
    g.lineWidth = 0.07;
    g.beginPath();
    g.arc(0, 0, 0.92, PI / 2 + 0.2, PI / 2 - 0.2 + TAU);
    g.stroke();
  },
  // RINGS: a sawn end: growth rings, checks, a band of bark.
  (g, T, R) => {
    g.fillStyle = T(0.6);
    g.beginPath();
    g.arc(0, 0, 0.95, 0, TAU);
    g.fill();
    g.lineWidth = 0.025;
    for (let r = 0.06; r < 0.84; r += 0.045 + R() * 0.03) {
      g.strokeStyle = T(0.36 + R() * 0.12, 0.7);
      g.beginPath();
      g.ellipse(0.04 * (1 - r), -0.03 * (1 - r), r, r * 0.97, 0, 0, TAU);
      g.stroke();
    }
    g.strokeStyle = T(0.2, 0.9);
    g.lineWidth = 0.035;
    for (let i = 0; i < 3; i++) {
      const a = R() * TAU;
      g.beginPath();
      g.moveTo(Math.cos(a) * 0.86, Math.sin(a) * 0.86);
      g.lineTo(Math.cos(a) * 0.4, Math.sin(a) * 0.4);
      g.stroke();
    }
    g.strokeStyle = T(0.18);
    g.lineWidth = 0.12;
    g.beginPath();
    g.arc(0, 0, 0.9, 0, TAU);
    g.stroke();
  },
  // GRASS: a meadow tuft, fine blades and two seed heads.
  (g, T, R) => {
    g.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const x = (R() - 0.5) * 0.4;
      const lean = (R() - 0.5) * 1.1;
      const h = 0.9 + R() * 0.95;
      g.strokeStyle = T(0.3 + R() * 0.4);
      g.lineWidth = 0.04 + R() * 0.03;
      g.beginPath();
      g.moveTo(x, -0.98);
      g.quadraticCurveTo(x + lean * 0.2, -0.98 + h * 0.6, x + lean * 0.55, -0.98 + h);
      g.stroke();
    }
    for (let i = 0; i < 2; i++) {
      const x = (R() - 0.5) * 0.3;
      const lean = (R() - 0.5) * 0.6;
      g.strokeStyle = T(0.55);
      g.lineWidth = 0.025;
      g.beginPath();
      g.moveTo(x, -0.98);
      g.quadraticCurveTo(x + lean * 0.3, 0.2, x + lean, 0.75);
      g.stroke();
      g.fillStyle = T(0.7);
      g.beginPath();
      g.ellipse(x + lean, 0.82, 0.05, 0.16, -lean * 0.4, 0, TAU);
      g.fill();
    }
  },
  // MOSS: a cushion of moss, tiny tufts with a lit crown.
  (g, T, R) => {
    for (let i = 0; i < 140; i++) {
      const a = R() * PI;
      const r = Math.sqrt(R()) * 0.9;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r * 0.85 - 0.5;
      const top = (y + 0.6) / 0.9;
      g.fillStyle = T(0.3 + top * 0.4 + (R() - 0.5) * 0.2, 0.85);
      g.beginPath();
      g.arc(x, y, 0.05 + R() * 0.06, 0, TAU);
      g.fill();
    }
    g.lineCap = 'round';
    g.lineWidth = 0.022;
    for (let i = 0; i < 40; i++) {
      const x = (R() - 0.5) * 1.6;
      const y = -0.4 + R() * 0.6 * (1 - Math.abs(x) * 0.5);
      g.strokeStyle = T(0.75 + R() * 0.2, 0.8);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (R() - 0.5) * 0.1, y + 0.12 + R() * 0.12);
      g.stroke();
    }
  },
  // SPRAY: the end of a spruce branch seen close: side shoots thick with short needles.
  (g, T, R) => {
    g.lineCap = 'round';
    const shoot = (x0, y0, ang, len, tone) => {
      const dx = -Math.sin(ang);
      const dy = Math.cos(ang);
      g.strokeStyle = T(tone - 0.2);
      g.lineWidth = 0.03;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + dx * len, y0 + dy * len);
      g.stroke();
      const n = Math.round(len * 46);
      for (let i = 0; i < n; i++) {
        const t = (i + R()) / n;
        const x = x0 + dx * len * t;
        const y = y0 + dy * len * t;
        for (const s of [-1, 1]) {
          const a = ang + s * (0.75 + R() * 0.35);
          const l = 0.09 * (1 - t * 0.4) * (0.7 + R() * 0.5);
          g.strokeStyle = T(tone + (R() - 0.5) * 0.25, 0.95);
          g.lineWidth = 0.022;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x - Math.sin(a) * l, y + Math.cos(a) * l);
          g.stroke();
        }
      }
    };
    shoot(0, -0.95, 0.04, 1.85, 0.5);
    for (let i = 0; i < 7; i++) {
      const t = 0.12 + i * 0.12;
      const s = i % 2 ? 1 : -1;
      shoot(0.04 * t * 0, -0.95 + 1.85 * t, s * (0.75 + R() * 0.2), 0.55 * (1 - t * 0.55), 0.42 + R() * 0.2);
    }
  },
  // CLUSTER2: a looser spray of smaller leaves on forking twigs.
  (g, T, R) => {
    g.strokeStyle = T(0.3);
    g.lineCap = 'round';
    g.lineWidth = 0.028;
    const tw = [
      [0, -0.95, -0.35, 0.1],
      [0, -0.95, 0.3, 0.2],
      [0, -0.95, 0.02, 0.5],
    ];
    for (const [x0, y0, x1, y1] of tw) {
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo((x0 + x1) / 2 + 0.1, (y0 + y1) / 2, x1, y1);
      g.stroke();
      for (let k = 0; k < 4; k++) {
        const f = 0.35 + k * 0.22;
        const x = lerp(x0, x1, f);
        const y = lerp(y0, y1, f);
        const L = 0.3 + R() * 0.15;
        leafAt(g, T, x, y, (k % 2 ? 1 : -1) * (0.8 + R() * 0.5) + Math.atan2(-(x1 - x0), y1 - y0), L, L * 0.45, 0.34 + R() * 0.3);
      }
      leafAt(g, T, x1, y1, Math.atan2(-(x1 - x0), y1 - y0) + (R() - 0.5) * 0.4, 0.36, 0.16, 0.5 + R() * 0.15);
    }
  },
  // PLATE: one plate of bark: a rough-edged slab with fine grain, lighter toward its top.
  (g, T, R) => {
    const path = () => {
      g.beginPath();
      for (let i = 0; i <= 28; i++) {
        const a = (i / 28) * TAU;
        const c = Math.cos(a);
        const sn = Math.sin(a);
        const r = 1 + (R() - 0.5) * 0.12;
        const x = Math.sign(c) * Math.pow(Math.abs(c), 0.45) * 0.82 * r;
        const y = Math.sign(sn) * Math.pow(Math.abs(sn), 0.3) * 0.95 * r;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.closePath();
    };
    const gr = g.createLinearGradient(0, -1, 0, 1);
    gr.addColorStop(0, T(0.36));
    gr.addColorStop(0.5, T(0.52));
    gr.addColorStop(1, T(0.6));
    path();
    g.fillStyle = gr;
    g.fill();
    g.save();
    path();
    g.clip();
    g.lineCap = 'round';
    for (let i = 0; i < 22; i++) {
      const x = (R() - 0.5) * 1.5;
      g.strokeStyle = T(R() < 0.5 ? 0.64 : 0.36, 0.3);
      g.lineWidth = 0.03 + R() * 0.04;
      g.beginPath();
      g.moveTo(x, -1);
      g.lineTo(x + (R() - 0.5) * 0.12, 1);
      g.stroke();
    }
    g.strokeStyle = T(0.2, 0.55);
    g.lineWidth = 0.06;
    for (let i = 0; i < 3; i++) {
      const y = (R() - 0.5) * 1.4;
      g.beginPath();
      g.moveTo(-0.9, y);
      g.lineTo(0.9, y + (R() - 0.5) * 0.2);
      g.stroke();
    }
    g.restore();
  },
  // PLATE2: a long spindle of bark, pointed at both ends, grained, split by a crack.
  (g, T, R) => {
    const path = () => {
      g.beginPath();
      g.moveTo(0.02, -0.97);
      g.bezierCurveTo(0.78 + R() * 0.1, -0.5, 0.82, 0.45, 0.06, 0.97);
      g.bezierCurveTo(-0.72, 0.52, -0.82 - R() * 0.1, -0.45, 0.02, -0.97);
      g.closePath();
    };
    const gr = g.createLinearGradient(0, -1, 0, 1);
    gr.addColorStop(0, T(0.34));
    gr.addColorStop(0.55, T(0.52));
    gr.addColorStop(1, T(0.62));
    path();
    g.fillStyle = gr;
    g.fill();
    g.save();
    path();
    g.clip();
    g.lineCap = 'round';
    for (let i = 0; i < 18; i++) {
      const x = (R() - 0.5) * 1.3;
      g.strokeStyle = T(R() < 0.5 ? 0.66 : 0.34, 0.3);
      g.lineWidth = 0.03 + R() * 0.04;
      g.beginPath();
      g.moveTo(x, -1);
      g.quadraticCurveTo(x * 0.6, 0, x * 0.9 + (R() - 0.5) * 0.1, 1);
      g.stroke();
    }
    g.strokeStyle = T(0.16, 0.7);
    g.lineWidth = 0.07;
    g.beginPath();
    const cy = (R() - 0.5) * 0.8;
    g.moveTo(-0.8, cy);
    g.lineTo(0.8, cy + (R() - 0.5) * 0.3);
    g.stroke();
    g.restore();
  },
];

/* ---------- helpers ---------- */

// A ramp of n+1 colours through the given stops (looked up with rampAt).
function ramp(stops, n = 32) {
  const s = stops.map(rgb);
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * (s.length - 1);
    const k = Math.min(s.length - 2, Math.floor(t));
    out.push(mixc(s[k], s[k + 1], t - k));
  }
  return out;
}
const rampAt = (r, t) => r[Math.round(clamp(t) * (r.length - 1))];

// A colour nudged in value by up to +-k and a little warmer or cooler.
function jit(P, c, k) {
  const b = 1 + (P.rnd() - 0.5) * 2 * k;
  const w = (P.rnd() - 0.5) * k;
  return [c[0] * b * (1 + w), c[1] * b, c[2] * b * (1 - w * 1.5)];
}

const len2 = (pts) => {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return l;
};

/* ---------- layout ---------- */

function layout(env) {
  const port = env.portrait;
  const TX = port ? env.x1 - 0.02 : Math.min(0.5, env.x1 - 0.37); // the great tree's trunk
  // The cabin keeps clear of the birches on narrower screens.
  return { port, TX, CX: port ? -0.12 : Math.max(-0.5, env.x0 + 0.38) };
}

/* ---------- palettes (daylight) ---------- */

const SPRUCE = { trunk: rgb('#4a3f36'), dark: rgb('#1d3a30'), mid: rgb('#2e5a44'), light: rgb('#5d8c58'), tip: rgb('#8db068') };
const FIRC = { trunk: rgb('#4d453d'), dark: rgb('#1f3d3c'), mid: rgb('#33604f'), light: rgb('#5f8f6a'), tip: rgb('#93b67c') };
const LARCH = { trunk: rgb('#5a4a3a'), dark: rgb('#86621e'), mid: rgb('#c48a28'), light: rgb('#e6b040'), tip: rgb('#f4cc5e') };
const OAK_RAMP = ramp(['#16382a', '#1f4a2e', '#2f6532', '#4d8a36', '#79b143', '#a9d05a', '#d8ec8a']);
const OAK_BACK = ramp(['#14322a', '#1b402d', '#245234', '#336a3a']);

/* ---------- conifers ---------- */

// A spruce or fir drawn bough by bough from the bottom up. o: d, pal, w (half-width / height),
// bare (bare trunk fraction), droop, step (tier spacing), lit, detail (extra lit tips, 0..1), lean.
function conifer(P, x, y0, h, o) {
  const pal = o.pal || SPRUCE;
  const d = o.d;
  const lean = o.lean || 0;
  const bare = o.bare === undefined ? 0.1 : o.bare;
  const wmax = h * (o.w || 0.2);
  const yc0 = y0 + h * bare;
  const top = y0 + h;
  const px = P.px;
  const tw = Math.max(px * 1.4, h * 0.022);
  P.line(x, y0 - h * 0.02, x + lean * 0.5, yc0 + h * 0.25, tw, { c: pal.trunk, c2: mul(pal.trunk, 0.9), d, lit: 0.6, nx: -0.3 });
  // A dark core, so the gaps between tiers read as deep needles rather than mist.
  P.tri(x - wmax * 0.42, yc0 + h * 0.02, x + wmax * 0.42, yc0 + h * 0.02, x + lean, top - h * 0.02, { c: mul(pal.dark, 0.85), c2: pal.dark, d, lit: 0.5 });
  const tiers = Math.max(6, Math.round((h * (1 - bare)) / ((o.step || 0.011) * 0.75)));
  const st = { d, tr: 0.25, lit: 1 };
  const lit = o.lit === undefined ? 0.85 : o.lit;
  const droop0 = o.droop === undefined ? 0.4 : o.droop;
  const spr = o.spr || BOUGH;
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1); // 0 bottom .. 1 top
    const yy = lerp(yc0, top - h * 0.04, Math.pow(f, 0.92));
    const xx = x + lean * f;
    const hw = wmax * Math.pow(1 - f, 0.9) * (0.7 + P.rnd() * 0.6) + h * 0.018;
    for (let s = -1; s <= 1; s += 2) {
      if (P.rnd() < 0.12) continue;
      const droop = droop0 * (1 - f * 0.4) + P.r(-0.15, 0.15);
      const rot = s < 0 ? PI / 2 + droop : -PI / 2 - droop;
      const len = hw * P.r(0.95, 1.2);
      const th = Math.max(len * 0.62, h * 0.03);
      const k = clamp(0.3 + f * 0.4 + P.r(-0.15, 0.15));
      st.c = jit(P, mixc(pal.dark, pal.mid, k), 0.07);
      st.c2 = jit(P, mixc(pal.mid, pal.light, k), 0.07);
      st.nx = s * 0.75;
      st.ny = 0.3;
      st.lit = lit * lerp(0.7, 1, f);
      P.sprout(xx, yy, s < 0 ? -th : th, len, rot, spr, st);
    }
  }
  // Light on the upper surfaces of the boughs, and the leader.
  const det = o.detail || 0;
  if (det > 0) {
    const n = Math.round(tiers * 1.6 * det);
    for (let i = 0; i < n; i++) {
      const f = P.rnd();
      const yy = lerp(yc0, top - h * 0.05, Math.pow(f, 0.92));
      const hw = wmax * Math.pow(1 - f, 0.9) + h * 0.012;
      const s = P.rnd() < 0.5 ? -1 : 1;
      const ox = s * hw * P.r(0.2, 0.85);
      const sz = hw * P.r(0.3, 0.55);
      st.c = jit(P, pal.light, 0.08);
      st.c2 = jit(P, pal.tip, 0.08);
      st.nx = s * 0.6;
      st.ny = 0.7;
      st.lit = lit;
      P.sprout(x + lean * f + ox, yy + sz * 0.05, s < 0 ? -sz * 0.5 : sz * 0.5, sz, s < 0 ? PI / 2 + 0.25 : -PI / 2 - 0.25, spr, st);
    }
  }
  st.c = pal.mid;
  st.c2 = pal.light;
  st.nx = 0;
  st.ny = 0.5;
  P.sprout(x + lean, top - h * 0.08, h * 0.03, h * 0.1, 0, SPR.NEEDLE, st);
}

// A row of conifers along a ground line. o: d, n, hmin, hmax, xs (array) or x0/x1/gap, base(x),
// skip(x) to leave a gap, mix (fraction of firs), detail, lit.
function coniferRow(P, env, seed, o) {
  P.seed(seed);
  const trees = [];
  let x = (o.x0 === undefined ? env.x0 - 0.1 : o.x0) - P.r(0, o.gap);
  const x1 = o.x1 === undefined ? env.x1 + 0.1 : o.x1;
  while (x < x1) {
    // Irregular: trees in clumps, then a wider gap.
    x += o.gap * (P.rnd() < 0.35 ? P.r(0.25, 0.55) : P.r(0.6, 1.9));
    if (o.skip && o.skip(x)) continue;
    const scale = o.scale ? o.scale(x) : 1;
    const age = P.rnd() < 0.22 ? P.r(0.45, 0.7) : P.r(0.85, 1.28);
    const h = P.r(o.hmin, o.hmax) * scale * age;
    trees.push({ x, h, kind: P.rnd(), y: o.base(x) - P.r(0, 0.016) });
  }
  // The odd one out in a row: the nearest tree to each requested spot becomes it.
  for (const sp of o.special || []) {
    let best = null;
    for (const t of trees) if (!best || Math.abs(t.x - sp.x) < Math.abs(best.x - sp.x)) best = t;
    if (best && Math.abs(best.x - sp.x) < o.gap * 1.5) {
      best.special = sp.kind;
      best.h = Math.max(best.h, o.hmax * 0.9);
    }
  }
  for (const t of trees) {
    const special = t.special && { kind: t.special };
    if (special && special.kind === 'snag') {
      snag(P, t.x, t.y, t.h * 1.05, o.d);
      continue;
    }
    const fir = t.kind < (o.mix || 0.3);
    const larch = special && special.kind === 'larch';
    conifer(P, t.x, t.y, larch ? t.h * 0.95 : t.h, {
      d: o.d + P.r(-0.02, 0.02),
      pal: larch ? LARCH : fir ? FIRC : SPRUCE,
      w: larch ? 0.2 : fir ? P.r(0.13, 0.2) : P.r(0.15, 0.26),
      droop: larch ? 0.28 : fir ? P.r(0.1, 0.25) : P.r(0.32, 0.5),
      bare: o.bare === undefined ? P.r(0.03, 0.16) : o.bare * P.r(0.7, 1.3),
      step: (o.step || 0.011) * (larch ? 1.25 : P.r(0.85, 1.15)),
      lit: o.lit,
      detail: larch ? 0.8 : o.detail,
      lean: t.h * P.r(-0.05, 0.05),
    });
  }
  return trees;
}

// A dead spruce: a silver trunk, short stubs of branches angled down, its top snapped off.
function snag(P, x, y0, h, d) {
  const top = y0 + h * 0.9;
  const lean = h * P.r(-0.03, 0.03);
  const wood = { c: '#a19b8e', c2: '#c4bfb2', d, lit: 0.9 };
  P.limb([[x, y0 - 0.005], [x + lean * 0.5, y0 + h * 0.5], [x + lean, top]], Math.max(P.px * 2.5, h * 0.05), Math.max(P.px, h * 0.016), wood, { round: 0.9 });
  P.line(x + lean, top, x + lean + h * 0.012, top + h * 0.035, Math.max(P.px, h * 0.01), wood);
  P.line(x + lean, top, x + lean - h * 0.008, top + h * 0.02, Math.max(P.px, h * 0.008), wood);
  const n = Math.round(h / 0.012);
  for (let i = 0; i < n; i++) {
    const f = 0.12 + (i / n) * 0.8;
    const bx = x + lean * f;
    const by = y0 + h * 0.9 * f;
    const sd = i % 2 ? 1 : -1;
    const len = h * (0.08 + 0.14 * (1 - f)) * P.r(0.5, 1.2);
    P.line(bx, by, bx + sd * len, by - len * P.r(0.25, 0.6), Math.max(P.px * 1.2, h * 0.009), { c: '#8f897d', d, lit: 0.85 });
  }
}

// A spruce close up: every bough a curved branch dressed in needle sprays, tufts hanging beneath,
// light on the upper sprays. o: d, w, bare, step, lit.
function nearSpruce(P, x, y0, h, o) {
  const d = o.d || 0.03;
  const pal = SPRUCE;
  P.limb([[x, y0 - 0.02], [x + 0.004, y0 + h * 0.5], [x, y0 + h]], h * 0.028, h * 0.004, { c: '#3a3029', lit: 0.45, d }, { round: 0.9 });
  const tiers = Math.round((h * (1 - o.bare)) / o.step);
  const st = { d, tr: 0.3 };
  const lit = o.lit === undefined ? 0.8 : o.lit;
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1);
    const yy = lerp(y0 + h * o.bare, y0 + h * 0.985, f) + P.r(-0.3, 0.3) * o.step;
    const hw = h * o.w * Math.pow(1 - f, 0.85) * P.r(0.8, 1.15) + h * 0.015;
    for (let s = -1; s <= 1; s += 2) {
      const len = hw;
      const sag = len * P.r(0.25, 0.4);
      const pts = [[x, yy], [x + s * len * 0.5, yy - sag * 0.55], [x + s * len, yy - sag + len * 0.06]];
      P.limb(pts, Math.max(P.px, h * 0.005 * (1 - f * 0.6)), P.px, { c: '#3a3029', lit: 0.5, d }, { round: 0.6 });
      // Deep shade along the inner bough.
      st.c = mul(pal.dark, 0.8);
      st.c2 = pal.dark;
      st.lit = lit * 0.35;
      st.nx = s * 0.5;
      st.ny = 0;
      P.sprout(x, yy + len * 0.02, s * len * 0.5, len * 0.95, s < 0 ? PI / 2 + 0.45 : -PI / 2 - 0.45, BOUGH, st);
      const n = Math.max(3, Math.round(len / (h * 0.014)));
      for (let k = 0; k < n; k++) {
        const t = (k + P.rnd() * 0.8) / n;
        const seg = t < 0.5 ? 0 : 1;
        const u = t < 0.5 ? t * 2 : t * 2 - 1;
        const bx = lerp(pts[seg][0], pts[seg + 1][0], u);
        const by = lerp(pts[seg][1], pts[seg + 1][1], u);
        const sz = len * lerp(0.62, 0.36, t) * P.r(0.85, 1.15);
        const kk = clamp(0.2 + f * 0.35 + t * 0.25 + P.r(-0.12, 0.12));
        st.c = jit(P, mixc(pal.dark, pal.mid, kk), 0.07);
        st.c2 = jit(P, mixc(pal.mid, pal.light, kk), 0.07);
        st.nx = s * 0.7;
        st.ny = 0.4;
        st.lit = lit * lerp(0.45, 1, kk);
        const rot = s < 0 ? PI / 2 + P.r(0.15, 0.7) : -PI / 2 - P.r(0.15, 0.7);
        P.sprout(bx, by, s * sz * 0.6, sz, rot, SPRAY, st);
        // Tufts hanging from the bough.
        if (P.rnd() < 0.6) {
          st.c = jit(P, pal.dark, 0.08);
          st.c2 = jit(P, pal.mid, 0.08);
          st.lit = lit * 0.45;
          P.sprout(bx, by, sz * 0.45, sz * 0.6, PI + P.r(-0.3, 0.3), SPR.NEEDLE2, st);
        }
      }
      // Light along the upper side.
      for (let k = 0; k < n; k++) {
        if (P.rnd() < 0.4) continue;
        const t = (k + P.rnd()) / n;
        const bx = lerp(x, pts[2][0], t);
        const by = lerp(yy, pts[2][1], t) + len * 0.04;
        const sz = len * lerp(0.4, 0.25, t);
        st.c = jit(P, pal.light, 0.08);
        st.c2 = jit(P, pal.tip, 0.08);
        st.lit = lit;
        st.ny = 0.8;
        P.sprout(bx, by, s * sz * 0.5, sz, s < 0 ? PI / 2 + P.r(0.2, 0.5) : -PI / 2 - P.r(0.2, 0.5), SPRAY, st);
      }
    }
  }
}

/* ---------- far distance ---------- */

const LX = -0.27; // the fire lookout
const FX = 0.31; // the waterfall

// Rows of tiny spires covering a slope from its crest h(x) down `depth`. o: d, rows, depth, s0, s1,
// col, seed, skip(x), dd (how much nearer the lowest row is), shade (how much darker it is).
function forestSlope(P, env, h, o) {
  P.seed(o.seed);
  const c = rgb(o.col);
  const st = { lit: 0.9, tr: 0.1, ny: 0.3 };
  const xa = (o.xa === undefined ? env.x0 : o.xa) - 0.03;
  const xb = (o.xb === undefined ? env.x1 : o.xb) + 0.03;
  for (let r = 0; r < o.rows; r++) {
    const f = o.rows > 1 ? r / (o.rows - 1) : 0;
    const d = o.d - f * (o.dd || 0);
    const k = 1 - f * (o.shade || 0.2);
    for (let x = xa; x < xb; ) {
      const s = P.r(o.s0, o.s1) * (1 + f * 0.3);
      x += s * P.r(0.14, 0.3);
      if (o.skip && o.skip(x, f)) continue;
      const y = h(x) - f * o.depth - s * P.r(0.15, 0.55);
      st.c = jit(P, mul(c, 0.78 * k), 0.09);
      st.c2 = jit(P, mul(c, 1.12 * k), 0.09);
      st.d = d;
      st.nx = P.r(-0.5, 0.5);
      st.lit = 0.95 - f * 0.35;
      P.sprout(x, y, s * P.r(0.3, 0.42), s, P.r(-0.04, 0.04), SPIRE, st);
    }
  }
}

function lookout(P, x, y, d) {
  const wood = { c: '#5b4a3c', d, lit: 0.9 };
  const hgt = 0.03;
  const px = P.px;
  for (const s of [-1, 1]) P.line(x + s * 0.0065, y - 0.002, x + s * 0.0032, y + hgt, Math.max(px * 1.2, 0.0011), wood);
  P.line(x - 0.0055, y + hgt * 0.3, x + 0.005, y + hgt * 0.62, Math.max(px, 0.0007), wood);
  P.line(x + 0.0055, y + hgt * 0.3, x - 0.005, y + hgt * 0.62, Math.max(px, 0.0007), wood);
  P.rect(x - 0.0062, y + hgt, x + 0.0062, y + hgt + 0.0085, { c: '#7a6450', d, lit: 0.9 });
  P.rect(x - 0.0042, y + hgt + 0.003, x + 0.0042, y + hgt + 0.0068, { c: '#d9dccf', d, lit: 0.9, em: 0.8 });
  P.tri(x - 0.009, y + hgt + 0.0085, x + 0.009, y + hgt + 0.0085, x, y + hgt + 0.016, { c: '#4c3e34', d, lit: 0.9 });
}

// Fog lying along a valley floor: pushes the foot of a layer back into the haze, leaving its crest.
function fog(P, env, y, h, d, seed, n = 26) {
  P.mode(MODE.DEPTH);
  P.seed(seed);
  for (let i = 0; i < n; i++) {
    const x = env.x0 - 0.2 + ((i + P.rnd()) / n) * (env.W + 0.4);
    P.soft(x, y + P.r(-0.3, 0.3) * h, P.r(0.14, 0.3), h * P.r(0.8, 1.2), { d, a: P.r(0.35, 0.65) });
  }
  P.mode(MODE.PAINT);
}

// Feathers a ridge's crest into the sky: soft touches of its own colour straddling the skyline.
function feather(P, env, h, col, d, r) {
  const c = rgb(col);
  const st = { c, c2: c, d, lit: 0.95, a: 0.3, ny: 0.5 };
  for (let x = env.x0 - 0.05; x < env.x1 + 0.05; x += r * 0.6) P.soft(x, h(x) - r * 0.35, r * 1.4, r * 0.55, st);
}

function* backdrop(P, env, L) {
  // The far mountains: three soft ranges overlapping, the farthest melting into the sky, mist lying
  // in the valleys between them, faint forest on the nearest.
  const g = (x, c, w) => Math.exp(-((x - c) ** 2) / w);
  const m1 = (x) => 0.5 + 0.05 * ridge1(x * 2.2 + 4.1, 5) + 0.1 * g(x, 0.1, 0.02) + 0.05 * g(x, -0.34, 0.012) + 0.035 * g(x, 0.5, 0.01);
  P.ridge(m1, 0.3, { cb: '#4a6762', ct: '#5d7a74', yb: 0.46, yt: 0.64, d: 0.95, lit: 0.95, slope: 1.2, span: 0.04 });
  feather(P, env, m1, '#5d7a74', 0.96, 0.01);
  fog(P, env, 0.5, 0.026, 1, 900, 20);
  const m2 = (x) => 0.475 + 0.04 * ridge1(x * 3.1 + 1.3, 4) + 0.05 * g(x, -0.12, 0.012) + 0.04 * g(x, 0.34, 0.008) + 0.004 * n1(x * 20);
  P.ridge(m2, 0.3, { cb: '#3a564f', ct: '#46645c', yb: 0.44, yt: 0.58, d: 0.88, lit: 0.95, slope: 1.2, span: 0.03 });
  feather(P, env, m2, '#46645c', 0.89, 0.007);
  fog(P, env, 0.475, 0.022, 0.98, 906, 22);
  const m3 = (x) => 0.455 + 0.025 * fbm1(x * 3.3 + 7.7, 4) + 0.018 * g(x, 0.02, 0.02);
  P.ridge(m3, 0.3, { cb: '#2c473e', ct: '#365449', yb: 0.42, yt: 0.52, d: 0.81, lit: 0.95, slope: 1, span: 0.03 });
  forestSlope(P, env, m3, { d: 0.81, rows: 3, depth: 0.018, s0: 0.008, s1: 0.014, col: '#28443b', seed: 300, shade: 0.15 });
  fog(P, env, 0.448, 0.02, 0.97, 907, 22);
  // The second range: wooded hills, the lookout on a crest.
  const r2 = (x) => 0.42 + 0.065 * ridge1(x * 2.6 + 9.7, 4) + 0.035 * Math.exp(-((x - LX) ** 2) / 0.006) + 0.004 * n1(x * 18);
  P.ridge(r2, 0.3, { cb: '#2c4a40', ct: '#36564a', yb: 0.36, yt: 0.52, d: 0.74, lit: 0.9, slope: 0.6 });
  forestSlope(P, env, r2, { d: 0.74, rows: 3, depth: 0.02, s0: 0.016, s1: 0.03, col: '#24433a', seed: 302, skip: (x, f) => f === 0 && Math.abs(x - LX) < 0.012 });
  lookout(P, LX, r2(LX) - 0.002, 0.73);
  fog(P, env, 0.395, 0.03, 0.96, 901);
  yield;
  // The near side of the valley: a wooded ridge with a mossy cliff and a slender waterfall.
  const cliff = (x) => {
    const u = x - FX;
    return 0.05 * Math.exp(-(u * u) / 0.008);
  };
  const r3 = (x) => 0.375 + 0.03 * fbm1(x * 2.1 + 2.2, 4) + cliff(x) - 0.018 * Math.exp(-((x + 0.02) ** 2) / 0.03);
  P.ridge(r3, 0.3, { cb: '#1f3a30', ct: '#29473a', yb: 0.33, yt: 0.48, d: 0.64, lit: 0.85, slope: 0.6 });
  forestSlope(P, env, r3, { d: 0.64, rows: 5, depth: 0.04, s0: 0.024, s1: 0.042, col: '#1d3a31', seed: 303, skip: (x) => Math.abs(x - FX) < 0.009 });
  // The waterfall: a white thread down a dark, mossy gully in the wooded slope.
  P.seed(311);
  const ctop = r3(FX) - 0.004;
  const st = { d: 0.64, lit: 0.8 };
  for (let i = 0; i < 160; i++) {
    const y = P.r(0.345, ctop);
    const f = (y - 0.345) / (ctop - 0.345);
    const x = FX + P.r(-1, 1) * (0.006 + 0.012 * (1 - f));
    const sz = P.r(0.004, 0.009);
    const moss = P.rnd() < 0.35;
    st.c = moss ? jit(P, rgb('#3f6236'), 0.1) : jit(P, rgb('#4d534e'), 0.12);
    st.c2 = moss ? jit(P, rgb('#5d8448'), 0.1) : jit(P, rgb('#6d736b'), 0.1);
    st.nx = P.r(-0.7, 0.3);
    st.ny = 0.4;
    P.dab(x, y, sz * 1.8, sz, P.r(-0.15, 0.15), moss ? MOSS : SPR.ROCK, st);
  }
  const wst = { c: '#e6eeee', c2: '#fbfdfb', d: 0.6, lit: 1, tr: 0.4 };
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 40; i++) {
      const t = i / 39;
      const y = lerp(ctop + 0.002, 0.35, t);
      wst.a = (0.9 - t * 0.3) * (k ? 0.6 : 1);
      P.dab(FX + (k ? 0.004 : 0) + Math.sin(t * 6 + k) * 0.0012 + t * 0.002, y, 0.0028 + t * 0.004, 0.011, 0, SPR.STROKE, wst);
    }
  }
  P.mode(MODE.DEPTH);
  P.soft(FX, 0.352, 0.03, 0.016, { d: 0.95, a: 0.85 });
  P.mode(MODE.PAINT);
  fog(P, env, 0.348, 0.022, 0.9, 902);
  yield;
}

// The conifer walls either side of the valley, stepping back into the fog.
function* walls(P, env, L) {
  const gapL = L.port ? -0.1 : -0.22;
  const gapR = L.port ? 0.1 : L.TX - 0.1;
  const edge = (x, w) => (x < gapL ? clamp((gapL - x) / w) : x > gapR ? clamp((x - gapR) / w) : 0);
  const skipGap = (x) => x > gapL && x < gapR;
  const rows = [
    { d: 0.66, gap: 0.028, hmin: 0.08, hmax: 0.14, y: 0.345, seed: 921, step: 0.008 },
    { d: 0.58, gap: 0.04, hmin: 0.13, hmax: 0.21, y: 0.34, seed: 922, step: 0.009, special: [{ x: L.TX + 0.32, kind: 'snag' }] },
    { d: 0.5, gap: 0.055, hmin: 0.2, hmax: 0.3, y: 0.338, seed: 923, step: 0.01, detail: 0.3, special: [{ x: -0.37, kind: 'larch' }, { x: -0.27, kind: 'snag' }, { x: L.TX + 0.18, kind: 'larch' }] },
    { d: 0.42, gap: 0.08, hmin: 0.28, hmax: 0.42, y: 0.336, seed: 924, step: 0.011, detail: 0.6, bare: 0.2 },
  ];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    coniferRow(P, env, r.seed, {
      d: r.d,
      gap: r.gap,
      hmin: r.hmin,
      hmax: r.hmax,
      base: (x) => r.y + 0.012 * n1(x * 5 + i),
      skip: skipGap,
      scale: (x) => 0.45 + 0.55 * edge(x, 0.25),
      step: r.step,
      lit: 0.85,
      detail: r.detail,
      bare: r.bare,
      special: r.special,
      mix: 0.35,
    });
    mistBand(P, env, r.y + 0.008, 0.028, Math.min(1, r.d + 0.14), 24, 930 + i);
    if (i === 1 || i === 3) shafts(P, env, 940 + i, skipGap);
    yield;
  }
}

/* ---------- the meadow ---------- */

const yb = (z) => WATER + 0.004 + 0.178 * Math.pow(z, 0.62);
function elev(x, z) {
  let e = 0.016 * (fbm2(x * 1.5 + 4.3, z * 2.4 + 1.1, 3) - 0.5);
  e += 0.036 * Math.exp(-((x + 0.5) ** 2) / 0.05 - ((z - 0.8) ** 2) / 0.05); // the cabin's knoll
  e += 0.022 * Math.exp(-((x - 0.12) ** 2) / 0.06 - ((z - 0.5) ** 2) / 0.02); // a swell in the middle
  e += 0.016 * Math.exp(-((x - 0.75) ** 2) / 0.05 - ((z - 0.62) ** 2) / 0.03); // and one behind the oak
  e -= 0.024 * Math.exp(-((x + 0.02) ** 2) / 0.05 - ((z - 1) ** 2) / 0.06); // dipping toward the valley
  e += 0.014 * (fbm1(x * 3.1 + 8.8, 3) - 0.5) * smooth(0.75, 1, z); // the far edge rises and falls
  return e * (1 - 0.2 * z);
}
const gy = (x, z) => yb(z) + elev(x, z);

// The path: where it crosses depth z (x of its middle, and its half-width on screen).
function pathAt(z, L) {
  if (L.port) return { x: lerp(-0.02, L.CX + 0.02, z) + 0.05 * Math.sin(z * 7), w: 0.03 * (1 - z * 0.72) };
  const x = -0.2 - 0.07 * Math.sin(z * 4.2) + lerp(0, L.CX + 0.24, Math.pow(z / 0.78, 1.3)) * (z < 0.78 ? 1 : 1);
  return { x, w: 0.034 * (1 - z * 0.74) };
}

function meadow(P, env, L, objects) {
  const GR = ramp(['#2a5230', '#3e6834', '#57803a', '#789846', '#9cae5c', '#bbbf78']);
  const SH = rgb('#3a7040');
  const PATH = ramp(['#8d7a5a', '#a99474', '#c4b08a']);
  P.seed(401);
  objects.sort((a, b) => b.z - a.z);
  let oi = 0;
  const st = { tr: 0.4, ny: 0.6, lit: 1 };
  const ps = { lit: 1, tr: 0, ny: 0.8 };
  const x0 = env.x0 - 0.05;
  const x1 = env.x1 + 0.05;
  // The base: fill down from the far edge so no sky shows through.
  P.ridge((x) => gy(x, 1), WATER, { cb: '#5f9a42', ct: '#a8c86c', yb: WATER, yt: yb(1), d: 0.3, lit: 1, slope: 0.2 });
  let z = 1;
  while (z > -0.02) {
    while (oi < objects.length && objects[oi].z > z) objects[oi++].draw();
    const zz = Math.max(0, z);
    const s = lerp(0.034, 0.0062, Math.pow(zz, 0.55));
    const d = 0.42 * Math.pow(zz, 1.1);
    const n = Math.round((x1 - x0) / (s * 0.34));
    const pth = pathAt(zz, L);
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + P.rnd()) / n) * (x1 - x0);
      const zj = zz + P.r(-0.5, 0.5) * 0.012;
      const y = gy(x, zj);
      // Tilt toward the viewer (rises away = faces us = lighter); side slopes face the sun.
      const dz = (elev(x, zj + 0.03) - elev(x, zj - 0.03)) * 18;
      const dx = (elev(x + 0.03, zj) - elev(x - 0.03, zj)) * 18;
      const patch = fbm2(x * 2.6 + 3, zj * 6.5, 3);
      let k = clamp(0.32 + zj * 0.42 + dz * 1.2 + (patch - 0.5) * 0.7 + P.r(-0.12, 0.12));
      const cloud = fbm2(x * 1.1 + 7.7, zj * 2.2 + 3.1, 3);
      const shade = smooth(0.4, 0.5, cloud);
      const pd = Math.abs(x - pth.x) / pth.w;
      if (pd < 1.15 && zz < 0.8) {
        // The path: trodden earth, a few blades along its middle.
        if (pd < 0.85 || P.rnd() < 0.5) {
          const c = jit(P, rampAt(PATH, clamp(0.5 + (patch - 0.5) + P.r(-0.2, 0.2))), 0.06);
          ps.c = mul(c, 0.9);
          ps.c2 = c;
          ps.d = d;
          ps.nx = P.r(-0.2, 0.2);
          P.dab(x, y - s * 0.12, s * P.r(0.9, 1.4), s * P.r(0.3, 0.5), P.r(-0.15, 0.15), P.rnd() < 0.5 ? SPR.DAB2 : SPR.SPECK2, ps);
          if (pd > 0.4 && P.rnd() < 0.25) {
            const g = jit(P, rampAt(GR, k), 0.08);
            st.c = mul(g, 0.7);
            st.c2 = g;
            st.d = d;
            P.sprout(x, y - s * 0.2, s * 0.6, s * 0.7, P.r(-0.4, 0.4), SPR.BLADE, st);
          }
          continue;
        }
      }
      let c = rampAt(GR, k);
      if (patch > 0.64) c = mixc(c, '#d8d58a', 0.3);
      c = jit(P, c, 0.07);
      st.c = mixc(c, SH, 0.45);
      st.c2 = mul(c, 1.08);
      st.d = d;
      st.lit = lerp(0.32, 1, shade);
      st.nx = clamp(-dx * 0.6 + P.r(-0.25, 0.25), -0.8, 0.8);
      st.ny = 0.55 + clamp(dz, -0.3, 0.3);
      const r = P.rnd();
      const spr = r < 0.48 ? SPR.TUFT : r < 0.76 ? GRASS : SPR.BLADE;
      P.sprout(x, y - s * 0.22, s * P.r(0.8, 1.3), s * P.r(0.85, 1.4), P.r(-0.3, 0.3), spr, st);
    }
    // Seed-headed grasses standing above the sward.
    const ns = Math.round(n * 0.06);
    for (let i = 0; i < ns; i++) {
      const x = x0 + P.rnd() * (x1 - x0);
      if (Math.abs(x - pth.x) < pth.w * 1.2 && zz < 0.8) continue;
      const c = jit(P, mixc('#8fa650', '#c9c486', P.rnd()), 0.08);
      st.c = mul(c, 0.6);
      st.c2 = c;
      st.d = d;
      st.lit = 1;
      P.sprout(x, gy(x, zz) - s * 0.2, s * P.r(0.9, 1.3), s * P.r(1.6, 2.3), P.r(-0.25, 0.25), GRASS, st);
    }
    // Flowers in drifts: ox-eye daisies, buttercups, harebells, clover.
    const nf = Math.round(n * 0.3);
    const fl = FL;
    for (let i = 0; i < nf; i++) {
      const x = x0 + P.rnd() * (x1 - x0);
      const drift = fbm2(x * 3.3 + 11, zz * 5 + 2, 3);
      if (drift < 0.5 + P.rnd() * 0.12) continue;
      if (Math.abs(x - pth.x) < pth.w && zz < 0.8) continue;
      const y = gy(x, zz) + s * P.r(0.15, 0.75);
      const kind = fbm2(x * 9 + 2, zz * 13, 2) + P.r(-0.2, 0.2);
      const fs = s * P.r(0.24, 0.38);
      fl.d = d;
      fl.lit = 1;
      if (zz > 0.55) {
        fl.c = kind < 0.45 ? '#e8e5da' : kind < 0.6 ? '#ecc33a' : kind < 0.7 ? '#a7a3e6' : '#e6a3c0';
        fl.c2 = fl.c;
        P.dab(x, y, fs * 1.2, fs * 0.9, P.r(-0.4, 0.4), SPR.SPECK2, fl);
      } else if (kind < 0.48) {
        fl.c = '#e9e6dc';
        fl.c2 = '#fbfaf4';
        P.dab(x, y, fs, fs * 0.72, P.r(-0.4, 0.4), SPR.DAISY, fl);
        fl.c = '#e8b82a';
        fl.c2 = '#e8b82a';
        P.dab(x, y, fs * 0.22, fs * 0.17, 0, SPR.DISC, fl);
      } else if (kind < 0.62) {
        fl.c = '#e2ad1c';
        fl.c2 = '#fbe05a';
        P.dab(x, y, fs * 0.8, fs * 0.65, P.r(-0.4, 0.4), SPR.FLOWER, fl);
      } else if (kind < 0.74) {
        fl.c = '#5c8a3c';
        fl.c2 = '#8a8fe0';
        P.sprout(x, y - s * 0.3, fs * 1.6, fs * 3, P.r(-0.2, 0.2), BELL, fl);
      } else {
        fl.c = '#c86a8e';
        fl.c2 = '#e8a2bd';
        P.dab(x, y, fs * 0.7, fs * 0.7, P.r(-0.4, 0.4), SPR.SPECK, fl);
      }
    }
    z -= Math.max(0.004, (s * 0.26) / (0.11 * Math.pow(Math.max(zz, 0.03), -0.38)));
  }
  while (oi < objects.length) objects[oi++].draw();
}

const FL = { d: 0, lit: 1, tr: 0.6, ny: 0.5, nx: 0 };

/* ---------- the cabin, the deer, lanterns ---------- */

const CABIN_Z = 0.8;
const chimney = (L) => {
  const y = gy(L.CX, CABIN_Z);
  return { chx: L.CX + 0.085 * 0.25 + 0.016, chy: y + 0.042 + 0.036 + 0.016 };
};

function cabin(P, L, x, y) {
  const d = 0.36;
  const W = 0.085;
  const H = 0.042;
  const logs = 9;
  const st = { d, lit: 0.9, nx: -0.2, ny: 0.1 };
  // The side wall receding to the right, in shade: log courses converging a little.
  const D = 0.04;
  const dy = 0.007;
  P.quad(x + W / 2, y, x + W / 2 + D, y + dy, x + W / 2, y + H, { c: '#5a4230', c2: '#4a3626', d, lit: 0.45, nx: 0.8 });
  for (let i = 1; i < logs; i++) {
    const f = i / logs;
    P.line(x + W / 2, y + H * f, x + W / 2 + D, y + dy + H * f * 0.94, P.px * 1.4, { c: '#2e2118', d, lit: 0.45 });
  }
  // The gable end facing us: logs.
  for (let i = 0; i < logs; i++) {
    const y0 = y + (i / logs) * H;
    const y1 = y + ((i + 1) / logs) * H;
    const c = jit(P, rgb('#7d5c3e'), 0.08);
    st.c = mul(c, 0.62);
    st.c2 = mul(c, 1.12);
    P.rect(x - W / 2 - 0.003, y0, x + W / 2 + 0.003, y1 + 0.0006, st);
    // Log ends at the corners.
    P.disc(x - W / 2 - 0.003, (y0 + y1) / 2, (y1 - y0) * 0.55, (y1 - y0) * 0.5, { c: '#b89268', c2: '#8a6a4a', d, lit: 0.9, radial: true });
    P.disc(x + W / 2 + 0.003, (y0 + y1) / 2, (y1 - y0) * 0.55, (y1 - y0) * 0.5, { c: '#a8845e', c2: '#7a5a3e', d, lit: 0.8, radial: true });
  }
  // Gable: upper triangle of shorter logs.
  const ry = y + H;
  const rh = 0.036;
  P.tri(x - W / 2, ry, x + W / 2, ry, x, ry + rh, { c: '#6f5136', c2: '#8a6646', d, lit: 0.9 });
  for (let i = 1; i < 5; i++) P.line(x - (W / 2) * (1 - i / 5), ry + (rh * i) / 5, x + (W / 2) * (1 - i / 5), ry + (rh * i) / 5, P.px * 1.2, { c: '#3a2a1c', d, lit: 0.9 });
  // The right slope of the roof running back over the side wall: mossy shingles in rows.
  const ov = 0.012;
  const ef = [x + W / 2 + ov, ry - 0.007];
  const eb = [ef[0] + D, ef[1] + dy];
  const rf = [x, ry + rh + 0.004];
  P.quad(ef[0], ef[1], eb[0], eb[1], rf[0], rf[1], { c: '#4a4c38', d, lit: 0.85, nx: 0.35, ny: 0.8 });
  const roof = { d, lit: 0.9, ny: 0.8, nx: 0.3 };
  for (let r = 0; r < 9; r++) {
    const u = (r + 0.5) / 9;
    for (let k = 0; k < 9; k++) {
      const v = (k + P.r(0.1, 0.9)) / 9;
      const px = ef[0] + (eb[0] - ef[0]) * v + (rf[0] - ef[0]) * u;
      const py = ef[1] + (eb[1] - ef[1]) * v + (rf[1] - ef[1]) * u;
      roof.c = jit(P, P.rnd() < 0.45 ? rgb('#5d6c3e') : rgb('#5a5446'), 0.1);
      P.dab(px, py, 0.009, 0.005, 0.55, P.rnd() < 0.3 ? MOSS : SPR.KNIFE, roof);
    }
  }
  // The near rake of the roof: a lip of shingles over the gable, both sides.
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const t = (i + 0.5) / 16;
      const ex = x + sd * (W / 2 + ov) * t;
      const ey = ry + rh + 0.004 - (rh + 0.011) * t;
      roof.c = jit(P, rgb('#4f4c3e'), 0.1);
      P.dab(ex, ey, 0.008, 0.0045, -sd * 0.72, SPR.KNIFE, roof);
    }
    P.line(x, ry + rh + 0.002, x + sd * (W / 2 + ov), ry - 0.008, 0.0028, { c: '#3d2c1e', d, lit: 0.9 });
  }
  // Chimney of field stone rising through the slope.
  const ch = chimney(L);
  const chx = ch.chx;
  P.rect(chx - 0.0065, ry + 0.012, chx + 0.0065, ch.chy, { c: '#77716a', c2: '#8f887c', d, lit: 0.9, nx: -0.3 });
  for (let i = 0; i < 16; i++) P.dab(chx + P.r(-0.0045, 0.0045), P.r(ry + 0.016, ch.chy - 0.002), 0.0055, 0.0038, 0, SPR.ROCK, { c: jit(P, rgb('#8d877b'), 0.12), d, lit: 0.9 });
  P.rect(chx - 0.0075, ch.chy - 0.002, chx + 0.0075, ch.chy + 0.0015, { c: '#5c5750', d, lit: 0.9 });
  // Window (warm), door, lantern.
  P.rect(x - 0.03, y + 0.012, x - 0.009, y + 0.03, { c: '#2a1f17', d, lit: 0.6 });
  P.rect(x - 0.028, y + 0.0135, x - 0.011, y + 0.0285, { c: '#ffcf7e', c2: '#ffe2a6', d, lit: 0.6, em: 1 });
  P.line(x - 0.0195, y + 0.0135, x - 0.0195, y + 0.0285, P.px * 1.5, { c: '#2a1f17', d, lit: 0.6 });
  P.line(x - 0.028, y + 0.021, x - 0.011, y + 0.021, P.px * 1.5, { c: '#2a1f17', d, lit: 0.6 });
  P.rect(x + 0.006, y, x + 0.024, y + 0.032, { c: '#4a3424', c2: '#5c4230', d, lit: 0.7 });
  P.rect(x + 0.008, y + 0.002, x + 0.022, y + 0.03, { c: '#6b4c33', d, lit: 0.7 });
  P.disc(x + 0.029, y + 0.03, 0.0032, 0.0042, { c: '#ffd890', d, lit: 0.6, em: 1 });
  // Woodpile against the left wall.
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < 6 - r; i++) {
      const lx = x - W / 2 - 0.028 + i * 0.0045 + r * 0.0022;
      const ly = y + 0.0022 + r * 0.0042;
      P.disc(lx, ly, 0.0024, 0.0022, { c: '#c49a6a', c2: '#8a6440', d, lit: 0.9, radial: true });
    }
  }
  // Glow from the window and lantern spilling on the ground.
  P.mode(MODE.GLOW);
  P.soft(x - 0.02, y - 0.004, 0.035, 0.012, { em: 0.7, a: 0.8 });
  P.soft(x + 0.029, y - 0.002, 0.03, 0.01, { em: 0.8, a: 0.8 });
  P.mode(MODE.PAINT);
}

function fence(P, x0, x1, base, d) {
  const st = { c: '#7c6450', c2: '#9a8068', d, lit: 0.9, nx: -0.3 };
  const pts = [];
  for (let x = x0; x <= x1 + 1e-6; x += 0.028) pts.push([x, base(x)]);
  const ph = 0.018;
  for (const [x, y] of pts) P.line(x, y - 0.002, x, y + ph, 0.0028, st);
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    P.line(ax, ay + ph * 0.75, bx, by + ph * 0.45, 0.0022, st);
    P.line(ax, ay + ph * 0.35, bx, by + ph * 0.25, 0.002, st);
  }
}

function lantern(P, x, y, s, d) {
  P.line(x, y - s * 0.1, x, y + s * 1.25, s * 0.1, { c: '#4b3b2e', c2: '#5c4a3a', d, lit: 0.8 });
  P.line(x, y + s * 1.2, x + s * 0.32, y + s * 1.2, s * 0.06, { c: '#3b2e24', d, lit: 0.8 });
  P.rect(x + s * 0.22, y + s * 0.86, x + s * 0.42, y + s * 1.12, { c: '#2b2420', d, lit: 0.8 });
  P.rect(x + s * 0.245, y + s * 0.885, x + s * 0.395, y + s * 1.095, { c: '#ffd58a', c2: '#ffe9b8', d, lit: 0.8, em: 1 });
  P.tri(x + s * 0.2, y + s * 1.12, x + s * 0.44, y + s * 1.12, x + s * 0.32, y + s * 1.2, { c: '#2b2420', d, lit: 0.8 });
  P.mode(MODE.GLOW);
  P.soft(x + s * 0.32, y + s * 0.02, s * 1.8, s * 0.55, { em: 0.85, a: 0.85 });
  P.soft(x + s * 0.32, y + s * 0.95, s * 0.9, s * 0.9, { em: 0.5, a: 0.6 });
  P.mode(MODE.PAINT);
}

// A smooth round-ended tube along pts (a leg, a neck, a body), width wfn(t), shaded as a cylinder.
function tube(P, pts, wfn, st, strips = 2) {
  const { X, Y, A, n, L } = spineOf(pts, 0.0015);
  const c0 = rgb(st.c);
  const ss = { ...st };
  for (let u = 0; u <= L + 1e-9; ) {
    const k = (u / L) * (n - 1);
    const i = Math.min(n - 2, k | 0);
    const f = k - i;
    const x = X[i] + (X[i + 1] - X[i]) * f;
    const y = Y[i] + (Y[i + 1] - Y[i]) * f;
    const w = wfn(u / L);
    const nlx = -Math.cos(A[i]);
    const nly = -Math.sin(A[i]);
    const step = Math.max(w * 0.18, P.px);
    for (let j = 0; j < strips; j++) {
      const s = -1 + ((j + 0.5) * 2) / strips;
      ss.c = mul(c0, 1 - 0.2 * s * s);
      ss.c2 = ss.c;
      ss.nx = clamp(nlx * s * 0.9 + (st.nx || 0) * 0.4, -1, 1);
      ss.ny = clamp(nly * s * 0.9 + (st.ny || 0) * 0.4, -1, 1);
      P.dab(x + nlx * s * w * 0.5, y + nly * s * w * 0.5, (w / strips) * 1.25, step * 3, A[i], SPR.DISC, ss);
    }
    u += step;
  }
}

// A doe grazing (head down, facing left), or her fawn standing alert. s = height at the withers.
function deer(P, x, y, s, d, fawn = false) {
  const X = (u) => x + u * s;
  const V = (v) => y + v * s;
  const pts = (a) => a.map(([u, v]) => [X(u), V(v)]);
  const coat = rgb(fawn ? '#a8703f' : '#99603a');
  const back = rgb('#6c4428');
  const pale = rgb('#dcc8a6');
  const dark = rgb('#2e2018');
  const legW = (top) => (t) => s * (t < 0.3 ? lerp(top, 0.065, t / 0.3) : lerp(0.065, 0.036, (t - 0.3) / 0.7));
  const leg = (a, top, c, lit) => {
    tube(P, pts(a), legW(top), { c, d, lit, nx: -0.2 });
    const h = a[a.length - 1];
    P.disc(X(h[0] - 0.012), V(0.022), s * 0.03, s * 0.026, { c: dark, d, lit: 0.6 });
  };
  // Its shadow on the grass.
  P.mode(MODE.LIGHT);
  P.soft(X(0.02), V(0.01), s * 0.75, s * 0.08, { lit: 0.25, a: 0.7 });
  P.mode(MODE.PAINT);
  // Far legs, in shade.
  leg([[0.3, 0.74], [0.3, 0.56], [0.37, 0.34], [0.33, 0.1], [0.32, 0.02]], 0.16, mul(back, 0.85), 0.55);
  leg([[-0.2, 0.7], [-0.19, 0.34], [-0.16, 0.1], [-0.15, 0.02]], 0.12, mul(back, 0.85), 0.55);
  // Body: one smooth form, deepest at the girth and haunch; darker along the back, pale beneath.
  tube(P, pts([[-0.4, 0.8], [-0.2, 0.8], [0.05, 0.77], [0.3, 0.79], [0.47, 0.81]]), (t) => s * (0.26 + 0.15 * Math.pow(Math.sin(t * PI), 0.5)), { c: coat, d, lit: 0.92, ny: 0.3 }, 3);
  P.disc(X(-0.27), V(0.9), s * 0.1, s * 0.08, { c: coat, d, lit: 0.92, ny: 0.6 });
  for (const [u, v] of [[-0.28, 0.93], [-0.1, 0.92], [0.08, 0.9], [0.26, 0.93], [0.4, 0.93]]) P.soft(X(u), V(v), s * 0.13, s * 0.05, { c: back, c2: back, d, lit: 0.85, ny: 0.8, a: 0.6 });
  P.soft(X(-0.02), V(0.63), s * 0.3, s * 0.045, { c: pale, c2: pale, d, lit: 0.8, ny: -0.3 });
  for (let i = 0; i < 16; i++) {
    const u = P.r(-0.36, 0.42);
    const v = P.r(0.68, 0.93);
    P.dab(X(u), V(v), s * 0.035, s * 0.11, 1.3 + P.r(-0.2, 0.2), SPR.STROKE, { c: jit(P, coat, 0.1), d, lit: 0.9, a: 0.45, ny: 0.3 });
  }
  if (fawn) for (let i = 0; i < 16; i++) P.disc(X(P.r(-0.28, 0.4)), V(P.r(0.74, 0.94)), s * 0.022, s * 0.017, { c: '#f2e9d6', d, lit: 1 });
  // White rump, a short tail.
  P.disc(X(0.5), V(0.82), s * 0.06, s * 0.115, { c: '#efe8da', c2: '#f7f3ea', d, lit: 1, nx: 0.6, radial: true }, 0.15);
  P.disc(X(0.545), V(0.9), s * 0.028, s * 0.066, { c: back, d, lit: 0.85 }, -0.4);
  // Near legs.
  leg([[0.34, 0.8], [0.36, 0.58], [0.45, 0.35], [0.41, 0.1], [0.4, 0.02]], 0.24, coat, 0.85);
  leg([[-0.3, 0.72], [-0.31, 0.34], [-0.3, 0.1], [-0.3, 0.02]], 0.14, coat, 0.85);
  // Neck, head, ears, eye, muzzle.
  const nk = fawn ? [[-0.32, 0.84], [-0.42, 1.08], [-0.5, 1.28], [-0.53, 1.36]] : [[-0.34, 0.86], [-0.52, 0.74], [-0.67, 0.52], [-0.76, 0.34]];
  tube(P, pts(nk), (t) => s * lerp(0.27, 0.13, t), { c: coat, d, lit: 0.9, ny: 0.3 });
  const hd = fawn ? [[-0.53, 1.36], [-0.63, 1.31], [-0.72, 1.25]] : [[-0.76, 0.36], [-0.82, 0.22], [-0.86, 0.09]];
  tube(P, pts(hd), (t) => s * lerp(0.15, 0.07, t), { c: mul(coat, 1.04), d, lit: 0.9 });
  const m = hd[2];
  P.disc(X(m[0]), V(m[1]), s * 0.036, s * 0.032, { c: dark, d, lit: 0.7 });
  const e = fawn ? [-0.59, 1.35] : [-0.8, 0.26];
  P.disc(X(e[0]), V(e[1]), s * 0.02, s * 0.02, { c: dark, d, lit: 0.6 });
  const ear = fawn ? [[-0.51, 1.42, -0.15], [-0.48, 1.41, -0.75]] : [[-0.77, 0.38, -0.35], [-0.72, 0.39, -1.0]];
  for (const [u, v, r] of ear) {
    P.sprout(X(u), V(v), s * 0.11, s * 0.24, r, SPR.LEAF, { c: mul(coat, 0.85), c2: mul(coat, 1.05), d, lit: 0.85, tr: 0.5 });
    P.sprout(X(u), V(v) + s * 0.02, s * 0.05, s * 0.15, r, SPR.LEAF, { c: pale, c2: pale, d, lit: 0.85, tr: 0.6 });
  }
  // A rim of light along the back.
  const rim = fawn ? [[-0.52, 1.35], [-0.45, 1.16], [-0.36, 1.0], [-0.22, 0.965], [-0.05, 0.945], [0.12, 0.95], [0.3, 0.975], [0.44, 0.97], [0.52, 0.92]] : [[-0.73, 0.44], [-0.62, 0.62], [-0.48, 0.8], [-0.3, 0.975], [-0.12, 0.955], [0.05, 0.94], [0.22, 0.955], [0.38, 0.975], [0.5, 0.93]];
  const rs = { c: '#f4dfb4', c2: '#fbeccc', d, lit: 1, tr: 1, ny: 0.9, a: 0.55 };
  for (let i = 0; i < rim.length - 1; i++) {
    const [u0, v0] = rim[i];
    const [u1, v1] = rim[i + 1];
    P.line(X(u0), V(v0) - s * 0.01, X(u1), V(v1) - s * 0.01, Math.max(P.px * 1.2, s * 0.02), rs);
  }
}

/* ---------- the great oak ---------- */

function crownLobes(L) {
  const T = L.TX;
  const sx = L.port ? 0.55 : 1;
  const yk = L.port ? (y) => 1 - (1 - y) * 0.78 + 0.035 : (y) => y;
  // [x from the trunk, y, rx, ry]
  const raw = [
    [-0.6, 1.02, 0.14, 0.08], [-0.38, 1.05, 0.16, 0.09], [-0.12, 1.08, 0.2, 0.1], [0.12, 1.06, 0.18, 0.1], [0.35, 1.0, 0.18, 0.1],
    [-0.68, 0.94, 0.1, 0.06], [-0.5, 0.95, 0.13, 0.08], [-0.3, 0.98, 0.14, 0.09], [-0.08, 0.97, 0.15, 0.09], [0.15, 0.95, 0.14, 0.09], [0.36, 0.86, 0.14, 0.1],
    [-0.56, 0.875, 0.09, 0.055], [-0.4, 0.89, 0.11, 0.07], [-0.2, 0.9, 0.12, 0.075], [0.02, 0.87, 0.12, 0.08], [0.22, 0.8, 0.13, 0.09], [0.42, 0.7, 0.12, 0.09],
    [-0.31, 0.835, 0.08, 0.05], [-0.1, 0.8, 0.1, 0.065], [0.12, 0.74, 0.11, 0.07], [0.3, 0.63, 0.1, 0.075], [0.45, 0.56, 0.09, 0.065],
    [0.0, 0.72, 0.08, 0.055], [0.2, 0.6, 0.08, 0.06], [0.36, 0.5, 0.08, 0.05],
  ];
  const out = raw.map(([x, y, rx, ry]) => {
    const glow = clamp(0.25 + (y - 0.6) * 1.1 + Math.abs(x) * 0.35);
    return { x: T + x * sx, y: yk(y), rx: rx * (L.port ? 0.85 : 1), ry, glow };
  });
  out.sort((a, b) => b.y - a.y);
  return out;
}

// Leaves for one mass of the crown, shaded as a lit volume: the mass is built of small bunches
// (each lit on its own top), the bunches of single leaves; the brightest leaves go on last.
// o: d, s0, s1 (leaf sizes), fill, per (leaves a bunch), lit0, tr, sun, glow, hole(x,y,r), back, sprs.
function leafMass(P, cx, cy, rx, ry, o) {
  const n = Math.round(((PI * rx * ry) / (o.s0 * o.s1)) * (o.fill || 1));
  const per = o.per || 8;
  const nc = Math.max(1, Math.round(n / per));
  const X = new Float32Array(nc * per);
  const Y = new Float32Array(nc * per);
  const U = new Float32Array(nc * per);
  const V = new Float32Array(nc * per);
  const K = new Float32Array(nc * per);
  const Z = new Float32Array(nc * per);
  const H = new Float32Array(nc * per);
  let m = 0;
  const glow = o.glow || 0;
  for (let c = 0; c < nc; c++) {
    const a = P.rnd() * TAU;
    let r = Math.sqrt(P.rnd());
    if (r > 0.8) r += P.r(0, 0.14) * (1 + Math.sin(a * 3 + cx * 9) * 0.5);
    const u0 = Math.cos(a) * r;
    const v0 = Math.sin(a) * r;
    const x0 = cx + u0 * rx;
    const y0 = cy + v0 * ry;
    if (o.hole && o.hole(x0, y0, r)) continue;
    if (!o.back && o.lace && r > 0.8 && P.rnd() < o.lace) continue;
    const base = o.back
      ? 0.12 + 0.3 * (v0 * 0.5 + 0.5)
      : 0.2 + 0.5 * (v0 * 0.5 + 0.5) + 0.2 * (r - 0.5) * (v0 > -0.3 ? 1 : 0.2) + 0.04 * u0 * o.sun + glow * 0.18;
    const rc = o.s1 * P.r(1.2, 2);
    const kb = P.r(-0.1, 0.1);
    const zs = P.r(0.75, 1.35);
    const hu = P.r(-0.07, 0.07);
    for (let j = 0; j < per; j++) {
      const aa = P.rnd() * TAU;
      const rr = Math.sqrt(P.rnd());
      const du = Math.cos(aa) * rr;
      const dv = Math.sin(aa) * rr;
      X[m] = x0 + du * rc;
      Y[m] = y0 + dv * rc * 0.8;
      U[m] = u0 * 0.8 + du * 0.3;
      V[m] = v0 * 0.8 + dv * 0.3;
      K[m] = base + kb + (o.back ? 0.05 : 0.16) * dv + P.r(-0.07, 0.07);
      Z[m] = zs;
      H[m] = hu;
      m++;
    }
  }
  const idx = new Uint32Array(m);
  for (let i = 0; i < m; i++) idx[i] = i;
  idx.sort((a, b) => K[a] - K[b]);
  const st = o.st;
  const R = o.ramp;
  const sprs = o.sprs;
  const ns = sprs.length;
  for (let j = 0; j < m; j++) {
    const i = idx[j];
    const k = clamp(K[i]);
    const c0 = jit(P, rampAt(R, k), 0.08);
    const h = H[i];
    const c = [c0[0] * (1 + h), c0[1], c0[2] * (1 - h * 1.5)];
    st.c = mul(c, 0.8);
    st.c2 = c;
    st.lit = lerp(o.lit0, 1, Math.pow(k, 1.4));
    st.tr = lerp(0.2, 1, k) * o.tr;
    st.nx = U[i] * 0.85;
    st.ny = V[i] * 0.85;
    st.d = o.d;
    const sz = lerp(o.s1, o.s0, k) * P.r(0.8, 1.2) * Z[i];
    P.dab(X[i], Y[i], sz, sz, P.rnd() * TAU, sprs[(P.rnd() * ns) | 0], st);
  }
}

// A smooth curve through pts, resampled at even steps of arc length (x, y, heading).
function spineOf(pts, step) {
  const c = pts.length > 2 ? curve(pts, 10) : pts;
  const S = [0];
  for (let i = 1; i < c.length; i++) S.push(S[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]));
  const L = S[S.length - 1] || 1e-6;
  const n = Math.max(2, Math.ceil(L / step) + 1);
  const X = new Float32Array(n);
  const Y = new Float32Array(n);
  const A = new Float32Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * L;
    while (j < c.length - 2 && S[j + 1] < u) j++;
    const f = clamp((u - S[j]) / (S[j + 1] - S[j] || 1e-6));
    X[i] = c[j][0] + (c[j + 1][0] - c[j][0]) * f;
    Y[i] = c[j][1] + (c[j + 1][1] - c[j][1]) * f;
    A[i] = Math.atan2(-(c[j + 1][0] - c[j][0]), c[j + 1][1] - c[j][1]);
  }
  return { X, Y, A, n, L, c };
}

const BST = { c: null, c2: null, d: 0, lit: 1, tr: 0, nx: 0, ny: 0, a: 1 };
const LICHEN = rgb('#8f9a7c');

// A living limb (trunk, bough, branch, root, log) painted as one continuous tube of bark:
// - the body: overlapping round-ended strokes along the spine in the furrows' dark, each strip
//   turned further away across the limb, so the form is lit as a cylinder and ends are round;
// - the bark: ridges laid around the cylinder (crowding toward its edges, as they do on a real
//   trunk), each a run of plates of very different lengths, dark furrows and cross-cracks between,
//   now and then a plate bridging two ridges. A plate is two halves facing opposite ways, so the
//   sunward side of every ridge lights at any hour;
// - moss and lichen in patches.
// o: c, dark, light (bark colours), lit, d, moss (0..1), mossC, lichen (0..1), lanes, width(t, u)
// (instead of the w0..w1 taper), fade (arc length over which it grows out of the wood it leaves).
// Returns the smooth curve through pts (for along()).
function woody(P, pts, w0, w1, o) {
  const sp = spineOf(pts, 0.0025);
  const { X, Y, A, n, L } = sp;
  const W = o.width || ((t) => w0 + (w1 - w0) * t);
  const fade = o.fade || 0;
  const q = [0, 0, 0];
  const at = (u) => {
    const k = clamp(u / L) * (n - 1);
    const i = Math.min(n - 2, k | 0);
    const f = k - i;
    q[0] = X[i] + (X[i + 1] - X[i]) * f;
    q[1] = Y[i] + (Y[i + 1] - Y[i]) * f;
    q[2] = A[i];
  };
  const cF = rgb(o.dark);
  const cB = rgb(o.c);
  const cL = rgb(o.light);
  const st = BST;
  st.d = o.d || 0;
  st.lit = o.lit === undefined ? 0.6 : o.lit;
  st.tr = 0;
  // The body.
  const wMax = Math.max(W(0, 0), W(0.5, L * 0.5), W(1, L));
  const strips = wMax > 0.025 ? 4 : wMax > 0.007 ? 2 : 1;
  const ks = strips === 4 ? 0.14 : strips === 2 ? 0.25 : 0.45;
  for (let u = 0; u <= L + 1e-9; ) {
    const w = W(u / L, u);
    at(u);
    const nlx = -Math.cos(q[2]);
    const nly = -Math.sin(q[2]);
    const step = Math.max(w * ks, P.px * 1.2);
    st.a = fade ? smooth(0, fade, u) : 1;
    for (let j = 0; j < strips; j++) {
      const s = strips === 1 ? 0 : -1 + (j + 0.5) * (2 / strips);
      if (o.inside && o.inside(q[0] + nlx * s * w * 0.5, q[1] + nly * s * w * 0.5, w / strips)) continue;
      st.c = mul(cF, 1 - 0.3 * s * s);
      st.c2 = st.c;
      st.nx = clamp(nlx * s * 1.15, -1, 1);
      st.ny = clamp(nly * s * 1.15, -1, 1);
      P.dab(q[0] + nlx * s * w * 0.5, q[1] + nly * s * w * 0.5, (w / strips) * 1.15, Math.min(step * 3, (u + step * 0.6) * 2, (L - u + step * 0.6) * 2), q[2], SPR.DISC, st);
    }
    u += step;
  }
  st.a = 1;
  // The bark.
  if (wMax > 0.006) {
    const lanes = o.lanes || Math.max(3, Math.min(14, Math.round(wMax * 100)));
    const lich = o.lichen || 0;
    for (let k = 0; k < lanes; k++) {
      const th0 = (-0.5 + (k + 0.5) / lanes) * PI * 0.97;
      const ph = P.r(0, 6.3);
      let uu = P.r(0, 1.2) * (wMax / lanes) + fade * 0.35;
      while (uu < L) {
        const lw = (W(uu / L, uu) * 0.5 * PI) / lanes;
        const r1 = P.rnd();
        const len = Math.max(lw * (0.8 + 4 * r1 * r1), P.px * 3);
        const gap = lw * (0.05 + 0.9 * Math.pow(P.rnd(), 4));
        if (fade && uu < fade && P.rnd() > smooth(fade * 0.25, fade, uu)) {
          uu += len + gap;
          continue;
        }
        const um = Math.min(L, uu + len * 0.5);
        const w = W(um / L, um);
        at(um);
        const nlx = -Math.cos(q[2]);
        const nly = -Math.sin(q[2]);
        let th = th0 + ((0.5 * PI) / lanes) * (Math.sin((um / Math.max(wMax, 0.01)) * 2.2 + ph) * 0.6 + (n1(um * 60 + k * 7.7) - 0.5) * 0.9);
        let span = (PI / lanes) * P.r(0.62, 0.95);
        const spr = P.rnd() < 0.45 ? PLATE : PLATE2;
        if (P.rnd() < 0.12) {
          th += (PI / lanes) * 0.5;
          span *= 1.75;
        }
        th = clamp(th, -PI * 0.49, PI * 0.49);
        const pt = fbm2(th * 1.3 + k * 0.1, um * 9 + w0 * 50, 2);
        let c = mixc(cB, cL, P.r(0, 0.42));
        if (lich) c = mixc(c, LICHEN, smooth(0.6, 0.74, pt) * lich * 0.7);
        c = jit(P, mul(c, (1 - 0.18 * smooth(0.45, 0.28, pt)) * (0.78 + 0.22 * Math.cos(th))), 0.06);
        st.c = mul(c, 0.9);
        st.c2 = mul(c, 1.08);
        for (let h = -1; h <= 1; h += 2) {
          const tq = th + h * span * 0.25;
          const sq = Math.sin(tq);
          const pw = span * 0.5 * (w * 0.5) * Math.cos(tq) * 1.1;
          const f = clamp(sq + h * 0.22, -1, 1);
          st.nx = nlx * f;
          st.ny = nly * f;
          P.dab(q[0] + nlx * sq * w * 0.485, q[1] + nly * sq * w * 0.485, Math.max(pw * 1.15, P.px * 0.8), len, q[2] + P.r(-0.03, 0.03), spr, st);
        }
        uu += len + gap;
      }
    }
  }
  // Moss in patches on the upper flank.
  if (o.moss > 0 && wMax > 0.006) {
    const cM = rgb(o.mossC || '#5a7a36');
    const np = Math.round((L / wMax) * o.moss * 0.7) + (o.moss > 0.5 ? 1 : 0);
    const ms = { d: st.d, lit: st.lit, tr: 0.2 };
    for (let p = 0; p < np; p++) {
      const u0 = P.r(fade, L);
      at(u0);
      const nly = -Math.sin(q[2]);
      const side = o.mossSide || (nly >= 0 ? 1 : -1);
      const th0 = side * P.r(0.15, 1.3);
      const m = 6 + ((P.rnd() * 16) | 0);
      for (let i = 0; i < m; i++) {
        const u = clamp(u0 + P.g() * wMax * 0.35, 0, L);
        at(u);
        const w = W(u / L, u);
        const th = clamp(th0 + P.g() * 0.25, -1.5, 1.5);
        const s = Math.sin(th);
        const nlx2 = -Math.cos(q[2]);
        const nly2 = -Math.sin(q[2]);
        const c = jit(P, mixc(cM, '#8aa64a', P.rnd() * 0.7), 0.08);
        ms.c = mul(c, 0.78);
        ms.c2 = c;
        ms.nx = nlx2 * s;
        ms.ny = nly2 * s;
        const sz = w * P.r(0.07, 0.15) * Math.max(0.4, Math.cos(th));
        P.dab(q[0] + nlx2 * s * w * 0.49, q[1] + nly2 * s * w * 0.49, sz * 1.4, sz, q[2] + PI / 2 + P.r(-0.4, 0.4), MOSS, ms);
      }
    }
  }
  return sp.c;
}

// Twiggy branches forking from x,y; returns tips.
function branch(P, x, y, ang, len, w, lvl, o, tips) {
  const bend = P.r(-0.35, 0.35);
  const pts = [[x, y]];
  let a = ang;
  let cx = x;
  let cy = y;
  for (let i = 1; i <= 3; i++) {
    a += bend * 0.5 + P.r(-0.15, 0.15);
    a = a * (1 - (o.up || 0) * 0.15);
    cx -= Math.sin(a) * len / 3;
    cy += Math.cos(a) * len / 3;
    pts.push([cx, cy]);
  }
  if (o.avoid && o.avoid(cx, cy)) return;
  const w1 = w * 0.6;
  // Each branch grows out of the wood it leaves: it starts inside, fades in, flares at its collar.
  if (w > 0.0025) woody(P, pts, w, w1, { ...o, fade: w * 1.4, width: (t, u) => lerp(w, w1, t) * (1 + 0.45 * Math.exp(-u / (w * 2))) });
  else P.limb(pts, w, w1, { c: o.twig || o.c, lit: o.lit, d: o.d || 0 }, { round: 0.7 });
  if (lvl <= 0) {
    tips.push({ x: cx, y: cy, a });
    return;
  }
  const kids = P.rnd() < 0.35 ? 3 : 2;
  for (let i = 0; i < kids; i++) {
    const f = kids === 1 ? 0 : i / (kids - 1) - 0.5;
    branch(P, cx, cy, a + f * 1.1 + P.r(-0.25, 0.25), len * P.r(0.6, 0.8), w1, lvl - 1, o, tips);
  }
  if (P.rnd() < 0.5) {
    const m = pts[1];
    branch(P, m[0], m[1], a + (P.rnd() < 0.5 ? -1 : 1) * P.r(0.6, 1.0), len * 0.45, w1 * 0.7, Math.max(0, lvl - 2), o, tips);
  }
}

// A knot: a dark hollow ringed by a lip of bark rolled over it.
function knot(P, x, y, r) {
  P.dab(x, y - r * 0.5, r * 2.6, r * 2.6, 0, SPR.SOFT, { c: '#1f1915', a: 0.5, lit: 0.4 });
  P.disc(x, y, r * 1.25, r * 1.45, { c: '#7f705d', c2: '#5c4f40', lit: 0.6, radial: true, nx: -0.3, ny: 0.3 });
  P.dab(x - r * 0.1, y + r * 0.35, r * 1.9, r * 1.1, 0.2, MOSS, { c: '#7d6f5c', c2: '#958670', lit: 0.65, ny: 0.7 });
  P.disc(x + r * 0.08, y - r * 0.08, r * 0.62, r * 0.78, { c: '#1a1410', c2: '#2e241c', lit: 0.3, radial: true });
}

// An old scar: bare, silvered wood in a lens of rolled callus.
function scar(P, x, y, w, h) {
  P.dab(x, y, w * 1.25, h * 1.08, 0.04, PLATE2, { c: '#3a3027', c2: '#4a3d31', lit: 0.6 });
  P.dab(x, y, w, h, 0.04, PLATE2, { c: '#6f685c', c2: '#857c6c', lit: 0.6, nx: -0.2 });
  for (const s of [-1, 1]) P.dab(x + s * w * 0.48, y, w * 0.22, h * 0.95, 0.04 - s * 0.05, PLATE2, { c: '#76685a', c2: '#988a76', lit: 0.65, nx: s * 0.7 });
  P.dab(x + 0.001, y - h * 0.05, w * 0.1, h * 0.6, 0.04, SPR.STROKE, { c: '#4a4036', lit: 0.5, a: 0.8 });
}

function* greatOak(P, env, L) {
  const T = L.TX;
  const y0 = WATER + 0.012;
  const lobes = crownLobes(L);
  const BARK = { c: '#605343', dark: '#30271f', light: '#8a7b66', moss: 0.45, mossC: '#5a7a36', lit: 0.6, lichen: 0.6 };
  const sun = -1;
  const hole = (x, y, r) => fbm2(x * 13 + 3.3, y * 13 - 1.7, 3) > 0.7 - 0.12 * r || fbm2(x * 4.5 - 7.1, y * 4.5 + 2.2, 2) > 0.74;

  // 1. The deep interior: dark, cool leaves filling the whole crown.
  P.seed(501);
  const back = { st: {}, ramp: OAK_BACK, s0: 0.014, s1: 0.026, fill: 5, lit0: 0.1, tr: 0.35, sun, d: 0.05, back: true, hole, sprs: [CLUSTER, SPR.SPRIG, CLUSTER2] };
  for (const l of lobes) leafMass(P, l.x, l.y + l.ry * 0.12, l.rx * 0.92, l.ry * 0.9, back);
  yield;

  // 2. The wood: trunk, roots, boughs, branches, all one continuous growth of bark.
  P.seed(511);
  const Y = L.port ? (y) => 1 - (1 - y) * 0.78 + 0.035 : (y) => y;
  const forkY = Y(0.455);
  const cxAt = (y) => T + 0.005 - (y - y0) * 0.045 + 0.004 * Math.sin((y - y0) * 18);
  const hwAt = (y) => {
    const t = (y - y0) / (forkY - y0);
    return lerp(0.066, 0.056, t) + 0.05 * Math.exp(-(y - y0) / 0.03) + 0.007 * Math.sin(t * 9 + 1) + 0.016 * smooth(0.8, 1.05, t) + 0.003 * (n1(y * 35) - 0.5);
  };
  const yA = y0 + 0.002;
  const tTop = forkY + 0.02;
  const trunk = [];
  for (let i = 0; i <= 8; i++) {
    const y = lerp(yA, tTop, i / 8);
    trunk.push([cxAt(y), y]);
  }
  woody(P, trunk, 0, 0, { ...BARK, lit: 0.7, lanes: 15, lichen: 0.9, moss: 0.9, mossSide: 1, width: (t) => 2 * hwAt(lerp(yA, tTop, t)) });
  // Inside the trunk a bough or root needs no body of its own: only its bark, flowing over.
  const inside = (x, y, r) => y > yA && y < tTop - 0.008 && Math.abs(x - cxAt(y)) + r * 0.6 < hwAt(y) * 0.92;
  // Character: an old scar on the sunward side, two knots, a burl.
  scar(P, cxAt(y0 + 0.1) - hwAt(y0 + 0.1) * 0.32, y0 + 0.1, 0.022, 0.075);
  knot(P, cxAt(y0 + 0.23) + hwAt(y0 + 0.23) * 0.42, y0 + 0.23, 0.011);
  knot(P, cxAt(y0 + 0.16) - hwAt(y0 + 0.16) * 0.62, y0 + 0.16, 0.007);
  const by = y0 + 0.19;
  woody(P, [[cxAt(by) + hwAt(by) * 0.55, by - 0.004], [cxAt(by) + hwAt(by) * 0.92, by], [cxAt(by) + hwAt(by) * 1.08, by + 0.006]], 0.034, 0.03, { ...BARK, lit: 0.7, lanes: 6, fade: 0.012, lichen: 0.5, width: (t) => 0.036 * Math.sqrt(Math.max(0.05, 1 - Math.pow(t * 2 - 1, 2))) + 0.004 });
  // Buttress roots arching out over the bank, a few dipping into the pond: each grows out of the
  // trunk's foot and flares where it leaves it.
  const roots = [];
  for (const [dir, reach, drop, w, hump] of [[-1, 0.2, -0.002, 0.06, 0.02], [-1, 0.14, -0.012, 0.048, 0.012], [-0.7, 0.09, -0.014, 0.04, 0.01], [1, 0.21, 0.002, 0.062, 0.022], [1, 0.13, -0.012, 0.046, 0.012], [0.65, 0.085, -0.014, 0.04, 0.008]]) {
    const sx = T + dir * 0.012;
    const yEnd = Math.max(WATER - 0.004, y0 + drop - 0.004);
    const pts = [[sx, y0 + 0.1], [T + dir * 0.04, y0 + 0.07], [T + dir * reach * 0.36, y0 + 0.032 + hump], [T + dir * reach * 0.64, y0 + 0.008 + hump * 0.6 + drop * 0.3], [T + dir * reach * 0.86, Math.max(yEnd + 0.003, y0 + drop * 0.7)], [T + dir * reach, yEnd]];
    roots.push({ pts, w });
  }
  for (const r of roots) {
    woody(P, r.pts, r.w, r.w * 0.22, { ...BARK, moss: 0.9, lit: 0.62, fade: 0.045, inside, width: (t, u) => r.w * (1 - 0.86 * Math.pow(t, 0.8)) * (1 + 0.5 * Math.exp(-Math.max(0, u - 0.03) / 0.04)) });
  }
  // The foot of the trunk bedded in moss, grass and a fern or two between the roots.
  P.seed(517);
  const ft = { tr: 0.5 };
  for (let i = 0; i < 260; i++) {
    const x = T + P.g() * 0.06;
    const y = WATER - 0.004 + Math.abs(P.g()) * 0.008;
    const mossy = P.rnd() < 0.55;
    const c = jit(P, mossy ? mixc('#4f7330', '#88a94a', P.rnd()) : mixc('#3f7a30', '#8fbf50', P.rnd()), 0.08);
    ft.c = mul(c, 0.7);
    ft.c2 = c;
    ft.lit = 0.65;
    ft.nx = P.r(-0.4, 0.4);
    ft.ny = 0.6;
    const sz = P.r(0.01, 0.024);
    P.sprout(x, y, sz * (mossy ? 1.5 : 0.8), sz, P.r(-0.4, 0.4), mossy ? MOSS : P.rnd() < 0.5 ? SPR.TUFT : GRASS, ft);
  }
  ferns(P, T - 0.07, T + 0.07, () => WATER + 0.002, 518, 0.05, 3);
  yield;

  // Boughs: heavy, curving, forking. Each starts deep in the trunk, running with its grain, and
  // swells into a collar as it leaves, so trunk and bough are one piece of wood.
  P.seed(521);
  const tips = [];
  const sx = L.port ? 0.55 : 1;
  const B = (pts) => pts.map(([x, y]) => [T + x * sx, Y(y)]);
  const boughs = [
    { pts: [[0.004, 0.35], [0.006, 0.42], [0.018, 0.59], [0.05, 0.72], [0.045, 0.85], [0.08, 0.98], [0.1, 1.08]], w: 0.058 },
    { pts: [[-0.004, 0.35], [-0.012, 0.43], [-0.035, 0.57], [-0.075, 0.7], [-0.12, 0.82], [-0.15, 0.94], [-0.16, 1.05]], w: 0.052 },
    { pts: [[0.008, 0.34], [0.024, 0.42], [0.08, 0.51], [0.16, 0.56], [0.25, 0.59], [0.34, 0.635], [0.45, 0.66]], w: 0.05 },
    { pts: [[-0.006, 0.34], [-0.022, 0.43], [-0.07, 0.52], [-0.13, 0.61], [-0.2, 0.69], [-0.28, 0.755], [-0.38, 0.81], [-0.5, 0.86], [-0.6, 0.9]], w: 0.062 },
    { pts: [[0.008, 0.29], [0.03, 0.35], [0.09, 0.405], [0.17, 0.425], [0.26, 0.44], [0.36, 0.47], [0.44, 0.46]], w: 0.034 },
  ];
  const ring = (x, y) => Math.hypot(x, (y - 0.54) * 1.1) < (L.port ? 0.2 : 0.26);
  const twig = { ...BARK, lit: 0.58, moss: 0.25, lichen: 0.4, twig: '#3f362d', avoid: ring };
  const splines = [];
  for (const b of boughs) {
    const fade = 0.075;
    const sp = woody(P, B(b.pts), b.w, b.w * 0.3, { ...BARK, lit: 0.62, fade, inside, width: (t, u) => b.w * (1 - 0.7 * t) * (1 + 0.55 * Math.exp(-Math.max(0, u - fade * 0.8) / 0.035)) });
    splines.push({ sp, w: b.w });
    const nb = 6;
    for (let i = 0; i < nb; i++) {
      const t = 0.3 + (i / nb) * 0.68 + P.r(-0.04, 0.04);
      const at = along(sp, t);
      const side = i % 2 ? 1 : -1;
      let ba = at.a + side * P.r(0.45, 0.95);
      if (Math.cos(ba) < 0.15) ba = at.a + side * P.r(0.1, 0.3);
      if (Math.cos(ba) < 0.15) ba = at.a - side * P.r(0.4, 0.7);
      branch(P, at.x, at.y, ba, P.r(0.07, 0.13), b.w * lerp(0.42, 0.2, t), 2, twig, tips);
    }
    const end = sp[sp.length - 1];
    branch(P, end[0], end[1], along(sp, 0.97).a, 0.09, b.w * 0.3, 2, twig, tips);
  }
  // A knot on the great bough, the crown's shade on the upper trunk, coins of sun lower down.
  const ka = along(splines[3].sp, 0.3);
  knot(P, ka.x, ka.y + 0.008, 0.008);
  P.mode(MODE.LIGHT);
  P.soft(cxAt(forkY), forkY + 0.03, 0.1, 0.07, { lit: 0.45, a: 0.55 });
  P.seed(523);
  for (let i = 0; i < 34; i++) {
    const y = P.r(y0 + 0.03, forkY);
    const x = cxAt(y) + P.r(-0.9, 0.9) * hwAt(y);
    const sz = P.r(0.004, 0.011);
    P.soft(x, y, sz, sz * 1.5, { lit: 1, a: P.r(0.4, 0.8) });
  }
  P.mode(MODE.PAINT);
  // Epicormic shoots: a few leafy sprigs straight out of the old bark.
  P.seed(527);
  const sh = { st: {}, ramp: OAK_RAMP, s0: 0.006, s1: 0.01, fill: 2.2, lit0: 0.35, tr: 1, sun, d: 0.01, glow: 0.4, sprs: [CLUSTER2, SPR.SPRIG, CLUSTER] };
  for (const [fy, sd] of [[0.12, 1], [0.2, -1], [0.27, 1], [0.08, -1]]) {
    const y = y0 + fy;
    const x = cxAt(y) + sd * hwAt(y) * 0.95;
    const ex = x + sd * P.r(0.012, 0.022);
    const ey = y + P.r(0.006, 0.016);
    P.limb([[x - sd * 0.004, y], [lerp(x, ex, 0.5), y + (ey - y) * 0.3], [ex, ey]], 0.0024, 0.0012, { c: '#4a3e32', lit: 0.6 }, { round: 0.6 });
    leafMass(P, ex, ey + 0.004, 0.014, 0.011, sh);
  }
  yield;

  // 3. The masses, high and deep first, each lit on top and dark beneath.
  P.seed(531);
  const mass = { st: {}, ramp: OAK_RAMP, lace: 0.45, s0: 0.007, s1: 0.014, fill: 15, lit0: 0.18, tr: 1, sun, d: 0.02, hole, sprs: [CLUSTER, CLUSTER2, SPR.SPRIG, SPR.LEAF2] };
  for (const l of lobes) {
    mass.glow = l.glow;
    mass.lit0 = lerp(0.1, 0.32, l.glow);
    leafMass(P, l.x, l.y, l.rx, l.ry, mass);
  }
  yield;
  // Leaves on the twig tips that reach out of the masses.
  P.seed(541);
  const tipSt = { st: {}, ramp: OAK_RAMP, s0: 0.008, s1: 0.014, fill: 2.5, lit0: 0.3, tr: 1, sun, d: 0.015, glow: 0.5, sprs: [CLUSTER, CLUSTER2, SPR.SPRIG] };
  for (const t of tips) {
    if (t.y < 0.34 || ring(t.x, t.y)) continue;
    leafMass(P, t.x, t.y, 0.03, 0.022, tipSt);
  }
  // Sprigs sprouting along the boughs.
  P.seed(545);
  const sprig = { st: {}, ramp: OAK_RAMP, s0: 0.007, s1: 0.012, fill: 2.4, lit0: 0.3, tr: 1, sun, d: 0.012, glow: 0.45, sprs: [CLUSTER, CLUSTER2, SPR.SPRIG] };
  for (const { sp, w } of splines) {
    for (let t = 0.22; t < 0.95; t += P.r(0.05, 0.1)) {
      const at = along(sp, t);
      const ww = lerp(w, w * 0.3, t);
      const nlx = -Math.cos(at.a);
      const nly = -Math.sin(at.a);
      const side = nly > 0 ? 1 : -1;
      const x = at.x + nlx * side * ww * 0.6;
      const y = at.y + nly * side * ww * 0.6 + 0.008;
      if (y < 0.46 || ring(x, y)) continue;
      const r = P.r(0.014, 0.028);
      leafMass(P, x, y + r * 0.3, r * 1.2, r, sprig);
    }
  }
  // Hanging sprays under the lowest masses.
  P.seed(551);
  const hang = { tr: 1, d: 0.015 };
  for (const l of lobes) {
    if (l.y > 0.9) continue;
    const n = Math.round(l.rx * 22);
    for (let i = 0; i < n; i++) {
      const u = P.r(-0.8, 0.8);
      const x = l.x + u * l.rx;
      const yTop = l.y - l.ry * Math.sqrt(1 - u * u) * 0.8;
      if (hole(x, yTop, 1)) continue;
      const len = P.r(0.015, 0.06) * (P.rnd() < 0.2 ? 1.6 : 1);
      const steps = Math.max(2, Math.round(len / 0.008));
      for (let j = 0; j < steps; j++) {
        const f = j / (steps - 1);
        const c = jit(P, rampAt(OAK_RAMP, 0.4 + f * 0.4 + P.r(-0.1, 0.1)), 0.08);
        hang.c = mul(c, 0.8);
        hang.c2 = c;
        hang.lit = lerp(0.35, 0.9, f);
        hang.nx = u * 0.5;
        hang.ny = -0.2;
        const s = lerp(0.019, 0.012, f);
        P.dab(x + Math.sin(f * 3 + i) * 0.004, yTop - f * len, s, s * 1.3, PI + P.r(-0.4, 0.4), P.rnd() < 0.6 ? HANG : SPR.SPRIG2, hang);
      }
    }
  }
  // A few leaves caught full in the light.
  P.seed(561);
  const glint = { tr: 1, lit: 1, d: 0.01 };
  for (const l of lobes) {
    for (let i = 0; i < 18; i++) {
      const a = P.r(0.25, PI - 0.25);
      const r = P.r(0.55, 1.0);
      const x = l.x + Math.cos(a) * r * l.rx;
      const y = l.y + Math.sin(a) * r * l.ry;
      if (hole(x, y, r)) continue;
      const c = jit(P, rgb('#e8f4a0'), 0.06);
      glint.c = mul(c, 0.9);
      glint.c2 = c;
      glint.nx = Math.cos(a) * 0.7;
      glint.ny = Math.sin(a) * 0.7;
      const s = P.r(0.008, 0.013);
      P.dab(x, y, s * 0.6, s, P.rnd() * TAU, SPR.LEAF, glint);
    }
  }
}

// A rope swing and a lantern hung from the oak's low bough (not on a phone: that bough is off-screen).
function swing(P, L) {
  if (L.port) return;
  const T = L.TX;
  const rope = { c: '#8a7458', c2: '#a08a6a', lit: 0.7, tr: 0.2 };
  const rw = Math.max(P.px * 2.4, 0.0016);
  const seatY = WATER + 0.075;
  const ax = T + 0.235;
  const bx = T + 0.3;
  P.line(ax, 0.432, ax - 0.004, seatY + 0.004, rw, rope);
  P.line(bx, 0.437, bx - 0.003, seatY + 0.004, rw, rope);
  P.quad(ax - 0.012, seatY - 0.004, bx + 0.008, seatY - 0.004, ax - 0.008, seatY + 0.004, { c: '#7a5a3c', c2: '#9a7a56', lit: 0.6, ny: 0.7 });
  P.rect(ax - 0.012, seatY - 0.007, bx + 0.008, seatY - 0.004, { c: '#4f3a28', lit: 0.5 });
  P.mode(MODE.LIGHT);
  P.soft((ax + bx) / 2, WATER + 0.035, 0.05, 0.008, { lit: 0.05, a: 0.6 });
  P.mode(MODE.PAINT);
  // The lantern, on a cord near the trunk.
  const lx = T + 0.105;
  const ly = 0.335;
  P.line(lx, 0.398, lx, ly + 0.02, P.px * 1.5, { c: '#3a2e24', lit: 0.6 });
  P.rect(lx - 0.008, ly, lx + 0.008, ly + 0.018, { c: '#2b2420', lit: 0.6 });
  P.rect(lx - 0.0062, ly + 0.0018, lx + 0.0062, ly + 0.0162, { c: '#ffd58a', c2: '#ffe9b8', lit: 0.6, em: 1 });
  P.tri(lx - 0.01, ly + 0.018, lx + 0.01, ly + 0.018, lx, ly + 0.026, { c: '#2b2420', lit: 0.6 });
  P.mode(MODE.GLOW);
  P.soft(lx, ly + 0.01, 0.06, 0.06, { em: 0.6, a: 0.7 });
  P.soft(lx - 0.03, ly - 0.02, 0.05, 0.12, { em: 0.45, a: 0.6 });
  P.soft(lx + 0.02, WATER + 0.04, 0.16, 0.035, { em: 0.7, a: 0.75 });
  P.mode(MODE.PAINT);
}

/* ---------- ground light under the oak ---------- */

function oakShade(P, env, L) {
  const T = L.TX;
  // The crown's shadow pooled on the meadow, cool and deep, its far edge ragged...
  P.seed(571);
  const blobs = [];
  for (let i = 0; i < 46; i++) {
    const u = P.r(-1, 1);
    const x = T - 0.03 + u * (L.port ? 0.25 : 0.46);
    const y = WATER + 0.035 + P.r(-0.025, 0.035) * (1 - Math.abs(u) * 0.5);
    blobs.push([x, y, P.r(0.06, 0.13), P.r(0.02, 0.035)]);
  }
  P.mode(MODE.GLAZE);
  for (const [x, y, rx, ry] of blobs) P.soft(x, y, rx, ry, { c: '#2f5a3a', a: 0.3 });
  P.mode(MODE.LIGHT);
  for (const [x, y, rx, ry] of blobs) P.soft(x, y, rx * 1.1, ry * 1.15, { lit: 0.1, a: 0.8 });
  // ...broken by coins of sun that came through the leaves.
  for (let i = 0; i < 160; i++) {
    const x = T - 0.03 + P.g() * 0.2;
    const y = WATER + 0.035 + P.g() * 0.018;
    const sz = P.r(0.004, 0.016) * (1 + (y - WATER) * 6);
    P.soft(x, y, sz * 2.4, sz * 0.5, { lit: 1, a: P.r(0.5, 0.95) });
  }
  P.mode(MODE.PAINT);
}

function shrub(P, x, y, r, d, seed) {
  P.seed(seed);
  P.clump(x, y + r * 0.7, r * 1.3, r, { n: Math.round(90 + r * 3000), dark: '#24452c', mid: '#3f6c36', light: '#86ab52', d, tr: 0.5, lit: 0.3, size: [r * 0.22, r * 0.42], spr: [CLUSTER, SPR.SPRIG, CLUSTER2] });
}

function boulder(P, x, y, r, d) {
  P.dab(x, y + r * 0.35, r * 2, r * 1.3, 0, SPR.ROCK2, { c: '#8a8c84', d, lit: 0.95, ny: 0.5, nx: -0.2 });
  P.dab(x - r * 0.1, y + r * 0.85, r * 1.4, r * 0.45, 0, MOSS, { c: '#5a8434', c2: '#8fb352', d, lit: 0.95, ny: 0.8 });
}

/* ---------- birches and the framing spruce ---------- */

function framing(P, env, L) {
  // A tall dark spruce at the left edge, cut by the frame.
  P.seed(601);
  const sx = L.port ? env.x0 - 0.05 : env.x0 + 0.03;
  nearSpruce(P, sx, WATER - 0.01, 1.05, { d: 0.04, w: L.port ? 0.17 : 0.2, bare: 0.06, step: 0.02, lit: 0.8 });
  // Cones near the top.
  for (let i = 0; i < 14; i++) {
    const y = P.r(0.72, 0.98);
    const x = sx + P.r(-0.06, 0.06) * (1.1 - (y - 0.7) * 2);
    P.sprout(x, y, 0.006, 0.016, PI + P.r(-0.2, 0.2), SPR.LEAF2, { c: '#5a3a24', c2: '#7d5236', lit: 0.8, nx: -0.3 });
  }
  // Birches.
  P.seed(611);
  const xs = L.port ? [env.x0 + 0.05] : [env.x0 + 0.13, env.x0 + 0.21];
  xs.forEach((x, i) => {
    const yb0 = WATER + 0.006 - i * 0.004;
    const w = i ? 0.022 : 0.03;
    const top = 1.06;
    const pts = [[x, yb0], [x + 0.006, lerp(yb0, top, 0.35)], [x - 0.006 + i * 0.015, lerp(yb0, top, 0.7)], [x + 0.008 + i * 0.03, top]];
    const sp = curve(pts, 10);
    P.limb(sp, w, w * 0.55, { c: '#ebe7dc', lit: 0.9 }, { smooth: false, round: 0.95 });
    // Bark: pale with peeling grey bands, black lenticels, dark scars below branch stubs.
    for (let k = 0; k < 220; k++) {
      const t = P.rnd();
      const a = along(sp, t);
      const ww = lerp(w, w * 0.55, t);
      const s = P.r(-0.85, 0.85);
      const dark = P.rnd() < 0.55;
      P.dab(a.x + s * ww * 0.5, a.y, ww * (dark ? P.r(0.2, 0.6) : P.r(0.3, 0.8)), dark ? P.r(0.002, 0.005) : P.r(0.006, 0.02), a.a + PI / 2 + P.r(-0.08, 0.08), dark ? SPR.KNIFE : SPR.DRY, { c: dark ? '#35302b' : jit(P, rgb('#c9c6bb'), 0.05), a: P.r(0.5, 0.95), lit: 0.9, nx: s * 0.9 });
    }
    // Rough black base.
    for (let k = 0; k < 40; k++) {
      const t = P.r(0, 0.1);
      const a = along(sp, t);
      P.dab(a.x + P.r(-0.4, 0.4) * w, a.y, w * P.r(0.2, 0.5), P.r(0.01, 0.03), P.r(-0.1, 0.1), SPR.STROKE, { c: '#3a352f', a: 0.85, lit: 0.85 });
    }
    // Weeping branches.
    for (let k = 0; k < 10; k++) {
      const by = P.r(L.port ? 0.7 : 0.58, 1.02);
      const s = k % 2 ? 1 : -1;
      const ln = P.r(0.1, 0.22) * (L.port ? 0.7 : 1);
      const a = along(sp, (by - yb0) / (top - yb0));
      const bx = a.x;
      const ex = bx + s * ln;
      const ey = by + P.r(0.0, 0.05);
      P.limb([[bx, by], [lerp(bx, ex, 0.5), ey + 0.025], [ex, ey - 0.01]], 0.005, 0.0015, { c: '#4d463d', lit: 0.85 });
      for (let j = 0; j < 9; j++) {
        const f = (j + P.rnd()) / 9;
        const hx = lerp(bx, ex, f);
        const hy = lerp(by, ey, f) + 0.02 * Math.sin(f * PI);
        const drop = P.r(0.05, 0.16);
        for (let m = 0; m < 10; m++) {
          const g = m / 9;
          const c = jit(P, rampAt(OAK_RAMP, clamp(0.5 + g * 0.35 + P.r(-0.1, 0.15))), 0.08);
          const sz = P.r(0.011, 0.019);
          const lx = hx + P.r(-0.006, 0.006) + g * s * 0.01;
          const ly = hy - g * drop;
          if (Math.hypot(lx, (ly - 0.535) * 1.1) < (L.port ? 0.2 : 0.25)) break;
          P.dab(lx, ly, sz, sz * 1.2, PI + P.r(-0.5, 0.5), P.rnd() < 0.5 ? HANG : SPR.LEAF2, { c: mul(c, 0.85), c2: c, tr: 1, lit: 0.6 + 0.4 * g, nx: P.r(-0.4, 0.4), ny: 0.2 });
        }
      }
    }
  });
}

/* ---------- the near banks ---------- */

function farBank(P, env, L) {
  P.seed(701);
  const x0 = env.x0 - 0.02;
  const x1 = env.x1 + 0.02;
  // The bank's edge wanders: in places the turf overhangs, in places it shelves into the water.
  const lip = (x) => WATER - 0.003 - 0.02 * smooth(0.48, 0.72, fbm1(x * 4.3 + 3.3, 3)) - 0.004 * n1(x * 40);
  // Turf pushing out into the water in places: earth below the lip, the shadow it throws.
  for (let x = x0; x < x1; x += 0.004) {
    const ly = lip(x);
    if (ly > WATER - 0.004) continue;
    P.rect(x - 0.0005, ly, x + 0.0045, WATER + 0.003, { c: '#41502c', c2: '#5d7a38', lit: 0.8, ny: 0.6, aa: false });
    P.dab(x + 0.002, ly - (WATER - ly) * 0.5, 0.012, (WATER - ly) * 1.2, 0, SPR.SOFT, { c: '#1c2a26', a: 0.45, lit: 0.3 });
  }
  for (let x = x0; x < x1; x += 0.007) {
    const ly = lip(x);
    if (ly > WATER - 0.004) continue;
    const s = P.r(0.012, 0.02);
    P.sprout(x, ly + 0.002, s, s * 1.2, P.r(-0.4, 0.4), P.rnd() < 0.5 ? SPR.TUFT : MOSS, { c: jit(P, rgb('#4a7a34'), 0.1), c2: jit(P, rgb('#86b04a'), 0.1), lit: 1, tr: 0.5, ny: 0.5 });
  }
  // A dark lip of earth and roots where the turf overhangs the pond, and its shadow on the water.
  for (let x = x0; x < x1; x += 0.007) {
    const s = P.r(0.01, 0.018);
    const ly = lip(x);
    P.dab(x, ly + s * 0.22, s * 1.8, s * 0.7, P.r(-0.1, 0.1), SPR.DAB2, { c: jit(P, rgb('#33321f'), 0.08), lit: 0.4, ny: -0.3 });
    P.dab(x, ly - 0.003, s * 1.6, s * 0.35, 0, SPR.SOFT, { c: '#20302a', a: 0.35, lit: 0.3 });
  }
  // Grass along the edge, some of it hanging over the water.
  const st = { tr: 0.7, ny: 0.5 };
  for (let i = 0; i < 1100 * env.W; i++) {
    const x = P.r(x0, x1);
    const c = jit(P, mixc('#3f7e31', '#97c650', P.rnd()), 0.08);
    st.c = mul(c, 0.5);
    st.c2 = mul(c, 1.08);
    st.lit = 1;
    st.nx = P.r(-0.3, 0.3);
    const h = P.r(0.014, 0.034);
    const hang = P.rnd() < 0.22;
    if (hang) {
      st.lit = 0.6;
      P.sprout(x, lip(x) + 0.006, h * 0.7, h * 0.8, (P.rnd() < 0.5 ? -1 : 1) * P.r(1.9, 2.6), SPR.TUFT, st);
    } else P.sprout(x, lip(x) + P.r(0.002, 0.01), h * P.r(0.6, 1), h, P.r(-0.5, 0.5), P.rnd() < 0.6 ? SPR.TUFT : GRASS, st);
  }
  // Where the path meets the pond: a gravel landing and stepping stones.
  const pe = pathAt(0, L);
  P.soft(pe.x + 0.01, WATER - 0.004, pe.w * 1.9, 0.012, { c: '#b9aa88', c2: '#a8987a', lit: 1, ny: 0.8 });
  for (let i = 0; i < 70; i++) {
    const x = pe.x + 0.01 + P.r(-1.5, 1.5) * pe.w;
    const y = WATER + P.r(-0.014, 0.002);
    const sz = P.r(0.006, 0.013);
    P.dab(x, y, sz, sz * 0.6, P.r(-0.3, 0.3), SPR.ROCK, { c: jit(P, rgb('#9d9584'), 0.12), lit: 1, ny: 0.7 });
  }
  for (let i = 0; i < 4; i++) {
    const x = pe.x + 0.035 + i * 0.05 + P.r(-0.008, 0.008);
    const y = WATER - 0.022 - i * 0.014;
    const sz = 0.034 + i * 0.006;
    reflect(P, x, y, sz * 0.32);
    P.dab(x, y + sz * 0.12, sz, sz * 0.42, P.r(-0.1, 0.1), SPR.ROCK2, { c: jit(P, rgb('#8c8d84'), 0.08), lit: 0.95, ny: 0.6 });
    P.dab(x - sz * 0.15, y + sz * 0.26, sz * 0.6, sz * 0.14, 0, MOSS, { c: '#5a8434', c2: '#8fb352', lit: 0.95, ny: 0.8 });
  }
  // Reeds standing in the shallows, each clump with its reflection.
  for (let i = 0; i < 16; i++) {
    const x = P.r(env.x0 + 0.3, env.x1);
    if (Math.abs(x - L.TX) < 0.16 || Math.abs(x - pe.x) < 0.08 || Math.abs(x) < 0.2) continue;
    const yb0 = WATER - P.r(0.004, 0.016);
    const n = 5 + ((P.rnd() * 7) | 0);
    for (let j = 0; j < n; j++) {
      const c = jit(P, rgb('#78a044'), 0.1);
      const h = P.r(0.05, 0.11);
      const xx = x + P.r(-0.025, 0.025);
      const rot = P.r(-0.15, 0.15);
      P.sprout(xx, yb0, h * 0.5, h * 0.75, PI - rot, SPR.REED, { c: mul(c, 0.45), c2: mul(c, 0.3), a: 0.4, lit: 0.6 });
      P.sprout(xx, yb0, h * 0.5, h, rot, SPR.REED, { c: mul(c, 0.6), c2: c, tr: 0.6, ny: 0.4, lit: 1 });
    }
  }
  // Stones at the water's edge.
  for (let i = 0; i < 16; i++) {
    const x = P.r(env.x0, env.x1);
    const sz = P.r(0.014, 0.034);
    const y = lip(x) - 0.002;
    reflect(P, x, y, sz * 0.3);
    P.dab(x, y + sz * 0.15, sz, sz * 0.62, P.r(-0.15, 0.15), P.rnd() < 0.5 ? SPR.ROCK : SPR.ROCK2, { c: jit(P, rgb('#8d8f86'), 0.08), lit: 0.9, ny: 0.4 });
  }
}

// The dark smudge of a thing's reflection just under it on the water.
function reflect(P, x, y, r) {
  P.dab(x, y - r * 0.6, r * 2.6, r * 1.2, 0, SPR.SOFT, { c: '#1e2c28', a: 0.5, lit: 0.4 });
}

function lilies(P, env, L) {
  P.seed(711);
  for (let i = 0; i < 60; i++) {
    const x = P.r(env.x0 + 0.2, env.x1 - 0.1);
    const t = P.rnd();
    const y = lerp(WATER - 0.012, 0.025, t * t);
    if (fbm1(x * 2.1 + 5, 2) < 0.48) continue;
    const s = lerp(0.01, 0.034, t * t) * P.r(0.8, 1.2);
    P.dab(x, y, s * 2, s * 0.62, P.r(-0.1, 0.1) + (P.rnd() < 0.5 ? 0 : PI), LILY, { c: jit(P, rgb('#3f8a45'), 0.1), c2: jit(P, rgb('#78b356'), 0.1), lit: 1, ny: 0.8, tr: 0.15 });
    if (P.rnd() < 0.25) {
      P.dab(x + s * 0.3, y + s * 0.18, s * 0.7, s * 0.5, 0, SPR.FLOWER, { c: '#f2c3d8', c2: '#fff6f8', lit: 1, ny: 0.6 });
      P.dab(x + s * 0.3, y + s * 0.22, s * 0.25, s * 0.2, 0, SPR.DISC, { c: '#f5d54a', lit: 1 });
    }
  }
}

// The near bank at the bottom left: a mossy mound with the fallen log, ferns, fungi, flowers.
function* nearBank(P, env, L) {
  const x0 = env.x0;
  const k = L.port ? 0.7 : 1;
  const reach = L.port ? 0.3 : 0.6;
  const top = (x) => {
    const t = (x - x0) / reach;
    return 0.175 * k * Math.pow(clamp(1 - t), 0.85) + 0.008 * (n1(x * 30) - 0.5) - 0.012;
  };
  // Earth, moss and grass over the mound.
  P.ridge(top, 0, { cb: '#33402a', ct: '#4f6a33', yb: 0, yt: 0.15, d: 0, lit: 0.7, slope: 0.6 });
  P.seed(801);
  const st = { tr: 0.5, ny: 0.5 };
  for (let i = 0; i < 4200; i++) {
    const x = P.r(x0 - 0.02, x0 + reach);
    const yt = top(x);
    if (yt < 0) continue;
    const y = P.r(-0.01, yt);
    const f = clamp(y / Math.max(yt, 0.01));
    const c = jit(P, mixc('#365c29', '#7fa646', f * 0.8 + P.r(-0.1, 0.2)), 0.08);
    st.c = mul(c, 0.7);
    st.c2 = c;
    st.lit = lerp(0.45, 1, f);
    st.nx = P.r(-0.4, 0.4);
    const sz = P.r(0.012, 0.03) * k;
    P.sprout(x, y, sz, sz * P.r(0.8, 1.4), P.r(-0.4, 0.4), P.rnd() < 0.45 ? MOSS : P.rnd() < 0.6 ? SPR.TUFT : GRASS, st);
  }
  // Stones where the bank meets the water.
  P.seed(805);
  for (let i = 0; i < 9; i++) {
    const x = x0 + reach * P.r(0.55, 1.02);
    const y = Math.max(0.004, top(x)) * P.r(0.1, 0.6);
    const sz = P.r(0.022, 0.045) * k;
    P.dab(x, y + sz * 0.2, sz, sz * 0.66, P.r(-0.2, 0.2), P.rnd() < 0.5 ? SPR.ROCK : SPR.ROCK2, { c: jit(P, rgb('#868a80'), 0.1), lit: 0.95, ny: 0.4, nx: -0.2 });
    P.dab(x - sz * 0.1, y + sz * 0.45, sz * 0.7, sz * 0.28, P.r(-0.1, 0.1), MOSS, { c: '#5e8a36', c2: '#93b552', lit: 0.95, ny: 0.8, tr: 0.2 });
  }
  yield;
  // Tall fireweed and ferns behind the log.
  P.seed(812);
  for (let i = 0; i < 9; i++) {
    const x = x0 + reach * P.r(0.05, 0.6);
    const h = P.r(0.12, 0.19) * k;
    const y = top(x) - 0.02;
    P.line(x, y, x + P.r(-0.006, 0.006), y + h * 0.55, 0.0028, { c: '#4d6e34', c2: '#7a5040', lit: 0.9 });
    for (let j = 0; j < 4; j++) P.sprout(x, y + h * (0.1 + j * 0.1), 0.006, 0.035 * k, (j % 2 ? 1 : -1) * P.r(0.7, 1.1), SPR.LEAF, { c: '#3f6a2e', c2: '#6f9a44', lit: 0.9, tr: 0.6 });
    P.sprout(x, y + h * 0.42, h * 0.34, h * 0.62, P.r(-0.08, 0.08), SPIKE, { c: '#b65588', c2: '#de7ab0', tr: 0.8, lit: 1, ny: 0.4 });
  }
  ferns(P, x0 + reach * 0.02, x0 + reach * 0.72, (x) => top(x) - 0.012, 811, 0.13 * k, 12);
  // The fallen log.
  log(P, env, L, x0, reach, top, k);
  yield;
  // Ferns, flowers and toadstools in front.
  ferns(P, x0 - 0.03, x0 + reach * 0.45, (x) => top(x) * 0.35, 821, 0.1 * k, 8);
  flowersNear(P, x0, x0 + reach * 0.95, top, 831, k);
}

function ferns(P, xa, xb, base, seed, size, n) {
  P.seed(seed);
  const st = { tr: 0.85, lit: 0.9 };
  for (let i = 0; i < n; i++) {
    const x = P.r(xa, xb);
    const y = base(x);
    const fronds = 6 + ((P.rnd() * 5) | 0);
    const sz = size * P.r(0.7, 1.2);
    for (let j = 0; j < fronds; j++) {
      const f = (j + 0.5) / fronds - 0.5;
      const ang = f * 2.7 + P.r(-0.15, 0.15);
      const c = jit(P, mixc('#3a7230', '#8cbf4c', P.rnd()), 0.08);
      st.c = mul(c, 0.62);
      st.c2 = mixc(c, '#c8e275', 0.25);
      st.nx = -Math.sin(ang) * 0.7;
      st.ny = 0.5;
      st.lit = P.r(0.55, 1);
      const l = sz * P.r(0.7, 1.1) * (1 - Math.abs(f) * 0.35);
      P.sprout(x, y, (ang > 0 ? -1 : 1) * l * 0.5, l, ang, FROND, st);
    }
    // A fiddlehead or two still uncurling.
    if (P.rnd() < 0.5) P.dab(x + P.r(-0.01, 0.01), y + sz * 0.35, sz * 0.12, sz * 0.12, 0, SPR.RING, { c: '#6c9a3c', lit: 0.9 });
  }
}

function log(P, env, L, x0, reach, top, k) {
  const r = 0.042 * k;
  const a = [x0 - 0.06, 0.08 * k + 0.005];
  const b = [x0 + reach * 0.7, 0.095 * k + 0.004];
  const pts = [a, [lerp(a[0], b[0], 0.35), lerp(a[1], b[1], 0.35) + 0.008], [lerp(a[0], b[0], 0.7), lerp(a[1], b[1], 0.7) + 0.004], b];
  P.seed(841);
  // Its shadow on the moss.
  P.mode(MODE.LIGHT);
  P.soft(lerp(a[0], b[0], 0.5), a[1] - r * 0.6, (b[0] - a[0]) * 0.55, r * 0.7, { lit: 0.15, a: 0.85 });
  P.mode(MODE.PAINT);
  const sp = woody(P, pts, r * 2, r * 1.85, { c: '#4f4134', dark: '#241c16', light: '#7f6e5b', moss: 1.1, mossC: '#5f8c32', lit: 0.85, dens: 1.8 });
  // A blanket of moss along its top.
  const ms = { tr: 0.25 };
  for (let i = 0; i < 420; i++) {
    const t = P.r(0.0, 0.97);
    if (fbm1(t * 9 + 1.3, 3) < 0.45 && P.rnd() < 0.8) continue;
    const at = along(sp, t);
    const off = P.r(0.3, 1.0) * r;
    const c = jit(P, mixc('#4f7a2c', '#a8c95c', P.rnd() * 0.8 + 0.2 * (off / r)), 0.08);
    ms.c = mul(c, 0.8);
    ms.c2 = c;
    ms.lit = 0.95;
    ms.nx = -0.2;
    ms.ny = 0.8;
    const sz = P.r(0.009, 0.02) * k;
    P.dab(at.x, at.y + off * 0.92, sz * 1.5, sz, at.a + PI / 2 + P.r(-0.2, 0.2), MOSS, ms);
  }
  // A broken branch stub.
  const sb = along(sp, 0.42);
  woody(P, [[sb.x, sb.y + r * 0.6], [sb.x + 0.01, sb.y + r * 1.25], [sb.x + 0.024, sb.y + r * 1.65]], r * 0.36, r * 0.2, { c: '#5a4b3c', dark: '#2a2119', light: '#8a7a66', moss: 0.6, mossC: '#5f8c32', lit: 0.85 });
  P.dab(sb.x + 0.026, sb.y + r * 1.72, r * 0.22, r * 0.14, 0.6, SPR.DISC, { c: '#b89a72', lit: 0.9 });
  // The sawn end, facing out: a bark rim, then the rings.
  const ex = b[0] + r * 0.15;
  P.dab(ex, b[1], r * 1.35, r * 2.06, 0.06, SPR.DISC, { c: '#2c231b', lit: 0.8 });
  P.dab(ex + r * 0.08, b[1] + r * 0.02, r * 1.15, r * 1.84, 0.06, RINGS, { c: '#a88252', c2: '#d2ad7c', lit: 0.95, nx: 0.7, ny: 0.2 });
  P.dab(ex + r * 0.1, b[1] + r * 0.55, r * 0.8, r * 0.45, 0.06, MOSS, { c: '#5f8c32', c2: '#9cbf55', lit: 0.95, ny: 0.8 });
  // Bracket fungi in tiers on its flank.
  const bf = { lit: 0.85 };
  for (const t of [0.3, 0.56, 0.78]) {
    const at = along(sp, t);
    const tiers = 2 + ((P.rnd() * 3) | 0);
    for (let j = 0; j < tiers; j++) {
      const sz = r * P.r(0.45, 0.7) * (1 - j * 0.15);
      const x = at.x + P.r(-0.008, 0.008) + j * 0.004;
      const y = at.y - r * 0.35 + j * sz * 0.42;
      bf.c = '#7a5a34';
      bf.c2 = '#e8d3a2';
      bf.ny = 0.6;
      bf.nx = -0.2;
      P.dab(x, y, sz * 1.7, sz * 0.55, P.r(-0.08, 0.08), CAP, bf);
      P.dab(x, y + sz * 0.22, sz * 1.5, sz * 0.12, 0, SPR.RECT, { c: '#f1e3c0', a: 0.6, lit: 0.9 });
    }
  }
  // Fly agarics at its foot, and a few in the moss.
  const fa = [[b[0] - 0.07, 1], [b[0] - 0.045, 0.7], [b[0] - 0.02, 0.5], [b[0] + 0.035, 1.2], [b[0] + 0.058, 0.65], [x0 + 0.1, 0.85], [x0 + 0.135, 0.55]];
  for (const [x, kk] of fa) toadstool(P, x, Math.max(0.006, top(x) * 0.55 - 0.006), 0.046 * kk * k);
}

function toadstool(P, x, y, s) {
  P.line(x, y, x + s * 0.05, y + s * 0.85, s * 0.24, { c: '#dcd5c2', c2: '#f4f0e4', lit: 0.9, nx: -0.4 });
  P.disc(x + s * 0.04, y + s * 0.62, s * 0.16, s * 0.05, { c: '#f2ede0', lit: 0.9 });
  P.dab(x + s * 0.06, y + s * 0.98, s * 1.05, s * 0.58, 0, CAP, { c: '#a8261a', c2: '#e8472c', lit: 1, nx: -0.2, ny: 0.7 });
  const wart = { c: '#f6f1e4', lit: 1 };
  for (let i = 0; i < 11; i++) {
    const a = P.r(0.2, PI - 0.2);
    const rr = P.r(0.3, 0.92);
    P.disc(x + s * 0.06 + Math.cos(a) * s * 0.46 * rr, y + s * 0.9 + Math.sin(a) * s * 0.24 * rr, s * 0.04, s * 0.03, wart);
  }
}

function flowersNear(P, xa, xb, top, seed, k = 1) {
  P.seed(seed);
  for (let i = 0; i < 90; i++) {
    const x = P.r(xa, xb);
    const y = Math.max(0.008, top(x)) * P.r(0.15, 0.9);
    const q = P.rnd();
    const stem = { c: '#4f7a34', c2: '#6f9a48', lit: 0.95, tr: 0.5 };
    if (q < 0.3) {
      P.sprout(x, y, 0.022 * k, 0.04 * k, P.r(-0.3, 0.3), BELL, { c: '#4f7a34', c2: '#8a90e4', tr: 0.7, lit: 1, ny: 0.4 });
    } else if (q < 0.65) {
      const h = P.r(0.02, 0.04) * k;
      const lean = P.r(-0.006, 0.006);
      P.line(x, y, x + lean, y + h, 0.0016, stem);
      P.dab(x + lean, y + h, 0.014 * k, 0.011 * k, P.r(-0.3, 0.3), SPR.DAISY, { c: '#e8e4d8', c2: '#ffffff', lit: 1, tr: 0.6, ny: 0.5 });
      P.dab(x + lean, y + h, 0.0035 * k, 0.003 * k, 0, SPR.DISC, { c: '#e8b82a', lit: 1 });
    } else if (q < 0.9) {
      const h = P.r(0.018, 0.034) * k;
      const lean = P.r(-0.005, 0.005);
      P.line(x, y, x + lean, y + h, 0.0015, stem);
      P.dab(x + lean, y + h, 0.011 * k, 0.009 * k, P.r(-0.3, 0.3), SPR.FLOWER, { c: '#e2ad1c', c2: '#fbe05a', lit: 1, tr: 0.7, ny: 0.5 });
    } else {
      P.sprout(x, y, 0.028 * k, 0.07 * k, P.r(-0.08, 0.08), SPIKE, { c: '#b65588', c2: '#de7ab0', tr: 0.8, lit: 1, ny: 0.4 });
    }
  }
}

/* ---------- mist ---------- */

function mistBand(P, env, y, h, d, n, seed) {
  P.mode(MODE.DEPTH);
  P.seed(seed);
  for (let i = 0; i < n; i++) {
    const x = P.r(env.x0 - 0.2, env.x1 + 0.2);
    P.soft(x, y + P.r(-0.5, 0.5) * h, P.r(0.12, 0.35), h * P.r(0.5, 1), { d, a: P.r(0.3, 0.6) });
  }
  P.mode(MODE.PAINT);
}

function shafts(P, env, seed, skip) {
  P.mode(MODE.DEPTH);
  P.seed(seed);
  for (let i = 0; i < 14; i++) {
    const x = P.r(env.x0, env.x1);
    if (skip && skip(x)) continue;
    const w = P.r(0.008, 0.03);
    P.dab(x + 0.06, 0.5, w, 0.36, 0.3, SPR.SOFT, { d: 0.95, a: P.r(0.25, 0.5) });
  }
  P.mode(MODE.PAINT);
}

/* ---------- moving parts (styles reused every frame) ---------- */

const ANIM = {
  smoke: { c: '#5d6872', c2: '#8a959c', d: 0.34, lit: 0.6, a: 0.3, ny: 0.5 },
  fall: { c: '#f4f8f6', d: 0.6, lit: 1, a: 0.6 },
  bird: { c: '#2a2f35', d: 0.55, lit: 0.6, a: 1 },
  hawk: { c: '#3b2f27', c2: '#5a4636', d: 0.5, lit: 0.6, a: 1 },
  leaf: { c: '#86ad44', c2: '#cfe27a', d: 0.02, lit: 0.9, tr: 1, a: 1 },
  owl: { c: '#6a5440', c2: '#8a7258', d: 0.01, lit: 0.7, nx: -0.3, a: 1 },
  owl2: { c: '#b9a487', c2: '#cdb99a', d: 0.01, lit: 0.7, a: 1 },
  owlEye: { c: '#f2c24a', d: 0.01, lit: 0.8, em: 0.6, a: 1 },
  owlPupil: { c: '#1a1410', d: 0.01, lit: 0.5, a: 1 },
  owlFoot: { c: '#c9a24a', d: 0.01, lit: 0.6, a: 1 },
};

export default {
  key: 'forest',
  sprites: SPRITES,
  look: (env) => ({
    water: WATER,
    ripple: 0.8,
    mirror: 0.84,
    waterTint: '#3f7f78',
    waterBody: 0.38,
    haze: 0.94,
    hazeAt: 0.38,
    hazeGold: 0.25,
    sway: 2.2,
    rays: 1.3,
    bloom: 1.15,
    lamp: '#ffb257',
    flicker: 0.5,
    moon: env.portrait ? [-0.08, 0.86, 0.028, 1] : [-0.5, 0.8, 0.032, 1],
    nightLift: 0.3,
    saturation: 0.93,
  }),
  *paint(P, env) {
    const L = layout(env);
    yield* backdrop(P, env, L);
    yield* walls(P, env, L);
    const objects = [];
    const cz = CABIN_Z;
    objects.push({ z: cz + 0.01, draw: () => fence(P, L.CX - 0.13, L.CX + 0.12, (x) => gy(x, cz + 0.06), 0.37) });
    objects.push({ z: cz, draw: () => cabin(P, L, L.CX, gy(L.CX, CABIN_Z)) });
    const DX = L.port ? 0.02 : 0.27;
    objects.push({ z: 0.585, draw: () => deer(P, DX + 0.075, gy(DX + 0.075, 0.585), L.port ? 0.026 : 0.036, 0.25, true) });
    objects.push({ z: 0.56, draw: () => deer(P, DX, gy(DX, 0.56), L.port ? 0.036 : 0.052, 0.24) });
    for (const [bx, bz, br, sd] of [[-0.33, 0.93, 0.03, 1], [-0.27, 0.9, 0.022, 2], [L.TX + 0.24, 0.94, 0.035, 3], [-0.62, 0.62, 0.026, 4]]) {
      objects.push({ z: bz, draw: () => conifer(P, bx, gy(bx, bz), br * 3.2, { d: 0.3 + 0.12 * bz, w: 0.24, droop: 0.4, bare: 0.04, step: 0.008, lit: 0.9, detail: 0.6 }) });
    }
    for (const [bx, bz, br, sd] of [[-0.4, 0.5, 0.022, 11], [-0.12, 0.84, 0.016, 12], [0.62, 0.75, 0.02, 13]]) {
      objects.push({ z: bz, draw: () => shrub(P, bx, gy(bx, bz), br, 0.38 * bz, 980 + sd) });
    }
    objects.push({ z: 0.3, draw: () => boulder(P, 0.4, gy(0.4, 0.3), 0.02, 0.1) });
    objects.push({ z: 0.66, draw: () => boulder(P, -0.08, gy(-0.08, 0.66), 0.011, 0.26) });
    for (const lz of [0.62, 0.36, 0.1]) {
      const pa = pathAt(lz, L);
      const side = lz > 0.3 ? 1 : -1;
      const lx = pa.x + side * pa.w * 1.3;
      objects.push({ z: lz, draw: () => lantern(P, lx, gy(lx, lz), lerp(0.05, 0.022, lz / 0.7), 0.4 * lz) });
    }
    meadow(P, env, L, objects);
    mistBand(P, env, 0.33, 0.014, 0.6, 26, 950);
    yield;
    oakShade(P, env, L);
    yield;
    farBank(P, env, L);
    yield;
    yield* greatOak(P, env, L);
    swing(P, L);
    yield;
    framing(P, env, L);
    yield;
    lilies(P, env, L);
    yield* nearBank(P, env, L);
  },
  // Smoke from the chimney, the waterfall running, birds and a hawk by day, an owl by night, a
  // leaf now and then.
  animate(D, env, t, light) {
    const L = layout(env);
    const A = ANIM;
    // Chimney smoke: puffs rising, leaning with the breeze, spreading and thinning.
    const ch = chimney(L);
    for (let i = 0; i < 24; i++) {
      const f = (t * 0.04 + i / 24) % 1;
      const s = 0.014 + f * 0.055;
      A.smoke.a = 0.7 * Math.pow(1 - f, 1.4) * Math.min(1, f * 12);
      D.dab(ch.chx + f * f * 0.09 + Math.sin(t * 0.35 + i * 1.7) * 0.005 * f, ch.chy + f * 0.15, s, s * 0.8, f * 0.5, SPR.PUFF, A.smoke);
    }
    // The waterfall: bright streaks running down the thread.
    if (!L.port) {
      for (let i = 0; i < 10; i++) {
        const f = (t * 0.55 + i / 10) % 1;
        const y = lerp(0.452, 0.352, f);
        A.fall.a = 0.7 * Math.sin(f * PI);
        D.dab(FX + f * 0.002 + (i % 2) * 0.002, y, 0.003, 0.012, 0, SPR.STROKE, A.fall);
      }
    }
    if (light.day > 0.3) {
      const fade = clamp((light.day - 0.3) * 3);
      // Birds crossing far off.
      A.bird.a = fade;
      for (let i = 0; i < 4; i++) {
        const sp = 0.012 + i * 0.002;
        const x = (((t * sp + i * 0.37) % 1.4) - 0.7) * env.W * 1.2;
        const y = 0.6 + 0.035 * Math.sin(t * 0.21 + i * 2.1) + i * 0.025;
        const flap = Math.sin(t * 7 + i * 1.7) * 0.6;
        const s = 0.008;
        D.dab(x - s * 0.45, y, s * 0.28, s, 1.57 - 0.35 + flap * 0.5, SPR.LEAF, A.bird);
        D.dab(x + s * 0.45, y, s * 0.28, s, -1.57 + 0.35 - flap * 0.5, SPR.LEAF, A.bird);
      }
      // A hawk circling high over the valley on still wings.
      const ha = t * 0.11;
      const hx = (L.port ? 0 : -0.12) + Math.cos(ha) * 0.11;
      const hy = 0.83 + Math.sin(ha) * 0.025;
      const bank = Math.sin(ha) * 0.25;
      const hs = 0.016;
      A.hawk.a = fade;
      D.dab(hx - hs * 0.55, hy + bank * hs * 0.4, hs * 0.26, hs * 1.15, 1.57 - 0.12 + bank, SPR.LEAF, A.hawk);
      D.dab(hx + hs * 0.55, hy - bank * hs * 0.4, hs * 0.26, hs * 1.15, -1.57 + 0.12 + bank, SPR.LEAF, A.hawk);
      D.dab(hx, hy, hs * 0.2, hs * 0.55, bank * 0.5, SPR.DISC, A.hawk);
      // A leaf or two drifting down from the oak.
      for (let i = 0; i < 3; i++) {
        const f = (t * 0.03 + i * 0.37) % 1;
        const lx = L.TX + (L.port ? -0.12 : -0.3 + i * 0.18) + Math.sin(t * 0.9 + i * 2) * 0.03 + f * 0.05;
        const ly = lerp(0.72, WATER + 0.01, f);
        A.leaf.a = Math.min(1, (1 - f) * 6) * fade;
        D.dab(lx, ly, 0.006, 0.009, t * 2.1 + i, SPR.LEAF, A.leaf);
      }
    }
    // The owl, out from dusk: on the oak's low bough (on a phone, the birch).
    const on = clamp((0.45 - light.day) * 3);
    if (on > 0.01) {
      const ox = L.port ? env.x0 + 0.075 : L.TX + 0.19;
      const oy = L.port ? 0.6 : 0.437;
      const s = L.port ? 0.026 : 0.03;
      A.owl.a = on;
      A.owl2.a = on;
      A.owlEye.a = on;
      D.dab(ox, oy + s * 0.45, s * 0.62, s * 0.9, 0, SPR.DISC, A.owl);
      D.dab(ox + s * 0.02, oy + s * 0.36, s * 0.4, s * 0.55, 0, SPR.DISC, A.owl2);
      D.dab(ox, oy + s * 0.98, s * 0.56, s * 0.46, 0, SPR.DISC, A.owl);
      D.dab(ox - s * 0.2, oy + s * 1.2, s * 0.1, s * 0.22, 0.35, SPR.LEAF, A.owl);
      D.dab(ox + s * 0.2, oy + s * 1.2, s * 0.1, s * 0.22, -0.35, SPR.LEAF, A.owl);
      const blink = (t % 5.3) < 0.18 ? 0.15 : 1;
      for (const e of [-1, 1]) {
        D.dab(ox + e * s * 0.12, oy + s * 1.0, s * 0.15, s * 0.15 * blink, 0, SPR.DISC, A.owlEye);
        D.dab(ox + e * s * 0.12, oy + s * 1.0, s * 0.06, s * 0.06 * blink, 0, SPR.DISC, A.owlPupil);
      }
      D.dab(ox, oy + s * 0.9, s * 0.05, s * 0.08, PI, SPR.TRI, A.owlPupil);
      D.dab(ox - s * 0.1, oy - s * 0.02, s * 0.1, s * 0.06, 0, SPR.DISC, A.owlFoot);
      D.dab(ox + s * 0.1, oy - s * 0.02, s * 0.1, s * 0.06, 0, SPR.DISC, A.owlFoot);
    }
  },
};
