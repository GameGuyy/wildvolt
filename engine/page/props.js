// The things that stand beside the road, each as a near and a far mesh.
// x right, y up, z ahead along the road, in metres, with the ground at 0.

import { Shape } from './shape.js';
import { LAYER } from './art.js';
import { random } from './gl.js';

// How a surface shines: not, its lit windows by night, its sign always, all of it.
export const SHINE = { none: 0, windows: 1, sign: 2, all: 3 };
// How it moves: not, in the wind a little, a lot, or its picture runs on.
const SWAY = { none: 0, some: 1, more: 2 };
export const RUNS = 3;

/** A colour and what the shader should do with it, as one look. */
export function skin([r, g, b], { layer = 'plain', shine = SHINE.none, tint = false, sway = SWAY.none } = {}) {
  return [r, g, b, (LAYER[layer] * 8 + shine * 1 + (tint ? 4 : 0)) / 255, sway];
}

// `finish` keeps four numbers a look, so movement is kept in the picture's
// place: a whole number of hundreds added to u.
const swaying = (shape, sway) => { for (let i = 0; i < shape.uvs.length; i += 2) shape.uvs[i] += sway * 100; return shape; };

const WOOD = skin([0.42, 0.33, 0.25]);
const LEAF = skin([1, 1, 1], { tint: true });
const DARK_LEAF = skin([0.72, 0.76, 0.72], { tint: true });
const STEEL = skin([0.42, 0.45, 0.5]);
const PALE = skin([0.85, 0.85, 0.83]);
const TINTED = skin([1, 1, 1], { tint: true });
const STONE = skin([1, 1, 1], { tint: true });
const DARK = skin([0.18, 0.19, 0.22]);
const SEATS = skin([0.21, 0.22, 0.26]);
const LAMP = skin([1, 0.88, 0.66], { shine: SHINE.all });
const GLOW = skin([1, 1, 1], { tint: true, shine: SHINE.all });
const OFFICE = skin([0.9, 0.88, 0.86], { layer: 'office', shine: SHINE.windows, tint: true });
const GLASS = skin([0.9, 0.95, 1], { layer: 'glass', shine: SHINE.windows, tint: true });
const NEON = skin([1, 1, 1], { layer: 'neon', shine: SHINE.sign });
const BOARD = skin([1, 1, 1], { layer: 'board', shine: SHINE.sign });
const METAL = skin([1, 1, 1], { layer: 'metal', tint: true });

/** A leaf or sign seen from both sides. */
function both(shape, a, b, c, d, look, uv) {
  shape.quad(a, b, c, d, look, uv);
  shape.quad(b, a, d, c, look, uv && [uv[2], uv[3], uv[0], uv[1], uv[6], uv[7], uv[4], uv[5]]);
}

/** Lettering seen from both sides, never the wrong way round. */
function sign(shape, a, b, c, d, look, uv) {
  shape.quad(a, b, c, d, look, uv);
  shape.quad(b, a, d, c, look, uv);
}

function palm(near) {
  const shape = new Shape();
  const top = [0.9, 7.4, 0];
  shape.post(near ? [[[0, -0.5, 0], 0.26], [[0.12, 2.4, 0], 0.19], [[0.42, 5, 0], 0.16], [top, 0.13]] : [[[0, -0.5, 0], 0.26], [top, 0.16]], near ? 5 : 3, WOOD);
  const leaves = near ? 9 : 5;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2 + (i % 2) * 0.2;
    const long = 2.9 + (i % 3) * 0.45;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const steps = near ? [[0, 0, 0.12], [0.36, 0.5, 0.52], [0.72, 0.1, 0.42], [1, -1.15, 0.04]] : [[0, 0, 0.2], [0.5, 0.45, 0.6], [1, -0.9, 0.1]];
    const rows = steps.map(([out, up, wide]) => {
      const p = [top[0] + c * out * long, top[1] + up, top[2] + s * out * long];
      return [[p[0] - s * wide, p[1] - wide * 0.45, p[2] + c * wide], p, [p[0] + s * wide, p[1] - wide * 0.45, p[2] - c * wide]];
    });
    for (let k = 0; k < rows.length - 1; k++) {
      for (let j = 0; j < 2; j++) both(shape, rows[k][j], rows[k][j + 1], rows[k + 1][j + 1], rows[k + 1][j], i % 2 ? LEAF : DARK_LEAF);
    }
  }
  return swaying(shape, SWAY.some);
}

