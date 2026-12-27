// How built models move: gaits that keep their step when the speed changes, jumps, landings and feet that hold the ground.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildModel } from '../models/build.mjs';
import { Mover, movementsOf, slideHeight, speedOf } from '../models/move.mjs';
import { rigKind } from '../models/registry.mjs';
import { compile, models } from './models/sample.mjs';

const { Runner, Dog } = models;
const built = new Map([Runner, Dog].map((m) => [m, buildModel(m, 1)]));
/** Where the point [x, y, z] of the model at rest is now, moved by joint `j`. */
const carried = (joints, j, [x, y, z]) => [0, 1, 2].map((k) => joints[j * 12 + k * 4] * x + joints[j * 12 + k * 4 + 1] * y + joints[j * 12 + k * 4 + 2] * z + joints[j * 12 + k * 4 + 3]);
/** The joint of every foot and the place of its ankle at rest. */
const feetOf = (rig) => rig.names.map((name, j) => [name, j]).filter(([name]) => /^(foot|paw)_/.test(name) || /_foot(_|$)/.test(name)).map(([, j]) => [j, [...rig.rest.slice(j * 3, j * 3 + 3)]]);

/** Runs for `before` seconds, then goes from one speed to the other in ten: how often each foot came round, and its longest way in a frame. */
function change(model, move, before, from, to) {
  const { rig } = built.get(model); const mover = new Mover(rig); const feet = feetOf(rig); const DT = 1 / 60;
  assert.ok(feet.length === (model === Dog ? 4 : 2), `${feet.length} feet`);
  mover.play(move, { fade: 0, speed: from }); for (let i = 0; i < before * 60; i++) mover.step(DT);
  const last = feet.map(([j, p]) => carried(mover.joints, j, p)); const rounds = feet.map(() => 0); let most = 0;
  for (let i = 1; i <= 600; i++) {
    mover.play(move, { speed: from + (to - from) * (i / 600) }); mover.step(DT);
    feet.forEach(([j, p], n) => {
      const now = carried(mover.joints, j, p); const middle = p[2];
      if (last[n][2] < middle && now[2] >= middle) rounds[n]++;
      most = Math.max(most, Math.hypot(...now.map((v, k) => v - last[n][k]))); last[n] = now;
    });
  }
  return { rounds, most };
}

test('speeding up and slowing down never makes a foot jump or a step get lost, however long the run', () => {
  for (const [model, move, slow, fast] of [[Runner, 'run', 8, 9], [Runner, 'run', 2, 6], [Dog, 'run', 6, 9], [Dog, 'run', 2, 7]]) {
    const steady = [slow, fast].map((v) => change(model, move, 0, v, v));
    const [few, many] = [Math.min(...steady[0].rounds, ...steady[1].rounds) - 1, Math.max(...steady[0].rounds, ...steady[1].rounds) + 1];
    const step = Math.max(...steady.map((s) => s.most)) * 1.25;
    for (const before of [0, 60, 180]) for (const [from, to] of [[slow, fast], [fast, slow]]) {
      const { rounds, most } = change(model, move, before, from, to); const what = `${model.name} from ${from} to ${to} m/s after ${before} s`;
      assert.ok(rounds.every((n) => n >= few && n <= many), `${what}: ${rounds} rounds, not ${few} to ${many}`);
      assert.ok(most < step, `${what}: a foot goes ${most.toFixed(2)} m in one frame, not ${step.toFixed(2)}`);
    }
  }
});

