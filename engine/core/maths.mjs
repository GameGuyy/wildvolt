// Numbers that come out the same in Node and in every browser. Math.sin and its kin may differ in the last digit
// between machines, and one digit is enough to make two races part. Only + - * / and Math.sqrt are exact everywhere.

export const PI = 3.141592653589793;
export const TURN = 2 * PI;
export const RADIANS = PI / 180;

export const clamp = (value, low, high) => (value < low ? low : value > high ? high : value);
export const mix = (a, b, t) => a + (b - a) * t;
/** 0 to 1 with a soft start and end. */
export const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Moves a value towards another by at most `most`. */
export const towards = (value, to, most) => (value < to ? Math.min(to, value + most) : Math.max(to, value - most));
/** The angle between -PI and PI. */
export const wrapAngle = (a) => a - TURN * Math.floor(a / TURN + 0.5);

export function sin(angle) {
  let x = wrapAngle(angle);
  if (x > PI / 2) x = PI - x;
  else if (x < -PI / 2) x = -PI - x;
  const q = x * x;
  return x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110 * (1 - q / 156 * (1 - q / 210)))))));
}
export const cos = (angle) => sin(angle + PI / 2);

function atan(x) {
  if (x < 0) return -atan(-x);
  if (x > 1) return PI / 2 - atan(1 / x);
  if (x > 0.42) return PI / 4 + atan((x - 1) / (x + 1));
  const q = x * x;
  let sum = 0;
  for (let n = 23; n >= 1; n -= 2) sum = 1 / n - q * sum;
  return x * sum;
}

/** The angle of the point (x, y), from -PI to PI. */
export function atan2(y, x) {
  if (x === 0 && y === 0) return 0;
  if (Math.abs(x) >= Math.abs(y)) return x > 0 ? atan(y / x) : y >= 0 ? atan(y / x) + PI : atan(y / x) - PI;
  return y > 0 ? PI / 2 - atan(x / y) : -PI / 2 - atan(x / y);
}

/** A source of random numbers from 0 to 1. The same seed always gives the same ones. */
export function randomFrom(seed) {
  // A typed cell, so that counting on makes no new number objects in the middle of a race.
  const state = Uint32Array.of(seed ^ 0x9e3779b9);
  return () => {
    state[0] += 0x6d2b79f5;
    let t = Math.imul(state[0] ^ (state[0] >>> 15), state[0] | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
