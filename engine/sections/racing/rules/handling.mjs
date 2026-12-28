// How a car answers the wheel and a ramp: the feel of every racing game made here. The race, the drivers and the
// checks of a road all use this file.
import { clamp } from '../../../core/maths.mjs';

export const DT = 1 / 60;
/** The dial shows metres a second times this. An arcade scale: 310 on the dial is 56 real metres each second. */
export const KMH = 5.5;
export const GRAVITY = 24;

/** Steps before the start. */
export const COUNTDOWN = 180;
/*! [rule:start */
/** Seconds since the last of the three numbers was counted. */
export const sinceLast = ({ steps }) => (steps - COUNTDOWN) * DT + 1;
/*! ]rule:start */

/** How fast a ramp throws a car upwards. */
export const riseFrom = (speed, height, run) => speed * 1.7 * height / run * 0.82;
/** Seconds until a car thrown up at `rise` from `height` is down on the road again. */
export const airTime = (rise, height) => (rise + Math.sqrt(rise * rise + 2 * GRAVITY * height)) / GRAVITY;

export const STEER_SPEED = 13;
export const FOLLOW = 0.3; // the share of a bend that the car follows by itself
const STRAIGHTEN = 2.6; // how fast it lines up with the road when nobody steers
const FULL_STEER = 1.35; // full steering asks for a little more than the tyres hold
const SLOW_TURN = 1.3; // radians a second at walking speed

/** In a drift the car keeps with this share of the bend by itself, leans in a little more, and the wheel does the rest. */
export const DRIFT_KEEPS = 0.85;
export const DRIFT_LEAN = 0.1;
export const DRIFT_STEER = 0.27;

/** The fastest that a drifting car can turn, in radians a second. */
export const driftRate = (car) => Math.min(SLOW_TURN * 1.4, car.driftHold / Math.max(car.speed, 1)) * car.ride.steer;

/**
 * Turns the car. `helped` is the bend that it follows by itself and `ahead` the angle that it straightens to.
 * Gives how hard the tyres work: above 0.8 they start to give way.
 */
export function turn(car, curve, helped, ahead) {
  const { speed } = car;
  const loose = 1 - Math.abs(car.steer);
  if (car.air) {
    // In the air the car mostly keeps with the road, so that a jump never ends in a wall by surprise.
    car.yaw += (car.steer * 0.25 - car.yaw * 1.2 - curve * speed * 0.15) * DT;
    car.slide += (0 - car.slide) * 3 * DT;
    return 0;
  }
  const hold = car.hold * (1 + Math.max(0, car.lean * (curve > 0 ? 1 : -1)) * 0.8);
  // The tyres give way little by little: twice the steering is not twice the turn.
  const asked = Math.abs(car.steer) * FULL_STEER;
  const given = asked * (1 - 0.148 * asked * asked);
  const rate = Math.min(SLOW_TURN, hold / Math.max(speed, 1)) * car.ride.steer;
  let turning = (car.steer < 0 ? -1 : 1) * given * rate;
  let slide = car.steer * 0.07 * asked;
  if (car.driftMix > 0 && car.drift !== 0) {
    const into = car.steer * car.drift;
    const most = driftRate(car);
    // The slide keeps with the bend by itself; the wheel makes it tighter or wider.
    const bend = clamp(curve * speed * (1 - FOLLOW) * car.drift, 0, most);
    const sliding = car.drift * Math.min(most, bend * DRIFT_KEEPS + most * (DRIFT_LEAN + DRIFT_STEER * into));
    turning += (sliding - turning) * car.driftMix;
    slide += (car.drift * (0.42 + 0.2 * into) - slide) * car.driftMix;
  } else turning -= (car.yaw - ahead) * STRAIGHTEN * loose * loose;
  car.yaw += (turning + helped * speed * FOLLOW - curve * speed) * DT;
  car.yaw = clamp(car.yaw, -1.2, 1.2);
  car.slide += (slide - car.slide) * 7 * DT;
  return car.drift ? 0 : asked;
}
