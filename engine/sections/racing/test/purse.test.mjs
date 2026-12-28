// What a player keeps in a game with rewards, on the phone and in the line to copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { keyOf } from '../../../core/page/store.js';
import * as saves from '../page/save.js';
import { buy, cleanPurse, earn, newPurse, noteDuel, paintsOf, unpackPurse } from '../rules/purse.mjs';
import { compile } from '../rules/lang.mjs';
import { files, game } from './sample.mjs';

const ID = 'j6ox9sy5g0vm';
const keys = game.races.map(({ name }) => keyOf(name));
/** The same game before it had rewards. */
const { game: old } = compile(files.map((file) => ({ ...file, text: file.text.replace('rewards { on: yes', 'rewards { on: no') })));

/** Somebody who has played for a while. */
function played() {
  const progress = saves.emptyProgress(game);
  progress.opens = 12;
  saves.noteRace(progress, game.races[0], { stars: 3, value: 39.512 });
  saves.noteRace(progress, game.races[1], { stars: 2, value: 101.25 });
  saves.noteRace(progress, game.races[0], { stars: 1, value: 29.75 }, 2);
  progress.car = 1;
  earn(progress.purse, game, keys[0], { place: 1, drifts: 4, perfects: 3, met: true });
  earn(progress.purse, game, keys[1], { place: 2 });
  assert.ok(buy(progress.purse, game, 'engine') && buy(progress.purse, game, 'nitro'));
  progress.purse.paint = `${keys[0]}.1`;
  for (let i = 0; i < 2; i++) saves.noteRace(progress, game.races[2], { stars: 0, value: 80 });
  saves.noteRace(progress, game.races[3], { stars: 0, value: 75 }, 2);
  for (const ahead of [null, false, true]) noteDuel(progress.purse, ahead);
  return progress;
}

test('coins are earned and spent, and a goal pays once in each round', () => {
  const purse = newPurse();
  assert.deepEqual(earn(purse, game, keys[0], { place: 1, met: true }), { place: 500, skill: 0, goal: 100, all: 600 });
  assert.equal(earn(purse, game, keys[0], { place: 1, met: true }).goal, 0, 'the second time');
  assert.equal(earn(purse, game, keys[0], { place: 1, met: true, round: 2 }).goal, 150, 'the second round has its own');
  assert.equal(purse.coins, 600 + 500 + 750 + 150);
  assert.equal(buy(purse, game, 'engine'), true);
  assert.deepEqual([purse.coins, purse.steps.engine], [1750, 1]);
  assert.equal(buy({ ...purse, coins: 599 }, game, 'engine'), false, 'too dear');
  const rich = { ...newPurse(), coins: 1e6 };
  assert.deepEqual([1, 2, 3, 4].map(() => buy(rich, game, 'tyres')), [true, true, true, false], 'three steps and no more');
});

test('a goal wins its paint', () => {
  const purse = newPurse();
  assert.ok(paintsOf(purse, game, keys).every(({ won }) => !won));
  earn(purse, game, keys[2], { place: 4, met: true });
  const won = paintsOf(purse, game, keys).filter((paint) => paint.won);
  assert.deepEqual(won.map(({ name, race, round, id }) => [name, race, round, id]), [[game.paints[2].name, 2, 1, `${keys[2]}.1`]]);
});

test('the line to copy carries all of it to another phone', () => {
  const progress = played();
  const line = saves.toLine(progress, ID);
  assert.match(line, /^WVR-[0-9a-z._-]+$/);
  const found = saves.fromLine(line, ID, game);
  assert.deepEqual(found, progress);
  assert.deepEqual(saves.fromLine(` ${line.slice(0, 30)}\n${line.slice(30)} `, ID, game), progress, 'broken by a chat into two lines');
  assert.equal(saves.fromLine(line, 'another0game', game), null);
  assert.equal(saves.allStars(found, game), 5, 'stars of the second round are counted apart');
});

