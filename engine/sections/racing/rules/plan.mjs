// What a game with rewards needs besides its words: pay and prices, the speed of the rivals in each race, a goal for each
// race and a paint for each goal, and people to race against. The kit works all of it out while it compiles a game, so the
// page only holds the answers.
import { clamp } from '../../../core/maths.mjs';
import { castFor } from './cast.mjs';
import { STYLES, drive } from './drivers.mjs';
import { LINES, MOST_STEPS, MOST_WINS, NO_STEPS, payFor, priceOf, topOf } from './rewards.mjs';
import { createRace, stepRace } from './sim.mjs';
import { Watch } from './watch.mjs';

export const ROUNDS = [1, 2];

// ---- Pay and prices ----

/** They go together: with much more pay for the same prices all would be bought after one race. */
const MONEY = {
  few: { pay: [100, 75, 60, 50], goal: 20, clean: 1, perfect: 2, most: 20, prices: [60, 140, 280], shop: { glow: 70, paint: 190, rival: 350 } },
  normal: { pay: [500, 375, 300, 250], goal: 100, clean: 5, perfect: 10, most: 100, prices: [250, 600, 1200], shop: { glow: 300, paint: 800, rival: 1500 } },
  many: { pay: [5000, 3750, 3000, 2500], goal: 1000, clean: 50, perfect: 100, most: 1000, prices: [2000, 5000, 10000], shop: { glow: 2500, paint: 6500, rival: 12500 } },
};
export const COINS = Object.keys(MONEY);
/** What the shop sells where the author names no colours: flames of the nitro and smoke of the tyres. */
export const FLAMES = ['#4dff88', '#ff4fd8', '#ffc93d'];
const SMOKES = ['#ff8fc7', '#6fc3ff', '#a6e35a'];
/** `shop` is false, or holds the author's `flames` and `smokes`. Without a shop its prices are in `closed`. */
export function rewardsFor(coins, shop = {}) {
  const { shop: prices, ...money } = MONEY[coins];
  return { coins, ...money, again: 1.5, ...(shop ? { shop: { ...prices, flames: shop.flames ?? FLAMES, smokes: shop.smokes ?? SMOKES } } : { closed: prices }) };
}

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
 * [{ round, index, wins, car, steps, stars, had, earned, buys, left, won }], one for each race of both rounds. `wins` are
 * the first places in a row before the race, `had` is what was in the purse, and `won` the cars that its stars open.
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
      const row = { round, index, wins: place === 1 ? Math.min(MOST_WINS, rows.length) : 0, car: carBy(game, stars).name, steps, stars, had: left, buys: [], won: [] };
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

/** After each hard race comes an easier one. */
const wave = (index) => (index === 0 ? -0.6 : index === 1 ? 0.6 : index % 2 ? -0.7 : 0.7);
/**
 * The rivals' speed in percent of what the player brings who was always second: 95 to 101 in round one and 98 to 103 in
 * round two, by the level. The first race of all is never above 97.
 */
const shareFor = (level, index, round) => (round === 1 ? clamp(94 + 6 * level + wave(index), 95, index ? 101 : 97) : clamp(97.3 + 5.7 * level + wave(index), 98, 103));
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
    race.share = ROUNDS.map((round) => Math.round(10 * shareFor(race.level, index, round)) / 1000);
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

export const GOALS = ['no_walls', 'shortcuts', 'perfect_nitro', 'time', 'long_drift', 'beat_rival'];
/** The order in which the kit tries them, begun at another place in each race. `beat_rival` is for the last race of round one. */
const TRIED = ['perfect_nitro', 'time', 'no_walls', 'shortcuts', 'long_drift'];
/** Careful, and stays out of the narrow shortcuts: shows that a race can be driven without touching a wall. */
const TIDY = { ...STYLES.careful, shortcuts: 0 };
/** Average, but never drifts and never touches nitro: from race 3 on this must not be enough to win. */
export const PLAIN = { ...STYLES.average, drifts: 0, perfect: 0, nitro: 2 };
/** Somebody on a phone who makes mistakes, uses nitro as soon as there is some and thinks of no goal. */
export const PERSON = {
  react: 9, wobble: 0.16, margin: 0.9, drifts: 0.4, shortcuts: 0.3, perfect: 0.15, nitro: 0.7, line: 0.45, slips: 5, avoid: 0.5,
};
/** The test driver that shows how a goal is met. */
export const goalDriver = (kind) => (kind === 'no_walls' ? TIDY : 'careful');
const LONGEST_TRY = 200;

