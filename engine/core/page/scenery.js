// Ready things to stand in a place: trees, rocks, houses, lamps, signs, people. x right, y up, z ahead, in metres, with
// the ground at 0. Each is a kind, as copies.js takes them: its shape from near, its shape from far, the crease of its
// edges, the metres where one becomes the other, and where it ends. A page holds only the kinds that it names.

import { random } from './gl.js';
import { COVERED, LAYER, PAIR, STORMY, WINDY, skin } from './lit.js';
import { Shape } from './shape.js';

const WOOD = /* @__PURE__ */ skin([0.42, 0.33, 0.25]);
const LEAF = /* @__PURE__ */ skin([1, 1, 1], { tint: true });
const DARK_LEAF = /* @__PURE__ */ skin([0.72, 0.76, 0.72], { tint: true });
export const STEEL = /* @__PURE__ */ skin([0.42, 0.45, 0.5]);
export const PALE = /* @__PURE__ */ skin([0.85, 0.85, 0.83]);
export const TINTED = /* @__PURE__ */ skin([1, 1, 1], { tint: true });
export const DARK = /* @__PURE__ */ skin([0.18, 0.19, 0.22]);
const SEATS = /* @__PURE__ */ skin([0.2, 0.21, 0.247], { moves: COVERED }); // as behind the people of painters.js
export const LAMPLIGHT = /* @__PURE__ */ skin([1, 0.88, 0.66], { shine: 'all' });
export const GLOW = /* @__PURE__ */ skin([1, 1, 1], { tint: true, shine: 'all' });

/** Lets the wind move a whole shape, by WINDY or STORMY. */
const blown = (shape, how) => { shape.looks = shape.looks.map((look) => [...look.slice(0, 4), how]); return shape; };

/** A leaf or sign seen from both sides. */
export function both(shape, a, b, c, d, look, uv) {
  shape.quad(a, b, c, d, look, uv);
  shape.quad(b, a, d, c, look, uv && [uv[2], uv[3], uv[0], uv[1], uv[6], uv[7], uv[4], uv[5]]);
}

/** Lettering seen from both sides, never the wrong way round. */
export function sign(shape, a, b, c, d, look, uv) {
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
  return blown(shape, WINDY);
}
export const PALM = [() => palm(true), () => palm(false), 0.2, 110, 620];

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
  return blown(shape, WINDY);
}
export const PINE = [() => pine(true), () => pine(false), 0.35, 90, 560];

function tree(near) {
  const shape = new Shape();
  shape.post([[[0, -0.4, 0], 0.22], [[0.1, 2.2, 0], 0.15]], near ? 5 : 3, WOOD);
  ball(shape, [0.1, 3.6, 0], [1.9, 1.75, 1.9], near ? 7 : 5, near ? 4 : 3, LEAF, 5);
  if (near) ball(shape, [1.0, 2.9, 0.6], [1.1, 1.0, 1.1], 6, 3, DARK_LEAF, 9);
  return blown(shape, WINDY);
}
export const TREE = [() => tree(true), () => tree(false), 0.5, 90, 520];

/** A lumpy ball. */
export function ball(shape, [x, y, z], [rx, ry, rz], sides, rings, look, seed, lumps = 0.16) {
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
  ball(shape, [0, 0.5, 0], [1.5, 1.4, 1.2], near ? 8 : 5, near ? 5 : 3, TINTED, 3, 0.24);
  if (near) ball(shape, [1.5, 0.2, 0.7], [0.7, 0.7, 0.6], 6, 3, TINTED, 8, 0.22);
  return shape;
}
export const ROCK = [() => rock(true), () => rock(false), 0.86, 100, 480];

// Buildings are drawn in one-metre squares and scaled; the shader repeats
// their windows to match.
function office() {
  const shape = new Shape();
  const windows = skin([0.9, 0.88, 0.86], { layer: LAYER.office, shine: 'windows', tint: true });
  shape.box([0, 0.39, 0], [0.5, 0.41, 0.5], windows, { uv: 1, top: DARK });
  shape.box([0.06, 0.89, 0.02], [0.36, 0.09, 0.36], windows, { uv: 1, top: DARK });
  shape.box([-0.1, 1.0, 0.1], [0.1, 0.025, 0.12], STEEL);
  shape.box([0.2, 1.02, -0.1], [0.012, 0.06, 0.012], GLOW);
  return shape;
}
export const OFFICE = [office, office, 0.9, 1e9, 1300];

function glass() {
  const shape = new Shape();
  const panes = skin([0.9, 0.95, 1], { layer: LAYER.glass, shine: 'windows', tint: true });
  shape.box([0, 0.48, 0], [0.5, 0.5, 0.5], panes, { uv: 1, taper: 0.8, top: DARK });
  shape.box([0, 0.985, 0], [0.41, 0.008, 0.41], GLOW);
  shape.box([0, 1.03, 0], [0.2, 0.05, 0.2], STEEL, { taper: 0.6 });
  shape.box([0, 1.12, 0], [0.012, 0.1, 0.012], GLOW);
  return shape;
}
export const GLASS = [glass, glass, 0.9, 1e9, 1400];

