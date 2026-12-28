// Judges a playtest: what stops the game from working (FAIL), and what would make it worse than it could be (WARN).
// Every finding names the place in the source and a change that helps. The roads and their looks are judged here, races and
// vehicles in files of their own.
import { checkRaces, judgeOf } from './checks-races.mjs';
import { apart, at, by, pairs, q, rgb } from './checks-tools.mjs';
import { checkVehicles } from './checks-vehicles.mjs';
import { roadOf } from './playtest.mjs';
import { piecesOf } from './road.mjs';

/** Wall hits and crashes in one piece of road, for each lap by the careful and the average driver. */
const TOO_ROUGH = 0.5;
/** The same for a shortcut: squeezing into one often brushes its wall. */
const TOO_ROUGH_FORK = 1.2;
/** Tracks whose bends differ less than this, on average, feel like one. */
const SAME_ROAD = 0.35;

const sum = (list) => list.reduce((total, value) => total + value, 0);

/** Words of real brands and games. Only the plain ones: this is a reminder, not a full list. */
const BRANDS = new RegExp(`\\b(${[
  'ferrari', 'lamborghini', 'porsche', 'bugatti', 'mclaren', 'koenigsegg', 'pagani', 'aston martin', 'maserati', 'bmw', 'audi',
  'mercedes', 'toyota', 'nissan', 'honda', 'mazda', 'subaru', 'mitsubishi', 'ford', 'chevrolet', 'corvette', 'camaro', 'dodge',
  'tesla', 'jaguar', 'lotus', 'volkswagen', 'hyundai', 'supra', 'huracan', 'aventador', 'chiron', 'veyron', 'asphalt',
  'need for speed', 'forza', 'gran turismo', 'mario kart',
].join('|')})\\b`, 'i');

