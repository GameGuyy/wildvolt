// What a game with rewards needs besides its words: pay and prices, the speed of the rivals in each race, a goal for each
// race and a paint for each goal, and people to race against. The kit works all of it out while it compiles a game, so the
// page only holds the answers.
import { clamp } from '../../../core/maths.mjs';
import { STYLES, drive } from './drivers.mjs';
import { LINES, MOST_STEPS, NO_STEPS, payFor, priceOf, topOf } from './rewards.mjs';
import { createRace, stepRace } from './sim.mjs';
import { Watch } from './watch.mjs';

export const ROUNDS = [1, 2];
export const LONGEST_LINE = 40;

// ---- Pay and prices ----

/** They go together: with much more pay for the same prices all would be bought after one race. */
const MONEY = {
  few: { pay: [100, 75, 60, 50], goal: 20, clean: 1, perfect: 2, most: 20, prices: [60, 140, 280] },
  normal: { pay: [500, 375, 300, 250], goal: 100, clean: 5, perfect: 10, most: 100, prices: [250, 600, 1200] },
  many: { pay: [5000, 3750, 3000, 2500], goal: 1000, clean: 50, perfect: 100, most: 1000, prices: [2000, 5000, 10000] },
};
export const COINS = Object.keys(MONEY);
export const rewardsFor = (coins) => ({ coins, ...MONEY[coins], again: 1.5 });

// ---- What two kinds of player own by each race ----

/** Always second, with half of the goals; and the one who wins it all. `skill`: how much of the most they drive in. */
const PLAYERS = {
  second: { place: 2, skill: 0.5, goal: (index) => index % 2 === 1 },
  first: { place: 1, skill: 0.8, goal: () => true },
};
export const starsFor = (place) => Math.max(0, 4 - place);

/** The quickest car that this many stars open. */
export function carBy(game, stars) {
  const start = game.cars.find(({ name }) => name === game.startCar);
  return game.cars.reduce((best, car) => (car.stars <= stars && car.speed > best.speed ? car : best), start);
}

/**
 * Goes through a game as one of the two players, buying the cheapest step whenever there are coins for it:
 * [{ round, index, car, steps, stars, had, earned, buys, left, won }], one for each race of both rounds. `had` is what
 * was in the purse before the race, `won` the cars that its stars open.
 */
export function walk(game, player) {
  const { place, skill, goal } = PLAYERS[player];
  const { clean, most } = game.rewards;
  const rows = [];
  let steps = { ...NO_STEPS };
  let stars = 0;
  let left = 0;
  for (const round of ROUNDS) {
    game.races.forEach((_, index) => {
      const row = { round, index, car: carBy(game, stars).name, steps, stars, had: left, buys: [], won: [] };
      row.earned = payFor(game, { place, drifts: most * skill / clean, goal: goal(index), round }).all;
      left += row.earned;
      for (;;) {
        // The cheapest first, so all three lines grow together.
        const line = LINES.filter((each) => steps[each] < MOST_STEPS).sort((a, b) => steps[a] - steps[b])[0];
        if (!line || priceOf(game, steps, line) > left) break;
        left -= priceOf(game, steps, line);
        steps = { ...steps, [line]: steps[line] + 1 };
        row.buys.push(`${line} ${steps[line]}`);
      }
      const before = stars;
      if (round === 1) stars += starsFor(place);
      row.won = game.cars.filter((car) => car.stars > before && car.stars <= stars).map(({ name }) => name);
      row.left = left;
      rows.push(row);
    });
  }
  return rows;
}

// ---- The speed of the rivals ----

/** Percent of the top speed that the player brings who was always second. After each hard race comes an easier one. */
const shareFor = (level, index) => 94 + 8 * level + (index === 0 ? -0.6 : index === 1 ? 0.6 : index % 2 ? -0.7 : 0.7);
/** Round two goes from 98 to 103 where round one goes from 95 to 102. The first race of all is never above 97. */
const ofRound = (share, round, index) => (round === 1 ? clamp(share, 95, index ? 102 : 97) : 98 + clamp(share - 95, 0, 7) * 5 / 7);
/** Rivals never have the last step of tyres or nitro, so a player who bought all nine keeps something ahead of them. */
const MOST_GEAR = 2;

/**
 * Gives every race its `pace`, the dial of its rivals in both rounds, and their `gear`: the steps of tyres and nitro that
 * the same player has by then. Without it these two lines would beat the rivals by themselves.
 */
function setPaces(game) {
  const rows = walk(game, 'second');
  const { races } = game;
  races.forEach((race, index) => {
    race.share = ROUNDS.map((round) => Math.round(10 * ofRound(shareFor(race.level, index), round, index)) / 1000);
    race.pace = race.share.map((share, i) => {
      const { car, steps } = rows[i * races.length + index];
      return Math.round(10 * share * topOf(game.cars.find(({ name }) => name === car), steps)) / 10;
    });
    race.gear = ROUNDS.map((round) => {
      const { tyres, nitro } = rows[(round - 1) * races.length + index].steps;
      return [Math.min(tyres, MOST_GEAR), Math.min(nitro, MOST_GEAR)];
    });
  });
  return rows;
}

