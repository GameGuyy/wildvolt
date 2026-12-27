import test from 'node:test';
import assert from 'node:assert/strict';
import { castFor } from '../rules/cast.mjs';
import { drive } from '../rules/drivers.mjs';
import { compile } from '../rules/lang.mjs';
import { COINS, GOALS, PAINTS, castOf, goalDriver, rewardsFor, walk } from '../rules/plan.mjs';
import { LINES, NO_STEPS, payFor, priceOf, rivalSpeed, topOf } from '../rules/rewards.mjs';
import { createRace, stepRace } from '../rules/sim.mjs';
import { Watch } from '../rules/watch.mjs';
import { SIZES } from './sizes.mjs';
import { files, game } from './sample.mjs';

/** The sample with something in its text changed. */
const changed = (from, to) => files.map((file) => ({ ...file, text: file.text.replace(from, to) }));

/** A race of the sample with a made-up road, for the eyes of a Watch: `steps` holds what happens in each step. */
const see = (goal, steps, { laps = 1, forks = [] } = {}) => {
  const me = { finishedAt: 0, drift: 0, driftTime: 0, fork: -1, dist: 0 };
  const race = { cars: [me], events: [], laps, time: 0, track: { forks, length: 1000 } };
  const watch = new Watch(race, goal);
  for (const { events = [], ...change } of steps) {
    race.time += 1;
    Object.assign(me, change);
    race.events = events.map((event) => ({ car: 0, power: 1, ...event }));
    watch.note(race);
  }
  return watch;
};
const finish = { finishedAt: 50 };

test('a race pays by place, for clean driving up to a limit, and for a goal', () => {
  assert.deepEqual([1, 2, 3, 4, 8].map((place) => payFor(game, { place }).all), [500, 375, 300, 250, 250]);
  assert.deepEqual(payFor(game, { place: 1, drifts: 4, perfects: 3, goal: true }), { place: 500, skill: 50, goal: 100, all: 650 });
  assert.equal(payFor(game, { place: 1, drifts: 400 }).skill, 100, 'nobody has to drive for coins');
  assert.deepEqual(payFor(game, { place: 2, drifts: 20, goal: true, round: 2 }), { place: 563, skill: 150, goal: 150, all: 863 });
  assert.deepEqual([0, 1, 2, 3].map((engine) => priceOf(game, { ...NO_STEPS, engine }, 'engine')), [250, 600, 1200, 0]);
});

test('rivals have the speed of the race, and never a larger share of what the player brings than the race has', () => {
  const race = { pace: [300, 310], share: [0.98, 1.01] };
  const speed = (top, ...more) => Math.round(rivalSpeed(race, top, ...more));
  assert.deepEqual([270, 290, 306, 310, 330, 400].map((top) => speed(top)), [265, 284, 300, 300, 314, 380], 'a slower car meets slower rivals, a quicker one counts in full down to 95 percent');
  assert.deepEqual([200, 307, 400].map((top) => speed(top, 2)), [202, 310, 392]);
});

test('each finish without a star makes the rivals 2.5 percent slower, three times at most', () => {
  const race = { pace: [300, 310], share: [1, 1.03] };
  for (const round of [1, 2]) {
    const share = [0, 1, 2, 3, 4, 9].map((misses) => rivalSpeed(race, 300, round, misses) / rivalSpeed(race, 300, round, 0));
    share.forEach((value, misses) => assert.ok(Math.abs(value - (1 - 0.025 * Math.min(3, misses))) < 0.002, `${share}`));
  }
  const top = (one, misses) => createRace(one, 4, { steps: NO_STEPS, misses }).cars[1].top;
  assert.ok(top(game, 2) < top(game, 0) * 0.96);
  assert.equal(top(game, 2), top(game, 2), 'the same count, the same race');
  const { game: strict } = compile(changed('rewards { on: yes', 'rewards { help: no, on: yes'));
  assert.equal(top(strict, 3), top(strict, 0), 'help: no');
});

test('the speed of the rivals rises in a wave, with an easier race after a hard one', () => {
  const hard = compile(changed(/level: 0\.\d/g, 'level: 1')).game;
  for (const [name, one] of [['sample', game], ['hard', hard], ...Object.entries(SIZES).map(([key, files]) => [key, compile(files).game])]) {
    const rows = walk(one, 'second');
    const share = rows.map(({ round, index, car, steps }) => {
      const top = topOf(one.cars.find((each) => each.name === car), steps);
      return rivalSpeed(one.races[index], top, round) / top;
    });
    const n = one.races.length;
    assert.ok(share[0] <= 0.9701, `${name}: the first race is kind, whatever its level: ${share}`);
    share.slice(0, n).forEach((value) => assert.ok(value >= 0.9499 && value <= 1.0201, `${name}: ${share}`));
    share.slice(n).forEach((value, i) => assert.ok(value > share[i] + 0.009 && value <= 1.0301, `${name}: round two is harder, and has an end: ${share}`));
    if (name === 'sample') {
      assert.ok(share[2] < share[1] + 0.012 && share[5] < share[4] && share[7] < share[6], `${name}: ${share}`);
      assert.ok(share[7] > share[0] + 0.04, `${name}: ${share}`);
    }
  }
});

