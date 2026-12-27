// The words of a racing game: `.wv` text in, one plain Game object out, or a list of mistakes. How the language is read
// and how mistakes are told is in core/lang.mjs.
import {
  LOOK, MUSIC, Reader, colour, compileWith, fill, fillOrUsual, isMark, name, named, namedBlocks, number, onlyBlock, quote,
  readBlocks, scopeOf, shown, suggest, word, yesNo,
} from '../../../core/lang.mjs';
import { OWN, ownFields, ownOf, uiFields, uiOf } from '../../../core/ui/words.mjs';
import { SCREENS, STYLES } from '../ui/styles.mjs';
import { CAST_WORDS, REWARD_WORDS } from '../ui/reward-words.mjs';
import { OURS } from '../ui/words.mjs';
import { MOODS, castFor } from './cast.mjs';
import { COINS, FLAMES, GOALS, LONGEST, PAINTS, SAYS, addRewards, castOf } from './plan.mjs';
import { roadFor } from './sim.mjs';

const LIMITS = { look: 20, car: 12, track: 16, race: 40, rival: 8, pieces: 200, boosts: 12 };

const SCENERY = [
  'none', 'palms', 'pines', 'towers', 'neon', 'rocks', 'stands', 'cranes', 'arches', 'tunnel', 'bridge', 'fields',
];
/** Scenery that belongs to its own piece of road. The other kinds carry on until the next one is named. */
const ONE_PIECE_SCENERY = ['tunnel', 'bridge', 'arches'];

/** A line that a rival says. A long one is shortened with a remark, not refused. */
const line = { type: 'line', usual: null };
/** A paint of the kit by its name, or any colour. */
const paint = { type: 'paint', usual: null };

/** Up to three colours in one line. */
const colours = { type: 'colours', usual: null };
const MOST_COLOURS = 3;

/** `usual` is the value when the line is left out; without one the line is needed. */
const { glow, fog, ...air } = LOOK;
const FIELDS = {
  game: { kind: word(['racing']), start_car: name('car', null) },
  look: { ...air, road: colour('#3a3d45'), line: colour('#f2f2f2'), glow, fog },
  car: {
    body: word(['wedge', 'coupe', 'muscle', 'rally', 'hyper', 'buggy'], 'coupe'),
    paint: colour('#d8342c'), trim: colour('#15161c'),
    spoiler: word(['none', 'lip', 'wing', 'tall'], 'none'),
    stripe: colour('none', true),
    height: word(['low', 'normal', 'high'], 'normal'),
    speed: number(180, 450, 300), pull: number(0, 1, 0.5), grip: number(0, 1, 0.5), drift: number(0, 1, 0.5),
    nitro: number(0, 1, 0.5), stars: number(0, 120, 0, true),
  },
  track: { look: name('look'), width: number(8, 30, 14), loop: yesNo(true) },
  race: { track: name('track'), laps: number(1, 10, 1, true), rivals: number(1, 7, 5, true), level: number(0, 1, 0.5), goal: word(GOALS, null), paint },
  rival: {
    car: name('car', null), colour: colour(null), mood: word(Object.keys(MOODS), null), main: yesNo(null), ...Object.fromEntries(Object.keys(LONGEST).map((key) => [key, line])),
  },
  rewards: { on: yesNo(true), coins: word(COINS, 'normal'), help: yesNo(true), shop: yesNo(true), flames: colours, smokes: colours },
  music: MUSIC,
  ...uiFields(STYLES, SCREENS), ...ownFields(OURS),
};
const LANGUAGE = { fields: FIELDS, nameless: ['music', 'rewards', 'style', ...OWN], same: { place: 'look' }, example: 'car "Comet" { ... }' };
const PLURAL = { look: 'looks', car: 'cars', track: 'tracks', race: 'races' };

