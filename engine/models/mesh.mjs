// Collects points and triangles, then turns them into typed arrays: smooth where a surface is smooth, sharp at its
// edges, and darker where little light reaches.
import { clamp, cos, sin } from '../src/maths.mjs';
import { SELF, cross, dot, root, through, turned, within } from './space.mjs';
import { runNow } from './work.mjs';

const TRIPLE = 3;
/** Binds a point to one joint. */
export const rigid = (joint) => [joint, 1];
/** Shares a point between joints: [joint, share, joint, share, ...]. */
export function shared(pairs) {
  const kept = [];
  for (let i = 0; i < pairs.length; i += 2) {
    if (pairs[i + 1] <= 0.004) continue;
    const at = kept.findIndex(([j]) => j === pairs[i]);
    if (at < 0) kept.push([pairs[i], pairs[i + 1]]);
    else kept[at][1] += pairs[i + 1];
  }
  kept.sort((a, b) => b[1] - a[1]);
  const four = kept.slice(0, 4);
  const sum = four.reduce((n, [, w]) => n + w, 0);
  return sum > 0 ? four.flatMap(([j, w]) => [j, w / sum]) : rigid(pairs[0]);
}

export class Mesh {
  /** `detail` is 0 near the camera, 1 further off and 2 far away. */
  constructor(detail = 0) {
    this.detail = detail;
    this.least = 0; // shapes smaller than this many metres are left out
    this.points = [];
    this.binds = []; // for each point, what `rigid` or `shared` gave
    this.tones = []; // for each point, light from 0 to 1
    this.cares = []; // for each point, how much it matters when triangles are taken out
    this.own = new Map(); // the look of points that carry their own colour, as the skin of creatures does
    this.corners = []; // three points for each triangle
    this.paints = []; // the look of each corner, an index into `looks`
    this.creases = []; // for each triangle
    this.looks = [];
    this.lookAt = new Map();
    this.frame = SELF;
    this.flip = false;
    this.bind = rigid(0);
    this.crease = -2; // the cosine of the widest angle that still looks smooth; -2 smooths everything
    this.tone = 1;
    this.care = 1;
  }

  /** Adds everything that `make` draws as seen through a frame. */
  inside(frame, make) { const leave = this.enter(frame); make(); leave(); }

  /** Goes into a frame and gives the way back out, for jobs in steps. */
  enter(frame) {
    const { frame: before, flip } = this;
    this.frame = within(before, frame);
    this.flip = dot(cross(this.frame.slice(0, 3), this.frame.slice(3, 6)), this.frame.slice(6, 9)) < 0;
    return () => { this.frame = before; this.flip = flip; };
  }

  /** Runs `make` with other settings: bind, crease, tone or care. */
  using(settings, make) { const undo = this.set(settings); make(); undo(); }

  /** Changes settings and gives the way back. */
  set(settings) {
    const before = {};
    for (const key of Object.keys(settings)) before[key] = this[key];
    Object.assign(this, settings);
    return () => { Object.assign(this, before); };
  }

  point(p, bind = this.bind, tone = this.tone) {
    const q = this.frame === SELF ? p : through(this.frame, p);
    this.points.push(q[0], q[1], q[2]);
    this.binds.push(bind);
    this.tones.push(tone);
    this.cares.push(this.care);
    return this.binds.length - 1;
  }

  /** A point given in the model's own places, whatever the present frame. */
  world(p, bind) { const { frame } = this; this.frame = SELF; const id = this.point(p, bind); this.frame = frame; return id; }

  at(id) { return [this.points[id * 3], this.points[id * 3 + 1], this.points[id * 3 + 2]]; }

  paint(look) {
    const key = look[0] + 256 * (look[1] + 256 * (look[2] + 256 * look[3])) + 4294967296 * (look[4] + (look[5] ? 256 : 0) + 512 * look[6]);
    let id = this.lookAt.get(key);
    if (id === undefined) { id = this.looks.length; this.looks.push(look); this.lookAt.set(key, id); }
    return id;
  }

  /** Three points, anticlockwise as seen from outside. A look, or one for each corner. */
  tri(a, b, c, look, lookB = look, lookC = look) {
    if (a === b || b === c || a === c) return;
    const [pa, pb, pc] = [this.paint(look), lookB === look ? -1 : this.paint(lookB), lookC === look ? -1 : this.paint(lookC)];
    if (this.flip) {
      this.corners.push(a, c, b);
      this.paints.push(pa, pc < 0 ? pa : pc, pb < 0 ? pa : pb);
    } else {
      this.corners.push(a, b, c);
      this.paints.push(pa, pb < 0 ? pa : pb, pc < 0 ? pa : pc);
    }
    this.creases.push(this.crease);
  }

