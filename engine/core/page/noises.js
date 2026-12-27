// Tools for making sounds from numbers on the phone, and the sounds that every game has: its buttons and stars.

import { random } from './gl.js';

/** Numbers a second. */
export const RATE = 22050;
export const TAU = Math.PI * 2;

/** Fills a sound: `at` gets the time in seconds, how far along it is (0 to 1), and noise. */
export function make(seconds, at, seed = 1) {
  const out = new Float32Array(Math.round(seconds * RATE));
  const rnd = random(seed);
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    out[i] = at(t, i / out.length, rnd() * 2 - 1);
  }
  // No clicks at the ends.
  const edge = Math.min(60, out.length >> 2);
  for (let i = 0; i < edge; i++) { out[i] *= i / edge; out[out.length - 1 - i] *= i / edge; }
  return out;
}

/** A low-pass filter that remembers, for noise. `sharp` from 0 (dull) to 1. */
export const dull = () => { let y = 0; return (x, sharp) => (y += (x - y) * sharp); };
export const fall = (t, speed) => Math.exp(-t * speed);
export const bell = (t, f, speed) => (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * f * 2.01 * t) * fall(t, speed) + 0.15 * Math.sin(TAU * f * 3.02 * t) * fall(t, speed * 2)) * fall(t, speed);
export const square = (t, f) => Math.tanh(Math.sin(TAU * f * t) * 4);

/** Makes the end of a sound run into its start, over `edge` numbers, for a loop. */
export function seamless(out, edge) {
  const size = out.length - edge;
  for (let i = 0; i < edge; i++) out[i] = out[i] * (i / edge) + out[size + i] * (1 - i / edge);
  return out.slice(0, size);
}

/** name: a function that makes the sound. They are made one at a time, between frames. */
export const NOISES = {
  click: () => make(0.06, (t, k, n) => (Math.sin(TAU * 1500 * t) * 0.5 + n * 0.25) * fall(t, 70)),
  pick: () => make(0.14, (t) => square(t, t < 0.05 ? 520 : 780) * 0.3 * fall(t, 22)),
  back: () => make(0.14, (t) => square(t, t < 0.05 ? 640 : 430) * 0.26 * fall(t, 22)),
  go2: () => make(0.6, (t, k, n) => (square(t, 392) + square(t, 494) + square(t, 587)) * 0.17 * fall(t, 5) + n * 0.2 * fall(t, 14)),
  star: () => make(0.9, (t) => bell(t, 1175, 4) * 0.32 + (t > 0.08 ? bell(t - 0.08, 1760, 5) * 0.26 : 0)),
  up: () => make(0.22, (t, k) => Math.sin(TAU * (520 + 420 * k) * t) * 0.3 * (1 - k)),
  down: () => make(0.24, (t, k) => Math.sin(TAU * (420 - 170 * k) * t) * 0.3 * (1 - k)),
};

/** Plain noise that can run for ever: wind, fire, rain, a crowd far away. */
export const hiss = () => { const rnd = random(3); return seamless(Float32Array.from({ length: RATE * 1.6 }, () => rnd() * 2 - 1), 400); };