const climb = number(-80, 80, 0);
const PIECES = {
  straight: { main: 'length', size: number(10, 2000), options: { climb }, like: 'straight 220' },
  turn: {
    sided: true, main: 'degrees', size: number(5, 350),
    options: { radius: number(15, 1000, 80), climb, bank: number(0, 30, 0) }, like: 'turn right 70 radius 90',
  },
  ramp: {
    main: 'length', size: number(8, 40),
    options: { height: number(0.5, 8, 2), spin: word(['none', 'flat', 'roll', 'flip'], 'none') }, like: 'ramp 18 height 3 spin flat',
  },
  fork: { sided: true, main: 'length', size: number(100, 600), options: { climb }, like: 'fork right 140 { width: 7 }' },
};
const PIECE_FIELDS = { width: number(8, 30, null), scenery: word(SCENERY, null) };
const FORK_FIELDS = { width: number(5, 12, 7), scenery: word(SCENERY, null) };

/** Words that people say for something the game has under another name, or does not have: [what they mean, what to write]. */
const SAID = {
  body: [
    [/(^|[ _-]|motor|super|dirt|quad)(bike|bicycle|cycle|scooter|moped)s?$/i, 'There are no bikes yet, only cars. The nearest is body: buggy, small, open and bouncy.'],
    [/(^|[ _-])(truck|lorry|van|bus|jeep|suv|pickup|tractor|tank)s?$/i, 'There are no trucks yet, only cars. The nearest is body: buggy with height: high.'],
  ],
  mood: [
    [/^(mad|mean|evil|furious|rude|cruel|aggressive|bad|fierce)$/i, 'Write mood: angry.'], [/^(nice|kind|happy|funny|good|cheerful)$/i, 'Write mood: friendly.'],
    [/^(cool|quiet|silent|relaxed)$/i, 'Write mood: calm.'], [/^(arrogant|cocky|vain|smug|boss)$/i, 'Write mood: proud.'],
  ],
  coins: [
    [/^(a[ _-])?(lots?|much|more|high|max|huge|rich|plenty|unlimited|double)$/i, 'Write coins: many.'], [/^(a[ _-])?(less|low|little|poor|min)$/i, 'Write coins: few.'],
    [/^(no|none|off|zero|never)$/i, 'For a game without money write rewards { on: no }.'],
  ],
};
const MONEY = /^(pay|prices?|costs?|cheap(er)?|amount|win|prize|start(_coins|_money)?|money|cash|upgrades?|goal|normal|few|many)$/i;
const CHASE = /^(police|cops?|chase|pursuit|escape|getaway)$/i;
const NO_CHASE = 'There is no chase and no police yet, only races. The nearest is a race with rivals: 1 against somebody who pushes: rival "Officer" { mood: angry, colour: #2f6bff, main: yes }';
/** Letters that cannot be seen; two of them are part of ordinary words and faces. */
const UNSEEN = /[^\P{C}\u200c\u200d]/u;
const WHY = 'Pay and prices belong together, so the kit sets both. With other numbers all is bought after one race, or nothing ever.';

/** Reads the road pieces of a track, and the boosts on them; and the wishes that people have for money and people. */
class RaceReader extends Reader {
  extras(type) { return type === 'track' ? { pieces: [] } : {}; }

  ownWords(into) { return [...(into.pieces ? Object.keys(PIECES) : []), ...(into.boosts ? ['boost'] : [])]; }

  /** `rewards` is a block, but reads like a line. */
  stray(word) {
    const given = isMark(this.now, ':') ? String(this.after.value) : '';
    if (word === 'rewards') return `rewards is a block. Write rewards { on: ${given === 'no' ? 'no' : 'yes'} }`;
    if (!Object.hasOwn(FIELDS.rewards, word)) return '';
    // Only a value that can be read: else the usual wish.
    const can = { on: ['yes', 'no'], coins: ['many', ...COINS], help: ['no', 'yes'], shop: ['no', 'yes'], flames: [FLAMES.join(' ')], smokes: [FLAMES.join(' ')] }[word];
    const value = can.includes(given) ? given : can[0];
    return `${word} belongs in the block of the rewards. Write rewards { ${word === 'on' ? '' : 'on: yes, '}${word}: ${value} }`;
  }

