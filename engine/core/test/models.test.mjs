// What a game has to carry, and what is offered as ready.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileModels } from '../models/lang.mjs';
import '../models/move.mjs';
import { BASES, RIGS, basesOffered } from '../models/registry.mjs';

const at = (path) => new URL(`../models/${path}`, import.meta.url);
const read = (path) => readFile(at(path), 'utf8');
const compile = (text) => compileModels([{ name: 'a.wv', text }]);
const told = (text) => compile(text).problems.map((p) => p.text).join('\n');

test('only the person and the dog are offered, with the words that were looked at', () => {
  assert.deepEqual(basesOffered().sort(), ['dog', 'person']); assert.deepEqual(Object.keys(BASES).sort(), ['dog', 'none', 'person']); assert.deepEqual(Object.keys(RIGS).sort(), ['beast', 'person', 'thing']);
  assert.match(told('model "A" { base: wolf }'), /base cannot be "wolf"/);
  assert.match(told('model "A" { base: person, hair: long }'), /not ready yet.*spiky/);
  assert.match(told('model "A" { base: person, belt: #ff0000 }'), /not ready yet/);
  assert.match(told('model "A" { base: dog, wings: leather }'), /not ready yet/);
  assert.deepEqual(compile('model "A" { base: person }\nmodel "B" { base: dog }').problems, []);
});

test('free parts and things to hold are not offered, and every one is told with its line', () => {
  const { models, problems } = compile('model "A" {\n  base: person\n  box "hat" { size: 1 1 1 }\n  ball "b" { size: 1 1 1 }\n}');
  assert.equal(models, null); assert.deepEqual(problems.map((p) => p.line), [3, 4]); for (const { text } of problems) assert.match(text, /not ready yet. Leave it out/);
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
  const { models, problems } = compile('model "M" { base: person, skin: brown, top_color: Red }');
  assert.deepEqual(problems, []); assert.match(models.M.skin, /^#[0-9a-f]{6}$/); assert.match(models.M.top_colour, /^#[0-9a-f]{6}$/);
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

test('a game carries only the families that it uses', async (t) => {
  let esbuild;
  try { esbuild = await import('esbuild'); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; t.skip('esbuild is not installed'); return; }
  const size = async (...families) => {
    const contents = `export { buildModel } from './build.mjs'; export { Mover } from './move.mjs'; export { startDrawing } from './viewer/draw.js';${families.map((f) => ` import './ready/${f}.mjs';`).join('')}`;
    const { outputFiles, metafile } = await esbuild.build({ stdin: { contents, resolveDir: fileURLToPath(at('.')) }, bundle: true, minify: true, format: 'esm', write: false, metafile: true });
    return { bytes: outputFiles[0].contents.length, files: Object.keys(metafile.inputs).join(' ') };
  };
  const [person, both] = [await size('person'), await size('person', 'dog')];
  t.diagnostic(`one person ${person.bytes} bytes, person and dog ${both.bytes} bytes`);
  assert.ok(person.bytes < 140_000, `one person: ${person.bytes}`); assert.ok(both.bytes < 175_000, `person and dog: ${both.bytes}`);
  assert.doesNotMatch(person.files, /beasts|beast-moves|crawl|weapons|vehicles|buildings|lang\.mjs/); assert.doesNotMatch(both.files, /crawl|weapons|vehicles|buildings|lang\.mjs/);
});

test('nothing but the list of what is not ready brings in the other families', async () => {
  const files = (await readdir(at('.'), { recursive: true })).map((f) => f.replaceAll('\\', '/')).filter((f) => /\.m?js$/.test(f) && f !== 'unready.mjs');
  for (const file of files) assert.doesNotMatch(await read(file), /from '\.+\/(\w+\/)*(unready|crawlers|crawler-moves|weapons|sports|furniture|nature|buildings|vehicles)\.mjs'/, file);
});

test('the word lists of what is not ready fit the makers that hold it', async () => {
  const { GEAR_WORDS } = await import('../models/person/wear.mjs'); const { HAIR, HAIR_STYLES, HORN_WORDS } = await import('../models/person/head.mjs');
  await import('../../models-unready/index.mjs');
  const { buildModel } = await import('../models/build.mjs');
  assert.deepEqual(Object.keys(HAIR).sort(), [...HAIR_STYLES].sort());
  const plain = buildModel(compile('model "M" { base: person }').models.M, 1).mesh.positions;
  for (const [key, words] of [...Object.entries(GEAR_WORDS), ['horns', HORN_WORDS]]) for (const word of words) {
    if (word === 'none') continue;
    const { models, problems } = compile(`model "M" { base: person, ${key}: ${word} }`); assert.deepEqual(problems, []);
    assert.notDeepEqual(buildModel(models.M, 1).mesh.positions, plain, `${key}: ${word}`);
  }
});
