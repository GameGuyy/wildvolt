// One seamless skin over the bones of a creature. Every bone and muscle is a tapered bar; where bars come near each
// other their surfaces melt together, and each point follows the joints of the bars that made it.
import { clamp } from '../src/maths.mjs';
import { root } from './space.mjs';
import { shared } from './mesh.mjs';
import { runNow } from './work.mjs';

/**
 * `bars` is a list of { a, b, ra, rb, wide, joint, side, melt }: from place a to b with a radius at each end, `wide` times
 * as wide across x, moving with `joint`. A bar with a `side` only pulls on its own half. `look(p, joint)` paints.
 * This is a job in steps (see work.mjs); it gives a function that tells how deep a place lies under the skin.
 */
export const flesh = (...given) => runNow(fleshing(...given));
export function* fleshing(mesh, bars, look, { cells = 46, melt = 0.05, care = 1 } = {}) {
  const low = [Infinity, Infinity, Infinity]; const high = [-Infinity, -Infinity, -Infinity];
  const n = bars.length;
  const B = new Float64Array(n * 11);
  bars.forEach(({ a, b = a, ra, rb = ra, wide = 1, melt: own = melt }, i) => {
    const d = [(b[0] - a[0]) / wide, b[1] - a[1], b[2] - a[2]];
    B.set([a[0] / wide, a[1], a[2], ...d, d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-12, ra, rb, wide, own], i * 11);
    for (let k = 0; k < 3; k++) { const w = k ? 1 : wide; const swell = own * 0.5; low[k] = Math.min(low[k], a[k] - ra * w - swell, b[k] - rb * w - swell);
      high[k] = Math.max(high[k], a[k] + ra * w + swell, b[k] + rb * w + swell); }
  }); // where bars melt together the skin swells past them
  const longest = Math.max(high[0] - low[0], high[1] - low[1], high[2] - low[2]);
  const cell = longest / Math.max(10, Math.round(cells * [1, 0.55, 0.3][mesh.detail]));
  for (let i = 0; i < n; i++) for (const k of [7, 8]) B[i * 11 + k] = Math.max(B[i * 11 + k], cell * 0.64); // thinner than this would fall through the net
  const one = (i, x, y, z) => { // the distance to a bar, below zero inside
    const o = i * 11; const wide = B[o + 9];
    const px = x / wide - B[o]; const py = y - B[o + 1]; const pz = z - B[o + 2];
    const t = clamp((px * B[o + 3] + py * B[o + 4] + pz * B[o + 5]) / B[o + 6], 0, 1);
    const dx = px - B[o + 3] * t; const dy = py - B[o + 4] * t; const dz = pz - B[o + 5] * t;
    return (root(dx * dx + dy * dy + dz * dz) - (B[o + 7] + (B[o + 8] - B[o + 7]) * t)) * (wide < 1 ? wide : 1);
  };
  const near = new Int32Array(n); let count = 0; // the bars near the place that is being worked out
  const gather = (x, y, z, reach, melted) => { count = 0; for (let i = 0; i < n; i++) if (one(i, x, y, z) < reach + B[i * 11 + 10] * melted) near[count++] = i; };
  const depth = (x, y, z) => {
    let d = 1e9;
    for (let u = 0; u < count; u++) {
      const i = near[u]; const e = one(i, x, y, z); const k = B[i * 11 + 10];
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  };
  /** The depth again, and in G the way out of the body. */
  const G = new Float64Array(3);
  const slope = (x, y, z) => {
    let d = 1e9; let gx = 0; let gy = 0; let gz = 0;
    for (let u = 0; u < count; u++) {
      const o = near[u] * 11; const wide = B[o + 9]; const k = B[o + 10]; const flat = wide < 1 ? wide : 1;
      const px = x / wide - B[o]; const py = y - B[o + 1]; const pz = z - B[o + 2]; const bx = B[o + 3]; const by = B[o + 4]; const bz = B[o + 5];
      const at = (px * bx + py * by + pz * bz) / B[o + 6]; const t = at < 0 ? 0 : at > 1 ? 1 : at;
      const dx = px - bx * t; const dy = py - by * t; const dz = pz - bz * t; const l = root(dx * dx + dy * dy + dz * dz) || 1e-12; const more = B[o + 8] - B[o + 7];
      const e = (l - (B[o + 7] + more * t)) * flat; const s = t === at ? more / B[o + 6] : 0;
      const ex = ((dx / l - s * bx) * flat) / wide; const ey = (dy / l - s * by) * flat; const ez = (dz / l - s * bz) * flat;
      const h = Math.max(k - Math.abs(d - e), 0) / k; const own = e < d ? 1 - h / 2 : h / 2; // how much this bar pulls on the melted skin
      gx += (ex - gx) * own; gy += (ey - gy) * own; gz += (ez - gz) * own;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    const l = root(gx * gx + gy * gy + gz * gz) || 1; G[0] = gx / l; G[1] = gy / l; G[2] = gz / l;
    return d;
  };
  // An odd count across, so that both sides come out alike.
  const sizes = low.map((v, k) => Math.ceil((high[k] - v) / cell) + 3);
  const from = low.map((v, k) => (v + high[k]) / 2 - ((sizes[k] - 1) / 2) * cell);
  const [nx, ny, nz] = sizes;
  const D = new Float64Array(nx * ny * nz).fill(1e9);
  const BLOCK = 5; let done = 0;
  for (let z0 = 0; z0 < nz; z0 += BLOCK) for (let y0 = 0; y0 < ny; y0 += BLOCK) for (let x0 = 0; x0 < nx; x0 += BLOCK) {
    const [cx, cy, cz] = [from[0] + (x0 + 2) * cell, from[1] + (y0 + 2) * cell, from[2] + (z0 + 2) * cell];
    const reach = cell * 3.6; // from the middle of a block to its corners, and a little
    gather(cx, cy, cz, reach, 1.3);
    if (!count) continue;
    const [x1, y1, z1] = [Math.min(nx, x0 + BLOCK), Math.min(ny, y0 + BLOCK), Math.min(nz, z0 + BLOCK)];
    const deep = depth(cx, cy, cz) < -reach; // nothing but flesh here
    for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) D[x + nx * (y + ny * z)] = deep ? -1e9 : depth(from[0] + x * cell,
      from[1] + y * cell, from[2] + z * cell);
    if (!(++done % 48)) yield;
  }
  // One point in every cell that the surface passes through.
  const ids = new Int32Array(nx * ny * nz).fill(-1);
  const paints = [];
  const away = new Float64Array(n);
  const bindOf = (p) => {
    let least = Infinity;
    for (let u = 0; u < count; u++) { const i = near[u]; const { side = 0 } = bars[i]; away[u] = side && p[0] * side < 0 ? Infinity : one(i, p[0], p[1], p[2]); if (away[u] < least) least = away[u]; }
    const pairs = []; let best = 0; let most = -1;
    for (let u = 0; u < count; u++) {
      if (away[u] === Infinity) continue;
      const i = near[u]; const soft = Math.min(bars[i].ra, bars[i].rb ?? bars[i].ra) * 0.7 + B[i * 11 + 10] * 0.35; const w = Math.max(0, 1 - (away[u] - least) / soft);
      if (w > 0) { pairs.push(bars[i].joint, w * w); if (w > most) { most = w; best = bars[i].joint; } }
    }
    return [shared(pairs), best];
  };
  const before = { crease: mesh.crease, care: mesh.care }; Object.assign(mesh, { crease: -2, care });
  for (let z = 0; z < nz - 1; z++) { if (z % 2) yield; for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const o = x + nx * (y + ny * z);
    let mask = 0;
    for (let k = 0; k < 8; k++) if (D[o + (k & 1) + nx * ((k >> 1 & 1) + ny * (k >> 2))] < 0) mask |= 1 << k;
    if (mask === 0 || mask === 255) continue;
    let sx = 0; let sy = 0; let sz = 0; let hits = 0;
    for (let k = 0; k < 8; k++) for (let axis = 0; axis < 3; axis++) {
      if (k >> axis & 1) continue;
      const m = k | 1 << axis;
      if ((mask >> k & 1) === (mask >> m & 1)) continue;
      const da = D[o + (k & 1) + nx * ((k >> 1 & 1) + ny * (k >> 2))]; const db = D[o + (m & 1) + nx * ((m >> 1 & 1) + ny * (m >> 2))];
      const t = da / (da - db);
      sx += (k & 1) + (axis === 0 ? t : 0); sy += (k >> 1 & 1) + (axis === 1 ? t : 0); sz += (k >> 2) + (axis === 2 ? t : 0); hits++;
    }
    const p = [from[0] + (x + sx / hits) * cell, from[1] + (y + sy / hits) * cell, from[2] + (z + sz / hits) * cell];
    gather(p[0], p[1], p[2], cell * 2, 1.3);
    // Slide it onto the true surface.
    for (let turn = 0; turn < 2; turn++) { const s = clamp(slope(p[0], p[1], p[2]), -cell * 0.5, cell * 0.5); for (let k = 0; k < 3; k++) p[k] -= G[k] * s; }
    const [bind, joint] = bindOf(p);
    const id = mesh.point(p, bind);
    ids[o] = id;
    paints[id] = look(p, joint);
    mesh.own.set(id, paints[id]);
  } }
  yield;
  const quad = (a, b, c, d, out) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (!out) mesh.quad(a, b, c, d, paints[a], paints[b], paints[c], paints[d]); else mesh.quad(a, d, c, b, paints[a], paints[d], paints[c], paints[b]);
  };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const o = x + nx * (y + ny * z); const inside = D[o] < 0;
    if (inside !== D[o + 1] < 0) quad(ids[o - nx - nx * ny], ids[o - nx * ny], ids[o], ids[o - nx], inside);
    if (inside !== D[o + nx] < 0) quad(ids[o - 1 - nx * ny], ids[o - 1], ids[o], ids[o - nx * ny], inside);
    if (inside !== D[o + nx * ny] < 0) quad(ids[o - 1 - nx], ids[o - nx], ids[o], ids[o - 1], inside);
  }
  Object.assign(mesh, before);
  /** How deep a place lies under the skin, in metres; above zero outside. */
  for (let i = 0; i < n; i++) near[i] = i;
  count = n;
  return (p) => depth(p[0], p[1], p[2]);
}
