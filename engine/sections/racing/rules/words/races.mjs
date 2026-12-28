// The words of races: who races where, against whom, and what it pays. For the shape of a part of the language see lang.mjs.
import { colour, fill, isMark, name, number, quote, scopeOf, shown, suggest, word, yesNo } from '../../../../core/lang.mjs';
import { CAST_WORDS, REWARD_WORDS } from '../../ui/reward-words.mjs';
import { MOODS, castFor } from '../cast.mjs';
import { COINS, FLAMES, GOALS, LONGEST, PAINTS, SAYS, addRewards, castOf } from '../plan.mjs';
import { noCar } from './vehicles.mjs';

const MOST_COLOURS = 3;
/** Letters that cannot be seen; two of them are part of ordinary words and faces. */
const UNSEEN = /[^\P{C}\u200c\u200d]/u;
const WHY = 'Pay and prices belong together, so the kit sets both. With other numbers all is bought after one race, or nothing ever.';

// ---- Values of their own ----

/** Is there no value at all? Then the usual words say so. */
const nothing = ({ type }) => type === 'mark' || type === 'newline' || type === 'end';

/** A line that a rival says. A long one is shortened with a remark, not refused. */
const line = {
  usual: null,
  read(reader, key, { said, wrong, plain }) {
    if (UNSEEN.test(said)) return wrong(`${key} holds letters that cannot be seen. Type it again.`);
    if (said) return reader.take().value.trim();
    return nothing(reader.now) ? plain() : wrong(`${key} must be words in quotes, as in ${key}: "See you at the line."`);
  },
};

/** A paint of the kit by its name, or any colour. */
const paint = {
  usual: null,
  read(reader, key, { said, wrong, plain }) {
    if (reader.now.type === 'colour' || (said && Object.hasOwn(PAINTS, said))) return reader.take().value;
    return nothing(reader.now) ? plain() : wrong(`paint cannot be ${shown(reader.now)}. ${suggest(said, Object.keys(PAINTS))} Or give a colour such as #d9a520.`);
  },
};

/** Up to three colours in one line, with spaces or commas between them. */
const colours = {
  usual: null,
  read(reader, key, { wrong }) {
    if (reader.now.type !== 'colour') return wrong(`${key} must be up to ${MOST_COLOURS} colours, as in ${key}: ${FLAMES[1]} ${FLAMES[0]} ${FLAMES[2]}`);
    const { line: at } = reader.now;
    const all = [];
    while (reader.now.type === 'colour' || (isMark(reader.now, ',') && reader.after.type === 'colour')) {
      const { type, value } = reader.take();
      if (type === 'colour') all.push(value);
    }
    const twice = all.find((each, i) => all.indexOf(each) < i);
    if (all.length > MOST_COLOURS) reader.report(at, `${key} has ${all.length} colours. Use at most ${MOST_COLOURS}.`);
    else if (twice) reader.report(at, `${key} has ${twice} twice. Each is sold once.`);
    return all;
  },
};

const coins = {
  ...word(COINS, 'normal'),
  said: [
    [/^(a[ _-])?(lots?|much|more|high|max|huge|rich|plenty|unlimited|double)$/i, 'Write coins: many.'], [/^(a[ _-])?(less|low|little|poor|min)$/i, 'Write coins: few.'],
    [/^(no|none|off|zero|never)$/i, 'For a game without money write rewards { on: no }.'],
  ],
  read: (reader, key, { wrong, plain }) => (reader.now.type === 'number' ? wrong(`coins cannot be a number. ${WHY} Write coins: many, normal or few.`) : plain()),
};

const mood = {
  ...word(Object.keys(MOODS), null),
  said: [
    [/^(mad|mean|evil|furious|rude|cruel|aggressive|bad|fierce)$/i, 'Write mood: angry.'], [/^(nice|kind|happy|funny|good|cheerful)$/i, 'Write mood: friendly.'],
    [/^(cool|quiet|silent|relaxed)$/i, 'Write mood: calm.'], [/^(arrogant|cocky|vain|smug|boss)$/i, 'Write mood: proud.'],
  ],
};

const rivals = {
  ...number(1, 7, 5, true),
  read: (reader, key, { wrong, plain }) => (reader.now.type === 'number' && reader.now.value === 0
    ? wrong('rivals cannot be 0: alone nobody can lose, and there is no race against the clock yet. The nearest is one rival: write rivals: 1.') : plain()),
};

const RACE = { track: name('track'), laps: number(1, 10, 1, true), rivals, level: number(0, 1, 0.5), goal: word(GOALS, null), paint };
const RIVAL = { car: name('car', null), colour: colour(null), mood, main: yesNo(null), ...Object.fromEntries(Object.keys(LONGEST).map((key) => [key, line])) };
const REWARDS = { on: yesNo(true), coins, help: yesNo(true), shop: yesNo(true), flames: colours, smokes: colours };

// ---- Wishes that people have for money and for a chase ----

