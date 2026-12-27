// The things that stand beside the road, each as a near and a far mesh.
// x right, y up, z ahead along the road, in metres, with the ground at 0.

import { random } from '../../../core/page/gl.js';
import { skin } from '../../../core/page/lit.js';
import {
  BARN, BOARD, DARK, GLASS, GLOW, LAMP, LAMPLIGHT, NEON_HOUSE, OFFICE, PALE, PALM, PINE, ROCK, STAND, STEEL, TINTED, TREE, TUFT, both,
} from '../../../core/page/scenery.js';
import { Shape } from '../../../core/page/shape.js';
import { LAYER } from './art.js';

const METAL = skin([1, 1, 1], { layer: LAYER.metal, tint: true });

function spire(near) { // a tower of layered stone
  const shape = new Shape();
  const sides = near ? 12 : 8;
  const rnd = random(12);
  const bumps = Array.from({ length: sides }, (_, i) => (i % 2 ? 0.74 : 1) + rnd() * 0.3);
  // Loose stone at the foot, then cliffs with ledges between them.
  const rings = near ? [[-1, 2.3], [1.6, 1.62], [2.1, 1.22], [4.3, 1.08], [4.6, 1.2], [6.6, 1.06], [7.0, 0.9], [8.3, 0.84], [8.6, 0.7]] : [[-1, 2.3], [2.0, 1.24], [8.4, 0.84]];
  const rows = [];
  for (let i = 0; i <= sides; i++) {
    const a = -((i % sides) / sides) * Math.PI * 2;
    rows.push(rings.map(([y, r]) => [Math.cos(a) * r * 2.4 * bumps[i % sides], y, -Math.sin(a) * r * 2.4 * bumps[i % sides]]));
  }
  const bands = [[1.08, 1.02, 0.98], [0.9, 0.8, 0.76], [1, 0.94, 0.9], [0.78, 0.68, 0.64]].map((c) => skin(c.map((v) => Math.min(1, v)), { tint: true }));
  shape.grid(rows, (_, j) => bands[j % 4]);
  for (let i = 0; i < sides; i++) shape.tri(rows[i].at(-1), rows[i + 1].at(-1), [0, 8.8, 0], TINTED);
  return shape;
}

function crane(near) {
  const shape = new Shape();
  const frame = skin([1, 1, 1], { tint: true });
  for (const x of [-7, 7]) for (const z of [-5, 5]) shape.box([x, 12, z], [0.6, 13, 0.6], frame);
  for (const z of [-5, 5]) shape.box([0, 23, z], [7.6, 0.7, 0.6], frame, { open: false });
  for (const x of [-7, 7]) shape.box([x, 12, 0], [0.4, 0.5, 5], frame, { open: false });
  shape.box([-6, 25.4, 0], [24, 0.9, 1.4], frame, { open: false });
  shape.box([6, 31, 0], [0.5, 5.4, 0.9], frame, { taper: 0.6 });
  shape.box([13, 27.4, 0], [3, 1.6, 2], PALE);
  if (near) {
    for (const [x, half] of [[-9, 15.2], [12, 6.4]]) { // stays, as thin sloping bars
      const left = x < 0;
      const [x0, x1] = left ? [x - half, 6] : [6, x + half - 0.4];
      both(shape, [x0, left ? 26.3 : 36, 0], [x1, left ? 36 : 26.6, 0], [x1, left ? 36.35 : 26.95, 0], [x0, left ? 26.65 : 36.35, 0], STEEL);
    }
    shape.box([-14, 23.6, 0], [1.1, 1, 1.2], PALE, { open: false });
    shape.box([-14, 18.2, 0], [0.06, 4.6, 0.06], STEEL);
    shape.box([-14, 13, 0], [1.2, 1.2, 3], METAL, { open: false, uv: 0.2 });
    shape.box([6, 36.8, 0], [0.3, 0.3, 0.3], LAMPLIGHT);
  }
  return shape;
}

