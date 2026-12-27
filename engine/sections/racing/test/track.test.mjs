import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from '../rules/lang.mjs';
import { randomFrom, sin, cos, atan2 } from '../../../core/maths.mjs';
import { KMH, createRace, stepRace } from '../rules/sim.mjs';
import { buildTrack, frameAt, newFrame, offFork, ontoFork, rampHeight, shorter } from '../rules/track.mjs';
import { game } from './sample.mjs';

const tracks = game.tracks.map(buildTrack);
const loops = tracks.filter((track) => track.loop);

/** A track from its pieces in the game's own words. */
function draw(pieces, { width = 14, loop = 'yes' } = {}) {
  const { game: made, problems } = compile([{ name: 'game.wv', text: `game "T" { kind: racing }
look noon { time: day }
car "Comet" { speed: 300 }
race "One" { track: "T", laps: 1 }
track "T" { look: noon, width: ${width}, loop: ${loop}
${pieces.join('\n')}
}` }]);
  return { made, track: made && buildTrack(made.tracks[0]), problems, line: (n) => 5 + n };
}

/** Every number a track holds, its shortcuts too. */
function* numbersIn(track) {
  for (const key of ['pos', 'forward', 'right', 'up', 'width', 'wallLeft', 'wallRight', 'curve', 'heading']) yield* track[key];
  yield* [track.length, track.step, track.finish];
  for (const fork of track.forks) {
    yield* [fork.from, fork.to, fork.split, fork.join, fork.pathSplit, fork.pathJoin];
    yield* numbersIn(fork.path);
  }
  for (const { s, x } of track.boosts) yield* [s, x];
}

const point = (track, i) => [track.pos[3 * i], track.pos[3 * i + 1], track.pos[3 * i + 2]];
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('own sine, cosine and angle are close to the real ones', () => {
  for (let a = -20; a < 20; a += 0.0137) {
    assert.ok(Math.abs(sin(a) - Math.sin(a)) < 1e-9 && Math.abs(cos(a) - Math.cos(a)) < 1e-9);
    assert.ok(Math.abs(atan2(Math.sin(a), Math.cos(a)) - Math.atan2(Math.sin(a), Math.cos(a))) < 1e-9);
  }
});

test('the sample tracks have no problems and are of a good length', () => {
  for (const track of tracks) {
    assert.deepEqual(track.problems, []);
    assert.ok(track.length > 1800 && track.length < 4500, `${track.length}`);
    assert.ok(Math.abs(track.step - 2) < 0.01);
    assert.equal(track.pos.length, 3 * track.count);
  }
});

test('loops close without a gap, a kink or a step', () => {
  for (const track of loops) {
    const last = track.count - 1;
    assert.ok(Math.abs(apart(point(track, 0), point(track, last)) - track.step) < 0.02);
    for (let i = 0; i < track.count; i++) {
      const next = (i + 1) % track.count;
      const dot = [0, 1, 2].reduce((sum, a) => sum + track.forward[3 * i + a] * track.forward[3 * next + a], 0);
      assert.ok(dot > 0.9985, `the road turns ${Math.acos(dot)} between two points at ${i}`);
      assert.ok(Math.abs(track.curve[i] - track.curve[next]) < 0.006, `the bend starts softly at ${i}`);
      assert.ok(Math.abs(track.pos[3 * i + 1] - track.pos[3 * next + 1]) < 0.65);
    }
  }
});

test('at the start the road heads to -z with +x on its right, level with the world', () => {
  for (const track of tracks) {
    const { forward, right, up } = frameAt(track, 30, 0);
    assert.ok(forward[2] < -0.99 && right[0] > 0.99 && up[1] > 0.99);
  }
});

test('the axes stand square on each other everywhere', () => {
  const frame = newFrame();
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const track of tracks.flatMap((t) => [t, ...t.forks.map((fork) => fork.path)])) {
    for (let s = 0; s < track.length; s += 7.3) {
      const { forward, right, up } = frameAt(track, s, 3, frame);
      assert.ok(Math.abs(dot(forward, right)) < 0.01 && Math.abs(dot(forward, up)) < 0.01 && Math.abs(dot(right, up)) < 0.01);
      const cross = forward[1] * up[2] - forward[2] * up[1];
      assert.ok(Math.abs(cross - right[0]) < 0.02, 'right is forward x up');
    }
  }
});

