// Many copies of a few shapes: trees, houses, lamps, crates. They stand in groups that are tested together, are
// simpler from far away, and one call draws all of a kind.

import { changing, inSight, makeMesh, send, soft } from './gl.js';
import { SHAPE_PARTS } from './shape.js';

/** Numbers for each copy: place 3, heading, sizes 3, slope ahead, colour 3, and one of its own. */
export const COPY_FLOATS = 12;
const COPY_PARTS = [[4, 4, 'f'], [5, 4, 'f'], [6, 4, 'f']]; // where a shader finds them
const MOST = 340; // of one kind on the screen

/** Sorts copies of one kind by group. Each item is one number, by which `groupOf` finds its group, and COPY_FLOATS more. */
export function packCopies(list, groups, groupOf) {
  list.sort((a, b) => groupOf(a) - groupOf(b));
  const starts = new Uint16Array(groups + 1);
  for (const item of list) starts[groupOf(item) + 1]++;
  for (let i = 0; i < groups; i++) starts[i + 1] += starts[i];
  return { starts, places: new Float32Array(list.flatMap((item) => item.slice(1))) };
}

/**
 * Makes meshes for the named kinds; `kept` holds them from one place to the next. In `kinds` each name has: its shape
 * from near, its shape from far, the crease of its edges, the metres where one becomes the other, and where it ends.
 */
export function copyMeshes(gl, kept, kinds, names) {
  for (const name of names) {
    if (kept[name]) continue;
    const [near, far, crease, change, end] = kinds[name];
    const levels = near === far ? [near] : [near, far];
    kept[name] = {
      change, end,
      levels: levels.map((make) => {
        const moving = changing(gl, MOST * COPY_FLOATS);
        return { ...moving, count: 0, mesh: makeMesh(gl, make().finish(crease), SHAPE_PARTS, { buffer: moving.buffer, parts: COPY_PARTS }) };
      }),
    };
  }
  return kept;
}

/**
 * Draws the copies in sight. `placed` has packed: { name: what packCopies gave }, groups, and balls: four numbers for
 * each group, the middle of what stands in it. `reach` shortens how far things are drawn, from 1 down.
 * `alter(name, data, to, near, scene)`, if given, may change the numbers of a copy for this frame.
 */
export function drawCopies(gl, program, kept, placed, view, eye, reach, stats, alter, scene) {
  gl.useProgram(program);
  const { packed, groups, balls } = placed;
  for (const name in packed) {
    const kind = kept[name];
    const { starts, places } = packed[name];
    const end = kind.end * reach;
    const change = kind.change * Math.max(0.5, reach);
    for (const level of kind.levels) level.count = 0;
    for (let g = 0; g < groups; g++) {
      if (starts[g] === starts[g + 1]) continue;
      const dx = balls[g * 4] - eye[0];
      const dz = balls[g * 4 + 2] - eye[2];
      const far = Math.sqrt(dx * dx + dz * dz);
      if (far > end + 100 || !inSight(view, balls, g * 4, 10, kind.end > 700 ? 130 : 95)) continue;
      for (let k = starts[g]; k < starts[g + 1]; k++) {
        const from = k * COPY_FLOATS;
        const x = places[from] - eye[0];
        const z = places[from + 2] - eye[2];
        const away = Math.sqrt(x * x + z * z);
        if (away > end) continue;
        const level = kind.levels[away > change ? kind.levels.length - 1 : 0];
        if (level.count >= MOST) continue;
        const to = level.count++ * COPY_FLOATS;
        const { data } = level;
        for (let i = 0; i < COPY_FLOATS; i++) data[to + i] = places[from + i];
        data[to + 5] *= soft(end, end * 0.86, away); // grows out of the haze
        if (alter) alter(name, data, to, away <= change, scene);
      }
    }
    for (const level of kind.levels) {
      if (!level.count) continue;
      send(gl, level, level.count * COPY_FLOATS);
      gl.bindVertexArray(level.mesh.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, level.mesh.count, level.mesh.type, 0, level.count);
      stats.calls++;
      stats.triangles += (level.mesh.count / 3) * level.count;
    }
  }
}
