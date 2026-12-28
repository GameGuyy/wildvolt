// The home screen of a game with rewards: one place with the car, the coins, three upgrades and the next race.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import section from '../../../dist/racing.section.mjs';
import { placeScreen } from '../../../core/kit/screens.mjs';
import { TOGETHER, walk } from '../../../core/ui/layout.mjs';
import { onlyUsed } from '../../../core/fill.mjs';
import { buildersOf, wordScreens } from '../kit/screens.mjs';
import { keyOf } from '../../../core/page/store.js';
import { emptyProgress, noteRace } from '../page/save.js';
import { compile } from '../rules/lang.mjs';
import { gapOf, homeFacts } from '../ui/home.mjs';
import { menuFacts, menuScreen } from '../ui/screens.mjs';
import { SCREENS, STYLES } from '../ui/styles.mjs';
import { files as plain } from './old/old.mjs';
import { files } from './sample.mjs';

const SIZES = [[800, 360], [667, 320], [360, 800], [360, 640]];
const made = (base, more = '', from = files) => compile([...from, { name: 'mine.wv', text: `style { base: ${base} }\n${more}` }]).game;
const boxes = (screen) => screen.placed.parts.flatMap((part) => [...walk(part.node)].map(([node]) => node));
const player = (game, change = () => {}) => { const progress = emptyProgress(game); change(progress, game.races.map(({ name }) => keyOf(name))); return progress; };
const factsOf = (game, progress, { race = 0, round = 1, car = 0, ...more } = {}) => ({
  ...menuFacts(game, car, race, { stars: 0, won: 0, best: 0 }), track: null, ...homeFacts(game, game.races.map(({ name }) => keyOf(name)), progress, { car, race, round }), ...more,
});
const home = (game, facts, size = SIZES[0]) => placeScreen(game, 'menu', (about) => menuScreen(about, facts, game.screens.menu.places), size);

test('across a wide phone the car stands in the gap between the cards, never behind one', () => {
  assert.equal(gapOf([[0, 100, 300, 200], [500, 60, 300, 240], [310, 300, 490, 60], [0, 0, 800, 50]], 800, 360), 0.5);
  for (const [base, game] of Object.keys(STYLES).map((one) => [one, made(one)])) for (const size of [[800, 360], [740, 360], [667, 320], [640, 360], [568, 320]]) {
    const { taken } = home(game, factsOf(game, player(game)), size).placed;
    const x = gapOf(taken, ...size) * size[0];
    assert.ok(!taken.some(([left, y, w, h]) => left < x && left + w > x && y < size[1] / 2 && y + h > size[1] / 2), `${base} ${size} ${x}`);
  }
});

test('home has the coins, three upgrades with their price and what they bring, the goal and the rival, in every style and size', () => {
  for (const base of Object.keys(STYLES)) {
    const game = made(base);
    const facts = factsOf(game, player(game, ({ purse }) => { purse.coins = 700; purse.steps.engine = 1; }));
    for (const size of SIZES) {
      const screen = home(game, facts, size);
      assert.deepEqual(screen.placed.clashes, [], `${base} ${size}`);
      const all = boxes(screen);
      const texts = all.map(({ text }) => text).filter(Boolean).map(String);
      for (const line of ['engine', 'tyres', 'nitro']) assert.equal(all.filter(({ press }) => press === `step:${line}`).length, 1, `${base} ${line}`);
      assert.equal(texts.filter((one) => /^\+\d+ km\/h$/.test(one)).length, 3, `${base} ${size}`);
      for (const text of ['700', '600', '250', 'One perfect nitro', 'Vex']) assert.ok(texts.some((one) => one.includes(text)), `${base} ${size}: ${text} in ${texts}`);
      assert.equal(all.filter(({ press }) => press === 'go').length, 1);
      // The one large button is the race.
      assert.deepEqual(all.filter(({ press, skin }) => press && skin === 'main').map(({ press }) => press), ['go']);
    }
  }
});

test('a step that is too dear says how much is missing, one that can be bought shines, and the last one is owned', () => {
  for (const base of Object.keys(STYLES)) {
    const game = made(base);
    const facts = factsOf(game, player(game, ({ purse }) => { purse.coins = 420; purse.steps = { engine: 1, tyres: 0, nitro: 3 }; }));
    const tiles = Object.fromEntries(['engine', 'tyres', 'nitro'].map((line) => [line, [...walk(boxes(home(game, facts)).find(({ press }) => press === `step:${line}`))].map(([node]) => node)]));
    const says = (line) => tiles[line].map(({ text }) => text).filter(Boolean).join(' ');
    for (const text of [/600/, /180 to go/]) assert.match(says('engine'), text, base);
    assert.ok(!tiles.engine.some(({ skin }) => skin === 'main'), base);
    assert.match(says('tyres'), /250/);
    assert.ok(tiles.tyres.some(({ skin }) => skin === 'main'), base);
    assert.doesNotMatch(says('tyres'), /to go/);
    assert.match(says('nitro'), /Owned/);
  }
});

test('an upgrade says from where to where it goes, and never the name of a step that is not owned', () => {
  for (const base of Object.keys(STYLES)) for (const size of SIZES) {
    const game = made(base);
    const says = (line, steps, coins) => {
      const tile = boxes(home(game, factsOf(game, player(game, ({ purse }) => { purse.coins = coins; purse.steps = steps; })), size)).find(({ press }) => press === `step:${line}`);
      return [...walk(tile)].map(([{ text }]) => text).filter(Boolean).join('|').replaceAll(TOGETHER, ' ');
    };
    const steps = { engine: 0, tyres: 1, nitro: 3 };
    assert.match(says('engine', steps, 0), /^Engine\|/, `${base} ${size}`);
    assert.match(says('tyres', steps, 0), /^Tyres( |\|)1 > 2\|/);
    assert.match(says('nitro', steps, 0), /^Nitro 3\|.*Owned/);
    // With nothing in the purse the price is said once.
    assert.doesNotMatch(says('engine', steps, 0), /to go/);
    assert.match(says('engine', steps, 0), /250/);
    assert.match(says('engine', steps, 1), /249 to go/);
  }
});

