// Are the goals of the kit worth chasing? Whoever drives for one meets it 8 times in 10, and a person who makes mistakes
// and does not think of it at most 2 times. The first two goals of a game are gifts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drive } from '../rules/drivers.mjs';
import { compile } from '../rules/lang.mjs';
import { PERSON, goalDriver, walk } from '../rules/plan.mjs';
import { createRace, stepRace } from '../rules/sim.mjs';
import { Watch } from '../rules/watch.mjs';
import { game as sample } from './sample.mjs';
import { SIZES } from './sizes.mjs';

const TRIES = 10;

/** How often a driver meets the goal of a race with what the player owns by then. */
function times(game, { index, round, car, steps }, style) {
  let met = 0;
  for (let seed = 1; seed <= TRIES; seed++) {
    const race = createRace(game, index, { seed, car, steps, round });
    const watch = new Watch(race, game.races[index].goals[round - 1]);
    while (race.phase !== 'finished' && race.time < 200) {
      stepRace(race, drive(race, 0, style));
      watch.note(race);
    }
    met += watch.met;
  }
  return met;
}

for (const [name, game] of [['the sample', sample], ...Object.entries(SIZES).map(([size, files]) => [size, compile(files).game])]) {
  test(`${name}: a goal is met by who goes for it, and seldom by chance`, () => {
    const told = walk(game, 'second').map((row) => {
      const goal = game.races[row.index].goals[row.round - 1];
      return { ...row, goal, meant: times(game, row, goalDriver(goal.kind)), chance: times(game, row, PERSON) };
    });
    const text = told.map(({ round, index, goal, meant, chance }) => `${round}.${index + 1} ${goal.kind} ${goal.size ?? ''}: ${meant} ${chance}`).join('\n');
    if (process.env.TELL) console.log(`${name}\n${text}`);
    assert.ok(told.every(({ meant }) => meant >= 0.8 * TRIES), text);
    assert.ok(told.every(({ round, index, chance }) => (round === 1 && index < 2) || chance <= 0.2 * TRIES), text);
  });
}

test('a kept answer of another shape is not believed, but worked out again', () => {
  const files = SIZES['one car and one race'];
  const kept = new Map();
  const right = compile(files, { kept }).game;
  const answers = [...kept];
  for (const wrong of [{}, 7, [], { ...answers[0][1], place: 'first' }, { ...answers[0][1], drifts: null }]) {
    const damaged = new Map(answers.map(([key]) => [key, wrong]));
    assert.deepEqual(compile(files, { kept: damaged }).game, right, JSON.stringify(wrong));
    assert.deepEqual([...damaged], answers);
  }
});

test('whoever waits for the goals hears how far they are', () => {
  const told = [];
  const kept = Object.assign(new Map(), { far: (text) => told.push(text) });
  compile(SIZES['five cars and three races'], { kept });
  assert.deepEqual(told, ['goals for 0 of 3 races', 'goals for 1 of 3 races', 'goals for 2 of 3 races']);
});