  /** Raw pay and prices are not in the language. A try gives the reason and the word that does what was meant. */
  field(into, fields, title) {
    const { value: key, line: at } = this.now;
    if (typeof key === 'string' && !Object.hasOwn(fields, key)) {
      const wish = key === 'mode' && isMark(this.after, ':') ? String(this.tokens[this.at + 2]?.value) : key;
      if (wish.split(/[ _-]/).some((word) => CHASE.test(word))) {
        this.report(at, NO_CHASE);
        return this.skipLine();
      }
    }
    if (fields === FIELDS.rewards && typeof key === 'string' && !Object.hasOwn(fields, key) && MONEY.test(key)) {
      this.report(at, `${quote(key)} cannot be set in rewards. ${WHY} Write coins: many for more, or coins: few for less.`);
      return this.skipLine();
    }
    return super.field(into, fields, title);
  }

  value(rule, key, at) {
    const { type, value } = this.now;
    const said = type === 'word' || type === 'string' ? String(value) : '';
    const wrong = (text) => {
      this.report(this.take().line, text);
      return undefined;
    };
    const known = Object.hasOwn(SAID, key) && rule.type === 'word' && !rule.words.includes(said) && SAID[key].find(([words]) => words.test(said));
    if (known) return wrong(`${key} cannot be ${shown(this.now)}. ${known[1]}`);
    if (rule === FIELDS.rewards.coins && type === 'number') return wrong(`coins cannot be a number. ${WHY} Write coins: many, normal or few.`);
    if (rule.type === 'paint') {
      if (type === 'colour') return this.take().value;
      if (said && Object.hasOwn(PAINTS, said)) return this.take().value;
      if (type !== 'mark' && type !== 'newline' && type !== 'end') return wrong(`paint cannot be ${shown(this.now)}. ${suggest(said, Object.keys(PAINTS))} Or give a colour such as #d9a520.`);
    }
    if (rule.type === 'line') {
      if (UNSEEN.test(said)) return wrong(`${key} holds letters that cannot be seen. Type it again.`);
      if (said) return this.take().value.trim();
      if (type !== 'mark' && type !== 'newline' && type !== 'end') return wrong(`${key} must be words in quotes, as in ${key}: "See you at the line."`);
    }
    if (rule.type === 'colours') return this.colours(key, wrong);
    return super.value(rule, key, at);
  }

  /** With spaces or commas between them. */
  colours(key, wrong) {
    if (this.now.type !== 'colour') return wrong(`${key} must be up to ${MOST_COLOURS} colours, as in ${key}: ${FLAMES[1]} ${FLAMES[0]} ${FLAMES[2]}`);
    const { line } = this.now;
    const all = [];
    while (this.now.type === 'colour' || (isMark(this.now, ',') && this.after.type === 'colour')) {
      const { type, value } = this.take();
      if (type === 'colour') all.push(value);
    }
    const twice = all.find((each, i) => all.indexOf(each) < i);
    if (all.length > MOST_COLOURS) this.report(line, `${key} has ${all.length} colours. Use at most ${MOST_COLOURS}.`);
    else if (twice) this.report(line, `${key} has ${twice} twice. Each is sold once.`);
    return all;
  }

  own(into) {
    if (!this.ownWords(into).includes(this.now.value)) return false;
    if (into.boosts) this.boost(into);
    else this.piece(into.pieces);
    return true;
  }

  boost(piece) {
    const { line } = this.take();
    if (this.now.type === 'word' && this.now.value === 'at') this.at++;
    else {
      this.report(line, 'Say where the boost is, in metres from the start of the piece: boost at 40.');
      return this.skipLine();
    }
    const at = this.value(number(0, 2000), 'boost at', line);
    if (at !== undefined) piece.boosts.push(at);
  }

