// Turns the race's cars, which move in steps of 1/60 s, into what is drawn at
// any moment between two steps: smooth places, leaning bodies, lamps and smoke.

import { clamp, crossInto, ease, light, mix, normalise } from '../../../core/page/gl.js';
import { vivid } from './paint.js';
import { RIDE } from '../rules/ride.mjs';
import { frameAt, newFrame } from '../rules/track.mjs';

const STEP = 1 / 60;
/** All that can be in one race, and one more. */
export const MOST_CARS = 9;
/** Metres from the middle of a vehicle to its corners. */
const reach = ({ box }) => box.long / 2 + 0.4;

const makeView = () => ({
  shown: true, away: false, car: 0, box: RIDE, s: 0, roof: false, far: 0, paint: null, road: newFrame(),
  finish: [0, 0], flame: null, smokes: null, // what the player chose: matt or chrome paint, and colours
  free: null, // metres of road left and right of the car, unless it flies
  pos: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, -1],
  baseRight: [1, 0, 0], baseUp: [0, 1, 0], baseForward: [0, 0, -1],
  travel: [0, 0, -1], velocity: [0, 0, 0],
  spin: 0, steer: 0, drop: 0, blur: 0, brake: 0, lamps: 0, nitro: 0, flash: 0,
  roll: 0, pitch: 0, speed: 0, was: new Array(12).fill(0), wasNear: false, smoke: 0,
});

// For a second car of the same kind.
const OTHER_PAINTS = ['#f2f2f0', '#1f7ae0', '#f5b81f', '#18a56b', '#7a3cd6', '#23262e', '#ff6a1f', '#19b7c4'].map((c) => vivid(light(c)));

/** Whether a place on a road, or on a way of its own beside it, lies in a tunnel. */
const roofAt = (road, s) => road.scenery.some(({ kind, from, to }) => kind === 'tunnel' && s > from && s < to);

export class Racers {
  /** `carsOf` finds a car's place in the game's list. */
  constructor(most) {
    this.views = Array.from({ length: most }, makeView);
    this.shown = []; // the views in use
    this.before = new Float32Array(most * 9);
    this.now = new Float32Array(most * 9);
  }

  /** `own`: how the player's car looks in a game with rewards, see `look` in rewards.js. */
  enter(race, game, own = null) {
    this.shown = this.views.slice(0, race.cars.length);
    let spare = 0;
    race.cars.forEach((car, i) => {
      const view = this.views[i];
      view.car = game.cars.indexOf(car.car);
      view.box = car.ride;
      view.paint = race.cars.findIndex((other) => other.car === car.car) < i ? otherPaint(car.car, spare++) : null;
      // In a game with rewards a rival is known by the own colour.
      if (own && i && car.who !== undefined) view.paint = vivid(light(game.rivals[car.who].colour));
      if (own && !i) Object.assign(view, own);
      view.spin = 0; view.nitro = 0; view.flash = 0; view.roll = 0; view.pitch = 0; view.wasNear = false; view.speed = 0; view.drop = 0; view.away = false;
      for (let a = 0; a < 3; a++) view.travel[a] = car.forward[a];
    });
    this.note(race);
    this.before.set(this.now);
  }

  /** Remembers where the cars are. Call after every step. */
  note(race) {
    this.before.set(this.now);
    for (let i = 0; i < race.cars.length; i++) {
      const { pos, forward, up } = race.cars[i];
      const n = i * 9;
      for (let a = 0; a < 3; a++) {
        this.now[n + a] = pos[a]; this.now[n + 3 + a] = forward[a]; this.now[n + 6 + a] = up[a];
      }
    }
  }