test('frameAt goes round a loop and straight on past the ends of a sprint', () => {
  const [loop] = loops;
  assert.ok(apart(frameAt(loop, 50, 2).pos, frameAt(loop, 50 + 3 * loop.length, 2).pos) < 0.01);
  assert.ok(apart(frameAt(loop, -10, 0).pos, frameAt(loop, loop.length - 10, 0).pos) < 0.01);
  assert.ok(apart(frameAt(loop, loop.length - 1e-9, 0).pos, frameAt(loop, 0, 0).pos) < 0.01);
  const sprint = tracks.find((track) => !track.loop);
  assert.ok(Math.abs(apart(frameAt(sprint, sprint.length + 25, 0).pos, frameAt(sprint, sprint.length, 0).pos) - 25) < 0.1);
  assert.equal(sprint.finish, sprint.length - 80);
});

test('a bank leans into the turn', () => {
  const { track } = draw(['straight 200', 'turn right 180 radius 120 bank 20', 'straight 200', 'turn left 40 radius 150 bank 20', 'turn right 40 radius 150', 'straight 60']);
  const lean = (s) => frameAt(track, s, 0).right[1];
  assert.ok(lean(400) < -0.3, 'the right side is low in a right turn');
  assert.ok(lean(track.scenery.length ? 0 : 200 + 389 + 200 + 70) > 0.2, 'the left side is low in a left turn');
});

test('a ramp starts flat, ends high and drops', () => {
  const [ramp] = tracks[0].ramps;
  assert.equal(rampHeight(tracks[0], ramp.from), 0);
  assert.ok(Math.abs(rampHeight(tracks[0], ramp.to - 0.001) - ramp.height) < 0.01);
  assert.equal(rampHeight(tracks[0], ramp.to), 0);
});

test('a shortcut is shorter, leaves and rejoins at road level, and is walled between', () => {
  for (const track of tracks) {
    assert.ok(track.forks.length > 0);
    for (const fork of track.forks) {
      const { path } = fork;
      assert.ok(path.length < fork.to - fork.from - 8, `saves ${fork.to - fork.from - path.length}`);
      assert.ok(fork.split > fork.from && fork.join > fork.split + 60 && fork.join < fork.to);
      const side = fork.side === 'left' ? -1 : 1;
      const edge = (track.width[Math.round(fork.from / track.step)] - path.width[0]) / 2;
      assert.ok(apart(frameAt(track, fork.from, side * edge).pos, frameAt(path, 0, 0).pos) < 0.05);
      assert.ok(apart(frameAt(track, fork.to, side * edge).pos, frameAt(path, path.length, 0).pos) < 0.1);
      const wall = side > 0 ? track.wallRight : track.wallLeft;
      const open = (s) => wall[Math.round(s / track.step)] > track.width[Math.round(s / track.step)] / 2 + 0.05;
      assert.ok(open(fork.split - 6) && open(fork.join + 6) && !open((fork.split + fork.join) / 2));
    }
  }
});

test('a car keeps its place in the world when it takes a shortcut and comes back', () => {
  for (const track of tracks) {
    for (const fork of track.forks) {
      const side = fork.side === 'left' ? -1 : 1;
      const car = { s: fork.split, x: side * 11, yaw: 0.1 };
      const before = frameAt(track, car.s, car.x).pos;
      const along = ontoFork(track, fork, car);
      assert.ok(apart(before, frameAt(fork.path, along, car.x).pos) < 0.15);
      assert.ok(Math.abs(along - fork.pathSplit) < 8);
      car.yaw = 0;
      const after = frameAt(fork.path, fork.pathJoin, 1).pos;
      car.x = 1;
      offFork(track, fork, fork.pathJoin, car);
      assert.ok(apart(after, frameAt(track, car.s, car.x).pos) < 0.2);
      assert.ok(Math.abs(car.s - fork.join) < 8);
    }
  }
});

