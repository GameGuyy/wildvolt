// The eye behind the car. It drops back and widens with speed, leans into
// drifts, shakes on landings, and circles the car when nobody is driving.

import { crossInto, ease, mix, normalise, soft } from './gl.js';

const UP = [0, 1, 0];
const HALF = { long: 2.3, wide: 1.05 }; // metres of a car, each way from its middle

export class Camera {
  constructor() {
    this.eye = [0, 2, 5]; this.forward = [0, 0, -1]; this.right = [1, 0, 0]; this.up = [0, 1, 0];
    this.wide = 0.55; this.near = 0.3; this.far = 3600;
    this.aspect = 2; // width of the picture against its height
    this.way = [0, 0, -1]; // where it is looking along the road
    this.place = [0, 0, 0]; // the car, a little late
    this.lean = [0, 1, 0];
    this.back = 6; this.shake = 0; this.kick = 0; this.time = 0; this.turn = 0; this.height = 2;
  }

  /** The least distance at which a whole car fits from side to side, seen from this angle. */
  room(angle) {
    const s = Math.abs(Math.sin(angle)); const c = Math.abs(Math.cos(angle));
    return ((HALF.long * s + HALF.wide * c) * 1.06) / (this.wide * this.aspect) + HALF.long * c + HALF.wide * s;
  }

  /** Goes straight to where it should be. */
  jump(view) {
    for (let i = 0; i < 3; i++) { this.place[i] = view.pos[i]; this.way[i] = view.road.forward[i]; this.lean[i] = UP[i]; }
    this.shake = 0; this.kick = 0; this.back = 6;
  }

  /** `power` from 0 to 1. */
  jolt(power) { this.shake = Math.min(1, Math.max(this.shake, power)); }

  /**
   * Follows a car. `state` has speed 0..1, nitro 0..1, slide, air, standing, and `sweep`,
   * the angle round the car from behind it.
   */
  follow(view, state, dt, tall, calm) {
    this.time += dt;
    const { speed, nitro, slide, air, sweep, standing, crashed } = state;
    const quick = ease(crashed ? 2 : 9, dt);
    for (let i = 0; i < 3; i++) {
      const to = view.travel[i] - view.road.right[i] * slide * 0.12;
      this.way[i] += (to - this.way[i]) * ease(7.5, dt);
      // Along the ground it stays with the car; up and down it lags a little.
      this.place[i] = i === 1 ? mix(this.place[1], view.pos[1], ease(air ? 7 : 16, dt)) : view.pos[i];
      this.lean[i] += (mix(UP[i], view.road.up[i], calm ? 0.2 : 0.62) - this.lean[i]) * quick;
    }
    normalise(this.way);
    this.kick += ((calm ? nitro * 0.3 : nitro) - this.kick) * ease(nitro > this.kick ? 7 : 2.2, dt);
    const back = 5.1 + speed * 1.25 + this.kick * 1.15 + (air ? 0.9 : standing || tall ? 0.9 : 0);
    this.back += (back - this.back) * ease(5, dt);
    const half = tall ? 0.63 : 0.47;
    const wide = half + speed * speed * (calm ? 0.05 : 0.135) + this.kick * (calm ? 0.03 : 0.15);
    this.wide += (wide - this.wide) * ease(6, dt);
    // Before the start it stands off to the side, far enough to show the whole car. Upright
    // that is beyond the wall, so it looks over it.
    const aside = soft(0, 0.6, sweep);
    if (standing) this.back = Math.max(mix(back, 6.6, aside), this.room(sweep));
    this.aim(sweep, this.back, mix(1.72 + (air ? 0.35 : 0) + (tall ? 0.7 : 0), tall ? 3.7 : 1.6, aside), mix(1.08, tall ? 0.3 : 0.62, aside), mix(7, 0.3, soft(0, 0.1, sweep)));
    // Trembling: a little from speed, more from nitro, most from hits.
    this.shake *= Math.exp(-4.2 * dt);
    const amount = calm ? 0 : this.shake * this.shake * 0.30 + this.kick * 0.012 + speed ** 4 * 0.005;
    if (amount > 0.0005) {
      const t = this.time;
      const x = Math.sin(t * 61) * 0.6 + Math.sin(t * 37 + 2) * 0.4;
      const y = Math.sin(t * 53 + 1) * 0.6 + Math.sin(t * 71) * 0.4;
      for (let i = 0; i < 3; i++) this.eye[i] += (this.right[i] * x + this.up[i] * y) * amount;
    }
  }

  /**
   * Circles a standing or finished car. A lower `look` lifts the car on the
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

/**
 * Where the camera stands while the lights count down: first before the car, then, after a cut, coming
 * in behind it. Going all the way round would lead through walls and trees.
 */
export const openingSweep = (t) => (t < 1.3 ? 2.62 : 0.6 * (1 - soft(1.4, 2.7, t)));