/** The highest speed of any foot, in metres a second and in very short steps so that a jump shows, while a rig goes from one movement and speed to another, begun at `at` seconds. */
function hurry(model, [from, slow], [to, fast], at) {
  const { rig } = built.get(model); const mover = new Mover(rig); const feet = feetOf(rig); const DT = 1 / 1000; let most = 0;
  mover.play(from, { fade: 0, speed: slow }); mover.step(at); assert.ok(mover.play(to, fast === undefined ? {} : { speed: fast }), to);
  let last = feet.map(([j, p]) => carried(mover.joints, j, p));
  for (let i = 0; i < 400; i++) {
    if (mover.done) mover.play('run');
    mover.step(DT); const now = feet.map(([j, p]) => carried(mover.joints, j, p));
    now.forEach((p, n) => { most = Math.max(most, Math.hypot(...p.map((v, k) => v - last[n][k])) / DT); }); last = now;
  }
  return most;
}
test('no foot jumps when one gait goes over into another at a different speed, or when the speed changes at once', () => {
  const changes = [[['run', 9], ['walk', 1.5]], [['walk', 1.5], ['run', 9]], [['run', 9], ['land_run', undefined]], [['run', 9], ['land_run', 5]], [['run', 9], ['run', 4]], [['run', 4], ['run', 9]]];
  for (const [model, all] of [[Runner, [...changes, [['run', 9], ['stumble', undefined]], [['run', 9], ['stumble', 5]]]], [Dog, changes]]) {
    const most = Math.max(...[1, 1.1, 1.2, 1.3].map((t) => hurry(model, ['run', 9], ['run', 9], t))) * 1.35;
    for (const [from, to] of all) for (let i = 0; i < 12; i++) {
      const far = hurry(model, from, to, 1 + i * 0.05);
      assert.ok(far < most, `${model.name} ${from.join(' ')} > ${to.join(' ')}: a foot goes at ${far.toFixed(1)} m/s, not ${most.toFixed(1)}`);
    }
  }
});

test('a movement played without a speed keeps the speed there is, through a jump and a slide too', () => {
  for (const model of [Runner, Dog]) {
    const { rig } = built.get(model); const mover = new Mover(rig); const steps = (n) => { for (let i = 0; i < n; i++) mover.step(1 / 60); };
    mover.play('run'); assert.equal(mover.speed, speedOf(rig, 'run')); mover.play('run', { speed: 9 }); steps(30);
    for (const name of ['land_run', 'run', 'jump', 'land_run', 'slide', 'run']) { mover.play(name); assert.equal(mover.speed, 9, `${model.name} ${name}`); steps(20); }
    mover.play('idle'); steps(20); mover.play('run'); assert.equal(mover.speed, speedOf(rig, 'run'), 'from standing it is the speed of the movement');
  }
});

test('a gait asked for by name from another gait goes at its own speed; only what ends in between hands the speed on', () => {
  for (const [model, slow] of [[Runner, 'walk'], [Dog, 'trot']]) {
    const { rig } = built.get(model); const mover = new Mover(rig); const steps = (n) => { for (let i = 0; i < n; i++) mover.step(1 / 60); };
    mover.play('run', { speed: 9 }); steps(30); mover.play(slow); assert.equal(mover.speed, speedOf(rig, slow)); steps(30);
    mover.play('run'); assert.equal(mover.speed, speedOf(rig, 'run'));
    // Through a jump too: the run comes back as it was, another gait as it is by itself.
    mover.play('run', { speed: 9 }); steps(30); mover.play('jump'); steps(10); assert.equal(mover.speed, 9); mover.play('run'); assert.equal(mover.speed, 9);
    steps(30); mover.play('jump'); steps(10); mover.play(slow); assert.equal(mover.speed, speedOf(rig, slow));
    mover.play('run', { speed: 7 }); assert.equal(mover.speed, 7, 'a speed that is given counts');
  }
});

test('a slide of any length keeps under the height that is promised, right after a run', () => {
  for (const model of [Runner, Dog]) {
    const made = built.get(model); const { rig, mesh } = made; const mover = new Mover(rig); const said = slideHeight(made);
    const { low } = movementsOf(rig).find((m) => m.name === 'slide');
    for (const long of [0.25, 0.35, 0.5, 0.8, 1.4]) for (const fade of [undefined, 0.4]) for (let i = 0; i <= 6; i++) {
      mover.play('run', { fade: 0, speed: 9 }); mover.step(1); mover.play('slide', { again: true, long, fade }); mover.step((low.from + (low.to - low.from) * (i / 6)) * long);
      const top = topOf(mesh, mover); assert.ok(top < said + 0.01, `${model.name}, ${long} s, at ${i}: ${top.toFixed(3)} m, said is ${said.toFixed(3)} m`);
    }
  }
});

/** The height of a point over the ground. */
const heightOf = (mover, name) => { const out = new Float32Array(12); assert.ok(mover.point(name, out), name); return out[10]; };

