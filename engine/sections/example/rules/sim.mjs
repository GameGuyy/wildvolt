// The rules: a lantern swings from side to side, and a touch lights it while it is over the post, once each swing.
// The page and the kit run the same steps, so a playtest is the real game. Only + - * / here: see core/maths.mjs.
import { randomFrom } from '../../../core/maths.mjs';

export const STEP = 1 / 60;
/** How far from the middle still counts. */
export const REACH = 0.2;

export const createRound = (level) => ({ level, time: 0, x: -1, way: 1, swing: 0, lit: 0, used: false, over: false, event: '' });

const paceOf = (level) => 0.9 + level.speed * 2.6;

export function stepRound(round, touch) {
  round.event = '';
  if (round.over) return;
  if (touch && !round.used) {
    round.used = true;
    const hit = round.x <= REACH && round.x >= -REACH;
    if (hit) round.lit++;
    round.event = hit ? 'lit' : 'miss';
  }
  round.time += STEP;
  round.x += round.way * paceOf(round.level) * STEP;
  if (round.x * round.way < 1) return;
  round.x = round.way;
  round.way = -round.way;
  round.used = false;
  round.swing++;
  round.over = round.swing >= round.level.swings;
}

export const isWon = (round) => round.over && round.lit >= round.level.need;

/** The test drivers, and by how many seconds each may touch too early or too late. */
export const STYLES = { careful: 0.09, average: 0.16, hurried: 0.3 };

/** Plays by itself: gives (round) => whether to touch now. */
export function driverOf(style, seed) {
  const chance = randomFrom(seed);
  let [swing, aim] = [-1, 0];
  return (round) => {
    if (round.swing !== swing) {
      swing = round.swing;
      aim = (chance() * 2 - 1) * STYLES[style] * paceOf(round.level);
    }
    return !round.used && round.x * round.way >= aim;
  };
}