  /** Lower left, lower right, upper right, upper left, as seen from outside. */
  quad(a, b, c, d, look, lookB = look, lookC = look, lookD = look) {
    this.tri(a, b, c, look, lookB, lookC);
    this.tri(a, c, d, look, lookC, lookD);
  }

  /** The surface between two rows of points, the second above the first. `look` may be a function of the column. */
  between(low, high, look, closed = true) {
    const n = low.length;
    for (let j = 0; j < (closed ? n : n - 1); j++) {
      const k = (j + 1) % n;
      const l = typeof look === 'function' ? look(j) : look;
      if (l) this.quad(low[j], low[k], high[k], high[j], l);
    }
  }

  /** Rows of points from the lowest to the highest. `look` may be a function of the row and column. */
  rows(rows, look, closed = true) {
    for (let i = 0; i < rows.length - 1; i++) this.between(rows[i], rows[i + 1], typeof look === 'function' ? (j) => look(i, j) : look, closed);
  }

  /** Closes a ring of points with a fan round its middle, moved by `lift`. `up` when it is the top end. */
  cap(ring, look, up = true, lift = [0, 0, 0], bind = undefined) {
    const n = ring.length;
    if (this.frame !== SELF) lift = turned(this.frame, lift);
    const m = [0, 0, 0];
    for (const id of ring) for (let i = 0; i < 3; i++) m[i] += this.points[id * 3 + i] / n;
    this.points.push(m[0] + lift[0], m[1] + lift[1], m[2] + lift[2]);
    this.binds.push(bind ?? this.binds[ring[0]]);
    this.tones.push(this.tones[ring[0]]);
    this.cares.push(this.care);
    const middle = this.binds.length - 1;
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      const l = typeof look === 'function' ? look(j) : look;
      if (up) this.tri(ring[j], ring[k], middle, l);
      else this.tri(ring[k], ring[j], middle, l);
    }
    return middle;
  }

  /** Copies of points, so that a surface starts afresh there with a sharp edge. */
  again(ring) { return ring.map((id) => { this.points.push(...this.at(id)); this.binds.push(this.binds[id]); this.tones.push(this.tones[id]);
    this.cares.push(this.cares[id]); return this.binds.length - 1; }); }

  get triangles() { return this.creases.length; }

  /** Every triangle seen from its other side too, from triangle `from` on: for thin things such as leaves. */
  bothSides(from) {
    const to = this.triangles;
    const copies = new Map();
    const copy = (id) => { if (!copies.has(id)) copies.set(id, this.again([id])[0]); return copies.get(id); };
    for (let t = from; t < to; t++) {
      const [a, b, c] = this.corners.slice(t * 3, t * 3 + 3);
      this.corners.push(copy(a), copy(c), copy(b));
      this.paints.push(this.paints[t * 3], this.paints[t * 3 + 2], this.paints[t * 3 + 1]);
      this.creases.push(this.creases[t]);
    }
  }

  /** The finished arrays; `corners` is how much corners and folds are darkened. `finishing` is the same as a job in steps. */
  finish(o) { return runNow(this.finishing(o)); }

  * finishing({ corners: darkCorners = 1 } = {}) {
    const { points, corners, paints, creases } = this;
    const count = creases.length;
    const places = this.binds.length;
    const faces = new Float64Array(count * 3);
    const smooth = new Float64Array(places * 3); // every face at a point, whatever the angle
    const ends = new Uint32Array(places + 1);
    for (let t = 0; t < count; t++) {
      const a = corners[t * 3] * 3; const b = corners[t * 3 + 1] * 3; const c = corners[t * 3 + 2] * 3;
      const ux = points[c] - points[a]; const uy = points[c + 1] - points[a + 1]; const uz = points[c + 2] - points[a + 2];
      const vx = points[b] - points[a]; const vy = points[b + 1] - points[a + 1]; const vz = points[b + 2] - points[a + 2];
      // x right, y up, z forward is a left-handed set, so the product is turned.
      const nx = uy * vz - uz * vy; const ny = uz * vx - ux * vz; const nz = ux * vy - uy * vx;
      faces[t * 3] = nx; faces[t * 3 + 1] = ny; faces[t * 3 + 2] = nz;
      for (let k = t * 3; k < t * 3 + 3; k++) { const p = corners[k] * 3; smooth[p] += nx; smooth[p + 1] += ny; smooth[p + 2] += nz; ends[corners[k] + 1]++; }
    }
    for (let i = 0; i < places; i++) ends[i + 1] += ends[i];
    const fill = ends.slice(0, places);
    const around = new Uint32Array(count * 3);
    for (let i = 0; i < corners.length; i++) around[fill[corners[i]]++] = (i / 3) | 0;

    yield;
    // Simplifying takes points away but moves none, so what is left keeps the light that it had.
    const light = this.light ??= yield* this.lightAt(smooth, darkCorners);
    // As many vertices as corners at most. Those of one point hang in a chain, so that equal ones are found again.
    const n = corners.length;
    const out = { positions: new Float32Array(n * 3), normals: new Int8Array(n * 4), colours: new Uint8Array(n * 4), materials: new Uint8Array(n * 4),
      joints: new Uint8Array(n * 4), weights: new Uint8Array(n * 4) };
    const indices = new Uint32Array(n); let used = 0;
    const chain = new Int32Array(places).fill(-1); const next = new Int32Array(n); const painted = new Int32Array(n);
    let vertices = 0;
    for (let i = 0; i < corners.length; i++) {
      const t = (i / 3) | 0; if (!(i % 3600)) yield;
      const size = root(faces[t * 3] ** 2 + faces[t * 3 + 1] ** 2 + faces[t * 3 + 2] ** 2);
      if (size < 1e-11) { i = t * 3 + 2; continue; }
      const p = corners[i];
      let x = 0; let y = 0; let z = 0;
      if (creases[t] <= -2) { x = smooth[p * 3]; y = smooth[p * 3 + 1]; z = smooth[p * 3 + 2]; } else {
        for (let k = ends[p]; k < ends[p + 1]; k++) {
          const o = around[k] * 3;
          const own = root(faces[o] ** 2 + faces[o + 1] ** 2 + faces[o + 2] ** 2);
          const flat = faces[o] * faces[t * 3] + faces[o + 1] * faces[t * 3 + 1] + faces[o + 2] * faces[t * 3 + 2];
          if (own === 0 || flat < creases[t] * own * size) continue;
          // Large faces win, so they stay flat while their rounded edges catch the light.
          x += faces[o] * own; y += faces[o + 1] * own; z += faces[o + 2] * own;
        }
      }
      let l = root(x * x + y * y + z * z);
      if (l < 1e-14) { x = faces[t * 3]; y = faces[t * 3 + 1]; z = faces[t * 3 + 2]; l = size; }
      const nx = Math.round((x / l) * 127); const ny = Math.round((y / l) * 127); const nz = Math.round((z / l) * 127);
      let at = chain[p];
      while (at >= 0 && (painted[at] !== paints[i] || out.normals[at * 4] !== nx || out.normals[at * 4 + 1] !== ny || out.normals[at * 4 + 2] !== nz)) at = next[at];
      if (at < 0) {
        at = vertices++; next[at] = chain[p]; chain[p] = at; painted[at] = paints[i];
        const four = at * 4;
        for (let k = 0; k < 3; k++) out.positions[at * 3 + k] = points[p * 3 + k];
        out.normals[four] = nx; out.normals[four + 1] = ny; out.normals[four + 2] = nz;
        const look = this.looks[paints[i]];
        for (let k = 0; k < 3; k++) out.colours[four + k] = look[k];
        out.colours[four + 3] = Math.round(clamp(light[p] * this.tones[p], 0, 1) * 255);
        for (let k = 0; k < 4; k++) out.materials[four + k] = look[3 + k];
        const bind = this.binds[p];
        let left = 255;
        for (let k = 0; k < 4; k++) {
          const w = k * 2 < bind.length ? (k * 2 + 2 >= bind.length ? left : Math.min(left, Math.round(bind[k * 2 + 1] * 255))) : 0;
          out.joints[four + k] = w ? bind[k * 2] : 0;
          out.weights[four + k] = w;
          left -= w;
        }
      }
      indices[used++] = at;
    }
    // A tiny triangle may have been dropped halfway; none is ever left with fewer than three corners.
    used -= used % TRIPLE;
    for (const [name, all] of Object.entries(out)) out[name] = all.slice(0, vertices * (name === 'positions' ? 3 : 4));
    return { ...out, indices: vertices > 65535 ? indices.slice(0, used) : Uint16Array.from(indices.subarray(0, used)) };
  }

  /** How much of the sky each point can see, found by looking through a coarse picture of the model. */
  * lightAt(normals, strength) {
    const { points } = this;
    const places = this.binds.length;
    const light = new Float32Array(places).fill(1);
    if (!places || !strength) return light;
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < points.length; i++) { const k = i % 3; if (points[i] < low[k]) low[k] = points[i]; if (points[i] > high[k]) high[k] = points[i]; }
    const cell = Math.max(high[0] - low[0], high[1] - low[1], high[2] - low[2], 1e-3) / [44, 24, 14][this.detail];
    const [w, h, d] = [0, 1, 2].map((k) => Math.ceil((high[k] - low[k]) / cell) + 3);
    const full = new Uint8Array(w * h * d);
    const mark = (x, y, z) => { full[(((x - low[0]) / cell + 1.5) | 0) + w * ((((y - low[1]) / cell + 1.5) | 0) + h * (((z - low[2]) / cell + 1.5) | 0))] = 1; };
    for (let t = 0; t < this.creases.length; t++) {
      if (!(t % 1500)) yield;
      const a = this.corners[t * 3] * 3; const b = this.corners[t * 3 + 1] * 3; const c = this.corners[t * 3 + 2] * 3;
      const long = Math.max(Math.abs(points[a] - points[b]), Math.abs(points[a + 1] - points[b + 1]), Math.abs(points[a + 2] - points[b + 2]),
        Math.abs(points[a] - points[c]), Math.abs(points[a + 1] - points[c + 1]), Math.abs(points[a + 2] - points[c + 2]));
      const n = Math.min(60, Math.ceil(long / cell * 1.3));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const u = n ? i / n : 0; const v = n ? j / n : 0; const s = 1 - u - v;
        mark(points[a] * s + points[b] * u + points[c] * v, points[a + 1] * s + points[b + 1] * u + points[c + 1] * v, points[a + 2] * s + points[b + 2] * u + points[c + 2] * v);
      }
    }
    // Blurred once along each axis, so that the darkness has no steps.
    const field = new Float32Array(full.length);
    const spare = new Float32Array(full.length);
    const blur = (from, to, step) => { for (let i = step; i < from.length - step; i++) to[i] = (from[i - step] + 2 * from[i] + from[i + step]) * 0.25; };
    blur(full, field, 1); blur(field, spare, w); blur(spare, field, w * h);
    const look = (x, y, z) => {
      if (x < 0 || y < 0 || z < 0 || x >= w - 1 || y >= h - 1 || z >= d - 1) return 0;
      const i = x | 0; const j = y | 0; const k = z | 0; const u = x - i; const v = y - j; const s = z - k;
      const at = i + w * (j + h * k); const up = at + w * h;
      return ((field[at] * (1 - u) + field[at + 1] * u) * (1 - v) + (field[at + w] * (1 - u) + field[at + w + 1] * u) * v) * (1 - s)
        + ((field[up] * (1 - u) + field[up + 1] * u) * (1 - v) + (field[up + w] * (1 - u) + field[up + w + 1] * u) * v) * s;
    };
    /** How much light comes in from a place along a way. */
    const open = (x, y, z, rx, ry, rz) => { let left = 1;
      for (let r = 0; r < 8; r += 2) left *= 1 - Math.min(1, look(x + rx * REACH[r], y + ry * REACH[r], z + rz * REACH[r]) * REACH[r + 1] * 1.15); return left; };
    yield;
    for (let p = 0; p < places; p++) {
      if (!(p % 500)) yield;
      const i = p * 3;
      const l = root(normals[i] ** 2 + normals[i + 1] ** 2 + normals[i + 2] ** 2);
      if (l < 1e-14) continue;
      const a = normals[i] / l; const b = normals[i + 1] / l; const c = normals[i + 2] / l;
      const x = (points[i] - low[0]) / cell + 1; const y = (points[i + 1] - low[1]) / cell + 1; const z = (points[i + 2] - low[2]) / cell + 1;
      // Two ways square to the first, for a ring of rays round it.
      const flat = Math.abs(b) > 0.9; let ex = flat ? 0 : -c; let ey = flat ? c : 0; let ez = flat ? -b : a;
      const e = root(ex * ex + ey * ey + ez * ez); ex /= e; ey /= e; ez /= e;
      const fx = b * ez - c * ey; const fy = c * ex - a * ez; const fz = a * ey - b * ex;
      // Light comes mostly from above.
      let all = 0.75 + 0.25 * b; let seen = open(x, y, z, a, b, c) * all;
      for (let r = 0; r < 5; r++) {
        const [s, t] = RING[r]; const ry = b * 0.63 + ey * s + fy * t; const from = 0.75 * (0.75 + 0.25 * ry);
        seen += open(x, y, z, a * 0.63 + ex * s + fx * t, ry, c * 0.63 + ez * s + fz * t) * from; all += from;
      }
      light[p] = 1 - (1 - seen / all) * 0.78 * strength;
    }
    return light;
  }
}

/** How far along a ray the light is looked at, in cells, and how much what is there counts. */
const REACH = [1.7, 1, 2.9, 1, 4.6, 0.8, 7, 0.55];
const RING = [0, 1, 2, 3, 4].map((i) => [cos((i / 5) * 2 * Math.PI) * 0.78, sin((i / 5) * 2 * Math.PI) * 0.78]);
