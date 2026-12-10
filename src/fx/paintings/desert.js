// Desert: amber dusk over red-rock mesas. A great old saguaro stands close on the right (rib by rib,
// spined, holed by woodpeckers, crowned with white blossoms) in a garden of desert plants: ocotillo,
// prickly pear, cholla, barrel and hedgehog cacti, brittlebush, bunchgrass and spring flowers, a
// faceted boulder with a basking lizard, pebbles, cracked mud and a coyote's tracks. Behind it the
// floor steps back through creosote, dunes and smaller saguaros, past a camp (tent, fire, someone
// sitting by it), a dry wash lined with trees and stands of distant saguaros, through layered dust,
// to mesas and buttes (fissured buttresses, a leaning tower, slumped blocks, varnish, alcoves,
// broken ledges, rubble aprons) and stepped plateaus on the horizon.
// Moving: long shadows that swing with the sun (softer ones under the moon), three balloons, a hawk
// circling by day, the lizard's push-ups; at night a crescent moon, the campfire, an elf owl's eyes,
// a coyote singing on the stone.

import { SPR, MODE, rgb, mixc, mul, lerp, clamp, smooth, n1, fbm1, fbm2, curve } from '../paint/kit.js';

const TAU = Math.PI * 2;
const HZ = 0.268; // the far desert floor meets the plateaus

/** Distance (haze) of the desert floor at height y: true perspective, flattened. */
const gd = (y) => (y >= HZ - 0.0005 ? 0.97 : Math.min(0.97, 1 - Math.exp(-(HZ / (HZ - y) - 1) / 10)));
/** Perspective scale of things standing on the floor at y (1 at the bottom edge). */
const gs = (y) => clamp((HZ - y) / HZ, 0.02, 1);
/** Size of things on the floor at y: a painter's perspective, shrinking faster than true. */
const sf = (y) => gs(y) * gs(y);

/** Cheap colour jitter: lightness l, warmth w (fractions). */
const jc = (c, l, w = 0) => [c[0] * (1 + l + w), c[1] * (1 + l), c[2] * (1 + l - w)];

/* ---------- palette (clear daylight) ---------- */

const ROCK = {
  cap: rgb('#7c4630'),
  capTop: rgb('#c98a5c'),
  cliffHi: rgb('#dc7a3e'),
  cliff: rgb('#c4582a'),
  cliffLo: rgb('#a84220'),
  alcove: rgb('#8e3d26'),
  varnish: rgb('#3b2219'),
  crack: rgb('#5c2a1c'),
  edge: rgb('#eaa874'),
  talus: rgb('#ae5a36'),
  talusLo: rgb('#c87e4e'),
  slope: ['#a2462c', '#bc5a34', '#7e3a2e', '#d8a070', '#ae4e32', '#70382e', '#c26a42', '#b49478', '#9a4a36'].map(rgb),
};
const SAND = { near: rgb('#c88d5c'), far: rgb('#dcae88'), red: rgb('#c27a4c'), pale: rgb('#e8c79c'), grit: rgb('#a87658'), dune: rgb('#e3a766') };
const CACTUS = { groove: rgb('#33482c'), flank: rgb('#5f7b45'), flank2: rgb('#7a9353'), crest: rgb('#a7b878'), old: rgb('#7d6c56'), oldDark: rgb('#54473a') };

/* ---------- custom brushes ---------- */

const S = {
  AREOLE: SPR.CUSTOM + 0,
  BLOSSOM: SPR.CUSTOM + 1,
  BUD: SPR.CUSTOM + 2,
  PAD: SPR.CUSTOM + 3,
  LIZARD: SPR.CUSTOM + 4,
  GRASS: SPR.CUSTOM + 5,
  SHRUB: SPR.CUSTOM + 6,
  SAGFAR: SPR.CUSTOM + 7,
  SAGFAR2: SPR.CUSTOM + 8,
  FIGURE: SPR.CUSTOM + 9,
  TUBE: SPR.CUSTOM + 10,
  COYOTE: SPR.CUSTOM + 11,
  CHEAD: SPR.CUSTOM + 12,
  HAWK: SPR.CUSTOM + 13,
  BALLOON: SPR.CUSTOM + 14,
  BAND: SPR.CUSTOM + 15,
  CRESCENT: SPR.CUSTOM + 16,
  FLAME: SPR.CUSTOM + 17,
  SHADOW: SPR.CUSTOM + 18,
};

// Helpers for drawing brushes.
function ell(g, x, y, rx, ry, rot = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, TAU);
  g.fill();
}
function saguaroShape(g, T, arms) {
  // A small saguaro: trunk and arms as round-ended strokes, ribs as light and dark lines.
  const col = (x0, y0, x1, y1, w) => {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  };
  g.lineCap = 'round';
  g.strokeStyle = T(0.5);
  col(0, -0.97, 0, 0.88, 0.2);
  for (const [y, side, out, up, w] of arms) {
    g.beginPath();
    g.lineWidth = w;
    g.moveTo(0, y);
    g.quadraticCurveTo(side * out, y - 0.04, side * out, y + 0.12);
    g.lineTo(side * out, y + up);
    g.stroke();
  }
  g.globalCompositeOperation = 'source-atop';
  for (let i = -3; i <= 3; i++) {
    g.fillStyle = T(i < 0 ? 0.36 : 0.66, 0.5);
    g.fillRect(i * 0.03 - 0.005, -1, 0.012, 2);
  }
  for (const [, side, out] of arms) {
    for (let i = -2; i <= 2; i++) {
      g.fillStyle = T(i * side < 0 ? 0.36 : 0.66, 0.45);
      g.fillRect(side * out + i * 0.03 - 0.005, -1, 0.012, 2);
    }
  }
  g.globalCompositeOperation = 'source-over';
}

const sprites = [
  // AREOLE: a felt cushion with spines radiating from it, a few long central ones hanging down.
  (g, T, R) => {
    g.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + (R() - 0.5) * 0.35;
      const l = 0.42 + R() * 0.45;
      g.strokeStyle = T(0.5 + R() * 0.3, 0.95);
      g.lineWidth = 0.03 + R() * 0.025;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * l, Math.sin(a) * l);
      g.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i - 1) * 0.55 + (R() - 0.5) * 0.3;
      const l = 0.78 + R() * 0.2;
      g.strokeStyle = T(0.42 + R() * 0.2, 1);
      g.lineWidth = 0.05;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * l, Math.sin(a) * l);
      g.stroke();
    }
    g.fillStyle = T(0.82);
    g.beginPath();
    g.ellipse(0, 0.02, 0.15, 0.12, 0, 0, TAU);
    g.fill();
  },
  // BLOSSOM: a saguaro flower from a little above: a scaly green tube, a waxy cup of petals with a
  // scalloped rim, the hollow of the cup (a yellow dab goes there: centre 0.68 of the way up).
  (g, T, R) => {
    g.fillStyle = T(0.4);
    g.beginPath();
    g.moveTo(-0.13, -0.97);
    g.quadraticCurveTo(-0.16, -0.45, -0.34, 0.02);
    g.lineTo(0.34, 0.02);
    g.quadraticCurveTo(0.16, -0.45, 0.13, -0.97);
    g.closePath();
    g.fill();
    g.strokeStyle = T(0.25, 0.6);
    g.lineWidth = 0.04;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(0, -0.85 + i * 0.22, 0.16 + i * 0.05, 0.4, Math.PI - 0.4);
      g.stroke();
    }
    // back petals, then the front ones, each a little different
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + pass * 0.35;
        const front = Math.sin(a) < 0;
        if (front !== (pass === 1)) continue;
        const px = Math.cos(a) * 0.62;
        const py = 0.38 + Math.sin(a) * 0.26;
        g.fillStyle = T(front ? 0.88 + R() * 0.08 : 0.7 + R() * 0.1);
        g.beginPath();
        g.ellipse(px, py, 0.3, 0.22, Math.cos(a) * 0.5, 0, TAU);
        g.fill();
        if (pass === 0) {
          // the hollow, drawn between the back and front petals
        }
      }
      if (pass === 0) {
        g.fillStyle = T(0.62);
        ell(g, 0, 0.42, 0.5, 0.2);
      }
    }
    g.strokeStyle = T(0.55, 0.5);
    g.lineWidth = 0.025;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.35;
      if (Math.sin(a) > 0) continue;
      g.beginPath();
      g.moveTo(Math.cos(a) * 0.3, 0.38 + Math.sin(a) * 0.12);
      g.lineTo(Math.cos(a) * 0.8, 0.38 + Math.sin(a) * 0.36);
      g.stroke();
    }
  },
  // BUD: a scaly flower bud.
  (g, T) => {
    g.fillStyle = T(0.45);
    g.beginPath();
    g.ellipse(0, -0.1, 0.42, 0.85, 0, 0, TAU);
    g.fill();
    g.strokeStyle = T(0.3, 0.7);
    g.lineWidth = 0.06;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(0, -0.75 + i * 0.35, 0.38, 0.3, Math.PI - 0.3);
      g.stroke();
    }
    g.fillStyle = T(0.85);
    g.beginPath();
    g.ellipse(0, 0.62, 0.22, 0.2, 0, 0, TAU);
    g.fill();
  },
  // PAD: a prickly-pear pad, face on: paler in the middle, a darker rim, areoles in a quincunx.
  (g, T) => {
    const path = () => {
      g.beginPath();
      g.moveTo(0, -0.97);
      g.bezierCurveTo(-0.5, -0.9, -0.86, 0.05, -0.66, 0.62);
      g.bezierCurveTo(-0.46, 0.98, 0.44, 0.99, 0.64, 0.64);
      g.bezierCurveTo(0.86, 0.08, 0.52, -0.9, 0, -0.97);
      g.closePath();
    };
    path();
    const gr = g.createRadialGradient(-0.12, 0.2, 0.05, 0, 0.05, 1.0);
    gr.addColorStop(0, T(0.64));
    gr.addColorStop(0.65, T(0.5));
    gr.addColorStop(1, T(0.3));
    g.fillStyle = gr;
    g.fill();
    g.save();
    path();
    g.clip();
    for (let r = -5; r <= 5; r++) {
      for (let c = -4; c <= 4; c++) {
        const x = c * 0.21 + (r % 2 ? 0.105 : 0);
        const y = r * 0.19 + 0.04;
        g.fillStyle = T(0.22, 0.75);
        ell(g, x, y, 0.05, 0.045);
        g.fillStyle = T(0.9, 0.95);
        ell(g, x - 0.008, y + 0.012, 0.026, 0.022);
      }
    }
    g.restore();
    path();
    g.strokeStyle = T(0.28, 0.7);
    g.lineWidth = 0.05;
    g.stroke();
  },
  // LIZARD: a collared lizard basking, side on, head to the right and raised.
  (g, T) => {
    g.fillStyle = T(0.5);
    g.beginPath();
    g.moveTo(-0.98, -0.02);
    g.quadraticCurveTo(-0.6, 0.02, -0.3, 0.08);
    g.quadraticCurveTo(0.05, 0.17, 0.33, 0.13);
    g.quadraticCurveTo(0.48, 0.2, 0.62, 0.2);
    g.quadraticCurveTo(0.8, 0.18, 0.86, 0.1);
    g.quadraticCurveTo(0.78, 0.04, 0.6, 0.04);
    g.quadraticCurveTo(0.42, -0.02, 0.3, -0.04);
    g.quadraticCurveTo(0.0, -0.08, -0.3, -0.03);
    g.quadraticCurveTo(-0.6, -0.02, -0.98, -0.02);
    g.fill();
    g.strokeStyle = T(0.42);
    g.lineCap = 'round';
    g.lineWidth = 0.05;
    for (const [x, dir] of [[0.22, 1], [0.12, -1], [-0.2, 1], [-0.3, -1]]) {
      g.beginPath();
      g.moveTo(x, -0.03);
      g.lineTo(x + dir * 0.06, -0.12);
      g.lineTo(x + dir * 0.1, -0.15);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = T(0.12, 0.9);
    g.fillRect(0.36, -0.1, 0.035, 0.4);
    g.fillRect(0.43, -0.1, 0.03, 0.4);
    g.fillStyle = T(0.82, 0.55);
    for (let i = 0; i < 22; i++) ell(g, -0.6 + i * 0.045, 0.06 + Math.sin(i * 2.3) * 0.04, 0.014, 0.012);
    g.fillStyle = T(0.75, 0.6);
    ell(g, 0.65, 0.16, 0.12, 0.05);
    g.fillStyle = T(0.08);
    ell(g, 0.72, 0.15, 0.018, 0.018);
    g.globalCompositeOperation = 'source-over';
  },
  // GRASS: a bunch of fine arching blades, a few seed heads.
  (g, T, R) => {
    g.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const a = (R() - 0.5) * 1.5;
      const l = 1.2 + R() * 0.75;
      const bend = a * 0.6 + (R() - 0.5) * 0.4;
      g.strokeStyle = T(0.38 + R() * 0.32, 0.9);
      g.lineWidth = 0.022 + R() * 0.018;
      g.beginPath();
      g.moveTo((R() - 0.5) * 0.15, -0.98);
      const ex = Math.sin(a) * l * 0.55 + bend * 0.4;
      const ey = -0.98 + Math.cos(a) * l * 0.95;
      g.quadraticCurveTo(Math.sin(a) * l * 0.2, -0.98 + l * 0.6, ex, ey);
      g.stroke();
      if (R() < 0.3) {
        g.fillStyle = T(0.72, 0.8);
        ell(g, ex, ey, 0.025, 0.07, -a);
      }
    }
  },
  // SHRUB: a creosote bush: twiggy, open, small leaves clustered toward the outside.
  (g, T, R) => {
    g.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const a = (i / 13 - 0.5) * 1.9 + (R() - 0.5) * 0.2;
      const l = 1.1 + R() * 0.6;
      g.strokeStyle = T(0.3 + R() * 0.1);
      g.lineWidth = 0.035;
      g.beginPath();
      g.moveTo(0, -0.97);
      g.quadraticCurveTo(Math.sin(a) * l * 0.25, -0.97 + l * 0.5, Math.sin(a) * l * 0.62, -0.97 + Math.cos(a) * l * 0.9);
      g.stroke();
    }
    for (let i = 0; i < 260; i++) {
      const a = R() * Math.PI;
      const r = 0.35 + Math.sqrt(R()) * 0.6;
      const x = Math.cos(a) * r * 0.95;
      const y = -0.55 + Math.sin(a) * r * 1.15;
      if (y < -0.85) continue;
      g.fillStyle = T(0.3 + R() * 0.45 + (y + 0.6) * 0.15, 0.85);
      ell(g, x, y, 0.035 + R() * 0.03, 0.025 + R() * 0.02, R() * 3);
    }
  },
  // SAGFAR, SAGFAR2: small distant saguaros.
  (g, T) => saguaroShape(g, T, [[-0.15, -1, 0.42, 0.62, 0.16], [0.08, 1, 0.36, 0.5, 0.15]]),
  (g, T) => saguaroShape(g, T, [[0.0, 1, 0.4, 0.55, 0.16]]),
  // FIGURE: someone sitting by the fire, knees up, a hat.
  (g, T) => {
    g.fillStyle = T(0.45);
    g.beginPath();
    g.moveTo(-0.32, -0.95);
    g.lineTo(0.55, -0.95);
    g.quadraticCurveTo(0.62, -0.55, 0.42, -0.35);
    g.lineTo(0.18, -0.5);
    g.quadraticCurveTo(0.05, -0.2, 0.08, 0.15);
    g.quadraticCurveTo(0.05, 0.42, -0.12, 0.45);
    g.quadraticCurveTo(-0.32, 0.4, -0.36, 0.05);
    g.quadraticCurveTo(-0.42, -0.5, -0.32, -0.95);
    g.fill();
    g.fillStyle = T(0.6);
    ell(g, -0.1, 0.6, 0.15, 0.17);
    g.fillStyle = T(0.3);
    ell(g, -0.1, 0.72, 0.3, 0.05);
    ell(g, -0.1, 0.8, 0.15, 0.1);
    g.fillStyle = T(0.62, 0.8);
    g.beginPath();
    g.moveTo(0.02, 0.1);
    g.quadraticCurveTo(0.32, -0.05, 0.45, -0.38);
    g.lineTo(0.38, -0.42);
    g.quadraticCurveTo(0.2, -0.12, -0.02, -0.02);
    g.fill();
  },
  // TUBE: a cluster of tubular flowers (ocotillo), pointing up.
  (g, T, R) => {
    for (let i = 0; i < 14; i++) {
      const x = (R() - 0.5) * 0.7;
      const y = -0.8 + R() * 1.4;
      const a = (R() - 0.5) * 0.9 + x * 0.6;
      g.save();
      g.translate(x, y);
      g.rotate(-a);
      g.fillStyle = T(0.4 + R() * 0.3);
      ell(g, 0, 0.12, 0.07, 0.2);
      g.fillStyle = T(0.8, 0.9);
      ell(g, 0, 0.3, 0.05, 0.04);
      g.restore();
    }
  },
  // COYOTE: sitting up on its haunches, side on, facing left; the head is CHEAD, on the neck.
  (g, T) => {
    g.lineJoin = 'round';
    // bushy tail along the ground behind
    g.fillStyle = T(0.4);
    g.beginPath();
    g.moveTo(0.35, -0.82);
    g.quadraticCurveTo(0.75, -0.95, 0.98, -0.78);
    g.quadraticCurveTo(0.9, -0.66, 0.6, -0.66);
    g.quadraticCurveTo(0.45, -0.66, 0.32, -0.62);
    g.fill();
    // haunch and back
    g.fillStyle = T(0.48);
    g.beginPath();
    g.moveTo(-0.16, -0.95);
    g.lineTo(0.5, -0.95);
    g.quadraticCurveTo(0.68, -0.6, 0.5, -0.25);
    g.quadraticCurveTo(0.36, 0.15, 0.06, 0.48);
    g.quadraticCurveTo(-0.08, 0.62, -0.2, 0.62);
    g.quadraticCurveTo(-0.36, 0.5, -0.36, 0.2);
    g.quadraticCurveTo(-0.38, -0.2, -0.28, -0.5);
    g.closePath();
    g.fill();
    // forelegs, straight down, paws
    g.strokeStyle = T(0.46);
    g.lineCap = 'round';
    g.lineWidth = 0.085;
    g.beginPath();
    g.moveTo(-0.3, -0.25);
    g.lineTo(-0.33, -0.93);
    g.moveTo(-0.17, -0.3);
    g.lineTo(-0.2, -0.93);
    g.stroke();
    g.fillStyle = T(0.4);
    ell(g, -0.37, -0.95, 0.08, 0.035);
    ell(g, -0.24, -0.95, 0.08, 0.035);
    // pale throat and chest, a darker saddle, the haunch's curve
    g.fillStyle = T(0.78, 0.85);
    ell(g, -0.28, 0.18, 0.09, 0.3, 0.15);
    g.fillStyle = T(0.3, 0.6);
    ell(g, 0.22, 0.1, 0.18, 0.32, -0.5);
    g.strokeStyle = T(0.3, 0.6);
    g.lineWidth = 0.04;
    g.beginPath();
    g.arc(0.25, -0.62, 0.3, 0.3, 2.4);
    g.stroke();
  },
  // CHEAD: head and neck, the neck at the bottom of the brush, the muzzle to the left.
  (g, T) => {
    g.fillStyle = T(0.48);
    g.beginPath();
    g.moveTo(-0.16, -0.95);
    g.quadraticCurveTo(-0.26, -0.4, -0.3, 0.0);
    g.quadraticCurveTo(-0.58, 0.06, -0.96, 0.12);
    g.quadraticCurveTo(-1.0, 0.2, -0.94, 0.26);
    g.quadraticCurveTo(-0.6, 0.34, -0.34, 0.46);
    g.lineTo(-0.2, 0.92);
    g.lineTo(-0.04, 0.52);
    g.lineTo(0.06, 0.56);
    g.lineTo(0.16, 0.88);
    g.lineTo(0.24, 0.4);
    g.quadraticCurveTo(0.34, 0.0, 0.26, -0.95);
    g.closePath();
    g.fill();
    g.fillStyle = T(0.8, 0.8);
    g.beginPath();
    g.moveTo(-0.92, 0.12);
    g.quadraticCurveTo(-0.5, 0.0, -0.22, -0.3);
    g.lineTo(-0.16, -0.95);
    g.lineTo(-0.3, -0.95);
    g.quadraticCurveTo(-0.3, -0.2, -0.5, 0.08);
    g.fill();
    g.fillStyle = T(0.25, 0.8);
    ell(g, -0.12, 0.66, 0.06, 0.15, 0.2);
    g.fillStyle = T(0.08);
    ell(g, -0.97, 0.2, 0.045, 0.04);
    ell(g, -0.36, 0.34, 0.04, 0.025, -0.3);
  },
  // HAWK: a red-tail soaring, seen from below: broad wings, fanned tail, pale body.
  (g, T) => {
    g.fillStyle = T(0.45);
    g.beginPath();
    g.moveTo(0, 0.42);
    g.quadraticCurveTo(-0.3, 0.3, -0.62, 0.22);
    g.lineTo(-0.98, 0.12);
    g.lineTo(-0.9, 0.04);
    g.lineTo(-0.96, -0.02);
    g.lineTo(-0.86, -0.06);
    g.quadraticCurveTo(-0.5, -0.06, -0.14, -0.14);
    g.lineTo(-0.2, -0.55);
    g.quadraticCurveTo(0, -0.66, 0.2, -0.55);
    g.lineTo(0.14, -0.14);
    g.quadraticCurveTo(0.5, -0.06, 0.86, -0.06);
    g.lineTo(0.96, -0.02);
    g.lineTo(0.9, 0.04);
    g.lineTo(0.98, 0.12);
    g.lineTo(0.62, 0.22);
    g.quadraticCurveTo(0.3, 0.3, 0, 0.42);
    g.fill();
    g.fillStyle = T(0.78, 0.8);
    ell(g, 0, 0.12, 0.1, 0.24);
    ell(g, -0.42, 0.08, 0.26, 0.06);
    ell(g, 0.42, 0.08, 0.26, 0.06);
    g.fillStyle = T(0.22, 0.8);
    ell(g, -0.3, 0.16, 0.12, 0.03, -0.2);
    ell(g, 0.3, 0.16, 0.12, 0.03, 0.2);
    g.fillStyle = T(0.6, 0.9);
    ell(g, 0, -0.45, 0.17, 0.1);
  },
  // BALLOON: the envelope with its gores, and the basket hanging under the mouth.
  (g, T) => {
    const env = () => {
      g.beginPath();
      g.moveTo(-0.16, -0.5);
      g.bezierCurveTo(-0.5, -0.2, -0.85, 0.2, -0.72, 0.6);
      g.bezierCurveTo(-0.55, 1.02, 0.55, 1.02, 0.72, 0.6);
      g.bezierCurveTo(0.85, 0.2, 0.5, -0.2, 0.16, -0.5);
      g.closePath();
    };
    env();
    const gr = g.createLinearGradient(-0.8, 0, 0.8, 0);
    gr.addColorStop(0, T(0.32));
    gr.addColorStop(0.4, T(0.62));
    gr.addColorStop(1, T(0.36));
    g.fillStyle = gr;
    g.fill();
    g.save();
    env();
    g.clip();
    g.strokeStyle = T(0.25, 0.5);
    g.lineWidth = 0.025;
    for (let i = -3; i <= 3; i++) {
      g.beginPath();
      g.moveTo(i * 0.03, -0.5);
      g.quadraticCurveTo(i * 0.3, 0.3, i * 0.16, 0.98);
      g.stroke();
    }
    g.restore();
    g.strokeStyle = T(0.35, 0.8);
    g.lineWidth = 0.02;
    for (const x of [-0.14, 0.14]) {
      g.beginPath();
      g.moveTo(x, -0.5);
      g.lineTo(x * 0.6, -0.78);
      g.stroke();
    }
    g.fillStyle = T(0.3);
    g.fillRect(-0.1, -0.92, 0.2, 0.15);
  },
  // BAND: every other gore of the same envelope (a second colour laid over the first).
  (g, T) => {
    g.save();
    g.beginPath();
    g.moveTo(-0.16, -0.5);
    g.bezierCurveTo(-0.5, -0.2, -0.85, 0.2, -0.72, 0.6);
    g.bezierCurveTo(-0.55, 1.02, 0.55, 1.02, 0.72, 0.6);
    g.bezierCurveTo(0.85, 0.2, 0.5, -0.2, 0.16, -0.5);
    g.closePath();
    g.clip();
    for (let i = -3; i <= 2; i += 2) {
      g.fillStyle = T(0.5 + i * 0.03);
      g.beginPath();
      g.moveTo(i * 0.03, -0.5);
      g.quadraticCurveTo(i * 0.3, 0.3, i * 0.16, 1.0);
      g.lineTo((i + 1) * 0.16, 1.0);
      g.quadraticCurveTo((i + 1) * 0.3, 0.3, (i + 1) * 0.03, -0.5);
      g.fill();
    }
    g.restore();
  },
  // CRESCENT: a young moon, lit on its lower right toward the sun that set; faint maria.
  (g, T, R) => {
    g.save();
    g.beginPath();
    g.arc(0, 0, 1, 0, TAU);
    g.clip();
    g.fillStyle = T(0.5);
    g.fillRect(-1, -1, 2, 2);
    for (let i = 0; i < 18; i++) {
      g.fillStyle = T(0.36, 0.35);
      ell(g, 0.2 + R() * 0.7, -0.6 + R() * 1.0, 0.06 + R() * 0.12, 0.05 + R() * 0.1);
    }
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = T(0, 1);
    g.beginPath();
    g.arc(-0.4, 0.3, 1.0, 0, TAU);
    g.fill();
    g.globalCompositeOperation = 'source-over';
    g.restore();
  },
  // SHADOW: a cast shadow lying on the ground, densest at its foot, thinning to its tip.
  (g, T) => {
    for (let i = 0; i < 6; i++) {
      const k = 1 - i * 0.14;
      const gr = g.createLinearGradient(0, -1, 0, 1);
      gr.addColorStop(0, T(0.5, 0.24));
      gr.addColorStop(0.45, T(0.5, 0.16));
      gr.addColorStop(1, T(0.5, 0));
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(-0.5 * k, -0.97);
      g.quadraticCurveTo(-0.62 * k, 0.2, -0.22 * k, 0.97);
      g.lineTo(0.22 * k, 0.97);
      g.quadraticCurveTo(0.62 * k, 0.2, 0.5 * k, -0.97);
      g.closePath();
      g.fill();
    }
  },
  // FLAME: a licking flame, base at the bottom.
  (g, T) => {
    const gr = g.createLinearGradient(0, -1, 0, 1);
    gr.addColorStop(0, T(0.85));
    gr.addColorStop(0.5, T(0.6));
    gr.addColorStop(1, T(0.3, 0.2));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(-0.45, -0.85);
    g.quadraticCurveTo(-0.6, -0.2, -0.15, 0.3);
    g.quadraticCurveTo(0.05, 0.6, -0.05, 0.98);
    g.quadraticCurveTo(0.4, 0.5, 0.35, 0.0);
    g.quadraticCurveTo(0.55, -0.4, 0.45, -0.85);
    g.quadraticCurveTo(0, -1.0, -0.45, -0.85);
    g.fill();
  },
];

