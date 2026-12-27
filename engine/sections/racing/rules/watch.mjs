// Watches the player in one race: clean drifts and perfect nitros, which pay coins, and the goal of the race. The page
// and the test drivers use the same eyes. Nothing here changes the race.

/** A drift shorter than this share of a full one is no clean drift. */
const CLEAN = 0.5;
/** A softer touch than this is a scrape and no hit: shortcuts are narrow, and even the best driver brushes a wall. */
const HARD = 0.35;
/** One accident is often a wall and a crash. Within this many seconds they are one hit. */
const SAME_HIT = 1;
/** How many hard hits `no_walls` forgives. */
const FORGIVEN = 1;
/** Seconds of a drift that counts for `long_drift`. */
export const LONG_DRIFT = 1.5;
/** A goal counts only with a star. */
const LAST_STAR = 3;

/** What the player reads for a goal, at most 28 letters; `one_` is for the size 1. */
export const GOAL_SAYS = {
  no_walls: 'Podium, at most 1 hard hit',
  shortcuts: 'Take every shortcut', one_shortcuts: 'Take a shortcut once',
  perfect_nitro: '{n} perfect nitros', one_perfect_nitro: 'One perfect nitro',
  long_drift: '{n} long drifts', one_long_drift: 'One long drift',
  time: 'Under {n}',
  beat_rival: 'Finish ahead of {rival}', any_beat_rival: 'Finish ahead of your rival',
};
const MOST_LETTERS = 28;
export function goalSays({ kind, size, rival }, says = GOAL_SAYS) {
  if (rival) {
    const text = says[kind].replace('{rival}', () => rival);
    return text.length > MOST_LETTERS ? says[`any_${kind}`] : text;
  }
  const seconds = size % 60;
  const n = kind === 'time' ? `${(size - seconds) / 60}:${seconds < 10 ? 0 : ''}${seconds}` : size;
  return ((size === 1 && says[`one_${kind}`]) || says[kind]).replace('{n}', n);
}

/**
 * `goal` is { kind, size }, for `beat_rival` { kind, who, rival } with the number and the name, or null. For the screen there is `at` out of `of` (for `no_walls` the hits so far and those
 * allowed, for `beat_rival` 1 when ahead), `ready` when only a star is missing, `met` at the finish, and `lost` as soon as it cannot be met any more.
 */
export class Watch {
  constructor(race, goal = null) {
    this.drifts = 0;
    this.perfects = 0;
    this.goal = goal;
    this.at = 0;
    this.of = goal?.size ?? (goal?.kind === 'shortcuts' ? race.track.forks.length * race.laps : 1);
    this.rival = goal?.kind === 'beat_rival' ? race.cars.find(({ who }) => who === goal.who) : null;
    this.ready = false;
    this.met = false;
    this.lost = false;
    this.hitAt = -SAME_HIT;
    this.fork = -1;
    this.long = false;
  }

  /** After every step of the race. */
  note(race) {
    const [me] = race.cars;
    let knocked = false;
    let hit = false;
    for (let i = 0; i < race.events.length; i++) {
      const { kind, car, power } = race.events[i];
      if (car !== 0) continue;
      if (kind === 'drift_end' && power >= CLEAN) this.drifts++;
      else if (kind === 'perfect') this.perfects++;
      else if (kind === 'knocked') knocked = true;
      else if ((kind === 'wall' && power > HARD) || (kind === 'crash' && !knocked)) hit = true;
    }
    if (hit && race.time - this.hitAt < SAME_HIT) hit = false;
    if (hit) this.hitAt = race.time;
    if (this.goal && !this.met && !this.lost) this.judge(race, me, hit);
    this.fork = me.fork;
  }

  judge(race, me, hit) {
    const { kind, size } = this.goal;
    const over = me.finishedAt > 0;
    if (kind === 'no_walls') {
      if (hit) this.at++;
      this.ready = over && this.at <= FORGIVEN;
      this.lost = this.at > FORGIVEN;
    } else if (kind === 'time') {
      this.at = me.finishedAt || race.time;
      this.ready = over && this.at < size;
      this.lost = this.at >= size;
    } else if (kind === 'beat_rival') {
      this.at = this.rival && me.place < this.rival.place ? 1 : 0;
      this.ready = over && this.at > 0;
      this.lost = !over && this.rival?.finishedAt > 0;
    } else {
      if (kind === 'perfect_nitro') this.at = this.perfects;
      else if (kind === 'long_drift') this.drift(me);
      else if (size) this.at += me.fork >= 0 && this.fork < 0;
      else this.shortcut(race, me);
      this.ready = this.of > 0 && this.at >= this.of;
    }
    if (!over) return;
    this.met = this.ready && me.place <= LAST_STAR;
    this.lost = !this.met;
  }

  /** Each drift counts once, as soon as it is long enough. */
  drift(me) {
    const long = Boolean(me.drift) && me.driftTime >= LONG_DRIFT;
    if (long && !this.long) this.at++;
    this.long = long;
  }

  /** One after the other. One that is behind the car and was not taken is lost. */
  shortcut({ track: { forks, length } }, me) {
    if (this.at >= this.of) return;
    const next = this.at % forks.length;
    if (me.fork === next && this.fork !== next) this.at++;
    else if (me.dist > Math.floor(this.at / forks.length) * length + forks[next].join) this.lost = true;
  }
}