test('a running landing gives a little and the steps go on: no foot slides and nobody crouches', () => {
  for (const model of [Runner, Dog]) {
    const { rig } = built.get(model); const DT = 1 / 120; const feet = feetOf(rig); const mover = new Mover(rig); const free = new Mover(rig);
    mover.play('jump', { fade: 0 }); mover.step(1); mover.play('land_run', { fade: 0 });
    const start = mover.phase; free.play('land_run', { fade: 0 }); assert.equal(free.phase, start); free.play('run', { fade: 0 });
    let low = Infinity; let usual = Infinity; let slip = 0;
    for (let i = 0; i < 60; i++) {
      if (mover.done) mover.play('run');
      mover.step(DT); free.step(DT); assert.ok(Math.abs(mover.phase - free.phase) < 1e-9, 'the feet keep their step');
      low = Math.min(low, heightOf(mover, 'head')); usual = Math.min(usual, heightOf(free, 'head'));
      const now = feet.map(([j, p]) => carried(mover.joints, j, p)); const run = feet.map(([j, p]) => carried(free.joints, j, p));
      now.forEach((p, n) => { slip = Math.max(slip, Math.abs(p[2] - run[n][2])); });
    }
    assert.ok(slip < 0.02, `${model.name}: a foot is ${slip} m from its step`);
    assert.ok(usual - low > 0.02 && usual - low < 0.16, `${model.name} goes down by ${usual - low}`);
  }
});

test('a jump fits the time in the air that the game gives it, and can leave the ground at once', () => {
  for (const model of [Runner, Dog]) {
    const { rig } = built.get(model); const jump = movementsOf(rig).find((m) => m.name === 'jump'); const feet = feetOf(rig);
    assert.ok(jump.lifts > 0 && jump.lifts < 0.4);
    const mover = new Mover(rig); mover.play('run', { fade: 0 }); mover.step(0.2);
    mover.play('jump', { from: jump.lifts, long: 0.6, fade: 0.06 });
    mover.step(0.1); const hind = model === Dog ? feet.filter(([j]) => /hind/.test(rig.names[j])) : feet;
    assert.ok(hind.every(([j, p]) => { const o = j * 12; return Math.abs(mover.joints[o]) > 0.2 && carried(mover.joints, j, p)[1] > p[1] * 0.9; }), `${model.name} is off the ground`);
    mover.step(0.45); assert.ok(!mover.done); mover.step(0.06); assert.ok(mover.done);
  }
});

test('a slide goes under a bar that stands in the way of a run', () => {
  for (const [model, share] of [[Runner, 0.66], [Dog, 0.85]]) {
    const { rig } = built.get(model); const mover = new Mover(rig); mover.play('run', { fade: 0 }); mover.step(0.1); const tall = heightOf(mover, model === Dog ? 'head' : 'crown');
    assert.ok(mover.play('slide', { long: 1 })); mover.step(0.5);
    assert.ok(heightOf(mover, model === Dog ? 'head' : 'crown') < tall * share, `${model.name}: ${heightOf(mover, model === Dog ? 'head' : 'crown')} of ${tall}`);
  }
});

/** The highest point of everything that is drawn: hair, hands, ears and tail too. */
function topOf({ positions, joints, weights }, mover) {
  let top = -Infinity; const m = mover.joints;
  for (let i = 0; i < positions.length / 3; i++) {
    let y = 0;
    for (let k = i * 4; k < i * 4 + 4; k++) { const o = joints[k] * 12 + 4; if (weights[k]) y += (weights[k] / 255) * (m[o] * positions[i * 3] + m[o + 1] * positions[i * 3 + 1] + m[o + 2] * positions[i * 3 + 2] + m[o + 3]); }
    top = Math.max(top, y);
  }
  return top;
}
test('the height that a slide is said to need holds for everything that is drawn, at any speed, big heads and long tails too', () => {
  const { BigHead, LongTail } = compile('model "BigHead" { base: person, head: 1.8 }\nmodel "LongTail" { base: dog, tail: 1.8 }').game;
  for (const [model, share] of [[Runner, 0.64], [Dog, 0.78], [BigHead, 0.7], [LongTail, 0.88]]) {
    const made = buildModel(model, 0); const { rig, mesh, high } = made; const mover = new Mover(rig); const { low, long } = movementsOf(rig).find((m) => m.name === 'slide');
    const said = slideHeight(made); let most = 0; assert.equal(movementsOf(rig).find((m) => m.name === 'run').low, null);
    assert.ok(low.to - low.from >= 0.45 && said < high[1] * share, `${model.name}: ${said} of ${high[1]}`);
    for (const speed of [4.6, 9, 12]) for (let i = 0; i <= 9; i++) {
      mover.play('run', { fade: 0, speed }); mover.step(1); mover.play('slide', { again: true }); mover.step((low.from + (low.to - low.from) * (i / 9)) * long);
      most = Math.max(most, topOf(mesh, mover));
    }
    assert.ok(Math.abs(most - said) < 0.01, `${model.name} reaches ${most.toFixed(3)} m, said is ${said.toFixed(3)} m`);
  }
  assert.equal(slideHeight({ rig: buildModel(Runner, 2).rig, mesh: { positions: [], joints: [], weights: [] } }), 0);
});