function pine(near) {
  const shape = new Shape();
  shape.post([[[0, -0.6, 0], 0.24], [[0, 2, 0], 0.18]], near ? 5 : 3, WOOD);
  const tiers = near ? [[1.3, 2.3, 4.2], [3.0, 1.85, 5.8], [4.8, 1.35, 7.3], [6.4, 0.85, 8.9]] : [[1.3, 2.2, 5.6], [4.2, 1.4, 8.9]];
  const sides = near ? 8 : 5;
  tiers.forEach(([y, r, tip], t) => {
    for (let i = 0; i < sides; i++) {
      const at = (k) => {
        const a = (k / sides) * Math.PI * 2 + t * 0.4;
        const jag = k % 2 ? 0.8 : 1;
        return [Math.cos(a) * r * jag, y + (k % 2 ? 0.35 : 0), Math.sin(a) * r * jag];
      };
      shape.tri(at(i + 1), at(i), [0, tip, 0], t % 2 ? LEAF : DARK_LEAF);
    }
  });
  return swaying(shape, SWAY.some);
}

function tree(near) {
  const shape = new Shape();
  shape.post([[[0, -0.4, 0], 0.22], [[0.1, 2.2, 0], 0.15]], near ? 5 : 3, WOOD);
  ball(shape, [0.1, 3.6, 0], [1.9, 1.75, 1.9], near ? 7 : 5, near ? 4 : 3, LEAF, 5);
  if (near) ball(shape, [1.0, 2.9, 0.6], [1.1, 1.0, 1.1], 6, 3, DARK_LEAF, 9);
  return swaying(shape, SWAY.some);
}

/** A lumpy ball. */
function ball(shape, [x, y, z], [rx, ry, rz], sides, rings, look, seed, lumps = 0.16) {
  const rnd = random(seed);
  const bumps = Array.from({ length: (sides + 1) * (rings + 1) }, () => 1 - rnd() * lumps * 2);
  const rows = [];
  for (let i = 0; i <= sides; i++) {
    const a = -((i % sides) / sides) * Math.PI * 2;
    rows.push(Array.from({ length: rings + 1 }, (_, j) => {
      const b = (j / rings) * Math.PI;
      const k = j === 0 || j === rings ? 1 : bumps[(i % sides) * (rings + 1) + j];
      return [x + Math.cos(a) * Math.sin(b) * rx * k, y - Math.cos(b) * ry * k, z - Math.sin(a) * Math.sin(b) * rz * k];
    }));
  }
  shape.grid(rows, look);
}

function rock(near) {
  const shape = new Shape();
  ball(shape, [0, 0.5, 0], [1.5, 1.4, 1.2], near ? 8 : 5, near ? 5 : 3, STONE, 3, 0.24);
  if (near) ball(shape, [1.5, 0.2, 0.7], [0.7, 0.7, 0.6], 6, 3, STONE, 8, 0.22);
  return shape;
}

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
  for (let i = 0; i < sides; i++) shape.tri(rows[i].at(-1), rows[i + 1].at(-1), [0, 8.8, 0], STONE);
  return shape;
}