  /** `part` is how far the moment lies between the last two steps. */
  blend(race, part, dt, eye, tile, lamps) {
    const { before: a, now: b } = this;
    for (let i = 0; i < race.cars.length; i++) {
      const car = race.cars[i];
      const view = this.views[i];
      const n = i * 9;
      let moved = 0;
      for (let k = 0; k < 3; k++) {
        const step = b[n + k] - a[n + k];
        moved += step * step;
        view.pos[k] = a[n + k] + step * part;
        view.baseForward[k] = mix(a[n + 3 + k], b[n + 3 + k], part);
        view.baseUp[k] = mix(a[n + 6 + k], b[n + 6 + k], part);
        view.velocity[k] = step / STEP;
      }
      moved = Math.sqrt(moved);
      if (moved > 5) { // put back on the road: do not slide there
        for (let k = 0; k < 3; k++) { view.pos[k] = b[n + k]; view.velocity[k] = 0; }
        view.wasNear = false;
      } else if (moved > 0.05) {
        for (let k = 0; k < 3; k++) view.travel[k] = (b[n + k] - a[n + k]) / moved;
      }
      const { fork } = car;
      const road = fork < 0 ? race.track : race.track.forks[fork].path;
      const along = fork < 0 ? car.s : car.along;
      frameAt(road, along, car.x, view.road);
      view.free = car.air ? null : [view.road.width / 2 + car.x, view.road.width / 2 - car.x];
      if (!i) view.roof = roofAt(road, along); // rain and snow stay outside
      crossInto(view.baseRight, normalise(view.baseForward), view.baseUp);
      normalise(view.baseRight);
      crossInto(view.baseUp, view.baseRight, view.baseForward);

      // The body leans out of bends, squats under power and dips when braking.
      const pull = clamp((car.speed - view.speed) / Math.max(dt, 0.001) / 30, -1, 1);
      view.speed = car.speed;
      const rate = ease(8, dt);
      const lean = car.air || car.crashed ? 0 : clamp(-(car.steer * 0.55 + car.slide * 1.3), -1, 1) * clamp(car.speed / 30, 0, 1) * 0.062;
      view.roll += (lean - view.roll) * rate;
      view.pitch += ((car.burst ? 0.035 : 0) + pull * 0.03 - view.pitch) * ease(5, dt);
      const c = Math.cos(view.roll); const s = Math.sin(view.roll);
      for (let k = 0; k < 3; k++) {
        view.right[k] = view.baseRight[k] * c - view.baseUp[k] * s;
        view.up[k] = view.baseUp[k] * c + view.baseRight[k] * s;
        view.forward[k] = view.baseForward[k] + view.up[k] * view.pitch;
      }
      normalise(view.forward);
      crossInto(view.up, view.right, view.forward);

      view.s = car.s / tile;
      view.steer += (car.steer + car.slide * -0.9 - view.steer) * ease(14, dt);
      view.spin -= car.speed * dt;
      view.blur = clamp(car.speed / 26, 0, 1);
      view.drop += ((car.air ? 0.10 : 0) - view.drop) * ease(car.air ? 6 : 20, dt);
      view.brake += ((car.braking || car.drift ? 1 : 0) - view.brake) * ease(18, dt);
      view.nitro += ((car.burst || (car.pad > 0 ? 0.6 : 0)) / 3 - view.nitro) * ease(car.burst ? 14 : 6, dt);
      view.flash = Math.max(0, view.flash - dt * 3);
      view.lamps = lamps;
      const dx = view.pos[0] - eye[0]; const dy = view.pos[1] - eye[1]; const dz = view.pos[2] - eye[2];
      view.far = Math.sqrt(dx * dx + dy * dy + dz * dz);
      view.shown = !view.away && view.far < 900 && (i === 0 || view.far > view.box.long / 2 + 0.8); // not a car right before the eye
    }
  }

  /** Takes rivals away that stand between the eye and the player's car, until the next race. */
  makeWay(eye) {
    const [me, ...rivals] = this.shown;
    const far = Math.hypot(...me.pos.map((v, k) => v - eye[k]));
    for (const view of rivals) {
      const to = view.pos.map((v, k) => v - eye[k]);
      const along = to.reduce((sum, v, k) => sum + v * (me.pos[k] - eye[k]), 0) / far;
      const half = reach(view);
      if (along < -half || along > far) continue;
      const beside = Math.sqrt(Math.max(0, to.reduce((sum, v) => sum + v * v, 0) - along * along));
      if (beside < half + (reach(me) * Math.max(0, along)) / far) { view.away = true; view.shown = false; }
    }
  }
}

