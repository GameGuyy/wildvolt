// What a section can ask of the people and the animals: the words that are ready, the meshes, and what a page carries.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Builder, MOST_TRIANGLES, buildLevels, buildModel } from '../models/build.mjs';
import '../models/move.mjs';
import { basesOffered } from '../models/offer.mjs';
import { BASES, RIGS } from '../models/registry.mjs';
import { compile, models, told } from './models/sample.mjs';

const { Runner, Dog } = models;
const at = (path) => new URL(`../models/${path}`, import.meta.url);
const read = (path) => readFile(at(path), 'utf8');

// ---- Words ----

test('only the person and the dog are offered, with the words that were looked at', () => {
  assert.deepEqual(basesOffered().sort(), ['dog', 'person']); assert.deepEqual(Object.keys(BASES).sort(), ['dog', 'none', 'person']); assert.deepEqual(Object.keys(RIGS).sort(), ['beast', 'person', 'thing']);
  assert.match(told('model "A" { base: wolf }'), /base cannot be "wolf"/);
  assert.match(told('model "A" { base: person, hair: long }'), /not ready yet.*spiky/);
  assert.match(told('model "A" { base: person, belt: #ff0000 }'), /not ready yet/);
  assert.match(told('model "A" { base: dog, wings: leather }'), /not ready yet/);
  assert.deepEqual(compile('model "A" { base: person }\nmodel "B" { base: dog }').problems, []);
});

test('free parts and things to hold are not offered, and every one is told with its line', () => {
  const { game, problems } = compile('model "A" {\n  base: person\n  box "hat" { size: 1 1 1 }\n  ball "b" { size: 1 1 1 }\n}');
  assert.equal(game, null); assert.deepEqual(problems.map((p) => p.line), [3, 4]); for (const { text } of problems) assert.match(text, /not ready yet. Leave it out/);
  assert.match(told('model "A" { box "a" { size: 1 1 1 } }'), /not ready yet/); assert.match(told('model "A" { base: none }'), /base cannot be "none".*person, dog/);
  assert.match(told('model "A" { base: person, right_hand: sword }'), /right_hand is not ready yet/); assert.match(told('model "A" { }'), /needs a base, as in base: person\. There are: person, dog/);
  assert.doesNotMatch(told('model "A" { base: person, qqqqqq: 1 }'), /_hand/);
});

