// Far scenery: two strips that repeat round the horizon.

import { makePicture, random } from './gl.js';

const FAR_WIDE = 1024;
const FAR_HIGH = 128;

function drawCity(g, rnd, near, base) {
  for (let layer = 0; layer < 2; layer++) {
    let x = 0;
    while (x < FAR_WIDE - 8) {
      const w = Math.min(FAR_WIDE - x, 12 + rnd() * (near ? 34 : 22));
      const hump = 0.55 + 0.45 * Math.sin((x / FAR_WIDE) * Math.PI * 4 + 1 + near);
      const h = (near ? 24 : 34) + rnd() ** 2 * (near ? 60 : 82) * hump + (layer ? 0 : 12);
      const v = 90 + rnd() * 50 + layer * 40 | 0;
      g.fillStyle = `rgb(${v},0,0)`;
      g.fillRect(x, base - h, w, h);
      if (rnd() < 0.25) g.fillRect(x + w / 2 - 1, base - h - 10, 2, 10);
      if (rnd() < 0.25) { g.beginPath(); g.moveTo(x, base - h); g.lineTo(x + w / 2, base - h - 9); g.lineTo(x + w, base - h); g.fill(); }
      for (let wy = base - h + 4; wy < base - 3; wy += 5) {
        for (let wx = x + 2; wx < x + w - 3; wx += 4) {
          if (rnd() < 0.34) { g.fillStyle = `rgb(${v},${120 + rnd() * 135 | 0},0)`; g.fillRect(wx, wy, 2, 2.6); }
        }
      }
      x += w + (rnd() < 0.3 ? rnd() * 10 : 0);
    }
  }
}

function drawLand(g, rnd, kind, near, base) {
  const waves = Array.from({ length: 9 }, (_, i) => [i + 1 + (rnd() * 2 | 0), rnd() * 7, 1 / (1 + i * 0.8)]);
  const round = (x) => (x / FAR_WIDE) * Math.PI * 2; // the strip meets itself
  const sharp = kind === 'peaks';
  const ridge = (x) => waves.reduce((y, [f, p, k]) => {
    const v = Math.sin(round(x) * f + p);
    return y + (sharp ? 1 - Math.abs(v) * 1.5 : v) * k;
  }, 0);
  for (let x = 0; x < FAR_WIDE; x++) {
    const small = Math.sin(round(x) * 61) * 1.4 + Math.sin(round(x) * 97 + near) * 1.1;
    const here = ridge(x);
    let h = 40 + here * (near ? 7 : 13) - near * 12;
    if (sharp) h = 52 + here * (near ? 13 : 24) - near * 26;
    if (kind === 'mesas') h = near ? 22 + here * 5 : 30 + Math.round(Math.max(0, Math.min(2, here * 1.1 + 0.6))) * 26;
    h = Math.max(4, Math.min(FAR_HIGH - 6, h + small));
    const v = Math.max(70, Math.min(255, 150 + (ridge(x + 3) - ridge(x - 3)) * 90)) | 0;
    const fill = g.createLinearGradient(0, base - h, 0, base);
    fill.addColorStop(0, `rgb(${sharp && !near ? 255 : v},0,0)`);
    if (sharp && !near) fill.addColorStop(0.22 + small * 0.03, `rgb(${v},0,0)`); // snow on top
    fill.addColorStop(1, `rgb(${v * 0.8 | 0},0,0)`);
    g.fillStyle = fill;
    g.fillRect(x, base - h, 1.2, h);
    if (near && kind !== 'mesas' && x % 4 === 0) { // a line of trees
      const t = 5 + rnd() * 9;
      g.fillStyle = 'rgb(84,0,0)';
      g.beginPath(); g.moveTo(x - 2.6, base - h + 3); g.lineTo(x, base - h - t); g.lineTo(x + 2.6, base - h + 3); g.fill();
    }
  }
}

/**
 * `kind`: city, peaks, hills or mesas. Upper half: farther. Lower half: nearer.
 * Red: how light the surface is. Green: lit windows. Alpha: solid.
 */
export function farPicture(gl, kind, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = FAR_WIDE; canvas.height = FAR_HIGH * 2;
  const g = canvas.getContext('2d');
  const rnd = random(seed);
  for (const near of [0, 1]) {
    g.save();
    g.beginPath(); g.rect(0, FAR_HIGH * near + 2, FAR_WIDE, FAR_HIGH - 2); g.clip();
    if (kind === 'city') drawCity(g, rnd, near, FAR_HIGH * (near + 1));
    else drawLand(g, rnd, kind, near, FAR_HIGH * (near + 1));
    g.restore();
  }
  return makePicture(gl, canvas, { wrap: 'across', mips: false });
}