test('climbs run into each other and come back down on a loop', () => {
  const { track } = draw(['straight 300 climb 10', 'straight 300 climb 10', 'turn right 180 radius 100', 'straight 600 climb -14', 'turn right 90 radius 100']);
  assert.ok(frameAt(track, 300, 0).forward[1] > 0.02, 'no flat step between two climbs');
  assert.ok(Math.abs(frameAt(track, 600, 0).pos[1] - 20) < 0.1);
  assert.ok(Math.abs(frameAt(track, track.length - 1, 0).pos[1]) < 0.1);
});

test('a loop drawn whole is kept as drawn', () => {
  const { track, problems } = draw(['straight 250', 'turn right 90 radius 100', 'straight 200', 'turn right 90 radius 100', 'straight 250', 'turn right 90 radius 100', 'straight 200', 'turn right 90 radius 100']);
  assert.deepEqual(problems, []);
  assert.ok(Math.abs(track.length - (900 + 200 * Math.PI + 4 * 24)) < 2, `${track.length}`);
});

test('a loop that cannot be closed says how far and which way', () => {
  const { track, problems, line } = draw(['straight 400', 'turn left 40 radius 100', 'straight 500', 'straight 300']);
  assert.equal(track, null);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].line, line(4));
  assert.match(problems[0].text, /cannot be closed\. Seen from the end of the last piece, the start line is \d+ m away \(\d+ behind and \d+ to the left\)\. The turns add up to 40 degrees left; a loop needs about 360/);
});

test('a road that meets itself names both pieces, and a bridge is allowed', () => {
  const eight = (climb) => [`straight 300`, 'turn right 270 radius 90', `straight 300 climb ${climb}`, `straight 200 climb ${-climb}`];
  const flat = draw(eight(0), { loop: 'no' });
  assert.equal(flat.track, null);
  assert.match(flat.problems[0].text, /The road runs into itself: piece 3 \(straight 300\) meets piece 1 \(straight 300\) at the same height/);
  assert.equal(flat.problems[0].line, flat.line(3));
  const bridge = draw(['straight 300', 'turn right 270 radius 90 climb 9', 'straight 300', 'straight 200 climb -9'], { loop: 'no' });
  assert.ok(bridge.track, JSON.stringify(bridge.problems));
});

test('shortcuts may follow each other', () => {
  for (const sides of [['left', 'left'], ['left', 'right'], ['right', 'left', 'right']]) {
    for (const width of [8, 14, 30]) {
      const forks = sides.map((side) => `fork ${side} 200 { width: ${Math.min(12, width)} }`);
      const { track, problems } = draw(['straight 200', ...forks, 'straight 200'], { loop: 'no', width });
      assert.deepEqual(problems, [], `${sides} on a road ${width} wide`);
      assert.equal(track.forks.length, sides.length);
      const [a, b] = track.forks;
      assert.ok(a.join < a.to && b.split > b.from && Math.abs(a.to - b.from) < 1e-6);
    }
  }
});

test('a shortcut that a later piece runs into is still refused', () => {
  const { track, problems } = draw(['straight 200', 'fork right 400', 'turn right 180 radius 40', 'straight 40', 'turn right 90 radius 40', 'straight 300'], { loop: 'no' });
  assert.equal(track, null);
  assert.match(problems[0].text, /The road runs into itself: piece \d \(.*\) meets piece 2 \(fork right 400\)/);
});