test('whoever follows the advice for an everyday word is not refused again', async () => {
  const words = [...new Set((await read('words.mjs')).replace(/\/\/.*/g, '').match(/\b[a-z_]{2,}\b/g))];
  assert.ok(words.length > 200); let followed = 0;
  for (const base of ['person', 'dog']) for (const key of words) for (const value of ['red', '#ff0000', 'hoodie', 'jacket', 'jeans', 'shorts', 'boots', 'woman', 'strong', 'kid', 'bald', 'cartoon', 'floppy']) {
    const text = told(`model "M" { base: ${base}, ${key}: ${value} }`);
    for (const [, line] of text.matchAll(/Write (\w+: #?\w+)/g)) { followed++; assert.equal(told(`model "M" { base: ${base}, ${line} }`), '', `${base}, ${key}: ${value} > ${text}`); }
  }
  assert.ok(followed > 100, `${followed}`);
  for (const [line, answer] of [['shirt: jacket', /jacket is not ready yet.*hoodie/], ['pants: jeans', /not ready yet|joggers/], ['gender: woman', /feminine is not ready yet.*neutral/], ['cap: red', /not ready yet/]]) {
    assert.match(told(`model "M" { base: person, ${line} }`), answer); }
});

test('everyday words are understood, or answered with the word to write', () => {
  const { game, problems } = compile('model "M" { base: person, skin: brown, top_color: Red }');
  assert.deepEqual(problems, []); assert.match(game.M.skin, /^#[0-9a-f]{6}$/); assert.match(game.M.top_colour, /^#[0-9a-f]{6}$/);
  assert.match(told('model "M" { base: person, top_color: red, top_colour: blue }'), /given twice/);
  const of = (line) => told(`model "M" { base: person, ${line} }`);
  assert.match(of('shirt: red'), /top_colour: #[0-9a-f]{6}/); assert.match(of('shirt: hoodie'), /Write top: hoodie/); assert.match(of('shoes: sneakers'), /Write shoes: trainers/);
  assert.match(of('build: strong'), /strong.*not ready yet.*slim/); assert.match(of('figure: female'), /not ready yet.*neutral/);
  for (const [word, base] of [['girl', 'person'], ['zombie', 'person'], ['puppy', 'dog']]) assert.match(told(`model "M" { base: ${word} }`), new RegExp(`Write base: ${base}`));
  assert.match(of('skin: chartreuse'), /red.*brown/);
});

test('a list of words in a mistake is whole', () => {
  const text = told('model "M" { base: person, qqqqqq: 1 }');
  assert.match(text, /style, height.*wear, head/); assert.doesNotMatch(text, /\.\.\./);
});

test('mistakes are told with their line and the nearest word', () => {
  const { problems } = compile('model "A" {\n  base: persn\n}');
  assert.equal(problems[0].line, 2); assert.match(problems[0].text, /person/);
  assert.ok(compile('model "A" { base: person, hieght: 2 }').problems.some((p) => /height/.test(p.text)));
  assert.ok(compile('modle "__proto__" {').problems.length);
});

test('hostile text is turned away quickly', () => {
  for (const text of ['{'.repeat(150000), 'model "a" {'.repeat(14000), 'a:'.repeat(75000), '"'.repeat(150000)]) {
    const from = performance.now(); assert.ok(compile(text).problems.length); assert.ok(performance.now() - from < 1500, text.slice(0, 12));
  }
});

// ---- Meshes ----

test('the runner and the dog keep to the triangles of a phone at every distance', () => {
  assert.deepEqual(MOST_TRIANGLES, [6000, 1500, 250]);
  for (const model of [Runner, Dog]) for (const detail of [0, 1, 2]) {
    const { triangles, mesh } = buildModel(model, detail);
    assert.ok(triangles <= MOST_TRIANGLES[detail] && triangles > MOST_TRIANGLES[detail] * 0.5, `${model.base} ${detail}: ${triangles}`);
    assert.ok(mesh.indices.every((i) => i * 3 < mesh.positions.length));
  }
});

test('the same words always give the same model', () => {
  for (const model of [Runner, Dog]) { const [a, b] = [buildModel(model, 0).mesh, buildModel(model, 0).mesh]; for (const key of Object.keys(a)) assert.deepEqual(a[key], b[key], key); }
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

// ---- What a page carries ----

test('a page grows only by the families that it uses, and never by the reader', async (t) => {
  let esbuild; let shortShaders;
  try { esbuild = await import('esbuild'); ({ shortShaders } = await import('../build/page.mjs')); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; t.skip('esbuild is not installed'); return; }
  const size = async (...families) => {
    const models = families.length ? "export { Cast, atPoint, stand, startModelPrograms } from './core/page/models.js'; export { Mover, slideHeight, speedOf } from './core/models/move.mjs';" : '';
    const contents = `import './sections/example/page/main.js'; ${models} ${families.map((f) => `import './core/models/${f}/index.mjs';`).join(' ')}`;
    const { outputFiles, metafile } = await esbuild.build({ stdin: { contents, resolveDir: fileURLToPath(at('../../')) }, bundle: true, minify: true, format: 'iife', globalName: 'made', target: 'es2020', legalComments: 'none', write: false, metafile: true, plugins: [shortShaders] });
    return { bytes: outputFiles[0].contents.length, files: Object.keys(metafile.inputs).join(' ') };
  };
  const [none, person, both] = [await size(), await size('person'), await size('person', 'beasts')];
  const [one, two] = [person.bytes - none.bytes, both.bytes - none.bytes];
  t.diagnostic(`a page grows by ${one} bytes with a person, by ${two} with a person and the dog`);
  assert.ok(one <= 135 * 1024, `one person: ${one}`); assert.ok(two <= 170 * 1024, `person and dog: ${two}`);
  assert.doesNotMatch(none.files, /core\/models/); assert.doesNotMatch(person.files, /models\/beasts/);
  assert.doesNotMatch(both.files, /unready|lang\.mjs|offer\.mjs|fields\.mjs/);
});

test('nothing outside its own folder brings in what is not ready', async () => {
  for (const folder of ['core', 'sections']) {
    const root = new URL(`../../${folder}/`, import.meta.url);
    for (const file of (await readdir(root, { recursive: true })).filter((f) => /\.m?js$/.test(f) && !/[\\/]?test[\\/]/.test(f))) assert.doesNotMatch(await readFile(new URL(file.replaceAll('\\', '/'), root), 'utf8'), /(from|import) ?\(?'[^']*models-unready/, file);
  }
});
