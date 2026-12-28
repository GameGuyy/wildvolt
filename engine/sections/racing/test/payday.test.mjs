// The finish of a race in a game with rewards: place, stars, goal, coins, and one large button that says what helps now.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import section from '../../../dist/racing.section.mjs';
import { placeScreen } from '../../../core/kit/screens.mjs';
import { walk } from '../../../core/ui/layout.mjs';
import { buildersOf } from '../kit/screens.mjs';
import { keyOf } from '../../../core/page/store.js';
import { emptyProgress, noteRace } from '../page/save.js';
import { compile } from '../rules/lang.mjs';
import { earn } from '../rules/purse.mjs';
import { isPlaced } from '../ui/finish.mjs';
import { payFacts, wonScreen } from '../ui/payday.mjs';
import { finishScreen, placeText, resultText } from '../ui/screens.mjs';
import { SCREENS, STYLES } from '../ui/styles.mjs';
import { files as oldFiles } from './old/old.mjs';
import { files } from './sample.mjs';

const SIZES = [[800, 360], [667, 320], [360, 800], [360, 640]];
const made = (base, more = '') => compile([...files, { name: 'mine.wv', text: `style { base: ${base} }\n${more}` }]).game;
const boxes = (screen) => screen.placed.parts.flatMap((part) => [...walk(part.node)].map(([node]) => node));

/** A finished race: `coins` is what the player had. */
function ended(game, { place = 1, coins = 0, met = true, race = 0, round = 1, ranked, change = () => {}, ...more } = {}) {
  const progress = emptyProgress(game);
  const keys = game.races.map(({ name }) => keyOf(name));
  progress.purse.coins = coins;
  change(progress, keys);
  const stars = Math.max(0, 4 - place);
  noteRace(progress, game.races[race], { stars, value: 80 }, round);
  const paid = earn(progress.purse, game, keys[race], { place, drifts: 2, perfects: 1, met, round });
  const pay = payFacts(game, keys, progress, { car: 0, race, round, stars, paid, had: coins, ahead: place < 2, ranked });
  return { place, result: resultText(game.words, game.races[race], 78.95), stars, race: game.races[race].name, news: stars ? [game.words.new_best] : [], hasNext: true, pay, ranked, podium: [{ me: true, place }], ...more };
}
const finish = (game, end, size = SIZES[0]) => placeScreen(game, 'finish', (about) => finishScreen(about, end, game.screens.finish.places), size);

test('the large button leads on and says why: the next step when there are coins for it, else the next race, or another try', () => {
  const game = made('street');
  const lead = (more) => { const { main, others } = ended(game, more).pay; return [main.press, main.text, main.why, ...others.map(([press]) => press)]; };
  assert.deepEqual(lead(), ['step:engine', 'Buy Engine 1 for 250', '+4 km/h', 'home', 'next']);
  const poor = { change: ({ purse }) => { purse.steps = { engine: 2, tyres: 2, nitro: 2 }; } };
  assert.deepEqual(lead(poor), ['next', 'Next race', '3 more stars open Old Thunder', 'home', 'again']);
  const lost = lead({ place: 5, met: false, change: ({ purse }) => { purse.steps = { engine: 1, tyres: 1, nitro: 1 }; } });
  assert.deepEqual([lost[0], lost[1]], ['again', 'Again']);
  assert.match(lost[2], /^Engine 2: \d+ coins to go$/);
  // A star is there, but what comes next is this race again: no button goes nowhere.
  const same = lead({ place: 3, met: false, change: ({ races, purse }, keys) => {
    for (const key of keys) races[key] = purse.again[key] = { stars: 3, best: 70 };
    for (const key of keys.slice(1)) purse.goals[key] = 3;
    purse.steps = { engine: 3, tyres: 3, nitro: 3 };
  } });
  assert.equal(same[0], 'again');
  assert.match(same[2], /goal/);
});

test('the shop takes the place of the garage when all steps are bought and something in it can be', () => {
  const game = made('street');
  const all = ({ purse }) => { purse.steps = { engine: 3, tyres: 3, nitro: 3 }; };
  assert.equal(ended(game, { coins: 5000, change: all }).pay.others[0][0], 'shop');
  assert.equal(ended(game, { place: 5, met: false, change: all }).pay.others[0][0], 'home');
});

