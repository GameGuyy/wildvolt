// What `play` says about a game with rewards, for games of every size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from '../rules/lang.mjs';
import { walk } from '../rules/plan.mjs';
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
      assert.ok(extra.again.some(({ place }) => place === 1));
      assert.equal(Boolean(extra.plain), index >= 2);
    });
    const text = told.join('\n');
    assert.equal(text.match(/^ {4}\d+ "/gm).length >= game.races.length * 3, true, text);
    assert.match(text, /A player who is always second[\s\S]* 1 "Comet" 0-0-0|"Starter Car" 0-0-0/);
    assert.match(text, /\+425 coins, then: engine 1/);
    assert.match(text, /Places: careful 1/);
    assert.ok(text.length < 6000, `${text.length} letters`);
  });
}

test('a race that cannot be won, and a car that comes too late, fail with the line to change', () => {
  const hard = play(changed(sample, ...['0.2', '0.3', '0.4', '0.5', '0.6', '0.7', '0.8', '0.9'].map((level) => [`level: ${level}`, 'level: 1'])));
  const [fail] = hard.found.filter(({ level }) => level === 'FAIL');
  assert.match(fail.text, /^race 2 "Salt Shaker": a player who was always second before never won in 8 tries by the careful driver -> lower level from 1 to about 0\.80 \("races\.wv" line 2\)/);
  const one = SIZES['five cars and three races'];
  const late = play(changed(one, ['stars: 4\n', 'stars: 5\n']));
  assert.deepEqual(late.found.filter(({ level }) => level === 'FAIL').map(({ text }) => text.replace(/line \d+/, 'line N')),
    ['car "Halcyon" opens only after the last race for a player who comes in second, with 5 stars -> at most 4 stars ("cars.wv" line N)']);
});

test('a race that is won without drift and nitro, or a long first race, is told', () => {
  const files = SIZES['five cars and three races'];
  const { game, results } = play(files);
  const race = results.races[2];
  const easy = { ...results, races: [...results.races.slice(0, 2), { ...race, extra: { ...race.extra, plain: [{ place: 1 }, { place: 1 }, { place: 3 }] } }] };
  const [fail, ...rest] = judge(game, easy, makeFinder(files));
  assert.match(fail.text, /^race 3 "Last Light": too easy, a driver without drift and nitro won 2 of 3 tries -> raise level from 0\.8/);
  assert.deepEqual(rest, []);
  const long = play(changed(SIZES['one car and one race'], ['laps: 1', 'laps: 3']));
  assert.match(long.found[0].text, /long for the first race -> fewer laps .*within 60 s/);
});
