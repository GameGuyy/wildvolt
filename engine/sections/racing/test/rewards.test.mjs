import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { MOODS, castFor, saysOf } from '../rules/cast.mjs';
import { drive } from '../rules/drivers.mjs';
import { compile } from '../rules/lang.mjs';
import { COINS, GOALS, PAINTS, castOf, rewardsFor, walk } from '../rules/plan.mjs';
import { LINES, NO_STEPS, payFor, priceOf, rivalSpeed, topOf } from '../rules/rewards.mjs';
import { KMH, createRace, dialsOf, stepRace } from '../rules/sim.mjs';
import { Watch, goalSays } from '../rules/watch.mjs';
import { SIZES } from './sizes.mjs';
import { files, game } from './sample.mjs';

/** The sample with something in its text changed. */
const changed = (from, to) => files.map((file) => ({ ...file, text: file.text.replace(from, to) }));

/** A race of the sample with a made-up road, for the eyes of a Watch: `steps` holds what happens in each step. */
const see = (goal, steps, { laps = 1, forks = [], step = 1 } = {}) => {
  const me = { finishedAt: 0, place: 1, drift: 0, driftTime: 0, fork: -1, dist: 0 };
  const race = { cars: [me], events: [], laps, time: 0, track: { forks, length: 1000 } };
  const watch = new Watch(race, goal);
  for (const { events = [], ...change } of steps) {
    race.time += step;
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

test('each finish without a star makes the rivals slower, three times at most', () => {
  const race = { pace: [300, 310], share: [1, 1.03] };
  for (const round of [1, 2]) {
    const share = [0, 1, 2, 3, 4, 9].map((misses) => rivalSpeed(race, 300, round, misses) / rivalSpeed(race, 300, round, 0));
    share.forEach((value, misses) => assert.ok(Math.abs(value - (1 - [0, 0.035, 0.07, 0.105][Math.min(3, misses)])) < 0.002, `${share}`));
  }
  const top = (one, misses) => createRace(one, 4, { steps: NO_STEPS, misses }).cars[1].top;
  assert.ok(top(game, 2) < top(game, 0) * 0.96);
  assert.equal(top(game, 2), top(game, 2), 'the same count, the same race');
  const { game: strict } = compile(changed('rewards { on: yes', 'rewards { help: no, on: yes'));
  assert.equal(top(strict, 3), top(strict, 0), 'help: no');
});

test('first places in a row make the rivals faster, and never those of a race that was lost', () => {
  const race = { pace: [300, 310], share: [1, 1.03] };
  for (const round of [1, 2]) {
    const share = [0, 1, 2, 3, 4, 9].map((wins) => rivalSpeed(race, 300, round, 0, wins) / rivalSpeed(race, 300, round));
    share.forEach((value, wins) => assert.ok(Math.abs(value - (1 + [0, 0, 0.035, 0.07][Math.min(3, wins)])) < 0.0001, `${share}`));
    assert.equal(rivalSpeed(race, 300, round, 1, 3), rivalSpeed(race, 300, round, 1), 'who missed a star here gets the help in full');
  }
  const top = (one, wins) => createRace(one, 4, { steps: NO_STEPS, wins }).cars[1].top;
  assert.ok(Math.abs(top(game, 3) / top(game, 0) - 1.07) < 0.001);
  assert.equal(top(game, 1), top(game, 0), 'one first place alone changes nothing');
  const { game: strict } = compile(changed('rewards { on: yes', 'rewards { help: no, on: yes'));
  assert.equal(top(strict, 3), top(strict, 0), 'help: no');
  assert.deepEqual(walk(game, 'first').slice(0, 5).map(({ wins }) => wins), [0, 1, 2, 3, 3]);
  assert.ok(walk(game, 'second').every(({ wins }) => wins === 0));
});

test('after any row of first places no rival is quicker by itself than the last car with every step and its best nitro', () => {
  const steps = { engine: 3, tyres: 3, nitro: 3 };
  const car = game.cars.reduce((best, one) => (one.speed > best.speed ? one : best));
  const dial = Object.fromEntries(dialsOf(car, steps).map(({ of, value }) => [of, value]));
  // A rival far behind hurries by up to 6.5 percent.
  for (const round of [1, 2]) {
    game.races.forEach((_, index) => {
      const quickest = Math.max(...createRace(game, index, { car: car.name, steps, round, wins: 9 }).cars.slice(1).map(({ top }) => top * KMH * 1.065));
      assert.ok(quickest < 0.9 * (dial.top + dial.burst), `${index} ${round}: ${quickest}`);
    });
  }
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
      assert.ok(share[7] > share[0] + 0.03, `${name}: ${share}`);
    }
  }
});

