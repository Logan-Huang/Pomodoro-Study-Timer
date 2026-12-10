// The brush sheet: an 8x8 atlas of 128 px sprites the painter stamps (ids in kit.js SPR). Each is
// drawn here with canvas 2D in grey and alpha: alpha is where the brush puts paint, and the grey is
// its grain (T(0.5) leaves the dab's colour alone, lighter lifts it, darker deepens it), which is
// what makes a stamped leaf or stroke look painted rather than cut out.
//
// A sprite is drawn in a box from -1 to 1 with +y up, base at the bottom (a leaf's stem end, a
// blade's root) and tip at the top. A painting adds its own with `sprites: [(g, T, R) => { ... }]`:
// g = the 2D context, T(grey, alpha) = a fill/stroke style, R() = a seeded random number 0..1.

export const ATLAS_SIZE = 1024;
export const ATLAS_N = 8; // cells per side
const CELL = ATLAS_SIZE / ATLAS_N;
const INSET = 0.86; // sprites stay inside this much of their cell (keeps mip levels from bleeding)

const T = (v, a = 1) => {
  const c = Math.round(Math.max(0, Math.min(1, v)) * 255);
  return `rgba(${c},${c},${c},${a})`;
};

function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    let t = (s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- shared shapes ---------- */

// An almond leaf from (0,-len) to (0,len), `wid` at its widest (a fraction `belly` of the way up).
function leafPath(g, len, wid, belly = 0.45, lean = 0) {
  const by = -len + 2 * len * belly;
  g.beginPath();
  g.moveTo(0, -len);
  g.bezierCurveTo(-wid * 1.25, by - len * 0.35, -wid * 0.9 + lean, by + len * 0.55, lean, len);
  g.bezierCurveTo(wid * 0.9 + lean, by + len * 0.55, wid * 1.25, by - len * 0.35, 0, -len);
  g.closePath();
}

function leaf(g, len, wid, tone = 0.5, belly = 0.45, lean = 0) {
  const gr = g.createLinearGradient(0, -len, 0, len);
  gr.addColorStop(0, T(tone - 0.14));
  gr.addColorStop(0.6, T(tone + 0.02));
  gr.addColorStop(1, T(tone + 0.16));
  leafPath(g, len, wid, belly, lean);
  g.fillStyle = gr;
  g.fill();
  // One half a little darker, a pale midrib.
  g.save();
  leafPath(g, len, wid, belly, lean);
  g.clip();
  g.fillStyle = T(0.2, 0.16);
  g.fillRect(0, -len, wid * 2, len * 2);
  g.restore();
  g.strokeStyle = T(tone + 0.3, 0.55);
  g.lineWidth = Math.max(0.02, wid * 0.1);
  g.beginPath();
  g.moveTo(0, -len * 0.9);
  g.quadraticCurveTo(lean * 0.5, 0, lean, len * 0.8);
  g.stroke();
}

function at(g, x, y, rot, sc, fn) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(sc, sc);
  fn();
  g.restore();
}

function blade(g, x, rot, len, wid, tone, curl) {
  g.save();
  g.translate(x, -0.98);
  g.rotate(rot);
  const gr = g.createLinearGradient(0, 0, 0, len);
  gr.addColorStop(0, T(tone - 0.2));
  gr.addColorStop(1, T(tone + 0.2));
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(-wid, 0);
  g.quadraticCurveTo(-wid * 0.6 + curl * 0.5, len * 0.55, curl, len);
  g.quadraticCurveTo(wid * 0.9 + curl * 0.5, len * 0.5, wid, 0);
  g.closePath();
  g.fill();
  g.restore();
}

function twigs(g, R, x, y, ang, len, w, lvl) {
  const ex = x - Math.sin(ang) * len;
  const ey = y + Math.cos(ang) * len;
  g.strokeStyle = T(0.42 + R() * 0.16);
  g.lineWidth = w;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo((x + ex) / 2 + (R() - 0.5) * len * 0.25, (y + ey) / 2, ex, ey);
  g.stroke();
  if (lvl <= 0) return;
  const kids = 2 + (R() < 0.4 ? 1 : 0);
  for (let i = 0; i < kids; i++) {
    twigs(g, R, lvl > 1 && R() < 0.3 ? (x + ex) / 2 : ex, lvl > 1 && R() < 0.3 ? (y + ey) / 2 : ey, ang + (i / (kids - 1) - 0.5) * 1.3 + (R() - 0.5) * 0.5, len * (0.55 + R() * 0.25), w * 0.66, lvl - 1);
  }
}

