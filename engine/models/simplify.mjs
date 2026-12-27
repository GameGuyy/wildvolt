// Takes triangles out of a mesh until it is small enough, those first that change its shape and its colours least.
// It only ever moves one point onto a neighbour, so every point that is left keeps its place, light and joints.
import { root } from './space.mjs';
import { runNow } from './work.mjs';

const SEAM = 6; // how much an edge between two colours, or an open edge, counts against a plain one

/** A heap of [cost, from, to, age] in typed arrays, smallest cost first. Entries stay in place; only their numbers move. */
class Heap {
  constructor(room) { this.room = room; this.size = 0; this.used = 0; this.order = new Int32Array(room); this.cost = new Float64Array(room);
    this.from = new Int32Array(room); this.to = new Int32Array(room); this.age = new Int32Array(room); }

  before(a, b) { const x = this.cost[a]; const y = this.cost[b]; return x < y || (x === y && (this.from[a] < this.from[b] || (this.from[a] === this.from[b] && this.to[a] < this.to[b]))); }

  grow() {
    this.room *= 2;
    for (const name of ['order', 'cost', 'from', 'to', 'age']) { const wider = new this[name].constructor(this.room); wider.set(this[name]); this[name] = wider; }
  }

  push(cost, from, to, age) {
    if (this.used === this.room) this.grow();
    const e = this.used++;
    this.cost[e] = cost; this.from[e] = from; this.to[e] = to; this.age[e] = age;
    const { order } = this;
    let i = this.size++;
    while (i > 0) { const up = (i - 1) >> 1; if (!this.before(e, order[up])) break; order[i] = order[up]; i = up; }
    order[i] = e;
  }

  /** The number of the cheapest entry, which leaves the heap. */
  pop() {
    const { order } = this;
    const top = order[0]; const e = order[--this.size]; const n = this.size;
    let i = 0;
    for (;;) {
      let k = 2 * i + 1;
      if (k >= n) break;
      if (k + 1 < n && this.before(order[k + 1], order[k])) k++;
      if (!this.before(order[k], e)) break;
      order[i] = order[k]; i = k;
    }
    order[i] = e;
    return top;
  }
}