test('a line from before rewards is read, and a line of a game without them stays as it was', () => {
  const before = saves.emptyProgress(old);
  assert.equal(before.purse, undefined);
  before.opens = 3;
  saves.noteRace(before, old.races[0], { stars: 3, value: 81.5 });
  const line = saves.toLine(before, ID);
  assert.equal(line.split('-').length, 6);
  assert.deepEqual(saves.fromLine(line, ID, old), before);
  const found = saves.fromLine(line, ID, game);
  assert.equal(saves.starsOf(found, game.races[0]), 3);
  assert.deepEqual(found.purse, newPurse());
  assert.equal(saves.toLine(found, ID), line, 'an empty purse adds nothing');
  assert.equal(saves.starsOf(saves.fromLine(saves.toLine(played(), ID), ID, old), old.races[0]), 3, 'and rewards can be taken out again');
});

test('a damaged part for coins is dropped without losing the rest', () => {
  const progress = played();
  const line = saves.toLine(progress, ID);
  const head = line.split('-').slice(0, 6).join('-');
  for (const broken of [line.slice(0, -1), line.slice(0, -9), `${head}-`, `${head}-zzz-000000`, line.replace(`${head}-`, `${head}x`), line.replace(/.$/, (last) => (last === 'a' ? 'b' : 'a'))]) {
    const found = saves.fromLine(broken, ID, game);
    assert.deepEqual(found?.races, progress.races, broken);
    assert.deepEqual(found.purse, newPurse());
    assert.equal(found.purseLost, true, 'the page can say so');
  }
  assert.equal(saves.fromLine(line, ID, game).purseLost, undefined);
  assert.equal(saves.fromLine(head, ID, game).purseLost, undefined, 'a line that never had a purse');
  assert.equal(saves.better(progress, saves.fromLine(`${head}-`, ID, game), game).purseLost, undefined, 'nothing to keep');
  assert.equal(saves.fromLine(line.replace('WVR-c', 'WVR-d'), ID, game), null, 'the first part still has to be right');
});

test('stored progress from before, or damaged, gives what makes sense', () => {
  const before = { opens: 4, car: 0, races: { [keys[0]]: { stars: 2, best: 90 } }, settings: { sound: false } };
  const kept = saves.clean(before, game);
  assert.deepEqual([kept.opens, saves.starsOf(kept, game.races[0]), kept.settings.sound], [4, 2, false]);
  assert.deepEqual(kept.purse, newPurse());
  const progress = played();
  assert.deepEqual(saves.clean(JSON.parse(JSON.stringify(progress)), game), progress);
  for (const purse of [null, 7, 'x', [], { coins: 'many' }, { coins: NaN, steps: null, goals: 3, again: 'x', paint: {} }, { steps: { engine: 1.5, tyres: -3, nitro: 'x' } }]) {
    const clean = saves.clean({ ...progress, purse }, game);
    assert.deepEqual(clean.races, progress.races);
    assert.ok(clean.purse.coins === 0 && Object.values(clean.purse.steps).every((step) => [0, 1, 2, 3].includes(step)), JSON.stringify(clean.purse));
  }
  assert.equal(saves.clean({ ...progress, purse: { ...progress.purse, steps: { engine: 99, tyres: 1, nitro: 0 } } }, game).purse.steps.engine, 3);
  assert.equal(saves.clean({ ...progress, purse: { ...progress.purse, paint: `${keys[5]}.1` } }, game).purse.paint, '', 'a paint that was not won');
});

test('nobody loses a car because the stars of the cars changed', () => {
  for (const [stars, cars] of [[3, 'Drumlin'], [7, 'Old Thunder'], [11, 'Sand Hopper'], [16, 'Halcyon']]) {
    assert.ok(game.cars.find(({ name }) => name === cars).stars <= stars, cars);
  }
});