test('an own colour is named after its race, so that two can be told apart', () => {
  const { game: one } = compile(changed(/level: 0\.[23]/g, (level) => `${level}, paint: ${level.endsWith('2') ? '#112233' : '#332211'}`));
  assert.deepEqual(one.paints.slice(0, 2).map(({ name }) => name), ['First Rain colour', 'Salt Shaker colour']);
});

test('all that the kit works out is the same each time, and plain data', () => {
  for (const files of Object.values(SIZES)) {
    const { game: one, problems } = compile(files);
    assert.deepEqual(problems, []);
    assert.deepEqual(JSON.parse(JSON.stringify(one)), one);
    assert.deepEqual(compile(files, { kept: new Map() }).game, one, 'driven once more');
  }
});

test('another run of the program works out the same', () => {
  const [name] = Object.keys(SIZES);
  const at = (file) => JSON.stringify(new URL(file, import.meta.url).href);
  const code = `const [{ compile }, { SIZES }] = await Promise.all([import(${at('../rules/lang.mjs')}), import(${at('./sizes.mjs')})]); console.log(JSON.stringify(compile(SIZES[${JSON.stringify(name)}]).game));`;
  assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' }).trim(), JSON.stringify(compile(SIZES[name]).game));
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
  const hit = (power, more) => ({ events: [{ kind: 'wall', power }], ...more });
  const [hard, scrape] = [hit(0.4), hit(0.34)];
  const walls = { kind: 'no_walls' };
  assert.equal(see(walls, [scrape]).met, false, 'not before the finish');
  assert.equal(see(walls, [scrape, {}, scrape, {}, scrape, finish]).met, true, 'scrapes are free');
  assert.deepEqual([see(walls, [hard, {}]).lost, see(walls, [hard, {}, finish]).met], [false, true], 'one hard hit is allowed');
  assert.equal(see(walls, [hard, {}, {}, hard]).lost, true, 'a second one is not');
  assert.equal(see(walls, [hard, { ...hard, events: [{ kind: 'crash' }] }, finish], { step: 0.2 }).met, true, 'the crash that follows is the same hit');
  assert.equal(see(walls, [hard, {}, { events: [{ kind: 'knocked' }, { kind: 'crash' }] }, finish]).met, true, 'a rival did that');
  assert.equal(see(walls, [hard, {}, { events: [{ kind: 'wall', car: 1 }] }, finish]).met, true, 'the wall of somebody else');

  const perfect = { events: [{ kind: 'perfect' }] };
  const three = { kind: 'perfect_nitro', size: 3 };
  const two = see(three, [perfect, perfect]);
  assert.deepEqual([two.at, two.of, two.ready, two.met, two.lost], [2, 3, false, false, false]);
  assert.equal(see(three, [perfect, perfect, finish]).lost, true);
  const all = see(three, [perfect, perfect, perfect]);
  assert.deepEqual([all.ready, all.met], [true, false], 'done, but it counts at the finish');
  assert.equal(see(three, [perfect, perfect, perfect, finish]).met, true);

  assert.equal(see({ kind: 'time', size: 60 }, [finish]).met, true);
  assert.equal(see({ kind: 'time', size: 40 }, [finish]).lost, true);
  assert.equal(see({ kind: 'time', size: 50 }, [finish]).met, false, 'under 0:50 is not 0:50');
  assert.equal(see({ kind: 'time', size: 2 }, [{}, {}, {}]).lost, true, 'as soon as the time is over');

  const slide = (driftTime) => ({ drift: 1, driftTime });
  const none = { drift: 0, driftTime: 0 };
  const drifts = (size, ...steps) => see({ kind: 'long_drift', size }, steps);
  assert.deepEqual([drifts(2, slide(1), slide(1.5), slide(2.5)).at, drifts(2, slide(1.4), none, slide(1.6), none, slide(1.7), none).at], [1, 2], 'each long one counts once');
  assert.equal(drifts(2, slide(1.6), none, slide(1.6), finish).met, true);
  assert.equal(drifts(2, slide(1.6), finish).lost, true);
});

