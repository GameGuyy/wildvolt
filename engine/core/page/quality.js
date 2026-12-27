// Keeps the game smooth on slow phones: first by drawing fewer pixels, then
// by leaving things out in a fixed order.

import { clamp } from './gl.js';

/**
 * Each level leaves out a little more than the one before: how far things are drawn, shares of rain and smoke, metres
 * within which shapes have all their detail, how many far strips, and the glow of lamps.
 */
export const LEVELS = [
  { name: 'everything', reach: 1, rain: 1, smoke: 1, detail: 34, far: 2, shine: true },
  { name: 'less rain and smoke', reach: 0.9, rain: 0.6, smoke: 0.6, detail: 26, far: 2, shine: true },
  { name: 'simpler shapes, nearer things', reach: 0.7, rain: 0.4, smoke: 0.5, detail: 20, far: 2, shine: true },
  { name: 'one far strip, no lamp glow', reach: 0.55, rain: 0.3, smoke: 0.35, detail: 16, far: 1, shine: false },
  { name: 'no weather', reach: 0.42, rain: 0, smoke: 0.2, detail: 16, far: 1, shine: false },
];
const LEAST = 0.5;
const WINDOW = 24; // frames looked at together
const PIXELS = 1_500_000; // the most ever drawn, whatever the screen

/** Whether a phone test went well: the numbers as its line shows them. */
export const runsWell = (fps, p95) => Math.round(fps) >= 50 && Math.round(p95) <= 34;

export class Quality {
  constructor(start = 0.8) {
    this.scale = clamp(start, LEAST, 1);
    this.level = 0;
    this.held = false; // our own tests can fix it
    this.sum = 0; this.work = 0; this.count = 0; this.calm = 0;
    this.raised = ''; // what was made better last: '', 'size' or 'level'
    this.ceiling = 1; this.lowest = 0; this.wait = 0; // what not to try again for a while
  }

  hold(scale, level) { this.held = true; this.scale = scale; this.level = level; }

  /** Leaves out the frames so far, when something else made them slow. */
  forget() { this.sum = this.work = this.count = this.calm = 0; }

  /** Tells it how long a frame took, and how much of that was our own work. Returns true when the size changed. */
  note(ms, workMs) {
    if (this.held || ms > 250) return false; // looked at something else
    this.sum += ms; this.work += workMs; this.count++;
    if (this.count < WINDOW) return false;
    const mean = this.sum / this.count;
    const work = this.work / this.count;
    this.sum = this.work = this.count = 0;
    this.wait -= mean * WINDOW;
    if (this.wait <= 0) { this.ceiling = 1; this.lowest = 0; }
    if (mean > 18.4) {
      this.calm = 0;
      // What was just tried was too much: leave it alone for a while.
      const { raised } = this;
      this.raised = '';
      if (raised) this.wait = 25000;
      if (raised === 'level') { this.level++; this.lowest = this.level; return true; }
      if (raised === 'size') this.ceiling = this.scale - 0.05;
      const busy = work > 10; // fewer pixels would not help
      if (this.scale > LEAST + 0.01 && !busy) this.scale = Math.max(LEAST, this.scale - (mean > 26 ? 0.2 : 0.1));
      else if (this.level < LEVELS.length - 1) this.level++;
      else if (this.scale > LEAST + 0.01) this.scale = Math.max(LEAST, this.scale - 0.1);
      else return false;
      return true;
    }
    this.raised = '';
    if (mean < 17.4 && work < 8) this.calm++;
    else this.calm = 0;
    if (this.calm < 5) return false;
    this.calm = 0;
    if (this.level > this.lowest) { this.level--; this.raised = 'level'; return true; }
    if (this.scale >= 1 || this.scale + 0.1 > this.ceiling + 0.001) return false;
    this.scale = Math.min(1, Math.round(this.scale * 100 + 10) / 100);
    this.raised = 'size';
    return true;
  }

  /** The size to draw at for a screen of this size. */
  size(width, height, dense) {
    const full = Math.min(dense || 1, 2, Math.sqrt(PIXELS / (width * height)));
    return [Math.max(1, Math.round(width * full * this.scale)), Math.max(1, Math.round(height * full * this.scale))];
  }
}
