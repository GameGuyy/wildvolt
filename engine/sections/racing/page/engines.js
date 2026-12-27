// The sound of a race: engines that change gear, tyres, wind, nitro and scraped walls.

import { clamp, mix } from '../../../core/page/gl.js';
import { hiss } from '../../../core/page/noises.js';
import { Sound, glide } from '../../../core/page/sound.js';
import { LOOPS, NOISES } from './noises.js';

const GEARS = [0, 0.17, 0.33, 0.5, 0.67, 0.84, 1.02, 1.5];

export class RaceSound extends Sound {
  constructor(game, settings) {
    super(game, settings, NOISES);
    this.engines = {};
    this.gear = 1;
    this.shifting = 0;
    this.deep = 0; // steps of the engine, which make it sound deeper
  }

  async prepareLoops(step) {
    this.noises.hiss = hiss();
    await step();
    this.noises.squeal = LOOPS.squeal();
    await step();
    const bodies = new Set(this.game.cars.map((car) => car.body));
    for (const body of bodies) {
      this.engines[body] = { low: LOOPS.low(body) };
      await step();
      this.engines[body].high = LOOPS.high(body);
      await step();
    }
  }

  connect() {
    if (this.wind) return;
    this.wind = this.loop('hiss', this.noises.hiss, 'bandpass', 500, 0.5);
    this.flame = this.loop('hiss', this.noises.hiss, 'lowpass', 700, 1.5);
    this.tyres = this.loop('squeal', this.noises.squeal, 'bandpass', 1000, 0.8);
    this.scrape = this.loop('hiss', this.noises.hiss, 'bandpass', 2400, 1.4);
    if (this.wanted) this.setCar(this.wanted);
  }

  /** Chooses whose engines are heard: the player's, and a rival's nearby. */
  setCar(body) {
    this.wanted = body;
    if (!this.audio || !this.wind || !this.engines[body]?.high || this.body === body) return;
    this.body = body;
    for (const part of [this.low, this.high, this.other]) part?.source.stop();
    const { low, high } = this.engines[body];
    this.low = this.loop(`low ${body}`, low, 'lowpass', 1200, 1);
    this.high = this.loop(`high ${body}`, high, 'lowpass', 2400, 1);
    this.other = this.loop(`high ${body}`, high, 'lowpass', 1500, 1);
    this.pan = this.audio.createStereoPanner?.() ?? null;
    if (this.pan) { this.other.volume.disconnect(); this.other.volume.connect(this.pan); this.pan.connect(this.effects); }
    this.gear = 1;
  }

  /**
   * Follows the player's car, a few times a second. `rival` is how near the
   * nearest one is (0 to 1), and which side it is on.
   */
  drive(car, quiet, rival, side) {
    if (!this.audio || !this.low || this.hidden) return;
    const now = this.audio.currentTime;
    const share = clamp(car.speed / car.top, 0, 1.35);
    const top = GEARS.length - 1;
    let gear = this.gear;
    if (share > GEARS[gear] && gear < top) gear++;
    else if (gear > 1 && share < GEARS[gear - 1] - 0.05) gear--;
    if (gear !== this.gear) {
      if (gear > this.gear && !quiet) this.play('shift', 0.35);
      this.shifting = gear > this.gear ? now + 0.11 : 0;
      this.gear = gear;
    }
    const inside = clamp((share - GEARS[gear - 1]) / (GEARS[gear] - GEARS[gear - 1]), 0, 1.1);
    let turns = car.speed < 2 ? 0.34 : mix(gear === 1 ? 0.36 : 0.62, 1.12, inside);
    if (car.air) turns = Math.max(turns, 1.2);
    if (car.burst) turns += 0.05 * car.burst;
    turns *= 1.9 * (1 - 0.055 * this.deep);
    const load = car.braking || car.crashed > 0 ? 0.4 : now < this.shifting ? 0.35 : 1;
    const loud = quiet ? 0 : 1;
    glide(now, this.low.source.playbackRate, turns);
    glide(now, this.high.source.playbackRate, turns);
    const high = clamp(turns / 1.9 - 0.35 + this.deep * 0.04, 0, 1);
    glide(now, this.low.volume.gain, loud * (0.34 - high * 0.2) * (0.55 + load * 0.45));
    glide(now, this.high.volume.gain, loud * (0.05 + high * 0.24) * load);
    glide(now, this.high.filter.frequency, 700 + 3600 * high * load);
    glide(now, this.low.filter.frequency, 500 + 1100 * load);
    glide(now, this.wind.volume.gain, loud * share * share * 0.16 * (car.air ? 1.8 : 1));
    glide(now, this.wind.filter.frequency, 350 + share * 900);
    glide(now, this.flame.volume.gain, loud * (car.burst ? 0.16 + car.burst * 0.07 : car.pad > 0 ? 0.1 : 0), 0.08);
    glide(now, this.flame.filter.frequency, 500 + car.burst * 420, 0.1);
    const slip = car.air || car.crashed > 0 ? 0 : car.drift ? 0.75 : car.braking && car.speed > 12 ? 0.4 : clamp(Math.abs(car.steer) - 0.75, 0, 0.25) * 0.7 * share;
    glide(now, this.tyres.volume.gain, loud * slip * 0.15, 0.07);
    glide(now, this.tyres.source.playbackRate, 0.8 + share * 0.3 + Math.abs(car.slide) * 0.18);
    glide(now, this.scrape.volume.gain, loud * (car.wallRest > 0 ? 0.13 : 0), 0.04);
    glide(now, this.other.volume.gain, loud * rival * rival * 0.15);
    glide(now, this.other.source.playbackRate, turns * 0.93 + 0.06);
    if (this.pan) glide(now, this.pan.pan, side);
  }
}