/** Text as a short key, the same on every computer. */
function keyFor(text) {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const letter = text.charCodeAt(i);
    a = Math.imul(a ^ letter, 2654435761);
    b = Math.imul(b ^ letter, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const NUMBERS = ['place', 'time', 'perfects', 'drifts', 'hits'];
/** Kept answers come from a file that anybody can change. */
const isRun = (run) => Boolean(run) && NUMBERS.every((key) => Number.isFinite(run[key])) && ['forks', 'ahead'].every((key) => typeof run[key] === 'boolean');

/**
 * Drives test races for the goals and remembers what came of them: in `kept`, something with `get` and `set` that may
 * outlive the command, and `far` when somebody waits for it. The key of a race holds all that changes the driving, and nothing of its looks, paints or words.
 */
class Tries {
  constructor(game, kept) {
    this.game = game;
    this.kept = kept;
    const cars = game.cars.map(({ paint, trim, stripe, spoiler, body, height, ...car }) => car);
    const rivals = game.rivals.map(({ car, mood, main }) => [car, mood, main]);
    this.all = JSON.stringify([game.races.length, game.startCar, cars, rivals]);
    this.roads = new Map(game.tracks.map(({ name, look, ...road }) => [name, keyFor(JSON.stringify(road))]));
  }

  /** What a driver does: { place (0: not finished), time, perfects, drifts, forks (all taken), hits, ahead (of the main rival) }. `alone`: without rivals. */
  drive({ index, round, car, steps }, style, seed, alone = false) {
    const race = this.game.races[index];
    const rivals = alone ? 0 : race.rivals;
    const { laps, level, pace, share, gear } = race;
    const key = keyFor(JSON.stringify([this.all, this.roads.get(race.track), index, round, car, steps, rivals, laps, level, pace, share, gear, style, seed]));
    const known = this.kept.get(key);
    if (isRun(known)) return known;
    const now = createRace({ ...this.game, races: this.game.races.map((one) => (one === race ? { ...race, rivals } : one)) }, index, { seed, car, steps, round });
    const who = this.game.rivals.findIndex(({ main }) => main);
    const watches = [{ kind: 'no_walls' }, { kind: 'long_drift', size: Infinity }, { kind: 'shortcuts' }, { kind: 'beat_rival', who }].map((goal) => new Watch(now, goal));
    const [walls, drifts, forks, duel] = watches;
    while (now.phase !== 'finished' && now.time < LONGEST_TRY) {
      stepRace(now, drive(now, 0, style));
      for (const watch of watches) watch.note(now);
    }
    const out = {
      place: now.phase === 'finished' ? now.cars[0].place : 0, time: Math.round(now.time * 1000) / 1000,
      perfects: drifts.perfects, drifts: drifts.at, forks: forks.ready, hits: walls.at, ahead: duel.ready,
    };
    this.kept.set(key, out);
    return out;
  }

  shortcutsIn({ index }) {
    const { track, laps } = this.game.races[index];
    return this.game.tracks.find(({ name }) => name === track).pieces.filter(({ kind }) => kind === 'fork').length * laps;
  }

  /** The same with several seeds. */
  runs(row, style, times, alone) { return Array.from({ length: times }, (_, i) => this.drive(row, style, i + 1, alone(i + 1))); }
}

/** Has a run done what a goal asks for? For the star see `starred`; only `no_walls` is nothing without it. */
const does = ({ kind, size }, { place, time, perfects, drifts, forks, hits, ahead }) => ({
  no_walls: hits <= 1 && starred({ place }), shortcuts: forks, perfect_nitro: perfects >= size, time: place > 0 && time < size, long_drift: drifts >= size, beat_rival: ahead && starred({ place }),
}[kind]);
const starred = ({ place }) => place > 0 && starsFor(place) > 0;

/** How often a goal is tried by whoever goes for it, and by the person who does not think of it. */
const MEANT = 5;
const BY_CHANCE = [6, 10];

/** For these the rivals must be there. The others are met on an empty road too, which is quicker. */
const WITH_RIVALS = ['no_walls', 'beat_rival'];

/** The person's races. */
const chances = (tries, row, kind) => tries.runs(row, PERSON, BY_CHANCE[WITH_RIVALS.includes(kind) ? 1 : 0], () => !WITH_RIVALS.includes(kind));

/** The goal of this kind, with a size above `asked` that a good driver always reaches in this race, or null when there is none. */
function goalOf(tries, row, kind, asked = 0) {
  // A full grid costs five times as much as an empty road, so only two of them have rivals; but a wall is often their work.
  const duel = kind === 'beat_rival';
  if (duel && !castFor(tries.game, row.index, row.round).some((i) => tries.game.rivals[i].main)) return null;
  const runs = tries.runs(row, goalDriver(kind), duel ? 2 * MEANT : MEANT, (seed) => seed > 2 && !WITH_RIVALS.includes(kind));
  // A rival has good days, so this one need not be met each time.
  const enough = (test) => runs.filter(test).length >= (duel ? 0.8 : 1) * runs.length;
  if (!enough(starred)) return null;
  /** A share of what the good driver does at least, but more than the person does, where there is room between them. */
  const count = (what, share, lowest, most) => {
    const least = Math.min(...runs.map((run) => run[what]));
    const lucky = Math.max(...chances(tries, row, kind).map((run) => run[what]));
    return Math.max(asked + 1, clamp(Math.min(least, Math.max(Math.floor(least * share), lucky + 1)), lowest, most));
  };
  const hard = row.round > 1;
  const goal = { kind };
  if (kind === 'time') {
    const times = runs.map(({ time }) => time).sort((a, b) => a - b);
    // Whole seconds, for a clock to read.
    goal.size = Math.ceil(Math.max(times.at(-1) * 1.01, hard ? 0 : times[1] * 1.04));
    while (asked?.includes(goal.size)) goal.size++;
  } else if (kind === 'perfect_nitro') goal.size = count('perfects', hard ? 0.75 : 0.65, 2, hard ? 8 : 5);
  else if (kind === 'long_drift') goal.size = count('drifts', hard ? 0.9 : 0.85, 2, 99);
  else if (duel) {
    goal.who = tries.game.rivals.findIndex(({ main }) => main);
    goal.rival = tries.game.rivals[goal.who].name;
  }
  return enough((run) => does(goal, run)) ? goal : null;
}

/** The share of a person's races in which a goal is met by itself. */
const byChance = (tries, row, goal) => {
  const runs = chances(tries, row, goal.kind);
  return runs.filter((run) => does(goal, run)).length / runs.length;
};

/** The first two goals of a game are gifts, one for each thing to learn: a perfect nitro and a shortcut. */
function giftFor(tries, row) {
  const [first, second] = [{ kind: 'perfect_nitro', size: 1 }, { kind: 'shortcuts', size: 1 }];
  if (row.index === 0) return first;
  return tries.shortcutsIn(row) ? second : { kind: 'long_drift', size: 1 };
}

/** Gives every race a goal for each round. A goal that the author named and that cannot be met is told by `tell(index, kind, other)`. */
function setGoals(game, rows, kept, tell) {
  const tries = new Tries(game, kept);
  /** What each round asked for so far: the last size of each kind, 1 for a kind without one, and all the times. */
  const asked = ROUNDS.map(() => ({ time: [] }));
  game.races.forEach((race, index) => {
    kept.far?.(`goals for ${index} of ${game.races.length} races`);
    const goals = [];
    const last = game.races[index - 1]?.goals;
    for (const round of ROUNDS) {
      const row = rows[(round - 1) * game.races.length + index];
      const wanted = round === 1 ? race.goal : null;
      const before = asked[round - 1];
      let goal = wanted ? goalOf(tries, row, wanted, before[wanted]) ?? goalOf(tries, row, wanted) : null;
      if (!goal && round === 1 && index > 0 && index === game.races.length - 1) goal = goalOf(tries, row, 'beat_rival');
      if (!goal && round === 1 && index < 2) goal = giftFor(tries, row);
      const start = index + (round - 1) * 2;
      const kinds = TRIED.map((_, n) => TRIED[(start + n) % TRIED.length]).filter((kind) => kind !== goals[0]?.kind)
        // To take a single one is luck.
        .filter((kind) => kind !== 'shortcuts' || tries.shortcutsIn(row) > 1);
      // Another one than in the race before, when there is a choice.
      kinds.sort((a, b) => (a === last?.[round - 1].kind) - (b === last?.[round - 1].kind));
      // The same words twice are dull. In a long game that cannot be helped where nothing else fits.
      const fresh = (kind) => !before[kind] || !['no_walls', 'shortcuts'].includes(kind);
      // Nobody should meet a goal by chance. Where every kind is met so, the one that is met least has to do.
      let least = 2;
      for (const kind of goal ? [] : [...kinds.filter(fresh), ...kinds.filter((each) => !fresh(each))]) {
        if (goal && !fresh(kind)) break;
        const one = goalOf(tries, row, kind, before[kind]);
        const luck = one ? byChance(tries, row, one) : 2;
        if (luck < least) [goal, least] = [one, luck];
        if (!least) break;
      }
      goal ??= { kind: goals[0]?.kind === 'perfect_nitro' ? 'long_drift' : 'perfect_nitro', size: 2 };
      if (wanted && goal.kind !== wanted) tell(index, wanted, goal.kind);
      // A gift is no measure for what comes later.
      if (goal.kind === 'time') before.time.push(goal.size);
      else if (goal.size !== 1) before[goal.kind] = goal.size ?? 1;
      goals.push(goal);
    }
    race.goals = goals;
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
      game.paints.push({ name: plain ? `${game.races[index].name} colour` : name, ...(colour ? { colour } : { finish: name }), race: index, round });
    });
  }
  for (const race of game.races) delete race.paint;
}

// ---- Rivals ----

/** Enough for the largest race. Those that the author wrote come first; these fill the grid. */
const PEOPLE = [
  ['Vex', '#ff2e63', 'proud', 'never lifts'], ['Juno Ray', '#27c4a8', 'friendly', 'waves as she passes'], ['Old Moss', '#7a9a3a', 'calm', 'never a scratch'],
  ['Pike', '#3f7cff', 'sly', 'knows a back road'], ['Ember Kroll', '#ff8a1f', 'angry', 'door-banger'], ['Tully Finch', '#f2d13d', 'friendly', 'sings on the straights'],
  ['Bram Holt', '#8d5bd6', 'calm', 'drives like a train'], ['Skye Lark', '#e8edf2', 'sly', 'smiles too much'],
];

export const SAYS = ['says', 'says_won', 'says_lost', 'says_again'];
/** What is said under a name and before and after a race, in letters. */
export const LONGEST = { tag: 24, ...Object.fromEntries(SAYS.map((key) => [key, 40])) };

/** For each mood: a tag, then three lines before a race, after winning it, after losing it to the player, and one for the next time. */
const WORDS_OF = {
  proud: ['born in front',
    ['Front row is mine. You may watch.', 'Still here? Brave. Pointless.', 'I polished my tail lights for you.'],
    ['As expected. Same time next race?', 'Second suits you. Keep it.', 'I saw you once. In the mirror.'],
    ['Enjoy it. I will want that back.', 'My tyres were cold. Obviously.', 'One for you. I have a wall of them.'],
    ['Last time was luck. Watch this.']],
  angry: ['short fuse',
    ['Touch my paint and you walk home!', 'Move, or I move you!', 'I had no breakfast. Stay away!'],
    ['MINE! Go cry to your mechanic!', 'HA! Eat my dust and say thanks!', 'That is what you get! Every time!'],
    ['Next race I bring the whole wall!', 'WHO let you on this road?!', 'This is NOT over! Not even close!'],
    ['You again! I remember your bumper!']],
  sly: ['always has a plan',
    ['Shortcut? What shortcut? Bye.', 'Nice car. Shame about your route.', 'Follow me. Or get lost. Same thing.'],
    ['You took the long way. Again.', 'Did you see me go by? No? Good.', 'I was here early. I had a coffee.'],
    ['Fine. You found my little road.', 'Hm. Somebody showed you the map.', 'I let you. Prove that I did not.'],
    ['I know your trick now. All of it.']],
  calm: ['never in a hurry',
    ['No hurry. I pass in the last bend.', 'Breathe. The road comes to you.', 'I have all day. You do not.'],
    ['Told you. Last bend.', 'You were quick. I was early.', 'Slow in, quick out. That is all.'],
    ['Good line. I am taking notes.', 'Well driven. I mean it.', 'The road liked you better today.'],
    ['I read my notes about you. Twice.']],
  friendly: ['here for the fun',
    ['Race you! Loser buys the tea.', 'You look fast today. New shoes?', 'Good luck! Not too much, though.'],
    ['Close one! You owe me a tea.', 'That was fun! Once more?', 'Nearly! You had me worried.'],
    ['Wow! Teach me that drift?', 'You earned that. Tea is on me.', 'Look at you go! I was waving!'],
    ['I still owe you a tea. Double it?']],
};

/**
 * The whole cast: the author's own rivals, with defaults for what they left out, and others up to eight. Gives { rivals,
 * lines }: a rival holds only words of its own, and `lines` has those of each mood that is in the cast. See `saysOf`.
 */
export function castOf(game, own) {
  const wanted = own.map(({ name }) => name.toLowerCase());
  const spare = PEOPLE.slice(0, own.length).filter(([name]) => !wanted.includes(name.toLowerCase()));
  const named = own.findIndex(({ main }) => main);
  const first = own.findIndex(({ main }) => main !== false);
  const main = named >= 0 ? named : first >= 0 ? first : Math.min(own.length, PEOPLE.length - 1);
  const dream = game.cars.reduce((best, car) => (car.stars > best.stars ? car : best));
  const rivals = PEOPLE.map((usual, i) => {
    const mine = own[i] ?? {};
    // Somebody of the kit whom the author names is that person. Whose place is taken steps in where a name is used up.
    const same = PEOPLE.find(([name]) => name.toLowerCase() === wanted[i]);
    const [name, colour, usualMood, tag] = same ?? (!own[i] && wanted.includes(usual[0].toLowerCase()) ? spare.shift() : usual);
    const mood = mine.mood ?? usualMood;
    const rival = {
      name: mine.name ?? name, car: mine.car ?? (i === main ? dream : game.cars[i % game.cars.length]).name, colour: mine.colour ?? colour, mood,
      tag: mine.tag ?? (own[i] && !same ? WORDS_OF[mood][0] : tag),
    };
    if (i === main) rival.main = true;
    for (const key of SAYS) if (mine[key]) rival[key] = mine[key];
    return rival;
  });
  const moods = [...new Set(rivals.map(({ mood }) => mood))];
  return { rivals, lines: Object.fromEntries(moods.map((mood) => [mood, Object.fromEntries(SAYS.map((key, n) => [key, WORDS_OF[mood][n + 1]]))])) };
}

/**
 * Fills in all that rewards add to a compiled game. `tell(race, kind, other)` hears of a goal that the race cannot have, and
 * which one it got. Choosing goals takes many test races: `kept` holds them for the next time, and without it there are no goals.
 */
export function addRewards(game, { coins, help, shop, flames, smokes }, kept, tell = () => {}) {
  game.rewards = { ...rewardsFor(coins, shop && { flames, smokes }), ...(help ? {} : { help }) };
  const rows = setPaces(game);
  if (kept) setGoals(game, rows, kept, tell);
  for (const race of game.races) delete race.goal;
  setPaints(game);
}