/* ---------- the far plateaus ---------- */

function farRange(P, env, k, o) {
  const L = o.levels;
  const h = (x) => {
    const v = fbm1(x * o.f + k * 13.7, 3) * 1.15 - 0.1;
    const q = clamp(v) * L;
    const i = Math.floor(q);
    const f = q - i;
    return HZ + o.lift + o.amp * ((i + smooth(0.82, 0.97, f)) / L) + 0.0012 * (n1(x * 140 + k) - 0.5);
  };
  P.ridge(h, HZ - 0.004, { cb: o.cb, ct: o.ct, yb: HZ, yt: HZ + o.lift + o.amp, d: o.d, lit: 1, slope: 0.8 });
  // Strata: pale and dark bands across the faces, a lit lip along each top.
  P.mode(MODE.GLAZE);
  P.seed(500 + k);
  for (let b = 0; b < 7; b++) {
    const y = HZ + o.lift * 0.5 + (b / 7) * (o.amp + o.lift) + P.r(-0.002, 0.002);
    const c = b % 2 ? o.band : o.dark;
    for (let x = env.x0 - 0.05; x < env.x1 + 0.05; x += 0.05) P.rect(x, y, x + 0.052, y + P.r(0.0015, 0.004), { c, a: P.r(0.25, 0.45) });
  }
  P.mode(MODE.PAINT);
  const st = { c: o.lip, d: o.d - 0.02, lit: 1, ny: 0.9, a: 0.7 };
  for (let x = env.x0 - 0.02; x < env.x1 + 0.02; x += 0.004) {
    const y = h(x);
    if (Math.abs(h(x + 0.004) - y) < 0.002) P.rect(x, y - 0.0015, x + 0.0042, y, st);
  }
}

/* ---------- the desert floor ---------- */

function floorCol(x, y) {
  const s = gs(y);
  const Z = HZ / Math.max(HZ - y, 0.003);
  const X = x * Z;
  const p = fbm2(X * 1.3 + 3.1, Z * 1.9, 3);
  const q = fbm2(X * 4.3 + 11, Z * 5.1 + 2, 2);
  let c = mixc(SAND.far, SAND.near, Math.pow(s, 0.7));
  if (p > 0.56) c = mixc(c, SAND.red, Math.min(1, (p - 0.56) * 2.4));
  else if (p < 0.42) c = mixc(c, SAND.pale, Math.min(1, (0.42 - p) * 2.2));
  if (q > 0.62) c = mixc(c, SAND.grit, Math.min(0.8, (q - 0.62) * 2));
  return c;
}

function floor(P, env) {
  const xa = env.x0 - 0.05;
  const xb = env.x1 + 0.05;
  const n = 110;
  for (let i = 0; i < n; i++) {
    const y0 = (HZ * i) / n;
    const y1 = (HZ * (i + 1)) / n + 0.0008;
    const c0 = mixc(SAND.far, SAND.near, Math.pow(gs(y0), 0.7));
    const c1 = mixc(SAND.far, SAND.near, Math.pow(gs(y1), 0.7));
    P.rect(xa, y0, xb, y1, { c: c0, c2: c1, d: gd((y0 + y1) / 2), lit: 1, ny: 0.6, aa: false });
  }
}

function floorTexture(P, env) {
  P.seed(201);
  const st = { lit: 1, ny: 0.6, tone: 1 };
  const far = [SPR.HATCH, SPR.SPECK, SPR.DRY];
  const near = [SPR.SPECK2, SPR.DAB2, SPR.DRY, SPR.HATCH, SPR.SPECK];
  let y = HZ - 0.0008;
  while (y > -0.01) {
    const s = gs(y);
    const sz = lerp(0.0024, 0.017, s);
    st.d = gd(y);
    const xa = env.x0 - 0.03;
    const xb = env.x1 + 0.03;
    const bucket = Math.max(sz * 2.5, 0.005);
    let bx = -9;
    let bc = null;
    for (let x = xa + P.rnd() * sz; x < xb; x += sz * P.r(0.6, 1.1)) {
      const yy = y + (P.rnd() - 0.5) * sz * 0.3;
      if (x - bx > bucket) {
        bx = x;
        bc = floorCol(x, y);
      }
      const c = jc(bc, (P.rnd() - 0.5) * 0.12, (P.rnd() - 0.5) * 0.05);
      st.c = c;
      st.c2 = jc(c, 0.06);
      st.nx = (P.rnd() - 0.5) * 0.5;
      st.a = P.r(0.5, 0.9);
      const spr = s < 0.35 ? far[(P.rnd() * 3) | 0] : near[(P.rnd() * 5) | 0];
      P.dab(x, yy, sz * P.r(1.2, 2.2), sz * P.r(0.35, 0.6), (P.rnd() - 0.5) * 0.15 + Math.PI / 2 * (spr === SPR.DRY ? 1 : 0), spr, st);
    }
    y -= sz * 0.32;
  }
}

/* ---------- mesas and buttes ---------- */