test('a slide goes straight into the stride: nobody stands up in between', () => {
  for (const model of [Runner, Dog]) for (const speed of [4.6, 9, 12]) {
    const { rig } = built.get(model); const mover = new Mover(rig); const free = new Mover(rig); const feet = feetOf(rig); const DT = 1 / 120;
    mover.play('run', { fade: 0, speed }); mover.step(0.5); mover.play('slide');
    let highest = 0; let usual = 0; while (!mover.done) { mover.step(DT); highest = Math.max(highest, mover.time > 0.45 ? heightOf(mover, 'head') : 0); }
    free.play('run', { fade: 0, speed }); free.phase = mover.phase; free.step(0);
    feet.forEach(([j, p]) => { const [a, b] = [mover, free].map((m) => carried(m.joints, j, p)); assert.ok(Math.hypot(...a.map((v, k) => v - b[k])) < 0.03, `${model.name} ${speed}: a foot is not in its stride`); });
    for (let i = 0; i < 120; i++) { free.step(DT); usual = Math.max(usual, heightOf(free, 'head')); }
    assert.ok(highest < usual + 0.03, `${model.name} ${speed}: up to ${highest}, running it is ${usual}`);
  }
});

test('a faster run shows: quicker steps, more lean, wider arms, but never the splits', () => {
  const { rig } = built.get(Runner); const N = 120;
  const at = (mover, name) => { const j = rig.names.indexOf(name); assert.ok(j >= 0, name); return carried(mover.joints, j, rig.rest.slice(j * 3, j * 3 + 3)); };
  const seen = [6, 8, 10, 12].map((speed) => {
    const mover = new Mover(rig); const rate = rigKind(rig).moves.run.rate(rig, speed); mover.play('run', { fade: 0, speed }); mover.step(0.5);
    let split = 0; let lean = 0; let arms = 0;
    for (let i = 0; i < N; i++) {
      mover.step(1 / rate / N);
      const [right, left] = ['right', 'left'].map((side) => { const hip = at(mover, `thigh_${side}`); const knee = at(mover, `knee_${side}`); return Math.atan2(knee[2] - hip[2], hip[1] - knee[1]); });
      split = Math.max(split, Math.abs(right - left) * (180 / Math.PI)); arms = Math.max(arms, Math.abs(at(mover, 'hand_right')[2] - at(mover, 'hand_left')[2]));
      const [head, hips] = [at(mover, 'head'), at(mover, 'hips')]; lean += (Math.atan2(head[2] - hips[2], head[1] - hips[1]) * (180 / Math.PI)) / N;
    }
    assert.ok(split < 120, `${speed} m/s: ${split.toFixed(0)} degrees between the thighs`);
    return { speed, rate, lean, arms };
  });
  for (let i = 1; i < seen.length; i++) {
    const [slow, fast] = [seen[i - 1], seen[i]]; const what = JSON.stringify([slow, fast]);
    assert.ok(fast.rate > slow.rate * 1.08 && fast.lean > slow.lean + 2 && fast.arms > slow.arms * 1.05, what);
  }
});

test('a person at an easy run is clearly in the air between two steps', () => {
  const { rig, mesh } = buildModel(Runner, 0); const mover = new Mover(rig); mover.play('run', { fade: 0 }); mover.step(0.5); let most = 0;
  const lowest = () => { let low = Infinity; const m = mover.joints;
    for (let i = 0; i < mesh.positions.length / 3; i++) if (mesh.weights[i * 4] > 250) { const o = mesh.joints[i * 4] * 12 + 4; low = Math.min(low, m[o] * mesh.positions[i * 3] + m[o + 1] * mesh.positions[i * 3 + 1] + m[o + 2] * mesh.positions[i * 3 + 2] + m[o + 3]); }
    return low; };
  for (let i = 0; i < 40; i++) { mover.step(1 / 60); most = Math.max(most, lowest()); }
  assert.ok(most > 0.14, `the soles are at most ${(most * 100).toFixed(1)} cm up`);
});