function neonHouse(near) {
  const shape = new Shape();
  const neon = skin([1, 1, 1], { layer: LAYER.neon, shine: 'sign' });
  shape.box([0, 7, 0], [5, 7, 7], skin([0.62, 0.62, 0.7], { layer: LAYER.office, shine: 'windows', tint: true }), { uv: 1 / 14, top: DARK });
  // Signs face -x, and those who come from -z.
  const front = (y, high, u, v) => {
    shape.quad([-5.15, y, 5.5], [-5.15, y, -5.5], [-5.15, y + high, -5.5], [-5.15, y + high, 5.5], neon, [u, v, u + 0.5, v, u + 0.5, v + 0.5, u, v + 0.5]);
  };
  front(5.2, 5.2, 0, 0.5);
  sign(shape, [-7.6, 6.5, -6], [-5, 6.5, -6], [-5, 13.5, -6], [-7.6, 13.5, -6], neon, [0.5, 0, 1, 0, 1, 0.5, 0.5, 0.5]);
  if (near) {
    sign(shape, [-8.6, 3.6, -1], [-5, 3.6, -1], [-5, 6.0, -1], [-8.6, 6.0, -1], neon, [0.5, 0.5, 1, 0.5, 1, 1, 0.5, 1]);
    shape.box([-5.7, 3.2, 0], [0.8, 0.1, 6.6], skin([0.75, 0.16, 0.42], { shine: 'all' }), { open: false });
    shape.box([0, 14.3, 0], [4.6, 0.3, 6.6], STEEL);
  }
  return shape;
}
export const NEON_HOUSE = [() => neonHouse(true), () => neonHouse(false), 0.9, 160, 800];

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
      // Not a colour: it tells one pair's time from another's.
      const look = skin([rnd(), rnd(), 1], { layer: LAYER.crowd });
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
  shape.quad([-3.2, 11.3, 8], [-3.2, 11.3, -8], [-3.2, 11.95, -8], [-3.2, 11.95, 8], skin([1, 1, 1], { layer: LAYER.board, shine: 'sign' }), [0, 0.7, 4, 0.7, 4, 0.95, 0, 0.95]);
  if (!near) return shape;
  for (const z of [-7, 0, 7]) shape.box([5, 9.5, z], [0.1, 2, 0.1], STEEL);
  for (const z of [-6, -2, 2, 6]) {
    shape.box([-3, 13, z], [0.04, 1.2, 0.04], STEEL);
    both(shape, [-3, 13.2, z], [-3, 13.2, z + 1.7], [-3, 14.2, z + 1.7], [-3, 14.2, z], TINTED);
  }
  return shape;
}
export const STAND = [() => stand(true), () => stand(false), 0.9, 42, 800];

function lamp(near) {
  const shape = new Shape();
  shape.post([[[0, -0.5, 0], 0.11], [[0, 7.6, 0], 0.06]], near ? 5 : 3, STEEL);
  shape.box([-1.2, 7.7, 0], [1.3, 0.05, 0.06], STEEL, { open: false });
  shape.box([-2.3, 7.62, 0], [0.55, 0.05, 0.16], LAMPLIGHT, { open: false });
  return shape;
}
export const LAMP = [() => lamp(true), () => lamp(false), 0.6, 90, 420];

function board() { // a sign for those who look along +z
  const shape = new Shape();
  for (const x of [-2.6, 2.6]) shape.box([x, 1.8, 0.1], [0.12, 2.3, 0.12], STEEL);
  shape.box([0, 5.2, 0.12], [4, 1.55, 0.1], DARK, { open: false });
  shape.quad([-3.9, 3.75, -0.01], [3.9, 3.75, -0.01], [3.9, 6.65, -0.01], [-3.9, 6.65, -0.01], skin([1, 1, 1], { layer: LAYER.board, shine: 'sign' }), [0, 0.5, 1, 0.5, 1, 1, 0, 1]);
  return shape;
}
export const BOARD = [board, board, 0.9, 1e9, 600];

function tuft() {
  const shape = new Shape();
  for (const [a, h] of [[0.2, 0.7], [1.3, 0.55], [2.3, 0.62]]) {
    const [c, s] = [Math.cos(a) * 0.55, Math.sin(a) * 0.55];
    const p = [[-c, -0.08, -s], [c, -0.08, s], [c * 1.5, h, s * 1.5], [-c * 1.5, h * 0.9, -s * 1.5]];
    both(shape, ...p, LEAF);
  }
  return blown(shape, STORMY);
}
export const TUFT = [tuft, tuft, 0.2, 1e9, 130];

function barn() {
  const shape = new Shape();
  shape.box([0, 2, 0], [4, 2.4, 6], TINTED);
  for (const s of [-1, 1]) shape.quad([0, 7.2, -6.4 * s], [0, 7.2, 6.4 * s], [s * 4.5, 4.1, 6.4 * s], [s * 4.5, 4.1, -6.4 * s], skin([0.36, 0.34, 0.36]));
  shape.tri([-4, 4.4, -6], [4, 4.4, -6], [0, 7.1, -6], TINTED);
  shape.tri([4, 4.4, 6], [-4, 4.4, 6], [0, 7.1, 6], TINTED);
  shape.box([0, 1.4, -6.05], [1.4, 1.7, 0.05], PALE);
  return shape;
}
export const BARN = [barn, barn, 0.9, 1e9, 700];