function rock(g, R, n) {
  // A convex outline, then three planes: lit top, mid flank, dark flank; a crack or two.
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.2832 + (R() - 0.5) * 0.5;
    const r = 0.72 + R() * 0.26;
    pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.82 - 0.08]);
  }
  const path = () => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  };
  path();
  g.fillStyle = T(0.42);
  g.fill();
  g.save();
  path();
  g.clip();
  const kx = (R() - 0.5) * 0.5;
  g.fillStyle = T(0.74);
  g.beginPath();
  g.moveTo(-1, 1);
  g.lineTo(1, 1);
  g.lineTo(1, 0.25 + R() * 0.2);
  g.lineTo(kx, 0.02 + R() * 0.2);
  g.lineTo(-1, 0.3 + R() * 0.25);
  g.fill();
  g.fillStyle = T(0.24);
  g.beginPath();
  g.moveTo(kx, 0.1);
  g.lineTo(1, 0.3);
  g.lineTo(1, -1);
  g.lineTo(kx + 0.25 + R() * 0.2, -1);
  g.fill();
  g.strokeStyle = T(0.14, 0.7);
  g.lineWidth = 0.03;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    let x = (R() - 0.5) * 1.2;
    let y = 0.5;
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += (R() - 0.5) * 0.3;
      y -= 0.2 + R() * 0.2;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  // Grain.
  for (let i = 0; i < 60; i++) {
    g.fillStyle = T(R() < 0.5 ? 0.9 : 0.1, 0.12);
    g.fillRect(R() * 2 - 1, R() * 2 - 1, 0.03 + R() * 0.05, 0.02 + R() * 0.03);
  }
  g.restore();
}

/* ---------- the common brushes (ids 4..31) ---------- */