test('all that the kit works out is the same each time, and plain data', () => {
  for (const files of Object.values(SIZES)) {
    const { game: one, problems } = compile(files);
    assert.deepEqual(problems, []);
    assert.deepEqual(JSON.parse(JSON.stringify(one)), one);
    assert.deepEqual(compile(files).game, one);
  }
});

test('coins come at one pace: few and many change it by less than 30 percent', () => {
  const mean = (coins, player) => {
    const bought = walk({ ...game, rewards: rewardsFor(coins) }, player).flatMap(({ buys }, i) => buys.map(() => i + 1));
    assert.equal(bought.length, 9, `${coins}: all nine steps are bought in the two rounds`);
    return bought.reduce((sum, at) => sum + at, 0) / bought.length;
  };
  for (const player of ['second', 'first']) {
    const normal = mean('normal', player);
    for (const coins of COINS) assert.ok(Math.abs(mean(coins, player) / normal - 1) <= 0.3, `${player} ${coins}`);
  }
  assert.ok(rewardsFor('many').pay[0] === 10 * rewardsFor('normal').pay[0]);
});

test('the first race always buys something, whatever the coins are', () => {
  for (const coins of COINS) assert.ok(walk({ ...game, rewards: rewardsFor(coins) }, 'second')[0].buys.length > 0, coins);
});

test('no goal is lost or met before its time', () => {
  const hit = { events: [{ kind: 'wall', power: 0.5 }] };
  const brush = { events: [{ kind: 'wall', power: 0.1 }] };
  assert.equal(see({ kind: 'no_walls' }, [brush]).met, false, 'not before the finish');
  assert.equal(see({ kind: 'no_walls' }, [brush, finish]).met, true);
  assert.deepEqual([see({ kind: 'no_walls' }, [hit]).lost, see({ kind: 'no_walls' }, [hit, finish]).met], [true, false]);
  assert.equal(see({ kind: 'no_walls' }, [{ events: [{ kind: 'knocked' }, { kind: 'crash' }] }, finish]).met, true, 'a rival did that');
  assert.equal(see({ kind: 'no_walls' }, [{ events: [{ kind: 'wall', car: 1 }] }, finish]).met, true, 'the wall of somebody else');

  const perfect = { events: [{ kind: 'perfect' }] };
  const two = see({ kind: 'perfect_nitro', size: 3 }, [perfect, perfect]);
  assert.deepEqual([two.at, two.of, two.met, two.lost], [2, 3, false, false]);
  assert.equal(see({ kind: 'perfect_nitro', size: 3 }, [perfect, perfect, finish]).lost, true);
  assert.equal(see({ kind: 'perfect_nitro', size: 3 }, [perfect, perfect, perfect]).met, true);

  assert.equal(see({ kind: 'time', size: 60 }, [finish]).met, true);
  assert.equal(see({ kind: 'time', size: 40 }, [finish]).lost, true);
  assert.equal(see({ kind: 'time', size: 2 }, [{}, {}, {}]).lost, true, 'as soon as the time is over');

  const slide = (driftTime) => ({ drift: 1, driftTime });
  assert.equal(see({ kind: 'long_drift', size: 2 }, [slide(1.5), { drift: 0, driftTime: 0 }, slide(1.9)]).met, false, 'one drift, not two');
  assert.equal(see({ kind: 'long_drift', size: 2 }, [slide(2)]).met, true);
});

test('every shortcut counts once in each lap, and a missed one is lost', () => {
  const forks = [{ join: 300 }, { join: 700 }];
  const all = [{ fork: 0, dist: 200 }, { fork: 0, dist: 250 }, { fork: -1, dist: 400 }, { fork: 1, dist: 600 }, { fork: -1, dist: 900 }];
  const lap = all.map(({ fork, dist }) => ({ fork, dist: dist + 1000 }));
  const one = see({ kind: 'shortcuts' }, all, { forks, laps: 2 });
  assert.deepEqual([one.at, one.of, one.met, one.lost], [2, 4, false, false]);
  assert.equal(see({ kind: 'shortcuts' }, [...all, ...lap], { forks, laps: 2 }).met, true);
  assert.equal(see({ kind: 'shortcuts' }, [{ fork: -1, dist: 400 }], { forks, laps: 2 }).lost, true);
  assert.equal(see({ kind: 'shortcuts' }, [{}]).met, false, 'a road without shortcuts');
});

