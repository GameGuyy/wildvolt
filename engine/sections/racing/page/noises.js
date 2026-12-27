// Every short sound and engine loop, made from numbers on the phone.

import { random } from '../../../core/page/gl.js';

export const RATE = 22050;
const TAU = Math.PI * 2;

/** Fills a sound: `at` gets the time in seconds, how far along it is (0 to 1), and noise. */
function make(seconds, at, seed = 1) {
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
const dull = () => { let y = 0; return (x, sharp) => (y += (x - y) * sharp); };
const fall = (t, speed) => Math.exp(-t * speed);
const bell = (t, f, speed) => (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * f * 2.01 * t) * fall(t, speed) + 0.15 * Math.sin(TAU * f * 3.02 * t) * fall(t, speed * 2)) * fall(t, speed);
const square = (t, f) => Math.tanh(Math.sin(TAU * f * t) * 4);

/** name: a function that makes the sound. They are made one at a time, between frames. */
export const NOISES = {
  click: () => make(0.06, (t, k, n) => (Math.sin(TAU * 1500 * t) * 0.5 + n * 0.25) * fall(t, 70)),
  pick: () => make(0.14, (t) => square(t, t < 0.05 ? 520 : 780) * 0.3 * fall(t, 22)),
  back: () => make(0.14, (t) => square(t, t < 0.05 ? 640 : 430) * 0.26 * fall(t, 22)),
  go2: () => make(0.6, (t, k, n) => (square(t, 392) + square(t, 494) + square(t, 587)) * 0.17 * fall(t, 5) + n * 0.2 * fall(t, 14)),
  count: () => make(0.34, (t) => (square(t, 440) * 0.4 + Math.sin(TAU * 220 * t) * 0.35) * fall(t, 9)),
  go: () => make(0.9, (t) => (square(t, 880) * 0.32 + square(t, 1318) * 0.16 + Math.sin(TAU * 440 * t) * 0.3) * fall(t, 4)),
  hit: () => { const f = dull(); return make(0.42, (t, k, n) => Math.sin(TAU * (120 - 130 * k) * t) * 0.75 * fall(t, 13) + f(n, 0.42) * 1.0 * fall(t, 17)); },
  wall: () => { const f = dull(); return make(0.5, (t, k, n) => f(n, 0.7) * 0.65 * fall(t, 9) * (0.6 + 0.4 * Math.sin(TAU * 43 * t)) + Math.sin(TAU * 310 * t + n * 0.4) * 0.16 * fall(t, 10)); },
  land: () => { const f = dull(); return make(0.45, (t, k, n) => Math.sin(TAU * (88 - 70 * k) * t) * 0.95 * fall(t, 10) + f(n, 0.2) * 0.9 * fall(t, 22)); },
  crash: () => {
    const f = dull();
    const pieces = [[0.05, 1900], [0.12, 2600], [0.2, 1500], [0.31, 3100], [0.42, 2200], [0.6, 2800]];
    return make(1.4, (t, k, n) => {
      let y = Math.sin(TAU * (72 - 30 * k) * t) * 0.85 * fall(t, 5) + f(n, 0.5) * 1.15 * fall(t, 5.5);
      for (const [from, pitch] of pieces) if (t > from) y += Math.sin(TAU * pitch * (t - from)) * 0.13 * fall(t - from, 22);
      return Math.tanh(y * 1.2) * 0.9;
    });
  },
  knockout: () => {
    const f = dull();
    return make(1.2, (t, k, n) => Math.tanh((Math.sin(TAU * (64 - 26 * k) * t) * 1.3 * fall(t, 3.5) + f(n, 0.36) * 1.5 * fall(t, 7)
      + (square(t, 233) + square(t, 349)) * 0.17 * fall(t, 4)) * 1.3) * 0.85);
  },
  near: () => { const f = dull(); return make(0.5, (t, k, n) => f(n, 0.12 + 0.5 * Math.sin(Math.PI * k)) * 0.95 * Math.sin(Math.PI * k) ** 2); },
  jump: () => { const f = dull(); return make(0.7, (t, k, n) => f(n, 0.08 + 0.3 * k) * 0.8 * Math.sin(Math.PI * k) + Math.sin(TAU * (180 + 260 * k) * t) * 0.14 * Math.sin(Math.PI * k)); },
  nitro: () => { const f = dull(); return make(0.9, (t, k, n) => f(n, 0.65 - 0.4 * k) * 1.0 * fall(t, 3.2) + Math.sin(TAU * (90 + 130 * k) * t) * 0.35 * fall(t, 4)); },
  perfect: () => { const f = dull(); return make(1.2, (t, k, n) => f(n, 0.7 - 0.5 * k) * 0.7 * fall(t, 3) + (bell(t, 1046, 4) + (t > 0.06 ? bell(t - 0.06, 1318, 4) : 0) + (t > 0.12 ? bell(t - 0.12, 1568, 4) : 0)) * 0.2); },
  boost: () => { const f = dull(); return make(0.6, (t, k, n) => Math.sin(TAU * (240 + 700 * k * k) * t) * 0.28 * (1 - k) + f(n, 0.4) * 0.5 * fall(t, 6)); },
  trick: () => make(0.8, (t) => [784, 988, 1175].reduce((sum, f, i) => (t > i * 0.07 ? sum + bell(t - i * 0.07, f, 6) * 0.22 : sum), 0)),
  star: () => make(0.9, (t) => bell(t, 1175, 4) * 0.32 + (t > 0.08 ? bell(t - 0.08, 1760, 5) * 0.26 : 0)),
  lap: () => make(0.7, (t) => [587, 880].reduce((sum, f, i) => (t > i * 0.1 ? sum + square(t - i * 0.1, f) * 0.22 * fall(t - i * 0.1, 7) : sum), 0)),
  up: () => make(0.22, (t, k) => Math.sin(TAU * (520 + 420 * k) * t) * 0.3 * (1 - k)),
  down: () => make(0.24, (t, k) => Math.sin(TAU * (420 - 170 * k) * t) * 0.3 * (1 - k)),
  shift: () => { const f = dull(); return make(0.12, (t, k, n) => f(n, 0.3) * 0.6 * fall(t, 32) + Math.sin(TAU * 95 * t) * 0.4 * fall(t, 30)); },
  thunder: () => { const f = dull(); return make(2.6, (t, k, n) => f(n, 0.035) * 3.4 * Math.sin(Math.PI * Math.min(1, k * 5)) * fall(t, 1.4) + f(n, 0.03) * 2 * fall(t, 1.2)); },
  crowd: () => {
    // Many voices: slow waves over bands of noise, and a few whistles.
    const a = dull(); const b = dull(); const c = dull();
    return make(4.5, (t, k, n) => {
      const x = a(n, 0.35);
      const body = x - b(x, 0.05);
      const waves = 0.72 + 0.16 * Math.sin(TAU * 3.1 * t) + 0.12 * Math.sin(TAU * 4.7 * t + 1);
      const whistle = Math.sin(TAU * (2100 + 500 * Math.sin(TAU * 1.3 * t)) * t) * 0.03 * Math.max(0, Math.sin(TAU * 0.8 * t));
      return (c(body, 0.6) * 1.5 * waves + whistle) * Math.min(1, t * 2.4) * (1 - k) ** 0.8;
    });
  },
};

