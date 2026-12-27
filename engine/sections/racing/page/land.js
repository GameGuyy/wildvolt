// The ground a track lies on: hills, shore and the banks beside the road.

import { clamp, mix, random, soft } from '../../../core/page/gl.js';

const EDGE = 280; // metres of ground beyond the road
const BLOCK = 10; // squares to a side that are drawn or skipped together

/** What a track looks like as a place, from what stands beside it. */
export function placeOf(track) {
  const long = {};
  for (const { from, to, kind } of track.scenery) long[kind] = (long[kind] ?? 0) + to - from;
  const of = (...kinds) => kinds.reduce((sum, kind) => sum + (long[kind] ?? 0), 0);
  const city = of('towers', 'neon');
  const coast = of('palms', 'cranes');
  const wild = of('rocks', 'fields', 'pines');
  const most = Math.max(city, coast, wild, 1);
  return {
    coast: coast === most || coast > city * 0.6,
    city: city === most && coast < city * 0.6,
    paved: city === most,
    far: city === most || of('cranes') > 100 ? 'city' : of('pines') >= of('rocks', 'fields') && of('pines') > 0 ? 'peaks' : of('rocks') > of('palms', 'fields') ? 'mesas' : 'hills',
  };
}

/** Heights over a grid, and how far each point is from a road. */
export function buildLand(track, place, seed) {
  const roads = [track, ...track.forks.map((fork) => fork.path)];
  let [x0, x1, z0, z1, low] = [1e9, -1e9, 1e9, -1e9, 1e9];
  for (let i = 0; i < track.count; i++) {
    const [x, y, z] = [track.pos[i * 3], track.pos[i * 3 + 1], track.pos[i * 3 + 2]];
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); low = Math.min(low, y);
  }
  const wide = Math.max(x1 - x0, z1 - z0) + EDGE * 2;
  const cell = clamp(wide / 96, 12, 44);
  const nx = Math.ceil((x1 - x0 + EDGE * 2) / cell) + 1;
  const nz = Math.ceil((z1 - z0 + EDGE * 2) / cell) + 1;
  const [ox, oz] = [x0 - EDGE, z0 - EDGE];
  const rnd = random(seed);
  const waves = Array.from({ length: 7 }, (_, i) => {
    const a = rnd() * 6.28;
    const f = (0.006 + i * 0.0042) * (0.8 + rnd() * 0.4);
    return [Math.cos(a) * f, Math.sin(a) * f, rnd() * 6.28, 1 / (1 + i * 0.6)];
  });
  const hills = (x, z) => waves.reduce((sum, [a, b, c, k]) => sum + Math.sin(x * a + z * b + c) * k, 0) / 2.6;
  const seaTurn = rnd() * 6.28;
  const sea = [Math.cos(seaTurn), Math.sin(seaTurn)];
  const middle = [(x0 + x1) / 2, (z0 + z1) / 2];
  const water = place.coast ? low - 2.6 : null;
  const size = place.city ? 1.2 : place.far === 'peaks' ? 34 : place.far === 'mesas' ? 9 : 15;

  // Each piece of road tells the points round it how near and how high it is.
  const near = new Float32Array(nx * nz).fill(1e9);
  const roof = new Float32Array(nx * nz).fill(1e9); // the ground must stay under this
  const sum = new Float32Array(nx * nz);
  const weight = new Float32Array(nx * nz);
  const onBridge = (road, s) => road.scenery.some((r) => r.kind === 'bridge' && s > r.from + 6 && s < r.to - 6);
  for (const road of roads) {
    for (let i = 0; i < road.count; i += 4) {
      const [x, y, z] = [road.pos[i * 3], road.pos[i * 3 + 1], road.pos[i * 3 + 2]];
      const half = road.width[i] / 2;
      const deep = onBridge(road, i * road.step) ? 11 : 0;
      const keep = half + cell * 1.5 + 4;
      const reach = Math.ceil(150 / cell);
      const [cx, cz] = [Math.round((x - ox) / cell), Math.round((z - oz) / cell)];
      const tilt = Math.abs(road.right[i * 3 + 1]) * (half + cell);
      for (let b = Math.max(0, cz - reach); b <= Math.min(nz - 1, cz + reach); b++) {
        for (let a = Math.max(0, cx - reach); a <= Math.min(nx - 1, cx + reach); a++) {
          const n = b * nx + a;
          const d = Math.hypot(ox + a * cell - x, oz + b * cell - z);
          if (d - half < near[n]) near[n] = d - half;
          if (d < keep) roof[n] = Math.min(roof[n], y - 0.5 - deep - tilt * 0.6);
          const w = 1 / (d * d + 60);
          sum[n] += y * w * w; weight[n] += w * w;
        }
      }
    }
  }
  const height = new Float32Array(nx * nz);
  let average = 0;
  for (let i = 0; i < track.count; i++) average += track.pos[i * 3 + 1] / track.count;
  for (let b = 0; b < nz; b++) {
    for (let a = 0; a < nx; a++) {
      const n = b * nx + a;
      const [x, z] = [ox + a * cell, oz + b * cell];
      const away = Math.min(near[n], 400);
      const base = weight[n] > 0 ? mix(sum[n] / weight[n], average, soft(60, 150, away)) : average;
      const free = soft(8, 130, away);
      let y = base - 0.6 + (hills(x, z) + 0.35) * size * free + soft(120, 400, away) * size * 0.6;
      if (place.coast) {
        const out = ((x - middle[0]) * sea[0] + (z - middle[1]) * sea[1]) / Math.max(120, wide / 2 - EDGE);
        const wet = soft(-0.15, 0.45, out) * soft(16, 75, away);
        y = mix(y, water - 7, wet);
      }
      height[n] = Math.min(y, roof[n]);
    }
  }

  const at = (list, x, z) => {
    const u = clamp((x - ox) / cell, 0, nx - 1.001);
    const v = clamp((z - oz) / cell, 0, nz - 1.001);
    const [a, b] = [Math.floor(u), Math.floor(v)];
    const [p, q] = [u - a, v - b];
    const n = b * nx + a;
    // The same two triangles to a square as the mesh has.
    return p + q < 1
      ? list[n] + (list[n + 1] - list[n]) * p + (list[n + nx] - list[n]) * q
      : list[n + nx + 1] + (list[n + nx] - list[n + nx + 1]) * (1 - p) + (list[n + 1] - list[n + nx + 1]) * (1 - q);
  };

  return {
    nx, nz, cell, ox, oz, height, near, water, city: place.paved,
    heightAt: (x, z) => at(height, x, z),
    /** Metres to the edge of the nearest road, looked up point by point. */
    roadAt(x, z) {
      let best = 1e9;
      for (const road of roads) {
        for (let i = 0; i < road.count; i += 4) {
          const dx = road.pos[i * 3] - x;
          const dz = road.pos[i * 3 + 2] - z;
          const d = dx * dx + dz * dz;
          if (d < best) best = d;
        }
      }
      return Math.sqrt(best) - track.width[0] / 2;
    },
    /** Whether point `i` of a shortcut still lies on the main road. */
    overlap(path, i) {
      for (let k = 0; k < track.count; k++) {
        if (Math.hypot(track.pos[k * 3] - path.pos[i * 3], track.pos[k * 3 + 2] - path.pos[i * 3 + 2]) < track.width[k] / 2 + path.width[i] / 2 + 1) return true;
      }
      return false;
    },
  };
}

