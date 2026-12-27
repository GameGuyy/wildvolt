// The eye behind the car. It drops back and widens with speed, leans into
// drifts, shakes on landings, and circles the car when nobody is driving.

import { Camera, UP } from '../../../core/page/camera.js';
import { ease, mix, normalise, soft } from '../../../core/page/gl.js';

/** The eye keeps this far from a wall, and this is the most that it lags to the side: the sine of the angle. */
const WALL = 1.1;
const MOST_ASIDE = 0.5;
const LOOK = 1.08; // metres over the car, and
const AHEAD = 7; // metres before the car at which the eye looks
const SLOW = 7.6; // metres: a car that stands or is slow is that high on the screen, for the eye is close to it then
const SHOWN = 0.3; // seconds of the shake that shows a player the setting

const HALF = { long: 2.3, wide: 1.05 }; // metres of a car, each way from its middle

export class Chase extends Camera {
  constructor() {
    super(HALF);
    this.showing = 0; // seconds of that shake that are left
    this.kick = 0; // how much of a nitro burst is felt
    this.feel = { shake: 1, far: 1, quick: 1 }; // see feelOf in core/ui/tune.mjs
  }

  /** Goes straight to where it should be. */
  jump(view) {
    for (let i = 0; i < 3; i++) { this.place[i] = view.pos[i]; this.way[i] = view.road.forward[i]; this.lean[i] = UP[i]; }
    this.shake = 0; this.kick = 0; this.back = 6;
  }

  /** One short shake, as strong as the setting. */
  showShake() { this.showing = SHOWN; }

  /**
   * How high above the car it looks from close by, so that the lower edge of the car stays where it is at the usual
   * distance: the car grows upwards, and what stands under it stays clear. `least`: as if it stood at least that far away.
   */
  lookFor(high, far, least) {
    const { long } = HALF;
    const down = (h, back) => Math.atan((h - 0.25) / (back - long));
    const [h, back] = [high / far, Math.max(least, this.back / far)];
    const lower = down(high, this.back) - down(h, back);
    return high - Math.tan(Math.atan((h - LOOK) / (back + AHEAD)) + lower) * (this.back + AHEAD);
  }

  /** The eye never lags so far that it stands behind a wall, or sees the car from the side. */
  stayOnRoad({ road: { right }, free }, back) {
    const aside = -this.way.reduce((sum, v, i) => sum + v * right[i], 0); // of the eye, to the right
    const room = free ? Math.max(0.3, free[aside > 0 ? 1 : 0] - WALL) / back : 1;
    const most = Math.min(MOST_ASIDE, room);
    if (Math.abs(aside) <= most) return;
    const by = aside - Math.sign(aside) * most;
    for (let i = 0; i < 3; i++) this.way[i] += right[i] * by;
    normalise(this.way);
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
    else if (!crashed) this.stayOnRoad(view, this.back);
    const high = (1.72 + (air ? 0.35 : 0) + (tall ? 0.7 : 0)) * far;
    this.aim(sweep, this.back, mix(high, tall ? 3.7 : 1.6, aside), mix(far < 1 ? this.lookFor(high, far, tall ? 0 : mix(SLOW, 6.3, Math.min(1, speed))) : LOOK, tall ? 0.3 : 0.62, aside), mix(AHEAD, 0.3, soft(0, 0.1, sweep)));
    // Trembling: a little from speed, more from nitro, most from hits.
    this.shake *= Math.exp(-4.2 * dt);
    this.showing = Math.max(0, this.showing - dt);
    this.tremble(calm ? 0 : ((this.showing / SHOWN) * 0.14 + this.shake * this.shake * 0.30 + this.kick * 0.012 + speed ** 4 * 0.005) * shake);
  }
}

/**
 * Where the camera stands while the lights count down: first before the car, then, after a cut, coming
 * in behind it. Going all the way round would lead through walls and trees.
 */
export const openingSweep = (t) => (t < 1.3 ? 2.62 : 0.6 * (1 - soft(1.4, 2.7, t)));