// A mesa or butte. Its cliff is a row of buttresses ("units"), each with its own top, rounded
// shoulders and a front plane; deep fissures between some of them notch the skyline and show their
// dark interior and one lit side wall. At the ends a unit may stand apart as a leaning tower or have
// slumped. Below the cliff: a short band of broken ledges, then an apron of rubble and boulders.
// m: { xa, xb (cliff), top, base, capU (cliff height / total), apronU, lw, rw (apron reach left and
// right), endR, endL (width of a visible end face), s (dab size), seed, d, alcoves, tower, slump }
function mesa(P, env, m) {
  P.seed(m.seed);
  const ks = m.seed * 7.31;
  const H = m.top - m.base;
  const hs = H / 0.27;
  const d = m.d;
  const px = P.px;
  const capH = H * m.capU;
  const capB0 = m.top - capH;
  const apronTop0 = m.base + (capB0 - m.base) * (m.apronU || 0.62);
  // Which side walls face us: right-facing ones for a mesa left of centre, left-facing for one right.
  const vis = m.xa + m.xb < 0 ? 1 : -1;

  // --- the buttresses
  const units = [];
  for (let x = m.xa; x < m.xb - 0.006; ) {
    let w = P.r(0.022, 0.055) * hs;
    if (m.xb - (x + w) < 0.014 * hs) w = m.xb - x;
    units.push({ x0: x, x1: Math.min(m.xb, x + w), dt: P.r(-0.005, 0.003) * hs, tilt: P.r(-0.06, 0.06), tw: P.r(-0.22, 0.22), dk: P.r(-0.09, 0.06), rec: P.rnd() < 0.22, fw: P.rnd() < 0.6 ? P.r(0.0015, 0.0045) * hs : 0, fd: P.r(0.35, 1), foot: P.r(-0.01, 0.008) * hs, lean: 0, kind: 0 });
    x += w;
  }
  const last = units.length - 1;
  if (m.tower) {
    // A narrow tower split off at one end by a deep cleft, a little lower, leaning out.
    const [side, wt, dt, lean] = m.tower;
    const i = side > 0 ? last : 0;
    const u = units[i];
    if (side > 0) u.x0 = Math.max(u.x0, u.x1 - wt);
    else u.x1 = Math.min(u.x1, u.x0 + wt);
    u.dt = dt;
    u.lean = lean;
    u.kind = 1;
    const nb = side > 0 ? units[i - 1] : units[i + 1];
    if (side > 0) nb.x1 = u.x0;
    else nb.x0 = u.x1;
    (side > 0 ? nb : u).fw = 0.006 * hs;
    (side > 0 ? nb : u).fd = 1;
  }
  if (m.slump) {
    // A block that has dropped and rotated outward at the other end.
    const [side, dt, tilt] = m.slump;
    const i = side > 0 ? last : 0;
    const u = units[i];
    u.dt = dt;
    u.tilt = tilt;
    u.kind = 2;
    (side > 0 ? units[i - 1] : u).fw = 0.004 * hs;
    (side > 0 ? units[i - 1] : u).fd = 1;
  }
  const unitIx = (x) => {
    let lo = 0;
    let hi = last;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (x < units[mid].x1) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };
  const unitAt = (x) => units[unitIx(x)];
  const shift = (u, y) => u.lean * (y - capB0);
  // Each unit's top: tilted a little, with rounded shoulders.
  const topU = (u, x) => {
    const r = 0.005 * hs;
    const e = Math.min(x - u.x0, u.x1 - x);
    const round = e < r ? r - Math.sqrt(Math.max(0, r * r - (r - e) * (r - e))) : 0;
    return m.top + u.dt + u.tilt * (x - (u.x0 + u.x1) / 2) - round * 1.2 + 0.0012 * (n1(x * 160 + ks) - 0.5);
  };
  const capB = (x) => capB0 + unitAt(x).foot + 0.003 * (n1(x * 50 + ks) - 0.5);
  const apronTop = (x) => apronTop0 + 0.012 * hs * (fbm1(x * 18 + ks, 2) - 0.5);
  // Fissures: the gap at a unit's right edge (its fw), reaching fd of the way down the cliff.
  const gapAt = (x, y) => {
    const j = unitIx(x);
    for (let i = Math.max(0, j - 1); i <= Math.min(last, j + 1); i++) {
      const u = units[i];
      if (!u.fw || i === last) continue;
      const gx = u.x1 + shift(u, y);
      if (Math.abs(x - gx) < u.fw * 0.5 && y > m.top - u.fd * capH) return u;
    }
    return null;
  };
  const W0 = m.lw;
  const W1 = m.rw;
  const cone = (dx, W) => {
    const t = dx / W;
    if (t >= 1) return -1;
    return m.base + (capB0 - 0.004 * hs - m.base) * Math.pow(1 - t, 2.1) + 0.003 * hs * (n1(dx * 120 + ks) - 0.5) * (1 - t);
  };
  // The skyline: buttress tops (notched where a full fissure reaches the top), end cones beyond.
  const silExact = (x) => {
    if (x >= m.xa && x <= m.xb) {
      const u = unitAt(x);
      let y = topU(u, x - shift(u, m.top));
      const g = gapAt(x, m.top - 0.001);
      if (g && g.fd > 0.8) y = Math.min(y, m.top + Math.min(g.dt, units[units.indexOf(g) + 1].dt) - 0.012 * hs * g.fd);
      return y;
    }
    if (x > m.xb) {
      const u = units[last];
      const tx = m.xb + shift(u, m.top);
      if (u.lean > 0 && x < tx) return topU(u, x - shift(u, m.top));
      return cone(x - m.xb, W1);
    }
    return cone(m.xa - x, W0);
  };
  const xL = m.xa - W0;
  const xR = m.xb + W1 + 0.02;
  const xc = (m.xa + m.xb) / 2;
  // The skyline, tabulated once (it is asked for at every dab).
  const tStep = px * 0.75;
  const tN = Math.ceil((xR - xL) / tStep) + 2;
  const silT = new Float32Array(tN);
  for (let i = 0; i < tN; i++) silT[i] = silExact(xL + i * tStep);
  const sil = (x) => {
    const k = (x - xL) / tStep;
    if (k <= 0 || k >= tN - 1) return silExact(x);
    const i = k | 0;
    const a = silT[i];
    const b = silT[i + 1];
    if (a < 0 || b < 0) return Math.min(a, b);
    return a + (b - a) * (k - i);
  };

  // 1. The mass, then the dark rock seen down the fissures.
  P.ridge(sil, m.base - 0.003, { cb: ROCK.talusLo, ct: ROCK.cliff, yb: m.base, yt: m.top, d, lit: 1, slope: 0 });
  const s = m.s;
  for (let i = 0; i < last; i++) {
    const u = units[i];
    if (!u.fw) continue;
    const y0 = m.top - u.fd * capH;
    for (let y = y0; y < m.top + 0.02; y += s * 0.5) {
      const gx = u.x1 + shift(u, y);
      if (y > sil(gx) - 0.0005) break;
      const t = (y - y0) / (m.top - y0);
      P.rect(gx - u.fw * 0.5, y, gx + u.fw * 0.5, y + s * 0.55, { c: jc(ROCK.alcove, -0.25 + 0.1 * (1 - t)), c2: jc(ROCK.alcove, -0.3), d, lit: 0.06 + 0.12 * (1 - t), ny: -0.2, aa: false });
    }
  }

  // 2. The faces, dab by dab, in rows.
  const st = { d, tone: 1 };
  for (let y = m.base + s * 0.15; y < m.top + 0.02; y += s * 0.38) {
    for (let x = xL + P.rnd() * s * 0.5; x < xR; x += s * P.r(0.45, 0.75)) {
      const yy = y + (P.rnd() - 0.5) * s * 0.3;
      const top = sil(x);
      if (top < 0 || yy > top - s * 0.25) continue;
      const cb = x >= m.xa && x <= m.xb ? capB(x) : 9;
      let c;
      let nx = 0;
      let ny = 0;
      let lit = 1;
      let spr;
      let w;
      let h;
      let rot = 0;
      if (yy > cb) {
        if (gapAt(x, yy)) continue;
        const u = unitAt(x - shift(unitAt(x), yy));
        const ux = x - shift(u, yy);
        const uw = u.x1 - u.x0;
        const f = clamp(((ux - u.x0) / uw) * 2 - 1, -1, 1);
        const t = (yy - cb) / Math.max(m.top - cb, 1e-4);
        // Pale near the rim, deeper toward the foot; faint bedding; each buttress its own tone.
        c = mixc(ROCK.cliffLo, ROCK.cliffHi, t * t);
        c = jc(c, u.dk + (n1(yy * 260 + ks + u.x0 * 9) - 0.5) * 0.14 + (P.rnd() - 0.5) * 0.08, (P.rnd() - 0.5) * 0.05);
        if (topU(u, ux) - yy < 0.004 * hs) c = jc(ROCK.cap, (P.rnd() - 0.5) * 0.2);
        // Planes: a flat front, rounded shoulders, and on one side a wall turned toward us.
        nx = u.tw + 0.55 * Math.sign(f) * Math.pow(Math.abs(f), 4);
        const sideW = 0.22;
        if (vis > 0 ? f > 1 - sideW * 2 : f < -1 + sideW * 2) nx = 0.75 * vis + 0.1 * u.tw;
        if (u.rec) {
          lit = 0.5;
          c = jc(c, -0.1);
        }
        const xr = m.xb + shift(units[last], yy);
        if (xr - x < m.endR) nx = 0.78;
        else if (x - m.xa < m.endL) nx = -0.78;
        // The shade under the rim and in the angle at the cliff's foot.
        const tu = topU(u, ux);
        if (tu - yy > 0.004 * hs && tu - yy < 0.009 * hs) lit = Math.min(lit, 0.45);
        if (yy - cb < 0.005 * hs) lit = Math.min(lit, 0.55);
        spr = P.rnd() < 0.35 ? SPR.KNIFE : P.rnd() < 0.5 ? SPR.DAB2 : SPR.DRY;
        w = s * P.r(0.7, 1.2);
        h = s * P.r(0.8, 1.4);
        rot = spr === SPR.KNIFE ? Math.PI / 2 + P.r(-0.15, 0.15) : P.r(-0.1, 0.1);
      } else if (yy > apronTop(x)) {
        // Broken ledges of harder rock in softer shale: banded, but wavy and interrupted.
        const band = (yy - apronTop0) / (capB0 - apronTop0) + 0.45 * (fbm1(x * 14 + ks, 3) - 0.5);
        const bi = Math.floor(band * 5 + 10) % 5;
        c = mixc(jc(ROCK.slope[[0, 1, 2, 4, 6][bi]], (P.rnd() - 0.5) * 0.16, (P.rnd() - 0.5) * 0.05), ROCK.talus, 0.25);
        const rl = (fbm1(x * 180 / hs + ks, 3) - 0.5) * 2;
        nx = rl * 0.35 + (P.rnd() - 0.5) * 0.25 + clamp((x - xc) / ((xR - xL) * 0.5), -1, 1) * 0.35;
        ny = 0.3;
        c = jc(c, rl * 0.06);
        spr = P.rnd() < 0.5 ? SPR.KNIFE : SPR.DAB2;
        w = s * P.r(0.8, 1.3);
        h = s * P.r(0.5, 0.9);
        rot = P.r(-0.4, 0.4);
      } else {
        // The apron: rubble, darker between the stones.
        const t = (yy - m.base) / Math.max(apronTop(x) - m.base, 1e-4);
        c = mixc(ROCK.talusLo, ROCK.talus, t);
        c = jc(c, (P.rnd() - 0.5) * 0.24, (P.rnd() - 0.5) * 0.06);
        ny = 0.5;
        nx = clamp((x - xc) / ((xR - xL) * 0.5), -1, 1) * 0.6 + (P.rnd() - 0.5) * 0.4;
        spr = P.rnd() < 0.5 ? SPR.ROCK : SPR.ROCK2;
        w = s * P.r(0.8, 1.6) * (1.7 - t * 0.9);
        h = w * P.r(0.55, 0.8);
        rot = P.r(-0.4, 0.4);
        if (P.rnd() < 0.3) {
          lit = 0.35;
          c = jc(c, -0.25);
        }
      }
      st.c = c;
      st.c2 = jc(c, 0.06);
      st.nx = nx;
      st.ny = ny;
      st.lit = lit;
      st.a = P.r(0.65, 0.95);
      P.dab(x, yy, w, h, rot, spr, st);
    }
  }

  // 3. Bedding: faint cross-bedded lines running across the buttresses.
  for (let k = 0; k < 7; k++) {
    const by = capB0 + capH * P.r(0.12, 0.85);
    const amp = P.r(0.002, 0.006) * hs;
    const fr = P.r(30, 80);
    for (let x = m.xa; x < m.xb; x += 0.004) {
      const y = by + amp * Math.sin(x * fr + k) + 0.004 * hs * (x - m.xa) * P.r(-0.2, 0.2);
      if (gapAt(x, y) || y > sil(x) - 0.004) continue;
      if (P.rnd() < 0.25) continue;
      P.line(x, y, x + 0.0042, y + amp * 0.1, px * 1.1, { c: jc(ROCK.cliffLo, -0.2), d, lit: 0.8, a: 0.35 });
    }
  }

  // 4. Desert varnish: dark streaks hanging from the rim, thickest below the notches.
  P.mode(MODE.GLAZE);
  const vn = Math.round((m.xb - m.xa) * 380);
  for (let i = 0; i < vn; i++) {
    let x = P.r(m.xa, m.xb);
    const g = units.find((u) => u.fw && u.fd > 0.8 && Math.abs(x - u.x1) < 0.012 * hs);
    if (!g && fbm1(x * 30 + ks, 2) < 0.5) continue;
    const y = sil(x) - 0.004 * hs;
    const L = capH * P.r(0.15, g ? 0.95 : 0.7);
    const wd = P.r(0.0012, 0.004) * hs;
    const a0 = P.r(0.22, 0.45);
    for (let f = 0; f < 1; f += 0.1) {
      P.dab(x + Math.sin(f * 7 + i) * 0.0006, y - L * f, wd * (1 - f * 0.5), L * 0.16, 0, SPR.DRY, { c: ROCK.varnish, a: a0 * (1 - f * 0.9) });
    }
  }
  // A bleached zone high on the cliff, a damp darker line at its foot.
  for (let x = m.xa; x < m.xb; x += 0.02) {
    P.soft(x + 0.01, m.top - capH * 0.18, 0.016, capH * 0.08, { c: '#eab27e', a: 0.15 });
    P.soft(x + 0.01, capB0 + 0.004, 0.016, 0.004, { c: '#4e2418', a: 0.3 });
  }
  P.mode(MODE.PAINT);

  // 5. Fissure walls: the wall turned toward us catches the light in a bright sliver.
  for (let i = 0; i < last; i++) {
    const u = units[i];
    if (!u.fw) continue;
    const y0 = m.top - u.fd * capH;
    for (let y = y0; y < m.top + 0.02; y += 0.003) {
      const gx = u.x1 + shift(u, y) - vis * u.fw * 0.5;
      if (y > sil(gx) - 0.002) break;
      P.line(gx, y, gx, y + 0.0032, px * 1.6, { c: jc(ROCK.cliffHi, 0.05), d, lit: 1, nx: 0.8 * vis, a: 0.7 });
    }
  }

  // 6. Cracks: a few hairlines down the buttresses.
  for (const u of units) {
    const n = 1 + ((P.rnd() * 3) | 0);
    for (let k = 0; k < n; k++) {
      let x = P.r(u.x0 + 0.003, u.x1 - 0.003);
      let y = topU(u, x) - 0.002;
      const yEnd = capB0 + capH * P.r(0.1, 0.7);
      while (y > yEnd) {
        const y2 = y - P.r(0.004, 0.009);
        const x2 = x + P.r(-0.001, 0.001);
        P.line(x, y, x2, y2, px * P.r(1, 1.6), { c: ROCK.crack, d, lit: 0.4, a: 0.65 });
        x = x2;
        y = y2;
      }
    }
  }

  // 7. Spall scars: paler fresh rock where a slab broke away, its broken edge in shade.
  const ns = Math.round((m.xb - m.xa) * 18);
  for (let i = 0; i < ns; i++) {
    const sx = P.r(m.xa + 0.01, m.xb - 0.01);
    const sy = capB0 + capH * P.r(0.15, 0.75);
    if (gapAt(sx, sy)) continue;
    const sw = P.r(0.008, 0.02) * hs;
    const sh = P.r(0.012, 0.03) * hs;
    for (let k = 0; k < 12; k++) {
      const u = P.r(-0.5, 0.5);
      const v = P.r(-0.5, 0.5);
      if (u * u + v * v > 0.25) continue;
      P.dab(sx + u * sw, sy + v * sh, sw * P.r(0.3, 0.5), sh * P.r(0.2, 0.4), 0, SPR.KNIFE, { c: jc(ROCK.cliffHi, P.r(0, 0.12), 0.03), d, lit: 1, nx: P.r(-0.2, 0.2), a: 0.5 });
    }
    let qx = sx - sw * 0.5;
    let qy = sy;
    for (let k = 1; k <= 5; k++) {
      const nx = sx - sw * 0.5 + (k / 5) * sw;
      const ny = sy + sh * (0.3 + P.r(-0.15, 0.2)) * Math.sin((k / 5) * Math.PI);
      P.line(qx, qy, nx, ny, px * P.r(1.2, 2), { c: ROCK.crack, d, lit: 0.3, a: 0.5 });
      qx = nx;
      qy = ny;
    }
  }

  // 8. Ledges: short runs of harder rock, each a lit lip over its own shadow, at wandering heights.
  for (let k = 0; k < 9; k++) {
    const by = lerp(apronTop0, capB0, P.r(0.15, 0.95));
    let x = P.r(xL + 0.02, xR - 0.06);
    const run = P.r(0.02, 0.09) * hs;
    const xe = x + run;
    while (x < xe) {
      const x2 = x + P.r(0.003, 0.008);
      const y = by + 0.004 * hs * (n1(x * 60 + k * 3) - 0.5);
      const y2 = by + 0.004 * hs * (n1(x2 * 60 + k * 3) - 0.5);
      if (y < sil(x) - 0.003 && y > apronTop(x) - 0.004 && !(x > m.xa && x < m.xb && y > capB(x))) {
        P.line(x, y, x2, y2, px * P.r(1.4, 2.4), { c: jc(ROCK.edge, P.r(-0.15, 0.05)), d, lit: 1, ny: 0.85, a: 0.75 });
        P.mode(MODE.LIGHT);
        P.line(x, y - 0.0018, x2, y2 - 0.0018, P.r(0.002, 0.0035), { lit: 0.2, a: 0.8 });
        P.mode(MODE.PAINT);
      }
      x = x2;
    }
  }

  // 9. Alcoves: hollows with dark interiors under a lit brow, wider than tall, ragged at the edge.
  for (const al of m.alcoves || []) {
    const [ax, ayU, aw, ahU] = al;
    const ay = capB0 + capH * ayU;
    const ah = capH * ahU;
    const pts = [];
    for (let k = 0; k <= 20; k++) {
      const a = (k / 20) * Math.PI;
      const r = 1 + 0.12 * (n1(k * 1.7 + ax * 40) - 0.5);
      pts.push([ax + Math.cos(a) * aw * 0.5 * r, ay + Math.pow(Math.sin(a), 1.4) * ah * r]);
    }
    for (let k = 1; k < 6; k++) pts.push([ax - aw * 0.5 + (k / 6) * aw, ay - ah * 0.06 * Math.sin((k / 6) * Math.PI) + ah * 0.04 * (n1(k * 3.1) - 0.5)]);
    // Shade, not paint: the cliff's own texture stays. Deep and crisp under the brow, fading to
    // the reflected light on the floor of the hollow.
    for (let k = 0; k < 12; k++) {
      const cut = clipHalf(pts, ax, ay + ah * (0.92 - k * 0.075), 0, -1);
      if (cut.length < 3) continue;
      P.mode(MODE.GLAZE);
      P.poly(cut, { c: ROCK.alcove, a: 0.1 });
      P.mode(MODE.LIGHT);
      P.poly(cut, { lit: 0.08, a: 0.17 });
    }
    P.mode(MODE.PAINT);
    // the brow, lit; a sill with rubble; streaks running down from it
    for (let k = 3; k < 18; k++) {
      const [x0, y0] = pts[k];
      const [x1, y1] = pts[k + 1];
      P.line(x0, y0 + px * 1.5, x1, y1 + px * 1.5, px * 2.2, { c: ROCK.edge, d, lit: 1, ny: 0.8, nx: (x0 - ax) / aw, a: 0.6 }, SPR.DRY);
    }
    for (let k = 0; k < 8; k++) P.dab(ax + P.r(-0.42, 0.42) * aw, ay + px * 2, aw * P.r(0.04, 0.09), aw * 0.035, 0, SPR.ROCK, { c: jc(ROCK.cliff, P.r(-0.1, 0.1)), d, lit: 1, ny: 0.5, tone: 1 });
    P.mode(MODE.GLAZE);
    for (let k = 0; k < 8; k++) P.dab(ax + P.r(-0.45, 0.45) * aw, ay - ah * 0.4, px * P.r(2, 5), ah * P.r(0.5, 0.9), 0, SPR.DRY, { c: ROCK.varnish, a: 0.3 });
    P.mode(MODE.PAINT);
  }

  // 10. Gullies cut down the apron, a fan of debris at the foot of each.
  const gn = Math.round((xR - xL) * 10);
  for (let i = 0; i < gn; i++) {
    let x = P.r(xL + 0.03, xR - 0.03);
    let y = Math.min(apronTop(x), sil(x) - 0.004);
    const wd = P.r(0.0015, 0.003) * hs;
    const dir = clamp((x - xc) / ((xR - xL) * 0.5), -1, 1) * 0.5;
    P.mode(MODE.LIGHT);
    while (y > m.base + 0.006) {
      const y2 = y - 0.003;
      x += dir * 0.002 + 0.0012 * (n1(y * 150 + i * 7) - 0.5);
      if (y2 < sil(x) - 0.002) P.soft(x, y2, wd, 0.003, { lit: 0.35, a: 0.5 });
      y = y2;
    }
    P.mode(MODE.PAINT);
    for (let k = 0; k < 10; k++) {
      const a = P.r(-1, 1);
      const l = P.r(0.004, 0.016) * hs;
      P.dab(x + Math.sin(a) * l * 0.5, y - l * 0.2, l * 0.4, l * 0.12, a * 0.3, SPR.SPECK2, { c: jc(ROCK.talusLo, P.r(0, 0.15)), d, lit: 1, ny: 0.6, a: 0.5 });
    }
  }

  // 11. Boulders on the apron, bigger toward its foot where they rolled, each with a shadow.
  const bn = Math.round((xR - xL) * 75 * (m.blocks || 1));
  for (let i = 0; i < bn; i++) {
    const t = Math.pow(P.rnd(), 0.7);
    const x = P.r(xL + 0.006, xR - 0.006);
    const y = lerp(apronTop(x) - 0.002, m.base + 0.003, t);
    if (y > sil(x) - 0.004) continue;
    const sz = P.r(0.0025, 0.008) * hs * (0.6 + t * 0.9) * (P.rnd() < 0.08 ? 2.2 : 1);
    P.mode(MODE.LIGHT);
    P.soft(x + sz * 0.25, y - sz * 0.4, sz * 1.1, sz * 0.35, { lit: 0.15, a: 0.85 });
    P.mode(MODE.PAINT);
    const c = jc(mixc(ROCK.cliff, ROCK.talus, P.rnd()), P.r(-0.12, 0.12));
    P.dab(x, y, sz, sz * P.r(0.6, 0.85), P.r(-0.3, 0.3), P.rnd() < 0.5 ? SPR.ROCK : SPR.ROCK2, { c, c2: jc(c, 0.18), d, lit: 1, ny: 0.4, nx: P.r(-0.4, 0.4), tone: 1 });
  }
  // and a few dark shrubs clinging to it
  for (let i = 0; i < (xR - xL) * 30; i++) {
    const x = P.r(xL, xR);
    const y = P.r(m.base + 0.003, apronTop(x) - 0.004);
    if (y > sil(x) - 0.004) continue;
    const sz = P.r(0.002, 0.004) * hs;
    P.dab(x, y + sz * 0.3, sz * 1.3, sz, 0, SPR.SPECK2, { c: jc(CREO.dark, P.r(-0.1, 0.1)), d, lit: 0.8, ny: 0.4, tr: 0.2 });
  }

  // 12. The rim: a lit edge along the skyline, facing out, for the low sun (and the moon) to catch.
  for (let x = xL + 0.002; x < xR - 0.002; x += 0.0022) {
    const y = sil(x);
    if (y < 0) continue;
    const sl = (sil(x + 0.002) - sil(x - 0.002)) / 0.004;
    if (Math.abs(sl) > 3) continue;
    const l = Math.hypot(1, sl);
    const onCap = x > m.xa && x < m.xb;
    P.dab(x, y - 0.0016, 0.0034, 0.0032, Math.atan(sl), SPR.DAB2, { c: jc(onCap ? ROCK.capTop : ROCK.edge, 0.12), d, lit: 1, nx: -sl / l, ny: 1 / l, a: 0.9 });
    P.dab(x, y - 0.0006, 0.0026, 0.0012, Math.atan(sl), SPR.RECT, { c: jc(ROCK.edge, 0.2), d, lit: 1, nx: -sl / l * 0.8, ny: 0.95, a: 0.7 });
  }
}

/* ---------- the great saguaro ---------- */

// A ribbed column along pts (smooth polyline, base first). hw(t): half-width at fraction t.
function ribbed(P, pts, hw, o) {
  const n = pts.length - 1;
  const R = o.ribs;
  const dlt = Math.PI / (2 * R);
  const pleat = o.pleat === undefined ? 0.55 : o.pleat;
  const twist = o.twist || 0;
  const d = o.d || 0;
  const pal = o.pal;
  const sF = { d, lit: 1, tone: 0.6 };
  const sG = { d, lit: 0.35, tone: 0.4 };
  const sC = { d, lit: 1, tone: 0.5 };
  const old = o.old || 0;
  // lengths
  const acc = [0];
  for (let i = 0; i < n; i++) acc.push(acc[i] + Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]));
  const len = acc[n];
  const crests = []; // [x, y, nx, ny, t, hw] for spines
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const l = Math.hypot(dx, dy) || 1e-6;
    const tx = dx / l;
    const ty = dy / l;
    const rx = ty; // screen-right of the direction of travel
    const ry = -tx;
    const t0 = acc[i] / len;
    const t1 = acc[i + 1] / len;
    const w0 = hw(t0);
    const w1 = hw(t1);
    if (w0 < 1e-4 && w1 < 1e-4) continue;
    const ext = l * 0.35;
    const age = old > 0 ? smooth(old, old * 0.4, acc[i]) : 0;
    for (let k = 0; k < R; k++) {
      const th = -Math.PI / 2 + ((k + 0.5) / R) * Math.PI + twist * Math.sin(acc[i] * 9 + k);
      const ga = Math.sin(Math.max(-Math.PI / 2, th - dlt));
      const cr = Math.sin(th);
      const gb = Math.sin(Math.min(Math.PI / 2, th + dlt));
      const v = (k * 0.37 + i * 0.013) % 1;
      // Left flank (groove a -> crest), right flank (crest -> groove b).
      for (let f = 0; f < 2; f++) {
        const oa = f === 0 ? ga : cr;
        const ob = f === 0 ? cr : gb;
        const ph = f === 0 ? th - dlt * 0.5 - pleat : th + dlt * 0.5 + pleat;
        const sn = Math.sin(clamp(ph, -1.5, 1.5));
        let c = mul(mixc(pal.flank, pal.flank2, f === 0 ? 0.25 + v * 0.3 : 0.55 + v * 0.3), 0.7 + 0.3 * Math.cos(th));
        if (age > 0) c = mixc(c, (k + i) % 3 ? pal.old : pal.oldDark, age);
        sF.c = c;
        sF.c2 = c;
        sF.nx = rx * sn;
        sF.ny = ry * sn;
        P.quad(x0 + rx * oa * w0 - tx * ext, y0 + ry * oa * w0 - ty * ext, x0 + rx * ob * w0 - tx * ext, y0 + ry * ob * w0 - ty * ext, x1 + rx * oa * w1 + tx * ext, y1 + ry * oa * w1 + ty * ext, sF);
      }
      // Brushwork over the underpainting: strokes running along each flank.
      if (o.strokes !== false) {
        const ang = Math.atan2(-tx, ty);
        for (let f = 0; f < 2; f++) {
          const oa = f === 0 ? ga : cr;
          const ob = f === 0 ? cr : gb;
          const fw = Math.abs(ob - oa) * w0;
          if (fw < P.px * 1.5) continue;
          const ph = f === 0 ? th - dlt * 0.5 - pleat : th + dlt * 0.5 + pleat;
          const sn = Math.sin(clamp(ph, -1.5, 1.5));
          for (let q = 0; q < 2; q++) {
            const g = (q + 0.5) / 2;
            const om = (oa + ob) * 0.5;
            const mx = lerp(x0, x1, g) + rx * om * lerp(w0, w1, g);
            const my = lerp(y0, y1, g) + ry * om * lerp(w0, w1, g);
            const base = mul(mixc(pal.flank, pal.flank2, f === 0 ? 0.2 + P.rnd() * 0.4 : 0.5 + P.rnd() * 0.4), 0.72 + 0.28 * Math.cos(th));
            let c = jc(base, (P.rnd() - 0.5) * 0.18, (P.rnd() - 0.5) * 0.08);
            if (age > 0) c = mixc(c, P.rnd() < 0.5 ? pal.old : pal.oldDark, age);
            sF.c = c;
            sF.c2 = jc(c, 0.08);
            sF.nx = rx * sn;
            sF.ny = ry * sn;
            sF.a = 0.55;
            sF.tone = 1;
            P.dab(mx, my, fw * 1.15, l * 0.75, ang + (P.rnd() - 0.5) * 0.1, P.rnd() < 0.6 ? SPR.STROKE : SPR.DRY, sF);
          }
        }
        sF.a = 1;
        sF.tone = 0.6;
      }
      // Groove line, crest line.
      const gw = Math.max(0.0007, (cr - ga) * w0 * 0.16);
      sG.c = age > 0 ? mixc(pal.groove, pal.oldDark, age) : pal.groove;
      sG.nx = rx * ga;
      sG.ny = ry * ga;
      P.line(x0 + rx * ga * w0 - tx * ext, y0 + ry * ga * w0 - ty * ext, x1 + rx * ga * w1 + tx * ext, y1 + ry * ga * w1 + ty * ext, gw, sG);
      const cw = Math.max(0.0008, (gb - ga) * w0 * 0.2);
      sC.c = jc(age > 0 ? mixc(pal.crest, pal.old, age * 0.8) : pal.crest, (P.rnd() - 0.5) * 0.2);
      sC.nx = rx * cr;
      sC.ny = ry * cr;
      sC.a = 0.85;
      P.line(x0 + rx * cr * w0 - tx * ext, y0 + ry * cr * w0 - ty * ext, x1 + rx * cr * w1 + tx * ext, y1 + ry * cr * w1 + ty * ext, cw, sC, SPR.DRY);
    }
  }
  // Areoles along the crests.
  if (o.areole) {
    const sA = { d, lit: 1, tr: 0.85, radial: true, tone: 1 };
    const sp = o.areole;
    for (let k = 0; k < R; k++) {
      const th = -Math.PI / 2 + ((k + 0.5) / R) * Math.PI;
      const cr = Math.sin(th);
      let a = (k % 2) * sp * 0.5 + P.rnd() * sp * 0.3;
      while (a < len) {
        const t = a / len;
        let i = Math.min(n - 1, Math.floor(t * n));
        while (i > 0 && acc[i] > a) i--;
        while (i < n - 1 && acc[i + 1] < a) i++;
        const f = (a - acc[i]) / Math.max(acc[i + 1] - acc[i], 1e-6);
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[i + 1];
        const l = Math.hypot(x1 - x0, y1 - y0) || 1e-6;
        const rx = (y1 - y0) / l;
        const ry = -(x1 - x0) / l;
        const w = hw(t);
        const px = lerp(x0, x1, f) + rx * cr * w;
        const py = lerp(y0, y1, f) + ry * cr * w;
        const rim = smooth(0.7, 0.97, Math.abs(cr));
        const sz = o.spine * (0.75 + 0.3 * rim) * (0.85 + P.rnd() * 0.3);
        sA.c = o.felt;
        sA.c2 = o.spineC;
        sA.nx = rx * cr;
        sA.ny = ry * cr;
        sA.a = (0.3 + 0.35 * rim) * (o.spineA || 1);
        sA.tr = 0.12 + 0.28 * rim;
        P.dab(px, py, sz, sz, P.rnd() * TAU, S.AREOLE, sA);
        a += sp * (0.85 + P.rnd() * 0.3);
      }
    }
  }
  return { len, acc };
}