/** A paint for a twin, not too near its own. */
function otherPaint(car, n) {
  const own = vivid(light(car.paint));
  for (let i = 0; i < OTHER_PAINTS.length; i++) {
    const paint = OTHER_PAINTS[(n * 3 + i) % OTHER_PAINTS.length];
    if (Math.abs(paint[0] - own[0]) + Math.abs(paint[1] - own[1]) + Math.abs(paint[2] - own[2]) > 0.5) return paint;
  }
  return OTHER_PAINTS[0];
}

// ---- What cars leave behind: shade, light, marks, smoke, flames ----

const spare = [0, 0, 0];
const any = () => Math.random() - 0.5;
/** Where a vehicle touches the road: see `contacts` in garage.js. */
const touchAt = (out, view, { x, z }) => {
  for (let k = 0; k < 3; k++) out[k] = view.pos[k] + view.baseRight[k] * x + view.baseForward[k] * z + view.baseUp[k] * 0.035;
  return out;
};

/** The shade under a car standing or racing, and its lamps' light on the road. `item` is what the garage has of it. */
export function groundCar(effects, view, item, height, air) {
  if (!view.shown || view.far > 260 || height > 7) return;
  const thin = 1 - clamp(height / 7, 0, 1);
  const spread = 1 + height * 0.09;
  const flying = height > 0.05;
  const { road, box: { wide, long } } = view;
  const up = flying ? road.up : view.baseUp;
  effects.spot(0, view.pos, up, 0.05 - height, 0, flying ? road.right : view.baseRight, wide * 0.71 * spread, flying ? road.forward : view.baseForward, ((long * 2.85) / 4.4) * spread, 0, 0, 0, 0.86 * thin * thin, 0.52, 0.72);
  if (flying || !item.lamps) return;
  if (air.night > 0.3 && view.far < 170) {
    const k = air.night * 0.5 * thin;
    effects.spot(1, view.pos, up, 0.07 - height, long / 2 + 7.4, view.baseRight, 4.6, view.baseForward, 8.2, 0.62 * k, 0.66 * k, 0.72 * k, 0);
    effects.spot(0, view.pos, up, 0.07 - height, -long / 2 - 0.8, view.baseRight, 1.9, view.baseForward, 1.7, (0.35 + view.brake * 0.5) * k, 0.015 * k, 0.01 * k, 0);
  }
}