test('progress of two phones becomes the better of both, and nobody gets coins twice', () => {
  const [mine, found] = [played(), played()];
  assert.equal(mine.purse.coins, 525, 'and the first steps of engine and nitro, 500 together');
  found.purse = { ...newPurse(), coins: 9000, steps: { engine: 0, tyres: 2, nitro: 0 }, goals: { [keys[3]]: 1 }, again: { [keys[0]]: { stars: 3, best: 40 } } };
  const { purse } = saves.better(mine, found, game);
  assert.deepEqual([purse.coins, purse.steps], [9000 - 500, { engine: 1, tyres: 2, nitro: 1 }], 'the richer purse pays for the steps of the other');
  assert.deepEqual(purse.goals, { [keys[0]]: 1, [keys[3]]: 1 });
  assert.deepEqual(purse.again, { [keys[0]]: { stars: 3, best: 29.75 }, [keys[3]]: { stars: 0, best: 75 } });
  assert.deepEqual(purse.misses, { [`${keys[2]}.1`]: 2, [`${keys[3]}.2`]: 1 });
});

test('bringing in an old line gives nothing back that was spent', () => {
  const progress = played();
  progress.purse.coins = 1200;
  const line = saves.toLine(progress, ID);
  const bring = () => Object.assign(progress, saves.better(progress, saves.fromLine(line, ID, game), game));
  bring();
  assert.equal(progress.purse.coins, 1200, 'the same line, nothing bought');
  assert.ok(buy(progress.purse, game, 'engine') && buy(progress.purse, game, 'tyres'));
  for (let i = 0; i < 3; i++) {
    bring();
    assert.deepEqual([progress.purse.coins, progress.purse.steps], [1200 - 600 - 250, { engine: 2, tyres: 1, nitro: 1 }]);
  }
  assert.ok(!buy(progress.purse, game, 'engine'));
});

test('an old line brings neither the help back after a star, nor a row of wins after a loss', () => {
  const progress = saves.emptyProgress(game);
  const [race, other] = game.races;
  for (const round of [1, 2]) for (let i = 0; i < 3; i++) saves.noteRace(progress, race, { stars: 0, value: 60 }, round);
  saves.noteRace(progress, other, { stars: 0, value: 60 });
  const early = saves.toLine(progress, ID);
  const bring = (line) => Object.assign(progress, saves.better(progress, saves.fromLine(line, ID, game), game));
  for (const round of [1, 2]) saves.noteRace(progress, race, { stars: 3, value: 60 }, round);
  assert.equal(saves.winsOf(progress), 2);
  bring(early);
  assert.deepEqual([saves.missesOf(progress, race), saves.missesOf(progress, race, 2), saves.missesOf(progress, other)], [0, 0, 1]);
  assert.deepEqual(progress.purse.misses, { [`${keys[1]}.1`]: 1 });
  assert.equal(saves.winsOf(progress), 0, 'the shorter row of the two');
  for (let i = 0; i < 3; i++) saves.noteRace(progress, race, { stars: 3, value: 60 });
  const winner = saves.toLine(progress, ID);
  bring(winner);
  assert.equal(saves.winsOf(progress), 3, 'the same line again');
  saves.noteRace(progress, race, { stars: 2, value: 60 });
  bring(winner);
  assert.equal(saves.winsOf(progress), 0, 'a loss is not undone');
  const both = { ...progress, purse: { ...progress.purse, misses: { [`${keys[0]}.1`]: 3 } } };
  assert.equal(saves.missesOf(both, race), 0, 'whatever is stored');
});