const BRUSHES = {
  // DAB: a loaded round brush pressed once; ragged, streaked along its length.
  4(g, _, R) {
    for (let i = 0; i < 26; i++) {
      const a = R() * 6.2832;
      const d = Math.sqrt(R()) * 0.5;
      g.fillStyle = T(0.36 + R() * 0.3, 0.5);
      g.beginPath();
      g.ellipse(Math.cos(a) * d, Math.sin(a) * d * 1.2, 0.22 + R() * 0.2, 0.3 + R() * 0.24, (R() - 0.5) * 0.5, 0, 6.2832);
      g.fill();
    }
    g.lineWidth = 0.03;
    for (let i = 0; i < 26; i++) {
      const x = (R() - 0.5) * 1.3;
      g.strokeStyle = T(R() < 0.5 ? 0.8 : 0.2, 0.2);
      g.beginPath();
      g.moveTo(x, -0.8 + R() * 0.5);
      g.lineTo(x + (R() - 0.5) * 0.1, 0.8 - R() * 0.5);
      g.stroke();
    }
  },
  // DAB2: a shorter, fatter touch with a lit upper edge.
  5(g, _, R) {
    for (let i = 0; i < 18; i++) {
      const a = R() * 6.2832;
      const d = Math.sqrt(R()) * 0.42;
      g.fillStyle = T(0.4 + R() * 0.2, 0.55);
      g.beginPath();
      g.ellipse(Math.cos(a) * d * 1.3, Math.sin(a) * d, 0.34 + R() * 0.2, 0.26 + R() * 0.16, R() * 3, 0, 6.2832);
      g.fill();
    }
    const gr = g.createLinearGradient(0, -0.8, 0, 0.8);
    gr.addColorStop(0, T(0.2, 0.3));
    gr.addColorStop(0.55, T(0.5, 0));
    gr.addColorStop(1, T(0.9, 0.35));
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = gr;
    g.fillRect(-1, -1, 2, 2);
    g.globalCompositeOperation = 'source-over';
  },
  // KNIFE: a palette-knife slab, flat with one bright edge.
  6(g, _, R) {
    g.beginPath();
    g.moveTo(-0.7, -0.5 + R() * 0.2);
    g.lineTo(-0.5 + R() * 0.2, 0.62);
    g.lineTo(0.55, 0.7 - R() * 0.2);
    g.lineTo(0.8, -0.35);
    g.lineTo(0.2, -0.72);
    g.closePath();
    g.fillStyle = T(0.46);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = T(0.82, 0.7);
    g.fillRect(-1, 0.42, 2, 0.6);
    g.fillStyle = T(0.2, 0.4);
    g.fillRect(0.4, -1, 1, 2);
    for (let i = 0; i < 30; i++) {
      g.fillStyle = T(R() < 0.5 ? 0.85 : 0.15, 0.13);
      g.fillRect(R() * 2 - 1, R() * 2 - 1, 0.3 + R() * 0.3, 0.02);
    }
    g.restore();
  },
  // LEAF, LEAF2: single leaves.
  7(g) {
    leaf(g, 0.95, 0.42, 0.5, 0.42);
  },
  8(g) {
    leaf(g, 0.9, 0.6, 0.5, 0.36, 0.08);
  },
  // SPRIG: five leaves fanned from a stem end; SPRIG2: a pinnate spray. One stamp, several leaves.
  9(g, _, R) {
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.62 + (R() - 0.5) * 0.25;
      at(g, 0, -0.55, a, 0.56 + R() * 0.14, () => {
        g.translate(0, 0.95);
        leaf(g, 0.95, 0.4, 0.42 + R() * 0.18, 0.42);
      });
    }
  },
  10(g, _, R) {
    g.strokeStyle = T(0.4);
    g.lineWidth = 0.04;
    g.beginPath();
    g.moveTo(0, -0.95);
    g.quadraticCurveTo(0.1, 0, -0.05, 0.6);
    g.stroke();
    for (let i = 0; i < 9; i++) {
      const y = -0.75 + i * 0.17;
      const side = i % 2 ? 1 : -1;
      at(g, 0.03 * i * 0.3, y, side * (0.95 - i * 0.03) + (R() - 0.5) * 0.3, 0.34 + R() * 0.08, () => {
        g.translate(0, 0.95);
        leaf(g, 0.95, 0.42, 0.4 + R() * 0.2, 0.45);
      });
    }
    at(g, -0.05, 0.6, 0, 0.36, () => {
      g.translate(0, 0.95);
      leaf(g, 0.95, 0.42, 0.56, 0.45);
    });
  },
  // NEEDLE: a conifer bough seen side-on (spine with needles raked forward); NEEDLE2: a hanging tuft.
  11(g, _, R) {
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const t = i / 45;
      const y = -0.95 + t * 1.8;
      const side = i % 2 ? 1 : -1;
      const len = (0.5 - t * 0.3) * (0.75 + R() * 0.5);
      g.strokeStyle = T(0.3 + R() * 0.36, 0.9);
      g.lineWidth = 0.035;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(side * len, y + len * (0.55 + R() * 0.3));
      g.stroke();
    }
    g.strokeStyle = T(0.3);
    g.lineWidth = 0.05;
    g.beginPath();
    g.moveTo(0, -0.95);
    g.lineTo(0, 0.85);
    g.stroke();
  },
  12(g, _, R) {
    g.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const a = (R() - 0.5) * 2.5;
      const len = 1.1 + R() * 0.7;
      g.strokeStyle = T(0.28 + R() * 0.4, 0.85);
      g.lineWidth = 0.035;
      g.beginPath();
      g.moveTo(0, 0.9);
      g.quadraticCurveTo(Math.sin(a) * len * 0.5, 0.9 - Math.cos(a) * len * 0.3, Math.sin(a) * len * 0.62, 0.9 - Math.cos(a) * len);
      g.stroke();
    }
  },
  // BLADE: one blade of grass; TUFT: a clump of them; REED: tall stems, a seed head.
  13(g) {
    blade(g, 0, 0, 1.95, 0.16, 0.5, 0.25);
  },
  14(g, _, R) {
    for (let i = 0; i < 9; i++) blade(g, (R() - 0.5) * 0.5, (i - 4) * 0.17 + (R() - 0.5) * 0.2, 1.1 + R() * 0.8, 0.07 + R() * 0.04, 0.38 + R() * 0.24, (R() - 0.5) * 0.5);
  },
  15(g, _, R) {
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.2 + (R() - 0.5) * 0.1;
      const rot = (R() - 0.5) * 0.25;
      blade(g, x, rot, 1.7 + R() * 0.2, 0.035, 0.42 + R() * 0.16, (R() - 0.5) * 0.2);
      if (i % 2 === 0) {
        g.save();
        g.translate(x, -0.98);
        g.rotate(rot);
        g.fillStyle = T(0.3);
        g.beginPath();
        g.ellipse(0, 1.45, 0.06, 0.26, 0, 0, 6.2832);
        g.fill();
        g.restore();
      } else blade(g, x, rot + 0.5 * (R() < 0.5 ? 1 : -1), 0.9, 0.06, 0.5, 0.3);
    }
  },
  // STROKE: a long loaded bristle stroke; DRY: the same brush nearly out of paint.
  16(g, _, R) {
    g.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      const x = (R() - 0.5) * 0.9;
      const k = 1 - Math.abs(x) / 0.5;
      g.strokeStyle = T(0.3 + R() * 0.42, 0.55);
      g.lineWidth = 0.03 + R() * 0.05;
      g.beginPath();
      g.moveTo(x, -0.95 + R() * 0.25 * (1.2 - k));
      g.lineTo(x + (R() - 0.5) * 0.06, 0.95 - R() * 0.4 * (1.3 - k));
      g.stroke();
    }
  },
  17(g, _, R) {
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const x = (R() - 0.5) * 0.9;
      let y = -0.95 + R() * 0.3;
      g.strokeStyle = T(0.3 + R() * 0.42, 0.6);
      g.lineWidth = 0.025 + R() * 0.03;
      while (y < 0.9) {
        const l = 0.1 + R() * 0.45;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x, Math.min(0.95, y + l));
        g.stroke();
        y += l + 0.05 + R() * 0.3;
      }
    }
  },
  // BARK: plates and fissures, filling the cell (tile it up a trunk).
  18(g, _, R) {
    g.fillStyle = T(0.5);
    g.fillRect(-1, -1, 2, 2);
    for (let i = 0; i < 120; i++) {
      const x = R() * 2 - 1;
      const y = R() * 2 - 1;
      g.fillStyle = T(R() < 0.55 ? 0.14 + R() * 0.2 : 0.66 + R() * 0.24, 0.5);
      g.fillRect(x, y, 0.035 + R() * 0.07, 0.2 + R() * 0.5);
    }
    g.globalCompositeOperation = 'destination-in';
    const gr = g.createLinearGradient(-1, 0, 1, 0);
    gr.addColorStop(0, T(0, 0));
    gr.addColorStop(0.12, T(0, 1));
    gr.addColorStop(0.88, T(0, 1));
    gr.addColorStop(1, T(0, 0));
    g.fillStyle = gr;
    g.fillRect(-1, -1, 2, 2);
    g.globalCompositeOperation = 'source-over';
  },
  // PETAL, FLOWER (five petals), DAISY.
  19(g) {
    const gr = g.createLinearGradient(0, -0.95, 0, 0.95);
    gr.addColorStop(0, T(0.3));
    gr.addColorStop(0.5, T(0.52));
    gr.addColorStop(1, T(0.72));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, -0.95);
    g.bezierCurveTo(-0.9, -0.2, -0.7, 0.85, -0.16, 0.92);
    g.quadraticCurveTo(0, 0.7, 0.16, 0.92);
    g.bezierCurveTo(0.7, 0.85, 0.9, -0.2, 0, -0.95);
    g.fill();
  },
  20(g) {
    for (let i = 0; i < 5; i++) {
      at(g, 0, 0, (i / 5) * 6.2832, 0.5, () => {
        g.translate(0, 0.95);
        BRUSHES[19](g);
      });
    }
    g.fillStyle = T(0.16);
    g.beginPath();
    g.arc(0, 0, 0.13, 0, 6.2832);
    g.fill();
  },
  21(g, _, R) {
    for (let i = 0; i < 13; i++) {
      at(g, 0, 0, (i / 13) * 6.2832 + (R() - 0.5) * 0.1, 1, () => {
        g.fillStyle = T(0.5 + R() * 0.2);
        g.beginPath();
        g.ellipse(0, 0.55, 0.11, 0.4, 0, 0, 6.2832);
        g.fill();
      });
    }
    g.fillStyle = T(0.18);
    g.beginPath();
    g.arc(0, 0, 0.2, 0, 6.2832);
    g.fill();
  },
  // SPARK: a four-point glint.
  22(g) {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 0.45);
    gr.addColorStop(0, T(0.5, 1));
    gr.addColorStop(1, T(0.5, 0));
    g.fillStyle = gr;
    g.fillRect(-1, -1, 2, 2);
    g.fillStyle = T(0.5, 0.9);
    for (let i = 0; i < 2; i++) {
      g.beginPath();
      g.moveTo(0, 0.98);
      g.quadraticCurveTo(0.03, 0.03, 0.98, 0);
      g.quadraticCurveTo(0.03, -0.03, 0, -0.98);
      g.quadraticCurveTo(-0.03, -0.03, -0.98, 0);
      g.quadraticCurveTo(-0.03, 0.03, 0, 0.98);
      g.fill();
      g.scale(0.5, 0.5);
      g.rotate(0.7854);
    }
  },
  // PUFF: a billow (cloud, smoke, spray, blossom mass seen far off), lit from above.
  23(g, _, R) {
    for (let i = 0; i < 16; i++) {
      const a = R() * 6.2832;
      const d = Math.sqrt(R()) * 0.5;
      const x = Math.cos(a) * d * 1.2;
      const y = Math.sin(a) * d * 0.8;
      const r = 0.24 + R() * 0.2;
      const gr = g.createRadialGradient(x, y + r * 0.3, 0, x, y, r);
      gr.addColorStop(0, T(0.72, 0.85));
      gr.addColorStop(0.7, T(0.46, 0.6));
      gr.addColorStop(1, T(0.3, 0));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, 6.2832);
      g.fill();
    }
  },
  // ROCK, ROCK2: faceted stones.
  24(g, _, R) {
    rock(g, R, 7);
  },
  25(g, _, R) {
    rock(g, R, 9);
  },
  // SPECK, SPECK2: scatters of tiny touches (far flowers, gravel, snow glitter, lichen).
  26(g, _, R) {
    for (let i = 0; i < 46; i++) {
      const a = R() * 6.2832;
      const d = Math.sqrt(R()) * 0.9;
      g.fillStyle = T(0.3 + R() * 0.45, 0.5 + R() * 0.5);
      g.beginPath();
      g.arc(Math.cos(a) * d, Math.sin(a) * d, 0.03 + R() * 0.05, 0, 6.2832);
      g.fill();
    }
  },
  27(g, _, R) {
    for (let i = 0; i < 13; i++) {
      const a = R() * 6.2832;
      const d = Math.sqrt(R()) * 0.85;
      g.fillStyle = T(0.35 + R() * 0.4, 0.6 + R() * 0.4);
      g.beginPath();
      g.ellipse(Math.cos(a) * d, Math.sin(a) * d, 0.05 + R() * 0.06, 0.04 + R() * 0.05, R() * 3, 0, 6.2832);
      g.fill();
    }
  },
  // HATCH: short parallel strokes, for shading and for texture on big flat shapes.
  28(g, _, R) {
    g.lineCap = 'round';
    g.rotate(-0.5);
    for (let i = 0; i < 16; i++) {
      const y = -0.72 + i * 0.096;
      const w = Math.sqrt(Math.max(0, 0.7 - y * y)) * (0.7 + R() * 0.3);
      g.strokeStyle = T(0.3 + R() * 0.4, 0.75);
      g.lineWidth = 0.03 + R() * 0.03;
      g.beginPath();
      g.moveTo(-w + R() * 0.15, y);
      g.lineTo(w - R() * 0.15, y + (R() - 0.5) * 0.05);
      g.stroke();
    }
  },
  // RING: a thin oval (ripples).
  29(g) {
    g.strokeStyle = T(0.5);
    g.lineWidth = 0.06;
    g.beginPath();
    g.ellipse(0, 0, 0.9, 0.9, 0, 0, 6.2832);
    g.stroke();
  },
  // TWIG, TWIG2: bare branching twigs from a base.
  30(g, _, R) {
    twigs(g, R, 0, -0.96, 0, 0.62, 0.07, 3);
  },
  31(g, _, R) {
    twigs(g, R, 0, -0.96, 0.12, 0.5, 0.06, 4);
  },
};