// ---- Goals ----

export const GOALS = ['no_walls', 'shortcuts', 'perfect_nitro', 'time', 'long_drift'];
/** The order in which the kit tries them, begun at another place in each race. */
const TRIED = ['perfect_nitro', 'time', 'no_walls', 'shortcuts', 'long_drift'];
/** Careful, and stays out of the narrow shortcuts: shows that a race can be driven without touching a wall. */
const TIDY = { ...STYLES.careful, shortcuts: 0 };
/** Tidy, and holds every drift until the bend is really over, or for as long as the road lets it. */
const SLIDER = { ...TIDY, react: 2, wobble: 0.02, drifts: 1, perfect: 0, nitro: 0.95, line: 0.2, holds: true };
/** Average, but never drifts and never touches nitro: from race 3 on this must not be enough to win. */
export const PLAIN = { ...STYLES.average, drifts: 0, perfect: 0, nitro: 2 };
/** The test driver that shows how a goal is met. */
export const goalDriver = (kind) => ({ no_walls: TIDY, long_drift: SLIDER }[kind] ?? 'careful');
const LONGEST_TRY = 200;

const tried = new Map();
/** What a test driver does in a race: { done, time, perfects, drift, clean, shortcuts }. The same race is driven only once. */
function tryRace(game, index, { car, steps, round }, style, seed = 1) {
  // Whoever drives only to see what happens by itself needs no full grid, and that takes half the time.
  const rivals = style === 'average' ? Math.min(2, game.races[index].rivals) : game.races[index].rivals;
  const race = { ...game.races[index], rivals };
  const track = game.tracks.find(({ name }) => name === race.track);
  const key = JSON.stringify([style, seed, round, car, steps, index, game.races.length, race.laps, rivals, race.level, race.pace, race.gear, track, game.cars, game.rivals]);
  if (tried.has(key)) return tried.get(key);
  const now = createRace({ ...game, races: game.races.map((other) => (other === game.races[index] ? race : other)) }, index, { seed, car, steps, round });
  const [clean, drift, shortcuts] = ['no_walls', 'long_drift', 'shortcuts'].map((kind) => new Watch(now, { kind, size: Infinity }));
  while (now.phase !== 'finished' && now.time < LONGEST_TRY) {
    stepRace(now, drive(now, 0, style));
    for (const watch of [clean, drift, shortcuts]) watch.note(now);
  }
  const out = {
    done: now.phase === 'finished', time: now.time, perfects: clean.perfects, drift: drift.at, clean: clean.met, shortcuts: shortcuts.met,
  };
  tried.set(key, out);
  return out;
}

/** Is a goal met by what a driver did? */
const meets = ({ kind, size }, { done, time, perfects, drift, clean, shortcuts }) => ({
  no_walls: clean, shortcuts, perfect_nitro: perfects >= size, time: done && time <= size, long_drift: drift >= size,
}[kind]);

/** The goal of this kind with the size that a good driver reaches in this race, or null when there is none. */
function goalOf(game, index, row, kind) {
  const hard = row.round > 1;
  const best = tryRace(game, index, row, goalDriver(kind));
  const again = () => tryRace(game, index, row, goalDriver(kind), 2);
  if (kind === 'no_walls') return best.clean && again().clean ? { kind } : null;
  if (kind === 'shortcuts') return best.shortcuts ? { kind } : null;
  if (kind === 'time') return best.done ? { kind, size: Math.round(best.time * 1.015) } : null;
  if (kind === 'perfect_nitro') {
    const size = clamp(Math.floor(best.perfects * (hard ? 0.75 : 0.6)), 2, hard ? 8 : 5);
    return best.perfects >= size ? { kind, size } : null;
  }
  const drift = Math.min(best.drift, again().drift);
  return drift >= 1.2 ? { kind, size: Math.floor(drift * (hard ? 1 : 0.95) * 10) / 10 } : null;
}
/** Does the average driver, who knows nothing of a goal, meet it by chance? 0 never, 1 the second time, 2 at once. */
function byChance(game, index, row, goal) {
  const lucky = (seed) => meets(goal, tryRace(game, index, row, 'average', seed));
  if (lucky(1)) return 2;
  return lucky(2) ? 1 : 0;
}

