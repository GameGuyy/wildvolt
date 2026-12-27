// The racing section: everything the commands need to make and test a racing game.
import { compile } from '../../src/lang.mjs';
import { buildGame } from '../../src/page.mjs';
import { judge } from './checks.mjs';
import guide from './guide.md';
import { MOST_MAPS, carSheet, drivingSheet, mapSheet } from './pictures.mjs';
import { LONGEST, STYLES, middle, playtest, starsFor } from './playtest.mjs';
import { compileAll, makeFinder, mistakesIn } from './source.mjs';
import { starter } from './starter.mjs';

const q = (text) => JSON.stringify(text);
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const mean = (list) => list.reduce((sum, value) => sum + value, 0) / Math.max(1, list.length);

/** The parts of a game without their names, so that a renamed starter is still the starter. */
function partsOf(game) {
  const bare = (type) => ({ name, ...rest }) => `${type} ${JSON.stringify(rest)}`;
  return [
    ...Object.values(game.looks).map(bare('look')), ...game.cars.map(bare('car')),
    ...game.tracks.map(({ name, look, ...road }) => `track ${JSON.stringify(road)}`),
    ...game.races.map(({ name, track, ...rest }) => `race ${JSON.stringify(rest)}`),
  ];
}

function tell(game, results) {
  const races = results.races.reduce((sum, { runs }) => sum + runs.length, 0);
  const lines = [
    `Really raced: ${races} races with the rules and physics of the finished game. ${count(game.races.length, 'race')}, each ${count(results.rounds, 'time')} by 3 test drivers:`,
    'careful is a good player, average is most people, hurried is a beginner who goes too fast.',
  ];
  let stars = 0;
  results.races.forEach(({ car, runs, won, long }, i) => {
    const race = game.races[i];
    const head = `  ${i + 1} ${q(race.name)} on ${q(race.track)}, car ${q(car)}`;
    stars += won;
    if (long || !runs.length) {
      lines.push(`${head}: not raced`);
      return;
    }
    const wins = STYLES.map((style) => {
      const own = runs.filter((run) => run.style === style);
      return `${style} ${own.filter(({ place }) => place === 1).length}/${own.length}`;
    });
    const good = runs.filter(({ style }) => style !== 'hurried');
    const each = (key) => Math.round(mean(good.map((run) => (Array.isArray(run[key]) ? run[key].length : run[key]))) * 10) / 10;
    lines.push(`${head}: ${Math.round(middle(runs.filter(({ style }) => style === 'average').map(({ time }) => time)))} s. Wins: ${wins.join(', ')}. `
      + `In one race: ${each('drifts')} drifts, ${each('bursts')} nitro, ${each('knockouts')} knockouts, ${each('changes')} place changes, ${each('crashes')} crashes`);
  });
  lines.push(`An average player ends with about ${stars} of ${game.races.length * starsFor(1)} stars.`);
  const raced = results.races.findIndex(({ runs }) => runs.length);
  if (raced >= 0) lines.push(`Race ${raced + 1} by the careful driver in each car: ${game.cars.map(({ name }, i) => `${q(name)} ${results.solo[i]} s`).join(', ')}.`);
  return lines;
}

function pictures(game, results, files, part) {
  const car = (index) => results.races[index]?.car ?? game.startCar;
  const made = [];
  const driving = drivingSheet(game, car, part);
  if (driving) made.push({ name: part ? 'drive-one' : 'drive', png: driving.png, about: `as the player sees it: ${driving.shown.join(', ')}` });
  const maps = mapSheet(game, makeFinder(files), part);
  if (maps) {
    const left = maps.left.length ? `. Not shown, as only ${MOST_MAPS} fit: ${maps.left.map(q).join(', ')}` : '';
    made.push({ name: part ? 'map-one' : 'maps', png: maps.png, about: `tracks from above with their heights; the numbers are lines in the source${left}` });
  }
  if (!part) made.push({ name: 'cars', png: carSheet(game).png, about: 'all cars' });
  return made;
}

export const racing = {
  kind: 'racing',
  about: '3D arcade racing: cars, ramps, drifts, nitro, shortcuts, knockouts, rivals, stars and a garage',
  guide,
  starter,
  mistakes: mistakesIn,
  compile: compileAll,
  describe: (game) => [
    count(game.cars.length, 'car'), count(game.tracks.length, 'track'), count(Object.keys(game.looks).length, 'look'), count(game.races.length, 'race'),
  ].join(', '),
  plain(game, title) {
    const parts = partsOf(game);
    const old = new Set(partsOf(compile(starter(title)).game));
    return { same: parts.filter((part) => old.has(part)).length, all: parts.length };
  },
  test: playtest,
  tell,
  judge: (game, results, files) => judge(game, results, makeFinder(files)),
  parts: (game) => game.tracks.filter(({ name }) => game.races.some(({ track }) => track === name)).map(({ name }) => name),
  pictures,
  unknown: 'how the driving feels in the hand, how it looks, sounds and runs on the phone (frame rate), and whether it is fun. '
    + `The pictures are drawn by the kit, close to the phone's but simpler. No race over ${LONGEST} s is tested.`,
  page: buildGame,
};