const MONEY = /^(pay|prices?|costs?|cheap(er)?|amount|win|prize|start(_coins|_money)?|money|cash|upgrades?|goal|normal|few|many)$/i;
const CHASE = /^(police|cops?|chase|pursuit|escape|getaway)$/i;
const NO_CHASE = 'There is no chase and no police yet, only races. The nearest is a race with rivals: 1 against somebody who pushes: rival "Officer" { mood: angry, colour: #2f6bff, main: yes }';

/** Raw pay and prices are not in the language. A try gives the reason and the word that does what was meant. */
function odd(key, fields, given) {
  const wish = key === 'mode' && given ? given : key;
  if (wish.split(/[ _-]/).some((word) => CHASE.test(word))) return NO_CHASE;
  return fields === REWARDS && MONEY.test(key) ? `${quote(key)} cannot be set in rewards. ${WHY} Write coins: many for more, or coins: few for less.` : '';
}

/** `rewards` is a block, but reads like a line. */
function stray(word, given) {
  if (word === 'rewards') return `rewards is a block. Write rewards { on: ${given === 'no' ? 'no' : 'yes'} }`;
  if (!Object.hasOwn(REWARDS, word)) return '';
  // Only a value that can be read: else the usual wish.
  const can = { on: ['yes', 'no'], coins: ['many', ...COINS], help: ['no', 'yes'], shop: ['no', 'yes'], flames: [FLAMES.join(' ')], smokes: [FLAMES.join(' ')] }[word];
  const value = can.includes(given) ? given : can[0];
  return `${word} belongs in the block of the rewards. Write rewards { ${word === 'on' ? '' : 'on: yes, '}${word}: ${value} }`;
}

// ---- Together ----

/** A rival with its lines cut to what the screen has room for, at the end of a word. */
function fillRival(block, report) {
  const rival = { name: block.name, ...fill(block, RIVAL, report) };
  const cutTo = (key, text) => {
    const most = LONGEST[key];
    if (text.length <= most) return text;
    const short = text.slice(0, most + 1).replace(/\s+\S*$/, '').slice(0, most).replace(/[\uD800-\uDBFF]$/, '');
    report(block.lines[key], `${key} has ${text.length} letters and the screen has room for ${most}, so the game shows ${quote(short)}. Write a shorter line to choose the words yourself.`, 'warn');
    return short;
  };
  if (rival.tag) rival.tag = cutTo('tag', rival.tag);
  for (const key of SAYS) {
    // Several lines in one, which take turns.
    if (rival[key]) rival[key] = rival[key].split(' / ').map((text) => cutTo(key, text.trim())).filter(Boolean);
    if (!rival[key]?.length) rival[key] = null;
  }
  return rival;
}

/** What races and rivals say of tracks and cars, and of each other. */
function check({ blocks, game, made, find, reportIn }) {
  for (const { block, value } of made.rival) {
    if (!value.car) continue;
    const none = noCar(value.car);
    if (none && !made.car.some((car) => car.value.name.toLowerCase() === value.car.toLowerCase())) reportIn(block.file, block.lines.car, `car cannot be ${quote(value.car)}. ${none}`);
    else find('car', value.car, block, 'car');
  }
  // One file alone cannot know whether anybody races in its game.
  if (made.rewards?.value.on || made.rival.length || !game) checkRivalNames(blocks.find(({ type }) => type === 'words'), made.rival, reportIn);
  const [boss, second] = made.rival.filter(({ value }) => value.main);
  if (second) reportIn(second.block.file, second.block.lines.main, `Only one rival can be the main one, and that is ${quote(boss.value.name)} already. Take main: yes out of one of them.`, 'error', scopeOf(boss.block, second.block));
  for (const { block, value } of made.race) {
    const track = find('track', value.track, block, 'track');
    if (track && !track.value.loop && value.laps > 1) {
      reportIn(block.file, block.lines.laps, `track ${quote(value.track)} is not a loop, so the race can have only 1 lap. Use laps: 1, or loop: yes in the track.`, 'error', scopeOf(track.block, block));
    }
  }
  const won = new Map();
  for (const { block, value } of made.race) {
    const road = made.track.find((track) => track.value.name === value.track);
    if (value.goal === 'shortcuts' && road && !road.block.pieces.some(({ kind }) => kind === 'fork')) {
      const why = `The goal of race ${quote(value.name)} is to take every shortcut, but track ${quote(value.track)} has none.`;
      reportIn(block.file, block.lines.goal, `${why} Add a piece such as fork left 200 to it, or write goal: no_walls.`, 'error', scopeOf(road.block, block));
    }
    // Under its name or as a colour, it is the same paint.
    const shade = value.paint && (PAINTS[value.paint] || value.paint).toLowerCase();
    if (won.has(shade)) reportIn(block.file, block.lines.paint, `The paint ${value.paint} is already won in race ${quote(won.get(shade))}. Choose another, or take this line out.`, 'error', { scope: 'game' });
    if (shade) won.set(shade, value.name);
    const key = ['goal', 'paint'].find((each) => block.lines[each]);
    if (key && !made.rewards) reportIn(block.file, block.lines[key], `${key} does nothing in a game without rewards. Add this line to a file: rewards { on: yes, coins: normal }`, 'warn', { scope: 'game' });
  }
}

