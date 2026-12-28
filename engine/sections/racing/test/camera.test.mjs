// What the eye behind the car sees at every setting of `feel` and of the Tune card, over whole races.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feelOf } from '../../../core/ui/tune.mjs';
import { placeScreen } from '../../../core/kit/screens.mjs';
import { Chase } from '../page/chase.js';
import { Racers } from '../page/racers.js';
import { buildersOf } from '../kit/screens.mjs';
import { drive } from '../rules/drivers.mjs';
import { createRace, stepRace } from '../rules/sim.mjs';
import { game } from './sample.mjs';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Where a point is seen, from 0 to 1 each way. */
function seenAt(camera, point, aspect) {
  const to = point.map((v, i) => v - camera.eye[i]);
  const ahead = dot(to, camera.forward);
  return [0.5 + dot(to, camera.right) / ahead / camera.wide / aspect / 2, 0.5 - dot(to, camera.up) / ahead / camera.wide / 2];
}

/** Drives a race and tells `look` of every tenth step. */
function watch(index, feel, tall, look) {
  const race = createRace(game, index, { seed: 5, car: 0 });
  const racers = new Racers(9);
  const camera = new Chase();
  camera.feel = { ...feelOf(feel), shake: 0 };
  racers.enter(race, game);
  camera.jump(racers.shown[0]);
  for (let k = 0; k < 3000; k++) {
    stepRace(race, drive(race, 0, 'hurried'));
    racers.note(race);
    racers.blend(race, 1, 1 / 60, camera.eye, 1, 0);
    const [me] = race.cars;
    if (me.finishedAt || race.phase === 'countdown') continue;
    camera.follow(racers.shown[0], { speed: Math.min(1.3, me.speed / me.top), nitro: me.burst ? 0.45 + me.burst * 0.185 : 0, slide: me.slide, air: me.air, sweep: 0, crashed: me.crashed > 0 }, 1 / 60, tall, false);
    if (k % 10 === 0) look(race, me, camera, racers.shown[0]);
  }
}

test('the car stays in the middle of the picture, and the eye on the road, at every setting', () => {
  for (const camera_distance of [0, 0.5, 1]) for (const camera_lag of [0, 0.5, 1]) for (const [w, h] of [[800, 360], [360, 800]]) {
    for (let index = 0; index < game.races.length; index += 3) {
      watch(index, { camera_distance, camera_lag }, h > w, (race, me, camera, view) => {
        const label = `race ${index} ${camera_distance} ${camera_lag} ${w}x${h} at ${Math.round(me.s)}`;
        const [x] = seenAt(camera, view.pos, w / h);
        assert.ok(x > 0.2 && x < 0.8, `${label}: ${x}`);
        if (me.crashed || me.air || me.fork >= 0 || Math.min(...view.free) < 0.8) return; // the last: in the mouth of a shortcut
        // Behind no wall: beside the piece of road that is nearest to it.
        const { track } = race;
        let best = [Infinity];
        for (let i = 0; i < track.count; i++) {
          const to = [0, 1, 2].map((a) => camera.eye[a] - track.pos[i * 3 + a]);
          const far = dot(to, to);
          if (far < best[0]) best = [far, i, to];
        }
        const [, i, to] = best;
        const aside = Math.abs(dot(to, [0, 1, 2].map((a) => track.right[i * 3 + a])));
        assert.ok(aside < track.width[i] / 2, `${label}: ${aside.toFixed(1)} from the middle of a road ${track.width[i]} wide`);
      });
    }
  }
});

test('close to the car it grows upwards: at the bottom it covers no more of the speed than at the usual distance', () => {
  const near = { ...game, feel: { ...game.feel, camera_distance: 0 } };
  const [w, h] = [800, 360];
  const [, top] = placeScreen(near, 'playing', buildersOf(near).playing, [w, h]).placed.parts.find(({ name }) => name === 'speed').box;
  const edges = (camera_distance) => {
    const low = [];
    watch(0, { camera_distance }, false, (race, me, camera, view) => {
      if (me.crashed || me.air) return;
      const back = view.pos.map((v, i) => v - view.baseForward[i] * 2.2 + view.baseUp[i] * 0.25);
      low.push(seenAt(camera, back, w / h)[1] * h);
    });
    low.sort((x, y) => x - y);
    return [0.5, 0.95].map((part) => Math.round(low[Math.floor(low.length * part)]));
  };
  const [close, usual] = [edges(0), edges(0.5)];
  assert.ok(close[0] < top - 5, `${close} against ${top}`);
  close.forEach((edge, i) => assert.ok(edge <= usual[i] + 2, `${close} against ${usual}`));
});

