// The game language, as far as every section shares it: `.wv` text in, blocks of checked values out, and mistakes that
// each name a file, a line, what is wrong and the nearest correct word. Which blocks there are, a section decides.

/** What any game may hold. */
const LIMITS = { files: 40, fileBytes: 200_000, name: 40, problems: 40, problem: 500, fileName: 80 };

/** What may stand in words for the player in braces: {n} or {nitro:small}. */
const HOLE = /\{(\w+)(:small)?\}/g;
const holesIn = (said) => [...new Set([...said.matchAll(HOLE)].map(([hole]) => hole.replace(':small', '')))];
let letters;
/** How many letters words have, as a person counts them. What is put in counts as three. Only the kit counts, so a page needs no `Segmenter`. */
const lettersOf = (said) => [...(letters ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' })).segment(said.replace(HOLE, '000'))].length;
/**
 * Two signs that cannot be seen belong to some words: they join, or keep apart, the letters of Persian and Hindi and the parts
 * of an emoji. Others say after a black flag whose it is, such as England's.
 */
const JOINERS = /(?<=[^\s\p{C}])[\u200c\u200d](?!\p{C})|(?<=\u{1f3f4})[\u{e0020}-\u{e007e}]+\u{e007f}/gu;
const unseen = (said) => /\p{C}/u.test(said.replace(JOINERS, ''));

// ---- Rules for a value. `usual` is the value when the line is left out; without one the line is needed. ----

export const number = (min, max, usual, whole = false) => ({ type: 'number', min, max, usual, whole });
/** A number that is brought within its limits, with a note, where `number` refuses it. For what only looks or feels different. */
export const dial = (min, max, usual) => ({ type: 'number', min, max, usual, soft: true });
export const word = (words, usual) => ({ type: 'word', words, usual });
export const colour = (usual, orNone = false) => ({ type: 'colour', usual, orNone });
export const name = (what, usual) => ({ type: 'name', what, usual });
export const yesNo = (usual) => ({ type: 'yesno', usual });
/** Words for the player, at most `most` letters. What a line of the usual words puts in, such as {n}, another may put in too. */
export const text = (usual, most, how) => ({ type: 'text', usual, most, holes: holesIn(usual), many: how === 'lines' });
/**
 * Where a part of a screen stands, and how large: `top_right M`, `under speed`, `off`. Gives { place, size }, where the
 * place may be { under: 'speed' }. `parts` are the names it may stand beside; `stays` says why it cannot be off.
 */
export const place = (parts, stays = '') => ({ type: 'place', parts, stays, usual: null });
export const PLACES = ['top_left', 'top', 'top_right', 'left', 'middle', 'right', 'bottom_left', 'bottom', 'bottom_right'];
const BESIDE = ['under', 'over', 'beside'];
const SIZES = ['S', 'M', 'L'];

const NOTES = ['c', 'd', 'e', 'f', 'g', 'a', 'b'].flatMap((n) => [n, `${n}_flat`, `${n}_sharp`]);

/** What the core's sky and light read (core/page/sky.js). A section adds colours of its own. */
export const LOOK = {
  time: word(['day', 'dusk', 'night'], 'day'),
  weather: word(['clear', 'rain', 'dust', 'snow'], 'clear'),
  sky: colour('#4a90d9'), horizon: colour('#cfe6f5'), sun: colour('#fff1d0'), ground: colour('#5c7a45'),
  glow: colour('#35e0ff'), fog: number(0, 1, 0.3),
};

/** What the core's composer reads (core/page/music.js). */
export const MUSIC = {
  mood: word(['driving', 'bright', 'dark', 'dreamy', 'fierce'], 'driving'),
  tempo: number(60, 200, 124),
  key: word(NOTES.flatMap((n) => [`${n}_major`, `${n}_minor`]), 'd_minor'),
  volume: dial(0, 1, 1),
};
/** How loud the short sounds and loops of a game are: all but its music. */
export const SOUND = { volume: dial(0, 1, 1) };

// ---- Words ----

/** Text from the game's own files, short enough to repeat in a mistake. */
export const cut = (text, most = LIMITS.name) => (text.length > most ? `${text.slice(0, most).replace(/[\uD800-\uDBFF]$/, '')}...` : text);
export const quote = (text) => `"${cut(text)}"`;

/** A title that the language takes: no quote marks, line ends or odd characters. `usual` when nothing is left. */
export function titleIn(text, usual) {
  const title = String(text).replace(/["“”]/g, "'").replace(/(?![\u200c\u200d])\p{C}/gu, '').replace(/(?<=^|\s)[\u200c\u200d]+/g, '').trim().slice(0, LIMITS.name).trim();
  return title && !(title in {}) ? title : usual;
}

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
export function suggest(wrong, words) {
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

export const isMark = (token, mark) => token.type === 'mark' && token.value === mark;
export const shown = (token) => (token.type === 'string' || token.type === 'word' ? quote(token.value) : cut(String(token.value)));

/**
 * Reads one file into blocks: { type, name, line, values, lines }. Never goes deeper than a block in a block.
 * `language`: fields, { type: { key: rule } }; nameless, the types without a name; and example, a block as it is shown
 * to someone who wrote something else. The fields may be a function of the block, when they depend on its name. `same`
 * holds other words for a type: { place: 'look' }. A section with more than `key: value` lines extends it with `extras` and `own`.
 */
export class Reader {
  constructor(tokens, report, language) {
    this.language = language;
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

  /** For a section: what else a new block of this type holds, such as a list to fill. */
  extras() { return {}; }

  /** For a section: reads something of its own inside a block, and says whether there was any. */
  own() { return false; }

  /** For a section: the words that start something of its own inside a block. */
  ownWords() { return []; }

  /** The word itself, or the one that it is another word for. */
  meant(word, known = this.language.fields) { return !Object.hasOwn(known, word) && Object.hasOwn(this.language.same ?? {}, word) ? this.language.same[word] : word; }

  /** For a section: what to say of a word that stands between the blocks, or '' for the usual words. */
  stray() { return ''; }

  startsBlock() {
    return this.now.type === 'word' && Object.hasOwn(this.language.fields, this.meant(this.now.value)) && !isMark(this.after, ':');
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
        this.report(token.line, this.stray(token.value) || `${quote(token.value)} does not start a block. ${suggest(token.value, Object.keys(this.language.fields))}`);
      } else {
        this.report(token.line, `Expected a block such as ${this.language.example} but found ${shown(token)}.`);
      }
      this.skipLine();
      if (isMark(this.now, '}') || isMark(this.now, ',')) this.at++;
    }
  }

  block() {
    const { value, line } = this.take();
    const type = this.meant(value);
    const block = { type, name: '', line, values: {}, lines: {}, ...this.extras(type) };
    if (!this.language.nameless.includes(type)) {
      if (this.now.type === 'string' || this.now.type === 'word') block.name = this.take().value.trim();
      if (!block.name) this.report(line, `Give the ${type} a name, as in ${type} ${this.language.example.match(/".*?"/)} { ... }.`);
      this.checkName(block.name, line);
    }
    this.skipLines();
    const fields = this.language.fields[type];
    this.body(block, typeof fields === 'function' ? fields(block, this) : fields, `${type}${block.name ? ` ${quote(block.name)}` : ''}`);
    return block;
  }

  checkName(text, line) {
    if (text.length > LIMITS.name) this.report(line, `The name ${quote(text)} is too long. Use at most ${LIMITS.name} letters.`);
    if (unseen(text)) this.report(line, 'The name holds letters that cannot be seen. Type it again.');
    if (text in {}) this.report(line, `${quote(text)} cannot be used as a name. Choose another.`);
  }

  /** The lines between { and }. */
  body(into, fields, title) {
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
      if (!(this.now.type === 'word' && this.own(into))) this.field(into, fields, title);
    }
  }

  field(into, fields, title) {
    const key = this.take();
    if (key.type !== 'word') {
      this.report(key.line, `Expected a line such as ${Object.keys(fields)[0]}: ... in ${title} but found ${shown(key)}.`);
      if (isMark(key, '{')) this.at--;
      return this.skipLine();
    }
    key.value = this.meant(key.value, fields);
    if (!Object.hasOwn(fields, key.value)) {
      this.report(key.line, `${quote(key.value)} is not known in ${title}. ${suggest(key.value, [...Object.keys(fields), ...this.ownWords(into)])}`);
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
      if (rule.soft && (token.value < rule.min || token.value > rule.max)) {
        const near = Math.min(rule.max, Math.max(rule.min, token.value));
        this.report(token.line, `${key} goes from ${rule.min} to ${rule.max}, so ${token.value} is taken as ${near}.`, 'note');
        return near;
      }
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
    if (rule.type === 'place') return this.place(rule, key, token, wrong);
    if (rule.type === 'text') return this.words(rule, key, token, wrong);
    const words = rule.type === 'yesno' ? ['yes', 'no'] : rule.words;
    if (token.type !== 'word' || !words.includes(token.value)) {
      const text = token.type === 'word' || token.type === 'string' ? token.value : '';
      return wrong(`${key} cannot be ${shown(token)}. ${suggest(text, words)}`);
    }
    return rule.type === 'yesno' ? token.value === 'yes' : token.value;
  }

  /** Words for the player. When they cannot be used, the game keeps its usual ones and the person is told. */
  words({ usual, most, holes, needs = [], many }, key, first, wrong) {
    if (first.type !== 'string' && first.type !== 'word') return wrong(`${key} must be words in quotes, as in ${key}: ${quote(usual)}, not ${shown(first)}.`);
    const more = [];
    while (first.type === 'word' && this.now.type === 'word' && this.now.line === first.line && !isMark(this.after, ':')) more.push(this.take().value);
    if (more.length) return wrong(`Put quotes round the words, as in ${key}: ${quote([first.value, ...more].join(' '))}.`);
    const text = first.value.trim();
    if (!text) return wrong(`${key} has no letters. Write at least one, or take the line out ${usual ? `for ${quote(usual)}` : 'to show nothing'}.`);
    if (unseen(text)) return wrong(`${key} holds letters that cannot be seen. Type it again.`);
    const odd = holesIn(text).find((hole) => !holes.includes(hole));
    if (odd) return wrong(`${key} cannot hold ${cut(odd)}. ${holes.length ? `It can hold ${holes.join(' and ')}.` : 'Write it without { and }.'}`);
    // Several lines that take turns have the room each.
    const longest = many ? text.split(' / ').reduce((a, b) => (lettersOf(b) > lettersOf(a) ? b : a)) : text;
    if (lettersOf(longest) <= most) {
      const left = needs.filter((hole) => !holesIn(text).includes(hole));
      if (left.length) this.report(first.line, `${key} leaves out ${left.join(' and ')}, so the player does not read ${left.length > 1 ? 'those' : 'that'}. The usual words are ${quote(usual)}.`, 'note');
      return text;
    }
    this.report(first.line, `${key} has room for ${most} letters and ${quote(longest)} has ${lettersOf(longest)}, so the game ${usual ? `says ${quote(usual)}` : 'shows nothing there'}. Write a shorter one.`, 'warn');
    return usual;
  }

  /** The rest of a place, after its first word. */
  place({ parts, stays }, key, first, wrong) {
    const said = String(first.value);
    const size = () => (this.now.type === 'word' && this.now.line === first.line && !isMark(this.after, ':') ? this.take() : null);
    let where = said;
    if (said === 'off') {
      if (!stays) return { place: 'off', size: null };
      this.report(first.line, `${key} cannot be off: ${stays}. It stays where it was. It can be moved or made smaller.`, 'note');
      return null;
    }
    if (BESIDE.includes(said)) {
      const others = parts.filter((name) => name !== key);
      const other = size();
      if (!other || !others.includes(other.value)) return wrong(`Say what ${key} is ${said}, as in ${key}: ${said} ${others[0]}. ${suggest(String(other?.value ?? ''), others)}`);
      where = { [said]: other.value };
    } else if (SIZES.includes(said.toUpperCase()) && said.length === 1) return { place: null, size: said.toUpperCase() };
    else if (!PLACES.includes(said)) return wrong(`${key} cannot be ${shown(first)}. ${suggest(said, [...PLACES, ...BESIDE, 'off'])}`);
    const large = size();
    if (large && !SIZES.includes(String(large.value).toUpperCase())) return wrong(`The size of ${key} is S, M or L, not ${shown(large)}.`);
    return { place: where, size: large ? large.value.toUpperCase() : null };
  }
}

/** The block's values with every usual value filled in. A missing or wrong value that is needed gives undefined. */
export function fill(block, fields, report) {
  const out = {};
  for (const [key, rule] of Object.entries(fields)) {
    if (!Object.hasOwn(block.lines, key)) {
      if (rule.usual === undefined) report(block.line, `${block.type} ${quote(block.name)} needs a line "${key}: ...".`);
      out[key] = rule.usual;
    } else out[key] = block.values[key];
  }
  return out;
}

/** The same for a block that a game may leave out. */
export const fillOrUsual = (block, fields, report) => (block ? fill(block, fields, report)
  : Object.fromEntries(Object.entries(fields).map(([key, rule]) => [key, rule.usual])));

// ---- Blocks together ----

/** Where a mistake between blocks can be seen: in one file by itself, or only in the whole game. */
export const scopeOf = (...blocks) => ({ scope: blocks.every(({ file }) => file === blocks[0].file) ? 'file' : 'game' });

/** The one block of a type of which a game has one, or undefined. A second one is reported. */
export function onlyBlock(blocks, type, reportIn) {
  const [first, extra] = blocks.filter((block) => block.type === type);
  if (extra) reportIn(extra.file, extra.line, `There is already a ${type} block in ${first.file} on line ${first.line}. Keep one.`, 'error', scopeOf(first, extra));
  return first;
}

/** All blocks of a type, each as { block, value }, where `make(block, report)` gives the value. At least one, at most `most`. */
export function namedBlocks(blocks, type, { plural, most, make }, reportIn) {
  const found = blocks.filter((block) => block.type === type);
  if (!found.length) reportIn(blocks[0]?.file ?? 'the game', 1, `There is no ${type}. Add at least one ${type} block.`, 'error', { scope: 'game' });
  if (found.length > most) reportIn(found[most].file, found[most].line, `There are ${found.length} ${plural}. Use at most ${most}.`, 'error', scopeOf(...found.slice(0, most + 1)));
  const seen = new Map();
  return found.slice(0, most).map((block) => {
    const same = seen.get(block.name.toLowerCase());
    if (same) reportIn(block.file, block.line, `The name ${quote(block.name)} is already used by the ${type} in ${same.file} on line ${same.line}.`, 'error', scopeOf(same, block));
    seen.set(block.name.toLowerCase(), block);
    return { block, value: make(block, (line, text) => reportIn(block.file, line, text)) };
  });
}

/** The one of `made` (from `namedBlocks`) that line `key` of a block names, or null after saying which name was meant. */
export function named(made, type, wanted, block, key, reportIn) {
  if (typeof wanted !== 'string') return null;
  const target = made.find(({ value }) => value.name === wanted);
  if (target) return target;
  const names = made.map(({ value }) => value.name);
  if (names.length) reportIn(block.file, block.lines[key], `There is no ${type} called ${quote(wanted)}. ${suggest(wanted, names)}`, 'error', { scope: 'game' });
  return null;
}

/** What blocks say that others no longer do, in words: a whole block, or the lines of one. */
export function lostIn(before, after) {
  const same = (a) => (b) => b.type === a.type && b.name === a.name;
  return before.filter((one, i) => before.findIndex(same(one)) === i).flatMap((old) => {
    const title = `${old.type}${old.name ? ` ${quote(old.name)}` : ''}`;
    const now = after.filter(same(old));
    if (!now.length) return [title];
    const keys = Object.keys(old.lines).filter((key) => !now.some(({ lines }) => Object.hasOwn(lines, key)));
    return keys.length ? [`${title}: ${keys.join(', ')}`] : [];
  });
}

/** Finds places in a game that compiles: at('level', 'First Light', 'speed') gives { file, line }. */
export function findLines(blocks) {
  const found = new Map();
  for (const block of blocks) {
    const key = `${block.type}\n${block.name}`;
    if (!found.has(key)) found.set(key, block);
  }
  const get = (type, name) => found.get(`${type}\n${name}`);
  return {
    get,
    /** The line of a value, or of its block when the value is left out. */
    at(type, name, key) {
      const block = get(type, name);
      return block ? { file: block.file, line: block.lines[key] ?? block.line } : { file: '', line: 0 };
    },
  };
}

// ---- Files ----

/** What a file is called in a mistake: the end of its name when that is very long. */
const fileTitle = (file, i) => {
  if (typeof file?.name !== 'string') return `file ${i + 1}`;
  return file.name.length > LIMITS.fileName ? `...${file.name.slice(3 - LIMITS.fileName).replace(/^[\uDC00-\uDFFF]/, '')}` : file.name;
};

/** Reads the game's files, a list of { name, text }, into blocks that each know their file. `Own` is the section's Reader. */
export function readBlocks(given, Own, language, report = () => {}, full = () => false) {
  const files = Array.isArray(given) ? given : [];
  const titles = Array.from(files, fileTitle);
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
    if (full()) break;
    const here = (line, message, level) => report(file, line, message, level);
    const tokens = tokenise(text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), here);
    for (const block of new Own(tokens, here, language).blocks()) blocks.push({ ...block, file });
  }
  return blocks;
}

/**
 * Turns the game's files into { game, problems }: one Game, or null with the mistakes that stop it. A problem is
 * { file, line, level: 'error' | 'warn' | 'note', text, scope } and what a section adds. `scope` is 'file' for what is wrong in
 * one file by itself, whatever the others hold, and 'game' for what only shows when they are together.
 * `assemble(blocks, reportIn, fine)` makes the game; `fine()` says whether there is no mistake so far.
 * With `alone` the files are looked at before the others are written: only problems of scope 'file' count.
 */
export function compileWith(given, Own, language, assemble, { alone = false } = {}) {
  const problems = [];
  let left = 0;
  const failed = () => problems.some((p) => p.level === 'error');
  const report = (file, line, said, level = 'error', more = {}) => {
    if (alone && more.scope === 'game') return;
    const text = cut(said, LIMITS.problem - 3);
    if (problems.length < LIMITS.problems || level === 'error' && !failed()) problems.push({ file, line, level, text, scope: 'file', ...more });
    else left++;
  };
  const game = assemble(readBlocks(given, Own, language, report, () => left > 0), report, () => !failed());
  const order = new Map((Array.isArray(given) ? Array.from(given, fileTitle) : []).map((title, i) => [title, i]));
  problems.sort((a, b) => (order.get(a.file) ?? -1) - (order.get(b.file) ?? -1) || a.line - b.line);
  if (left) problems.push({ file: problems.at(-1).file, line: problems.at(-1).line, level: 'warn', text: `${left} more problems are not shown.`, scope: 'game' });
  return { game: failed() ? null : game, problems };
}