function saguaroX(env) {
  return env.portrait ? env.x1 - 0.045 : Math.min(0.5, env.x1 - 0.14);
}

function greatSaguaro(P, env) {
  P.seed(301);
  const xs = saguaroX(env);
  const y0 = 0.03;
  const HW = 0.039;
  const trunk = curve([[xs + 0.002, y0 - 0.02], [xs - 0.003, 0.2], [xs + 0.003, 0.45], [xs - 0.002, 0.7], [xs - 0.007, 0.9]], 18);
  const top = 0.9;
  const trunkHW = (t) => {
    const ln = (top - y0 + 0.02);
    const fromTip = (1 - t) * ln;
    const cap = HW * 1.05;
    const round = fromTip < cap ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - fromTip / cap, 2))) : 1;
    const ring = 1 - 0.035 * Math.pow(Math.abs(Math.sin(t * 23)), 12);
    return HW * (1.04 - 0.08 * t) * round * ring;
  };
  const opts = { ribs: 12, pal: CACTUS, d: 0, areole: 0.0062, spine: 0.0125, felt: rgb('#efe6d0'), spineC: rgb('#9d8868'), old: 0.17, twist: 0.02 };

  // An arm: out from the trunk, an elbow, then up to a rounded tip.
  // On a portrait phone the saguaro turns its arms away from the timer, toward the edge.
  const arm = (side, yA, out, up, hw, droop = 0.012) => {
    if (env.portrait) side = out > 0.04 ? 1 : -1;
    const xA = xs + side * HW * 0.45;
    const pts = curve([[xA, yA], [xA + side * out * 0.55, yA - droop], [xA + side * out * 0.95, yA + up * 0.12], [xA + side * out * 1.05, yA + up * 0.5], [xA + side * out * 1.02, yA + up]], 16);
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const f = (t) => {
      const fromTip = (1 - t) * L;
      const cap = hw * 1.05;
      const round = fromTip < cap ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - fromTip / cap, 2))) : 1;
      const neck = 0.78 + 0.22 * smooth(0, 0.12, t);
      return hw * neck * round;
    };
    return { pts, f, tip: pts[pts.length - 1] };
  };
  const arms = {
    left: arm(-1, 0.4, 0.1, 0.31, 0.031),
    right: arm(1, 0.5, 0.08, 0.28, 0.03),
    high: arm(-1, 0.63, 0.062, 0.17, 0.026, 0.006),
    stub: arm(1, 0.705, 0.03, 0.045, 0.021, 0.002),
  };
  // At its foot: the woody ribs of a fallen saguaro, stones, a deep contact shadow.
  shadowUnder(P, xs, y0 + 0.004, HW * 2.6, 0.012, 0.12);
  for (let i = 0; i < 7; i++) {
    const bx = xs + (env.portrait ? -1 : 1) * P.r(0.05, 0.16);
    const by = y0 + P.r(-0.02, 0.012);
    const a = P.r(-0.18, 0.18);
    const l = P.r(0.05, 0.11);
    shadowUnder(P, bx, by - 0.002, l * 0.5, 0.003, 0.3);
    P.line(bx - Math.cos(a) * l * 0.5, by - Math.sin(a) * l * 0.5, bx + Math.cos(a) * l * 0.5, by + Math.sin(a) * l * 0.5, P.r(0.0025, 0.004), { c: '#b8a88e', c2: '#d8ccb4', lit: 1, ny: 0.7, nx: 0.2, tone: 1 }, SPR.DRY);
  }
  ribbed(P, trunk, trunkHW, opts);
  skin(P, trunk, trunkHW, 0.15, 302);
  for (const k of ['left', 'right', 'high', 'stub']) {
    const a = arms[k];
    ribbed(P, a.pts, a.f, { ...opts, ribs: k === 'stub' ? 8 : 10, old: 0 });
    skin(P, a.pts, a.f, 0, 303 + k.length);
  }
  // Creases where the arms leave the trunk.
  for (const k of ['left', 'right', 'high', 'stub']) {
    const a = arms[k];
    const [x0, y0a] = a.pts[0];
    const side = Math.sign(a.tip[0] - xs);
    const w = a.f(0.05);
    P.mode(MODE.LIGHT);
    P.soft(x0 + side * w * 0.3, y0a - w * 0.85, w * 0.9, w * 0.35, { lit: 0.25, a: 0.8 });
    P.mode(MODE.PAINT);
    for (let i = 0; i < 6; i++) {
      const f = i / 5 - 0.5;
      P.line(x0 + side * w * 0.15, y0a + f * w * 1.6, x0 + side * w * 0.45, y0a + f * w * 1.5, P.px * 1.6, { c: CACTUS.groove, lit: 0.5, a: 0.5 });
    }
  }

  // Woodpecker holes, each with a corky lip; the elf owl lives in the one on the trunk.
  const hole = (x, y, s) => {
    P.mode(MODE.GLAZE);
    P.dab(x, y - s * 2.4, s * 0.7, s * 3, 0, SPR.DRY, { c: '#2c2618', a: 0.35 });
    P.mode(MODE.PAINT);
    P.disc(x, y, s * 1.35, s * 1.6, { c: '#8a7458', c2: '#6a5a44', radial: true, lit: 1, ny: 0.3 });
    P.disc(x, y, s, s * 1.25, { c: '#0e0a07', c2: '#24180f', radial: true, lit: 0.1 });
    P.line(x - s * 0.9, y - s * 1.2, x + s * 0.9, y - s * 1.2, P.px * 1.5, { c: '#c8b48a', lit: 1, ny: 0.8, a: 0.7 });
  };
  hole(OWL.x(env), OWL.y, OWL.s);
  hole(xs + 0.016, 0.33, 0.0055);
  hole(arms.left.tip[0] + 0.006, 0.6, 0.005);

  // Crowns of blossoms and buds on the tips, a few ripe fruit.
  const crown = (x, y, r, n) => {
    for (let k = 0; k < 10; k++) P.dab(x + P.r(-0.5, 0.5) * r, y + P.r(-0.1, 0.25) * r, r * 0.35, r * 0.25, 0, SPR.SPECK, { c: '#d8c49a', lit: 1, ny: 0.8, a: 0.8 });
    // A ring of flowers round the apex: the far ones peep over the top, the near ones stand out
    // from the shoulders of the dome.
    const order = [];
    for (let i = 0; i < n; i++) order.push({ ph: (i / n) * TAU + P.r(-0.2, 0.2) });
    order.sort((u, v) => Math.sin(v.ph) - Math.sin(u.ph));
    for (const { ph } of order) {
      const back = Math.sin(ph) > 0;
      const a = Math.atan2(Math.abs(Math.sin(ph)) * 0.5, Math.cos(ph)) ;
      const cx = x + Math.cos(ph) * r * 0.78;
      const cy = y - r * 0.32 + Math.sin(ph) * r * 0.3;
      const sz = r * P.r(0.68, 0.95) * (back ? 0.85 : 1);
      const lean = (Math.PI / 2 - a) * 0.85;
      const kind = P.rnd();
      if (kind < 0.25) P.sprout(cx, cy, sz * 0.4, sz * 0.62, lean, S.BUD, { c: '#7f9a52', c2: '#e6e2c0', lit: 1, tr: 0.3, nx: Math.cos(a) * 0.6, ny: 0.5 });
      else if (kind < 0.33) P.sprout(cx, cy, sz * 0.42, sz * 0.6, lean, SPR.DISC, { c: '#a8303a', c2: '#e0566a', lit: 1, tr: 0.2, nx: Math.cos(a) * 0.6, ny: 0.5 });
      else {
        // An open flower seen a little from below: a green tube, a cup of petals, the gold centre.
        const tx = cx - Math.sin(lean) * sz * 0.45;
        const ty = cy + Math.cos(lean) * sz * 0.45;
        P.line(cx, cy, tx, ty, sz * 0.22, { c: '#7f9450', c2: '#a8b878', lit: 1, nx: Math.cos(a) * 0.5, ny: 0.4 });
        const st = { c: '#e2dccb', c2: '#f7f3ea', lit: 1, tr: 0.6, nx: Math.cos(a) * 0.5, ny: 0.6, tone: 1 };
        P.dab(tx - Math.sin(lean) * sz * 0.12, ty + Math.cos(lean) * sz * 0.12, sz * 1.05, sz * 0.62, lean + P.r(-0.3, 0.3), SPR.FLOWER, st);
        P.dab(tx - Math.sin(lean) * sz * 0.2, ty + Math.cos(lean) * sz * 0.2, sz * 0.36, sz * 0.2, lean, SPR.DISC, { c: '#e8b432', c2: '#f6dc6a', lit: 1, ny: 0.9, radial: true });
      }
    }
  };
  crown(trunk[trunk.length - 1][0], top - 0.004, HW * 0.9, 11);
  crown(arms.left.tip[0], arms.left.tip[1] - 0.004, 0.026, 9);
  crown(arms.right.tip[0], arms.right.tip[1] - 0.004, 0.025, 8);
  crown(arms.high.tip[0], arms.high.tip[1] - 0.004, 0.022, 7);
  crown(arms.stub.tip[0], arms.stub.tip[1] - 0.003, 0.016, 4);
}

// Where the elf owl's hole is (its eyes shine there at night).
const OWL = { x: (env) => saguaroX(env) - 0.007, y: 0.585, s: 0.0068 };
// The rocks the coyote sings from at night.
const COYOTE = { x: -0.21, y: 0.12 };

// Weathering on a column: growth constrictions, patches of yellowing and grey, corky scars.
function skin(P, pts, hw, old, seed) {
  P.seed(seed);
  const n = pts.length - 1;
  const acc = [0];
  for (let i = 0; i < n; i++) acc.push(acc[i] + Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]));
  const len = acc[n];
  const at = (s) => {
    let i = 0;
    while (i < n - 1 && acc[i + 1] < s) i++;
    const f = (s - acc[i]) / Math.max(acc[i + 1] - acc[i], 1e-6);
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const l = Math.hypot(x1 - x0, y1 - y0) || 1e-6;
    return { x: lerp(x0, x1, f), y: lerp(y0, y1, f), rx: (y1 - y0) / l, ry: -(x1 - x0) / l, w: hw(s / len) };
  };
  P.mode(MODE.GLAZE);
  // Constrictions: a darker band with a paler one just above it.
  for (let s = P.r(0.02, 0.05); s < len - 0.03; s += P.r(0.035, 0.075)) {
    const p = at(s);
    for (let k = -8; k <= 8; k++) {
      const o = k / 8;
      const arc = -0.12 * p.w * Math.sqrt(1 - o * o);
      const x = p.x + p.rx * o * p.w * 0.95 - p.ry * arc;
      const y = p.y + p.ry * o * p.w * 0.95 + p.rx * arc;
      P.dab(x, y, p.w * 0.16, p.w * 0.05, Math.atan2(p.ry, p.rx), SPR.SOFT, { c: '#2a3a20', a: 0.22 });
      P.dab(x - p.ry * p.w * 0.07, y + p.rx * p.w * 0.07, p.w * 0.16, p.w * 0.05, Math.atan2(p.ry, p.rx), SPR.SOFT, { c: '#c8d090', a: 0.12 });
    }
  }
  // Patches of colour.
  for (let i = 0; i < len * 60; i++) {
    const p = at(P.r(0, len));
    const o = P.r(-0.8, 0.8);
    const c = P.pick(['#a9a85a', '#6f8462', '#8c9a56', '#5a6e4a']);
    P.dab(p.x + p.rx * o * p.w, p.y + p.ry * o * p.w, p.w * P.r(0.25, 0.6), p.w * P.r(1, 3), Math.atan2(-p.ry, -p.rx) + Math.PI / 2, P.rnd() < 0.5 ? SPR.SOFT : SPR.DRY, { c, a: P.r(0.12, 0.3) });
  }
  P.mode(MODE.PAINT);
  // Corky scars, and toward the foot the grey bark of an old saguaro, cracked across.
  for (let i = 0; i < len * 14; i++) {
    const p = at(P.r(0.02, len * 0.9));
    const o = P.r(-0.7, 0.7);
    const c = jc(rgb('#8a7658'), P.r(-0.15, 0.1));
    P.dab(p.x + p.rx * o * p.w, p.y + p.ry * o * p.w, p.w * P.r(0.08, 0.22), p.w * P.r(0.1, 0.3), P.r(0, 3), SPR.DAB2, { c, lit: 1, nx: p.rx * o, ny: p.ry * o, a: 0.75 });
  }
  if (old > 0) {
    for (let s = 0; s < old * 1.3; s += 0.004) {
      const p = at(s);
      const f = smooth(old * 1.3, old * 0.3, s);
      for (let k = 0; k < 3; k++) {
        if (P.rnd() > f) continue;
        const o = P.r(-0.95, 0.95);
        P.line(p.x + p.rx * o * p.w, p.y + p.ry * o * p.w, p.x + p.rx * (o + P.r(0.08, 0.25)) * p.w, p.y + p.ry * (o + 0.1) * p.w + P.r(-0.002, 0.002), P.px * P.r(1, 2), { c: '#3a3026', lit: 0.5, a: 0.7 });
      }
    }
  }
}

/* ---------- dunes ---------- */

// [peak x, peak y, foot y, windward half-width (left), slip-face width (right)]
const DUNES = [
  [0.08, 0.226, 0.18, 0.36, 0.09],
  [0.38, 0.218, 0.172, 0.22, 0.075],
  [-0.17, 0.205, 0.152, 0.28, 0.08],
  [0.2, 0.186, 0.128, 0.26, 0.085],
];

function dune(P, env, D, k) {
  const [xp, yp, yb, wl, wr] = D;
  const H = yp - yb;
  const crest = (x) => {
    let f;
    if (x <= xp) {
      const t = (xp - x) / wl;
      if (t >= 1) return -1;
      f = Math.pow(1 - Math.pow(t, 1.5), 1.6);
    } else {
      const t = (x - xp) / wr;
      if (t >= 1) return -1;
      f = Math.pow(1 - t, 1.15) * (1 - 0.15 * t * (1 - t));
    }
    return yb + H * f + 0.0008 * (n1(x * 90 + k * 9) - 0.5) * f;
  };
  // The brink runs from the peak down and out: right of it lies the steep slip face.
  const brink = (y) => xp + Math.pow(clamp(1 - (y - yb) / H), 0.75) * wr * 0.85;
  const d = gd(yb) * 0.9;
  const foot = floorCol(xp, yb);
  const lite = jc(SAND.dune, 0.06, 0.02);
  const slipC = jc(SAND.dune, -0.06, 0.04);
  P.ridge(crest, yb - 0.004, { cb: foot, ct: lite, yb, yt: yp, d, lit: 1, slope: 0 });
  P.seed(700 + k);
  // Body: long low strokes across the windward slope; steeper streaks down the slip face.
  const st = { d, tone: 1 };
  for (let y = yb; y < yp; y += 0.0011) {
    const f = (y - yb) / H;
    const xb = brink(y);
    for (let x = xp - wl + P.rnd() * 0.004; x < xp + wr; x += P.r(0.0025, 0.005)) {
      const top = crest(x);
      if (top < 0 || y > top - 0.0008) continue;
      const slip = x > xb;
      const g = smooth(0, 0.6, f);
      let c = slip ? slipC : mixc(foot, lite, g * (0.6 + 0.4 * (top - y < 0.004 ? 1 : 0.7)));
      c = jc(c, (P.rnd() - 0.5) * 0.07);
      st.c = c;
      st.c2 = jc(c, 0.03);
      st.nx = slip ? 0.85 : -0.5 * (0.4 + 0.6 * f);
      st.ny = slip ? 0.2 : 0.55;
      st.lit = 1;
      st.a = P.r(0.4, 0.75);
      if (slip) P.dab(x, y, P.r(0.002, 0.004), P.r(0.004, 0.008), (P.rnd() - 0.5) * 0.3 - 0.3, SPR.DRY, st);
      else P.dab(x, y, P.r(0.008, 0.016), 0.0016, 0, SPR.HATCH, st);
    }
  }
  // Ripples on the windward slope: contour lines, a lit lip over a shaded trough, a little sinuous.
  const sp = Math.max(0.0028, H / 9);
  const lt = { d, lit: 1, nx: -0.5, ny: 0.75 };
  const dk = { d, lit: 0.5, nx: 0.4, ny: 0.1 };
  for (let r = 1; r * sp < H * 0.96; r++) {
    const f = 1 - (r * sp) / H;
    let x = xp - wl * 0.98;
    while (x < xp) {
      const step = P.r(0.006, 0.016);
      const x2 = Math.min(xp, x + step);
      const yA = yb + (crest(x) - yb) * f + 0.0011 * Math.sin(x * 210 + r * 1.7);
      const yB = yb + (crest(x2) - yb) * f + 0.0011 * Math.sin(x2 * 210 + r * 1.7);
      if (crest(x) > 0 && crest(x2) > 0 && x2 < brink(yB) && P.rnd() < 0.85) {
        dk.c = jc(SAND.dune, -0.22);
        dk.a = P.r(0.35, 0.6);
        P.line(x, yA - 0.0009, x2, yB - 0.0009, P.px * 1.6, dk);
        lt.c = jc(SAND.pale, 0.08);
        lt.a = P.r(0.45, 0.8);
        P.line(x, yA, x2, yB, P.px * 1.4, lt);
      }
      x = x2 + P.r(0, 0.002);
    }
  }
  // The brink, sharp and lit; the shadow line at the foot of the slip face.
  for (let y = yb + 0.001; y < yp; y += 0.0012) {
    const x = brink(y);
    if (crest(x) < y) continue;
    P.dab(x, y, P.px * 2.2, 0.0016, 0, SPR.RECT, { c: jc(SAND.pale, 0.1), d, lit: 1, nx: -0.3, ny: 0.8, a: 0.75 });
  }
  P.mode(MODE.LIGHT);
  for (let x = xp; x < xp + wr; x += 0.006) P.soft(x, yb + 0.002, 0.012, 0.003, { lit: 0.5, a: 0.6 });
  P.mode(MODE.PAINT);
  // The foot melts into the floor.
  for (let x = xp - wl; x < xp + wr; x += 0.003) {
    if (crest(x) < 0) continue;
    const c = floorCol(x, yb);
    P.dab(x + P.r(-0.002, 0.002), yb + P.r(0, 0.004), P.r(0.008, 0.016), 0.0025, 0, SPR.HATCH, { c: jc(c, P.r(-0.05, 0.05)), d: gd(yb), lit: 1, ny: 0.6, a: 0.6 });
  }
}

/* ---------- plants and things on the plain ---------- */

const CREO = { dark: rgb('#4d5530'), mid: rgb('#6f7840'), light: rgb('#a3a85c') };
const STRAW = { a: rgb('#b99a5e'), b: rgb('#e6d29a') };

