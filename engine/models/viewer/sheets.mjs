// Draws the picture sheets in models/samples: `node models/viewer/sheets.mjs [part of a name]`.
// It bundles the viewer with esbuild and draws in the Chrome that is installed.
import { readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { buildModel } from '../build.mjs';
import { compileModels } from '../lang.mjs';
import { speedOf } from '../move.mjs';
import { rigKind } from '../registry.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const samples = fileURLToPath(new URL('../samples/', import.meta.url));

/** The viewer as one page that needs no server. */
export async function viewerPage() {
  const { outputFiles } = await build({ entryPoints: [join(here, 'view.js')], bundle: true, write: false, format: 'iife', logLevel: 'silent' });
  const script = outputFiles[0].text.replaceAll('</script', '<\\/script');
  return (await readFile(join(here, 'index.html'), 'utf8')).replace('/*SCRIPT*/', () => script);
}

/** Opens the viewer in Chrome and hands `use` a function that draws one sheet and gives { picture, notes }, the picture as JPG. */
export async function withViewer(use) {
  const file = join(tmpdir(), `wildvolt-viewer-${process.pid}.html`);
  await writeFile(file, await viewerPage());
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(() => window.ready);
    return await use(async (sheet) => {
      const notes = await page.evaluate((s) => window.sheet(s.cells, s), sheet);
      const url = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/jpeg', 0.86));
      if (errors.length) throw new Error(errors.join('\n'));
      return { picture: Buffer.from(url.split(',')[1], 'base64'), notes };
    });
  } finally { await browser.close(); await rm(file, { force: true }); }
}

/** How many seconds a gait takes to come round to where it began, at its own speed. */
export function roundOf(rig, name) {
  const move = rigKind(rig).moves[name];
  return move.rate ? 1 / move.rate(rig, speedOf(rig, name)) : move.long || 1;
}

const SIDE = 1.25; const BEHIND = Math.PI * 0.94; const FRAMES = 8;
/** Eight pictures of a movement; `arc` lifts the body as a game would, metres high. */
function frames(model, rig, move, { long, turn = SIDE, arc = 0, ...more }) {
  const gait = !long; const all = long ?? roundOf(rig, move);
  return Array.from({ length: FRAMES }, (_, i) => {
    const u = i / (gait ? FRAMES : FRAMES - 1);
    return { model, move, turn, pitch: 0.12, t: all * u, lift: arc ? Math.max(0, 1 - ((u - 0.62) / 0.40) ** 2) * arc : 0, ...more };
  });
}
const views = (model, focus, head, tall) => [
  ...[0, 0.75, BEHIND].map((turn, i) => ({ model, turn, move: 'idle', t: 1, pitch: i === 2 ? 0.28 : 0.08, focus })),
  { model, turn: 0.35, move: 'idle', t: 1, pitch: 0.04, on: head, tall },
];
const CELL = 260;
const rows = (list) => ({ width: CELL * FRAMES, height: CELL * list.length, columns: FRAMES, cells: list.flat() });

/** Every sheet: its name and what is on it. */
export function sheetsOf(models) {
  const { Runner, Dog } = models;
  const person = buildModel(Runner, 2).rig; const dog = buildModel(Dog, 2).rig;
  const p = (move, more) => frames(Runner, person, move, { focus: [0.95, 2.25], ...more });
  const d = (move, more) => frames(Dog, dog, move, { focus: [0.42, 1.36], ...more });
  const back = { turn: BEHIND, pitch: 0.28 };
  // Six pictures of the slide at 9 m/s and two of the run that it rises into.
  const slideAndRun = [0.05, 0.2, 0.35, 0.55, 0.68, 0.8, 0.88, 0.96].map((t) => ({ model: Runner, move: 'run', speed: 9, turn: SIDE, pitch: 0.12, focus: [0.95, 2.25], t: 0.5,
    then: [['slide', Math.min(t, 0.8), {}], ...(t > 0.8 ? [['run', t - 0.8, {}]] : [])] }));
  return {
    'runner-views': { width: 2400, height: 800, columns: 4, cells: views(Runner, [0.90, 2.05], 'head', 0.55) },
    'dog-views': { width: 2400, height: 600, columns: 4, cells: views(Dog, [0.37, 1.06], 'head', 0.48) },
    'runner-moves-1': rows([p('idle', { long: 6, turn: 0.6 }), p('walk', {}), p('run', {}), p('run', back)]),
    'runner-moves-2': rows([
      p('jump', { long: 0.8, arc: 0.45, focus: [1.12, 2.7] }), p('jump', { long: 0.8, arc: 0.45, focus: [1.12, 2.7], ...back }),
      p('land_run', { long: 0.4 }), slideAndRun, p('stumble', { long: 0.95 }), p('hit', { long: 0.6 }),
    ]),
    'dog-moves-1': rows([d('idle', { long: 6, turn: 0.7 }), d('trot', {}), d('trot', back)]),
    'dog-moves-2': rows([d('run', {}), d('run', back), d('jump', { long: 0.75, arc: 0.35, focus: [0.55, 1.4] }), d('land', { long: 0.5 })]),
    // As a runner game shows them on a phone: 140 pixels high, from behind.
    'behind-small': {
      width: 140 * 12, height: 140 * 2, columns: 12,
      cells: [['Runner', person, 0.95, 2.1], ['Dog', dog, 0.42, 1.25]].flatMap(([name, rig, y, tall]) => Array.from({ length: 12 }, (_, i) => (
        { model: models[name], move: 'run', t: (roundOf(rig, 'run') * i) / 12, turn: Math.PI, pitch: 0.28, focus: [y, tall] }))),
    },
    // The run at 6, 8, 10 and 12 m/s, a row each, as small and from behind: a player must see which is faster.
    'run-speeds': {
      width: 140 * 12, height: 140 * 4, columns: 12,
      cells: [6, 8, 10, 12].flatMap((speed) => Array.from({ length: 12 }, (_, i) => (
        { model: Runner, move: 'run', speed, t: i / 12 / rigKind(person).moves.run.rate(person, speed), turn: Math.PI, pitch: 0.28, focus: [0.95, 2.1] }))),
    },
    'distance': { width: 2400, height: 800, columns: 4,
      cells: [[Runner, 0, 1], [Runner, 1, 1], [Dog, 0, 0.6], [Dog, 1, 0.6]].map(([model, detail, y]) => ({ model, detail, turn: Math.PI, pitch: 0.3, move: 'run', t: 0.1, focus: [y, 4.4] })) },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { models, problems } = compileModels([{ name: 'runner.wv', text: await readFile(join(samples, 'runner.wv'), 'utf8') }]);
  if (problems.length) throw new Error(problems.map((x) => `${x.line}: ${x.text}`).join('\n'));
  await withViewer(async (draw) => {
    for (const [name, sheet] of Object.entries(sheetsOf(models))) {
      if (process.argv[2] && !name.includes(process.argv[2])) continue;
      const { picture, notes } = await draw(sheet);
      await writeFile(join(samples, `${name}.jpg`), picture);
      console.log(`${name}.jpg  ${Math.round(picture.length / 1024)} KB  ${[...new Set(notes.map((n) => n.split(',')[0]))].join('; ')}`);
    }
  });
}