/**
 * Draws the atlas.
 * @param {Array<(g:CanvasRenderingContext2D, T:(v:number,a?:number)=>string, R:()=>number)=>void>} [custom]
 * @returns {HTMLCanvasElement|OffscreenCanvas}
 */
export function buildAtlas(custom = []) {
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(ATLAS_SIZE, ATLAS_SIZE) : Object.assign(document.createElement('canvas'), { width: ATLAS_SIZE, height: ATLAS_SIZE });
  const g = cv.getContext('2d');
  const s = (CELL / 2) * INSET;
  const draw = (id, fn) => {
    const cx = (id % ATLAS_N) * CELL + CELL / 2;
    const cy = Math.floor(id / ATLAS_N) * CELL + CELL / 2;
    g.save();
    g.beginPath();
    g.rect(cx - CELL / 2 + 2, cy - CELL / 2 + 2, CELL - 4, CELL - 4);
    g.clip();
    g.translate(cx, cy);
    g.scale(s, -s);
    try {
      fn(g, T, rng(id + 11));
    } catch (err) {
      console.warn('[fx] brush', id, 'failed:', err);
    }
    g.restore();
  };
  for (const id of Object.keys(BRUSHES)) draw(Number(id), BRUSHES[id]);
  custom.slice(0, 32).forEach((fn, i) => typeof fn === 'function' && draw(32 + i, fn));
  return cv;
}
