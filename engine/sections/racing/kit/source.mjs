// Finds its way in the source of a racing game: compiles one file before the others are written, and knows the line of
// each block and piece of road, so that every finding can name the place to change.
import { findLines } from '../../../core/lang.mjs';
import { OWN } from '../../../core/ui/words.mjs';
import { blocksIn, compile } from '../rules/lang.mjs';
import { findClosing } from './closing.mjs';

const BLOCKS = ['game', 'look', 'car', 'track', 'race', 'music', 'rival', 'rewards', 'screen', 'place', 'style', ...OWN];
const NAMELESS = ['music', 'rewards', 'style', ...OWN];
const PIECES = ['straight', 'turn', 'ramp', 'fork'];
const WORDS = /\/\/[^\n]*|"([^"\n]*)"?|(\n)|([A-Za-z_]\w*)|[{}:]|[^\s\w"{}:/]+|\/|\d+/g;

/**
 * Where everything is in one file: [{ type, name, line, lines: { key: line }, pieces: [line] }].
 * For files with mistakes: it never fails, and what the language refuses is for `compile` to say.
 */
function blocksOf(text) {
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
      const named = !NAMELESS.includes(now.text) && (next?.word || next?.string);
      block = { type: now.text, name: named ? next.text.trim() : '', line: now.line, lines: {}, pieces: [] };
      blocks.push(block);
      if (named) i++;
    } else if (block && isKey) {
      block.lines[now.text] ??= now.line;
      i += 2;
    } else if (block?.type === 'track' && PIECES.includes(now.text)) block.pieces.push(now.line);
  }
  return blocks;
}

/** Loops in one file or game that get advice on closing: finding it takes a moment for each. */
const MOST_ADVICE = 3;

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
export function compileAll(files, how) {
  const { game, problems } = compile(files, how);
  if (!game) return { game, problems };
  let advised = 0;
  return {
    game,
    problems: problems.map((problem) => {
      if (problem.code !== 'loop' || advised++ >= MOST_ADVICE) return problem;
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
  const def = compile([{ name: 'track', text: open }], { alone: true }).game?.tracks.find(({ name }) => name === block.name);
  return def ? closingOf(def, block) : '';
}

/** The mistakes that are in this file itself, whatever the other files hold: { line, text }[]. */
export function mistakesIn({ name, text }) {
  const mistakes = compile([{ name, text }], { alone: true }).problems.filter(({ level }) => level === 'error');
  let advised = 0;
  return mistakes.map(({ line, text: said, code }) => ({ line, text: code === 'loop' && advised++ < MOST_ADVICE ? said + closingFor(text, line) : said }));
}

/** Finds blocks and pieces by name in the files of a whole game: at('car', 'Comet', 'speed') gives { file, line }. */
export function makeFinder(files) {
  const { at, get } = findLines(blocksIn(files));
  return {
    at,
    /** The line of piece `index` of a track; the closing stretch, which nobody wrote, counts as the last piece. */
    piece(track, index) {
      const block = get('track', track);
      if (!block) return { file: '', line: 0 };
      return { file: block.file, line: block.pieces[Math.min(index, block.pieces.length - 1)]?.line ?? block.line };
    },
  };
}
