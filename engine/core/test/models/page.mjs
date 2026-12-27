// Builds the test page of the models, by the way that every section takes: a language with `model` in it, compiled by the
// kit, and a page that gets nothing but plain JSON.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { DIST, joinPage } from '../../build/page.mjs';
import { fillPage } from '../../fill.mjs';
import { LOOK, Reader, compileWith, fill, namedBlocks } from '../../lang.mjs';
import { MODEL, modelsIn, withModels } from '../../models/lang.mjs';

const here = new URL('./', import.meta.url);
const LANGUAGE = { fields: { look: LOOK, ...MODEL }, nameless: [], example: 'model "Hero" { base: person }' };

function assemble(blocks, reportIn) {
  const looks = namedBlocks(blocks, 'look', { plural: 'looks', most: 20, make: (block, report) => ({ name: block.name, ...fill(block, LOOK, report) }) }, reportIn);
  return { title: 'People and animals', looks: Object.fromEntries(looks.map(({ value }) => [value.name, value])), models: modelsIn(blocks, reportIn).map(({ value }) => value), music: { mood: 'calm', tempo: 90, key: 'c_major' } };
}
export const compileGame = (files, how) => compileWith(files, withModels(Reader), LANGUAGE, assemble, how);

/** Writes dist/models.html and gives its address. */
export async function buildModelPage() {
  const files = await Promise.all(['page/looks.wv', 'runner.wv'].map(async (name) => ({ name: name.split('/').pop(), text: await readFile(new URL(name, here), 'utf8') })));
  const { game, problems } = compileGame(files);
  if (problems.length) throw new Error(problems.map((p) => `${p.file}:${p.line} ${p.text}`).join('\n'));
  await mkdir(DIST, { recursive: true });
  const file = new URL('models.html', DIST);
  await writeFile(file, fillPage(await joinPage(here), game.title, { gameId: 'models', version: 1, game }));
  return file;
}
