// The words of roads: what a place looks like, and the pieces of a track. For the shape of a part of the language see lang.mjs.
import { LOOK, colour, fill, isMark, name, number, quote, shown, suggest, word, yesNo } from '../../../../core/lang.mjs';
import { roadFor } from '../sim.mjs';

const MOST_PIECES = 200;
const MOST_BOOSTS = 12;

const SCENERY = [
  'none', 'palms', 'pines', 'towers', 'neon', 'rocks', 'stands', 'cranes', 'arches', 'tunnel', 'bridge', 'fields',
];
/** Scenery that belongs to its own piece of road. The other kinds carry on until the next one is named. */
const ONE_PIECE_SCENERY = ['tunnel', 'bridge', 'arches'];

const { glow, fog, ...air } = LOOK;
const PLACE = { ...air, road: colour('#3a3d45'), line: colour('#f2f2f2'), glow, fog };
const TRACK = { look: name('look'), width: number(8, 30, 14), loop: yesNo(true) };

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

function readBoost(reader, { boosts }) {
  const { line } = reader.take();
  if (reader.now.type === 'word' && reader.now.value === 'at') reader.at++;
  else {
    reader.report(line, 'Say where the boost is, in metres from the start of the piece: boost at 40.');
    return reader.skipLine();
  }
  const at = reader.value(number(0, 2000), 'boost at', line);
  if (at !== undefined) boosts.push(at);
}

function readPiece(reader, { pieces }) {
  const { value: kind, line } = reader.take();
  const shape = PIECES[kind];
  const piece = { kind, line, side: '', values: {}, lines: {}, boosts: [] };
  if (shape.sided) {
    if (reader.now.type === 'word' && (reader.now.value === 'left' || reader.now.value === 'right')) piece.side = reader.take().value;
    else {
      reader.report(line, `${kind} needs left or right first, as in: ${shape.like}`);
      return reader.skipLine();
    }
  }
  if (reader.now.type !== 'number') {
    reader.report(line, `${kind} needs its ${shape.main === 'degrees' ? 'angle in degrees' : 'length in metres'}, as in: ${shape.like}`);
    return reader.skipLine();
  }
  piece.values[shape.main] = reader.value(shape.size, `${kind} ${shape.main}`, line);
  while (reader.now.type === 'word') {
    const option = reader.now.value;
    if (Object.hasOwn(PIECES, option) || option === 'boost' || isMark(reader.after, ':')) break;
    reader.at++;
    if (!Object.hasOwn(shape.options, option)) {
      const fix = ['width', 'scenery'].includes(option)
        ? `Put it in a block: ${kind} ... { ${option}: ... }`
        : suggest(option, [...Object.keys(shape.options), 'boost', 'scenery', 'width']);
      reader.report(line, `${quote(option)} is not known after ${kind}. ${fix}`);
      if (reader.now.type === 'number' || reader.now.type === 'word') reader.at++;
      continue;
    }
    if (Object.hasOwn(piece.values, option)) reader.report(line, `${option} is given twice.`);
    piece.values[option] = reader.value(shape.options[option], option, line);
  }
  if (isMark(reader.now, '{')) reader.body(piece, kind === 'fork' ? FORK_FIELDS : PIECE_FIELDS, `this ${kind}`);
  else if (reader.now.type !== 'newline' && reader.now.type !== 'end' && !isMark(reader.now, '}') && !isMark(reader.now, ',') && reader.now.type !== 'word') {
    reader.report(line, `Unexpected ${shown(reader.now)} after ${kind}. It looks like: ${shape.like}`);
    reader.skipLine();
  }
  pieces.push(piece);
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
  if (piece.boosts.length > MOST_BOOSTS) report(piece.line, `This piece has ${piece.boosts.length} boosts. Use at most ${MOST_BOOSTS}.`);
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
  const { look, width = 14, loop = true } = fill(block, TRACK, report);
  if (!block.pieces.length) report(block.line, `track ${quote(block.name)} has no road. Add pieces such as: straight 220`);
  if (block.pieces.length > MOST_PIECES) {
    report(block.line, `track ${quote(block.name)} has ${block.pieces.length} pieces. Use at most ${MOST_PIECES}.`);
    block.pieces.length = MOST_PIECES;
  }
  let going = 'none';
  const pieces = block.pieces.map((piece) => {
    const own = piece.values.scenery;
    if (own && !ONE_PIECE_SCENERY.includes(own)) going = own;
    return fillPiece(piece, { width }, own ?? going, report);
  });
  return { name: block.name, look, width, loop, pieces };
}

/** What tracks say of looks, and what nobody uses. */
function check({ made, used, find, reportIn }) {
  for (const { block, value } of made.track) find('look', value.look, block, 'look');
  for (const type of ['look', 'track']) {
    for (const item of made[type]) {
      if (!used.has(item)) reportIn(item.block.file, item.block.line, `${type} ${quote(item.value.name)} is never used.`, 'warn', { scope: 'game' });
    }
  }
}

/** Builds each road, which shows what is wrong with it. */
function finish(game, { made, fine, reportIn }) {
  if (!fine()) return;
  for (const { block, value } of made.track) {
    for (const { piece, level, text, ...more } of roadFor(value).faults) reportIn(block.file, block.pieces[piece].line, text, level, more);
  }
}

export const LOOKS = {
  blocks: { look: { many: 'looks', most: 20, fields: PLACE } },
  same: { place: 'look' },
  give: ({ made }) => ({ looks: Object.fromEntries(made.look.map(({ value }) => [value.name, value])) }),
};

export const ROADS = {
  blocks: { track: { many: 'tracks', most: 16, fields: TRACK, holds: () => ({ pieces: [] }), fill: fillTrack } },
  lines: {
    pieces: { words: Object.keys(PIECES), read: readPiece },
    boosts: { words: ['boost'], read: readBoost },
  },
  check,
  give: ({ made }) => ({ tracks: made.track.map(({ value }) => value) }),
  finish,
};