  piece(pieces) {
    const { value: kind, line } = this.take();
    const shape = PIECES[kind];
    const piece = { kind, line, side: '', values: {}, lines: {}, boosts: [] };
    if (shape.sided) {
      if (this.now.type === 'word' && (this.now.value === 'left' || this.now.value === 'right')) piece.side = this.take().value;
      else {
        this.report(line, `${kind} needs left or right first, as in: ${shape.like}`);
        return this.skipLine();
      }
    }
    if (this.now.type !== 'number') {
      this.report(line, `${kind} needs its ${shape.main === 'degrees' ? 'angle in degrees' : 'length in metres'}, as in: ${shape.like}`);
      return this.skipLine();
    }
    piece.values[shape.main] = this.value(shape.size, `${kind} ${shape.main}`, line);
    while (this.now.type === 'word') {
      const option = this.now.value;
      if (Object.hasOwn(PIECES, option) || option === 'boost' || isMark(this.after, ':')) break;
      this.at++;
      if (!Object.hasOwn(shape.options, option)) {
        const fix = ['width', 'scenery'].includes(option)
          ? `Put it in a block: ${kind} ... { ${option}: ... }`
          : suggest(option, [...Object.keys(shape.options), 'boost', 'scenery', 'width']);
        this.report(line, `${quote(option)} is not known after ${kind}. ${fix}`);
        if (this.now.type === 'number' || this.now.type === 'word') this.at++;
        continue;
      }
      if (Object.hasOwn(piece.values, option)) this.report(line, `${option} is given twice.`);
      piece.values[option] = this.value(shape.options[option], option, line);
    }
    if (isMark(this.now, '{')) this.body(piece, kind === 'fork' ? FORK_FIELDS : PIECE_FIELDS, `this ${kind}`);
    else if (this.now.type !== 'newline' && this.now.type !== 'end' && !isMark(this.now, '}') && !isMark(this.now, ',') && this.now.type !== 'word') {
      this.report(line, `Unexpected ${shown(this.now)} after ${kind}. It looks like: ${shape.like}`);
      this.skipLine();
    }
    pieces.push(piece);
  }
}

const round = (value) => Math.round(value * 100) / 100;

function fillPiece(piece, track, scenery, report) {
  const { options } = PIECES[piece.kind];
  const value = (key, usual) => piece.values[key] ?? options[key]?.usual ?? usual;
  const degrees = value('degrees', 0);
  const radius = value('radius', 0);
  const length = piece.kind === 'turn' ? round(degrees * radius * Math.PI / 180) : value('length', 100);
  const width = value('width', piece.kind === 'fork' ? FORK_FIELDS.width.usual : track.width);
  const roomy = Math.ceil(width / 2 + 8);
  if (piece.kind === 'turn' && radius < roomy) {
    report(piece.line, `A turn with radius ${radius} is too tight for a road ${width} wide. Use a radius of ${roomy} or more.`);
  }
  if (piece.kind === 'ramp' && value('height') > length / 4) {
    report(piece.line, `A ramp ${value('height')} high and ${length} long is a wall. Make it ${value('height') * 4} long or more.`);
  }
  if (piece.boosts.length > LIMITS.boosts) report(piece.line, `This piece has ${piece.boosts.length} boosts. Use at most ${LIMITS.boosts}.`);
  for (const at of piece.boosts) {
    if (at > length) report(piece.line, `boost at ${at} is past the end of this ${piece.kind}, which is ${Math.round(length)} long.`);
  }
  return {
    kind: piece.kind, length, side: piece.side, degrees, radius,
    climb: value('climb', 0), bank: value('bank', 0), height: value('height', 0), spin: value('spin', 'none'),
    width, boosts: piece.boosts, scenery,
  };
}

function fillTrack(block, report) {
  const { look, width = 14, loop = true } = fill(block, FIELDS.track, report);
  if (!block.pieces.length) report(block.line, `track ${quote(block.name)} has no road. Add pieces such as: straight 220`);
  if (block.pieces.length > LIMITS.pieces) {
    report(block.line, `track ${quote(block.name)} has ${block.pieces.length} pieces. Use at most ${LIMITS.pieces}.`);
    block.pieces.length = LIMITS.pieces;
  }
  let going = 'none';
  const pieces = block.pieces.map((piece) => {
    const own = piece.values.scenery;
    if (own && !ONE_PIECE_SCENERY.includes(own)) going = own;
    return fillPiece(piece, { width }, own ?? going, report);
  });
  return { name: block.name, look, width, loop, pieces };
}