test('every goal counts only with a star', () => {
  const [perfect, fourth] = [{ events: [{ kind: 'perfect' }] }, { ...finish, place: 4 }];
  for (const [goal, ...steps] of [[{ kind: 'no_walls' }], [{ kind: 'perfect_nitro', size: 1 }, perfect], [{ kind: 'time', size: 60 }], [{ kind: 'long_drift', size: 1 }, { drift: 1, driftTime: 2 }]]) {
    assert.equal(see(goal, [...steps, { ...finish, place: 3 }]).met, true, goal.kind);
    const lost = see(goal, [...steps, fourth]);
    assert.deepEqual([lost.met, lost.lost], [false, true], goal.kind);
  }
});

test('a rival is named letter for letter in a goal, whatever the name is', () => {
  for (const rival of ['Cash$$', 'A $& B', "$'$`$1", '{n}']) assert.equal(goalSays({ kind: 'beat_rival', who: 0, rival }, game.words), `Finish ahead of ${rival}`);
});

test('to finish ahead of the main rival counts at the line, and is lost when the rival is there first', () => {
  const goal = { kind: 'beat_rival', who: 4, rival: 'Vex' };
  const run = (...steps) => {
    const [me, other, vex] = [{ finishedAt: 0, place: 3, fork: -1 }, { who: 2, finishedAt: 0, place: 2 }, { who: 4, finishedAt: 0, place: 1 }];
    const race = { cars: [me, other, vex], events: [], laps: 1, time: 1, track: { forks: [], length: 1000 } };
    const watch = new Watch(race, goal);
    for (const [mine, theirs, over = 0, overThere = 0] of steps) {
      Object.assign(me, { place: mine, finishedAt: over });
      Object.assign(vex, { place: theirs, finishedAt: overThere });
      watch.note(race);
    }
    return [watch.at, watch.of, watch.ready, watch.met, watch.lost];
  };
  assert.deepEqual(run([3, 1]), [0, 1, false, false, false]);
  assert.deepEqual(run([2, 3]), [1, 1, false, false, false], 'ahead, but not there yet');
  assert.deepEqual(run([2, 3], [2, 3, 50]), [1, 1, true, true, false]);
  assert.deepEqual(run([3, 1], [3, 1, 0, 49]), [0, 1, false, false, true], 'at once');
  assert.deepEqual(run([4, 5], [4, 5, 50]), [1, 1, true, false, true], 'no star, no goal');
});

test('no goal is asked for twice in a round, and a later one of its kind asks for more', () => {
  for (const one of [game, ...Object.values(SIZES).map((files) => compile(files).game)]) {
    for (const round of [0, 1]) {
      const goals = one.races.map(({ goals: all }) => all[round]);
      const said = goals.map((goal) => goalSays(goal, game.words));
      assert.equal(new Set(said).size, said.length, said.join(', '));
      for (const kind of ['perfect_nitro', 'long_drift']) {
        const sizes = goals.filter((goal) => goal.kind === kind).map(({ size }) => size);
        assert.ok(sizes.every((size, i) => !i || size > sizes[i - 1]), `${kind} ${sizes}`);
      }
    }
  }
});

test('the last race of round one is about the main rival, where there is more than one race', () => {
  for (const [name, files] of Object.entries({ sample: null, ...SIZES })) {
    const one = files ? compile(files).game : game;
    const goal = one.races.at(-1).goals[0];
    // With a single car it is too hard to do 8 times in 10, and the old choice stands.
    if (one.races.length === 1 || one.cars.length === 1) assert.notEqual(goal.kind, 'beat_rival');
    else assert.deepEqual(goal, { kind: 'beat_rival', who: 0, rival: one.rivals[0].name }, name);
    assert.ok(one.races.slice(0, -1).every(({ goals }) => goals[0].kind !== 'beat_rival'));
  }
  const last = (goal) => compile(changed('level: 0.9', `level: 0.9, goal: ${goal}`)).game.races.at(-1).goals[0].kind;
  assert.equal(last('time'), 'time', 'the author comes first');
});

