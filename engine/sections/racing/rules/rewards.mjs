// The numbers behind coins and upgrades: what a race pays, what a step costs, what it does to a car, and how fast the
// rivals of a race may be. The race, the page and the kit all use this file.
import { clamp } from '../../../core/maths.mjs';

/** The three things that can be upgraded. They belong to the player, not to a car. */
export const LINES = ['engine', 'tyres', 'nitro'];
export const MOST_STEPS = 3;
export const NO_STEPS = { engine: 0, tyres: 0, nitro: 0 };

/** What each step adds. A test holds that no step is worth less than 0.8 percent of the time of a race. */
export const STEP = {
  top: 0.015, pull: 0.06, // engine
  keep: 0.025, fill: 0.15, push: 0.2, // tyres: speed kept in a drift, nitro earned by it, and the push at its end
  burst: 0.1, long: 0.09, // nitro
};

/** The top speed that a player brings to a race, as on the dial. */
export const topOf = (car, steps = NO_STEPS) => car.speed * (1 + STEP.top * steps.engine);

/** The least share of the player's own speed that rivals have, in each round. */
const LEAST = [0.95, 0.98];
/** What the rivals of a race lose after none, one, two and three finishes there without a star. */
const MERCY = [0, 0.035, 0.07, 0.105];
export const MOST_MISSES = MERCY.length - 1;
/**
 * What they gain after none, one, two and three first places in a row, so that a winner has a race. One alone changes
 * nothing: somebody who wins now and then would lose the next race by it.
 */
const CHASED = [0, 0, 0.035, 0.07];
export const MOST_WINS = CHASED.length - 1;

/**
 * How fast the rivals of a race are, as on the dial. Each race has a speed of its own (`pace`, one for each round), so
 * a better car or engine counts in full. Who brings less than the race was planned for meets the same `share` of the
 * own speed as everybody, never more; who brings much more still meets rivals close behind. Where a star was missed,
 * `wins` count for nothing.
 */
export function rivalSpeed(race, brought, round = 1, misses = 0, wins = 0) {
  const share = race.share[round - 1];
  const speed = clamp(race.pace[round - 1], brought * Math.min(share, LEAST[round - 1]), brought * share);
  return speed * (misses ? 1 - MERCY[Math.min(MOST_MISSES, misses)] : 1 + CHASED[Math.min(MOST_WINS, wins)]);
}

/** The price of the next step of a line, or 0 when it has them all. */
export const priceOf = (game, steps, line) => game.rewards.prices[steps[line]] ?? 0;

/**
 * What a finished race pays: { place, skill, goal, all }. `goal` is true only when the goal was met for the first time.
 * Clean drifts and perfect nitros count up to a limit, so that nobody has to drive for coins.
 */
export function payFor(game, { place, drifts = 0, perfects = 0, goal = false, round = 1 }) {
  const { pay, clean, perfect, most, goal: prize, again } = game.rewards;
  const times = round > 1 ? again : 1;
  const out = {
    place: Math.round(pay[Math.min(place, pay.length) - 1] * times),
    skill: Math.round(Math.min(most, drifts * clean + perfects * perfect) * times),
    goal: goal ? Math.round(prize * times) : 0,
  };
  return { ...out, all: out.place + out.skill + out.goal };
}