test('a shortcut wider than the road beside it is refused with the limit', () => {
  const cases = [
    [['straight 200', 'fork left 200 { width: 12 }', 'straight 200'], 8, 8],
    [['straight 200 { width: 8 }', 'fork left 200 { width: 12 }', 'straight 200'], 14, 10],
    [['straight 200', 'fork left 200 { width: 12 }', 'straight 200 { width: 8 }'], 14, 10],
  ];
  for (const [pieces, width, most] of cases) {
    const { track, problems, line } = draw(pieces, { loop: 'no', width });
    assert.equal(track, null, pieces.join());
    assert.equal(problems[0].line, line(2));
    assert.match(problems[0].text, new RegExp(`shortcut is 12 wide.*Use a width of ${most} or less`));
    const fixed = draw(pieces.map((piece) => piece.replace('width: 12', `width: ${most}`)), { loop: 'no', width });
    assert.deepEqual(fixed.problems, []);
  }
});

test('a figure eight drawn whole needs a bridge and nothing else', () => {
  const eight = (climb, side = ['right', 'left'], between = 276) => [
    'straight 110', `turn ${side[0]} 270 radius 150 climb ${climb}`, `straight ${between}`,
    `turn ${side[1]} 270 radius 150 climb ${-climb}`, `straight ${between - 110}`,
  ];
  for (const side of [['right', 'left'], ['left', 'right']]) {
    const { track, problems } = draw(eight(9, side));
    assert.deepEqual(problems, []);
    assert.ok(Math.abs(track.length - (276 * 2 + 2 * (270 * Math.PI / 180 * 150 + 24))) < 2, `nothing is added: ${track.length}`);
    assert.ok(Math.abs(track.turning) < 1e-6);
    for (let i = 0; i < track.count; i++) {
      const next = (i + 1) % track.count;
      assert.ok(Math.abs(apart(point(track, i), point(track, next)) - track.step) < 0.1, `a step at ${i}`);
      assert.ok(Math.abs(track.curve[i]) < 0.008 && Math.abs(track.curve[i] - track.curve[next]) < 0.003);
    }
  }
  const off = draw(eight(9, ['right', 'left'], 300));
  assert.equal(off.track, null);
  assert.match(off.problems[0].text, /The stretch that the engine adds to close the loop meets piece 5 \(straight 190\)\. Seen from the end of the last piece, the start line is 34 m away \(24 behind and 24 to the right\)/);
  const flat = draw(eight(0));
  assert.equal(flat.track, null);
  assert.match(flat.problems[0].text, /The road runs into itself: piece \d \(straight \d+\) meets piece \d \(straight \d+\) at the same height/);
});

test('a tiny road is not taken for a loop that is closed already', () => {
  for (const degrees of [0, 5]) {
    const piece = { side: 'left', degrees, radius: 15, climb: 0, bank: 0, height: 0, spin: 'none', width: 14, boosts: [], scenery: 'none' };
    const pieces = [{ ...piece, kind: 'straight', length: 12 }, { ...piece, kind: degrees ? 'turn' : 'straight', length: 10 }];
    const track = buildTrack({ name: 'x', look: 'x', width: 14, loop: true, pieces });
    for (const value of numbersIn(track)) assert.ok(Number.isFinite(value));
    assert.ok(track.length > 100, `${track.length}`);
  }
});

test('steep, short and endless roads are told', () => {
  const said = (pieces, options) => draw(pieces, options).problems.map((p) => `${p.level} ${p.text}`).join('\n');
  assert.match(said(['straight 300', 'straight 100 climb 40', 'straight 300'], { loop: 'no' }), /error This piece climbs 40 m in 100 m, which is too steep\. Use at most 20/);
  assert.match(said(['straight 200'], { loop: 'no' }), /only 200 m long/);
  assert.match(said(Array.from({ length: 12 }, () => 'straight 1500'), { loop: 'no' }), /18 km long\. Keep it under 12 km/);
  assert.match(said(['straight 300 climb 55', 'turn right 180 radius 100 climb 55', 'straight 250', 'turn right 100 radius 100']), /ends 110 m above the start line/);
  assert.match(said(['straight 300', 'ramp 18 height 4', 'straight 30', 'turn right 90 radius 50', 'straight 300'], { loop: 'no' }), /warn A car at 300 flies \d+ m from this ramp, one at 450 flies \d+ m, but the turn right 90 starts 30 m after it\. Leave a straight of \d+/);
  assert.match(said(['straight 300', 'ramp 10 height 6', 'straight 300'], { loop: 'no' }), /is a wall\. Make it 24 long/);
  assert.match(said(['turn right 60 radius 100', 'straight 400'], { loop: 'no' }), /warn Start with a straight of 100/);
});

