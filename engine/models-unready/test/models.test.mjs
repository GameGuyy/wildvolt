import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import '../index.mjs';
import { BASES } from '../../core/models/registry.mjs';
import { Builder, MOST_TRIANGLES, buildLevels, buildModel } from '../../core/models/build.mjs';
import { compileModels } from '../../core/models/lang.mjs';
import { Mover, movementsOf, speedOf } from '../../core/models/move.mjs';

const compile = (text) => compileModels([{ name: 'a.wv', text }]);
const sample = compile(await readFile(new URL('../../core/test/models/runner.wv', import.meta.url), 'utf8'));
const { Runner, Dog } = sample.models;
const plain = (base) => { const { models, problems } = compile(`model "M" { base: ${base} }`); assert.deepEqual(problems, [], base); return models.M; };
const finite = (list) => { for (const v of list) if (!Number.isFinite(v)) return false; return true; };
/** Where the point [x, y, z] of the model at rest is now, moved by joint `j`. */
const carried = (joints, j, [x, y, z]) => [0, 1, 2].map((k) => joints[j * 12 + k * 4] * x + joints[j * 12 + k * 4 + 1] * y + joints[j * 12 + k * 4 + 2] * z + joints[j * 12 + k * 4 + 3]);

test('the samples compile', () => { assert.deepEqual(sample.problems, []); assert.ok(Runner && Dog); });

test('the runner and the dog keep to the triangles of a phone at every distance', () => {
  assert.deepEqual(MOST_TRIANGLES, [6000, 1500, 250]);
  for (const model of [Runner, Dog]) for (const detail of [0, 1, 2]) {
    const { triangles, mesh } = buildModel(model, detail);
    assert.ok(triangles <= MOST_TRIANGLES[detail] && triangles > MOST_TRIANGLES[detail] * 0.5, `${model.base} ${detail}: ${triangles}`);
    assert.ok(mesh.indices.every((i) => i * 3 < mesh.positions.length));
  }
});

test('every kind of model builds, within its triangles, and moves without a number going wrong', () => {
  for (const base of Object.keys(BASES)) {
    if (base === 'none') continue;
    const { mesh, rig, triangles } = buildModel(plain(base), 1);
    assert.ok(triangles > 0 && triangles <= MOST_TRIANGLES[1], `${base}: ${triangles}`);
    assert.ok(finite(mesh.positions), base);
    for (let i = 0; i < mesh.weights.length; i += 4) assert.equal(mesh.weights[i] + mesh.weights[i + 1] + mesh.weights[i + 2] + mesh.weights[i + 3], 255, base);
    assert.ok(mesh.joints.every((j) => j < rig.count), base);
    const mover = new Mover(rig);
    for (const { name } of movementsOf(rig)) { assert.ok(mover.play(name), `${base} ${name}`); for (let i = 0; i < 12; i++) { mover.step(0.09); assert.ok(finite(mover.joints), `${base} ${name}`); } }
  }
});

test('every word of a person and of the dog builds', () => {
  for (const base of ['person', 'dog']) for (const [key, { words }] of Object.entries(BASES[base].fields)) for (const word of words ?? []) {
    const { models, problems } = compile(`model "M" { base: ${base}, ${key}: ${word} }`); assert.deepEqual(problems, [], word);
    const { mesh, triangles } = buildModel(models.M, 2); assert.ok(triangles > 50 && finite(mesh.positions), `${key}: ${word}`);
  }
});

test('the same words always give the same model', () => {
  for (const model of [Runner, Dog]) { const [a, b] = [buildModel(model, 0).mesh, buildModel(model, 0).mesh]; for (const key of Object.keys(a)) assert.deepEqual(a[key], b[key], key); }
});

/** How fast the lowest part of a foot goes over the ground while it is down, as a share of the speed of the body. */
function slide(model, name, asked) {
  const { mesh, rig } = buildModel(model, 0); const speed = asked ?? speedOf(rig, name);
  const feet = new Map(); // every sole, by the joint that carries it alone
  for (let i = 0; i < mesh.positions.length / 3; i++) {
    if (mesh.weights[i * 4] < 250 || mesh.positions[i * 3 + 1] > 0.012) continue;
    const j = mesh.joints[i * 4]; if (!feet.has(j)) feet.set(j, []);
    feet.get(j).push([mesh.positions[i * 3], mesh.positions[i * 3 + 1], mesh.positions[i * 3 + 2]]);
  }
  assert.ok(feet.size >= 2, `${name}: ${feet.size} feet`);
  const mover = new Mover(rig); mover.play(name, { fade: 0, speed }); mover.step(0);
  const DT = 1 / 240; let worst = 0; let deep = 0; let down = 0; const slips = [];
  for (let n = 0; n < 480; n++) {
    const before = Float32Array.from(mover.joints); mover.step(DT);
    for (const [j, points] of feet) {
      let low = Infinity; let at = null;
      for (const p of points) { const y = carried(mover.joints, j, p)[1]; if (y < low) { low = y; at = p; } }
      deep = Math.min(deep, low);
      const [was, now] = [carried(before, j, at), carried(mover.joints, j, at)];
      if (low > 0.004 || Math.abs(now[1] - was[1]) > 0.02 * speed * DT) continue;
      down++; slips.push(Math.abs((now[2] - was[2]) / DT + speed) / speed);
    }
  }
  slips.sort((a, b) => a - b); worst = slips[Math.floor(slips.length * 0.9)];
  return { worst, deep, down };
}
test('feet on the ground stay where they are, and do not sink into it', () => {
  for (const [model, name, speed] of [[Runner, 'walk'], [Runner, 'run'], [Runner, 'run', 9], [Runner, 'run', 12], [Dog, 'trot'], [Dog, 'run'], [Dog, 'run', 9], [Dog, 'run', 12]]) {
    const { worst, deep, down } = slide(model, name, speed);
    assert.ok(down > 40, `${model.base} ${name}: down ${down}`);
    assert.ok(worst < 0.08, `${model.base} ${name} slides by ${worst}`);
    assert.ok(deep > -0.035, `${model.base} ${name} sinks ${deep}`);
  }
});

