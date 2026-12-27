// The eye behind the car. It drops back and widens with speed, leans into
// drifts, shakes on landings, and circles the car when nobody is driving.

import { Camera, UP } from '../../../core/page/camera.js';
import { ease, mix, normalise, soft } from '../../../core/page/gl.js';

const HALF = { long: 2.3, wide: 1.05 }; // metres of a car, each way from its middle

export class Chase extends Camera {
  constructor() {
    super(HALF);
    this.kick = 0; // how much of a nitro burst is felt
    this.feel = { shake: 1, far: 1, quick: 1 }; // see feelOf in core/ui/tune.mjs
  }

  /** Goes straight to where it should be. */
  jump(view) {
    for (let i = 0; i < 3; i++) { this.place[i] = view.pos[i]; this.way[i] = view.road.forward[i]; this.lean[i] = UP[i]; }
    this.shake = 0; this.kick = 0; this.back = 6;
  }

  /**
   * Follows a car. `state` has speed 0..1, nitro 0..1, slide, air, standing, and `sweep`,
   * the angle round the car from behind it.
   */
  follow(view, state, dt, tall, calm) {
    this.time += dt;
    const { speed, nitro, slide, air, sweep, standing, crashed } = state;
    const { shake, far, quick: follows, opens = 1 } = this.feel;
    const quick = ease(crashed ? 2 : 9, dt);
    for (let i = 0; i < 3; i++) {
      const to = view.travel[i] - view.road.right[i] * slide * 0.12;
      this.way[i] += (to - this.way[i]) * ease(7.5 * follows, dt);
      // Along the ground it stays with the car; up and down it lags a little.
      this.place[i] = i === 1 ? mix(this.place[1], view.pos[1], ease(air ? 7 : 16, dt)) : view.pos[i];
      this.lean[i] += (mix(UP[i], view.road.up[i], calm ? 0.2 : 0.62) - this.lean[i]) * quick;
    }
    normalise(this.way);
    this.kick += ((calm ? nitro * 0.3 : nitro) - this.kick) * ease(nitro > this.kick ? 7 : 2.2, dt);
    const back = (5.1 + speed * 1.25 + this.kick * 1.15 + (air ? 0.9 : standing || tall ? 0.9 : 0)) * far;
    this.back += (back - this.back) * ease(5 * follows, dt);
    const half = tall ? 0.63 : 0.47;
    const wide = half + speed * speed * (calm ? 0.05 : 0.135 * opens) + this.kick * (calm ? 0.03 : 0.15 * opens);
    this.wide += (wide - this.wide) * ease(6, dt);
    // Before the start it stands off to the side, far enough to show the whole car. Upright
    // that is beyond the wall, so it looks over it.
    const aside = soft(0, 0.6, sweep);
    if (standing) this.back = Math.max(mix(back, 6.6, aside), this.room(sweep));
    this.aim(sweep, this.back, mix((1.72 + (air ? 0.35 : 0) + (tall ? 0.7 : 0)) * far, tall ? 3.7 : 1.6, aside), mix(1.08, tall ? 0.3 : 0.62, aside), mix(7, 0.3, soft(0, 0.1, sweep)));
    // Trembling: a little from speed, more from nitro, most from hits.
    this.shake *= Math.exp(-4.2 * dt);
    this.tremble(calm ? 0 : (this.shake * this.shake * 0.30 + this.kick * 0.012 + speed ** 4 * 0.005) * shake);
  }
}

/**
 * Where the camera stands while the lights count down: first before the car, then, after a cut, coming
 * in behind it. Going all the way round would lead through walls and trees.
 */
export const openingSweep = (t) => (t < 1.3 ? 2.62 : 0.6 * (1 - soft(1.4, 2.7, t)));
