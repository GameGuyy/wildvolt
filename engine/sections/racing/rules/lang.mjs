// The game language: `.wv` text in, one plain Game object out, or a list of mistakes that each name a file, a line,
// what is wrong and the nearest correct word.
import { buildTrack } from './track.mjs';

const LIMITS = {
  files: 40, fileBytes: 200_000, name: 40, problems: 40,
  problem: 500, fileName: 80, look: 20, car: 12, track: 16, race: 40, pieces: 200, boosts: 12,
};

const MOODS = ['driving', 'bright', 'dark', 'dreamy', 'fierce'];
const NOTES = ['c', 'd', 'e', 'f', 'g', 'a', 'b'].flatMap((n) => [n, `${n}_flat`, `${n}_sharp`]);
const KEYS = NOTES.flatMap((n) => [`${n}_major`, `${n}_minor`]);
const SCENERY = [
  'none', 'palms', 'pines', 'towers', 'neon', 'rocks', 'stands', 'cranes', 'arches', 'tunnel', 'bridge', 'fields',
];
/** Scenery that belongs to its own piece of road. The other kinds carry on until the next one is named. */
const ONE_PIECE_SCENERY = ['tunnel', 'bridge', 'arches'];

const number = (min, max, usual, whole = false) => ({ type: 'number', min, max, usual, whole });
const word = (words, usual) => ({ type: 'word', words, usual });
const colour = (usual, orNone = false) => ({ type: 'colour', usual, orNone });
const name = (what, usual) => ({ type: 'name', what, usual });
const yesNo = (usual) => ({ type: 'yesno', usual });

/** `usual` is the value when the line is left out; without one the line is needed. */
const FIELDS = {
  game: { kind: word(['racing']), start_car: name('car', null) },
  look: {
    time: word(['day', 'dusk', 'night'], 'day'),
    weather: word(['clear', 'rain', 'dust', 'snow'], 'clear'),
    sky: colour('#4a90d9'), horizon: colour('#cfe6f5'), sun: colour('#fff1d0'), ground: colour('#5c7a45'),
    road: colour('#3a3d45'), line: colour('#f2f2f2'), glow: colour('#35e0ff'),
    fog: number(0, 1, 0.3),
  },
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
  music: { mood: word(MOODS, 'driving'), tempo: number(60, 200, 124), key: word(KEYS, 'd_minor') },
};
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

/** Text from the game's own files, short enough to repeat in a mistake. */
const cut = (text, most = LIMITS.name) => (text.length > most ? `${text.slice(0, most).replace(/[\uD800-\uDBFF]$/, '')}...` : text);
const quote = (text) => `"${cut(text)}"`;

/** How many letters must be changed, added, dropped or swapped to turn one word into the other. */
function distance(a, b) {
  let before = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = last;
    last = row;
  }
  return last[b.length];
}

/** The nearest correct word as a sentence, or the whole list when nothing is near. */
function suggest(wrong, words) {
  const from = wrong.toLowerCase().slice(0, LIMITS.name);
  let best = null;
  let least = Infinity;
  for (const right of words) {
    const to = right.toLowerCase();
    const d = to.startsWith(from) && from.length > 2 ? 0.5 : distance(from, to);
    if (d < least) [best, least] = [right, d];
  }
  const near = best !== null && least <= Math.max(1, Math.min(from.length, best.length) * 0.45);
  const list = words.slice(0, 24).map((right) => cut(right)).join(', ') + (words.length > 24 ? ', ...' : '');
  return near ? `Did you mean ${cut(best)}?` : `Use one of: ${list}.`;
}

