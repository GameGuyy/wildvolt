// What a project from before the rewards says and does: compiled, raced and judged. Run by itself against an older build of
// the section it wrote expected.json; the test holds that nothing in it has changed since.
import { readFileSync, readdirSync } from 'node:fs';
import { drive } from '../../rules/drivers.mjs';
import { createRace, fingerprint, stepRace } from '../../rules/sim.mjs';

const folder = new URL('./', import.meta.url);
const read = (name) => readFileSync(new URL(name, folder), 'utf8').replace(/\r\n/g, '\n');
export const files = readdirSync(folder).filter((name) => name.endsWith('.wv')).sort().map((name) => ({ name, text: read(name) }));
export const expected = () => JSON.parse(read('expected.json'));

/** What the commands say of this project, line by line. */
export function repliesOf(section) {
  const { game, problems } = section.compile(files);
  const results = section.test(game, null, Infinity);
  return { game, problems, about: section.describe(game), told: section.tell(game, results), judged: section.judge(game, results, files) };
}

/** The state of every race after 20 seconds and at its end. */
export function racesOf(game) {
  return game.races.map((_, index) => ['careful', 'average'].map((style, i) => {
    const race = createRace(game, index, { seed: 3 + i, car: (index + i) % game.cars.length });
    let early = 0;
    while (race.phase !== 'finished') {
      stepRace(race, drive(race, 0, style));
      if (race.steps === 1200) early = fingerprint(race);
    }
    return [early, fingerprint(race)];
  }));
}