// Buildings are drawn in one-metre squares and scaled; the shader repeats
// their windows to match.
function office() {
  const shape = new Shape();
  shape.box([0, 0.39, 0], [0.5, 0.41, 0.5], OFFICE, { uv: 1, top: DARK });
  shape.box([0.06, 0.89, 0.02], [0.36, 0.09, 0.36], OFFICE, { uv: 1, top: DARK });
  shape.box([-0.1, 1.0, 0.1], [0.1, 0.025, 0.12], STEEL);
  shape.box([0.2, 1.02, -0.1], [0.012, 0.06, 0.012], GLOW);
  return shape;
}

function glass() {
  const shape = new Shape();
  shape.box([0, 0.48, 0], [0.5, 0.5, 0.5], GLASS, { uv: 1, taper: 0.8, top: DARK });
  shape.box([0, 0.985, 0], [0.41, 0.008, 0.41], GLOW);
  shape.box([0, 1.03, 0], [0.2, 0.05, 0.2], STEEL, { taper: 0.6 });
  shape.box([0, 1.12, 0], [0.012, 0.1, 0.012], GLOW);
  return shape;
}

function neonHouse(near) {
  const shape = new Shape();
  shape.box([0, 7, 0], [5, 7, 7], skin([0.62, 0.62, 0.7], { layer: 'office', shine: SHINE.windows, tint: true }), { uv: 1 / 14, top: DARK });
  // Signs face the road (-x) and the drivers (-z).
  const front = (y, high, u, v) => {
    shape.quad([-5.15, y, 5.5], [-5.15, y, -5.5], [-5.15, y + high, -5.5], [-5.15, y + high, 5.5], NEON, [u, v, u + 0.5, v, u + 0.5, v + 0.5, u, v + 0.5]);
  };
  front(5.2, 5.2, 0, 0.5);
  sign(shape, [-7.6, 6.5, -6], [-5, 6.5, -6], [-5, 13.5, -6], [-7.6, 13.5, -6], NEON, [0.5, 0, 1, 0, 1, 0.5, 0.5, 0.5]);
  if (near) {
    sign(shape, [-8.6, 3.6, -1], [-5, 3.6, -1], [-5, 6.0, -1], [-8.6, 6.0, -1], NEON, [0.5, 0.5, 1, 0.5, 1, 1, 0.5, 1]);
    shape.box([-5.7, 3.2, 0], [0.8, 0.1, 6.6], skin([0.75, 0.16, 0.42], { shine: SHINE.all }), { open: false });
    shape.box([0, 14.3, 0], [4.6, 0.3, 6.6], STEEL);
  }
  return shape;
}

/** Half the width of two people sitting together. The shader turns each pair to the eye. */
export const PAIR = 0.64;
const PAIRS = 12; // side by side in a stand

/** Rows of people, one above and behind the other. */
function people(shape, near, [x0, y0], [x1, y1], rnd) {
  const rows = 4;
  const cards = near ? PAIRS : 1;
  const wide = 15.6 / cards;
  if (near) shape.quad([x0 + 0.5, y0, 8], [x0 + 0.5, y0, -8], [x1 + 0.5, y1, -8], [x1 + 0.5, y1, 8], SEATS);
  for (let i = 0; i < rows; i++) {
    const [x, y] = [x0 + ((x1 - x0) * i) / rows, y0 + ((y1 - y0) * i) / rows - 0.15];
    for (let k = 0; k < cards; k++) {
      const z = 7.8 - wide * (k + 0.5) + (near ? (rnd() - 0.5) * 0.12 : 0);
      const half = near ? PAIR : 7.8;
      const v = (rnd() < 0.5 ? 0 : 0.25) + 0.004;
      const u = Math.floor(rnd() * 8) / 8 + 0.004;
      // Its shade, which is also what tells one pair's time from another's.
      const look = skin([0.8 + rnd() * 0.2, 0.8 + rnd() * 0.2, 0.8 + rnd() * 0.2], { layer: 'crowd', shine: SHINE.windows });
      const [a, b] = [u, u + (near ? 0.242 : 1.617)];
      shape.quad([x, y, z + half], [x, y, z - half], [x, y + 1.24, z - half], [x, y + 1.24, z + half], look, [a, v, b, v, b, v + 0.242, a, v + 0.242]);
    }
  }
}

