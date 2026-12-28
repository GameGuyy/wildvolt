// The numbers behind stars, coins and upgrades: what a race is worth, what it pays, what a step costs, what it does to a car,
// and how fast the rivals of a race may be. The race, the page and the kit all use this file.
import { clamp } from '../../../core/maths.mjs';

// ---- What a race is worth ----

export const MOST_STARS = 3;
/** The stars of a place. Only the referee asks, and who plans a race that nobody has driven yet: a driven one has its `result`. */
export const starsFor = (place) => (place > 0 ? Math.max(0, MOST_STARS + 1 - place) : 0);

/** What the best of a race is kept in. A race that says nothing else has a time. */
export const TIME = { of: 'time', better: 'less' };
/** The best of a race as it may be kept, to a thousandth, or 0 for none and for what makes no sense. */
export function bestIn({ measure = TIME }, value) {
  let most = 36000; // ten hours
  /*! [rule:measure */
  if (measure.of !== 'time') most = 1e9; // points or metres
  /*! ]rule:measure */
  return Number.isFinite(value) && value > 0 && value < most ? Math.round(value * 1000) / 1000 : 0;
}
/** Is `value` better than the best so far? 0 is none. */
export function isBetter({ measure = TIME }, value, best) {
  /*! [rule:measure */
  if (measure.better === 'more') return value > best;
  /*! ]rule:measure */
  return value > 0 && (!best || value < best);
}

// ---- Steps ----

/*! [coins:on */
/** The three things that can be upgraded. They belong to the player, not to a car. */
export const LINES = ['engine', 'tyres', 'nitro'];
export const MOST_STEPS = 3;
/*! ]coins:on */
export const NO_STEPS = { engine: 0, tyres: 0, nitro: 0 };

/** What each step adds. A test holds that no step is worth less than 0.8 percent of the time of a race. */
export const STEP = {
  top: 0.015, pull: 0.06, // engine
  keep: 0.025, fill: 0.15, push: 0.2, // tyres: speed kept in a drift, nitro earned by it, and the push at its end
  burst: 0.1, long: 0.09, // nitro
};

/** The top speed that a player brings to a race, as on the dial. */
export const topOf = (car, steps = NO_STEPS) => car.speed * (1 + STEP.top * steps.engine);

// ---- Rivals ----

/** The least share of the player's own speed that rivals have, in each round. */
const LEAST = [0.95, 0.98];
/** What the rivals of a race lose after none, one, two and three finishes there without a star. */
const MERCY = [0, 0.035, 0.07, 0.105];
export const MOST_MISSES = MERCY.length - 1;
/** What they gain for each first place in a row before, so that a winner has a race, and how many of those count. */
const CHASED = 0.01;
export const MOST_WINS = 3;

/**
 * How fast the rivals of a race are, as on the dial. Each race has a speed of its own (`pace`, one for each round), so
 * a better car or engine counts in full. Who brings less than the race was planned for meets the same `share` of the
 * own speed as everybody, never more; who brings much more still meets rivals close behind. Where a star was missed,
 * `wins` count for nothing.
 */
export function rivalSpeed(race, brought, round = 1, misses = 0, wins = 0) {
  const share = race.share[round - 1];
  const speed = clamp(race.pace[round - 1], brought * Math.min(share, LEAST[round - 1]), brought * share);
  return speed * (misses ? 1 - MERCY[Math.min(MOST_MISSES, misses)] : 1 + CHASED * Math.min(MOST_WINS, wins));
}

/*! [coins:on */
// ---- Money ----

/** The price of the next step of a line, or 0 when it has them all. */
export const priceOf = (game, steps, line) => game.rewards.prices[steps[line]] ?? 0;

/**
 * What a finished race pays: { place, skill, goal, all }. It goes by the stars, so a race without one pays like the last
 * place. `goal` is true only when the goal was met for the first time. Clean drifts and perfect nitros count up to a limit,
 * so that nobody has to drive for coins. What is no number counts as nothing.
 */
export function payFor(game, { place, stars = starsFor(place), drifts, perfects, goal = false, round = 1 }) {
  const { pay, clean, perfect, most, goal: prize, again } = game.rewards;
  const times = round > 1 ? again : 1;
  const rank = MOST_STARS - Math.min(MOST_STARS, Math.max(0, Math.floor(stars) || 0));
  const out = {
    place: Math.round(pay[Math.min(rank, pay.length - 1)] * times),
    skill: Math.round(Math.min(most, (drifts || 0) * clean + (perfects || 0) * perfect) * times),
    goal: goal ? Math.round(prize * times) : 0,
  };
  return { ...out, all: out.place + out.skill + out.goal };
}
/*! ]coins:on */