test('the finish shows place, stars, goal, what each thing paid, the coins and the rival, whole in every style and size', () => {
  for (const base of Object.keys(STYLES)) {
    const game = made(base);
    for (const size of SIZES) for (const more of [{}, { coins: 90, place: 5, met: false }, { coins: 12000, place: 3 }]) {
      const label = `${base} ${size} ${JSON.stringify(more)}`;
      const screen = finish(game, ended(game, more), size);
      assert.deepEqual(screen.placed.clashes, [], label);
      for (const { name, box: [x, y, w, h] } of screen.placed.parts) assert.ok(x > -1 && y > -1 && x + w < size[0] + 1 && y + h < size[1] + 1, `${label}: ${name} ${[x, y, w, h].map(Math.round)}`);
      const all = boxes(screen);
      assert.ok(all.filter(({ press }) => press).length <= 3, label);
      assert.equal(all.filter(({ cls }) => /main/.test(cls ?? '')).length, 1, label);
      const texts = all.map(({ text }) => text).filter(Boolean).map(String);
      for (const text of ['Place', 'Clean driving', 'One perfect nitro', 'Vex', ...(more.met === false ? [] : ['Goal'])]) assert.ok(texts.some((one) => one.includes(text)), `${label}: ${text} in ${texts}`);
      // The coins of before: they are counted up while the new ones arrive.
      assert.equal(texts[texts.findIndex((_, i) => all.filter(({ text }) => text)[i]?.id === 'coinCount')], String(more.coins ?? 0), label);
    }
  }
});

test('a lost race shows no time, a score is a number, and who races alone has no rival', () => {
  for (const base of Object.keys(STYLES)) {
    const game = made(base);
    Object.assign(game.races[0], { rivals: 0, cast: [] });
    for (const size of SIZES) for (const [measure, value, seen] of [[undefined, null, null], [undefined, 78.95, '1:18.95'], [{ of: 'lasted' }, 61.5, '1:01.50'], [{ of: 'score' }, 48250, '48250'], [{ of: 'dist' }, 3120.4, '3120 m']]) {
      const label = `${base} ${size} ${seen}`;
      const screen = finish(game, ended(game, { result: resultText(game.words, { measure }, value) }), size);
      assert.deepEqual(screen.placed.clashes, [], label);
      const texts = boxes(screen).map(({ text }) => text).filter((text) => text !== undefined).map(String);
      if (seen) assert.ok(texts.some((text) => text.includes(seen)), `${label}: ${texts}`);
      assert.ok(!texts.some((text) => /Vex|null|undefined|NaN/.test(text) || text === '' || text === game.words.your_time), `${label}: ${texts}`);
      const menu = placeScreen(game, 'menu', buildersOf(game).menu, size);
      assert.deepEqual(menu.placed.clashes, [], label);
      assert.ok(!boxes(menu).some(({ text }) => /Vex|1 rival|undefined/.test(text ?? '')), label);
    }
  }
});

test('a race that was not about the place says nothing of one, nor why there is no star, and pays coins', () => {
  assert.deepEqual([{ of: 4, ranked: true, place: 3 }, { of: 6, ranked: false, won: true, place: 1 }, { of: 6, ranked: false, won: true, place: 4 }, { of: 4, ranked: false, won: false, place: 1 }, { of: 1, ranked: false, won: true, place: 1 }].map(isPlaced), [true, true, false, false, false]);
  const plain = (base) => compile([...oldFiles, { name: 'mine.wv', text: `style { base: ${base} }` }]).game;
  for (const base of Object.keys(STYLES)) for (const size of SIZES) for (const game of [made(base), plain(base)]) {
    const label = `${base} ${size} ${game.title}`;
    const podium = [{ name: 'Rival', place: 1 }, { me: true, place: 3 }];
    const show = (more) => {
      const end = game.rewards ? ended(game, { place: 5, met: false, ranked: more.ranked, ...more }) : { place: 3, stars: 0, result: resultText(game.words, {}, null), race: game.races[0].name, news: [], hasNext: true, ...more };
      const screen = finish(game, { ...end, podium }, size);
      assert.deepEqual(screen.placed.clashes, [], label);
      return boxes(screen).map(({ text }) => text).filter((text) => text !== undefined).map(String);
    };
    const about = new RegExp(`^(${[game.words.third, game.words.no_stars, placeText(game.words, 5), 'Place'].join('|')})$`);
    assert.ok(show({ ranked: true }).some((text) => about.test(text)), label);
    const lost = show({ of: 4, won: false, ranked: false });
    assert.ok(!lost.some((text) => about.test(text) || /You 3|null|undefined|false/.test(text)), `${label}: ${lost}`);
    assert.ok(lost.includes(game.races[0].name), `${label}: ${lost}`);
    if (game.rewards) assert.ok(lost.includes(game.words.coins), `${label}: ${lost}`);
  }
});

