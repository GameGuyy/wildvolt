// Plays races with rules of their own in Chrome, from the start to the finish: however one ends there is one card and one
// payment, and it is kept. The language cannot write such races yet, so their rules are put into a finished game.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { compile } from '../rules/lang.mjs';
import { measureOf } from '../rules/referee.mjs';
import { at, driver, game, layout, open, race, skip, toGo } from './browser-tools.mjs';
import { files as oldFiles } from './old/old.mjs';

const RACES = {
  lost: { rules: { clock: { from: 8, gate: 0 }, end: [{ when: 'done', gives: 'rank' }, { when: 'clock', gives: 'lose' }] } },
  score: { rules: { rank: ['score'], score: { drift: 100 }, end: [{ when: 'time', at: 8, gives: 'rank' }] }, before: 'race.sheet.score[0] = 4250;' },
  out: { rules: { out: [{ last: 8 }], end: [{ when: 'left', count: 1, gives: 'win' }, { when: 'out', gives: 'rank' }] }, before: 'race.cars[0].dist = race.cars[0].best = 0; race.cars[0].s = 0;' },
  alone: { rivals: 0, rules: { par: { of: 'time', steps: [500, 600, 700] }, end: [{ when: 'done', gives: 'rank' }] } },
};
const GAMES = { plain: compile(oldFiles).game, rewards: game };
const gameWith = (of, { rules, rivals = 3 }) => ({ ...of, races: of.races.map((one, i) => (i ? one : { ...one, laps: 1, rivals, rules, measure: measureOf(rules) })) });

/** What the page shows and keeps of the first race. */
const seen = (page) => page.evaluate(() => {
  const { progress, state } = window.wvr.hooks;
  const cards = [...document.querySelectorAll('#cards .main')].filter((el) => el.getClientRects().length);
  return { result: state.race.result, races: Object.values(progress.races), coins: progress.purse?.coins, misses: Object.values(progress.purse?.misses ?? {}), cards: cards.length, text: document.getElementById('cards').textContent };
});

describe('races with rules', { concurrency: 4 }, () => {
  for (const [kind, of] of Object.entries(GAMES)) for (const [name, how] of Object.entries(RACES)) test(`${name}, ${kind}: one card, one payment, and kept as it was`, async (t) => {
    const about = { name: `rules-${kind}-${name}`, of: gameWith(of, how) };
    const page = await open(t, about);
    await race(page);
    await toGo(page);
    await driver(page, 'careful');
    await skip(page, 'race.time > 5');
    await page.waitForTimeout(300);
    const hud = await page.evaluate(() => Object.fromEntries(['placeNo', 'lap', 'clock'].map((id) => [id, document.getElementById(id)?.textContent ?? null])));
    const [, tenths] = /^0:(\d+\.\d)$/.exec(hud.clock) ?? [];
    assert.ok(name === 'lost' || name === 'score' ? tenths < 3.1 : tenths >= 5, `${name}: ${hud.clock}`);
    assert.equal(hud.placeNo === null, name === 'alone', 'who races alone has no place');
    assert.equal(hud.lap, { lost: 'Sprint', alone: 'Sprint', score: 'Lap 1', out: 'Lap 1' }[name]);
    await page.evaluate((code) => { const { race: now } = window.wvr.hooks.state; new Function('race', code)(now); }, how.before ?? '');
    await skip(page, "race.phase === 'finished'");
    await driver(page, null);
    await at(page, 'end');
    const end = await seen(page);
    await layout(page, `${kind} ${name}`);
    const { stars, value, place, why } = end.result;
    assert.deepEqual({ lost: ['clock', 0, null], score: ['time', 3, 4250], out: ['out', 0, value], alone: ['done', 3, value] }[name], [why, stars, value], JSON.stringify(end.result));
    assert.equal(end.cards, 1);
    assert.deepEqual(end.races, [{ stars, best: value ? Math.round(value * 1000) / 1000 : 0 }]);
    assert.doesNotMatch(end.text, /null|undefined|NaN/);
    if (name === 'score') assert.match(end.text, /4250/);
    if (name === 'alone') assert.equal(place, 1);
    // The card speaks of a place only where that was what the race was about.
    const placed = name === 'score' || name === 'out';
    assert.equal(/1st|2nd|3rd|4th/.test(end.text), placed, end.text);
    assert.equal(/first three/.test(end.text), name === 'out', end.text);
    if (kind === 'rewards') assert.equal(/Place/.test(end.text), placed, end.text);
    if (kind === 'rewards') {
      assert.ok(end.coins >= (stars === 3 ? 500 : 250) && end.coins < 900, `${end.coins} coins`);
      assert.deepEqual(end.misses, stars ? [] : [1]);
    }
    // It is kept, once: the next start knows the same, and home shows it.
    await page.waitForTimeout(500);
    const after = await seen(page);
    assert.deepEqual([after.races, after.coins], [end.races, end.coins]);
    // A busy Chrome sometimes forgets what a page from a file has kept when that is loaded again. So a new one is given it.
    const saved = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
    await page.close();
    const next = await open(t, { ...about, init: `for (const [key, text] of ${saved}) localStorage.setItem(key, text);`, start: false });
    const kept = await next.evaluate(() => { const { progress } = window.wvr.hooks; return [Object.values(progress.races), progress.purse?.coins]; });
    assert.deepEqual(kept, [end.races, end.coins]);
    await next.tap('#start');
    await at(next, 'menu');
    await layout(next, `${kind} ${name} home`);
  });
});