test('home tells why the next race is worth it, and what the rival says changes from race to race', () => {
  const game = made('street');
  const says = (progress, more) => boxes(home(game, factsOf(game, progress, more))).map(({ text }) => text).filter(Boolean).join(' | ');
  const fresh = player(game);
  assert.match(says(fresh), /2 more stars open Dune Hopper|more stars? opens? /);
  // Only for the race that comes next.
  assert.doesNotMatch(says(fresh, { race: 3 }), /more stars? opens? /);
  const later = player(game, ({ purse }) => { purse.duel.met = 1; });
  assert.notEqual(says(fresh), says(later));
  // The second round has goals and rivals of its own.
  const again = player(game, (progress) => { for (const race of game.races) noteRace(progress, race, { stars: 1, value: 80 }); });
  const second = says(again, { round: 2 });
  assert.match(second, /Second round/);
  assert.match(second, /3 long drifts/);
});

test('a goal that was met has its mark, and the paint that it wins is seen beside it', () => {
  const game = made('street');
  const open = factsOf(game, player(game));
  const met = factsOf(game, player(game, ({ purse }, keys) => { purse.goals[keys[0]] = 1; }));
  assert.deepEqual([open.goal.met, met.goal.met], [false, true]);
  assert.equal(open.goal.paint.name, 'Lime');
  assert.equal(factsOf(game, player(game, ({ purse }, keys) => { purse.goals[keys[0]] = 2; })).goal.met, false, 'the other round');
});

test('every new part of home can be moved, made larger or left out', () => {
  const bits = { coins: /700/, upgrades: /600/, goal: /One perfect nitro/, rival: /Vex/, why: /more star/ };
  for (const name of [...Object.keys(bits), 'paint', 'shop']) assert.ok(name in SCREENS.menu.parts, name);
  for (const base of Object.keys(STYLES)) {
    for (const [name, sign] of Object.entries(bits)) {
      const show = (line, size) => {
        const game = made(base, line ? `screen menu { ${name}: ${line} }` : '');
        return home(game, factsOf(game, player(game, ({ purse }) => { purse.coins = 700; purse.steps.engine = 1; })), size);
      };
      const holds = (nodes) => nodes.some(({ text }) => sign.test(String(text ?? '')));
      if (!SCREENS.menu.parts[name]) assert.ok(!holds(boxes(show('off'))), `${base} ${name} off`);
      const moved = show('bottom');
      const own = moved.placed.parts.find((part) => part.name === name);
      assert.ok(own && holds([...walk(own.node)].map(([node]) => node)), `${base} ${name} moved`);
      assert.equal(boxes(moved).filter(({ text }) => sign.test(String(text ?? ''))).length, boxes(show('')).filter(({ text }) => sign.test(String(text ?? ''))).length, `${base} ${name} is there once`);
      const px = (line) => Math.max(...boxes(show(line)).filter(({ text }) => sign.test(String(text ?? ''))).map((node) => node.px));
      assert.ok(px('S') < px('L'), `${base} ${name}: ${px('S')} and ${px('L')}`);
    }
  }
});

test('on home, finish, paint and shop every text can be read on a small phone: 14 px at 800 x 360 and 360 x 800, 13 px at 667 x 320', () => {
  for (const base of Object.keys(STYLES)) {
    const game = made(base);
    const all = [...[false, true].flatMap((longest) => Object.entries(buildersOf(game, longest))), ...wordScreens(game)].filter(([name]) => name === 'menu' || name === 'finish');
    for (const [size, least] of [[SIZES[0], 14], [SIZES[2], 14], [SIZES[1], 13]]) {
      const small = all.flatMap(([name, build]) => boxes(placeScreen(game, name, build, size)).filter(({ text, px }) => text !== undefined && px < least).map(({ text, px }) => `${name}: ${text} ${px}`));
      assert.deepEqual([...new Set(small)], [], `${base} ${size}`);
    }
  }
});

test('the kit judges home with coins, and finds nothing wrong with it', () => {
  for (const base of Object.keys(STYLES)) {
    const all = [...files, { name: 'mine.wv', text: `style { base: ${base} }` }];
    const { game } = compile(all);
    assert.ok(boxes(placeScreen(game, 'menu', buildersOf(game, false).menu, SIZES[0])).some(({ press }) => press === 'step:engine'));
    assert.deepEqual(section.screens(game, all).findings, [], base);
  }
});

test('a game without rewards has none of this, not in its screens and not in its file', () => {
  for (const base of Object.keys(STYLES)) {
    const game = made(base, '', plain);
    const all = boxes(placeScreen(game, 'menu', buildersOf(game, false).menu, SIZES[0]));
    assert.ok(!all.some(({ press }) => /^(step|paint|shop)/.test(press ?? '')));
    const page = section.page(game, { gameId: 'old', version: 1 });
    for (const sign of ['coinCount', '[coins:', 'then_']) assert.ok(!page.includes(sign), `${base}: ${sign}`);
  }
  assert.equal(onlyUsed('a={"[coins:on":0,b(){},"]coins:on":0,c:1}', {}, { coins: new Set(['off']) }), 'a={c:1}');
  assert.equal(onlyUsed('a={"[coins:on":0,b(){},"]coins:on":0,"[coins:off":0,c:1,"]coins:off":0}', {}, { coins: new Set(['on']) }), 'a={b(){},}');
});
