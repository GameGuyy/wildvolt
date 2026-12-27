// Finds its way in the source of a racing game: compiles one file before the others are written, and knows the line of
// each block and piece of road, so that every finding can name the place to change.
import { compile } from '../../src/lang.mjs';
import { findClosing } from './closing.mjs';

const BLOCKS = ['game', 'look', 'car', 'track', 'race', 'music'];
const PIECES = ['straight', 'turn', 'ramp', 'fork'];
const WORDS = /\/\/[^\n]*|"([^"\n]*)"?|(\n)|([A-Za-z_]\w*)|[{}:]|[^\s\w"{}:/]+|\/|\d+/g;

/**
 * Where everything is in one file: [{ type, name, line, lines: { key: line }, values: { key: text }, pieces: [line] }].
 * It never fails; what the language refuses is for `compile` to say.
 */
export function blocksOf(text) {
  const words = [];
  let line = 1;
  for (const [all, string, newline, word] of text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').matchAll(WORDS)) {
    if (newline) line++;
    else if (!all.startsWith('//')) words.push({ text: string ?? all, word: word !== undefined, string: string !== undefined, line });
  }
  const blocks = [];
  let block = null;
  for (let i = 0; i < words.length; i++) {
    const now = words[i];
    const next = words[i + 1];
    const isKey = next?.text === ':' && !next.string;
    if (!now.word) continue;
    if (BLOCKS.includes(now.text) && !isKey) {
      const named = now.text !== 'music' && (next?.word || next?.string);
      block = { type: now.text, name: named ? next.text.trim() : '', line: now.line, lines: {}, values: {}, pieces: [] };
      blocks.push(block);
      if (named) i++;
    } else if (block && isKey) {
      block.lines[now.text] ??= now.line;
      const value = words[i + 2];
      if (value && (value.word || value.string)) block.values[now.text] ??= value.text.trim();
      i += 2;
    } else if (block?.type === 'track' && PIECES.includes(now.text)) block.pieces.push(now.line);
  }
  return blocks;
}

/** Loops in one file or game that get advice on closing: finding it takes a moment for each. */
const MOST_ADVICE = 3;

const FILLER = '(the rest of the game)';

/** The smallest game round some blocks, so that a file can be compiled before the others are written. */
function fillerFor(blocks) {
  const of = (type) => blocks.filter((block) => block.type === type);
  const names = (type) => of(type).map(({ name }) => name);
  /** Names that these blocks use and do not have, or one of our own when a kind is missing. */
  const wanted = (type, users, key) => {
    const own = names(type);
    const used = of(users).map(({ values }) => values[key]).filter((name) => name && !own.includes(name));
    return used.length || own.length ? [...new Set(used)] : ['Filler'];
  };
  const tracks = wanted('track', 'race', 'track');
  const [track] = [...tracks, ...names('track')];
  const looks = wanted('look', 'track', 'look');
  const [look] = [...looks, ...names('look')];
  const cars = wanted('car', 'game', 'start_car');
  if (!of('game').length && !cars.length) cars.push('Filler');
  // As many races as there can be, so that no car seems to need too many stars.
  const races = Math.max(0, 40 - of('race').length);
  return [
    of('game').length ? '' : 'game "Filler" { kind: racing }',
    ...looks.map((name) => `look "${name}" { time: day }`),
    ...cars.map((name) => `car "${name}" { stars: 0 }`),
    ...tracks.map((name) => `track "${name}" { look: "${look}"
      straight 200\nturn right 180 radius 80\nstraight 200\nturn right 180 radius 80 }`),
    ...Array.from({ length: races }, (_, i) => `race "Filler ${i + 1}" { track: "${track}" }`),
  ].join('\n');
}

const alone = (name, text) => compile([{ name, text }, { name: FILLER, text: fillerFor(blocksOf(text)) }]);

/** What closes the loop of a track, in words, or ''. `block` knows the lines of its pieces. */
function closingOf(def, block) {
  const found = findClosing(def);
  if (!found) return '';
  const words = [
    ...found.change.map(({ index, length }) => `on line ${block.pieces[index]} write straight ${length} instead of ${def.pieces[index].length}`),
    ...(found.add.length ? [`add at the end: ${found.add.join(', then ')}`] : []),
  ];
  return ` This closes it: ${words.join(', and ')}.`;
}

/** Compiles the whole game, and says how to close a loop that the engine had to finish with plain road. */
export function compileAll(files) {
  const { game, problems } = compile(files);
  if (!game) return { game, problems };
  let advised = 0;
  return {
    game,
    problems: problems.map((problem) => {
      if (!/ to close the loop/.test(problem.text) || advised++ >= MOST_ADVICE) return problem;
      const text = files.find(({ name }) => name === problem.file)?.text ?? '';
      const block = blocksOf(text).findLast(({ type, line }) => type === 'track' && line <= problem.line);
      const def = game.tracks.find(({ name }) => name === block?.name);
      return { ...problem, text: problem.text + (def ? closingOf(def, block) : '') };
    }),
  };
}

/** The same for the track round `line` of a file that does not compile yet. */
function closingFor(text, line) {
  const blocks = blocksOf(text);
  const n = blocks.findLastIndex(({ type, line: at }) => type === 'track' && at <= line);
  if (n < 0) return '';
  const block = blocks[n];
  // The track by itself as an open road, which needs no closing.
  const own = text.replace(/\r\n?/g, '\n').split('\n').slice(block.line - 1, blocks[n + 1] ? blocks[n + 1].line - 1 : undefined).join('\n');
  const open = block.lines.loop ? own.replace(/\bloop\s*:\s*yes\b/, 'loop: no') : own.replace('{', '{ loop: no,');
  const def = alone('track', open).game?.tracks.find(({ name }) => name === block.name);
  return def ? closingOf(def, block) : '';
}

/** The mistakes that are in this file itself, whatever the other files hold: { line, text }[]. */
export function mistakesIn({ name, text }) {
  const mistakes = alone(name, text).problems.filter(({ file, level }) => file === name && level === 'error');
  let advised = 0;
  return mistakes.map(({ line, text: said }) => ({ line, text: /close the loop|cannot be closed/.test(said) && advised++ < MOST_ADVICE ? said + closingFor(text, line) : said }));
}

/** Finds blocks and pieces by name in all files: at('car', 'Comet', 'speed') gives { file, line }. */
export function makeFinder(files) {
  const found = new Map();
  for (const { name: file, text } of files) {
    for (const block of blocksOf(text)) {
      const key = `${block.type}\n${block.name}`;
      if (!found.has(key)) found.set(key, { ...block, file });
    }
  }
  const get = (type, name) => found.get(`${type}\n${name}`);
  return {
    /** The line of a value, or of its block when the value is left out. */
    at(type, name, key) {
      const block = get(type, name);
      return block ? { file: block.file, line: block.lines[key] ?? block.line } : { file: '', line: 0 };
    },
    /** The line of piece `index` of a track; the closing stretch, which nobody wrote, counts as the last piece. */
    piece(track, index) {
      const block = get('track', track);
      if (!block) return { file: '', line: 0 };
      return { file: block.file, line: block.pieces[Math.min(index, block.pieces.length - 1)] ?? block.line };
    },
  };
}