test('the purse has room for all the coins from the start, so that its tag does not grow while they are counted', () => {
  for (const base of Object.keys(STYLES)) for (const size of SIZES) {
    const game = made(base);
    const wide = (end) => finish(game, end, size).placed.parts.find(({ name }) => name === 'coins').box[2];
    const end = ended(game, { coins: 0 });
    const all = end.pay.rows.reduce((sum, [, n]) => sum + n, 0);
    assert.ok(all >= 100);
    const before = wide(end);
    Object.assign(end.pay, { still: true, coins: all });
    assert.equal(before, wide(end), `${base} ${size}`);
  }
});

test('it builds up in order: place, stars, goal, each pay, and the buttons after three seconds at most', () => {
  for (const base of Object.keys(STYLES)) {
    const game = made(base);
    const end = ended(game);
    const screen = finish(game, end);
    const all = boxes(screen);
    const when = (test) => { const found = all.find(test) ?? {}; return found.after; };
    const buttons = when(({ cls }) => /main/.test(cls ?? '')) ?? screen.placed.parts.find(({ name }) => name === 'do').after;
    const line = [when(({ kind }) => kind === 'stars'), when(({ id }) => id === 'goalSaid'), ...[0, 1, 2].map((i) => when(({ id }) => id === `pay${i}`)), buttons];
    assert.ok(line.every((one, i) => one > (line[i - 1] ?? 0)), `${base}: ${line}`);
    assert.ok(buttons <= 3, `${base}: ${buttons}`);
    // Drawn again, as after a step was bought, nothing waits a second time.
    end.pay.still = true;
    const again = finish(game, end);
    assert.ok(!boxes(again).some(({ cls }) => /late/.test(cls ?? '')) && again.placed.parts.every(({ after }) => !after), base);
  }
});

test('the name of a won car, coins, pay, goal and rival of the finish can be moved, made larger or left out', () => {
  const bits = { coins: /^4321$/, pay: /Clean driving/, goal: /One perfect nitro/, rival: /Vex/, new_car: /^Halcyon$/ };
  assert.deepEqual(Object.keys(SCREENS.finish.parts).sort(), Object.keys(bits).sort());
  for (const base of Object.keys(STYLES)) for (const [name, sign] of Object.entries(bits)) {
    const show = (line) => { const game = made(base, line ? `screen finish { ${name}: ${line} }` : '');
      return name === 'new_car' ? placeScreen(game, 'finish', (about) => wonScreen(about, 'Halcyon', game.screens.finish.places), [800, 360]) : finish(game, ended(game, { coins: 4321 })); };
    const seen = (screen) => boxes(screen).filter(({ text }) => sign.test(String(text ?? '')));
    assert.equal(seen(show('')).length, 1, `${base} ${name}`);
    assert.equal(seen(show('off')).length, 0, `${base} ${name} off`);
    assert.ok(show('bottom').placed.parts.some((part) => part.name === name), `${base} ${name} moved`);
    // The names of the pay are as small as they may be: its numbers grow.
    const px = (line) => Math.max(...boxes(show(line)).filter(({ text }) => (name === 'pay' ? /^\+\d+$/ : sign).test(String(text ?? ''))).map((node) => node.px));
    assert.ok(px('S') < px('L'), `${base} ${name} sizes`);
  }
});

test('the kit finds nothing wrong with the finish of the sample', () => {
  for (const base of Object.keys(STYLES)) {
    const all = [...files, { name: 'mine.wv', text: `style { base: ${base} }` }];
    assert.deepEqual(section.screens(compile(all).game, all).findings, [], base);
  }
});
