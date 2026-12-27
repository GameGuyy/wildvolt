// The words of a racing game: `.wv` text in, one plain Game object out, or a list of mistakes. How the language is read
// and how mistakes are told is in core/lang.mjs.
import {
  LOOK, MUSIC, Reader, colour, compileWith, fill, fillOrUsual, isMark, name, named, namedBlocks, number, onlyBlock, quote,
  readBlocks, scopeOf, shown, suggest, word, yesNo,
} from '../../../core/lang.mjs';
import { OWN, ownFields, ownOf, uiFields, uiOf } from '../../../core/ui/words.mjs';
import { SCREENS, STYLES } from '../ui/styles.mjs';
import { WORDS } from '../ui/words.mjs';
import { buildTrack } from './track.mjs';

const LIMITS = { look: 20, car: 12, track: 16, race: 40, pieces: 200, boosts: 12 };

const SCENERY = [
  'none', 'palms', 'pines', 'towers', 'neon', 'rocks', 'stands', 'cranes', 'arches', 'tunnel', 'bridge', 'fields',
];
/** Scenery that belongs to its own piece of road. The other kinds carry on until the next one is named. */
const ONE_PIECE_SCENERY = ['tunnel', 'bridge', 'arches'];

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
  race: { track: name('track'), laps: number(1, 10, 1, true), rivals: number(1, 7, 5, true), level: number(0, 1, 0.5) },
  music: MUSIC,
  ...uiFields(STYLES, SCREENS), ...ownFields(WORDS),
};
const LANGUAGE = { fields: FIELDS, nameless: ['music', 'style', ...OWN], same: { place: 'look' }, example: 'car "Comet" { ... }' };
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

/** Reads the road pieces of a track, and the boosts on them. */
class RaceReader extends Reader {
  extras(type) { return type === 'track' ? { pieces: [] } : {}; }

  ownWords(into) { return [...(into.pieces ? Object.keys(PIECES) : []), ...(into.boosts ? ['boost'] : [])]; }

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

/** Checks what one block says about another, and gives the finished game. */
function assemble(blocks, reportIn, fine) {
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
  for (const { block, value } of made.track) used.add(find('look', value.look, block, 'look'));
  for (const { block, value } of made.race) {
    const track = find('track', value.track, block, 'track');
    used.add(track);
    if (track && !track.value.loop && value.laps > 1) {
      reportIn(block.file, block.lines.laps, `track ${quote(value.track)} is not a loop, so the race can have only 1 lap. Use laps: 1, or loop: yes in the track.`, 'error', scopeOf(track.block, block));
    }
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
    races: made.race.map(({ value }) => value),
    music: fillOrUsual(musicBlock, FIELDS.music, (line, text) => reportIn(musicBlock.file, line, text)),
    ...uiOf(blocks, STYLES, SCREENS, reportIn), ...ownOf(blocks, WORDS, reportIn),
  };
  if (fine()) {
    for (const { block, value } of made.track) {
      for (const { piece, level, text, ...more } of buildTrack(value).faults) reportIn(block.file, block.pieces[piece].line, text, level, more);
    }
  }
  return game;
}

/** Turns the game's files, a list of { name, text }, into { game, problems }: see `compileWith`, also for `how`. */
export const compile = (files, how) => compileWith(files, RaceReader, LANGUAGE, assemble, how);

/** The blocks of the files, each with the line of everything in it. */
export const blocksIn = (files) => readBlocks(files, RaceReader, LANGUAGE);
