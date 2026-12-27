// Judges a playtest: what stops the game from working (FAIL), and what would make it worse than it could be (WARN).
// Every finding names the place in the source and a change that helps.
import { LONGEST, middle, roadOf } from './playtest.mjs';
import { STUCK, middleOf, sumUp } from './person.mjs';
import { piecesOf } from './road.mjs';

const SHORT = 40;
const LONG = 200;
/** The same two for the first race of a game with rewards: a player should have the first coins within a minute. */
const FIRST_SHORT = 25;
const FIRST_LONG = 60;
/** Wall hits and crashes in one piece of road, for each lap by the careful and the average driver. */
const TOO_ROUGH = 0.5;
/** The same for a shortcut: squeezing into one often brushes its wall. */
const TOO_ROUGH_FORK = 1.2;
/** How much slower a dearer car must be before it is worth a word: test times differ a little anyway. */
const SLOWER = 1.03;
const DULL = 700;
/** Tracks whose bends differ less than this, on average, feel like one. */
const SAME_ROAD = 0.35;

const q = (name) => JSON.stringify(name);
const at = ({ file, line }) => (file ? `${q(file)} line ${line}` : 'the game');
const by = (runs, ...styles) => runs.filter(({ style }) => styles.includes(style));
const sum = (list) => list.reduce((total, value) => total + value, 0);

/** Words of real brands and games. Only the plain ones: this is a reminder, not a full list. */
const BRANDS = new RegExp(`\\b(${[
  'ferrari', 'lamborghini', 'porsche', 'bugatti', 'mclaren', 'koenigsegg', 'pagani', 'aston martin', 'maserati', 'bmw', 'audi',
  'mercedes', 'toyota', 'nissan', 'honda', 'mazda', 'subaru', 'mitsubishi', 'ford', 'chevrolet', 'corvette', 'camaro', 'dodge',
  'tesla', 'jaguar', 'lotus', 'volkswagen', 'hyundai', 'supra', 'huracan', 'aventador', 'chiron', 'veyron', 'asphalt',
  'need for speed', 'forza', 'gran turismo', 'mario kart',
].join('|')})\\b`, 'i');

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const apart = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
const brightness = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [low, high] = [brightness(a), brightness(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

const pairs = (list) => list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b]));