function stand(near) {
  const shape = new Shape();
  const rnd = random(77);
  if (near) shape.box([-4.7, 0.6, 0], [0.15, 0.9, 8], TINTED);
  else shape.quad([-4.8, -0.3, 8], [-4.8, -0.3, -8], [-4.8, 1.5, -8], [-4.8, 1.5, 8], TINTED);
  people(shape, near, [-4.4, 1.2], [0.4, 4.0], rnd);
  shape.quad([0.4, 4.0, 8], [0.4, 4.0, -8], [0.4, 5.0, -8], [0.4, 5.0, 8], TINTED);
  people(shape, near, [0.6, 5.0], [5.4, 8.2], rnd);
  shape.quad([5.6, -1, -8], [5.6, -1, 8], [5.6, 11.4, 8], [5.6, 11.4, -8], PALE);
  if (near) shape.quad([5.55, 7.6, 8], [5.55, 7.6, -8], [5.55, 9.7, -8], [5.55, 9.7, 8], SEATS);
  shape.quad([-4.5, -1, -8], [5.6, -1, -8], [5.6, 11.4, -8], [-2, 3, -8], DARK);
  shape.quad([5.6, -1, 8], [-4.5, -1, 8], [-2, 3, 8], [5.6, 11.4, 8], DARK);
  both(shape, [-3.2, 11.9, 8], [-3.2, 11.9, -8], [5.7, 11.0, -8], [5.7, 11.0, 8], TINTED);
  shape.quad([-3.2, 11.3, 8], [-3.2, 11.3, -8], [-3.2, 11.95, -8], [-3.2, 11.95, 8], skin([1, 1, 1], { layer: 'board', shine: SHINE.sign }), [0, 0.7, 4, 0.7, 4, 0.95, 0, 0.95]);
  if (!near) return shape;
  for (const z of [-7, 0, 7]) shape.box([5, 9.5, z], [0.1, 2, 0.1], STEEL);
  for (const z of [-6, -2, 2, 6]) {
    shape.box([-3, 13, z], [0.04, 1.2, 0.04], STEEL);
    both(shape, [-3, 13.2, z], [-3, 13.2, z + 1.7], [-3, 14.2, z + 1.7], [-3, 14.2, z], TINTED);
  }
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
    shape.box([6, 36.8, 0], [0.3, 0.3, 0.3], LAMP);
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
  const wall = skin([0.62, 0.62, 0.64], { layer: 'lining', shine: SHINE.sign });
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

function lamp(near) {
  const shape = new Shape();
  shape.post([[[0, -0.5, 0], 0.11], [[0, 7.6, 0], 0.06]], near ? 5 : 3, STEEL);
  shape.box([-1.2, 7.7, 0], [1.3, 0.05, 0.06], STEEL, { open: false });
  shape.box([-2.3, 7.62, 0], [0.55, 0.05, 0.16], LAMP, { open: false });
  return shape;
}

function board() { // a sign for drivers, who look along +z
  const shape = new Shape();
  for (const x of [-2.6, 2.6]) shape.box([x, 1.8, 0.1], [0.12, 2.3, 0.12], STEEL);
  shape.box([0, 5.2, 0.12], [4, 1.55, 0.1], DARK, { open: false });
  shape.quad([-3.9, 3.75, -0.01], [3.9, 3.75, -0.01], [3.9, 6.65, -0.01], [-3.9, 6.65, -0.01], BOARD, [0, 0.5, 1, 0.5, 1, 1, 0, 1]);
  return shape;
}

const otherBoard = () => { const s = board(); for (let i = 1; i < s.uvs.length; i += 2) if (s.uvs[i] >= 0.5) s.uvs[i] -= 0.5; return s; };

function gate() { // over the start line; stretched to the road's width
  const shape = new Shape();
  for (const s of [-1, 1]) shape.box([s * 1.1, 3.4, 0], [0.045, 4, 0.5], TINTED);
  shape.box([0, 7.6, 0], [1.16, 1.15, 0.45], DARK, { open: false });
  for (const [z, a, b] of [[-0.46, -1, 1], [0.46, 1, -1]]) {
    shape.quad([a * 0.72, 6.6, z], [b * 0.72, 6.6, z], [b * 0.72, 8.6, z], [a * 0.72, 8.6, z], BOARD, [0.04, 0.68, 0.96, 0.68, 0.96, 0.99, 0.04, 0.99]);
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

function tuft() {
  const shape = new Shape();
  for (const [a, h] of [[0.2, 0.7], [1.3, 0.55], [2.3, 0.62]]) {
    const [c, s] = [Math.cos(a) * 0.55, Math.sin(a) * 0.55];
    const p = [[-c, -0.08, -s], [c, -0.08, s], [c * 1.5, h, s * 1.5], [-c * 1.5, h * 0.9, -s * 1.5]];
    both(shape, ...p, LEAF);
  }
  return swaying(shape, SWAY.more);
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

function barn() {
  const shape = new Shape();
  shape.box([0, 2, 0], [4, 2.4, 6], TINTED);
  for (const s of [-1, 1]) shape.quad([0, 7.2, -6.4 * s], [0, 7.2, 6.4 * s], [s * 4.5, 4.1, 6.4 * s], [s * 4.5, 4.1, -6.4 * s], skin([0.36, 0.34, 0.36]));
  shape.tri([-4, 4.4, -6], [4, 4.4, -6], [0, 7.1, -6], TINTED);
  shape.tri([4, 4.4, 6], [-4, 4.4, 6], [0, 7.1, 6], TINTED);
  shape.box([0, 1.4, -6.05], [1.4, 1.7, 0.05], PALE);
  return shape;
}

const twice = (make) => [make, make];
/** name: [near mesh, far mesh, crease, metres to the far mesh, metres out of sight]. */
export const PROPS = {
  palm: [() => palm(true), () => palm(false), 0.2, 110, 620],
  pine: [() => pine(true), () => pine(false), 0.35, 90, 560],
  tree: [() => tree(true), () => tree(false), 0.5, 90, 520],
  rock: [() => rock(true), () => rock(false), 0.86, 100, 480],
  spire: [() => spire(true), () => spire(false), 0.7, 240, 1100],
  office: [...twice(office), 0.9, 1e9, 1300],
  glass: [...twice(glass), 0.9, 1e9, 1400],
  neonHouse: [() => neonHouse(true), () => neonHouse(false), 0.9, 160, 800],
  stand: [() => stand(true), () => stand(false), 0.9, 42, 800],
  crane: [() => crane(true), () => crane(false), 0.9, 260, 1200],
  container: [...twice(container), 0.9, 1e9, 520],
  arch: [...twice(arch), 0.6, 1e9, 800],
  tunnel: [() => tunnel(true), () => tunnel(false), 0.6, 120, 900],
  pylon: [() => pylon(true), () => pylon(false), 0.9, 200, 1200],
  pier: [...twice(pier), 0.9, 1e9, 900],
  lamp: [() => lamp(true), () => lamp(false), 0.6, 90, 420],
  board: [...twice(board), 0.9, 1e9, 600],
  otherBoard: [...twice(otherBoard), 0.9, 1e9, 600],
  gate: [...twice(gate), 0.9, 1e9, 900],
  tuft: [...twice(tuft), 0.2, 1e9, 130],
  post: [...twice(post), 0.9, 1e9, 170],
  bale: [() => bale(true), () => bale(false), 0.6, 80, 380],
  barn: [...twice(barn), 0.9, 1e9, 700],
};
