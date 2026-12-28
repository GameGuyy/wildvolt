// The racing section: everything the commands need to make and test a racing game.
import { blocksIn, compile } from './rules/lang.mjs';
import { buildGame } from './page.mjs';
import { judge } from './kit/checks.mjs';
import guide from './guide.md';
import looks from './looks.md';
import { MOST_MAPS, carSheet, drivingSheet, mapSheet } from './kit/pictures.mjs';
import { LONGEST, STYLES, middle, playtest } from './kit/playtest.mjs';
import { judgeScreens, screenPictures } from './kit/screens.mjs';
import { tables } from './kit/tables.mjs';
import { MOST_STARS } from './rules/rewards.mjs';
import { compileAll, makeFinder, mistakesIn } from './kit/source.mjs';
import { starter } from './kit/starter.mjs';
import { LIGHTS, NAMED_PAINTS, aboutStyle } from './kit/style.mjs';

const q = (text) => JSON.stringify(text);
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const mean = (list) => list.reduce((sum, value) => sum + value, 0) / Math.max(1, list.length);

/** The parts of a game without their names, so that a renamed starter is still the starter. */
function partsOf(game) {
  const bare = (type) => ({ name, ...rest }) => `${type} ${JSON.stringify(rest)}`;
  return [
    ...Object.values(game.looks).map(bare('look')), ...game.cars.map(bare('car')),
    ...game.tracks.map(({ name, look, ...road }) => `track ${JSON.stringify(road)}`),
    // Not what the kit works out: that changes with any car.
    ...game.races.map(({ name, track, share, pace, gear, goals, ...rest }) => `race ${JSON.stringify(rest)}`),
  ];
}

function tell(game, results) {
  const races = results.races.reduce((sum, { runs }) => sum + runs.length, 0);
  const more = results.races.reduce((sum, { extra = {} }) => sum + Object.values(extra).reduce((all, list) => all + list.length, 0), 0);
  const lines = [
    `Really raced: ${races} races with the rules and physics of the finished game. `
    + `${count(game.races.length, 'race')}, each ${count(results.rounds, 'time')} by 3 test drivers${more ? `, and ${more} more for the tables of coins below` : ''}:`,
    'careful stands for a good player, average for most people, hurried for a beginner who goes too fast.',
    ...(results.rounds === 1 ? ['This game is so large that each driver drove each race only once: a win or a loss may be luck.'] : []),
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
      return `${style} ${own.filter(({ stars }) => stars === MOST_STARS).length}/${own.length}`;
    });
    const good = runs.filter(({ style }) => style !== 'hurried');
    const each = (key) => Math.round(mean(good.map((run) => (Array.isArray(run[key]) ? run[key].length : run[key]))) * 10) / 10;
    lines.push(`${head}: ${Math.round(middle(runs.filter(({ style }) => style === 'average').map(({ time }) => time)))} s. Wins: ${wins.join(', ')}. `
      + `In one race: ${each('drifts')} drifts, ${each('bursts')} nitro, ${each('knockouts')} knockouts, ${each('changes')} place changes, ${each('crashes')} crashes`);
  });
  lines.push(`The average driver ends with about ${stars} of ${game.races.length * MOST_STARS} stars.`);
  const raced = results.races.findIndex(({ runs }) => runs.length);
  if (raced >= 0) lines.push(`Race ${raced + 1} by the careful driver in each car: ${game.cars.map(({ name }, i) => `${q(name)} ${results.solo[i]} s`).join(', ')}.`);
  if (game.rewards) lines.push(...tables(game, results));
  return lines;
}

/** Everything on a map that comes from the source, with the line numbers that are written beside the road. */
const mapKey = (game, find) => game.races.map(({ track }) => {
  const def = game.tracks.find(({ name }) => name === track);
  return [def, def.pieces.map((_, i) => find.piece(track, i).line)];
});

/**
 * The pictures to draw, the quickest first: { name, key, draw }[]. A picture with the same `key` as before would come out
 * the same. `draw(until)` gives { png, about, whole }; it draws less finely, or less, to be done by `until` (Date.now).
 */
function pictures(game, results, files, part) {
  const find = makeFinder(files);
  const car = (index) => results.races[index]?.car ?? game.startCar;
  const jobs = [{
    name: part ? 'map-one' : 'maps',
    key: [part, mapKey(game, find)],
    draw() {
      const maps = mapSheet(game, find, part);
      const left = maps.left.length ? `. Not shown, as only ${MOST_MAPS} fit: ${maps.left.map(q).join(', ')}` : '';
      return { png: maps.png, whole: true, about: `tracks from above with their heights; the numbers are lines in the source${left}` };
    },
  }];
  if (!part) {
    jobs.push({
      name: 'cars',
      key: [game.cars],
      draw(until) {
        const { png, whole } = carSheet(game, until);
        return { png, whole, about: whole ? 'all cars' : 'the first cars; there was no time for the rest' };
      },
    });
  }
  jobs.push({
    name: part ? 'drive-one' : 'drive',
    key: [part, game, results.races.map(({ car: used }) => used)],
    draw(until) {
      const { png, whole, shown } = drivingSheet(game, car, part, until);
      return { png, whole, about: `as the player sees it: ${shown.join(', ')}${whole ? '' : '; there was no time for more'}` };
    },
  });
  return jobs;
}

export default {
  kind: 'racing',
  about: '3D arcade racing: cars, ramps, drifts, nitro, shortcuts, knockouts, rivals, coins, upgrades, goals, stars and a garage',
  guide,
  pages: { looks },
  words: { name: 'Neon Coast', file: 'tracks.wv', topic: 'ramps', tested: 'The races are done now', part: 'one track' },
  starter,
  aboutStyle,
  mistakes: mistakesIn,
  blocks: blocksIn,
  compile: compileAll,
  describe: (game) => [
    count(game.cars.length, 'car'), count(game.tracks.length, 'track'), count(Object.keys(game.looks).length, 'look'), count(game.races.length, 'race'),
  ].join(', '),
  plain(game, title) {
    const parts = partsOf(game);
    // Which light and paint the starter had depends on what the person said, and nobody kept that.
    const painted = Object.keys(NAMED_PAINTS).filter((paint) => game.cars.some((car) => car.paint === NAMED_PAINTS[paint]));
    const wishes = LIGHTS.flatMap(({ name }) => ['', ...painted].map((paint) => `${name.replace('_', ' ')} ${paint}`));
    const old = new Set(wishes.flatMap((wish) => partsOf(compile(starter(title, wish), { kept: null }).game)));
    return { same: parts.filter((part) => old.has(part)).length, all: parts.length };
  },
  test: playtest,
  sofar(game, { races, open }) {
    const driven = [...races, ...(open ? [open] : [])].reduce((sum, { runs }) => sum + runs.length, 0);
    return `${count(driven, 'test race')} driven, ${races.length} of ${game.races.length} races of the game done`;
  },
  tell,
  judge: (game, results, files) => judge(game, results, makeFinder(files)),
  parts: (game) => game.tracks.filter(({ name }) => game.races.some(({ track }) => track === name)).map(({ name }) => name),
  pictures,
  screens: (game, files) => ({ ...judgeScreens(game, makeFinder(files)), pictures: screenPictures(game) }),
  unknown: 'how the driving feels in the hand, how it looks, sounds and runs on the phone (frame rate), and whether it is fun. '
    + `The pictures are drawn by the kit, close to the phone's but simpler. No race over ${LONGEST} s is tested.`,
  page: buildGame,
};