const TOKEN = /[ \t]+|\/\/[^\n]*|(\n)|"([^"\n]*)("?)|(#\w*)|(-?(?:\d+\.?\d*|\.\d+))([A-Za-z%°/]*)|([A-Za-z_]\w*)|([{}:,])|([^])/gu;

/** The words of a file. Each token is { type, value, line }; `newline` and `end` are tokens too. */
function tokenise(text, report) {
  const tokens = [];
  let line = 1;
  const push = (type, value) => tokens.push({ type, value, line });
  for (const m of text.matchAll(TOKEN)) {
    const [, newline, string, closed, hash, digits, unit, plain, mark, other] = m;
    if (newline) {
      push('newline', 'the end of the line');
      line++;
    } else if (string !== undefined) {
      if (!closed) report(line, `The text ${quote(string)} has no closing ".`);
      push('string', string);
    } else if (hash) {
      if (!/^#[0-9a-f]{6}$/i.test(hash)) report(line, `${quote(hash)} is not a colour. Write # and six of 0-9 or a-f, as in #ff8a4c.`);
      push('colour', hash.toLowerCase());
    } else if (digits) {
      if (unit) report(line, `Write numbers without units: ${cut(digits)}, not ${quote(digits + unit)}.`);
      push('number', Number(digits));
    } else if (plain) push('word', plain);
    else if (mark) push('mark', mark);
    else if (other) {
      const hint = other === '/' ? ' Comments start with //.' : other === ';' ? ' End a line without a mark, or use a comma.' : '';
      report(line, `The mark ${quote(other)} is not part of the language.${hint}`);
    }
  }
  push('end', 'the end of the file');
  return tokens;
}

const isMark = (token, mark) => token.type === 'mark' && token.value === mark;
const shown = (token) => (token.type === 'string' || token.type === 'word' ? quote(token.value) : cut(String(token.value)));

/** Reads one file into blocks: { type, name, line, values, lines, pieces }. Never goes deeper than a piece's own block. */
class Reader {
  constructor(tokens, report) {
    this.tokens = tokens;
    this.at = 0;
    this.report = report;
  }

  get now() { return this.tokens[this.at]; }

  get after() { return this.tokens[Math.min(this.at + 1, this.tokens.length - 1)]; }

  take() {
    const token = this.now;
    if (token.type !== 'end') this.at++;
    return token;
  }

  skipLines() { while (this.now.type === 'newline') this.at++; }

  /** Leaves the rest of a line that went wrong, and any block that it opens. */
  skipLine() {
    let depth = 0;
    while (this.now.type !== 'end') {
      if (isMark(this.now, '{')) depth++;
      else if (isMark(this.now, '}')) {
        if (depth === 0) return;
        depth--;
      } else if (depth === 0 && (this.now.type === 'newline' || isMark(this.now, ','))) return;
      this.at++;
    }
  }

  startsBlock() {
    return this.now.type === 'word' && Object.hasOwn(FIELDS, this.now.value) && !isMark(this.after, ':');
  }

  blocks() {
    const found = [];
    for (;;) {
      this.skipLines();
      if (this.now.type === 'end') return found;
      if (this.startsBlock()) {
        found.push(this.block());
        continue;
      }
      const token = this.take();
      if (token.type === 'word') {
        this.report(token.line, `${quote(token.value)} does not start a block. ${suggest(token.value, Object.keys(FIELDS))}`);
      } else {
        this.report(token.line, `Expected a block such as car "Comet" { ... } but found ${shown(token)}.`);
      }
      this.skipLine();
      if (isMark(this.now, '}') || isMark(this.now, ',')) this.at++;
    }
  }

  block() {
    const { value: type, line } = this.take();
    const block = { type, name: '', line, values: {}, lines: {}, pieces: [] };
    if (type !== 'music') {
      if (this.now.type === 'string' || this.now.type === 'word') block.name = this.take().value.trim();
      if (!block.name) this.report(line, `Give the ${type} a name, as in ${type} "Comet" { ... }.`);
      this.checkName(block.name, line);
    }
    this.skipLines();
    this.body(block, FIELDS[type], type === 'track' ? block.pieces : null, `${type}${block.name ? ` ${quote(block.name)}` : ''}`);
    return block;
  }

  checkName(text, line) {
    if (text.length > LIMITS.name) this.report(line, `The name ${quote(text)} is too long. Use at most ${LIMITS.name} letters.`);
    if (/\p{C}/u.test(text)) this.report(line, 'The name holds letters that cannot be seen. Type it again.');
    if (text in {}) this.report(line, `${quote(text)} cannot be used as a name. Choose another.`);
  }

  /** The lines between { and }. `pieces` collects road pieces, where those are allowed. */
  body(into, fields, pieces, title) {
    const open = this.now;
    if (!isMark(open, '{')) {
      this.report(open.line, `Expected { after ${title} but found ${shown(open)}.`);
      this.skipLine();
      return;
    }
    this.at++;
    for (;;) {
      while (this.now.type === 'newline' || isMark(this.now, ',')) this.at++;
      if (isMark(this.now, '}')) {
        this.at++;
        return;
      }
      if (this.now.type === 'end' || this.startsBlock()) {
        this.report(open.line, `The { of ${title} is never closed. Add a } before line ${this.now.line}.`);
        return;
      }
      if (this.now.type === 'word' && this.now.value === 'boost' && into.boosts) this.boost(into);
      else if (pieces && this.now.type === 'word' && Object.hasOwn(PIECES, this.now.value)) this.piece(pieces);
      else this.field(into, fields, pieces, title);
    }
  }

  field(into, fields, pieces, title) {
    const key = this.take();
    if (key.type !== 'word') {
      this.report(key.line, `Expected a line such as ${Object.keys(fields)[0]}: ... in ${title} but found ${shown(key)}.`);
      if (isMark(key, '{')) this.at--;
      return this.skipLine();
    }
    if (!Object.hasOwn(fields, key.value)) {
      const known = [...Object.keys(fields), ...(pieces ? Object.keys(PIECES) : []), ...(into.boosts ? ['boost'] : [])];
      this.report(key.line, `${quote(key.value)} is not known in ${title}. ${suggest(key.value, known)}`);
      return this.skipLine();
    }
    if (!isMark(this.now, ':')) {
      this.report(key.line, `Put a : after ${key.value}, as in ${key.value}: ...`);
      return this.skipLine();
    }
    this.at++;
    if (Object.hasOwn(into.lines, key.value)) this.report(key.line, `${key.value} is given twice in ${title}. Keep one.`);
    into.lines[key.value] = key.line;
    into.values[key.value] = this.value(fields[key.value], key.value, key.line);
  }

  /** One value, checked against its rule. Something wrong is reported and gives undefined. */
  value(rule, key, line) {
    const token = this.now;
    if (token.type === 'newline' || token.type === 'end' || token.type === 'mark') {
      this.report(line, `${key} has no value.`);
      return undefined;
    }
    this.at++;
    const wrong = (text) => {
      this.report(token.line, text);
      return undefined;
    };
    if (rule.type === 'number') {
      if (token.type !== 'number') return wrong(`${key} must be a number from ${rule.min} to ${rule.max}, not ${shown(token)}.`);
      if (token.value < rule.min || token.value > rule.max) return wrong(`${key} is ${token.value} but must be from ${rule.min} to ${rule.max}.`);
      if (rule.whole && !Number.isInteger(token.value)) return wrong(`${key} must be a whole number, not ${token.value}.`);
      return token.value;
    }
    if (rule.type === 'colour') {
      if (rule.orNone && token.type === 'word' && token.value === 'none') return 'none';
      if (token.type !== 'colour') return wrong(`${key} must be a colour such as #ff8a4c${rule.orNone ? ' or none' : ''}, not ${shown(token)}.`);
      return token.value;
    }
    if (rule.type === 'name') {
      if (token.type !== 'string' && token.type !== 'word') return wrong(`${key} must be the name of a ${rule.what}, not ${shown(token)}.`);
      return token.value.trim();
    }
    const words = rule.type === 'yesno' ? ['yes', 'no'] : rule.words;
    if (token.type !== 'word' || !words.includes(token.value)) {
      const text = token.type === 'word' || token.type === 'string' ? token.value : '';
      return wrong(`${key} cannot be ${shown(token)}. ${suggest(text, words)}`);
    }
    return rule.type === 'yesno' ? token.value === 'yes' : token.value;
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
    if (isMark(this.now, '{')) this.body(piece, kind === 'fork' ? FORK_FIELDS : PIECE_FIELDS, null, `this ${kind}`);
    else if (this.now.type !== 'newline' && this.now.type !== 'end' && !isMark(this.now, '}') && !isMark(this.now, ',') && this.now.type !== 'word') {
      this.report(line, `Unexpected ${shown(this.now)} after ${kind}. It looks like: ${shape.like}`);
      this.skipLine();
    }
    pieces.push(piece);
  }
}

const round = (value) => Math.round(value * 100) / 100;

/** The block's values with every usual value filled in. A missing or wrong value that is needed gives undefined. */
function fill(block, fields, report) {
  const out = {};
  for (const [key, rule] of Object.entries(fields)) {
    if (!Object.hasOwn(block.lines, key)) {
      if (rule.usual === undefined) report(block.line, `${block.type} ${quote(block.name)} needs a line "${key}: ...".`);
      out[key] = rule.usual;
    } else out[key] = block.values[key];
  }
  return out;
}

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
function assemble(blocks, reportIn) {
  const of = (type) => blocks.filter((b) => b.type === type);
  const reporter = (block) => (line, text, level) => reportIn(block.file, line, text, level);
  const first = blocks[0] ?? { file: 'the game', line: 1 };
  const missing = (text) => reportIn(first.file, 1, text);

  const [gameBlock, extra] = of('game');
  if (!gameBlock) missing('There is no game block. Add: game "My Game" { kind: racing }');
  if (extra) reportIn(extra.file, extra.line, `There is already a game block in ${gameBlock.file} on line ${gameBlock.line}. Keep one.`);
  const [musicBlock, extraMusic] = of('music');
  if (extraMusic) reportIn(extraMusic.file, extraMusic.line, `There is already a music block in ${musicBlock.file} on line ${musicBlock.line}. Keep one.`);

  const made = {};
  for (const [type, plural] of Object.entries(PLURAL)) {
    const found = of(type);
    if (!found.length) missing(`There is no ${type}. Add at least one ${type} block.`);
    if (found.length > LIMITS[type]) {
      const over = found[LIMITS[type]];
      reportIn(over.file, over.line, `There are ${found.length} ${plural}. Use at most ${LIMITS[type]}.`);
    }
    const seen = new Map();
    made[type] = found.slice(0, LIMITS[type]).map((block) => {
      const same = seen.get(block.name.toLowerCase());
      if (same) reportIn(block.file, block.line, `The name ${quote(block.name)} is already used by the ${type} in ${same.file} on line ${same.line}.`);
      seen.set(block.name.toLowerCase(), block);
      const report = reporter(block);
      const value = type === 'track' ? fillTrack(block, report) : { name: block.name, ...fill(block, FIELDS[type], report) };
      return { block, value };
    });
  }

  /** The thing a line refers to, or null after saying which name was meant. */
  const find = (type, wanted, block, key) => {
    if (typeof wanted !== 'string') return null;
    const target = made[type].find(({ value }) => value.name === wanted);
    if (target) return target;
    const names = made[type].map(({ value }) => value.name);
    if (names.length) reportIn(block.file, block.lines[key], `There is no ${type} called ${quote(wanted)}. ${suggest(wanted, names)}`);
    return null;
  };

  const used = new Set();
  for (const { block, value } of made.track) used.add(find('look', value.look, block, 'look'));
  for (const { block, value } of made.race) {
    const track = find('track', value.track, block, 'track');
    used.add(track);
    if (track && !track.value.loop && value.laps > 1) {
      reportIn(block.file, block.lines.laps, `track ${quote(value.track)} is not a loop, so the race can have only 1 lap. Use laps: 1, or loop: yes in the track.`);
    }
  }
  for (const type of ['look', 'track']) {
    for (const item of made[type]) {
      if (!used.has(item)) reportIn(item.block.file, item.block.line, `${type} ${quote(item.value.name)} is never used.`, 'warn');
    }
  }

  const cars = made.car.map(({ value }) => value);
  const wantedCar = gameBlock ? fill(gameBlock, FIELDS.game, reporter(gameBlock)).start_car : null;
  const startCar = wantedCar ? find('car', wantedCar, gameBlock, 'start_car')?.value : cars.find((car) => car.stars === 0);
  if (startCar && startCar.stars > 0) {
    reportIn(gameBlock.file, gameBlock.lines.start_car, `The start car ${quote(startCar.name)} needs ${startCar.stars} stars. Give it stars: 0.`);
  } else if (!startCar && !wantedCar && cars.length) missing('Every car needs stars. Give one car stars: 0 so that the player can start.');
  const mostStars = made.race.length * 3;
  for (const { block, value } of made.car) {
    if (value.stars > mostStars) {
      reportIn(block.file, block.lines.stars, `car ${quote(value.name)} needs ${value.stars} stars but ${made.race.length} races give at most ${mostStars}.`);
    }
  }

  const music = musicBlock ? fill(musicBlock, FIELDS.music, reporter(musicBlock))
    : Object.fromEntries(Object.entries(FIELDS.music).map(([key, rule]) => [key, rule.usual]));
  const game = {
    title: gameBlock?.name ?? '',
    startCar: startCar?.name ?? '',
    looks: Object.fromEntries(made.look.map(({ value }) => [value.name, value])),
    cars,
    tracks: made.track.map(({ value }) => value),
    races: made.race.map(({ value }) => value),
    music,
  };
  return { game, trackBlocks: made.track.map(({ block }) => block) };
}

/** What a file is called in a mistake: the end of its name when that is very long. */
const fileTitle = (file, i) => {
  if (typeof file?.name !== 'string') return `file ${i + 1}`;
  return file.name.length > LIMITS.fileName ? `...${file.name.slice(3 - LIMITS.fileName).replace(/^[\uDC00-\uDFFF]/, '')}` : file.name;
};

/** Turns the game's files, a list of { name, text }, into one Game, or null with the mistakes that stop it. */
export function compile(given) {
  const files = Array.isArray(given) ? given : [];
  const titles = Array.from(files, fileTitle);
  const problems = [];
  let more = 0;
  const report = (file, line, said, level = 'error') => {
    const text = cut(said, LIMITS.problem - 3);
    if (problems.length < LIMITS.problems || level === 'error' && !problems.some((p) => p.level === 'error')) problems.push({ file, line, level, text });
    else more++;
  };
  const blocks = [];
  if (files.length > LIMITS.files) report(titles[LIMITS.files], 1, `The game has ${files.length} files. Use at most ${LIMITS.files}.`);
  for (const [i, file] of titles.slice(0, LIMITS.files).entries()) {
    const text = files[i]?.text;
    if (typeof text !== 'string') {
      report(file, 1, 'This file has no text.');
      continue;
    }
    if (text.length > LIMITS.fileBytes) {
      report(file, 1, `This file is too large. Keep each file under ${LIMITS.fileBytes / 1000} KB.`);
      continue;
    }
    if (more) break;
    const here = (line, message, level) => report(file, line, message, level);
    const tokens = tokenise(text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), here);
    for (const block of new Reader(tokens, here).blocks()) blocks.push({ ...block, file });
  }
  const { game, trackBlocks } = assemble(blocks, report);
  if (!problems.some((p) => p.level === 'error')) {
    game.tracks.forEach((def, i) => {
      const block = trackBlocks[i];
      for (const { piece, level, text } of buildTrack(def).faults) report(block.file, block.pieces[piece].line, text, level);
    });
  }
  const order = new Map(titles.map((title, i) => [title, i]));
  problems.sort((a, b) => (order.get(a.file) ?? -1) - (order.get(b.file) ?? -1) || a.line - b.line);
  if (more) problems.push({ file: problems.at(-1).file, line: problems.at(-1).line, level: 'warn', text: `${more} more problems are not shown.` });
  return { game: problems.some((p) => p.level === 'error') ? null : game, problems };
}