test('every shortcut counts once in each lap, and a missed one is lost', () => {
  const forks = [{ join: 300 }, { join: 700 }];
  const all = [{ fork: 0, dist: 200 }, { fork: 0, dist: 250 }, { fork: -1, dist: 400 }, { fork: 1, dist: 600 }, { fork: -1, dist: 900 }];
  const lap = all.map(({ fork, dist }) => ({ fork, dist: dist + 1000 }));
  const one = see({ kind: 'shortcuts' }, all, { forks, laps: 2 });
  assert.deepEqual([one.at, one.of, one.met, one.lost], [2, 4, false, false]);
  assert.equal(see({ kind: 'shortcuts' }, [...all, ...lap, finish], { forks, laps: 2 }).met, true);
  assert.equal(see({ kind: 'shortcuts' }, [{ fork: -1, dist: 400 }], { forks, laps: 2 }).lost, true);
  assert.equal(see({ kind: 'shortcuts' }, [{}]).met, false, 'a road without shortcuts');
  const [inside, out] = [{ fork: 0, dist: 250 }, { fork: -1, dist: 400 }];
  const laps = see({ kind: 'shortcuts' }, [inside, inside, inside, inside, out], { forks: forks.slice(0, 1), laps: 3 });
  assert.deepEqual([laps.at, laps.of, laps.ready], [1, 3, false], 'one shortcut counts once in a lap, however long the car is in it');
  const again = [1000, 2000].flatMap((more) => [inside, inside, out].map(({ fork, dist }) => ({ fork, dist: dist + more })));
  assert.equal(see({ kind: 'shortcuts' }, [inside, inside, out, ...again, finish], { forks: forks.slice(0, 1), laps: 3 }).met, true);
  const once = see({ kind: 'shortcuts', size: 1 }, [{ fork: -1, dist: 400 }, { fork: 1, dist: 600 }], { forks, laps: 2 });
  assert.deepEqual([once.at, once.of, once.ready, once.lost], [1, 1, true, false], 'any one will do');
});

