// Draws the picture sheets that people look at: `node core/test/models/sheets.mjs <folder> [part of a name]`. It draws them
// on the test page, with the light of its looks, in the Chrome that is installed.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { buildModel } from '../../models/build.mjs';
import { speedOf } from '../../models/move.mjs';
import { rigKind } from '../../models/registry.mjs';
import { buildModelPage } from './page.mjs';
import { models } from './sample.mjs';

/** Opens the test page and hands `use` its page of Chrome and a function that draws one sheet: { picture, notes }, the picture as JPG. */
export async function withPage(use) {
  const file = await buildModelPage();
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(file.href);
    await page.waitForFunction(() => window.wvr?.hooks.came.length === 2, null, { timeout: 30000 });
    await page.evaluate(() => { window.wvr.hooks.state.hidden = true; }); // nothing else is drawn meanwhile
    return await use(async (sheet) => {
      if (sheet.look) await page.evaluate((name) => window.wvr.hooks.goTo(name), sheet.look);
      const { picture, notes } = await page.evaluate(({ cells, air, ...rest }) => window.wvr.hooks.sheet(cells, rest, air), sheet);
      if (errors.length) throw new Error(errors.join('\n'));
      return { picture: Buffer.from(picture.split(',')[1], 'base64'), notes };
    }, page);
  } finally { await browser.close(); }
}

/** How many seconds a gait takes to come round to where it began, at its own speed or at `speed`. */
export function roundOf(rig, name, speed = speedOf(rig, name)) {
  const move = rigKind(rig).moves[name];
  return move.rate ? 1 / move.rate(rig, speed) : move.long || 1;
}

const [RUNNER, DOG] = [0, 1]; // who comes first on the page
const SIDE = 1.25, BEHIND = Math.PI * 0.94, FRAMES = 8, CELL = 260;
const RIGS = [models.Runner, models.Dog].map((model) => buildModel(model, 2).rig);
const PAPER = [0.62, 0.69, 0.77];
const FOCUS = [[0.95, 2.25], [0.42, 1.36]];
/** Eight pictures of a movement; `arc` lifts the body as a game would, metres high. */
function frames(who, move, { long, turn = SIDE, arc = 0, ...more } = {}) {
  const all = long ?? roundOf(RIGS[who], move, more.speed);
  return Array.from({ length: FRAMES }, (_, i) => {
    const u = i / (long ? FRAMES - 1 : FRAMES);
    return { who, move, turn, pitch: 0.12, focus: FOCUS[who], bare: PAPER, t: all * u, lift: arc ? Math.max(0, 1 - ((u - 0.62) / 0.40) ** 2) * arc : 0, ...more };
  });
}
export const views = (who, focus, tall, more) => [
  ...[0, 0.75, BEHIND].map((turn, i) => ({ who, turn, t: 1, pitch: i === 2 ? 0.28 : 0.08, focus, bare: PAPER, ...more })),
  { who, turn: 0.35, t: 1, pitch: 0.04, on: 'head', focus: [0, tall], bare: PAPER, ...more },
];
const rows = (list) => ({ width: CELL * FRAMES, height: CELL * list.length, columns: FRAMES, cells: list.flat() });
const small = (who, tall, speed) => Array.from({ length: 12 }, (_, i) => ({ who, move: 'run', speed, bare: PAPER, t: (roundOf(RIGS[who], 'run', speed) * i) / 12, turn: Math.PI, pitch: 0.28, focus: [FOCUS[who][0], tall] }));

const back = { turn: BEHIND, pitch: 0.28 };
/** Every sheet by name. `look` is one of page/looks.wv. */
export const sheets = {
  'runner-views': { look: 'noon', width: 2400, height: 800, columns: 4, cells: views(RUNNER, [0.90, 2.05], 0.55) },
  'dog-views': { look: 'noon', width: 2400, height: 600, columns: 4, cells: views(DOG, [0.37, 1.06], 0.48) },
  'runner-moves': { look: 'noon', ...rows([
    frames(RUNNER, 'walk'), frames(RUNNER, 'run'), frames(RUNNER, 'run', back),
    frames(RUNNER, 'jump', { long: 0.8, arc: 0.45, focus: [1.12, 2.7] }), frames(RUNNER, 'jump', { long: 0.8, arc: 0.45, focus: [1.12, 2.7], ...back }),
    frames(RUNNER, 'slide', { long: 0.8 }), frames(RUNNER, 'stumble', { long: 0.95 }),
  ]) },
  'dog-moves': { look: 'noon', ...rows([frames(DOG, 'trot'), frames(DOG, 'run'), frames(DOG, 'run', back), frames(DOG, 'jump', { long: 0.75, arc: 0.35, focus: [0.55, 1.4] })]) },
  // As a runner game shows them on a phone: 140 pixels high, from behind. The run at 6 to 12 m/s: a player must see which is faster.
  'behind-small': { look: 'noon', width: 140 * 12, height: 140 * 5, columns: 12, cells: [...[6, 8, 10, 12].flatMap((speed) => small(RUNNER, 2.1, speed)), ...small(DOG, 1.25)] },
  // Three looks as rows: from near, in a crowd, and at the lowest quality.
  ...Object.fromEntries(['noon', 'evening', 'city'].map((look) => [`light-${look}`, { look, width: 2100, height: 700, columns: 6,
    cells: [RUNNER, DOG].flatMap((who) => [{}, { crowd: true }, { level: 4 }].flatMap((more) => [0.5, BEHIND].map((turn) => ({ who, move: 'run', t: 0.1, turn, pitch: 0.15, focus: [FOCUS[who][0], who ? 1.5 : 2.3], ...more })))) }])),
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , folder, wanted = ''] = process.argv;
  if (!folder) throw new Error('Say where the pictures go: node core/test/models/sheets.mjs <folder>');
  await withPage(async (draw) => {
    for (const [name, sheet] of Object.entries(sheets)) {
      if (!name.includes(wanted)) continue;
      const { picture } = await draw(sheet);
      await writeFile(join(folder, `${name}.jpg`), picture);
      console.log(`${name}.jpg  ${Math.round(picture.length / 1024)} KB`);
    }
  });
}