/** The rivals of a game and what its races pay, which need cars and tracks from all files. */
function finish(game, { blocks, made, fine, kept, reportIn }) {
  // One file alone may name cars and tracks that are in another; what they need waits for the whole game.
  const known = (list, wanted) => list.some((each) => each.name === wanted);
  const whole = game.startCar && game.races.length && game.races.every((race) => known(game.tracks, race.track))
    && made.rival.every(({ value }) => !value.car || known(game.cars, value.car));
  if (!fine() || !whole) return;
  const own = made.rival.map(({ value }) => value);
  const money = made.rewards?.value.on;
  if (own.length || money) Object.assign(game, castOf(game, own, game.words));
  if (money) {
    game.races = made.race.map(({ value }) => ({ ...value }));
    addRewards(game, made.rewards.value, kept, (index, kind, other) => {
      const { block, value } = made.race[index];
      const { name } = game.rivals.find(({ main }) => main);
      const absent = kind === 'beat_rival' && !castFor(game, index).some((i) => game.rivals[i].main);
      const why = absent ? `the main rival, ${quote(name)}, does not start in it. That one always starts in the first race, in every third race after it and in the last` : 'the careful driver cannot meet it';
      reportIn(block.file, block.lines.goal, `The goal ${kind} does not fit race ${quote(value.name)}: ${why}. The kit chose ${other}. Write goal: ${other}, or leave the line out.`, 'warn', { scope: 'game' });
    });
  }
  tellUnshown(blocks.find(({ type }) => type === 'words'), game, own.length, reportIn);
  game.words = heldWords(game);
}

/** The names of the usual rivals are words, so a game may write one twice. */
function checkRivalNames(words, own, reportIn) {
  const keys = Object.keys(CAST_WORDS).filter((key) => /^rival_\d$/.test(key));
  const written = (key) => words?.values[key];
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  // Whose place a written rival takes is not there, unless that one steps in for a usual name that the author has taken.
  const stepsIn = keys.some((key, i) => i >= own.length && !written(key) && own.some(({ value }) => same(value.name, CAST_WORDS[key][0])));
  const gone = (i) => i < own.length && !stepsIn;
  const tell = (key, what, ...more) => reportIn(words.file, words.lines[key], `${key} is ${quote(written(key))}, but so is ${what}. Give each rival a name of its own.`, 'error', scopeOf(words, ...more));
  keys.forEach((key, i) => {
    const name = written(key);
    if (!name || gone(i)) return;
    const mine = own.find(({ value }) => same(value.name, name));
    const other = keys.find((one, k) => k !== i && !gone(k) && same(written(one) ?? CAST_WORDS[one][0], name) && !(written(one) && k > i));
    if (mine) tell(key, `the name of the rival in ${mine.block.file} on line ${mine.block.line}`, mine.block);
    else if (other) tell(key, written(other) ? `${other} on line ${words.lines[other]}` : `the usual name of ${other}`);
  });
}

/** Says which words of a game its player never reads. */
function tellUnshown(words, { rewards, rivals, lines }, own, reportIn) {
  const written = Object.keys(words?.values ?? {});
  const tell = (keys, why) => {
    if (keys.length) reportIn(words.file, words.lines[keys[0]], `${keys.join(', ').replace(/, ([^,]*)$/, ' and $1')} ${keys.length > 1 ? 'are' : 'is'} not shown: ${why}.`, 'note', { scope: 'game' });
  };
  const cast = written.filter((key) => Object.hasOwn(CAST_WORDS, key));
  const money = rewards ? [] : written.filter((key) => Object.hasOwn(REWARD_WORDS, key));
  if (!rivals) { tell([...money, ...cast], `this game has no rewards${cast.length ? ' and no rivals' : ''}`); return; }
  tell(money, 'this game has no rewards');
  tell(cast.filter((key) => /^rival_\d/.test(key) && Number(key[6]) <= own && !rivals.some(({ name }) => name === (words.values[key.slice(0, 7)] ?? CAST_WORDS[key.slice(0, 7)][0]))), 'a rival of your own has that place');
  tell(cast.filter((key) => !/^rival_/.test(key) && !lines[key.split('_')[0]]), 'no rival has that mood');
}

/** The words that the page of this game can show: those of the cast are in the rivals by now, and without rewards nobody reads theirs. */
const heldWords = ({ words, rewards }) => Object.fromEntries(Object.entries(words).filter(([key]) => !Object.hasOwn(CAST_WORDS, key) && (rewards || !Object.hasOwn(REWARD_WORDS, key))));

export const RACES = {
  blocks: {
    race: { many: 'races', most: 40, fields: RACE },
    rival: { many: 'rivals', most: 8, least: 0, fields: RIVAL, fill: fillRival },
    rewards: { fields: REWARDS },
  },
  odd,
  stray,
  check,
  give: ({ made }) => ({ races: made.race.map(({ value: { goal, paint: _, ...value } }) => value) }),
  finish,
};
