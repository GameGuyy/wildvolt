// What the makers of objects share: kinds of fields, directions, and small fittings.
import { PI, cos, mix, sin } from '../src/maths.mjs';
import { cross, dot, along, smoothPath, unit } from './space.mjs';
import { look, tone } from './looks.mjs';
import { box, extrude, rod, tube } from './shapes.mjs';

// ---- Fields that a base understands ----
const neat = (v) => (v ? Number(v.toPrecision(2)) : v);
export const num = (usual, least, most) => ({ kind: 'number', usual, least: neat(least), most: neat(most) });
export const whole = (usual, least, most) => ({ kind: 'number', usual, least, most, whole: true });
export const word = (usual, words) => ({ kind: 'word', usual, words });
export const colour = (usual) => ({ kind: 'colour', usual });
export const flag = (usual) => ({ kind: 'flag', usual });

/** The ways a person carries things; person-moves.mjs has the poses. */
export const HOLD_WORDS = ['none', 'pistol', 'rifle', 'launcher', 'torch', 'blade', 'heavy', 'bat', 'racket', 'ball', 'bow', 'shield'];

// ---- Frames ----
/** Draws a flat [z, y] outline so that it is seen from the side; its thickness runs along x. */
export const fromSide = (mesh, x, make) => mesh.inside([0, 0, 1, 0, 1, 0, -1, 0, 0, x, 0, 0], make);
/** Stands things on `at` that point forward rather than up. */
export const forward = (mesh, at, make) => mesh.inside([1, 0, 0, 0, 0, 1, 0, -1, 0, ...at], make);
/** The same, pointing to the right. */
export const rightward = (mesh, at, make) => mesh.inside([0, -1, 0, 1, 0, 0, 0, 0, 1, ...at], make);
/** Draws once as it is and once mirrored. `make` is told the side. */
export function bothWays(mesh, make) { make(1); mesh.inside([-1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], () => make(-1)); }
/** Runs `make` at `count` places round the y axis; its z axis points outwards. */
export function around(mesh, count, make, from = 0, to = 360) {
  for (let i = 0; i < count; i++) {
    const a = ((from + ((to - from) * i) / count) * PI) / 180;
    mesh.inside([cos(a), 0, -sin(a), 0, 1, 0, sin(a), 0, cos(a), 0, 0, 0], () => make(i, a));
  }
}
/** The place of a hand: where it closes, where its thumb points, and where its fingers point when they are straight. */
export function handAt(at, thumb, fingers) {
  const z = unit(fingers);
  const y = unit(along(thumb, z, -dot(thumb, z)));
  return [...cross(y, z), ...y, ...z, ...at];
}
export const spot = (at, ahead = [0, 0, 1], up = [0, 1, 0]) => { const z = unit(ahead); const y = unit(along(up, z, -dot(up, z))); return [...cross(y, z), ...y, ...z, ...at]; };

/** Looks from a model's own colours. */
export function paints(m) {
  const wear = m.wear ?? 0;
  return (hex, material = 'painted', k = 1, more = {}) => { const l = look(hex, material, { wear, ...more }); return k === 1 ? l : tone(l, k); };
}

/** The same outline, larger or smaller. */
export const sized = (line, x, y = x) => line.map(([a, b]) => [a * x, b * y]);

/** A round thing lying along z, from its [radius, z] line. */
export function bolt(mesh, at, radius, long, l, o) { if (mesh.detail < 1) forward(mesh, at, () => rod(mesh, [0, 0, 0], radius, long, l, { sides: 6, ...o })); }
/** Small heads of screws on a side wall, on both sides. */
export function screws(mesh, x, places, l, r = 0.004) {
  if (mesh.detail) return;
  for (const [z, y] of places) for (const s of [1, -1]) mesh.inside([0, s, 0, s, 0, 0, 0, 0, -1, s * x, y, z], () => rod(mesh, [0, -0.001, 0], r, 0.0035, l, { sides: 6, round: 0.001 }));
}
/** A wire or strap that hangs between two places. */
export function hang(mesh, a, b, drop, r, l, o = {}) {
  const points = Array.from({ length: 5 }, (_, i) => { const t = i / 4; return [mix(a[0], b[0], t), mix(a[1], b[1], t) - drop * 4 * t * (1 - t), mix(a[2], b[2], t)]; });
  tube(mesh, points, r, l, { sides: 5, steps: 2, ...o });
}
/** A lathe's line with its corners rounded off, for turned wood, pots and glass. Fewer steps further away. */
export const soft = (mesh, line, n = 4) => (mesh.detail ? line : smoothPath(line, n).map(([r, y]) => [Math.max(0, r), y]));
/** A flat outline round the origin, blown up like a cushion in the middle. Its thickness runs along z. */
export function puffed(mesh, outline, thick, l, { crease = 0.55, bind, sharp = 0.94 } = {}) {
  const rings = mesh.detail ? [1, 0.6] : [1, sharp, 0.8, 0.55, 0.28]; const n = outline.length;
  const tall = (s) => thick * 0.5 * Math.sqrt(Math.max(0, 1 - s * s * 0.94));
  mesh.using({ crease }, () => {
    const ring = (s, side) => outline.map(([x, y]) => mesh.point([x * s, y * s, side * tall(s)], bind));
    const front = rings.map((s) => ring(s, 1)); const back = rings.map((s) => ring(s, -1));
    for (const [rows, side] of [[front, 1], [back, -1]]) {
      const middle = mesh.point([0, 0, side * tall(0)], bind);
      const all = [...rows];
      for (let i = 0; i < all.length - 1; i++) for (let k = 0; k < n; k++) {
        const [a, b, c, d] = [all[i][k], all[i][(k + 1) % n], all[i + 1][(k + 1) % n], all[i + 1][k]]; if (side > 0) mesh.quad(a, d, c, b, l); else mesh.quad(a, b, c, d, l); }
      const last = all.at(-1); for (let k = 0; k < n; k++) { if (side > 0) mesh.tri(last[k], middle, last[(k + 1) % n], l); else mesh.tri(last[k], last[(k + 1) % n], middle, l); }
    }
    for (let k = 0; k < n; k++) mesh.quad(front[0][k], front[0][(k + 1) % n], back[0][(k + 1) % n], back[0][k], l);
  });
}
/** A rectangle with round corners, as an outline. */
export const rounded = (w, h, r, n = 5) => [[1, 1, 0], [-1, 1, 90], [-1, -1, 180],
  [1, -1, 270]].flatMap(([x, y, a]) => Array.from({ length: n }, (_, i) => { const t = ((a + (90 * i) / (n - 1)) * PI) / 180; return [x * (w / 2 - r) + cos(t) * r, y * (h / 2 - r) + sin(t) * r]; }));
export { box, extrude };