test('a goal is told in at most 28 letters', () => {
  const said = [
    { kind: 'no_walls' }, { kind: 'shortcuts' }, { kind: 'shortcuts', size: 1 }, { kind: 'perfect_nitro', size: 1 }, { kind: 'perfect_nitro', size: 8 },
    { kind: 'time', size: 195 }, { kind: 'time', size: 58 }, { kind: 'long_drift', size: 1 }, { kind: 'long_drift', size: 24 },
    { kind: 'beat_rival', who: 0, rival: 'Vex' }, { kind: 'beat_rival', who: 0, rival: 'Maximilian of the Hills' },
  ].map((goal) => goalSays(goal, game.words));
  assert.deepEqual(said, [
    'Podium, at most 1 hard hit', 'Take every shortcut', 'Take a shortcut once', 'One perfect nitro', '8 perfect nitros', 'Under 3:15', 'Under 0:58',
    'One long drift', '24 long drifts', 'Finish ahead of Vex', 'Finish ahead of your rival',
  ]);
  for (const text of [...said, ...Object.entries(game.words).filter(([key]) => key.startsWith('goal_')).map(([, text]) => text)]) assert.ok(text.length <= 28, text);
  assert.equal(goalSays({ kind: 'time', size: 60 }, { ...game.words, goal_time: 'In {n}!' }), 'In 1:00!', 'other words');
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

test('the first two goals are gifts: one perfect nitro, then a shortcut', () => {
  assert.deepEqual(game.races.slice(0, 2).map(({ goals }) => goals[0]), [{ kind: 'perfect_nitro', size: 1 }, { kind: 'shortcuts', size: 1 }]);
  const straight = compile(changed(/fork (left|right) \d+[^\n]*/g, 'straight 60')).game;
  assert.deepEqual(straight.races[1].goals[0], { kind: 'long_drift', size: 1 }, 'a road without shortcuts');
});

test('a goal that the author names is taken, or the one that came instead is told', () => {
  const only = compile(changed('level: 0.2', 'goal: shortcuts, level: 0.2'));
  assert.deepEqual([only.problems, only.game.races[0].goals[0]], [[], { kind: 'shortcuts' }], 'also a single shortcut');
  const { game: other, problems: [told] } = compile(changed('level: 0.9', 'goal: no_walls, level: 0.9'));
  const { kind } = other.races[7].goals[0];
  assert.notEqual(kind, 'no_walls');
  assert.ok(told.text.endsWith(`The kit chose ${kind}. Write goal: ${kind}, or leave the line out.`), told.text);
});

test('the goal to beat the main rival, in a race where that one does not start, is told with the reason', () => {
  const { game: other, problems: [told, ...more] } = compile(changed('level: 0.3', 'goal: beat_rival, level: 0.3'));
  const { kind } = other.races[1].goals[0];
  assert.deepEqual([more, told.level], [[], 'warn']);
  const when = 'That one always starts in the first race, in every third race after it and in the last.';
  assert.ok(told.text.includes(`: the main rival, "Vex", does not start in it. ${when} The kit chose ${kind}. Write goal: ${kind}, or leave the line out.`), told.text);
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
  const own = [{ name: 'Rex' }, { name: 'Juno Ray', mood: 'angry', main: true, says: ['Move.'], tag: 'eats nails' }, { name: 'Skye Lark', main: false }];
  const { rivals, lines } = castOf(game, own);
  assert.deepEqual(rivals.slice(0, 3).map(({ name }) => name), ['Rex', 'Juno Ray', 'Skye Lark']);
  assert.equal(new Set(rivals.map(({ name }) => name)).size, 8);
  assert.deepEqual(rivals.filter(({ main }) => main).map(({ name }) => name), ['Juno Ray']);
  assert.deepEqual([rivals[1].says, rivals[1].tag, rivals[1].car, rivals[1].says_won], [['Move.'], 'eats nails', 'Halcyon', undefined]);
  assert.ok(rivals.every(({ mood, tag }) => lines[mood] && tag && tag.length <= 24), JSON.stringify(rivals));
  assert.notEqual(castOf(game, [{ name: 'A', main: false }]).rivals.find(({ main }) => main).name, 'A');
});

test('every mood has three lines for each moment, and one that knows the last race', () => {
  const { lines } = castOf(game, Object.keys(MOODS).map((mood) => ({ name: mood, mood })));
  assert.deepEqual(Object.keys(lines).sort(), Object.keys(MOODS).sort());
  const all = Object.values(lines).flatMap(({ says, says_won: won, says_lost: lost, says_again: again }) => {
    assert.deepEqual([says.length, won.length, lost.length, again.length], [3, 3, 3, 1]);
    return [...says, ...won, ...lost, ...again];
  });
  assert.equal(new Set(all).size, 50, 'no line twice');
  for (const line of all) assert.ok(line.length <= 40, line);
  assert.deepEqual(game.rivals.slice(0, 5).map(({ name, tag, mood }) => [name, tag, mood]), [
    ['Vex', 'never lifts', 'proud'], ['Juno Ray', 'waves as she passes', 'friendly'], ['Old Moss', 'never a scratch', 'calm'],
    ['Pike', 'knows a back road', 'sly'], ['Ember Kroll', 'door-banger', 'angry'],
  ]);
});

test('a rival has another line each time, and remembers a lost race', () => {
  const [vex, juno] = game.rivals;
  const before = (met, won = 0, who = vex) => saysOf(game, who, 'says', { met, won });
  assert.deepEqual([0, 1, 2, 3].map((met) => before(met)), ['Front row is mine. You may watch.', 'Still here? Brave. Pointless.', 'I polished my tail lights for you.', 'Front row is mine. You may watch.']);
  assert.equal(before(1, 1), 'Last time was luck. Watch this.');
  assert.equal(before(1, 2), before(1), 'said once, not after every loss');
  assert.equal(before(1, 1, juno), saysOf(game, juno, 'says', { met: 1, won: 0 }), 'only the main rival was in that duel');
  assert.equal(saysOf(game, vex, 'says_won'), 'As expected. Same time next race?');
  assert.equal(saysOf(game, vex, 'says_lost', { met: 3, won: 1 }), 'Enjoy it. I will want that back.');
  const own = { ...vex, says: ['Hm.', 'So.'] };
  assert.deepEqual([0, 1, 2].map((met) => before(met, 1, own)), ['Hm.', 'So.', 'Hm.'], 'own words are not mixed with those of the kit');
  assert.equal(before(0, 1, { ...own, says_again: ['Again.'] }), 'Again.');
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
