// Plays a game with rewards in Chrome with real touches: coins, upgrades, goals, rivals, the shop and the second round.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { compile } from '../rules/lang.mjs';
import { STYLES } from '../ui/styles.mjs';
import { at, driver, files, layout, open, race, skip, toGo } from './browser-tools.mjs';

const text = (page, id) => page.evaluate((one) => document.getElementById(one)?.textContent ?? null, id);
const purse = (page) => page.evaluate(() => window.wvr.hooks.progress.purse);
/** Gives a player something, as if it had been won. `change` gets the progress. The garage shows it when it is written next. */
const have = (page, change) => page.evaluate((code) => { new Function('progress', code)(window.wvr.hooks.progress); }, change);
const styled = (base, more = '') => compile([...files, { name: 'mine.wv', text: `style { base: ${base} }\n${more}` }]).game;

describe('rewards', { concurrency: 4 }, () => {
  test('an upgrade is bought with one touch: coins go down, numbers move, the car grows and the engine is deeper', async (t) => {
    const page = await open(t, { name: 'buy', start: false });
    await have(page, 'progress.purse.coins = 300;');
    await page.tap('#start');
    await page.waitForFunction(() => window.wvr.at === 'menu');
    assert.equal(await text(page, 'coinCount'), '300');
    await page.tap('#step-engine');
    assert.equal((await purse(page)).steps.engine, 1);
    await page.waitForFunction(() => document.getElementById('coinCount').textContent === '50');
    await page.waitForFunction(() => Number(document.getElementById('felt0').textContent) > 290);
    assert.match(await text(page, 'felt'), /Top speed/);
    assert.match(await text(page, 'step-engine'), /Engine 2/);
    const seen = await page.evaluate(() => { const { stage, run, sound } = window.wvr.hooks; const { views } = run.scene; return { own: views[0].car === stage.garage.length - 1, deep: sound.deep }; });
    assert.deepEqual(seen, { own: true, deep: 1 });
    // The next one is too dear: it says how much is missing, and nothing is lost.
    await page.tap('#step-tyres');
    assert.match(await text(page, 'notice'), /Tyres 1: 200 coins to go/);
    assert.equal((await purse(page)).coins, 50);
    // What was bought is kept, and the next race begins with it.
    await page.reload();
    await page.waitForFunction(() => window.wvr?.ready);
    await page.tap('#start');
    assert.equal((await purse(page)).steps.engine, 1);
  });

  test('what the last upgrade brought is said at the start of the next race, once', async (t) => {
    const page = await open(t, { name: 'said' });
    await have(page, 'progress.purse.coins = 300;');
    const top = () => page.evaluate(() => window.wvr.hooks.state.race.cars[0].top);
    const usual = await top();
    await page.tap('#step-engine');
    await page.tap('#go');
    await page.waitForFunction(() => window.wvr.at === 'race');
    assert.match(await text(page, 'hint'), /^Engine 1: 4 km\/h faster$/);
    assert.ok(await top() > usual);
  });

  /** Drives a whole race without drawing it, in the first place, and waits for the card. */
  const drive = async (page, place = 1) => {
    await race(page);
    await toGo(page);
    await driver(page, 'careful');
    await skip(page, "race.phase === 'racing' && race.time > 3");
    // The place is what the test wants; everything else is as the race went.
    await page.evaluate((mine) => { const { cars } = window.wvr.hooks.state.race; const far = Math.max(...cars.map(({ dist }) => dist)); cars[0].dist = mine === 1 ? far + 200 : cars[0].dist; }, place);
    await skip(page, "race.phase === 'finished' || me.finishedAt");
    await driver(page, null);
    await page.waitForFunction(() => window.wvr.at === 'end', null, { timeout: 15000 });
  };

  test('the finish pays: coins fly and are counted, the large button comes within three seconds and buys the first step', async (t) => {
    const page = await open(t, { name: 'pays' });
    await drive(page);
    const began = Date.now();
    const { coins, goals, duel } = await purse(page);
    assert.ok(coins >= 250 && duel.met === 1, `${coins} ${JSON.stringify(goals)}`);
    assert.equal(await text(page, 'coinCount'), '0');
    await page.waitForFunction((all) => document.getElementById('coinCount').textContent === String(all), coins, { timeout: 5000 });
    const main = await page.waitForFunction(() => { const el = document.querySelector('#cards .main'); return el && getComputedStyle(el.closest('.late') ?? el).pointerEvents !== 'none' && el.dataset.press; });
    assert.ok(Date.now() - began < 4500, `${Date.now() - began} ms`);
    assert.equal(await main.jsonValue(), 'step:engine');
    await page.waitForTimeout(500);
    await layout(page, 'finish');
    await page.tap('#cards .main');
    assert.equal((await purse(page)).steps.engine, 1);
    assert.match(await text(page, 'told'), /Engine 1: 4 km\/h faster/);
    await page.waitForFunction((left) => document.getElementById('coinCount').textContent === String(left), coins - 250);
    assert.notEqual(await page.evaluate(() => document.querySelector('#cards .main').dataset.press), 'step:engine');
  });

  test('a touch shows the end of the finish at once, and does not press what appears under it', async (t) => {
    const page = await open(t, { name: 'hurry' });
    await drive(page);
    const { coins } = await purse(page);
    const box = await page.evaluate(() => { const { x, y, width, height } = document.querySelector('#cards .main').getBoundingClientRect(); return [x + width / 2, y + height / 2]; });
    await page.touchscreen.tap(...box);
    assert.deepEqual([await text(page, 'coinCount'), await page.evaluate(() => window.wvr.at), (await purse(page)).steps.engine], [String(coins), 'end', 0]);
    assert.equal(await page.evaluate(() => document.querySelectorAll('#cards .late').length), 0);
    await page.waitForTimeout(420);
    await page.tap('#cards .main');
    assert.equal((await purse(page)).steps.engine, 1);
  });

  for (const base of Object.keys(STYLES)) {
    test(`home of ${base} is clear on every phone, also left-handed, with a notice and in round two`, async (t) => {
      const page = await open(t, { name: `home-${base}`, of: styled(base), size: { width: 800, height: 360 } });
      const all = "for (const key of window.wvr.hooks.keys) progress.races[key] = { stars: 1, best: 80 }; progress.purse.coins = 300;";
      for (const [width, height] of [[800, 360], [667, 320], [360, 800], [360, 640]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(150);
        await page.tap('#raceNext');
        await layout(page, `${base} ${width}x${height}`);
        await page.tap('#step-nitro');
        await layout(page, `${base} ${width}x${height} told`);
        await have(page, all);
      }
      await have(page, 'progress.settings.tune = { left: true };');
      for (let i = 0; i < 5; i++) await page.tap('#raceBack');
      assert.equal(await text(page, 'raceNote'), 'Second round');
      await layout(page, `${base} round two`);
    });
  }
});