const container = () => { const s = new Shape(); s.box([0, 1.3, 0], [1.25, 1.3, 3.05], METAL, { uv: 0.35, top: skin([0.8, 0.8, 0.8], { tint: true }) }); return s; };

// Things over the road are made for a road one metre to each side and
// stretched; posts are thin so that they stretch well.
function arch() {
  const shape = new Shape();
  const inner = [];
  const outer = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    inner.push([-Math.cos(a) * 1.0, Math.sin(a) * 8]);
    outer.push([-Math.cos(a) * 1.13, Math.sin(a) * 9]);
  }
  for (let i = 0; i < 10; i++) {
    const [a, b, c, d] = [inner[i], inner[i + 1], outer[i + 1], outer[i]];
    const p = ([x, y], z) => [x, y - 0.4, z];
    shape.quad(p(b, -0.7), p(a, -0.7), p(d, -0.7), p(c, -0.7), i % 2 ? TINTED : PALE);
    shape.quad(p(a, 0.7), p(b, 0.7), p(c, 0.7), p(d, 0.7), i % 2 ? TINTED : PALE);
    shape.quad(p(a, -0.7), p(b, -0.7), p(b, 0.7), p(a, 0.7), GLOW);
    shape.quad(p(c, -0.7), p(d, -0.7), p(d, 0.7), p(c, 0.7), PALE);
  }
  return shape;
}

function tunnel(near) {
  const shape = new Shape();
  const steps = near ? 8 : 4;
  const wall = skin([0.62, 0.62, 0.64], { layer: LAYER.lining, shine: 'sign' });
  const line = Array.from({ length: steps + 1 }, (_, i) => {
    const a = (i / steps) * Math.PI;
    return [-Math.cos(a) * (1.1 + Math.sin(a) * 0.05), Math.sin(a) ** 0.7 * 7.2 - 0.5];
  });
  for (let i = 0; i < steps; i++) {
    const [[x0, y0], [x1, y1]] = [line[i], line[i + 1]];
    const [low, high] = [i, i + 1].map((k) => 1 - Math.abs(1 - (2 * k) / steps)); // 0 at the ground, 1 at the top
    shape.quad([x0, y0, 2.05], [x1, y1, 2.05], [x1, y1, -2.05], [x0, y0, -2.05], wall, [1, low, 1, high, 0, high, 0, low]);
    // The outside, a little larger.
    const o = ([x, y], z) => [x * 1.09, y * 1.1 + 0.2, z];
    shape.quad(o(line[i], -2.05), o(line[i + 1], -2.05), o(line[i + 1], 2.05), o(line[i], 2.05), TINTED);
    shape.quad([x1, y1, -2.05], [x0, y0, -2.05], o(line[i], -2.05), o(line[i + 1], -2.05), PALE);
    shape.quad([x0, y0, 2.05], [x1, y1, 2.05], o(line[i + 1], 2.05), o(line[i], 2.05), PALE);
  }
  return shape;
}

function pylon(near) { // one gate of a hanging bridge, with cables to both sides
  const shape = new Shape();
  for (const s of [-1, 1]) {
    shape.box([s * 1.16, 8, 0], [0.05, 14, 0.8], TINTED, { taper: 0.7 });
    shape.box([s * 1.155, 22, 0], [0.012, 0.25, 0.3], GLOW);
    const cables = near ? 5 : 2;
    for (let i = 1; i <= cables; i++) {
      for (const e of [-1, 1]) {
        const z = e * (i / cables) * 24;
        const y = 21 - i * (near ? 0.9 : 2);
        both(shape, [s * 1.15, 0.6, z], [s * 1.15, y, 0], [s * 1.15, y + 0.28, 0], [s * 1.15, 0.6, z + e * 0.28], PALE);
      }
    }
  }
  shape.box([0, 14.5, 0], [1.15, 0.6, 0.5], TINTED, { open: false });
  return shape;
}

const pier = () => { const s = new Shape(); s.box([0, -0.5, 0], [0.5, 0.5, 0.5], skin([0.55, 0.55, 0.58])); return s; };