test('the screen keeps the place of a car clear, and a vehicle of any size stays within it', () => {
  const road = { forward: [0, 0, -1], up: [0, 1, 0], right: [1, 0, 0] };
  // How far it reaches to a side and up, in parts of the screen, at the usual distance.
  const reach = ([wide, long, tall], w, h) => {
    const view = { pos: [0, 0, 0], travel: road.forward, road, box: { wide, long, tall } };
    const camera = new Chase();
    camera.aspect = w / h;
    camera.jump(view);
    for (let i = 0; i < 80; i++) camera.follow(view, { speed: 0.6, nitro: 0, slide: 0, sweep: 0 }, 0.1, h > w, false);
    const seen = [-1, 1].flatMap((x) => [0, 1].flatMap((y) => [-1, 1].map((z) => seenAt(camera, [(x * wide) / 2, y * tall, (z * long) / 2], w / h))));
    return [Math.max(...seen.map(([x]) => x)) - 0.5, 1 - Math.min(...seen.map(([, y]) => y))];
  };
  for (const [w, h] of [[800, 360], [360, 800]]) {
    const car = reach([2, 4.4, 1.3], w, h);
    for (const size of [[0.6, 1.8, 1.7], [0.7, 1.4, 0.5], [2.5, 12, 4], [1, 1, 4], [2, 12, 1], [2.5, 5, 2.6]]) reach(size, w, h).forEach((far, i) => assert.ok(far < car[i] + 0.045, `${size} on ${w}x${h}: ${far} against ${car[i]}`));
  }
});

test('a vehicle of any size is seen whole from behind, at the start and in the garage, and is not lost in the picture', () => {
  const road = { forward: [0, 0, -1], up: [0, 1, 0], right: [1, 0, 0] };
  // A car, a bicycle with its rider, a sled, a lorry, a thing as tall as the language allows, and a long flat one.
  for (const [wide, long, tall] of [[2, 4.4, 1.3], [0.6, 1.8, 1.7], [0.7, 1.4, 0.5], [2.5, 12, 4], [1, 1, 4], [2, 12, 1]]) for (const [w, h] of [[800, 360], [360, 800]]) {
    const view = { pos: [0, 0, 0], travel: road.forward, road, baseForward: road.forward, baseUp: road.up, box: { wide, long, tall } };
    const camera = new Chase();
    camera.aspect = w / h;
    camera.jump(view);
    const ways = {
      behind: () => camera.follow(view, { speed: 0.6, nitro: 0, slide: 0, sweep: 0 }, 0.1, h > w, false),
      start: () => camera.follow(view, { speed: 0, nitro: 0, slide: 0, sweep: 2.62, standing: true }, 0.1, h > w, false),
      garage: () => camera.circle(view, Math.PI / 2, h > w ? 7 : 7.4, h > w ? 2 : 1.35, h > w ? 0.86 : 0.36, 0.1),
    };
    for (const [way, stand] of Object.entries(ways)) {
      for (let i = 0; i < 60; i++) stand();
      const seen = [-1, 1].flatMap((x) => [0, 1].flatMap((y) => [-1, 1].map((z) => seenAt(camera, [(x * wide) / 2, y * tall, (z * long) / 2], w / h))));
      const label = `${way} ${wide} x ${long} x ${tall} on ${w}x${h}`;
      const [across, down] = [0, 1].map((k) => [Math.min(...seen.map((at) => at[k])), Math.max(...seen.map((at) => at[k]))]);
      assert.ok(across[0] > 0 && across[1] < 1 && down[0] > 0 && down[1] < 1, `${label}: ${across} ${down}`);
      assert.ok(Math.max((across[1] - across[0]) * w, (down[1] - down[0]) * h) > 60, `${label}: small`);
    }
  }
});
