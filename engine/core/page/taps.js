// The sounds of buttons, in each kind that a style can ask for: click, pick, back and go2 (the button that matters).

import { TAU, bell, dull, fall, make, square } from './noises.js';

// A game's file holds only the kind that it uses: see onlyUsed in core/fill.mjs.
export const TAPS = {
  click: {}, // those of noises.js
  '[taps:soft': 0,
  soft: (() => {
    /** A knock on wood or paper: dull noise and a low tone. */
    const knock = (seconds, tone, sharp, loud) => () => { const soft = dull(); return make(seconds, (t, k, n) => (soft(n, sharp) * 1.5 * fall(t, 60) + Math.sin(TAU * tone * t * (1 - 0.8 * t)) * 0.7 * fall(t, 34)) * loud); };
    return { click: knock(0.1, 210, 0.25, 0.5), pick: knock(0.12, 300, 0.35, 0.5), back: knock(0.13, 170, 0.2, 0.55),
      go2: () => { const soft = dull(); return make(0.34, (t, k, n) => soft(n, 0.6) * 0.9 * fall(t, 16) * (t < 0.12 ? t / 0.12 : 1) + (t > 0.14 ? Math.sin(TAU * 190 * (t - 0.14)) * 0.7 * fall(t - 0.14, 26) : 0)); } };
  })(),
  ']taps:soft': 0,
  '[taps:chime': 0,
  chime: { click: () => make(0.3, (t) => bell(t, 1320, 14) * 0.26), pick: () => make(0.35, (t) => bell(t, 1568, 12) * 0.24), back: () => make(0.35, (t) => bell(t, 988, 12) * 0.26),
    go2: () => make(0.9, (t) => [784, 988, 1319].reduce((sum, f, i) => sum + (t > i * 0.07 ? bell(t - i * 0.07, f, 5) * 0.2 : 0), 0)) },
  ']taps:chime': 0,
  '[taps:metal': 0,
  metal: (() => {
    /** A struck piece of steel: tones that do not fit together, and a latch. */
    const steel = (seconds, tone, loud, latch = 0) => () => make(seconds, (t, k, n) => {
      const ring = (at) => (at < 0 ? 0 : (Math.sin(TAU * tone * at) + 0.7 * Math.sin(TAU * tone * 2.76 * at) + 0.5 * Math.sin(TAU * tone * 5.4 * at)) * fall(at, 26) * 0.28 + n * fall(at, 190) * 0.6);
      return (ring(t) + (latch ? 0.8 * ring(t - latch) : 0)) * loud;
    });
    return { click: steel(0.12, 620, 0.55), pick: steel(0.16, 480, 0.6, 0.045), back: steel(0.16, 380, 0.6, 0.06),
      go2: () => { const soft = dull(); return make(0.75, (t, k, n) => (n * fall(t, 160) + Math.sin(TAU * 330 * t) * fall(t, 30)) * 0.4 + soft(square(t, 46 + 60 * Math.min(1, t * 2.4)) + n * 0.3, 0.22) * 0.55 * Math.min(1, t * 9) * (1 - k)); } };
  })(),
  ']taps:metal': 0,
  '[taps:none': 0,
  none: Object.fromEntries(['click', 'pick', 'back', 'go2'].map((name) => [name, () => new Float32Array(1)])),
  ']taps:none': 0,
};
