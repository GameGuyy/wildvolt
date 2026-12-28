// Judges the vehicles of a game: whether they differ, and whether a dearer one is worth its stars.
import { apart, at, pairs, q } from './checks-tools.mjs';

/** How much slower a dearer car must be before it is worth a word: test times differ a little anyway. */
const SLOWER = 1.03;
const HANDLING = ['pull', 'grip', 'drift', 'nitro'];

export function checkVehicles(game, results, find, tell) {
  const line = (car, key) => at(find.at('car', car.name, key));
  const count = game.cars.length;
  for (const [a, b] of pairs(game.cars)) {
    if (Math.abs(a.speed - b.speed) < 8 && HANDLING.every((key) => Math.abs(a[key] - b[key]) < 0.12)) {
      tell('WARN', `cars ${q(a.name)} and ${q(b.name)} drive alike`, `make one of them the best at something: speed, grip, drift or nitro (${line(b, 'speed')})`);
    }
    if (a.body === b.body && apart(a.paint, b.paint) < 90) {
      tell('WARN', `cars ${q(a.name)} and ${q(b.name)} look alike`, `another body or a very different paint (${line(b, 'body')})`);
    }
  }
  const start = game.cars.find(({ name }) => name === game.startCar);
  game.cars.forEach((car, i) => {
    if (!results.solo.length) return;
    const better = game.cars.findIndex((other, j) => other.stars < car.stars && results.solo[j] * SLOWER < results.solo[i]);
    if (better >= 0 && car !== start) {
      tell('WARN', `car ${q(car.name)} needs ${car.stars} stars but was slower (${results.solo[i]} s) than ${q(game.cars[better].name)} (${results.solo[better]} s) on race ${results.races.findIndex(({ long }) => !long) + 1}`,
        `more speed or grip, or fewer stars (${line(car, 'speed')})`);
    }
    const inTime = 2 * (game.races.length - 1);
    if (game.rewards && game.races.length > 1 && car.stars > inTime) {
      tell('FAIL', `car ${q(car.name)} opens only after the last race for a player who comes in second, with ${car.stars} stars`, `at most ${inTime} stars (${line(car, 'stars')})`);
    } else if (count > 1 && game.races.length > 1 && car.stars > 3 * (game.races.length - 1)) {
      tell('WARN', `car ${q(car.name)} opens only after every race is won`, `at most ${3 * (game.races.length - 1)} stars (${line(car, 'stars')})`);
    }
  });
}