/** Gives every race a goal for each round. A goal that the author named and that cannot be met is told by `tell(index, text)`. */
function setGoals(game, rows, tell) {
  game.races.forEach((race, index) => {
    const goals = [];
    let before = game.races[index - 1]?.goals;
    for (const round of ROUNDS) {
      const row = rows[(round - 1) * game.races.length + index];
      let goal = null;
      if (race.goal && round === 1) {
        goal = goalOf(game, index, row, race.goal);
        if (!goal) tell(index, race.goal);
      }
      const start = index + (round - 1) * 2;
      const kinds = TRIED.map((_, n) => TRIED[(start + n) % TRIED.length]).filter((kind) => kind !== goals[0]?.kind);
      // Another one than in the race before, when there is a choice.
      kinds.sort((a, b) => (a === before?.[round - 1].kind) - (b === before?.[round - 1].kind));
      // Nobody should meet a goal by chance. Where every kind is met so, the one that is met least has to do.
      let least = 3;
      for (const kind of goal ? [] : kinds) {
        // These two have no size, so luck can be asked first, which saves a drive.
        if (least < 3 && ['no_walls', 'shortcuts'].includes(kind) && byChance(game, index, row, { kind }) >= least) continue;
        const one = goalOf(game, index, row, kind);
        const luck = one ? byChance(game, index, row, one) : 3;
        if (luck < least) [goal, least] = [one, luck];
        if (!least) break;
      }
      goals.push(goal ?? { kind: 'perfect_nitro', size: 2 });
    }
    race.goals = goals;
    delete race.goal;
  });
}

// ---- Paint ----

/** What the goals win, one each: six colours and two finishes. */
export const PAINTS = {
  lime: '#9be52b', violet: '#8a3ffc', coral: '#ff6f61', matt: '', sky: '#38b6ff', black: '#16171c', gold: '#d9a520', chrome: '',
};

const MOST_PAINTS = Object.keys(PAINTS).length;

/** The paints of a game, each with the race and round whose goal wins it. A race may name its own; the rest fill up. */
function setPaints(game) {
  const own = game.races.map(({ paint }) => paint).filter(Boolean);
  const free = Object.keys(PAINTS).filter((name) => !own.includes(name));
  let left = MOST_PAINTS - own.length;
  game.paints = [];
  for (const round of ROUNDS) {
    game.races.forEach((race, index) => {
      const name = (round === 1 && race.paint) || (left-- > 0 && free.shift());
      if (!name) return;
      const plain = name.startsWith('#');
      const colour = plain ? name : PAINTS[name];
      game.paints.push({ name: plain ? 'your colour' : name, ...(colour ? { colour } : { finish: name }), race: index, round });
    });
  }
  for (const race of game.races) delete race.paint;
}

// ---- Rivals ----

/** Enough for the largest race. Those that the author wrote come first; these fill the grid. */
const PEOPLE = [
  ['Vex', '#ff2e63', 'proud'], ['Juno', '#27c4a8', 'friendly'], ['Moss', '#7a9a3a', 'calm'], ['Pike', '#3f7cff', 'sly'],
  ['Ember', '#ff8a1f', 'angry'], ['Tully', '#f2d13d', 'friendly'], ['Bram', '#8d5bd6', 'calm'], ['Skye', '#e8edf2', 'sly'],
];
/** What the main rival says before a race, after winning it and after losing it to the player. */
const LINES_OF = {
  calm: ['Let the road decide.', 'The road was with me today.', 'Well driven. Truly.'],
  friendly: ['Good luck! See you at the line.', 'That was fun. Once more?', 'You earned that one!'],
  proud: ['Watch my tail lights. Learn.', 'As I expected.', 'One scratch on my record. One.'],
  sly: ['I know a quicker way than you.', 'Did you see me go by? No?', 'Hm. You found my line.'],
  angry: ['Stay out of my way or lose a door!', 'Eat my dust! This road is MINE!', 'You got lucky. This is NOT over!'],
};
export const SAYS = ['says', 'says_won', 'says_lost'];

/** The whole cast: the author's own rivals, with defaults for what they left out, and others up to eight. */
export function castOf(game, own) {
  const wanted = own.map(({ name }) => name.toLowerCase());
  const spare = PEOPLE.slice(0, own.length).map(([name]) => name).filter((name) => !wanted.includes(name.toLowerCase()));
  const named = own.findIndex(({ main }) => main);
  const first = own.findIndex(({ main }) => main !== false);
  const main = named >= 0 ? named : first >= 0 ? first : Math.min(own.length, PEOPLE.length - 1);
  const dream = game.cars.reduce((best, car) => (car.stars > best.stars ? car : best));
  return PEOPLE.map(([usual, colour, mood], i) => {
    const mine = own[i] ?? { name: wanted.includes(usual.toLowerCase()) ? spare.shift() : usual };
    const rival = {
      name: mine.name, car: mine.car ?? (i === main ? dream : game.cars[i % game.cars.length]).name, colour: mine.colour ?? colour, mood: mine.mood ?? mood,
    };
    if (i === main) rival.main = true;
    SAYS.forEach((key, n) => {
      const line = mine[key] ?? (i === main ? LINES_OF[rival.mood][n] : null);
      if (line) rival[key] = line;
    });
    return rival;
  });
}

/** Fills in all that rewards add to a compiled game. `tell(race, kind)` hears of a goal that the race cannot have. */
export function addRewards(game, { coins, help }, tell = () => {}) {
  game.rewards = { ...rewardsFor(coins), ...(help ? {} : { help }) };
  const rows = setPaces(game);
  setGoals(game, rows, tell);
  setPaints(game);
}