const brightness = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [low, high] = [brightness(a), brightness(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

/** Looks at each track with everything that happened on it, in all its races. */
function checkTracks(game, results, find, tell) {
  for (const def of game.tracks) {
    const numbers = game.races.flatMap((race, i) => (race.track === def.name && results.races[i].runs.length ? [i] : []));
    if (!numbers.length) continue;
    const { track } = roadOf(game, game.races[numbers[0]]);
    const pieces = piecesOf(game, game.races[numbers[0]]);
    const where = (index) => at(find.piece(def.name, index));
    const runs = numbers.flatMap((i) => results.races[i].runs);
    const total = (key, number) => sum(runs.map((run) => run[key][number] ?? 0));
    const title = `track ${q(def.name)}`;
    const judged = numbers.map((i) => judgeOf(game.races[i]));

    const tries = sum(numbers.map((i) => by(results.races[i].runs, 'careful', 'average').length * (track.loop ? game.races[i].laps : 1)));
    const rough = new Map();
    for (const run of by(runs, 'careful', 'average')) {
      for (const s of [...run.crashes, ...run.walls]) {
        const { index } = pieces.at(s);
        rough.set(index, (rough.get(index) ?? 0) + 1);
      }
    }
    for (const [index, hit] of rough) {
      const piece = def.pieces[index];
      if (hit / tries <= (piece.kind === 'fork' ? TOO_ROUGH_FORK : TOO_ROUGH)) continue;
      tell('WARN', `${title}: cars hit the wall ${(hit / tries).toFixed(1)} times a lap in ${pieces.name(index)}`,
        `${piece.kind === 'turn' ? `a radius above ${piece.radius}, more bank` : 'a gentler bend before it'} or a wider road (${where(index)})`);
    }

    track.ramps.forEach((ramp, n) => {
      const index = def.pieces.flatMap((piece, i) => (piece.kind === 'ramp' ? [i] : []))[n];
      const jumps = total('jumps', n);
      if (!jumps) tell('WARN', `${title}: nobody ever jumped from ${pieces.name(index)}`, `move it to a straight that the cars reach at speed (${where(index)})`);
      else if (ramp.spin !== 'none' && total('tricks', n) < jumps * 0.3) {
        tell('WARN', `${title}: cars leave ${pieces.name(index)} too low to do its ${ramp.spin}`, `more height for its length, or a longer straight before it (${where(index)})`);
      }
    });
    track.forks.forEach((fork, n) => {
      const index = def.pieces.flatMap((piece, i) => (piece.kind === 'fork' ? [i] : []))[n];
      const pads = fork.path.boosts;
      const unused = pads.filter((_, i) => !total('pads', `fork ${n}.${i}`)).length;
      if (total('forks', n) && unused) {
        tell('WARN', `${title}: nobody drove over ${pads.length === 1 ? 'the boost' : `${unused} of the ${pads.length} boosts`} in ${pieces.name(index)}`, `put boosts nearer to the middle of the shortcut (${where(index)})`);
      }
      if (!total('forks', n)) tell('WARN', `${title}: no car ever got into the shortcut ${pieces.name(index)}`, `a straight before it, or a wider shortcut (${where(index)})`);
    });
    const missed = track.boosts.flatMap((pad, n) => (total('pads', n) ? [] : [pad]));
    if (missed.length) {
      const { index } = pieces.at(missed[0].s);
      tell('WARN', `${title}: nobody drove over ${missed.length === 1 ? 'the boost' : `${missed.length} of the boosts, the first`} in ${pieces.name(index)}`, `put boosts on straights or in the middle of long bends (${where(index)})`);
    }
    if (judged.some(({ drifts }) => drifts) && !sum(by(runs, 'careful', 'average').map((run) => run.drifts))) {
      tell('WARN', `${title}: nobody drifted, so nitro fills slowly`, `add bends of 60 degrees or more with a radius of 60 to 110 (${at(find.at('track', def.name))})`);
    }
    const dull = pieces.dullest();
    if (dull.long > Math.min(...judged.map(({ bends }) => bends || Infinity))) tell('WARN', `${title}: ${Math.round(dull.long)} m with no bend, ramp or shortcut from ${pieces.name(dull.index)} on`, `break it up with a bend or a ramp (${where(dull.index)})`);
  }

  const used = game.tracks.filter((def) => game.races.some((race) => race.track === def.name));
  for (const [a, b] of pairs(used)) {
    const [one, two] = [a, b].map((def) => piecesOf(game, game.races.find((race) => race.track === def.name)));
    if (one.unlike(two) < SAME_ROAD) {
      tell('WARN', `tracks ${q(a.name)} and ${q(b.name)} have nearly the same road`, `change the order, side and size of the bends in one (${at(find.at('track', b.name))})`);
    }
  }
}

function checkLooks(game, find, tell) {
  const looks = Object.values(game.looks).filter(({ name }) => game.tracks.some((track) => track.look === name));
  if (game.tracks.length > 1 && looks.length === 1) {
    tell('WARN', `all tracks use the look ${q(looks[0].name)}`, `write another look with other colours, time and weather, and use it for a track (${at(find.at('look', looks[0].name))})`);
  }
  for (const [a, b] of pairs(looks)) {
    if (a.time === b.time && a.weather === b.weather && ['sky', 'horizon', 'ground'].every((key) => apart(a[key], b[key]) < 60)) {
      tell('WARN', `looks ${q(a.name)} and ${q(b.name)} are hard to tell apart`, `another time or weather, or other sky and ground colours (${at(find.at('look', b.name))})`);
    }
  }
  for (const look of looks) {
    const line = (key) => at(find.at('look', look.name, key));
    if (contrast(look.line, look.road) < 2) tell('WARN', `look ${q(look.name)}: the lines hardly show on the road`, `a lighter line or a darker road (${line('line')})`);
  }
}

/** All findings of a finished playtest, the worst first: { level, text }[]. `find` is what `makeFinder` gives. */
export function judge(game, results, find) {
  const found = [];
  const tell = (level, text, fix) => found.push({ level, text: `${text} -> ${fix}` });
  checkRaces(game, results, find, tell);
  checkTracks(game, results, find, tell);
  checkLooks(game, find, tell);
  checkVehicles(game, results, find, tell);
  // Not tracks and races: a ford or a lotus there is mostly a real ford or lotus.
  const named = [['game', { name: game.title }], ...game.cars.map((car) => ['car', car])];
  for (const [type, { name }] of named) {
    if (BRANDS.test(name)) tell('WARN', `${type} ${q(name)} is named after a real brand or game`, `a name of your own (${at(find.at(type, name))})`);
  }
  return found.sort((a, b) => (a.level === b.level ? 0 : a.level === 'FAIL' ? -1 : 1));
}
