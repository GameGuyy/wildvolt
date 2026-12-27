// Builds meshes on the phone. Points are [x right, y up, z forward].
// Corners go anticlockwise as seen from outside.

import { clamp } from './gl.js';

const NO_UV = [0, 0, 0, 0, 0, 0, 0, 0];

export class Shape {
  constructor() {
    this.points = []; // three numbers a corner, three corners a triangle
    this.uvs = []; // two numbers a corner
    this.marks = []; // one a triangle: an index into `looks`
    this.looks = [];
    this.lookAt = new Map();
  }

  /** `look` is four numbers from 0 to 1 that the shader understands, and maybe a whole one from 0 to 127. */
  mark(look) {
    const key = look.join();
    if (!this.lookAt.has(key)) {
      this.lookAt.set(key, this.looks.length);
      this.looks.push(look);
    }
    return this.lookAt.get(key);
  }

  tri(a, b, c, look, uv = NO_UV) {
    this.points.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.uvs.push(uv[0], uv[1], uv[2], uv[3], uv[4], uv[5]);
    this.marks.push(this.mark(look));
  }

  quad(a, b, c, d, look, uv = NO_UV) {
    this.tri(a, b, c, look, uv);
    this.tri(a, c, d, look, [uv[0], uv[1], uv[4], uv[5], uv[6], uv[7]]);
  }

