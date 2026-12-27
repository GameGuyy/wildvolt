// The eye: looks at a thing from any side, circles it and shakes. How it follows a player is up to each section.

import { crossInto, ease, mix, normalise } from './gl.js';

export const UP = [0, 1, 0];

export class Camera {
  /** `half`: metres of the thing it looks at, each way from its middle. */
  constructor(half) {
    this.half = half;
    this.eye = [0, 2, 5]; this.forward = [0, 0, -1]; this.right = [1, 0, 0]; this.up = [0, 1, 0];
    this.wide = 0.55; this.near = 0.3; this.far = 3600;
    this.aspect = 2; // width of the picture against its height
    this.way = [0, 0, -1]; // the way that counts as ahead
    this.place = [0, 0, 0]; // the thing it looks at, a little late
    this.lean = [0, 1, 0];
    this.back = 6; this.shake = 0; this.time = 0;
  }

  /** The least distance at which the whole thing fits from side to side, seen from this angle. */
  room(angle) {
    const s = Math.abs(Math.sin(angle)); const c = Math.abs(Math.cos(angle));
    const { long, wide } = this.half;
    return ((long * s + wide * c) * 1.06) / (this.wide * this.aspect) + long * c + wide * s;
  }

  /** `power` from 0 to 1. */
  jolt(power) { this.shake = Math.min(1, Math.max(this.shake, power)); }

  /** Moves the eye about by `amount` metres, for the frame that is being made. */
  tremble(amount) {
    if (amount <= 0.0005) return;
    const t = this.time;
    const x = Math.sin(t * 61) * 0.6 + Math.sin(t * 37 + 2) * 0.4;
    const y = Math.sin(t * 53 + 1) * 0.6 + Math.sin(t * 71) * 0.4;
    for (let i = 0; i < 3; i++) this.eye[i] += (this.right[i] * x + this.up[i] * y) * amount;
  }

  /**
   * Circles something that stands or rolls: `view` has pos, baseForward and baseUp. A lower `look` lifts it on the
   * screen; `middle` moves it to the left.
   */
  circle(view, angle, back, height, wide, dt, look = 0.55, middle = 0) {
    this.time += dt;
    for (let i = 0; i < 3; i++) {
      this.place[i] = view.pos[i];
      this.way[i] = view.baseForward[i];
      this.lean[i] += (mix(UP[i], view.baseUp[i], 0.5) - this.lean[i]) * ease(4, dt);
    }
    this.wide += (wide - this.wide) * ease(8, dt);
    this.back = Math.max(back, this.room(Math.PI / 2));
    this.aim(angle, this.back, height, look, 0.1, middle);
  }

  /** Stands at `angle` round the thing, 0 being behind it, and looks at a point `look` above and `ahead` of it. */
  aim(angle, back, height, look, ahead, middle = 0) {
    const { way, lean, place, eye } = this;
    crossInto(this.right, way, lean);
    normalise(this.right);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    for (let i = 0; i < 3; i++) {
      const behind = -way[i] * c + this.right[i] * s;
      eye[i] = place[i] + behind * back + lean[i] * height;
      this.forward[i] = place[i] + lean[i] * look + way[i] * ahead - eye[i];
    }
    normalise(this.forward);
    crossInto(this.right, this.forward, lean);
    normalise(this.right);
    crossInto(this.up, this.right, this.forward);
    if (middle) {
      for (let i = 0; i < 3; i++) this.forward[i] += this.right[i] * middle;
      normalise(this.forward);
      crossInto(this.right, this.forward, lean);
      normalise(this.right);
      crossInto(this.up, this.right, this.forward);
    }
  }
}