/** Brings `mesh` down to at most `most` triangles. `simplifying` is the same as a job in steps; see work.mjs. */
export const simplify = (mesh, most) => runNow(simplifying(mesh, most));
export function* simplifying(mesh, most) {
  let left = mesh.triangles;
  if (left <= most) return;
  const { paints, cares } = mesh;
  const points = Float64Array.from(mesh.points); const corners = Int32Array.from(mesh.corners);
  const places = mesh.binds.length;
  const own = new Int32Array(places).fill(-1); for (const [id, look] of mesh.own) own[id] = mesh.paint(look);
  const Q = new Float64Array(places * 10);
  const faces = Array.from({ length: places }, () => []);
  const gone = new Uint8Array(left);
  const plane = (p, a, b, c, d, w) => {
    const i = p * 10;
    Q[i] += w * a * a; Q[i + 1] += w * a * b; Q[i + 2] += w * a * c; Q[i + 3] += w * a * d; Q[i + 4] += w * b * b;
    Q[i + 5] += w * b * c; Q[i + 6] += w * b * d; Q[i + 7] += w * c * c; Q[i + 8] += w * c * d; Q[i + 9] += w * d * d;
  };
  const N = new Float64Array(6); // two normals, for comparing them
  const normal = (o, a, b, c) => {
    a *= 3; b *= 3; c *= 3;
    const ux = points[b] - points[a]; const uy = points[b + 1] - points[a + 1]; const uz = points[b + 2] - points[a + 2];
    const vx = points[c] - points[a]; const vy = points[c + 1] - points[a + 1]; const vz = points[c + 2] - points[a + 2];
    N[o] = uy * vz - uz * vy; N[o + 1] = uz * vx - ux * vz; N[o + 2] = ux * vy - uy * vx;
  };
  // Every edge once, in the order in which it is met: its ends, the paint and face that met it first, how many faces share
  // it, and whether they differ. Edges that start at the same point hang in a chain.
  const room = left * 3; let edges = 0;
  const edge = { p: new Int32Array(room), q: new Int32Array(room), paint: new Int32Array(room), count: new Uint16Array(room), seam: new Uint8Array(room),
    n: new Float64Array(room * 3), next: new Int32Array(room) };
  const chain = new Int32Array(places).fill(-1);
  for (let t = 0; t < gone.length; t++) {
    if (!(t % 1500)) yield;
    const ids = [corners[t * 3], corners[t * 3 + 1], corners[t * 3 + 2]];
    normal(0, ids[0], ids[1], ids[2]);
    const n = [N[0], N[1], N[2]];
    const l = root(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
    for (const id of ids) faces[id].push(t);
    if (l < 1e-12) continue;
    const a = n[0] / l; const b = n[1] / l; const c = n[2] / l;
    const d = -(a * points[ids[0] * 3] + b * points[ids[0] * 3 + 1] + c * points[ids[0] * 3 + 2]);
    for (const id of ids) plane(id, a, b, c, d, l * cares[id]);
    for (let k = 0; k < 3; k++) {
      const [p, q] = [ids[k], ids[(k + 1) % 3]];
      const start = Math.min(p, q); const end = Math.max(p, q);
      let e = chain[start];
      while (e >= 0 && Math.max(edge.p[e], edge.q[e]) !== end) e = edge.next[e];
      if (e < 0) { e = edges++; edge.p[e] = p; edge.q[e] = q; edge.paint[e] = paints[t * 3 + k]; edge.count[e] = 1; edge.n[e * 3] = a; edge.n[e * 3 + 1] = b;
        edge.n[e * 3 + 2] = c; edge.next[e] = chain[start]; chain[start] = e; } else {
        edge.count[e]++;
        if (edge.paint[e] !== paints[t * 3 + k] || edge.n[e * 3] * a + edge.n[e * 3 + 1] * b + edge.n[e * 3 + 2] * c < 0.3) edge.seam[e] = 1;
      }
    }
  }
  yield;
  for (let i = 0; i < edges; i++) {
    if (edge.count[i] === 2 && !edge.seam[i]) continue;
    const p = edge.p[i]; const q = edge.q[i]; const nx = edge.n[i * 3]; const ny = edge.n[i * 3 + 1]; const nz = edge.n[i * 3 + 2];
    // A wall along the edge, so that points slide along it but not away from it.
    const ex = points[q * 3] - points[p * 3]; const ey = points[q * 3 + 1] - points[p * 3 + 1]; const ez = points[q * 3 + 2] - points[p * 3 + 2];
    let a = ey * nz - ez * ny; let b = ez * nx - ex * nz; let c = ex * ny - ey * nx;
    const l = root(a * a + b * b + c * c);
    if (l < 1e-9) continue;
    a /= l; b /= l; c /= l;
    const d = -(a * points[p * 3] + b * points[p * 3 + 1] + c * points[p * 3 + 2]);
    plane(p, a, b, c, d, l * l * SEAM * cares[p]); plane(q, a, b, c, d, l * l * SEAM * cares[q]);
  }
  const error = (i, x, y, z) => Q[i] * x * x + 2 * Q[i + 1] * x * y + 2 * Q[i + 2] * x * z + 2 * Q[i + 3] * x
    + Q[i + 4] * y * y + 2 * Q[i + 5] * y * z + 2 * Q[i + 6] * y + Q[i + 7] * z * z + 2 * Q[i + 8] * z + Q[i + 9];
  const age = new Uint32Array(places);
  const heap = new Heap(edges * 6 + 64);
  const offer = (p, q) => {
    const at = q * 3; const own = p * 3;
    const x = points[at]; const y = points[at + 1]; const z = points[at + 2];
    const dx = points[own] - x; const dy = points[own + 1] - y; const dz = points[own + 2] - z; const far = dx * dx + dy * dy + dz * dz;
    // A little for the length, so that flat places lose their short edges first.
    heap.push(Math.max(0, error(p * 10, x, y, z)) + far * far * 0.02 * cares[p], p, q, age[p] + age[q]);
  };
  for (let i = 0; i < edges; i++) { offer(edge.p[i], edge.q[i]); offer(edge.q[i], edge.p[i]); if (!(i % 4000)) yield; }

  const met = new Int32Array(places).fill(-1); let round = 0; // which points were met in this round
  while (left > most && heap.size) {
    const e = heap.pop(); const from = heap.from[e]; const to = heap.to[e];
    if (heap.age[e] !== age[from] + age[to] || !faces[from].length || !faces[to].length) continue;
    const mine = faces[from]; const kept = [];
    let shared = 0; let folds = false;
    for (let i = 0; i < mine.length; i++) {
      const t = mine[i];
      if (gone[t]) continue;
      const a = corners[t * 3]; const b = corners[t * 3 + 1]; const c = corners[t * 3 + 2];
      if (a === to || b === to || c === to) { shared++; continue; }
      kept.push(t);
      normal(0, a, b, c);
      normal(3, a === from ? to : a, b === from ? to : b, c === from ? to : c);
      const l = root((N[0] * N[0] + N[1] * N[1] + N[2] * N[2]) * (N[3] * N[3] + N[4] * N[4] + N[5] * N[5]));
      if (N[0] * N[3] + N[1] * N[4] + N[2] * N[5] < 0.25 * l) { folds = true; break; }
    }
    if (folds || !shared) continue;
    for (let i = 0; i < mine.length; i++) { const t = mine[i]; if (!gone[t] && (corners[t * 3] === to || corners[t * 3 + 1] === to || corners[t * 3 + 2] === to)) { gone[t] = 1; left--; } }
    const paint = own[to];
    for (let i = 0; i < kept.length; i++) for (let k = kept[i] * 3, end = k + 3; k < end; k++) if (corners[k] === from) { corners[k] = to; if (paint >= 0) paints[k] = paint; }
    const theirs = faces[to]; const all = [];
    for (let i = 0; i < theirs.length; i++) if (!gone[theirs[i]]) all.push(theirs[i]);
    for (let i = 0; i < kept.length; i++) all.push(kept[i]);
    faces[to] = all; faces[from] = [];
    for (let k = 0; k < 10; k++) Q[to * 10 + k] += Q[from * 10 + k];
    age[to] += 1 + age[from];
    round++; met[to] = round; if (!(round % 250)) yield;
    for (let i = 0; i < all.length; i++) for (let k = all[i] * 3, end = k + 3; k < end; k++) { const p = corners[k]; if (met[p] !== round) { met[p] = round; offer(p, to); offer(to, p); } }
  }
  const kept = { corners: [], paints: [], creases: [] };
  for (let t = 0; t < gone.length; t++) if (!gone[t]) { for (let k = t * 3; k < t * 3 + 3; k++) { kept.corners.push(corners[k]); kept.paints.push(paints[k]); } kept.creases.push(mesh.creases[t]); }
  Object.assign(mesh, kept);
}
