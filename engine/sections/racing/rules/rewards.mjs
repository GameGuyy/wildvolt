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

/**
 * How fast the rivals of a race are, as on the dial. Each race has a speed of its own (`pace`, one for each round), so
 * a better car or engine counts in full. Only far from it the player's own speed takes over: a race is never a walk and never lost before it starts.
 */
export function rivalSpeed(race, brought, round = 1) {
  const more = round > 1 ? 0.03 : 0;
  return clamp(race.pace[round - 1], brought * (0.95 + more), brought * (1.02 + more));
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