test('the way that a ramp is said to throw a car is what the cars really fly', () => {
  for (const [length, height] of [[18, 4], [12, 1.5], [32, 8]]) {
    const { problems } = draw(['straight 300', `ramp ${length} height ${height}`, 'straight 20', 'turn right 90 radius 90', 'straight 300'], { loop: 'no' });
    const told = [...problems[0].text.matchAll(/at (\d+) flies (\d+) m/g)].map((m) => [Number(m[1]), Number(m[2])]);
    assert.deepEqual(told.map(([dial]) => dial), [300, 450]);
    for (const [dial, metres] of told) {
      const { made } = draw(['straight 300', `ramp ${length} height ${height}`, 'straight 900'], { loop: 'no' });
      const race = createRace(made, 0, { seed: 1 });
      race.phase = 'racing';
      const [me] = race.cars;
      Object.assign(me, { top: dial / KMH, s: 300 + length - 1, dist: 300 + length - 1, x: 0, speed: dial / KMH, ramp: 0 });
      let from = 0;
      for (let k = 0; k < 600; k++) {
        stepRace(race);
        if (race.events.some((event) => event.kind === 'jump' && event.car === 0)) from = me.s;
        if (race.events.some((event) => event.kind === 'land' && event.car === 0)) break;
      }
      assert.ok(from > 0 && Math.abs(me.s - from - metres) < 3, `${dial} on ${length} x ${height}: told ${metres}, flew ${me.s - from}`);
    }
  }
});

test('random tracks never give a number that is not one, and never take long', () => {
  const random = randomFrom(7);
  const between = (low, high) => Math.round(low + random() * (high - low));
  const pick = (list) => list[Math.floor(random() * list.length)];
  let good = 0;
  for (let n = 0; n < 20; n++) {
    const pieces = Array.from({ length: between(1, 24) }, () => {
      const kind = pick(['straight', 'straight', 'turn', 'turn', 'turn', 'ramp', 'fork']);
      const side = pick(['left', 'right', 'right']);
      if (kind === 'straight') return { kind, length: between(10, 400), climb: between(-20, 20) };
      if (kind === 'turn') return { kind, side, degrees: between(5, 200), radius: between(15, 300), climb: between(-10, 10), bank: between(0, 30) };
      if (kind === 'ramp') return { kind, length: between(8, 40), height: between(1, 8), spin: 'flat' };
      return { kind, side, length: between(100, 400), width: between(5, 12), boosts: [between(0, 90)], climb: between(-8, 8) };
    }).map((piece) => ({
      side: '', degrees: 0, radius: 0, climb: 0, bank: 0, height: 0, spin: 'none', width: 14, boosts: [], scenery: 'palms', ...piece,
      length: piece.length ?? piece.degrees * piece.radius * Math.PI / 180,
    }));
    const start = performance.now();
    const track = buildTrack({ name: 'x', look: 'x', width: 14, loop: n % 4 > 0, pieces });
    assert.ok(performance.now() - start < 1500);
    for (const value of numbersIn(track)) assert.ok(Number.isFinite(value));
    if (track.faults.every((fault) => fault.level !== 'error')) good++;
  }
  assert.ok(good >= 5 && good < 20, `${good} of 20 can be driven`);
});

test('the game file leaves out what is usual in a piece of road, and the road is the same', () => {
  const short = shorter(game);
  assert.ok(JSON.stringify(short.tracks).length < JSON.stringify(game.tracks).length * 0.6);
  const sent = JSON.parse(JSON.stringify(short));
  game.tracks.forEach((track, i) => assert.deepEqual(buildTrack(sent.tracks[i]), buildTrack(track), track.name));
  assert.deepEqual({ ...sent, tracks: 0 }, { ...JSON.parse(JSON.stringify(game)), tracks: 0 });
});