function shadowUnder(P, x, y, rx, ry, lit = 0.25) {
  P.mode(MODE.LIGHT);
  P.soft(x, y, rx, ry, { lit, a: 0.9 });
  P.mode(MODE.PAINT);
}

function creosote(P, x, y, h) {
  const d = gd(y);
  // Wind-blown sand trails off downwind of the bush.
  if (y > 0.11) for (let k = 0; k < 3; k++) P.dab(x + h * P.r(0.6, 1.6), y - h * P.r(0.02, 0.1), h * P.r(1.4, 2.6), h * P.r(0.06, 0.12), 0, SPR.HATCH, { c: jc(SAND.pale, P.r(-0.04, 0.06)), d, lit: 1, ny: 0.6, a: P.r(0.25, 0.45) });
  shadowUnder(P, x, y - h * 0.04, h * 0.75, h * 0.16, 0.3);
  if (h < 0.022) {
    const c = jc(CREO.mid, P.r(-0.15, 0.1));
    P.sprout(x, y - h * 0.05, h * 1.3, h, 0, S.SHRUB, { c: jc(c, -0.2), c2: jc(c, 0.15), d, lit: 0.85, tr: 0.25, ny: 0.4, tone: 1 });
    return;
  }
  // Twigs, then leaves in little clusters toward the outside.
  P.sprout(x, y - h * 0.03, h * 1.2, h * 0.95, 0, S.SHRUB, { c: jc(CREO.dark, -0.1), c2: CREO.mid, d, lit: 0.7, tr: 0.2, ny: 0.3, tone: 1 });
  const n = Math.round(10 + h * 900);
  P.clump(x, y + h * 0.5, h * 0.62, h * 0.45, { n, size: [h * 0.06, h * 0.12], dark: CREO.dark, mid: CREO.mid, light: CREO.light, d, tr: 0.55, lit: 0.45, jit: 0.8 });
  // a few yellow flowers
  for (let i = 0; i < n * 0.05; i++) {
    const a = P.r(0.3, Math.PI - 0.3);
    P.dab(x + Math.cos(a) * h * 0.55, y + h * 0.5 + Math.sin(a) * h * 0.45, h * 0.06, h * 0.06, 0, SPR.FLOWER, { c: '#e8c23a', c2: '#f6e27a', d, lit: 1, tr: 0.5, ny: 0.5 });
  }
}

function grassTuft(P, x, y, h, d, lit = 1) {
  const c = mixc(STRAW.a, STRAW.b, P.rnd());
  P.sprout(x, y, h * P.r(0.9, 1.4), h, P.r(-0.15, 0.15), S.GRASS, { c: jc(c, -0.25), c2: jc(c, 0.08), d, lit, tr: 0.8, ny: 0.4, nx: P.r(-0.3, 0.3), tone: 1 });
}

// A smaller saguaro out on the plain: ribs and arms, fewer spines.
function smallSaguaro(P, x, y, h, seed) {
  P.seed(seed);
  const d = gd(y);
  if (h < 0.05) {
    shadowUnder(P, x, y, h * 0.2, h * 0.04, 0.3);
    const c = jc(CACTUS.flank, P.r(-0.08, 0.08));
    P.sprout(x, y - h * 0.02, (P.rnd() < 0.5 ? 1 : -1) * h * 0.62, h, 0, P.rnd() < 0.55 ? S.SAGFAR : S.SAGFAR2, { c: jc(c, -0.1), c2: c, d, lit: 1, tone: 1 });
    return;
  }
  const hw = h * 0.055;
  shadowUnder(P, x, y, hw * 4, hw * 0.8, 0.3);
  const top = y + h;
  const trunk = curve([[x, y - 0.004], [x + P.r(-0.015, 0.015) * h, y + h * 0.5], [x + P.r(-0.02, 0.02) * h, top]], 10);
  const L = h;
  const thw = (t) => {
    const ft = (1 - t) * L;
    return hw * (ft < hw ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - ft / hw, 2))) : 1);
  };
  const o = { ribs: 8, pal: CACTUS, d, areole: Math.max(0.006, hw * 0.35), spine: hw * 0.5, felt: rgb('#e6dcc4'), spineC: rgb('#9d8868'), pleat: 0.5 };
  const nArms = 1 + ((P.rnd() * 3) | 0);
  const arms = [];
  for (let i = 0; i < nArms; i++) {
    const side = i % 2 ? 1 : -1;
    const ya = y + h * P.r(0.35, 0.6);
    const out = hw * P.r(2.2, 3.2);
    const up = h * P.r(0.2, 0.38);
    const ahw = hw * 0.8;
    const xa = x + side * hw * 0.4;
    const pts = curve([[xa, ya], [xa + side * out * 0.6, ya - hw * 0.3], [xa + side * out, ya + up * 0.15], [xa + side * out * 1.03, ya + up]], 8);
    let al = 0;
    for (let k = 1; k < pts.length; k++) al += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    arms.push({ pts, f: (t) => ahw * (0.8 + 0.2 * smooth(0, 0.15, t)) * ((1 - t) * al < ahw ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - ((1 - t) * al) / ahw, 2))) : 1), back: P.rnd() < 0.3 });
  }
  for (const a of arms) if (a.back) ribbed(P, a.pts, a.f, { ...o, ribs: 7 });
  ribbed(P, trunk, thw, o);
  for (const a of arms) if (!a.back) ribbed(P, a.pts, a.f, { ...o, ribs: 7 });
}

/* ---------- the camp ---------- */

const CAMP = (() => {
  const x = -0.47;
  const y = 0.142;
  const m = 0.098 * sf(y);
  return { x, y, m, fx: x + 1.7 * m, fy: y - 0.55 * m };
})();

function camp(P, env, x, y) {
  P.seed(801);
  const sc = sf(y);
  const m = 0.098 * sc; // a metre here
  const d = gd(y);
  // Trodden ground around it.
  for (let i = 0; i < 60; i++) P.dab(x + P.r(-3, 4) * m, y + P.r(-1, 0.4) * m, m * P.r(0.4, 0.9), m * 0.15, 0, SPR.HATCH, { c: jc(SAND.pale, P.r(-0.08, 0.04)), d, lit: 1, ny: 0.6, a: 0.4 });
  // The tent: an A-frame of weathered canvas, ridge running back to the left.
  const tx = x;
  const fl = [tx - 0.95 * m, y];
  const fr = [tx + 0.95 * m, y];
  const fa = [tx, y + 1.35 * m];
  const bl = [tx - 2.4 * m, y + 0.16 * m];
  const ba = [tx - 1.5 * m, y + 1.5 * m];
  shadowUnder(P, tx - 0.6 * m, y + 0.05 * m, 2.4 * m, 0.4 * m, 0.25);
  P.poly([fl, bl, ba, fa], { c: '#cdb895', d, lit: 1, nx: -0.55, ny: 0.5, em: 0.42 });
  for (let k = 1; k < 4; k++) {
    const f = k / 4;
    P.line(lerp(fl[0], bl[0], f), lerp(fl[1], bl[1], f), lerp(fa[0], ba[0], f), lerp(fa[1], ba[1], f), P.px, { c: '#a48e6c', d, lit: 1, a: 0.6, em: 0.2 });
  }
  P.poly([fl, fr, fa], { c: '#e6d8b8', d, lit: 1, nx: 0.35, ny: 0.1, em: 0.5 });
  P.tri(tx - 0.38 * m, y, tx + 0.38 * m, y, tx + 0.02 * m, y + 0.95 * m, { c: '#4a3626', c2: '#6a4a30', d, lit: 0.3, em: 0.95 });
  P.line(fa[0], fa[1], ba[0], ba[1], P.px * 1.5, { c: '#f2e6c8', d, lit: 1, ny: 0.9 });
  // Guy lines and stakes.
  for (const [ax, ay, sx] of [[fa[0], fa[1], tx + 1.6 * m], [ba[0], ba[1], tx - 3.1 * m]]) {
    P.line(ax, ay, sx, y + 0.02 * m, P.px * 0.8, { c: '#8a7a62', d, lit: 1, a: 0.7 });
  }
  // The fire: a ring of stones, crossed logs, embers; its light pools on the sand.
  const fx = tx + 1.7 * m;
  const fy = y - 0.55 * m;
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU;
    P.dab(fx + Math.cos(a) * 0.42 * m, fy + Math.sin(a) * 0.13 * m, 0.17 * m, 0.11 * m, P.r(0, 3), SPR.ROCK, { c: jc(rgb('#8c8070'), P.r(-0.1, 0.1)), d, lit: 1, ny: 0.5, em: Math.sin(a) < 0 ? 0.25 : 0.1, tone: 1 });
  }
  P.line(fx - 0.3 * m, fy - 0.02 * m, fx + 0.28 * m, fy + 0.08 * m, 0.07 * m, { c: '#3a2a1e', d, lit: 0.8, em: 0.3 });
  P.line(fx - 0.25 * m, fy + 0.08 * m, fx + 0.3 * m, fy - 0.02 * m, 0.07 * m, { c: '#4a3424', d, lit: 0.8, em: 0.3 });
  for (let i = 0; i < 10; i++) P.dab(fx + P.r(-0.22, 0.22) * m, fy + P.r(0, 0.08) * m, 0.06 * m, 0.04 * m, 0, SPR.DISC, { c: '#ff8a3a', d, lit: 0.5, em: 1 });
  // Someone sitting on a stone by the fire, and a pack leaning on it.
  P.dab(fx + 1.0 * m, fy + 0.12 * m, 0.55 * m, 0.25 * m, 0, SPR.ROCK2, { c: '#8a7c6a', d, lit: 1, ny: 0.5, em: 0.2, tone: 1 });
  P.sprout(fx + 0.95 * m, fy + 0.15 * m, -1.0 * m, 1.15 * m, 0, S.FIGURE, { c: '#4a4650', c2: '#6a5646', d, lit: 0.9, em: 0.4, nx: -0.3, tone: 1 });
  // firelight on the side of the figure that faces the fire
  P.sprout(fx + 0.83 * m, fy + 0.2 * m, 0.16 * m, 0.75 * m, 0.1, SPR.DAB, { c: '#c8946a', d, lit: 0.6, em: 0.8, a: 0.7 });
  P.dab(tx + 1.15 * m, y + 0.25 * m, 0.4 * m, 0.55 * m, 0.15, SPR.DAB2, { c: '#7a5038', c2: '#9a6a48', d, lit: 1, nx: 0.3, em: 0.15 });
}

// The campfire's light pooled on the sand, the bushes, the tent (after the plain is painted, so it
// falls on everything round it).
function campLight(P) {
  const { x, y, m, fx, fy } = CAMP;
  P.mode(MODE.GLOW);
  P.soft(fx, fy + 0.3 * m, 9 * m, 3 * m, { em: 0.3, a: 1 });
  P.soft(fx, fy + 0.2 * m, 4.5 * m, 1.5 * m, { em: 0.6, a: 1 });
  P.soft(fx, fy, 1.8 * m, 0.6 * m, { em: 1, a: 1 });
  P.soft(x - 0.4 * m, y + 0.7 * m, 2.2 * m, 1.2 * m, { em: 0.55, a: 1 });
  P.mode(MODE.PAINT);
}

/* ---------- the dry wash out on the far plain ---------- */

// Its course across the world, receding to the right.
const WASH = [[-1.3, 0.206], [-0.95, 0.211], [-0.62, 0.205], [-0.38, 0.212], [-0.12, 0.221], [0.12, 0.226], [0.36, 0.23], [0.62, 0.236], [0.92, 0.24], [1.3, 0.243]];
let washCache = null;
function washPath() {
  if (!washCache) washCache = curve(WASH, 24).map(([x, y]) => [x, y + 0.0025 * Math.sin(x * 23) + 0.0015 * Math.sin(x * 57 + 1)]);
  return washCache;
}

// The bed: pale sand and pebbles, the far bank's cut face in shade, the near bank's lip lit.
function washBed(P, env) {
  P.seed(911);
  const path = washPath();
  for (let i = 0; i < path.length - 1; i++) {
    const [x0, y0] = path[i];
    const [x1, y1] = path[i + 1];
    if (x1 < env.x0 - 0.05 || x0 > env.x1 + 0.05) continue;
    const w = 0.055 * gs(y0) * (0.75 + 0.5 * n1(x0 * 9));
    const d = gd(y0);
    const step = Math.hypot(x1 - x0, y1 - y0);
    for (let k = 0; k < step / 0.003; k++) {
      const f = P.rnd();
      const x = lerp(x0, x1, f);
      const y = lerp(y0, y1, f) + P.r(-0.45, 0.45) * w;
      P.dab(x, y, P.r(0.008, 0.02), w * 0.3, 0, SPR.HATCH, { c: jc(SAND.pale, P.r(-0.04, 0.09)), d, lit: 1, ny: 0.7, a: 0.85 });
      if (P.rnd() < 0.3) P.dab(x, y, w * 0.25, w * 0.15, 0, SPR.SPECK2, { c: jc(rgb('#9a8270'), P.r(-0.1, 0.1)), d, lit: 1, ny: 0.5, a: 0.7 });
    }
    // banks
    P.line(x0, y0 + w * 0.56, x1, y1 + w * 0.56, w * 0.22, { c: jc(SAND.red, -0.05), d, lit: 0.45, ny: -0.1, a: 0.75 });
    P.line(x0, y0 + w * 0.68, x1, y1 + w * 0.68, px1(P), { c: jc(SAND.pale, 0.08), d, lit: 1, ny: 0.9, a: 0.7 });
    P.line(x0, y0 - w * 0.5, x1, y1 - w * 0.5, px1(P) * 1.4, { c: jc(SAND.pale, 0.12), d, lit: 1, ny: 0.9, a: 0.6 });
  }
}
const px1 = (P) => P.px * 1.2;

// Palo verde and desert willow along the banks: small, greener, the only real trees out here.
function washTrees(env) {
  const R = rng(913);
  const out = [];
  const path = washPath();
  for (let i = 0; i < path.length; i += 1) {
    const [x, y] = path[i];
    if (R() < 0.3 || fbm1(x * 6 + 2, 2) < 0.38) continue;
    const side = R() < 0.5 ? 1 : -1;
    const yy = y + side * 0.055 * gs(y) * 0.62;
    out.push({ x: x + (R() - 0.5) * 0.02, y: yy, h: 0.75 * sf(yy) * (0.45 + 0.85 * R()), k: R() });
  }
  return out.filter((t) => t.x > env.x0 - 0.1 && t.x < env.x1 + 0.1);
}

function washTree(P, x, y, h, k) {
  const d = gd(y);
  shadowUnder(P, x, y, h * 0.5, h * 0.08, 0.3);
  P.line(x, y, x + h * 0.04, y + h * 0.28, Math.max(P.px, h * 0.06), { c: '#6a7448', d, lit: 0.7 });
  const pal = k < 0.5 ? { dark: '#3f5a2c', mid: '#6f8a3c', light: '#a8b858' } : { dark: '#44562e', mid: '#66783e', light: '#8f9a58' };
  P.clump(x + h * 0.03, y + h * 0.42, h * 0.7, h * 0.32, { n: Math.round(30 + h * 1200), size: [h * 0.1, h * 0.18], ...pal, d, tr: 0.55, lit: 0.4, jit: 0.8 });
  if (k < 0.35) for (let i = 0; i < 10; i++) P.dab(x + h * 0.6 * Math.cos(i * 2.4) * ((i % 3) / 3 + 0.3), y + h * 0.5 + h * 0.25 * Math.sin(i * 2.4), h * 0.07, h * 0.07, 0, SPR.SPECK, { c: '#e8c838', d, lit: 1, tr: 0.5 });
}

// A distant stand of saguaros on a low rise, and another far off to the left.
const STANDS = [[0.6, 0.231, 11, 0.11], [-0.8, 0.226, 7, 0.08], [-0.12, 0.241, 6, 0.06]];

/* ---------- the mid-ground: everything on the plain, far to near ---------- */

