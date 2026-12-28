// What `play` says about a game with rewards, for games of every size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from '../rules/lang.mjs';
import { walk } from '../rules/plan.mjs';
import { measureOf } from '../rules/referee.mjs';
import { judge } from '../kit/checks.mjs';
import { playtest } from '../kit/playtest.mjs';
import { makeFinder } from '../kit/source.mjs';
import { starter } from '../kit/starter.mjs';
import { tables } from '../kit/tables.mjs';
import { files as sample } from './sample.mjs';
import { SIZES } from './sizes.mjs';

const play = (files) => {
  const { game, problems } = compile(files);
  assert.deepEqual(problems, []);
  const results = playtest(game);
  return { game, results, found: judge(game, results, makeFinder(files)), told: tables(game, results) };
};
const changed = (files, ...pairs) => files.map((file) => ({ ...file, text: pairs.reduce((text, [from, to]) => text.replaceAll(from, to), file.text) }));

for (const [name, files] of [...Object.entries(SIZES), ['the starter', starter('My Game')], ['the sample', sample]]) {
  test(`${name}: every race can be won with what the player owns, and the tables tell it`, () => {
    const { game, results, found, told } = play(files);
    assert.deepEqual(found.filter(({ level }) => level === 'FAIL'), []);
    if (name === 'the sample') assert.deepEqual(found, []);
    results.races.forEach(({ car, steps, extra, runs }, index) => {
      const row = walk(game, 'second')[index];
      assert.deepEqual([car, steps], [row.car, row.steps], 'raced with what the table says');
      assert.equal(runs.length, results.rounds * 3);
      assert.ok(extra.again.some(({ stars }) => stars === 3));
      assert.equal(Boolean(extra.plain), index >= 2);
    });
    const text = told.join('\n');
    assert.equal(text.match(/^ {4}\d+ "/gm).length >= game.races.length * 3, true, text);
    assert.match(text, /A player who is always second[\s\S]* 1 "Comet" 0-0-0|"Dusk Fox" 0-0-0/);
    assert.match(text, /\+425 coins, then: engine 1/);
    assert.match(text, /Places: careful 1/);
    assert.match(text, /\n {2}A person who makes mistakes[^\n]*:\n {4}1 race 1 "(Comet|Dusk Fox)" 0-0-0, rivals at 9[5-7]%: place \d[^\n]*\n[\s\S]*Round one took \d+ finish[^\n]* It ends with \d+ stars?\./);
    assert.match(text, /\n {2}The shop, for what never changes a race: 3 nitro flames and 3 tyre smokes at 300 each, the colours of "Vex" at 1500 after 3 wins against that rival, and the paint of a missed goal at 800 after round one\./);
    assert.match(text, / after round one\. After both rounds \d+ coins are left to the player who is always second, \d+ to the one who wins everything\.$/);
    assert.equal(results.people.length, 3);
    assert.ok(text.length < 7800, `${text.length} letters`);
  });
}

test('a race that cannot be won, and a car that comes too late, fail with the line to change', () => {
  const one = SIZES['five cars and three races'];
  // No level makes a race hopeless any more, so these runs are made up.
  const { game, results } = play(one);
  const race = results.races[2];
  const lost = { ...results, races: [...results.races.slice(0, 2), { ...race, runs: race.runs.map((run) => (run.style === 'careful' ? { ...run, place: 2, stars: 2 } : run)) }] };
  const fail = judge(game, lost, makeFinder(one)).find(({ level }) => level === 'FAIL');
  assert.match(fail.text, /^race 3 "Last Light": a player who was always second before never won in \d+ tries by the careful driver -> lower level from 0\.8 to about 0\.60 \("races\.wv" line \d+\)/);
  const late = play(changed(one, ['stars: 4\n', 'stars: 5\n']));
  assert.deepEqual(late.found.filter(({ level }) => level === 'FAIL').map(({ text }) => text.replace(/line \d+/, 'line N')),
    ['car "Halcyon" opens only after the last race for a player who comes in second, with 5 stars -> at most 4 stars ("cars.wv" line N)']);
});

test('a race with rules of its own is told by its stars, and one alone names no rivals', () => {
  const one = SIZES['one car and one race'];
  const { game } = compile(one);
  const rules = { par: { of: 'time', steps: [500, 600, 700] }, end: [{ when: 'done', gives: 'rank' }] };
  const alone = { ...game, races: game.races.map((race) => ({ ...race, rivals: 0, rules, measure: measureOf(rules) })) };
  const results = playtest(alone, null, Infinity);
  const text = tables(alone, results).join('\n');
  assert.match(text, /, no rivals: 3 stars/);
  assert.doesNotMatch(text, /rivals at|Places|: place |undefined|NaN/);
  assert.ok(results.races[0].runs.every(({ stars, stuck }) => stars === 3 && stuck === null));
  assert.doesNotMatch(judge(alone, results, makeFinder(one)).map(({ text: said }) => said).join('\n'), /too hard|rivals from|undefined|NaN/);
});

test('a closed shop is not told', () => {
  const { told } = play(SIZES['one car and one race'].map((file) => ({ ...file, text: file.text.replace(/rewards \{/, 'rewards { shop: no,') })));
  assert.doesNotMatch(told.join('\n'), /shop/i);
});

test('a person who comes in four times without a star is stuck, and that fails', () => {
  const files = SIZES['one car and one race'];
  const { game, results } = play(files);
  const row = { index: 0, car: 'Comet', steps: { engine: 0, tyres: 0, nitro: 0 }, rivals: 95, place: 5, met: false, earned: 250, buys: [], left: 0, stars: 0 };
  const stuck = { ...results.people[0], stars: {}, bare: 4, over: true, rows: [6, 4, 5, 4].map((place) => ({ ...row, place })) };
  const said = (people) => judge(game, { ...results, people }, makeFinder(files)).filter(({ level }) => level === 'FAIL').map(({ text }) => text);
  const [fail, ...more] = said([stuck, results.people[1], stuck]);
  assert.deepEqual(more, []);
  assert.match(fail, /^race 1 "Only Rain": a person who makes mistakes is stuck, 4 finishes one after the other without a star \(places 6, 4, 5, 4\) -> lower level from 0\.4 to about 0\.20 /);
  assert.deepEqual(said([stuck, ...results.people.slice(1)]), [], 'one of three may have bad luck');
});

test('a race that is won without drift and nitro, or a long first race, is told', () => {
  const files = SIZES['five cars and three races'];
  const { game, results } = play(files);
  const race = results.races[2];
  const easy = { ...results, races: [...results.races.slice(0, 2), { ...race, extra: { ...race.extra, plain: [3, 3, 1].map((stars) => ({ place: 4 - stars, stars })) } }] };
  const [fail, ...rest] = judge(game, easy, makeFinder(files));
  assert.match(fail.text, /^race 3 "Last Light": too easy, a driver without drift and nitro won 2 of 3 tries -> raise level from 0\.8/);
  assert.deepEqual(rest, []);
  const long = play(changed(SIZES['one car and one race'], ['laps: 1', 'laps: 3']));
  assert.match(long.found[0].text, /long for the first race -> fewer laps .*within 60 s/);
});