test('every race has a goal and another one the second time, and each paint is won once', () => {
  for (const one of [game, ...Object.values(SIZES).map((files) => compile(files).game)]) {
    for (const { goals } of one.races) {
      assert.equal(goals.length, 2);
      assert.ok(goals.every(({ kind }) => GOALS.includes(kind)) && goals[0].kind !== goals[1].kind, JSON.stringify(goals));
    }
    assert.equal(new Set(one.paints.map(({ name }) => name)).size, one.paints.length);
    assert.equal(one.paints.length, Math.min(8, one.races.length * 2));
    for (const { colour, finish: shine } of one.paints) assert.ok(/^#[0-9a-f]{6}$/.test(colour) !== Boolean(shine));
  }
  assert.equal(Object.values(PAINTS).filter(Boolean).length, 6);
});

test('the driver for a goal meets it, and the average one seldom', () => {
  const met = (row, style, seed) => {
    const race = createRace(game, row.index, { seed, car: row.car, steps: row.steps, round: row.round });
    const watch = new Watch(race, game.races[row.index].goals[row.round - 1]);
    while (race.phase !== 'finished' && race.time < 200) {
      stepRace(race, drive(race, 0, style));
      watch.note(race);
    }
    return watch.met;
  };
  const SEEDS = 8;
  let chance = 0;
  const rows = walk(game, 'second');
  for (const row of rows) {
    const times = (style) => Array.from({ length: SEEDS }, (_, i) => met(row, style, i + 1)).filter(Boolean).length;
    const { kind } = game.races[row.index].goals[row.round - 1];
    assert.ok(times(goalDriver(kind)) >= SEEDS * 0.4, `round ${row.round} race ${row.index + 1}: ${kind}`);
    chance += times('average');
  }
  assert.ok(chance / (rows.length * SEEDS) < 0.35, `met by chance: ${chance} of ${rows.length * SEEDS}`);
});

test('there is always one main rival, who comes back, and everybody has a name and a mood', () => {
  const people = game.rivals;
  assert.equal(people.length, 8);
  assert.equal(new Set(people.map(({ name }) => name)).size, 8);
  assert.deepEqual(people.filter(({ main }) => main).map(({ name }) => name), ['Vex']);
  for (let index = 0; index < 8; index++) {
    const cast = castFor(game, index);
    assert.equal(cast.length, game.races[index].rivals);
    assert.equal(new Set(cast).size, cast.length);
    assert.equal(cast[0] === 0, index % 3 === 0 || index === 7, `race ${index + 1}`);
    assert.equal(castFor(game, index, 2)[0], 0, 'in every race of the second round');
  }
  const met = new Set(game.races.flatMap((_, index) => castFor(game, index)));
  assert.equal(met.size, 8, 'the player meets everybody');
});

test('rivals of the author keep what they say, and the rest is filled in', () => {
  const own = [{ name: 'Rex' }, { name: 'Juno', mood: 'angry', main: true, says: 'Move.' }, { name: 'Skye', main: false }];
  const cast = castOf(game, own);
  assert.deepEqual(cast.slice(0, 3).map(({ name }) => name), ['Rex', 'Juno', 'Skye']);
  assert.equal(new Set(cast.map(({ name }) => name)).size, 8);
  assert.deepEqual(cast.filter(({ main }) => main).map(({ name }) => name), ['Juno']);
  assert.equal(cast[1].says, 'Move.');
  assert.ok(cast[1].says_won && cast[1].says_lost && cast[1].car === 'Halcyon');
  assert.equal(cast[0].says, undefined, 'only the main rival speaks by itself');
  assert.equal(castOf(game, [{ name: 'A', main: false }]).find(({ main }) => main).name !== 'A', true);
});

test('the main rival is seen by the player: the name is on the car, and nitro comes late on the last straight', () => {
  const race = createRace(game, 7, { seed: 3 });
  const main = race.cars.find(({ who }) => game.rivals[who]?.main);
  assert.ok(main, 'the main rival drives in the last race');
  const finishLine = race.track.loop ? race.laps * race.track.length : race.track.finish;
  let last = 0;
  while (race.phase !== 'finished') {
    stepRace(race, drive(race, 0, 'careful'));
    if (race.events.some(({ kind, car }) => kind === 'nitro' && car === main.index)) last = main.dist;
  }
  assert.ok(last > finishLine - race.sprint - 60, `the last nitro came at ${last} of ${finishLine}, the last straight is ${race.sprint} long`);
});

test('rivals have upgrades only against a player who can have them', () => {
  const filled = (options) => createRace(game, 7, options).cars.slice(1).map(({ driftFill, car }) => driftFill / (0.12 + 0.1 * car.drift));
  assert.ok(filled({}).every((times) => Math.abs(times - 1) < 1e-9));
  assert.ok(filled({ steps: NO_STEPS }).every((times) => times > 1.2));
});

test('steps make the car better and cost nothing when there are none', () => {
  const top = (steps) => createRace(game, 1, { steps }).cars[0].top;
  assert.ok(top({ engine: 1, tyres: 0, nitro: 0 }) > top());
  assert.equal(top(NO_STEPS), top());
  assert.deepEqual(LINES, ['engine', 'tyres', 'nitro']);
});