// A small seeded random source of our own (the same generator as the painter's), so the bake and
// the moving shadows agree on where things are.
function rng(seed) {
  let s = (Math.imul((seed | 0) + 0x7f4a7c15, 0x9e3779b1) >>> 0) || 1;
  return () => {
    let t = (s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let creoCache = null;
function creosoteList() {
  if (creoCache) return creoCache;
  const R = rng(601);
  const out = [];
  for (let i = 0; i < 390; i++) {
    const t = Math.pow(R(), 2.2);
    const y = lerp(HZ - 0.004, 0.1, 1 - t);
    const x = -1.3 + 2.6 * R();
    const keep = R();
    const k = R();
    if (fbm2(x * 5 + 3, y * 40, 2) < 0.36) continue;
    if (y < 0.175 && keep < 0.6) continue;
    if (y < CAMP.y + 0.004 && y > CAMP.y - 0.035 && Math.abs(x - CAMP.x - 0.01) < 0.1) continue; // keep the camp in view
    out.push({ x, y, h: 0.16 * sf(y) * (0.55 + 0.6 * k), sd: 6000 + i });
  }
  creoCache = out;
  return out;
}

const SAGUAROS = [[-0.265, 0.152, 0.85], [-0.66, 0.163, 0.85], [-0.78, 0.19, 0.95], [-0.33, 0.212, 1], [0.14, 0.204, 0.9], [0.62, 0.197, 0.9], [0.98, 0.172, 1], [-1.0, 0.152, 0.9], [0.3, 0.236, 1], [-0.5, 0.242, 1], [0.05, 0.246, 0.9], [-0.22, 0.24, 0.8], [0.72, 0.232, 1]];

function plain(P, env, mesas) {
  const items = [];
  for (const m of mesas) items.push({ y: m.base, f: () => mesa(P, env, m) });
  DUNES.forEach((D, k) => items.push({ y: D[2], f: () => dune(P, env, D, k) }));
  // Creosote, thick toward the horizon, thinning toward us (placed in the world, not the window).
  for (const c of creosoteList()) {
    if (c.x < env.x0 - 0.05 || c.x > env.x1 + 0.05) continue;
    items.push({ y: c.y, f: () => { P.seed(c.sd); creosote(P, c.x, c.y, c.h); } });
  }
  // Grass on the plain, in drifts.
  P.seed(602);
  const nG = Math.round(420 * 2.6);
  for (let i = 0; i < nG; i++) {
    const t = Math.pow(P.rnd(), 1.4);
    const y = lerp(HZ - 0.008, 0.1, 1 - t);
    const x = P.r(-1.3, 1.3);
    if (x < env.x0 - 0.05 || x > env.x1 + 0.05) continue;
    if (fbm2(x * 7 + 11, y * 50, 2) < 0.5) continue;
    const h = 0.06 * sf(y) * P.r(0.6, 1.3);
    const sd = 9000 + i;
    items.push({ y, f: () => { P.seed(sd); grassTuft(P, x, y, h, gd(y)); } });
  }
  // Smaller saguaros, scattered back to the mesas.
  SAGUAROS.forEach(([x, y, k], i) => items.push({ y, f: () => smallSaguaro(P, x, y, 1.05 * sf(y) * k, 650 + i) }));
  // Trees along the wash; stands of distant saguaros.
  washTrees(env).forEach((t, i) => items.push({ y: t.y, f: () => { P.seed(4000 + i); washTree(P, t.x, t.y, t.h, t.k); } }));
  STANDS.forEach(([sx, sy, n, spread], j) => {
    const R = rng(4500 + j);
    for (let i = 0; i < n; i++) {
      const x = sx + (R() - 0.5) * spread;
      const y = sy + (R() - 0.5) * 0.008;
      const h = 1.05 * sf(y) * (1.1 + 0.6 * R());
      const sd = 4600 + j * 50 + i;
      items.push({ y, f: () => smallSaguaro(P, x, y, h, sd) });
    }
  });
  // The camp, and the outcrop the coyote sings from.
  items.push({ y: CAMP.y, f: () => camp(P, env, CAMP.x, CAMP.y) });
  items.push({ y: COYOTE.y + 0.01, f: () => boulder(P, COYOTE.x + 0.03, COYOTE.y + 0.01, 0.022, 0.014, 34, { d: gd(COYOTE.y), dense: 5e5 }) });
  items.push({ y: COYOTE.y, f: () => boulder(P, COYOTE.x, COYOTE.y - 0.012, 0.032, 0.02, 33, { d: gd(COYOTE.y), dense: 5e5 }) });
  items.sort((a, b) => b.y - a.y);
  return items;
}

/* ---------- the foreground garden ---------- */

function pricklyPear(P, x, y, sz, seed) {
  P.seed(seed);
  const pads = [];
  const grow = (bx, by, ang, s, depth) => {
    pads.push({ bx, by, ang, s, depth });
    if (depth >= 3) return;
    const kids = depth === 0 ? 3 : P.rnd() < 0.65 ? 2 : 1;
    const cx = bx - Math.sin(ang) * s * 0.5;
    const cy = by + Math.cos(ang) * s * 0.5;
    for (let i = 0; i < kids; i++) {
      const ph = (kids === 1 ? 0 : (i / (kids - 1) - 0.5) * 1.6) + P.r(-0.25, 0.25);
      const ka = ang + ph;
      const kx = cx - Math.sin(ka) * s * 0.44;
      const ky = cy + Math.cos(ka) * s * 0.44;
      grow(kx, ky, ang + ph * 1.25, s * P.r(0.8, 0.95), depth + 1);
    }
  };
  grow(x, y, 0.15, sz, 0);
  grow(x + sz * 0.5, y - sz * 0.05, -0.5, sz * 0.85, 1);
  shadowUnder(P, x + sz * 0.2, y - sz * 0.05, sz * 1.6, sz * 0.25, 0.2);
  pads.sort((a, b) => a.depth - b.depth);
  const st = { lit: 1, tone: 1 };
  for (const p of pads) {
    const old = p.depth === 0;
    const stressed = !old && P.rnd() < 0.3;
    const base = old ? '#7e7656' : stressed ? '#76825e' : '#5f7d4c';
    const tip = old ? '#9a9670' : stressed ? '#b0a2b4' : '#93b47e';
    st.c = jc(rgb(base), P.r(-0.06, 0.06), P.r(-0.03, 0.03));
    st.c2 = jc(rgb(tip), P.r(-0.08, 0.08), P.r(-0.04, 0.03));
    const facing = P.r(-0.65, 0.65);
    st.nx = facing;
    st.ny = 0.25;
    st.lit = P.r(0.65, 1);
    st.tr = 0.3;
    const w = p.s * 0.78;
    const cx = p.bx - Math.sin(p.ang) * p.s * 0.5;
    const cy = p.by + Math.cos(p.ang) * p.s * 0.5;
    const ca = Math.cos(p.ang);
    const sa = Math.sin(p.ang);
    // pad coordinates (u across, v along, both -1..1) to the screen
    const at = (u, v) => [cx + u * w * 0.42 * ca - v * p.s * 0.46 * sa, cy + u * w * 0.42 * sa + v * p.s * 0.46 * ca];
    const side = Math.sign(facing || 1);
    // The pad is thick: its edge shows as a darker sliver on the side it turns away from.
    const [ex, ey] = at(-side * 0.12, -0.04);
    P.sprout(ex - (cx - p.bx), ey - (cy - p.by), w * 1.02, p.s * 1.01, p.ang, S.PAD, { c: jc(rgb(base), -0.4), c2: jc(rgb(tip), -0.38), lit: st.lit * 0.7, nx: -side * 0.8, ny: 0.1, tone: 0.5 });
    P.sprout(p.bx, p.by, w, p.s, p.ang, S.PAD, st);
    // Modelling: the face swells toward the light, deepens toward its foot and its far edge.
    P.mode(MODE.GLAZE);
    const [hx, hy] = at(side * 0.25, 0.25);
    P.soft(hx, hy, w * 0.32, p.s * 0.3, { c: jc(rgb(tip), 0.28), a: 0.45 }, p.ang);
    const [lx2, ly2] = at(-side * 0.35, -0.45);
    P.soft(lx2, ly2, w * 0.35, p.s * 0.32, { c: jc(rgb(base), -0.3), a: 0.4 }, p.ang);
    P.mode(MODE.PAINT);
    // Areoles in their quincunx: a brown felt dot, a pale tuft of glochids, a spine or two.
    for (let j = -3; j <= 3; j++) {
      for (let i = -3; i <= 3; i++) {
        const u = (i + (j & 1) * 0.5) * 0.3 + P.r(-0.04, 0.04);
        const v = j * 0.26 + P.r(-0.04, 0.04);
        if (u * u + v * v > 0.72) continue;
        const [qx, qy] = at(u, v);
        const r = p.s * 0.02;
        P.disc(qx, qy, r, r * 0.9, { c: '#4a3a28', lit: 0.8 });
        P.disc(qx - sa * r * 0.6, qy + ca * r * 0.6, r * 0.7, r * 0.6, { c: '#e8d8a8', lit: 1, tr: 0.6, ny: 0.5 });
        if (P.rnd() < 0.5) {
          const sa2 = p.ang + P.r(-1.2, 1.2) + Math.PI;
          P.line(qx, qy, qx - Math.sin(sa2) * p.s * 0.09, qy + Math.cos(sa2) * p.s * 0.09, P.px * 1.1, { c: '#efe4c8', lit: 1, tr: 0.8, a: 0.8 });
        }
      }
    }
    // A rim of light round the upper edge and the side the pad turns toward.
    for (let k = 0; k < 16; k++) {
      const t0 = -0.35 + (k / 16) * 3.7;
      const t1 = -0.35 + ((k + 1) / 16) * 3.7;
      const q0 = at(Math.cos(t0) * side * 0.97, Math.sin(t0) * 0.97);
      const q1 = at(Math.cos(t1) * side * 0.97, Math.sin(t1) * 0.97);
      const nx = Math.cos(t0) * side * ca - Math.sin(t0) * sa;
      const ny = Math.cos(t0) * side * sa + Math.sin(t0) * ca;
      P.line(q0[0], q0[1], q1[0], q1[1], p.s * 0.03, { c: jc(rgb(tip), 0.3), lit: 1, nx, ny, tr: 0.4, a: 0.65 * Math.min(1, Math.sin((k / 16) * Math.PI) * 2) });
    }
    // Long spines glinting at the edge.
    for (let k = 0; k < 9; k++) {
      const t = P.r(0, TAU);
      const [qx, qy] = at(Math.cos(t) * 0.92, Math.sin(t) * 0.92);
      const ss = p.s * P.r(0.12, 0.18);
      P.dab(qx, qy, ss, ss, P.r(0, TAU), S.AREOLE, { c: '#efe4c8', c2: '#b8a47e', lit: 1, tr: 0.8, a: 0.45, radial: true, nx: Math.cos(t) * 0.6, ny: Math.sin(t) * 0.6 });
    }
    // Fruit along the top rim of the younger pads.
    if (p.depth >= 2 && P.rnd() < 0.6) {
      const nf = 2 + ((P.rnd() * 3) | 0);
      for (let k = 0; k < nf; k++) {
        const a = p.ang + (k / Math.max(1, nf - 1) - 0.5) * 1.3;
        const fx = cx - Math.sin(a) * p.s * 0.46;
        const fy = cy + Math.cos(a) * p.s * 0.46;
        P.sprout(fx, fy, p.s * 0.2, p.s * 0.28, a, SPR.DISC, { c: '#9a2a40', c2: '#d4506a', lit: 1, nx: -Math.sin(a) * 0.6, ny: 0.6, tr: 0.15 });
        P.dab(fx - Math.sin(a) * p.s * 0.27, fy + Math.cos(a) * p.s * 0.27, p.s * 0.1, p.s * 0.05, a, SPR.DISC, { c: '#6e2030', lit: 0.8 });
      }
    } else if (p.depth === 3 && P.rnd() < 0.35) {
      const a = p.ang + P.r(-0.4, 0.4);
      P.sprout(cx - Math.sin(a) * p.s * 0.44, cy + Math.cos(a) * p.s * 0.44, p.s * 0.42, p.s * 0.42, a, S.BLOSSOM, { c: '#b89a3a', c2: '#f6dc58', lit: 1, tr: 0.7, ny: 0.6 });
    }
  }
}

// Clip a polygon to the half-plane (p - m) . n <= 0.
function clipHalf(poly, mx, my, nx, ny) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = (a[0] - mx) * nx + (a[1] - my) * ny;
    const db = (b[0] - mx) * nx + (b[1] - my) * ny;
    if (da <= 0) out.push(a);
    if ((da <= 0) !== (db <= 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

function inPoly(poly, x, y) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}

// A weathered stone: a rounded outline cut into flat planes (a Voronoi of facets), each its own
// tone and facing, with crisp edges, grit, cracks, lichen and varnish; sand drifted at its foot.
function boulder(P, cx, cy, rx, ry, seed, o = {}) {
  P.seed(seed);
  const d = o.d || 0;
  const base = rgb(o.c || '#c29a74');
  const under = rgb('#7a4e3a');
  const rad = (a) => 1 + 0.09 * (n1(a * 1.7 + seed) - 0.5) * 2 + 0.04 * (n1(a * 5.1 + seed * 2) - 0.5) * 2;
  const outline = [];
  for (let k = 0; k < 44; k++) {
    const a = (k / 44) * TAU;
    let v = Math.sin(a);
    if (v < -0.62) v = -0.62 + (v + 0.62) * 0.15;
    outline.push([Math.cos(a) * rad(a), v * rad(a)]);
  }
  const W = (p) => [cx + p[0] * rx, cy + p[1] * ry];
  const nF = o.facets || 15;
  const facets = [];
  for (let i = 0; i < nF; i++) {
    const a = P.r(0, TAU);
    const r = Math.sqrt(P.rnd()) * 0.95;
    const u = Math.cos(a) * r;
    const v = Math.sin(a) * r * 0.85 + 0.08;
    const fu = clamp(u * 0.95 + P.r(-0.2, 0.2), -0.95, 0.95);
    const fv = clamp(v * 0.95 + P.r(-0.15, 0.15), -0.95, 0.95);
    const form = clamp(0.5 + fv * 0.6 + fu * 0.12);
    let c = jc(base, P.r(-0.12, 0.1) + (form - 0.5) * 0.42, P.r(-0.03, 0.03));
    c = mixc(c, under, clamp(-v - 0.15) * 0.75);
    facets.push({ u, v, nx: fu, ny: fv, c, lit: v < -0.35 ? 0.35 : v < -0.12 ? 0.7 : 1 });
  }
  shadowUnder(P, cx + rx * 0.05, cy - ry * 0.72, rx * 1.3, ry * 0.42, 0.1);
  P.poly(outline.map(W), { c: jc(base, -0.3), d, lit: 0.5 });
  const polys = facets.map((f) => {
    let poly = outline;
    for (const g of facets) {
      if (g === f) continue;
      poly = clipHalf(poly, (f.u + g.u) / 2, (f.v + g.v) / 2, g.u - f.u, g.v - f.v);
      if (poly.length < 3) break;
    }
    return poly;
  });
  const st = { d, tone: 1 };
  facets.forEach((f, i) => {
    const poly = polys[i];
    if (poly.length < 3) return;
    P.poly(poly.map(W), { c: f.c, d, lit: f.lit, nx: f.nx, ny: f.ny });
    // Grit and stain inside the plane, keeping to it.
    let minU = 9, maxU = -9, minV = 9, maxV = -9;
    for (const [u, v] of poly) {
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    const area = (maxU - minU) * (maxV - minV) * rx * ry;
    const n = Math.round(area * (o.dense || 3e5) * 0.5) + 4;
    for (let k = 0; k < n; k++) {
      const u = P.r(minU, maxU);
      const v = P.r(minV, maxV);
      if (!inPoly(poly, u, v)) continue;
      st.c = jc(f.c, (P.rnd() - 0.5) * 0.2 + (v - (minV + maxV) / 2) * 0.15);
      st.c2 = st.c;
      st.nx = f.nx;
      st.ny = f.ny;
      st.lit = f.lit;
      st.a = P.r(0.25, 0.6);
      const sz = Math.min(rx, ry) * P.r(0.03, 0.09);
      P.dab(cx + u * rx, cy + v * ry, sz * 1.6, sz, P.r(-0.2, 0.2), P.pick([SPR.SPECK, SPR.SPECK2, SPR.KNIFE, SPR.HATCH]), st);
    }
    // Edges: the upper lip of each plane catches the light; its lower edge is a dark seam.
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k];
      const b = poly[(k + 1) % poly.length];
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const len = Math.hypot(ex, ey);
      if (len < 1e-4) continue;
      const onRim = Math.hypot(a[0], a[1]) > 0.9 * rad(Math.atan2(a[1], a[0])) && Math.hypot(b[0], b[1]) > 0.9 * rad(Math.atan2(b[1], b[0]));
      const ony = -ex / len; // outward normal (polygon is counter-clockwise)
      const [ax, ay] = W(a);
      const [bx, by] = W(b);
      if (ony > 0.25) P.line(ax, ay, bx, by, P.px * (onRim ? 2.2 : 1.6), { c: jc(f.c, 0.28), d, lit: 1, nx: f.nx, ny: 0.9, a: onRim ? 0.7 : 0.55 }, SPR.DRY);
      else if (!onRim && ony < -0.2) P.line(ax, ay, bx, by, P.px * 1.4, { c: '#4a3024', d, lit: 0.3, a: 0.55 });
    }
  });
  // Weathering has rounded it: broad soft strokes of its own swelling form go over the planes,
  // which now only show faintly through; then fine grain.
  const inside = (u, v) => {
    const a = Math.atan2(v, u);
    const R = rad(a);
    return Math.hypot(u, v) < R * 0.9 && v > -0.56 * R;
  };
  const nS = Math.round(rx * ry * 1.4e5 * (o.dense ? o.dense / 3e5 : 1));
  for (let k = 0; k < nS; k++) {
    const a = P.r(0, TAU);
    const r = Math.sqrt(P.rnd()) * 0.95;
    const u = Math.cos(a) * r;
    const v = Math.sin(a) * r;
    if (!inside(u, v)) continue;
    const nu = u * 0.85;
    const nv = v * 0.85 + 0.12;
    const form = clamp(0.5 + nv * 0.6 + nu * 0.1);
    let c = jc(base, (form - 0.5) * 0.5 + P.r(-0.05, 0.05) + 0.1 * (fbm2(u * 5 + seed, v * 5, 2) - 0.5));
    c = mixc(c, under, clamp(-v - 0.15) * 0.75);
    const sz = Math.min(rx, ry) * P.r(0.14, 0.26);
    P.dab(cx + u * rx, cy + v * ry, sz * 1.3, sz, Math.atan2(nv, nu) + Math.PI / 2, SPR.DAB, { c, c2: jc(c, 0.04), d, lit: v < -0.35 ? 0.4 : v < -0.12 ? 0.75 : 1, nx: nu, ny: nv, a: 0.32, tone: 0.6 });
  }
  const nG = Math.round(rx * ry * 2.2e5 * (o.dense ? o.dense / 3e5 : 1));
  for (let k = 0; k < nG; k++) {
    const u = P.r(-1, 1);
    const v = P.r(-0.6, 1);
    if (!inside(u, v)) continue;
    const sz = Math.min(rx, ry) * P.r(0.04, 0.1);
    P.dab(cx + u * rx, cy + v * ry, sz, sz, P.r(0, TAU), P.rnd() < 0.6 ? SPR.SPECK : SPR.SPECK2, { c: jc(base, P.r(-0.3, 0.2)), d, lit: v < -0.3 ? 0.45 : 1, nx: u * 0.8, ny: v * 0.8, a: P.r(0.3, 0.6) });
  }
  // Cracks with a lit lip.
  for (let k = 0; k < (o.cracks === undefined ? 3 : o.cracks); k++) {
    let u = P.r(-0.6, 0.6);
    let v = 0.85;
    const du = P.r(-0.3, 0.3);
    while (v > -0.55) {
      const u2 = u + du * 0.12 + P.r(-0.07, 0.07);
      const v2 = v - P.r(0.06, 0.14);
      P.line(cx + u * rx, cy + v * ry, cx + u2 * rx, cy + v2 * ry, P.px * P.r(1.2, 2), { c: '#3e2a20', d, lit: 0.4, a: 0.8 });
      P.line(cx + u * rx - P.px * 1.5, cy + v * ry, cx + u2 * rx - P.px * 1.5, cy + v2 * ry, P.px * 1.1, { c: '#ecc79a', d, lit: 1, nx: 0.5, ny: 0.4, a: 0.45 });
      u = u2;
      v = v2;
      if (u * u + v * v > 0.85) break;
    }
  }
  // Lichen on the tops, varnish down the sides.
  for (let k = 0; k < 26; k++) {
    const a = P.r(0.25, Math.PI - 0.25);
    const r = P.r(0.3, 0.85);
    const c = P.rnd() < 0.6 ? '#b4bc94' : '#d98a3a';
    const lx = cx + Math.cos(a) * r * rx;
    const ly = cy + Math.sin(a) * r * ry;
    for (let q = 0; q < 4; q++) P.dab(lx + P.r(-1, 1) * rx * 0.05, ly + P.r(-1, 1) * ry * 0.04, rx * P.r(0.04, 0.09), ry * P.r(0.035, 0.07), P.r(0, 3), q ? SPR.SPECK : SPR.SPECK2, { c: jc(rgb(c), P.r(-0.1, 0.1)), d, lit: 1, ny: 0.6, a: 0.8 });
  }
  P.mode(MODE.GLAZE);
  for (let k = 0; k < 12; k++) {
    const u = P.r(-0.8, 0.8);
    const v = Math.sqrt(Math.max(0, 1 - u * u)) * 0.8;
    P.dab(cx + u * rx, cy + (v - 0.3) * ry, rx * P.r(0.03, 0.06), ry * P.r(0.3, 0.6), 0, SPR.DRY, { c: '#3a2418', a: P.r(0.15, 0.35) });
  }
  P.mode(MODE.PAINT);
  // Sand drifted against its foot, and the grit and flakes it has shed.
  for (let k = 0; k < 40; k++) {
    const u = P.r(-1.05, 1.05);
    P.dab(cx + u * rx, cy - ry * P.r(0.55, 0.68), rx * P.r(0.08, 0.2), ry * 0.06, 0, SPR.HATCH, { c: jc(SAND.near, P.r(-0.06, 0.06)), d, lit: 0.7, ny: 0.6, a: 0.7 });
  }
  for (let k = 0; k < 30; k++) {
    const u = P.r(-1.25, 1.25);
    const gy = cy - ry * P.r(0.6, 0.85);
    const sz = Math.min(rx, ry) * P.r(0.03, 0.09);
    P.dab(cx + u * rx, gy, sz, sz * 0.7, P.r(-0.4, 0.4), P.rnd() < 0.5 ? SPR.ROCK : SPR.ROCK2, { c: jc(base, P.r(-0.2, 0.1)), c2: jc(base, 0.1), d, lit: 0.85, ny: 0.5, tone: 1 });
  }
}

function brittlebush(P, x, y, r, seed) {
  P.seed(seed);
  shadowUnder(P, x, y, r * 1.1, r * 0.25, 0.25);
  P.clump(x, y + r * 0.42, r, r * 0.55, { n: Math.round(r * 5000), spr: [SPR.LEAF, SPR.LEAF2], size: [r * 0.09, r * 0.17], dark: '#5f6a50', mid: '#94a084', light: '#cdd3b8', tr: 0.5, lit: 0.4, jit: 0.6 });
  const n = Math.round(r * 520);
  for (let i = 0; i < n; i++) {
    const a = P.r(0.25, Math.PI - 0.25);
    const sx = x + Math.cos(a) * r * 0.75;
    const sy = y + r * 0.42 + Math.sin(a) * r * 0.4;
    const l = r * P.r(0.3, 0.6);
    const lean = (Math.PI / 2 - a) * 0.5 + P.r(-0.1, 0.1);
    const ex = sx - Math.sin(lean) * l;
    const ey = sy + Math.cos(lean) * l;
    P.line(sx, sy, ex, ey, r * 0.018, { c: '#9aa07a', c2: '#b7b88a', lit: 1, tr: 0.4 });
    const fs = r * P.r(0.09, 0.14);
    P.dab(ex, ey, fs, fs * 0.8, P.r(-0.3, 0.3), SPR.DAISY, { c: '#e6a91e', c2: '#f7d84a', lit: 1, tr: 0.6, ny: 0.6, nx: P.r(-0.3, 0.3) });
  }
}

function cholla(P, x, y, h, seed) {
  P.seed(seed);
  shadowUnder(P, x, y, h * 0.4, h * 0.08, 0.2);
  // Fallen joints scattered at its foot.
  const spineS = { c: '#f6ecc6', c2: '#d2bc84', lit: 1, tr: 1, radial: true, tone: 1 };
  const seg = (x0, y0, x1, y1, w, dead) => {
    P.limb([[x0, y0], [x1, y1]], w, w * 0.92, { c: dead ? '#3e342a' : '#7f8452', lit: dead ? 0.6 : 0.9, tr: dead ? 0 : 0.3 }, { round: 0.9 });
    const L = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.round(L * w * 3.2e5) + 10;
    const nx = -(y1 - y0) / L;
    const ny = (x1 - x0) / L;
    for (let k = 0; k < n; k++) {
      const t = P.r(-0.05, 1.05);
      const side = P.r(-1.1, 1.1);
      const px = lerp(x0, x1, t) + nx * side * w * 0.5;
      const py = lerp(y0, y1, t) + ny * side * w * 0.5;
      const rim = Math.min(1, Math.abs(side));
      const ss = w * P.r(0.35, 0.6);
      spineS.a = dead ? 0.6 : 0.2 + 0.6 * rim * rim;
      spineS.c = dead ? '#6a5a44' : P.rnd() < 0.5 ? '#f4e6b8' : '#e2cc92';
      spineS.c2 = dead ? '#3a3026' : '#c8b07a';
      spineS.nx = nx * side * 0.8;
      spineS.ny = ny * side * 0.8;
      spineS.tr = dead ? 0.3 : 0.8 + 0.2 * rim;
      P.dab(px, py, ss, ss, P.r(0, TAU), S.AREOLE, spineS);
    }
  };
  // Fallen joints at its foot: little balls of pale spines.
  for (let k = 0; k < 7; k++) {
    const gx = x + P.r(-0.6, 0.6) * h;
    const gy = y - P.r(0, 0.1) * h;
    shadowUnder(P, gx, gy - h * 0.01, h * 0.05, h * 0.012, 0.3);
    for (let q = 0; q < 26; q++) {
      const a = P.r(0, TAU);
      const r = Math.sqrt(P.rnd());
      spineS.c = '#efe0b0';
      spineS.c2 = '#b8a070';
      spineS.a = 0.4 + 0.4 * r;
      spineS.tr = 0.8;
      spineS.nx = Math.cos(a) * 0.6;
      spineS.ny = Math.sin(a) * 0.6;
      P.dab(gx + Math.cos(a) * r * h * 0.04, gy + h * 0.02 + Math.sin(a) * r * h * 0.02, h * 0.035, h * 0.035, P.r(0, TAU), S.AREOLE, spineS);
    }
  }
  const tw = h * 0.1;
  seg(x, y, x + 0.004 * h, y + h * 0.3, tw, true);
  seg(x + 0.004 * h, y + h * 0.3, x - 0.01 * h, y + h * 0.52, tw * 0.95, true);
  const hx = x - 0.01 * h;
  const hy = y + h * 0.5;
  for (let i = 0; i < 9; i++) {
    let a = (i / 8 - 0.5) * 2.2 + P.r(-0.2, 0.2);
    let px = hx + P.r(-0.03, 0.03) * h;
    let py = hy + P.r(-0.05, 0.05) * h;
    const segs = 2 + ((P.rnd() * 2) | 0);
    for (let k = 0; k < segs; k++) {
      const l = h * P.r(0.13, 0.18);
      const ex = px - Math.sin(a) * l;
      const ey = py + Math.cos(a) * l;
      seg(px, py, ex, ey, h * P.r(0.075, 0.09), false);
      px = ex;
      py = ey;
      a = a * 0.6 + P.r(-0.5, 0.5);
    }
  }
}

function barrelCactus(P, x, y, h, w, seed) {
  P.seed(seed);
  shadowUnder(P, x, y, w * 0.9, w * 0.2, 0.2);
  const pts = curve([[x + w * 0.05, y - h * 0.08], [x, y + h * 0.45], [x - w * 0.08, y + h]], 10);
  const hw = (t) => {
    const top = t > 0.8 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.8) / 0.205, 2))) : 1;
    return w * 0.5 * (0.88 + 0.12 * Math.sin(Math.PI * t)) * top;
  };
  ribbed(P, pts, hw, { ribs: 11, pal: { ...CACTUS, flank: rgb('#5c7a48'), flank2: rgb('#7c9858'), crest: rgb('#9fb27a') }, areole: w * 0.11, spine: w * 0.26, felt: rgb('#e4d2ae'), spineC: rgb('#c4502e'), pleat: 0.6 });
  // A crown of yellow flowers and fruit.
  const tx = x - w * 0.08;
  const ty = y + h - h * 0.04;
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI;
    const fx = tx + Math.cos(a) * w * 0.3;
    const fy = ty + Math.sin(a) * w * 0.06;
    if (i % 3 === 1) P.sprout(fx, fy, w * 0.12, w * 0.16, (Math.PI / 2 - a) * 0.4, SPR.DISC, { c: '#d9a530', c2: '#f2d060', lit: 1, ny: 0.6 });
    else P.sprout(fx, fy, w * 0.24, w * 0.24, (Math.PI / 2 - a) * 0.5, S.BLOSSOM, { c: '#c9762a', c2: '#f6c84a', lit: 1, tr: 0.6, ny: 0.6 });
  }
}

