// The families that are not ready: they build and move without errors. Nothing here says that they look good.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MOST_TRIANGLES, buildModel } from '../../core/models/build.mjs';
import { Mover, movementsOf } from '../../core/models/move.mjs';
import { HAIR, HAIR_STYLES, HORN_WORDS } from '../../core/models/person/head.mjs';
import { GEAR_WORDS } from '../../core/models/person/wear.mjs';
import { FIELDS } from '../../core/models/offer.mjs';
import { BASES } from '../../core/models/registry.mjs';
import { compileModels } from '../lang.mjs';

const compile = (text) => compileModels([{ name: 'a.wv', text }]);
const plain = (base) => { const { game, problems } = compile(`model "M" { base: ${base} }`); assert.deepEqual(problems, [], base); return game.M; };
const finite = (list) => { for (const v of list) if (!Number.isFinite(v)) return false; return true; };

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
  for (const base of ['person', 'dog']) for (const [key, { words }] of Object.entries(FIELDS[base])) for (const word of words ?? []) {
    const { game, problems } = compile(`model "M" { base: ${base}, ${key}: ${word} }`); assert.deepEqual(problems, [], word);
    const { mesh, triangles } = buildModel(game.M, 2); assert.ok(triangles > 50 && finite(mesh.positions), `${key}: ${word}`);
  }
});

test('the word lists of what is not ready fit the makers that hold it', () => {
  assert.deepEqual(Object.keys(HAIR).sort(), [...HAIR_STYLES].sort());
  const plain = buildModel(compile('model "M" { base: person }').game.M, 1).mesh.positions;
  for (const [key, words] of [...Object.entries(GEAR_WORDS), ['horns', HORN_WORDS]]) for (const word of words) {
    if (word === 'none') continue;
    const { game, problems } = compile(`model "M" { base: person, ${key}: ${word} }`); assert.deepEqual(problems, []);
    assert.notDeepEqual(buildModel(game.M, 1).mesh.positions, plain, `${key}: ${word}`);
  }
});