function checkRaces(game, results, find, tell) {
  results.races.forEach(({ car, long, runs, extra }, i) => {
    const race = game.races[i];
    const title = `race ${i + 1} ${q(race.name)}`;
    const line = (key) => at(find.at('race', race.name, key));
    const { def, track } = roadOf(game, race);
    // Laps can only be changed on a loop, and one lap is the least.
    const own = at(find.at('track', def.name));
    const shorter = track.loop && race.laps > 1 ? `fewer laps (${line('laps')})` : `a shorter track (${own})`;
    const longer = track.loop && race.laps < 10 ? `more laps (${line('laps')})` : `a longer track (${own})`;
    if (long) {
      tell('FAIL', `${title}: not raced, it would take about ${Math.round(long / 60)} minutes`, shorter);
      return;
    }
    const pieces = piecesOf(game, race);
    const place = (s) => at(find.piece(def.name, pieces.at(s).index));
    const out = runs.filter(({ finished }) => !finished);
    // A stuck car is the reason, an unfinished race only what follows from it.
    const stuck = runs.find((run) => run.stuck !== null);
    if (stuck) {
      const unfinished = out.length ? `, and ${out.length} of ${runs.length} test races were not finished` : '';
      tell('FAIL', `${title}: a car stood still at ${stuck.stuck} m${unfinished}`, `widen or straighten the road there (${place(stuck.stuck)})`);
    } else if (out.length) tell('FAIL', `${title}: ${out.length} of ${runs.length} test races were not finished in ${LONGEST} s`, shorter);
    if (out.length) return;

    const time = middle(by(runs, 'average').map((run) => run.time));
    const opening = i === 0 && Boolean(extra);
    if (time > LONG) tell('WARN', `${title}: takes ${Math.round(time)} s, long for a phone game`, `${shorter}; 60 to 150 s works best`);
    else if (opening && time > FIRST_LONG) tell('WARN', `${title}: takes ${Math.round(time)} s, long for the first race`, `${shorter}; a player should win the first coins within ${FIRST_LONG} s`);
    if (time < (opening ? FIRST_SHORT : SHORT)) tell('WARN', `${title}: over in ${Math.round(time)} s`, `${longer}; 60 to 150 s works best`);

    const wins = (style) => by(runs, style).filter((run) => run.place === 1).length / by(runs, style).length;
    const top = (style) => by(runs, style).filter((run) => run.place <= 3).length / by(runs, style).length;
    const { level, rivals } = race;
    const lower = level > 0 ? `lower level from ${level} to about ${Math.max(0, level - 0.2).toFixed(2)} (${line('level')})` : `gentler bends or a wider road (${own})`;
    // The level alone changes little: rivals follow the speed of the player's car.
    const harder = [
      ...(level < 0.85 ? [`raise level from ${level} to about ${Math.min(1, level + 0.25).toFixed(2)} (${line('level')})`] : []),
      ...(rivals < 7 ? [`${level < 0.85 ? '' : 'raise '}rivals from ${rivals} to ${Math.min(7, rivals + 2)} (${line('rivals')})`] : []),
    ].join(' and ') || `tighter bends in its track (${own})`;
    if (extra) {
      const won = (list) => list.filter(({ place }) => place === 1).length;
      const cannot = (who, list) => list && !won(list) && tell('FAIL', `${title}: ${who} never won in ${list.length} tries by the careful driver`, `${lower}, or let a quicker car open earlier`);
      if (wins('careful') === 0) cannot('a player who was always second before', by(runs, 'careful'));
      else {
        cannot('a player who won everything before', extra.first);
        cannot('in the second round, a player who was always second', extra.again);
      }
      if (extra.plain && won(extra.plain) * 2 >= extra.plain.length) {
        tell('FAIL', `${title}: too easy, a driver without drift and nitro won ${won(extra.plain)} of ${extra.plain.length} tries`, harder);
      }
    }
    if (extra && wins('careful') === 0) return;
    if (top('careful') === 0) {
      tell('FAIL', `${title}: too hard, not even the careful driver came in the first three with ${q(car)}`, `${lower}, or let a quicker car open earlier`);
    } else if (wins('careful') === 0) {
      tell('WARN', `${title}: too hard, the careful driver never won with ${q(car)}`, `${lower}, or let a quicker car open earlier`);
    } else if (top('average') === 0) {
      tell('WARN', `${title}: too hard, the average driver never came in the first three with ${q(car)}`, lower);
    } else if (i === 0 && top('average') < 0.5) {
      tell('WARN', `${title}: hard for a first race, the average driver came in the first three in ${Math.round(top('average') * 100)}% of tries`, lower);
    } else if (i >= Math.max(1, game.races.length / 2) && wins('hurried') >= 0.7) {
      tell('WARN', `${title}: too easy, even the hurried driver won ${Math.round(wins('hurried') * 100)}% of tries with ${q(car)}`, harder);
    }
  });

  const person = results.people && middleOf(results.people);
  if (person && sumUp(person).stuck) {
    const last = person.rows.slice(-STUCK);
    const { index } = last[0];
    const { name, level } = game.races[index];
    const fix = level > 0 ? `lower level from ${level} to about ${Math.max(0, level - 0.2).toFixed(2)} (${at(find.at('race', name, 'level'))})` : `gentler bends or a wider road (${at(find.at('track', game.races[index].track))})`;
    tell('FAIL', `race ${index + 1} ${q(name)}: a person who makes mistakes is stuck, ${STUCK} finishes one after the other without a star (places ${last.map(({ place }) => place).join(', ')})`,
      `${fix}${game.rewards.help === false ? ', or take help: no out of the rewards' : ''}`);
  }

  if (game.races.length > 2 && game.races.at(-1).level <= game.races[0].level) {
    const { name } = game.races.at(-1);
    tell('WARN', `the last race ${q(name)} has level ${game.races.at(-1).level}, no higher than the first`, `let level rise from race to race, as from 0.2 to 0.9 (${at(find.at('race', name, 'level'))})`);
  }
  const told = new Set();
  for (const a of game.races) {
    const alike = game.races.filter((b) => !told.has(b) && a.track === b.track && a.laps === b.laps && a.rivals === b.rivals && Math.abs(a.level - b.level) < 0.1);
    if (told.has(a) || alike.length < 2) continue;
    for (const race of alike) told.add(race);
    const names = alike.map(({ name }) => q(name));
    const which = names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
    tell('WARN', `races ${which} are the same race`, `another track, or other laps, rivals and level (${at(find.at('race', alike[1].name))})`);
  }
}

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
    if (!sum(by(runs, 'careful', 'average').map((run) => run.drifts))) {
      tell('WARN', `${title}: nobody drifted, so nitro fills slowly`, `add bends of 60 degrees or more with a radius of 60 to 110 (${at(find.at('track', def.name))})`);
    }
    const dull = pieces.dullest();
    if (dull.long > DULL) tell('WARN', `${title}: ${Math.round(dull.long)} m with no bend, ramp or shortcut from ${pieces.name(dull.index)} on`, `break it up with a bend or a ramp (${where(dull.index)})`);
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

const HANDLING = ['pull', 'grip', 'drift', 'nitro'];

function checkCars(game, results, find, tell) {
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

/** All findings of a finished playtest, the worst first: { level, text }[]. `find` is what `makeFinder` gives. */
export function judge(game, results, find) {
  const found = [];
  const tell = (level, text, fix) => found.push({ level, text: `${text} -> ${fix}` });
  checkRaces(game, results, find, tell);
  checkTracks(game, results, find, tell);
  checkLooks(game, find, tell);
  checkCars(game, results, find, tell);
  // Not tracks and races: a ford or a lotus there is mostly a real ford or lotus.
  const named = [['game', { name: game.title }], ...game.cars.map((car) => ['car', car])];
  for (const [type, { name }] of named) {
    if (BRANDS.test(name)) tell('WARN', `${type} ${q(name)} is named after a real brand or game`, `a name of your own (${at(find.at(type, name))})`);
  }
  return found.sort((a, b) => (a.level === b.level ? 0 : a.level === 'FAIL' ? -1 : 1));
}