function hedgehog(P, x, y, s, seed) {
  P.seed(seed);
  shadowUnder(P, x, y, s * 1.3, s * 0.25, 0.25);
  const n = 3 + ((P.rnd() * 4) | 0);
  const stems = [];
  for (let i = 0; i < n; i++) stems.push({ x: x + (i / (n - 1) - 0.5) * s * 1.4 + P.r(-0.1, 0.1) * s, h: s * P.r(0.8, 1.5), lean: P.r(-0.25, 0.25), y: y - P.r(0, 0.15) * s });
  stems.sort((a, b) => b.y - a.y);
  for (const st of stems) {
    const hw0 = s * 0.2;
    const pts = curve([[st.x, st.y], [st.x - Math.sin(st.lean) * st.h * 0.5, st.y + st.h * 0.5], [st.x - Math.sin(st.lean) * st.h, st.y + st.h]], 6);
    const L = st.h;
    ribbed(P, pts, (t) => hw0 * ((1 - t) * L < hw0 ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - ((1 - t) * L) / hw0, 2))) : 1), { ribs: 7, pal: CACTUS, areole: hw0 * 0.45, spine: hw0 * 0.9, felt: rgb('#efe6d0'), spineC: rgb('#c8b890'), pleat: 0.5 });
    if (P.rnd() < 0.55) {
      const fx = st.x - Math.sin(st.lean) * st.h * 0.8 + P.r(-1, 1) * hw0;
      P.sprout(fx, st.y + st.h * 0.75, s * 0.55, s * 0.55, P.r(-0.4, 0.4), S.BLOSSOM, { c: '#8a2a52', c2: '#e2508a', lit: 1, tr: 0.7, ny: 0.6 });
    }
  }
}

function ocotillo(P, x, y, h, seed, fan = 1.15, lean = 0) {
  P.seed(seed);
  shadowUnder(P, x, y, h * 0.12, h * 0.03, 0.2);
  const n = 18;
  const wands = [];
  for (let i = 0; i < n; i++) wands.push({ a: (i / (n - 1) - 0.5) * fan + lean + P.r(-0.07, 0.07), len: h * P.r(0.62, 1), bx: x + P.r(-0.01, 0.01) });
  wands.sort(() => P.rnd() - 0.5);
  const leaf = { tr: 0.75, lit: 1, tone: 1 };
  for (const w of wands) {
    const len = w.len * (1 - Math.abs(w.a) * 0.2);
    const pts = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const aa = w.a * (0.55 + 0.45 * t);
      pts.push([w.bx - Math.sin(aa) * len * t * 0.9, y + Math.cos(aa * 0.8) * len * t]);
    }
    P.limb(pts, 0.0062, 0.0026, { c: '#7d6e5a', lit: 1, tr: 0.1 }, { round: 0.7 });
    const sm = curve(pts, 8);
    const m = sm.length;
    // Leaves along the wand, in little bunches at the spines.
    for (let k = 2; k < m - 6; k++) {
      const [px, py] = sm[k];
      const [qx, qy] = sm[k + 1];
      const da = Math.atan2(-(qx - px), qy - py);
      for (let s = -1; s <= 1; s += 2) {
        if (P.rnd() < 0.25) continue;
        const c = mixc('#5f8a38', '#a9c75c', P.rnd());
        leaf.c = jc(c, -0.15);
        leaf.c2 = c;
        leaf.nx = -s * 0.6;
        leaf.ny = 0.4;
        const ls = P.r(0.006, 0.01);
        P.sprout(px, py, ls * 0.5, ls, da + s * P.r(0.5, 1.0), SPR.LEAF, leaf);
      }
    }
    // Scarlet flower spikes at the tips.
    const tip = sm[m - 1];
    const [ax, ay] = sm[m - 4];
    const ta = Math.atan2(-(tip[0] - ax), tip[1] - ay);
    const fl = P.r(0.03, 0.05);
    P.sprout(ax, ay, fl * 0.55, fl, ta, S.TUBE, { c: '#b82a1c', c2: '#f2702c', lit: 1, tr: 0.85, ny: 0.4, tone: 1 });
    for (let k = 0; k < 5; k++) P.dab(tip[0] + P.r(-0.005, 0.005), tip[1] + P.r(-0.012, 0.004), 0.004, 0.008, ta + P.r(-0.4, 0.4), SPR.PETAL, { c: '#c8321e', c2: '#ff8a3a', lit: 1, tr: 0.9 });
  }
}

function pebbles(P, env, x0, x1, y0, y1, n, seed) {
  P.seed(seed);
  for (let i = 0; i < n; i++) {
    const x = P.r(x0, x1);
    const y = P.r(y0, y1);
    const s = 0.016 * sf(y) * Math.pow(P.rnd(), 1.5) + 0.002;
    const d = gd(y);
    shadowUnder(P, x + s * 0.2, y - s * 0.25, s * 0.8, s * 0.3, 0.3);
    const c = jc(P.pick([ROCK.talus, ROCK.cliff, rgb('#b8a48a'), rgb('#8a7a6a'), rgb('#d8c0a0')]), P.r(-0.1, 0.1));
    P.dab(x, y, s, s * P.r(0.55, 0.8), P.r(-0.3, 0.3), P.rnd() < 0.5 ? SPR.ROCK : SPR.ROCK2, { c, c2: jc(c, 0.15), d, lit: 1, ny: 0.4, tone: 1 });
  }
}

// Mud cracked into plates in a dry hollow: each plate a little raised, its edges lit or shaded.
function crackedEarth(P, cx, cy, rx, ry, seed) {
  P.seed(seed);
  const cw = 0.036;
  const ch = 0.012;
  const ni = Math.ceil(rx / cw) + 1;
  const nj = Math.ceil(ry / ch) + 1;
  // Shared, jittered vertices, so the cracks join into one network of plates.
  const V = [];
  for (let j = -nj; j <= nj; j++) {
    const row = [];
    for (let i = -ni; i <= ni; i++) row.push([cx + (i + P.r(-0.33, 0.33)) * cw, cy + (j + P.r(-0.3, 0.3)) * ch]);
    V.push(row);
  }
  const inE = (p, k = 1) => ((p[0] - cx) / rx) ** 2 + ((p[1] - cy) / ry) ** 2 < k;
  const edges = [];
  for (let j = V.length - 2; j >= 0; j--) {
    for (let i = 0; i < V[j].length - 1; i++) {
      const a = V[j][i];
      const b = V[j][i + 1];
      const c = V[j + 1][i + 1];
      const e = V[j + 1][i];
      const m = [(a[0] + b[0] + c[0] + e[0]) / 4, (a[1] + b[1] + c[1] + e[1]) / 4];
      if (!inE(m, 1 - P.rnd() * 0.35)) continue;
      const d = gd(m[1]);
      const rr = Math.sqrt(((m[0] - cx) / rx) ** 2 + ((m[1] - cy) / ry) ** 2);
      const col = mixc(jc(rgb('#d6ad84'), P.r(-0.08, 0.05), P.r(-0.03, 0.03)), floorCol(m[0], m[1]), smooth(0.55, 1, rr) * 0.8);
      P.poly([a, b, c, e], { c: col, d, lit: 1, ny: 0.7, nx: P.r(-0.15, 0.15), a: 1 - smooth(0.6, 1.0, rr) * 0.6 });
      for (let q = 0; q < 6; q++) P.dab(m[0] + P.r(-0.3, 0.3) * cw, m[1] + P.r(-0.25, 0.25) * ch, cw * 0.3, ch * 0.22, 0, SPR.SPECK, { c: jc(col, P.r(-0.1, 0.06)), d, lit: 1, ny: 0.7, a: 0.45 });
      if (P.rnd() < 0.85) edges.push([a, b]);
      if (P.rnd() < 0.8) edges.push([a, e]);
      if (i === V[j].length - 2) edges.push([b, c]);
      if (j === 0 || P.rnd() < 0.15) edges.push(P.rnd() < 0.5 ? [a, c] : [b, e]);
    }
  }
  for (const [p, q] of edges) {
    if (!inE(p, 1.1) && !inE(q, 1.1)) continue;
    const d = gd(p[1]);
    const ea = 1 - smooth(0.5, 1.05, Math.sqrt(((p[0] - cx) / rx) ** 2 + ((p[1] - cy) / ry) ** 2));
    if (P.rnd() > ea + 0.15) continue;
    const mid = [(p[0] + q[0]) / 2 + P.r(-0.1, 0.1) * cw * 0.3, (p[1] + q[1]) / 2 + P.r(-0.1, 0.1) * ch * 0.3];
    for (const [s, e] of [[p, mid], [mid, q]]) {
      P.line(s[0], s[1] + P.px * 1.2, e[0], e[1] + P.px * 1.2, P.px * 1.3, { c: '#f0d4ac', d, lit: 1, ny: 0.9, a: 0.5 });
      P.line(s[0], s[1], e[0], e[1], P.px * P.r(1.4, 2.4), { c: '#6a4430', d, lit: 0.35, a: 0.75 });
    }
  }
  // Sand drifted back over the rim of the hollow.
  for (let k = 0; k < 160; k++) {
    const t = P.r(0, TAU);
    const r = P.r(0.8, 1.15);
    const x = cx + Math.cos(t) * rx * r;
    const y = cy + Math.sin(t) * ry * r;
    P.dab(x, y, P.r(0.008, 0.02), P.r(0.002, 0.004), 0, SPR.HATCH, { c: jc(floorCol(x, y), P.r(-0.05, 0.05)), d: gd(y), lit: 1, ny: 0.6, a: P.r(0.5, 0.85) });
  }
}


/* ---------- spring flowers in the foreground, and cloud shadows on the plain ---------- */

// Desert marigold (yellow, on grey-green mounds), lupine (violet spikes), globemallow (orange cups).
function wildflowers(P, env, seed) {
  P.seed(seed);
  const n = Math.round(260 * (env.x1 - env.x0));
  const leaf = { tr: 0.5, lit: 0.8, ny: 0.4, tone: 1 };
  const fl = { lit: 1, tr: 0.6, ny: 0.5, tone: 1 };
  for (let i = 0; i < n; i++) {
    const x = P.r(env.x0 - 0.02, env.x1 + 0.02);
    const y = Math.pow(P.rnd(), 1.3) * 0.13;
    const drift = fbm2(x * 3.3 + 7, y * 18, 3);
    if (drift < 0.5) continue;
    if (Math.abs(x + 0.03) < 0.2 && y < 0.07 && P.rnd() < 0.7) continue; // keep the middle calm
    const sc = 0.55 + 0.45 * gs(y) * gs(y);
    const d = gd(y);
    leaf.d = d;
    fl.d = d;
    const kind = drift > 0.66 ? 1 : P.rnd() < 0.7 ? 0 : 2;
    if (kind === 1) {
      // Lupine: a few spikes of pea flowers over palmate leaves.
      for (let k = 0; k < 6; k++) {
        const c = mixc('#5e7a4c', '#8aa66a', P.rnd());
        leaf.c = jc(c, -0.15);
        leaf.c2 = c;
        P.sprout(x + P.r(-0.008, 0.008) * sc, y, 0.008 * sc, 0.012 * sc, P.r(-1.2, 1.2), SPR.SPRIG, leaf);
      }
      const ns = 1 + ((P.rnd() * 3) | 0);
      for (let k = 0; k < ns; k++) {
        const sx = x + P.r(-0.007, 0.007) * sc;
        const h = P.r(0.022, 0.04) * sc;
        const lean = P.r(-0.15, 0.15);
        for (let j = 0; j < 9; j++) {
          const f = j / 8;
          const px = sx - Math.sin(lean) * h * f;
          const py = y + 0.006 * sc + h * f;
          const c = mixc('#6a4aa8', '#b8a2e0', f * 0.8 + P.r(0, 0.2));
          fl.c = jc(c, -0.1);
          fl.c2 = c;
          const s = 0.0055 * sc * (1 - f * 0.55);
          P.dab(px - s * 0.4, py, s, s * 0.75, 0.6, SPR.PETAL, fl);
          P.dab(px + s * 0.4, py, s, s * 0.75, -0.6, SPR.PETAL, fl);
        }
      }
    } else if (kind === 0) {
      // Desert marigold: a woolly mound and bright daisies held above it on bare stalks.
      const r = 0.012 * sc * P.r(0.8, 1.3);
      for (let k = 0; k < 10; k++) {
        const c = mixc('#8f9a78', '#c2c8a8', P.rnd());
        leaf.c = jc(c, -0.12);
        leaf.c2 = c;
        P.sprout(x + P.r(-1, 1) * r, y, r * 0.4, r * 0.8, P.r(-1, 1), SPR.LEAF2, leaf);
      }
      const nf = 2 + ((P.rnd() * 4) | 0);
      for (let k = 0; k < nf; k++) {
        const fx = x + P.r(-1.3, 1.3) * r;
        const fy = y + r * P.r(1.2, 2.4);
        P.line(fx, y + r * 0.3, fx, fy, P.px * 1.2, { c: '#a8ae88', lit: 1, d, tr: 0.4 });
        const s = r * P.r(0.8, 1.1);
        fl.c = '#e8b420';
        fl.c2 = '#f8dc52';
        P.dab(fx, fy, s, s * 0.7, P.r(-0.2, 0.2), SPR.DAISY, fl);
      }
    } else {
      // Globemallow: an open spray of small apricot cups.
      const h = P.r(0.02, 0.035) * sc;
      for (let k = 0; k < 4; k++) {
        const a = P.r(-0.5, 0.5);
        const ex = x - Math.sin(a) * h;
        const ey = y + Math.cos(a) * h;
        P.line(x, y, ex, ey, P.px * 1.2, { c: '#9aa080', lit: 1, d, tr: 0.4 });
        for (let j = 0; j < 4; j++) {
          const f = 0.5 + j * 0.15;
          const s = 0.005 * sc;
          fl.c = '#d8642a';
          fl.c2 = '#f4a058';
          P.dab(lerp(x, ex, f) + P.r(-0.002, 0.002), lerp(y, ey, f), s, s * 0.8, 0, SPR.FLOWER, fl);
        }
      }
    }
  }
}

// Shadows of passing clouds: broad, soft-edged, flattened by distance, lying over everything they cross.
function cloudShadows(P, env) {
  P.mode(MODE.LIGHT);
  P.seed(950);
  const patch = (x, y, rx, ry, n) => {
    for (let k = 0; k < n; k++) {
      const a = P.r(0, TAU);
      const r = Math.sqrt(P.rnd()) * 0.7;
      P.soft(x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r, rx * P.r(0.35, 0.6), ry * P.r(0.4, 0.7), { lit: 0.32, a: 0.55 });
    }
  };
  patch(-0.08, 0.198, 0.3, 0.022, 26);
  patch(0.62, 0.232, 0.2, 0.01, 16);
  patch(-0.72, 0.36, 0.16, 0.09, 20);
  patch(0.3, 0.142, 0.24, 0.026, 20);
  P.mode(MODE.PAINT);
}

/* ---------- dust in the air at the feet of the mesas ---------- */

function dust(P, env) {
  P.mode(MODE.DEPTH);
  P.seed(901);
  for (let x = env.x0 - 0.2; x < env.x1 + 0.2; x += 0.06) {
    P.soft(x + P.r(-0.03, 0.03), 0.232 + P.r(-0.006, 0.006), P.r(0.12, 0.2), P.r(0.024, 0.036), { d: 0.58, a: P.r(0.3, 0.5) });
  }
  for (let x = env.x0 - 0.2; x < env.x1 + 0.2; x += 0.08) {
    P.soft(x + P.r(-0.04, 0.04), 0.21 + P.r(-0.008, 0.008), P.r(0.14, 0.22), P.r(0.015, 0.022), { d: 0.42, a: P.r(0.25, 0.4) });
  }
  // Thin layers of dust lying along the plain, one above another.
  for (const [ly, ld, la] of [[0.198, 0.3, 0.3], [0.212, 0.45, 0.35], [0.224, 0.55, 0.3], [0.238, 0.7, 0.35], [0.25, 0.8, 0.3]]) {
    for (let x = env.x0 - 0.2; x < env.x1 + 0.2; x += 0.05) P.soft(x + P.r(-0.02, 0.02), ly + P.r(-0.002, 0.002), P.r(0.1, 0.18), 0.0035, { d: ld, a: la * P.r(0.6, 1.2) });
  }
  P.mode(MODE.PAINT);
}

/* ---------- moving things ---------- */