/**
 * The ground as a mesh in blocks. Two rings of far points carry it to the
 * horizon. A vertex is place (3 numbers) and normal with nearness to a road.
 */
export function landMesh(land) {
  const { nx, nz, cell, ox, oz, height, near } = land;
  const reach = [3200, 700];
  const columns = [...reach.map((r) => ox - r), ...Array.from({ length: nx }, (_, i) => ox + i * cell), ...[...reach].reverse().map((r) => ox + (nx - 1) * cell + r)];
  const rows = [...reach.map((r) => oz - r), ...Array.from({ length: nz }, (_, i) => oz + i * cell), ...[...reach].reverse().map((r) => oz + (nz - 1) * cell + r)];
  const [w, h] = [columns.length, rows.length];
  const inside = (i, j) => clamp(j - 2, 0, nz - 1) * nx + clamp(i - 2, 0, nx - 1);
  const bytes = new ArrayBuffer(w * h * 16);
  const floats = new Float32Array(bytes);
  const signed = new Int8Array(bytes);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const n = j * w + i;
      floats[n * 4] = columns[i]; floats[n * 4 + 1] = height[inside(i, j)]; floats[n * 4 + 2] = rows[j];
      const dx = (height[inside(i + 1, j)] - height[inside(i - 1, j)]) / (2 * cell);
      const dz = (height[inside(i, j + 1)] - height[inside(i, j - 1)]) / (2 * cell);
      const l = 127 / Math.hypot(dx, 1, dz);
      signed.set([-dx * l, l, -dz * l, 127 * (1 - soft(2, 26, near[inside(i, j)]))], n * 16 + 12);
    }
  }
  const indices = [];
  const blocks = []; // first index, count, and a ball round the block
  for (let b = 0; b < h - 1; b += BLOCK) {
    for (let a = 0; a < w - 1; a += BLOCK) {
      const first = indices.length;
      const [a1, b1] = [Math.min(w - 1, a + BLOCK), Math.min(h - 1, b + BLOCK)];
      let [low, high] = [1e9, -1e9];
      for (let j = b; j < b1; j++) {
        for (let i = a; i < a1; i++) {
          const n = j * w + i;
          indices.push(n, n + w, n + 1, n + 1, n + w, n + w + 1);
          low = Math.min(low, floats[n * 4 + 1]); high = Math.max(high, floats[n * 4 + 1]);
        }
      }
      const [x0, x1, z0, z1] = [columns[a], columns[a1], rows[b], rows[b1]];
      blocks.push([first, indices.length - first, (x0 + x1) / 2, (low + high) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0, high - low) / 2]);
    }
  }
  return { vertices: new Uint8Array(bytes), indices: new Uint16Array(indices), blocks: new Float32Array(blocks.flat()) };
}