test('a jump holds its last pose until the landing, and the change to another movement is smooth', () => {
  for (const model of [Runner, Dog]) {
    const { rig } = buildModel(model, 1); const mover = new Mover(rig); const spot = new Float32Array(12);
    const { long } = movementsOf(rig).find((m) => m.name === 'jump');
    mover.play('run', { fade: 0 }); mover.step(0.3); mover.play('jump'); mover.step(long); assert.ok(mover.done);
    const held = Float32Array.from(mover.joints); mover.step(1); mover.joints.forEach((v, i) => assert.ok(Math.abs(v - held[i]) < 0.02));
    mover.point('head', spot); let last = Array.from(spot.slice(9)); mover.play('land');
    for (let i = 0; i < 90; i++) {
      if (i === 40) mover.play('run');
      mover.step(1 / 60); mover.point('head', spot); const now = Array.from(spot.slice(9));
      assert.ok(Math.hypot(...now.map((v, k) => v - last[k])) < 0.12, `${model.base} leaps at ${i}`); last = now;
    }
  }
});

test('mistakes are told with their line and the nearest word', () => {
  const { problems } = compile('model "A" {\n  base: persn\n}');
  assert.equal(problems[0].line, 2); assert.match(problems[0].text, /person/);
  assert.ok(compile('model "A" { base: person, hieght: 2 }').problems.some((p) => /height/.test(p.text)));
  assert.ok(compile('modle "__proto__" {').problems.length);
});

test('hostile text is turned away quickly', () => {
  for (const text of ['{'.repeat(150000), 'model "a" {'.repeat(14000), 'a:'.repeat(75000), '"'.repeat(150000), `model "a" { blob "b" { balls: ${'1 '.repeat(70000)}} }`]) {
    const from = performance.now(); assert.ok(compile(text).problems.length); assert.ok(performance.now() - from < 1500, text.slice(0, 12));
  }
});

test('the viewer draws both models in Chrome without an error', async (t) => {
  let sheets;
  try { sheets = await import('../models/viewer/sheets.mjs'); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; t.skip('esbuild and playwright-core are not installed'); return; }
  // The pictures of a gait show one stride from its beginning to its end.
  for (const [model, name, least, most] of [[Runner, 'run', 0.5, 0.8], [Dog, 'run', 0.25, 0.5]]) {
    const { rig } = buildModel(model, 1); const round = sheets.roundOf(rig, name); assert.ok(round > least && round < most, `${model.base}: ${round} s`);
    const mover = new Mover(rig); mover.play(name, { fade: 0 }); mover.step(0); const from = Float32Array.from(mover.joints);
    mover.step(round); for (const [i, v] of mover.joints.entries()) assert.ok(Math.abs(v - from[i]) < 0.01, `${model.base} joint ${i}`);
  }
  await sheets.withViewer(async (draw) => {
    const { picture, notes } = await draw({ width: 400, height: 200, columns: 2, cells: [{ model: Runner, move: 'run', t: 0.2 }, { model: Dog, move: 'trot', t: 0.2 }] });
    assert.equal(notes.length, 2); assert.ok(picture.length > 8000, `${picture.length} bytes`);
  });
});

test('a build in pieces gives the same bytes as the direct one, and equal models share a mesh', async () => {
  let pauses = 0; const builder = new Builder({ piece: 0, pause: async () => { pauses++; } });
  for (const model of [Runner, Dog]) {
    pauses = 0;
    const [later, again] = [builder.next(model), builder.next({ ...model, name: 'Twin' })];
    assert.equal(await later, await again);
    assert.ok(pauses > 25, `${pauses} pauses`);
    const direct = buildLevels(model, [0, 1]);
    for (const [i, made] of (await later).entries()) {
      assert.deepEqual(made.mesh, direct[i].mesh); assert.deepEqual(made.mesh, buildModel(model, i).mesh);
      assert.ok(made.triangles <= MOST_TRIANGLES[i]);
    }
  }
  // What is let go is built anew, for that model alone, and whoever holds a result keeps it.
  const [person, dog] = [await builder.next(Runner), await builder.next(Dog)]; builder.forget({ ...Runner, name: 'Twin' });
  const anew = builder.next(Runner); assert.notEqual(await anew, person); assert.deepEqual((await anew)[1].mesh, person[1].mesh); assert.equal(await builder.next(Dog), dog);
  builder.next(Runner, [1]); builder.forget(); assert.equal(builder.made.size, 0); assert.ok(person[0].mesh.positions.length);
  assert.notEqual(await builder.next(Runner, [2]), await builder.next({ ...Runner, hair_colour: '#c0a050' }, [2]));
});
