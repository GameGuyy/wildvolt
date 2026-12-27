// How the parts of objects move: wheels and blades that spin, doors that open, things that sway.
import { PI, RADIANS, sin } from '../src/maths.mjs';

/**
 * A moving part is { joint, by, axis, amount }. `by` is what drives it: 'roll' turns with the distance travelled over a
 * radius of `amount`; 'steer' turns by up to `amount` degrees; 'spin' goes round `amount` times a second; 'open' turns by
 * `amount` degrees, or slides `amount` metres when `slide` is set; 'sway' swings by `amount` degrees;
 * 'turn_always' is a spin that never rests, as the sails of a windmill have.
 */
const THING = ['roll', 'steer', 'spin', 'open', 'sway', 'x', 'y', 'z', 'tilt', 'turn', 'lean'];
const T = Object.fromEntries(THING.map((n, i) => [n, i]));
const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const NONE = [];
/** Turns the parts that move by themselves. `c` holds how far each thing that drives them has gone. */
function turnParts(pose, c) {
  const { rig } = pose; const deg = RADIANS;
  const moves = rig.moves ?? NONE;
  for (let n = 0; n < moves.length; n++) {
    const { joint, by, axis = 'y', amount = 1, slide = false, phase = 0 } = moves[n]; const [x, y, z] = AXES[axis];
    if (slide) { pose.turn(joint, 0, 0, 0); pose.shift(joint, x * amount * c[T.open], y * amount * c[T.open], z * amount * c[T.open]); continue; }
    const angle = by === 'roll' ? c[T.roll] / amount : by === 'spin' ? c[T.spin] * amount * 2 * PI : by === 'turn_always' ? c[T.sway] * amount * 2 * PI : by === 'sway' ? sin(c[T.sway] * 2 + phase) * amount * deg : c[T[by]] * amount * deg;
    pose.turnAbout(joint, x, y, z, angle);
  }
}
export function solveThing(pose, c) {
  const { rig, places: P } = pose; const deg = RADIANS;
  P[0] = c[T.x]; P[1] = c[T.y]; P[2] = c[T.z];
  pose.turnRoot(c[T.tilt] * deg, c[T.turn] * deg, c[T.lean] * deg);
  for (let i = 1; i < rig.count; i++) pose.turn(i, 0, 0, 0);
  turnParts(pose, c);
  pose.write();
}
const DRIVEN = new Float64Array(THING.length);
/** The same for parts added to people and creatures: `time` in seconds, `gone` in metres, `steer` and `open` from 0 to 1. */
export function turnOwnParts(pose, time, gone, steer, open) {
  const { rig } = pose; const { own } = rig;
  for (let i = own; i < rig.count; i++) pose.turn(i, 0, 0, 0);
  DRIVEN[T.sway] = time; DRIVEN[T.spin] = time; DRIVEN[T.roll] = gone; DRIVEN[T.steer] = steer; DRIVEN[T.open] = open;
  turnParts(pose, DRIVEN); pose.write(own);
}
const m = (play, long, more = {}) => ({ play, long, once: false, stays: false, arms: false, speed: 0, ...more });
const still = (c, r, t) => { c.fill(0); c[T.sway] = t; };
const drive = (c, r, t, { speed, travel, steer = 0 }) => { still(c, r, t); c[T.roll] = travel; c[T.spin] = t; c[T.steer] = steer; c[T.y] = sin(t * 23) * 0.0015 * Math.min(1, speed); };
export const THING_MOVES = {
  idle: m(still, 6), walk: m(drive, 1, { speed: 3 }), run: m(drive, 1, { speed: 14 }), spin: m((c, r, t) => { still(c, r, t); c[T.spin] = t; }, 1),
  fly: m((c, r, t, o) => { drive(c, r, t, o); c[T.y] = 1.5 + sin(t * 1.3) * 0.05; c[T.lean] = sin(t * 0.8) * 2; c[T.tilt] = Math.min(12, o.speed * 0.8); }, 1, { speed: 8 }),
  open: m((c, r, t) => { still(c, r, t); const k = Math.min(1, t / 0.7); c[T.open] = k * k * (3 - 2 * k); }, 0.7, { once: true, stays: true }),
  close: m((c, r, t) => { still(c, r, t); const k = 1 - Math.min(1, t / 0.7); c[T.open] = k * k * (3 - 2 * k); }, 0.7, { once: true, stays: true }),
  hit: m((c, r, t) => { still(c, r, t); const k = Math.min(1, t / 0.4); c[T.lean] = sin(k * 6 * PI) * 5 * (1 - k); }, 0.4, { once: true }),
  fall: m((c, r, t) => { still(c, r, t); const k = Math.min(1, t / 0.9); c[T.tilt] = 90 * k * k; }, 0.9, { once: true, stays: true }),
};
export { THING as THING_NAMES };