  /**
   * A sheet of points. `look(i, j)` gives each square its look, or null for a
   * hole. Rows go right and columns go up as seen from outside. `uv` turns a
   * point into its place on the picture.
   */
  grid(rows, look, uv = null) {
    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < rows[i].length - 1; j++) {
        const made = typeof look === 'function' ? look(i, j) : look;
        if (!made) continue;
        const corners = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]];
        this.quad(...corners, made, uv ? corners.flatMap((p) => uv(p, i, j)) : undefined);
      }
    }
  }

  /** A box from its middle and half sizes. `taper` narrows the top; `uv` is pictures a metre. */
  box([x, y, z], [hx, hy, hz], look, { taper = 1, uv = 0, open = true, top = look } = {}) {
    const at = (sx, sy, sz) => {
      const k = sy > 0 ? taper : 1;
      return [x + sx * hx * k, y + sy * hy, z + sz * hz * k];
    };
    const side = (a, b, wide) => this.quad(at(a[0], -1, a[1]), at(b[0], -1, b[1]), at(b[0], 1, b[1]), at(a[0], 1, a[1]), look,
      uv ? [0, 0, wide * 2 * uv, 0, wide * 2 * uv, hy * 2 * uv, 0, hy * 2 * uv] : NO_UV);
    side([1, -1], [1, 1], hz);
    side([-1, 1], [-1, -1], hz);
    side([1, 1], [-1, 1], hx);
    side([-1, -1], [1, -1], hx);
    this.quad(at(-1, 1, -1), at(1, 1, -1), at(1, 1, 1), at(-1, 1, 1), top);
    if (!open) this.quad(at(-1, -1, 1), at(1, -1, 1), at(1, -1, -1), at(-1, -1, -1), look);
  }

  /** A round post going up through [[point, radius], ...]. */
  post(path, sides, look) {
    const rows = [];
    for (let j = 0; j <= sides; j++) {
      const a = -(j / sides) * Math.PI * 2;
      rows.push(path.map(([p, r]) => [p[0] + Math.cos(a) * r, p[1], p[2] - Math.sin(a) * r]));
    }
    this.grid(rows, look);
  }

  /** Moves every point; seams stay closed because equal points move alike. */
  bend(change) {
    const p = this.points;
    for (let i = 0; i < p.length; i += 3) {
      const moved = change(p[i], p[i + 1], p[i + 2]);
      p[i] = moved[0]; p[i + 1] = moved[1]; p[i + 2] = moved[2];
    }
  }

  /**
   * Joins corners that share a place and a look, smoothing across edges
   * flatter than `crease` (the cosine of the angle). `fine` is how many steps
   * a metre places are told apart by: 256 for things up to 256 m wide.
   */
  finish(crease = 0.72, fine = 256) {
    const p = this.points;
    const triangles = this.marks.length;
    const normals = new Float32Array(triangles * 3);
    const size = new Float32Array(triangles);
    const ids = new Map();
    const around = []; // the triangles at each place
    const placeOf = new Int32Array(triangles * 3);
    const part = (v) => Math.round(v * fine) + 32768;
    for (let t = 0; t < triangles; t++) {
      const i = t * 9;
      const ax = p[i + 6] - p[i]; const ay = p[i + 7] - p[i + 1]; const az = p[i + 8] - p[i + 2];
      const bx = p[i + 3] - p[i]; const by = p[i + 4] - p[i + 1]; const bz = p[i + 5] - p[i + 2];
      // x right, y up, z forward is a left-handed set, so the product is turned.
      const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      normals.set(n, t * 3);
      size[t] = Math.hypot(...n);
      for (let k = 0; k < 3; k++) {
        const c = i + k * 3;
        const key = (part(p[c]) * 65536 + part(p[c + 1])) * 65536 + part(p[c + 2]);
        let id = ids.get(key);
        if (id === undefined) { id = around.length; ids.set(key, id); around.push([]); }
        if (size[t] > 1e-8) around[id].push(t);
        placeOf[t * 3 + k] = id;
      }
    }

    const bytes = new ArrayBuffer(triangles * 3 * 28);
    const floats = new Float32Array(bytes);
    const signed = new Int8Array(bytes);
    const whole = new Uint8Array(bytes);
    const indices = [];
    const seen = new Map();
    let count = 0;
    for (let t = 0; t < triangles; t++) {
      if (size[t] <= 1e-8) continue;
      for (let k = 0; k < 3; k++) {
        const corner = t * 3 + k;
        let x = 0; let y = 0; let z = 0;
        for (const o of around[placeOf[corner]]) {
          const flat = normals[o * 3] * normals[t * 3] + normals[o * 3 + 1] * normals[t * 3 + 1] + normals[o * 3 + 2] * normals[t * 3 + 2];
          if (flat < crease * size[o] * size[t]) continue;
          x += normals[o * 3]; y += normals[o * 3 + 1]; z += normals[o * 3 + 2];
        }
        const l = 127 / (Math.hypot(x, y, z) || 1);
        const [nx, ny, nz] = [Math.round(x * l), Math.round(y * l), Math.round(z * l)];
        const u = this.uvs[corner * 2];
        const v = this.uvs[corner * 2 + 1];
        const key = `${placeOf[corner]},${nx},${ny},${nz},${this.marks[t]},${Math.round(u * 999)},${Math.round(v * 999)}`;
        let at = seen.get(key);
        if (at === undefined) {
          at = count++;
          seen.set(key, at);
          floats[at * 7] = p[corner * 3]; floats[at * 7 + 1] = p[corner * 3 + 1]; floats[at * 7 + 2] = p[corner * 3 + 2];
          signed[at * 28 + 12] = nx; signed[at * 28 + 13] = ny; signed[at * 28 + 14] = nz;
          const look = this.looks[this.marks[t]];
          signed[at * 28 + 15] = look[4] ?? 0;
          for (let i = 0; i < 4; i++) whole[at * 28 + 16 + i] = clamp(look[i], 0, 1) * 255 + 0.5;
          floats[at * 7 + 5] = u; floats[at * 7 + 6] = v;
        }
        indices.push(at);
      }
    }
    return { vertices: new Uint8Array(bytes, 0, count * 28), indices: new Uint16Array(indices) };
  }
}

/** How `finish` lays out a vertex, for `describe`: place, normal and the look's fifth number, look, uv. */
export const SHAPE_PARTS = [[0, 3, 'f'], [1, 4, 'b'], [2, 4, 'B'], [3, 2, 'f']];

/** A smooth line through [x, y] pairs in order of x, without overshoot. */
export function curve(pairs) {
  const n = pairs.length;
  const slopes = [];
  for (let i = 0; i < n - 1; i++) slopes.push((pairs[i + 1][1] - pairs[i][1]) / (pairs[i + 1][0] - pairs[i][0]));
  const at = pairs.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === n - 1) return slopes[n - 2];
    const [a, b] = [slopes[i - 1], slopes[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    if (x <= pairs[0][0]) return pairs[0][1];
    if (x >= pairs[n - 1][0]) return pairs[n - 1][1];
    let i = 0;
    while (x > pairs[i + 1][0]) i++;
    const w = pairs[i + 1][0] - pairs[i][0];
    const t = (x - pairs[i][0]) / w;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * pairs[i][1] + (t3 - 2 * t2 + t) * w * at[i]
      + (3 * t2 - 2 * t3) * pairs[i + 1][1] + (t3 - t2) * w * at[i + 1];
  };
}
