// Watches the player in one race: clean drifts and perfect nitros, which pay coins, and the goal of the race. The page
// and the test drivers use the same eyes. Nothing here changes the race.

/** A drift shorter than this share of a full one is no clean drift. */
const CLEAN = 0.5;
/** A softer touch than this is no hit: shortcuts are narrow, and even the best driver brushes a wall. */
const BRUSH = 0.2;

/** `goal` is { kind, size }, or null. `goalState` has what the screen shows: `at` out of `of`, `met` and `lost`. */
export class Watch {
  constructor(race, goal = null) {
    this.drifts = 0;
    this.perfects = 0;
    this.goal = goal;
    this.at = 0;
    this.of = goal?.kind === 'shortcuts' ? race.track.forks.length * race.laps : goal?.size ?? 1;
    this.met = false;
    this.lost = false;
  }

  /** After every step of the race. */
  note(race) {
    const [me] = race.cars;
    let knocked = false;
    let touched = false;
    for (let i = 0; i < race.events.length; i++) {
      const { kind, car, power } = race.events[i];
      if (car !== 0) continue;
      if (kind === 'drift_end' && power >= CLEAN) this.drifts++;
      else if (kind === 'perfect') this.perfects++;
      else if (kind === 'knocked') knocked = true;
      else if ((kind === 'wall' && power > BRUSH) || (kind === 'crash' && !knocked)) touched = true;
    }
    if (this.goal && !this.met && !this.lost) this.judge(race, me, touched);
  }

  judge(race, me, touched) {
    const { kind, size } = this.goal;
    const over = me.finishedAt > 0;
    if (kind === 'no_walls') {
      this.lost = touched;
      this.met = over && !touched;
    } else if (kind === 'perfect_nitro') {
      this.at = this.perfects;
      this.met = this.at >= size;
    } else if (kind === 'long_drift') {
      if (me.drift) this.at = Math.max(this.at, me.driftTime);
      this.met = this.at >= size;
    } else if (kind === 'time') {
      this.at = me.finishedAt || race.time;
      this.met = over && this.at <= size;
      this.lost = this.at > size;
    } else if (!race.track.forks.length) this.lost = true;
    else {
      // Shortcuts, one after the other. One that is behind the car and was not taken is lost.
      const { forks, length } = race.track;
      const next = this.at % forks.length;
      if (me.fork === next) this.at++;
      else if (me.dist > Math.floor(this.at / forks.length) * length + forks[next].join) this.lost = true;
      this.met = this.at >= this.of;
    }
    if (over && !this.met) this.lost = true;
  }
}
