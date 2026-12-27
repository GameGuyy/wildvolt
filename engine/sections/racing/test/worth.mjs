// What one upgrade step is worth: percent of the time of a race, for the careful driver, as a mean of all races of the
// sample. The three test files next to it hold one line each, so that they can run side by side.
import { drive } from '../rules/drivers.mjs';
import { walk } from '../rules/plan.mjs';
import { LINES, MOST_STEPS, NO_STEPS } from '../rules/rewards.mjs';
import { createRace, stepRace } from '../rules/sim.mjs';
import { game } from './sample.mjs';

function seconds(index, car, steps, seeds) {
  let sum = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const race = createRace(game, index, { seed, car, steps });
    while (race.phase !== 'finished' && race.time < 300) stepRace(race, drive(race, 0, 'careful'));
    sum += race.time;
  }
  return sum;
}

/** The worth of steps 1, 2 and 3 of a line, when the other two lines have `others` steps. */
export function worthOf(line, others, seeds) {
  const rows = walk(game, 'second').slice(0, game.races.length);
  const base = Object.fromEntries(LINES.map((each) => [each, others]));
  const times = Array.from({ length: MOST_STEPS + 1 }, (_, step) => (
    rows.map(({ index, car }) => seconds(index, car, { ...NO_STEPS, ...base, [line]: step }, seeds))
  ));
  return times.slice(1).map((own, step) => {
    const each = own.map((time, race) => 100 * (1 - time / times[step][race]));
    return each.reduce((sum, value) => sum + value, 0) / each.length;
  });
}