const otherBoard = () => { const s = BOARD[0](); for (let i = 1; i < s.uvs.length; i += 2) if (s.uvs[i] >= 0.5) s.uvs[i] -= 0.5; return s; };

function gate() { // over the start line; stretched to the road's width
  const shape = new Shape();
  const face = skin([1, 1, 1], { layer: LAYER.board, shine: 'sign' });
  for (const s of [-1, 1]) shape.box([s * 1.1, 3.4, 0], [0.045, 4, 0.5], TINTED);
  shape.box([0, 7.6, 0], [1.16, 1.15, 0.45], DARK, { open: false });
  for (const [z, a, b] of [[-0.46, -1, 1], [0.46, 1, -1]]) {
    shape.quad([a * 0.72, 6.6, z], [b * 0.72, 6.6, z], [b * 0.72, 8.6, z], [a * 0.72, 8.6, z], face, [0.04, 0.68, 0.96, 0.68, 0.96, 0.99, 0.04, 0.99]);
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 4; j++) {
        for (const s of [-1, 1]) {
          const x0 = s * (0.76 + i * 0.062);
          const x1 = s * (0.76 + (i + 1) * 0.062);
          const [l, r] = (x0 < x1) === (a < 0) ? [x0, x1] : [x1, x0];
          shape.quad([l, 6.6 + j * 0.5, z], [r, 6.6 + j * 0.5, z], [r, 7.1 + j * 0.5, z], [l, 7.1 + j * 0.5, z], (i + j) % 2 ? PALE : DARK);
        }
      }
    }
  }
  shape.box([0, 6.42, -0.2], [1.05, 0.05, 0.1], GLOW, { open: false });
  return shape;
}

const post = () => { const s = new Shape(); s.box([0, 0.35, 0], [0.05, 0.4, 0.05], PALE); s.box([0, 0.78, 0], [0.07, 0.07, 0.07], GLOW); return s; };

function bale(near) {
  const shape = new Shape();
  const n = near ? 9 : 6;
  const straw = skin([0.86, 0.68, 0.34]);
  const ring = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * 0.95 + 0.8, Math.sin(a) * 0.95]; });
  shape.grid(ring.map(([y, z]) => [[0.8, y, -z], [-0.8, y, -z]]), straw);
  for (let i = 0; i < n; i++) {
    shape.tri([0.8, ring[i + 1][0], -ring[i + 1][1]], [0.8, ring[i][0], -ring[i][1]], [0.8, 0.8, 0], skin([0.72, 0.55, 0.26]));
    shape.tri([-0.8, ring[i][0], -ring[i][1]], [-0.8, ring[i + 1][0], -ring[i + 1][1]], [-0.8, 0.8, 0], skin([0.72, 0.55, 0.26]));
  }
  return shape;
}

const twice = (make) => [make, make];
/** What can stand beside a road, by name; see copyMeshes. */
export const PROPS = {
  palm: PALM,
  pine: PINE,
  tree: TREE,
  rock: ROCK,
  spire: [() => spire(true), () => spire(false), 0.7, 240, 1100],
  office: OFFICE,
  glass: GLASS,
  neonHouse: NEON_HOUSE,
  stand: STAND,
  crane: [() => crane(true), () => crane(false), 0.9, 260, 1200],
  container: [...twice(container), 0.9, 1e9, 520],
  arch: [...twice(arch), 0.6, 1e9, 800],
  tunnel: [() => tunnel(true), () => tunnel(false), 0.6, 120, 900],
  pylon: [() => pylon(true), () => pylon(false), 0.9, 200, 1200],
  pier: [...twice(pier), 0.9, 1e9, 900],
  lamp: LAMP,
  board: BOARD,
  otherBoard: [...twice(otherBoard), 0.9, 1e9, 600],
  gate: [...twice(gate), 0.9, 1e9, 900],
  tuft: TUFT,
  post: [...twice(post), 0.9, 1e9, 170],
  bale: [() => bale(true), () => bale(false), 0.6, 80, 380],
  barn: BARN,
};