// ---- Loops that run all the time and only change in speed and loudness ----

/** An engine turning steadily. `rough` makes the beats uneven, `bright` adds high notes. */
function engine(cylinders, rough, bright, seed) {
  const turns = 16; // two turns of the shaft make one round of beats
  const base = 27.5; // rounds a second
  const size = Math.round((turns / base) * RATE);
  const out = new Float32Array(size);
  const rnd = random(seed);
  const strength = Array.from({ length: cylinders }, () => 1 - rnd() * rough);
  const when = Array.from({ length: cylinders }, (_, i) => (i + (rnd() - 0.5) * rough * 0.5) / cylinders);
  const f = dull();
  for (let i = 0; i < size; i++) {
    const round = ((i / size) * turns) % 1;
    let y = 0;
    for (let c = 0; c < cylinders; c++) {
      // Each beat is a sharp push that rings out in the pipe.
      const d = (round - when[c] + 1) % 1;
      const t = d / base;
      y += strength[c] * Math.exp(-t * (95 + bright * 120)) * (Math.sin(TAU * (105 + bright * 70) * t) + bright * 0.55 * Math.sin(TAU * (330 + bright * 260) * t));
    }
    out[i] = Math.tanh((y + f(rnd() * 2 - 1, 0.3) * 0.12 * (0.6 + Math.abs(y))) * 1.1);
  }
  // Take away the middle, and join the ends.
  const mean = out.reduce((a, b) => a + b, 0) / size;
  for (let i = 0; i < size; i++) out[i] = (out[i] - mean) * 0.6;
  return seamless(out, 90);
}

function seamless(out, edge) {
  const size = out.length - edge;
  for (let i = 0; i < edge; i++) out[i] = out[i] * (i / edge) + out[size + i] * (1 - i / edge);
  return out.slice(0, size);
}

const VOICES = {
  wedge: [8, 0.12, 0.7], coupe: [6, 0.1, 0.45], muscle: [8, 0.5, 0.12], rally: [4, 0.2, 0.55], hyper: [12, 0.05, 1], buggy: [4, 0.42, 0.25],
};

export const LOOPS = {
  low: (body) => { const [c, r, b] = VOICES[body] ?? VOICES.coupe; return engine(c, r + 0.1, b * 0.45, 5); },
  high: (body) => { const [c, r, b] = VOICES[body] ?? VOICES.coupe; return engine(c, r * 0.6, 0.35 + b * 0.75, 9); },
  hiss: () => { const rnd = random(3); return seamless(Float32Array.from({ length: RATE * 1.6 }, () => rnd() * 2 - 1), 400); },
  squeal: () => {
    // Rubber: a few close notes that waver.
    const size = Math.round(RATE * 1.2) + 400;
    const f = dull(); const rnd = random(4);
    let a = 0; let b = 0;
    return seamless(Float32Array.from({ length: size }, (_, i) => {
      const t = i / RATE;
      const wave = f(rnd() * 2 - 1, 0.02) * 7;
      a += (TAU * (830 + 60 * wave + 25 * Math.sin(TAU * 7 * t))) / RATE;
      b += (TAU * (1130 + 90 * wave)) / RATE;
      return Math.tanh(Math.sin(a) * 0.8 + Math.sin(b) * 0.55) * 0.42 + (rnd() - 0.5) * 0.3;
    }), 400);
  },
};