/** Marks, smoke, dust, sparks and flames of one racing car. */
export function trailCar(effects, view, car, { contacts, pipes }, state, dt) {
  const { time, dust, much } = state;
  if (view.away || view.far > 130) { view.wasNear = false; return; }
  const height = car.air ? car.air.height : 0;
  const sliding = car.drift !== 0 || (car.braking && car.speed > 14);
  const onRoad = height < 0.05 && !car.crashed;
  // A mark from each place that touches the road: the back wheels of a car.
  if (onRoad && sliding) {
    for (let k = 0; k < contacts.length; k++) {
      touchAt(spare, view, contacts[k]);
      const o = k * 3;
      const far = Math.abs(spare[0] - view.was[o]) + Math.abs(spare[2] - view.was[o + 2]);
      if (!view.wasNear || far > 8) { view.was[o] = spare[0]; view.was[o + 1] = spare[1]; view.was[o + 2] = spare[2]; continue; }
      if (far < 1.1) continue;
      from3[0] = view.was[o]; from3[1] = view.was[o + 1]; from3[2] = view.was[o + 2];
      effects.mark(from3, spare, view.baseRight, contacts[k].wide * 0.9, 0.62, time);
      view.was[o] = spare[0]; view.was[o + 1] = spare[1]; view.was[o + 2] = spare[2];
    }
    view.wasNear = true;
  } else view.wasNear = false;

  // Smoke in drifts, dust or spray at speed.
  const fast = clamp(car.speed / 50, 0, 1.3);
  const rate = onRoad && contacts.length ? (car.drift ? 34 : sliding ? 16 : dust ? 9 * fast * dust.much : 0) * much : 0;
  view.smoke += rate * dt;
  while (view.smoke > 1) {
    view.smoke -= 1;
    touchAt(spare, view, contacts[Math.floor(Math.random() * contacts.length)]);
    const drag = car.drift ? 0.30 : 0.45;
    const tone = sliding && (view.smokes || !(dust && dust.wet)) ? view.smokes ?? SMOKE : dust.tone;
    effects.puff(0, spare[0], spare[1] + 0.25, spare[2],
      view.velocity[0] * drag + any() * 2.8, 0.8 + Math.random(), view.velocity[2] * drag + any() * 2.8,
      0.3, sliding ? 1.9 : 1.5, sliding ? 0.8 : 0.6, tone[0], tone[1], tone[2], sliding ? 0.27 : 0.17);
  }
  // Flames grow with the strength of the nitro.
  if (view.nitro > 0.04 && view.far < 90) {
    const strong = car.burst === 3;
    const tone = view.flame ?? (strong ? VIOLET : BLUE);
    for (let p = 0; p < pipes.length; p++) {
      const pipe = pipes[p];
      for (let k = 0; k < 3; k++) spare[k] = view.pos[k] + view.right[k] * pipe[0] + view.up[k] * pipe[1] + view.forward[k] * pipe[2];
      const long = (0.7 + view.nitro * 2.6) * (0.75 + Math.random() * 0.5);
      effects.flame(spare[0], spare[1], spare[2], view.forward, long, 0.15 + view.nitro * 0.13, tone[0], tone[1], tone[2]);
      effects.flame(spare[0], spare[1], spare[2], view.forward, long * 0.45, 0.10 + view.nitro * 0.06, 1, 0.85, 0.75);
    }
  }
}
const from3 = [0, 0, 0];
const SMOKE = [0.78, 0.78, 0.80];
const BLUE = [0.10, 0.45, 1.0];
const VIOLET = [0.75, 0.22, 1.0];

/** Sparks flying from a place, away from the car's way. */
export function sparks(effects, view, side, count, power) {
  const { wide, long } = view.box;
  for (let i = 0; i < count; i++) {
    const back = 0.25 + Math.random() * 0.6;
    for (let k = 0; k < 3; k++) spare[k] = view.pos[k] + view.baseRight[k] * side * (wide / 2 + 0.02) + view.baseForward[k] * ((any() * long * 3.4) / 4.4);
    effects.puff(1, spare[0], spare[1] + 0.3 + Math.random() * 0.4, spare[2],
      view.velocity[0] * back - view.baseRight[0] * side * (2 + Math.random() * 5) + any() * 5,
      2 + Math.random() * 5 * power, view.velocity[2] * back - view.baseRight[2] * side * (2 + Math.random() * 5) + any() * 5,
      0.022, 0, 0.35 + Math.random() * 0.4, 1, 0.62, 0.22, 0);
  }
}

/** A burst of dust or smoke around a car, for landings and crashes. */
export function cloud(effects, view, count, tone, power) {
  const { wide, long } = view.box;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    effects.puff(0, view.pos[0] + Math.cos(a) * wide * 0.6, view.pos[1] + 0.3, view.pos[2] + (Math.sin(a) * long * 1.8) / 4.4,
      Math.cos(a) * 5 * power + view.velocity[0] * 0.5, 0.6 + Math.random(), Math.sin(a) * 5 * power + view.velocity[2] * 0.5,
      0.5, 2.6 * power, 0.9, tone[0], tone[1], tone[2], 0.34);
  }
}