test('finishes without a star are counted for each race and round, until there is a star', () => {
  const progress = saves.emptyProgress(game);
  const [race, other] = game.races;
  const misses = (round) => saves.missesOf(progress, race, round);
  assert.equal(misses(1), 0);
  for (let i = 0; i < 5; i++) saves.noteRace(progress, race, { stars: 0, value: 60 });
  assert.deepEqual([misses(1), misses(2), saves.missesOf(progress, other)], [3, 0, 0], 'three count, and only here');
  saves.noteRace(progress, race, { stars: 0, value: 60 }, 2);
  assert.deepEqual([misses(1), misses(2)], [3, 1]);
  saves.noteRace(progress, race, { stars: 1, value: 60 });
  assert.deepEqual([misses(1), misses(2)], [0, 1]);
  saves.noteRace(progress, race, { stars: 0, value: 60 });
  assert.equal(misses(1), 0, 'a star once won stays');
  const old = saves.emptyProgress({ ...game, rewards: undefined });
  saves.noteRace(old, race, { stars: 0, value: 60 });
  assert.equal(saves.missesOf(old, race), 0, 'a game without rewards counts nothing');
});

test('first places in a row are counted over all races and both rounds, up to three', () => {
  const progress = saves.emptyProgress(game);
  const after = (race, stars, round) => { saves.noteRace(progress, game.races[race], { stars, value: 60 }, round); return saves.winsOf(progress); };
  assert.equal(saves.winsOf(progress), 0);
  assert.deepEqual([after(0, 3), after(1, 3), after(1, 3), after(2, 3), after(0, 3, 2)], [1, 2, 3, 3, 3]);
  assert.equal(saves.winsOf(saves.fromLine(saves.toLine(progress, ID), ID, game)), 3, 'in the line to copy');
  assert.equal(after(0, 2), 0, 'a second place ends it, also where there are three stars already');
  assert.deepEqual([after(3, 3), after(3, 0)], [1, 0]);
  assert.equal(saves.clean({ purse: { wins: 99 } }, game).purse.wins, 3);
  const old = saves.emptyProgress({ ...game, rewards: undefined });
  saves.noteRace(old, game.races[0], { stars: 3, value: 60 });
  assert.equal(saves.winsOf(old), 0);
});

test('the count goes with the line to copy, and a purse without it is read', () => {
  const progress = played();
  const found = saves.fromLine(saves.toLine(progress, ID), ID, game);
  assert.deepEqual([saves.missesOf(found, game.races[2]), saves.missesOf(found, game.races[3], 2), saves.missesOf(found, game.races[3])], [2, 1, 0]);
  const stored = JSON.parse(JSON.stringify(progress));
  delete stored.purse.misses;
  assert.equal(saves.missesOf(saves.clean(stored, game), game.races[2]), 0);
  stored.purse.misses = { [`${keys[2]}.1`]: 'x', [`${keys[2]}.2`]: 99, nonsense: 2 };
  assert.deepEqual(saves.clean(stored, game).purse.misses, { [`${keys[2]}.2`]: 3 });
});

test('the purse knows how many races there were, and who was ahead when the main rival was there', () => {
  const { purse } = saves.emptyProgress(game);
  const after = (ahead) => { noteDuel(purse, ahead); return purse.duel; };
  assert.deepEqual([null, true, null, true, false].map((ahead) => ({ ...after(ahead) })), [
    { met: 1, won: 0, beat: 0 }, { met: 2, won: 1, beat: 1 }, { met: 3, won: 1, beat: 1 }, { met: 4, won: 2, beat: 2 }, { met: 5, won: 0, beat: 2 },
  ]);
  for (let i = 0; i < 1000; i++) noteDuel(purse, true);
  assert.ok(purse.duel.met < 1000 && purse.duel.won < 1000 && purse.duel.met % 3 === 1005 % 3, 'short in the line, and lines still take turns');
  assert.deepEqual(saves.clean({ purse: { duel: { met: 'x', won: -4 } } }, game).purse.duel, { met: 0, won: 0, beat: 0 });
  const { duel, wins, goods, coins, goals } = cleanPurse(unpackPurse(`rs.210.0.0.7.2_${keys[0]}.3.0.0.00`), game, keys);
  assert.deepEqual([duel, wins, goods, coins, goals], [{ met: 7, won: 2, beat: 0 }, 0, 0, 1000, { [keys[0]]: 3 }], 'a line from before the shop');
});
