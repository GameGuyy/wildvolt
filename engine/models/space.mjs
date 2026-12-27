// Small maths over points and frames, the same in Node and in every browser.
// x is right, y up, z forward, in metres. A frame is twelve numbers: where its x, y and z axes point, then its origin.
import { RADIANS, clamp, cos, mix, sin } from '../src/maths.mjs';

export const root = Math.sqrt;
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
/** a + b * k */
export const along = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const between = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const size = (a) => root(dot(a, a));
export const unit = (a) => { const l = size(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** 0 to 1 with soft ends while x goes from a to b, whichever is larger. */
export const soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** A smooth hill: 1 at the middle, 0 from a distance of one. Takes the square of the distance. */
export const hill = (squared) => (squared >= 1 ? 0 : (1 - squared) * (1 - squared));

export const SELF = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

export const through = (f, p) => [
  f[0] * p[0] + f[3] * p[1] + f[6] * p[2] + f[9],
  f[1] * p[0] + f[4] * p[1] + f[7] * p[2] + f[10],
  f[2] * p[0] + f[5] * p[1] + f[8] * p[2] + f[11],
];
export const turned = (f, d) => [
  f[0] * d[0] + f[3] * d[1] + f[6] * d[2],
  f[1] * d[0] + f[4] * d[1] + f[7] * d[2],
  f[2] * d[0] + f[5] * d[1] + f[8] * d[2],
];
/** The frame `inner` seen through the frame `outer`. */
export const within = (outer, inner) => [
  ...turned(outer, inner), ...turned(outer, inner.slice(3)), ...turned(outer, inner.slice(6)), ...through(outer, inner.slice(9)),
];
export const moved = (x, y, z) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
export const scaled = (x, y = x, z = x) => [x, 0, 0, 0, y, 0, 0, 0, z, 0, 0, 0];
const about = (i, j) => (degrees) => {
  const f = SELF.slice();
  const c = cos(degrees * RADIANS);
  const s = sin(degrees * RADIANS);
  f[i * 4] = c; f[j * 4] = c;
  f[i * 3 + j] = s; f[j * 3 + i] = -s;
  return f;
};
/** Turns in degrees. A positive x turn nods forward and down, y turns to the right, z leans to the left. */
export const turnX = about(1, 2);
export const turnY = about(2, 0);
export const turnZ = about(0, 1);
/** Moved to `at`, after a turn about y, then x, then z, in degrees. */
export function placed(at, [x, y, z] = [0, 0, 0]) {
  const f = within(turnY(y), within(turnX(x), turnZ(z)));
  f[9] = at[0]; f[10] = at[1]; f[11] = at[2];
  return f;
}
/** A frame at `at` whose y axis is `up` and whose z axis is as near to `ahead` as it can be. */
export function standing(at, up, ahead = [0, 0, 1]) {
  const y = unit(up);
  let x = cross(y, ahead);
  if (dot(x, x) < 1e-6) x = cross(y, Math.abs(y[2]) > 0.7 ? [0, -1, 0] : [0, 0, 1]);
  x = unit(x);
  return [...x, ...y, ...cross(x, y), ...at];
}

/** A smooth line through [x, value] pairs in order of x. The value may be a list. It never overshoots. */
export function curve(pairs) {
  const n = pairs.length;
  const wide = Array.isArray(pairs[0][1]) ? pairs[0][1].length : 0;
  const one = (k) => {
    const y = pairs.map(([, v]) => (wide ? v[k] : v));
    const slopes = [];
    for (let i = 0; i < n - 1; i++) slopes.push((y[i + 1] - y[i]) / (pairs[i + 1][0] - pairs[i][0]));
    const at = y.map((_, i) => {
      if (i === 0) return slopes[0] ?? 0;
      if (i === n - 1) return slopes[n - 2];
      const [a, b] = [slopes[i - 1], slopes[i]];
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    });
    return (x) => {
      if (x <= pairs[0][0]) return y[0];
      if (x >= pairs[n - 1][0]) return y[n - 1];
      let i = 0;
      while (x > pairs[i + 1][0]) i++;
      const w = pairs[i + 1][0] - pairs[i][0];
      const t = (x - pairs[i][0]) / w;
      const t2 = t * t;
      const t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * w * at[i] + (3 * t2 - 2 * t3) * y[i + 1] + (t3 - t2) * w * at[i + 1];
    };
  };
  if (!wide) return one(0);
  const parts = Array.from({ length: wide }, (_, k) => one(k));
  return (x) => parts.map((part) => part(x));
}

/** Points along a smooth path through the given ones, `steps` for each stretch. */
export function smoothPath(points, steps) {
  if (points.length < 3 || steps < 2) return points;
  const out = [];
  const at = (i) => points[clamp(i, 0, points.length - 1)];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      out.push(b.map((_, n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t)));
    }
  }
  out.push(points.at(-1));
  return out;
}