/** A rival with its lines cut to what the screen has room for, at the end of a word. */
function fillRival(block, reportIn) {
  const rival = { name: block.name, ...fill(block, FIELDS.rival, () => {}) };
  const cutTo = (key, text) => {
    const most = LONGEST[key];
    if (text.length <= most) return text;
    const short = text.slice(0, most + 1).replace(/\s+\S*$/, '').slice(0, most).replace(/[\uD800-\uDBFF]$/, '');
    reportIn(block.file, block.lines[key], `${key} has ${text.length} letters and the screen has room for ${most}, so the game shows ${quote(short)}. Write a shorter line to choose the words yourself.`, 'warn');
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

/** Checks what one block says about another, and gives the finished game. */
function assemble(blocks, reportIn, fine, kept) {
  const missing = (text) => reportIn(blocks[0]?.file ?? 'the game', 1, text, 'error', { scope: 'game' });
  if (!blocks.some(({ type }) => type === 'game')) missing('There is no game block. Add: game "My Game" { kind: racing }');
  const gameBlock = onlyBlock(blocks, 'game', reportIn);
  const musicBlock = onlyBlock(blocks, 'music', reportIn);

  const made = {};
  for (const [type, plural] of Object.entries(PLURAL)) {
    const make = (block, report) => (type === 'track' ? fillTrack(block, report) : { name: block.name, ...fill(block, FIELDS[type], report) });
    made[type] = namedBlocks(blocks, type, { plural, most: LIMITS[type], make }, reportIn);
  }
  /** The thing a line refers to, or null after saying which name was meant. */
  const find = (type, wanted, block, key) => named(made[type], type, wanted, block, key, reportIn);

  const used = new Set();
  const rewards = onlyBlock(blocks, 'rewards', reportIn);
  const money = rewards ? fill(rewards, FIELDS.rewards, () => {}) : { on: false };
  made.rival = blocks.some(({ type }) => type === 'rival')
    ? namedBlocks(blocks, 'rival', { plural: 'rivals', most: LIMITS.rival, make: (block) => fillRival(block, reportIn) }, reportIn) : [];
  for (const { block, value } of made.rival) {
    if (!value.car) continue;
    const [, bikes] = SAID.body.find(([words]) => words.test(value.car)) ?? [];
    if (bikes && !made.car.some((car) => car.value.name.toLowerCase() === value.car.toLowerCase())) reportIn(block.file, block.lines.car, `car cannot be ${quote(value.car)}. ${bikes}`);
    else find('car', value.car, block, 'car');
  }
  // One file alone cannot know whether anybody races in its game.
  if (money.on || made.rival.length || !gameBlock) checkRivalNames(blocks.find(({ type }) => type === 'words'), made.rival, reportIn);
  const [boss, second] = made.rival.filter(({ value }) => value.main);
  if (second) reportIn(second.block.file, second.block.lines.main, `Only one rival can be the main one, and that is ${quote(boss.value.name)} already. Take main: yes out of one of them.`, 'error', scopeOf(boss.block, second.block));

  for (const { block, value } of made.track) used.add(find('look', value.look, block, 'look'));
  for (const { block, value } of made.race) {
    const track = find('track', value.track, block, 'track');
    used.add(track);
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
    if (key && !rewards) reportIn(block.file, block.lines[key], `${key} does nothing in a game without rewards. Add this line to a file: rewards { on: yes, coins: normal }`, 'warn', { scope: 'game' });
  }
  for (const type of ['look', 'track']) {
    for (const item of made[type]) {
      if (!used.has(item)) reportIn(item.block.file, item.block.line, `${type} ${quote(item.value.name)} is never used.`, 'warn', { scope: 'game' });
    }
  }

  const cars = made.car.map(({ value }) => value);
  const wantedCar = gameBlock ? fill(gameBlock, FIELDS.game, (line, text) => reportIn(gameBlock.file, line, text)).start_car : null;
  const starter = wantedCar ? find('car', wantedCar, gameBlock, 'start_car') : made.car.find(({ value }) => value.stars === 0);
  const startCar = starter?.value;
  if (startCar && startCar.stars > 0) {
    reportIn(gameBlock.file, gameBlock.lines.start_car, `The start car ${quote(startCar.name)} needs ${startCar.stars} stars. Give it stars: 0.`, 'error', scopeOf(starter.block, gameBlock));
  } else if (!startCar && !wantedCar && cars.length) missing('Every car needs stars. Give one car stars: 0 so that the player can start.');
  const mostStars = made.race.length * 3;
  for (const { block, value } of made.car) {
    if (value.stars > mostStars) {
      reportIn(block.file, block.lines.stars, `car ${quote(value.name)} needs ${value.stars} stars but ${made.race.length} races give at most ${mostStars}.`, 'error', { scope: 'game' });
    }
  }

  const game = {
    title: gameBlock?.name ?? '',
    startCar: startCar?.name ?? '',
    looks: Object.fromEntries(made.look.map(({ value }) => [value.name, value])),
    cars,
    tracks: made.track.map(({ value }) => value),
    races: made.race.map(({ value: { goal, paint: _, ...value } }) => value),
    music: fillOrUsual(musicBlock, FIELDS.music, (line, text) => reportIn(musicBlock.file, line, text)),
    ...uiOf(blocks, STYLES, SCREENS, reportIn), ...ownOf(blocks, OURS, reportIn),
  };
  if (fine()) {
    for (const { block, value } of made.track) {
      for (const { piece, level, text, ...more } of roadFor(value).faults) reportIn(block.file, block.pieces[piece].line, text, level, more);
    }
  }
  // One file alone may name cars and tracks that are in another; what they need waits for the whole game.
  const known = (list, wanted) => list.some((each) => each.name === wanted);
  const whole = startCar && game.races.length && game.races.every((race) => known(game.tracks, race.track))
    && made.rival.every(({ value }) => !value.car || known(cars, value.car));
  if (!fine() || !whole) return game;
  if (made.rival.length || money.on) Object.assign(game, castOf(game, made.rival.map(({ value }) => value), game.words));
  if (money.on) {
    game.races = made.race.map(({ value }) => ({ ...value }));
    addRewards(game, money, kept, (index, kind, other) => {
      const { block, value } = made.race[index];
      const { name } = game.rivals.find(({ main }) => main);
      const absent = kind === 'beat_rival' && !castFor(game, index).some((i) => game.rivals[i].main);
      const why = absent ? `the main rival, ${quote(name)}, does not start in it. That one always starts in the first race, in every third race after it and in the last` : 'the careful driver cannot meet it';
      reportIn(block.file, block.lines.goal, `The goal ${kind} does not fit race ${quote(value.name)}: ${why}. The kit chose ${other}. Write goal: ${other}, or leave the line out.`, 'warn', { scope: 'game' });
    });
  }
  tellUnshown(blocks.find(({ type }) => type === 'words'), game, made.rival.length, reportIn);
  game.words = heldWords(game);
  return game;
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

/** The test races for goals in this run of the program. */
const REMEMBERED = new Map();
/**
 * Turns the game's files, a list of { name, text }, into { game, problems }: see `compileWith`, also for `how`. `kept`
 * remembers test races between commands, see `addRewards`; null leaves the goals out, which take most of the time.
 */
export const compile = (files, { kept = REMEMBERED, ...how } = {}) => (
  compileWith(files, RaceReader, LANGUAGE, (blocks, report, fine) => assemble(blocks, report, fine, how.alone ? null : kept), how)
);

/** The blocks of the files, each with the line of everything in it. */
export const blocksIn = (files) => readBlocks(files, RaceReader, LANGUAGE);