test('numbers that are none and names of nothing do not spoil a mover', () => {
  const { rig } = built.get(Runner); const mover = new Mover(rig);
  for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'flutter']) { assert.equal(mover.play(name), false, name); assert.equal(mover.has(name), false, name); }
  assert.equal(speedOf(rig, 'constructor'), 0);
  for (const name of ['constructor', 'toString', '__proto__']) assert.equal(mover.point(name, new Float32Array(12)), false, name);
  mover.play('run', { speed: NaN, fade: NaN, long: NaN, from: NaN }); mover.step(0.1); mover.step(NaN); mover.step(-1); mover.step(Infinity); mover.aim = NaN; mover.lookTurn = NaN; mover.step(0.1);
  assert.ok(mover.joints.every(Number.isFinite)); assert.ok(mover.phase >= 0 && mover.phase < 1);
});

/** How fast the lowest part of a foot goes over the ground while it is down, as a share of the speed of the body. */
function slide(model, name, asked) {
  const { mesh, rig } = buildModel(model, 0); const speed = asked ?? speedOf(rig, name);
  const feet = new Map(); // every sole, by the joint that carries it alone
  for (let i = 0; i < mesh.positions.length / 3; i++) {
    if (mesh.weights[i * 4] < 250 || mesh.positions[i * 3 + 1] > 0.012) continue;
    const j = mesh.joints[i * 4]; if (!feet.has(j)) feet.set(j, []);
    feet.get(j).push([mesh.positions[i * 3], mesh.positions[i * 3 + 1], mesh.positions[i * 3 + 2]]);
  }
  assert.ok(feet.size >= 2, `${name}: ${feet.size} feet`);
  const mover = new Mover(rig); mover.play(name, { fade: 0, speed }); mover.step(0);
  const DT = 1 / 240; let worst = 0; let deep = 0; let down = 0; const slips = [];
  for (let n = 0; n < 480; n++) {
    const before = Float32Array.from(mover.joints); mover.step(DT);
    for (const [j, points] of feet) {
      let low = Infinity; let at = null;
      for (const p of points) { const y = carried(mover.joints, j, p)[1]; if (y < low) { low = y; at = p; } }
      deep = Math.min(deep, low);
      const [was, now] = [carried(before, j, at), carried(mover.joints, j, at)];
      if (low > 0.004 || Math.abs(now[1] - was[1]) > 0.02 * speed * DT) continue;
      down++; slips.push(Math.abs((now[2] - was[2]) / DT + speed) / speed);
    }
  }
  slips.sort((a, b) => a - b); worst = slips[Math.floor(slips.length * 0.9)];
  return { worst, deep, down };
}
test('feet on the ground stay where they are, and do not sink into it', () => {
  for (const [model, name, speed] of [[Runner, 'walk'], [Runner, 'run'], [Runner, 'run', 9], [Runner, 'run', 12], [Dog, 'trot'], [Dog, 'run'], [Dog, 'run', 9], [Dog, 'run', 12]]) {
    const { worst, deep, down } = slide(model, name, speed);
    assert.ok(down > 40, `${model.base} ${name}: down ${down}`);
    assert.ok(worst < 0.08, `${model.base} ${name} slides by ${worst}`);
    assert.ok(deep > -0.035, `${model.base} ${name} sinks ${deep}`);
  }
});

test('a jump holds its last pose until the landing, and the change to another movement is smooth', () => {
  for (const model of [Runner, Dog]) {
    const { rig } = buildModel(model, 1); const mover = new Mover(rig); const spot = new Float32Array(12);
    const { long } = movementsOf(rig).find((m) => m.name === 'jump');
    mover.play('run', { fade: 0 }); mover.step(0.3); mover.play('jump'); mover.step(long); assert.ok(mover.done);
    const held = Float32Array.from(mover.joints); mover.step(1); mover.joints.forEach((v, i) => assert.ok(Math.abs(v - held[i]) < 0.02));
    mover.point('head', spot); let last = Array.from(spot.slice(9)); mover.play('land');
    for (let i = 0; i < 90; i++) {
      if (i === 40) mover.play('run');
      mover.step(1 / 60); mover.point('head', spot); const now = Array.from(spot.slice(9));
      assert.ok(Math.hypot(...now.map((v, k) => v - last[k])) < 0.12, `${model.base} leaps at ${i}`); last = now;
    }
  }
});

