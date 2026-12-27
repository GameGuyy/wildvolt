// Thumbs, keys and tilting, turned into { steer, brake, nitro }.

import { Controls } from '../../../core/page/controls.js';
import { clamp } from '../../../core/page/gl.js';

const $ = (id) => document.getElementById(id);
const DRAG = 62; // px of drag for full steering

export class Input extends Controls {
  constructor() {
    super({ steer: $('steer'), act: $('act') });
    this.now = { steer: 0, brake: false, nitro: false, quick: 1 };
    this.sharp = 1; // how sharply the player wants to steer: with a drag or tilt how far, with buttons how fast
    this.mode = 'buttons';
    this.shown = '';
    this.parts = { left: $('left'), right: $('right'), drift: $('drift'), nitro: $('nitro'), knob: $('slide').firstElementChild };
  }

  /** Chooses a way to steer. Tilting may have to be allowed, from a touch. */
  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    document.body.classList.toggle('drag', mode === 'drag');
    document.body.classList.toggle('tilt', mode === 'tilt');
    this.feelTilt(mode === 'tilt');
    this.clear();
  }

  /** Where the buttons are now. Measured when shown or resized, not on every touch. */
  measure() {
    const middle = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width]; };
    this.spots = { left: middle(this.parts.left), right: middle(this.parts.right), drift: middle(this.parts.drift), nitro: middle(this.parts.nitro) };
  }

  down(touch) { this.move(touch); }

  /** What a finger holds, by the button that it is nearest to. */
  move(touch) {
    const [x, y] = touch.at;
    if (!this.spots) this.measure();
    if (touch.area === 'act') {
      const [dx, dy] = this.spots.drift;
      const [nx, ny] = this.spots.nitro;
      touch.holds = Math.hypot(x - nx, y - ny) * 0.86 <= Math.hypot(x - dx, y - dy) ? 'nitro' : 'drift';
    } else if (this.mode === 'buttons') {
      touch.holds = x < (this.spots.left[0] + this.spots.right[0]) / 2 ? 'left' : 'right';
    } else touch.holds = this.mode === 'tilt' ? 'drift' : 'drag';
  }

  read() {
    let steer = 0;
    let brake = false;
    let nitro = false;
    for (const touch of this.touches.values()) {
      if (touch.holds === 'left') steer -= 1;
      else if (touch.holds === 'right') steer += 1;
      else if (touch.holds === 'drag') steer += clamp(((touch.at[0] - touch.from[0]) / DRAG) * this.sharp, -1, 1);
      else if (touch.holds === 'drift') brake = true;
      else if (touch.holds === 'nitro') nitro = true;
    }
    const { keys, now } = this;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) steer -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) steer += 1;
    if (keys.has('ArrowDown') || keys.has('KeyS') || keys.has('ShiftLeft') || keys.has('ShiftRight')) brake = true;
    if (keys.has('Space') || keys.has('ArrowUp') || keys.has('KeyW')) nitro = true;
    now.steer = clamp(steer + this.tilt * this.sharp, -1, 1);
    now.quick = this.mode === 'buttons' ? this.sharp : 1;
    now.brake = brake;
    now.nitro = nitro;
    this.show();
  }

  show() {
    const { steer, brake, nitro } = this.now;
    const { left, right, drift, nitro: burst, knob } = this.parts;
    const key = `${steer < 0}${steer > 0}${brake}${nitro}`;
    if (key !== this.shown) {
      this.shown = key;
      left.classList.toggle('on', steer < 0);
      right.classList.toggle('on', steer > 0);
      drift.classList.toggle('on', brake);
      burst.classList.toggle('on', nitro);
    }
    if (this.mode === 'drag') knob.style.transform = `translateX(${steer * 62}px)`;
  }
}