// Reused styles (animate runs every frame).
const A = {
  moon: { c: '#e6eeff', d: 0.99, lit: 1, tr: 1, a: 1, tone: 1 },
  moonHalo: { c: '#e8e4f4', d: 0.99, lit: 1, tr: 1, a: 1 },
  eye: { c: '#ffe27a', d: 0, lit: 0, em: 1, a: 1 },
  owl: { c: '#8a7a68', d: 0, lit: 0.6, a: 1 },
  brow: { c: '#e8e0d0', d: 0, lit: 0.9, a: 1 },
  coy: { c: '#8a7a64', c2: '#a89678', d: 0, lit: 0.8, nx: 0.2, ny: 0.1, a: 1, tone: 1 },
  coyRim: { c: '#f0ece4', c2: '#ffffff', d: 0, lit: 1, nx: -0.7, ny: 0.6, a: 1, tone: 0.3 },
  flame: { c: '#ff7a20', c2: '#ffd070', d: 0, lit: 0, em: 1, a: 1, tone: 1 },
  smoke: { c: '#b8aca0', d: 0, lit: 0.8, a: 0.2 },
  env: { c: '#000', c2: '#000', d: 0.6, lit: 1, nx: 0, ny: 0.3, a: 1, tone: 1 },
  band: { c: '#000', c2: '#000', d: 0.6, lit: 1, nx: 0, ny: 0.3, a: 1, tone: 1 },
  hawk: { c: '#6a4e38', c2: '#c8a888', d: 0.25, lit: 0.9, ny: -0.3, a: 1, tone: 1 },
  liz: { c: '#d4b878', c2: '#4e6e62', d: 0, lit: 1, ny: 0.6, nx: 0.2, a: 1, tone: 1 },
  shade: { c: '#221838', d: 0, lit: 0, a: 1, tone: 0 },
};
const BALLOONS = [
  { x: -0.62, y: 0.74, s: 0.05, sp: 0.0016, c: '#b8492e', b: '#ecd9b0', d: 0.55, ph: 0 },
  { x: 0.05, y: 0.84, s: 0.034, sp: 0.0012, c: '#3f7f86', b: '#e8d6a8', d: 0.66, ph: 2.1 },
  { x: 0.7, y: 0.68, s: 0.026, sp: 0.0009, c: '#c9962e', b: '#7a3e52', d: 0.74, ph: 4.2 },
];

function moonPos(env) {
  return [Math.max(-0.58, env.x0 + 0.1), env.portrait ? 0.86 : 0.8, 0.024];
}

// What casts the long shadows the moving light swings round: [x, y, height, width, strength].
let castCache = null;
function casters(env) {
  if (castCache && castCache.W === env.W) return castCache.list;
  const xs = saguaroX(env);
  const lx = leftX(env);
  const list = [[xs, 0.03, 0.87, 0.085, 1], [lx + 0.28, 0.085, 0.17, 0.1, 0.8], [lx, 0.02, 0.13, 0.26, 1], [lx - 0.2, 0.075, 0.24, 0.17, 0.8], [xs - 0.13, 0.012, 0.1, 0.075, 1], [CAMP.x - 0.6 * CAMP.m, CAMP.y, 1.4 * CAMP.m, 2.6 * CAMP.m, 1]];
  const [ox, oLeft] = ocoX(env);
  list.push(oLeft ? [ox, 0.05, 0.3, 0.15, 0.45] : [ox, 0.045, 0.42, 0.2, 0.45]);
  for (const [x, y, k] of SAGUAROS) {
    const h = 1.05 * sf(y) * k;
    if (h > 0.03) list.push([x, y, h, h * 0.3, 1]);
  }
  for (const c of creosoteList()) if (c.y < 0.245 && c.x > env.x0 - 0.3 && c.x < env.x1 + 0.3) list.push([c.x, c.y, c.h, c.h * 1.3, 0.8]);
  for (const t of washTrees(env)) list.push([t.x, t.y, t.h, t.h * 0.9, 0.8]);
  castCache = { W: env.W, list };
  return list;
}

/* ---------- the painting ---------- */

export default {
  key: 'desert',
  look: (env) => ({
    haze: 0.82,
    hazeAt: 0.3,
    hazeGold: 0.2,
    nightLift: 0.22,
    sway: 1.2,
    rays: 0.75,
    bloom: 0.45,
    lamp: '#ffa24e',
    flicker: 0.6,
    moon: [moonPos(env)[0], moonPos(env)[1], 0.0004, 3.6],
  }),
  sprites,
  *paint(P, env) {
    farRange(P, env, 0, { f: 2.2, levels: 4, amp: 0.05, lift: 0.004, d: 0.97, cb: '#c9927a', ct: '#d6a58a', band: '#e8c2a0', dark: '#9c6a5c', lip: '#f0cfa8' });
    farRange(P, env, 1, { f: 1.7, levels: 3, amp: 0.06, lift: -0.004, d: 0.9, cb: '#b97a62', ct: '#c98d6e', band: '#e1b08c', dark: '#8d5546', lip: '#efc29a' });
    yield;
    floor(P, env);
    yield;
    floorTexture(P, env);
    washBed(P, env);
    yield;
    const mesas = [
      // Mid-far: a low hazy mesa behind the timer, a long one on the right.
      { xa: -0.16, xb: 0.1, top: 0.33, base: 0.243, capU: 0.45, lw: 0.07, rw: 0.09, endR: 0.012, endL: 0.0, s: 0.0045, seed: 11, dk: 0.75, slump: [-1, -0.012, 0.2] },
      { xa: 0.8, xb: 1.5, top: 0.385, base: 0.236, capU: 0.45, lw: 0.11, rw: 0.08, endR: 0, endL: 0.03, s: 0.0045, seed: 12, dk: 0.7, tower: [-1, 0.022, -0.02, -0.05] },
      // Mid: the great mesa on the left, the mitten butte on the right.
      { xa: -0.62, xb: -0.375, top: 0.495, base: 0.222, capU: 0.44, lw: 0.1, rw: 0.08, endR: 0.026, endL: 0.0, s: 0.0042, seed: 21, alcoves: [[-0.555, 0.22, 0.062, 0.2], [-0.47, 0.08, 0.036, 0.14]], dk: 0.55, tower: [1, 0.03, -0.026, 0.07], slump: [-1, -0.03, 0.3] },
      { xa: 0.25, xb: 0.4, top: 0.455, base: 0.226, capU: 0.47, lw: 0.09, rw: 0.1, endR: 0.0, endL: 0.03, s: 0.0042, seed: 22, alcoves: [[0.335, 0.16, 0.05, 0.17]], dk: 0.6, slump: [1, -0.022, -0.25] },
      // The mitten's thumb, and a lower step at the right end of the great mesa.
      { xa: 0.207, xb: 0.226, top: 0.405, base: 0.2255, capU: 0.62, lw: 0.035, rw: 0.015, endR: 0, endL: 0.008, s: 0.0038, seed: 23, dk: 0.6 },
      { xa: -0.345, xb: -0.3, top: 0.41, base: 0.2235, capU: 0.5, lw: 0.02, rw: 0.12, endR: 0.022, endL: 0, s: 0.0042, seed: 24, dk: 0.55 },
    ];
    for (const m of mesas) m.d = gd(m.base) * m.dk;
    const items = plain(P, env, mesas);
    for (let i = 0; i < items.length; i++) {
      items[i].f();
      if (i % 40 === 39) yield;
    }
    dust(P, env);
    cloudShadows(P, env);
    campLight(P);
    yield;
    yield* foreground(P, env);
  },
  animate(D, env, t, light) {
    // Long shadows: away from the sun, stretching as it sinks, gone with it.
    const sunUp = smooth(-0.04, 0.06, light.elevation);
    const moonUp = 1 - smooth(0.02, 0.15, light.day);
    if (sunUp > 0.01 || moonUp > 0.01) {
      // By day the sun casts them; at night the moon, high in the west, casts softer ones.
      const byMoon = sunUp <= 0.01;
      const sx = byMoon ? moonPos(env)[0] : (light.sun[0] - 0.5) * env.W;
      const kLen = byMoon ? 0.7 : Math.min(4.2, 0.26 / Math.max(light.elevation, 0.055));
      const str = byMoon ? 1.05 * moonUp : sunUp;
      for (const [x, y, h, w, k] of casters(env)) {
        let dx = x - sx;
        let dy = (y - HZ) * 1.6;
        const l = Math.hypot(dx, dy) || 1;
        dx /= l;
        dy /= l;
        const L = h * kLen * (0.35 + 0.65 * Math.abs(dx));
        A.shade.a = 0.4 * str * k;
        A.shade.d = gd(y);
        D.sprout(x + dx * w * 0.1, y + 0.002, w, L, Math.atan2(-dx, dy), S.SHADOW, A.shade);
      }
    }
    const night = 1 - smooth(0.04, 0.2, light.day);
    const lamps = 1 - smooth(0.2, 0.7, light.day);
    // The crescent moon, as light: the bright sliver, the faint ashen disc, a small halo. (The
    // engine's own moon is kept tiny: it is only where the moonlight comes from.)
    const nv = 1 - smooth(0, 0.3, light.day + light.golden * 0.35);
    if (nv > 0.01) {
      const [mx, my, mr] = moonPos(env);
      const ds = (mr * 2) / 0.86;
      D.mode(MODE.GLOW);
      A.moonHalo.a = 0.1 * nv;
      D.soft(mx + mr * 0.3, my - mr * 0.2, mr * 3.5, mr * 3.5, A.moonHalo);
      A.moonHalo.a = 0.12 * nv;
      D.disc(mx, my, mr, mr, A.moonHalo);
      A.moon.a = nv;
      D.dab(mx, my, ds, ds, 0, S.CRESCENT, A.moon);
      D.dab(mx, my, ds, ds, 0, S.CRESCENT, A.moon);
      D.dab(mx, my, ds, ds, 0, S.CRESCENT, A.moon);
      D.mode(MODE.PAINT);
    }
    if (night > 0.02) {
      // The elf owl at the door of its hole, eyes shining; it blinks.
      const ox = OWL.x(env);
      A.owl.a = night;
      D.disc(ox, OWL.y - OWL.s * 0.1, OWL.s * 0.85, OWL.s * 0.95, A.owl);
      A.brow.a = night;
      D.disc(ox - OWL.s * 0.36, OWL.y + OWL.s * 0.42, OWL.s * 0.3, OWL.s * 0.1, A.brow, 0.3);
      D.disc(ox + OWL.s * 0.36, OWL.y + OWL.s * 0.42, OWL.s * 0.3, OWL.s * 0.1, A.brow, -0.3);
      const blink = (t % 7.3) < 0.18 ? 0.12 : 1;
      A.eye.a = night;
      D.mode(MODE.GLOW);
      for (const sx of [-1, 1]) {
        D.disc(ox + sx * OWL.s * 0.42, OWL.y + OWL.s * 0.15, OWL.s * 0.22, OWL.s * 0.22 * blink, A.eye);
        A.eye.a = night * 0.45 * blink;
        D.soft(ox + sx * OWL.s * 0.42, OWL.y + OWL.s * 0.15, OWL.s * 0.6, OWL.s * 0.6, A.eye);
        A.eye.a = night;
      }
      D.mode(MODE.PAINT);
      // The coyote on its rocks, singing now and then.
      const cyc = t % 14;
      const howl = smooth(0, 1.2, cyc) * (1 - smooth(5.5, 7, cyc));
      const cs = 0.07;
      const bx = leftX(env) + 0.03;
      const by = 0.068 + 0.08 * 0.95;
      A.coy.a = night;
      const b0 = by - 0.09 * cs;
      const hr = -0.1 - howl * 0.9;
      // a rim of moonlight on its back and head (the moon is up to the left), then the animal
      A.coyRim.a = night * 0.8;
      D.sprout(bx - cs * 0.025, b0 + cs * 0.02, cs * 0.8, cs, 0, S.COYOTE, A.coyRim);
      D.sprout(bx - 0.069 * cs - cs * 0.025, b0 + 0.68 * cs + cs * 0.02, cs * 0.5, cs * 0.5, hr, S.CHEAD, A.coyRim);
      D.sprout(bx, b0, cs * 0.8, cs, 0, S.COYOTE, A.coy);
      D.sprout(bx - 0.069 * cs, b0 + 0.68 * cs, cs * 0.5, cs * 0.5, hr, S.CHEAD, A.coy);
    }
    // By day a collared lizard basks on the big stone, doing its push-ups now and then.
    const la = smooth(0.25, 0.5, light.day);
    if (la > 0.01) {
      const pu = Math.max(0, Math.sin(t * 9)) * smooth(0, 0.3, (t % 6) < 1.4 ? 1 : 0);
      A.liz.a = la;
      D.dab(leftX(env) + 0.06, 0.068 + 0.08 * 0.93 + 0.075 * 0.065, 0.075, 0.075, 0.06 + pu * 0.06, S.LIZARD, A.liz);
    }
    // The campfire: flames licking, sparks, its smoke leaning off on the breeze.
    const fx = CAMP.fx;
    const fy = CAMP.fy;
    const fs = CAMP.m;
    if (lamps > 0.02) {
      D.mode(MODE.GLOW);
      // a warm glow in the air round the fire, breathing with it
      const br = 0.85 + 0.15 * Math.sin(t * 5.3) * Math.sin(t * 2.1);
      A.flame.a = lamps * 0.16 * br;
      D.soft(fx, fy + fs * 0.5, fs * 2.6, fs * 1.6, A.flame);
      for (let i = 0; i < 5; i++) {
        const fl = 0.75 + 0.25 * Math.sin(t * (7 + i * 2.3) + i * 1.7) * Math.sin(t * 3.1 + i);
        A.flame.a = lamps * 0.9;
        D.sprout(fx + (i - 2) * fs * 0.1, fy, fs * 0.3, fs * 0.85 * fl, Math.sin(t * 2.3 + i) * 0.15, S.FLAME, A.flame);
      }
      // sparks wandering up
      for (let i = 0; i < 12; i++) {
        const k = (t * (0.45 + (i % 4) * 0.08) + i * 0.29) % 1;
        A.flame.a = lamps * (1 - k) * (1 - k);
        const r = fs * (0.045 - 0.025 * k);
        D.disc(fx + Math.sin(t * 1.3 + i * 2.1) * fs * 0.5 * k + k * fs * 0.6, fy + fs * (0.5 + k * 3.4), r, r, A.flame);
      }
      D.mode(MODE.PAINT);
    }
    for (let i = 0; i < 7; i++) {
      const k = (t * 0.06 + i / 7) % 1;
      A.smoke.a = 0.22 * (1 - k) * smooth(0, 0.1, k);
      D.soft(fx + k * fs * 2.2 + Math.sin(t * 0.4 + i) * fs * 0.2, fy + fs * (0.6 + k * 4.5), fs * (0.25 + k * 0.9), fs * (0.2 + k * 0.6), A.smoke);
    }
    // Three balloons drifting over the desert while it is light.
    const da = smooth(0.05, 0.35, light.day);
    if (da > 0.01) {
      const span = env.x1 - env.x0 + 0.3;
      for (const b of BALLOONS) {
        const x = env.x0 - 0.15 + ((((b.x - env.x0 + 0.15 + t * b.sp) % span) + span) % span);
        const y = b.y + Math.sin(t * 0.11 + b.ph) * 0.01;
        A.env.c = b.c;
        A.env.c2 = b.c;
        A.env.d = b.d;
        A.env.a = da;
        D.dab(x, y, b.s, b.s * 1.25, 0, S.BALLOON, A.env);
        A.band.c = b.b;
        A.band.c2 = b.b;
        A.band.d = b.d;
        A.band.a = da;
        D.dab(x, y, b.s, b.s * 1.25, 0, S.BAND, A.band);
      }
      // A red-tail circling high over the great saguaro.
      const ha = smooth(0.3, 0.6, light.day);
      if (ha > 0.01) {
        const a = t * 0.16;
        const hx = saguaroX(env) - 0.08 + Math.cos(a) * 0.11;
        const hy = 0.86 + Math.sin(a) * 0.035;
        const bank = Math.cos(a) * 0.35;
        A.hawk.a = ha;
        D.dab(hx, hy, 0.034 * (0.85 + 0.15 * Math.abs(Math.sin(a))), 0.02, bank + Math.sin(a) * 0.15, S.HAWK, A.hawk);
      }
    }
  },
};

function* foreground(P, env) {
  const xs = saguaroX(env);
  const lx = leftX(env);
  crackedEarth(P, -0.04, 0.048, 0.2, 0.034, 41);
  pebbles(P, env, env.x0, env.x1, 0.0, 0.12, Math.round(220 * env.W), 43);
  // Sparse small grass over the near ground.
  P.seed(45);
  for (let i = 0; i < 60 * env.W; i++) {
    const x = P.r(env.x0, env.x1);
    const y = P.r(0.02, 0.12);
    if (fbm2(x * 6, y * 30, 2) < 0.5) continue;
    grassTuft(P, x, y, 0.06 * sf(y) * P.r(0.5, 1.1), gd(y));
  }
  yield;
  wildflowers(P, env, 47);
  tracks(P, [[lx + 0.14, 0.012], [lx + 0.32, 0.03], [lx + 0.46, 0.05], [lx + 0.6, 0.075], [lx + 0.72, 0.1]], 26, 48);
  hedgehog(P, -0.13, 0.098, 0.02, 51);
  hedgehog(P, 0.17, 0.09, 0.022, 52);
  // The left-hand garden: prickly pear behind, the big stone, cholla, brittlebush in front.
  pricklyPear(P, lx - 0.2, 0.075, 0.085, 53);
  grassClump(P, lx - 0.3, 0.06, 7, 0.05, 0.07, 54);
  yield;
  cholla(P, lx + 0.28, 0.085, 0.17, 59);
  grassClump(P, lx + 0.2, 0.07, 5, 0.04, 0.06, 56);
  boulder(P, lx + 0.15, 0.045, 0.045, 0.03, 58);
  yield;
  boulder(P, lx, 0.068, 0.13, 0.08, 55);
  shadowUnder(P, lx + 0.06, 0.068 + 0.08 * 0.93, 0.03, 0.004, 0.2);
  yield;
  brittlebush(P, lx + 0.24, 0.02, 0.07, 57);
  grassClump(P, lx - 0.12, 0.0, 8, 0.07, 0.09, 60);
  yield;
  // Around the great saguaro.
  brittlebush(P, xs + 0.12, 0.07, 0.05, 62);
  grassClump(P, xs - 0.02, 0.025, 6, 0.05, 0.07, 64);
  greatSaguaro(P, env);
  yield;
  const [ox, oLeft] = ocoX(env);
  if (oLeft) ocotillo(P, ox, 0.05, 0.36, 61, 0.7, 0.25);
  else ocotillo(P, ox, 0.045, 0.5, 61);
  grassClump(P, ox, 0.035, 6, 0.06, 0.07, 66);
  yield;
  boulder(P, xs + 0.24, 0.022, 0.05, 0.032, 68);
  barrelCactus(P, xs - 0.13, 0.012, 0.1, 0.075, 63);
  hedgehog(P, xs + 0.15, 0.028, 0.028, 65);
  grassClump(P, xs - 0.22, 0.0, 6, 0.05, 0.08, 67);
  grassClump(P, xs + 0.32, -0.005, 6, 0.05, 0.09, 69);
}

// A coyote's trail across the near sand: pad and four toes per print, pressed in, lit on the far rim.
function tracks(P, pts, n, seed) {
  P.seed(seed);
  const path = curve(pts, 12);
  for (let i = 0; i < n; i++) {
    const t = (i + P.r(-0.15, 0.15)) / n;
    const k = clamp(t) * (path.length - 1);
    const j = Math.min(path.length - 2, Math.floor(k));
    const f = k - j;
    const x = lerp(path[j][0], path[j + 1][0], f);
    const y = lerp(path[j][1], path[j + 1][1], f);
    const ang = Math.atan2(path[j + 1][1] - path[j][1], path[j + 1][0] - path[j][0]);
    const side = i % 2 ? 1 : -1;
    const s = 0.011 * (0.6 + 0.4 * gs(y));
    const px = x - Math.sin(ang) * side * s * 0.7;
    const py = y + Math.cos(ang) * side * s * 0.3;
    const d = gd(py);
    const dark = { c: '#9a6646', d, lit: 0.45, a: 0.8 };
    const rim = { c: '#f0d0a4', d, lit: 1, ny: 0.9, a: 0.7 };
    P.disc(px, py + s * 0.12, s * 0.42, s * 0.16, rim);
    P.disc(px, py, s * 0.4, s * 0.16, dark);
    for (let q = 0; q < 4; q++) {
      const a = ang + (q - 1.5) * 0.42;
      const tx = px + Math.cos(a) * s * 0.62;
      const ty = py + Math.sin(a) * s * 0.22 + s * 0.1;
      P.disc(tx, ty + s * 0.06, s * 0.14, s * 0.07, rim);
      P.disc(tx, ty, s * 0.13, s * 0.065, dark);
    }
  }
}

// The left-hand garden's stone: the lizard basks on it by day, the coyote sings from it at night.
function leftX(env) {
  return env.portrait ? env.x0 + 0.1 : Math.max(-0.63, env.x0 + 0.14);
}

// The ocotillo frames the right edge when there is room beside the saguaro, else the left.
function ocoX(env) {
  if (!env.portrait && env.x1 - 0.08 > saguaroX(env) + 0.22) return [Math.min(0.8, env.x1 - 0.08), false];
  return [env.x0 + 0.01, true];
}
function grassClump(P, x, y, n, spread, h, seed) {
  P.seed(seed);
  for (let i = 0; i < n; i++) {
    const yy = y + P.r(-0.3, 0.5) * spread * 0.3;
    grassTuft(P, x + P.g() * spread * 0.5, yy, h * P.r(0.55, 1.1), gd(Math.max(0, yy)));
  }
}
