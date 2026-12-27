// The stand-in engine: source files are checked and stored for real, everything about playing the
// game is made up. It is thrown away after phase 0.
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { checkSafeName, replaceFiles } from './project.mjs';

const WANTED_FILES = 4;
const MAX_LINES = 400;
const MAX_FILE_BYTES = 200_000;
const MAX_FILE_NAME = 80;
const MAX_FILES = 50;
const UNDO_FILE = 'last.json';

/** A test for the word `call`, used with `argument` first: more arguments may follow. */
const uses = (call, argument) => {
  const pattern = new RegExp(`(?<![\\w.])${call}\\s*\\(\\s*${argument}\\s*[,)]`);
  return (code) => pattern.test(code);
};

const bigEnough = (code) => [...code.matchAll(/(?<![\w.])hit\s*\(\s*(\d+(?:\.\d+)?)\s*[,)]/g)]
  .some(([, size]) => Number(size) >= 1.5);

const PROBLEMS = [
  {
    fixed: bigEnough,
    line: 'WARN lamp: tap area 31px on a 360px-wide phone, needs 44 -> add hit(1.5)',
  },
  {
    fixed: uses('give', 'single'),
    line: 'FAIL level 7: can get stuck after move 9 -> add a spare piece with give(single)',
  },
  { fixed: uses('play', 'fanfare'), line: 'WARN win: no sound -> add play(fanfare)' },
  { fixed: uses('play', 'low_bell'), line: 'WARN lose: no sound -> add play(low_bell)' },
  { fixed: uses('play', 'clink'), line: 'WARN place: no sound -> add play(clink)' },
];

const PAIRS = { ')': '(', ']': '[', '}': '{' };
// A comment, a closed string, or the start of either left open.
const NOT_CODE = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\*|["']/g;

const lineAt = (text, index) => text.slice(0, index).split('\n').length;

/**
 * The source with comments and strings blanked out, lines kept where they were.
 * `open` names the first string or comment that is never closed.
 */
function codeOf(source) {
  let open = null;
  const code = source.replace(NOT_CODE, (found, index) => {
    if (found === '/*' || found === '"' || found === "'") {
      open ??= `the ${found === '/*' ? 'comment' : 'string'} opened on line ${lineAt(source, index)} is never closed`;
    }
    return found.replace(/[^\n]/g, ' ');
  });
  return { code, open };
}

const tooLarge = (bytes) => bytes > MAX_FILE_BYTES;

/** A file as `write` checks it: whatever marks and line ends the editor left. */
const tidy = (source) => source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

/** Why the source cannot be taken, or null. */
function faultIn(source) {
  if (source.includes('\0')) return 'it is not a text file';
  const lines = lineCount(source);
  if (lines > MAX_LINES) return `it has ${lines} lines and the limit is ${MAX_LINES}. Split it into two files`;
  const { code, open } = codeOf(source);
  if (open) return open;
  if (!code.trim()) return 'it is empty';
  const stack = [];
  for (const { 0: mark, index } of code.matchAll(/[()[\]{}]/g)) {
    if (!PAIRS[mark]) stack.push({ mark, index });
    else if (stack.pop()?.mark !== PAIRS[mark]) return `the ${mark} on line ${lineAt(code, index)} has no matching ${PAIRS[mark]}`;
  }
  const left = stack.pop();
  return left ? `the ${left.mark} on line ${lineAt(code, left.index)} is never closed` : null;
}

/** The names of the source files in the project. */
export function sourceFiles(dir) {
  const folder = join(dir, 'src');
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && extname(entry.name).toLowerCase() === '.wv')
    .map((entry) => entry.name)
    .sort();
}

/** "2 of 4 files written" while the game is still short, otherwise the count. */
export function progress(dir) {
  const count = sourceFiles(dir).length;
  return count < WANTED_FILES ? `${count} of ${WANTED_FILES} files written` : `${count} files written`;
}

export const isShort = (dir) => sourceFiles(dir).length < WANTED_FILES;

/** What to say instead of a result while files are missing, so that silence is not read as a pass. */
export const notLookedFor = (dir) => `Problems are looked for once all ${WANTED_FILES} files are written `
  + `(${sourceFiles(dir).length} of ${WANTED_FILES} so far).`;

export const lineCount = (source) => source.replace(/\n$/, '').split('\n').length;

/** "game.wv (251 lines), levels.wv (260 lines)", or "none yet". */
export function describeFiles(dir) {
  const described = sourceFiles(dir).map((name) => {
    const lines = lineCount(readFileSync(join(dir, 'src', name), 'utf8'));
    return `${name} (${lines} line${lines === 1 ? '' : 's'})`;
  });
  return described.join(', ') || 'none yet';
}

/** The planted problems still in the project. They only show once all the files are there. */
export function openProblems(dir) {
  if (isShort(dir)) return [];
  const code = sourceFiles(dir).map((name) => codeOf(readFileSync(join(dir, 'src', name), 'utf8')).code).join('\n');
  return PROBLEMS.filter(({ fixed }) => !fixed(code)).map(({ line }) => line);
}

/** Refuses a file name that the project file could not hold. */
function checkName(dir, name) {
  if (extname(name).toLowerCase() !== '.wv') throw new Error(`Not written: ${name} is not a .wv file. Name source files like levels.wv.`);
  if (name.length > MAX_FILE_NAME) throw new Error(`Not written: the file name is longer than ${MAX_FILE_NAME} characters. Shorten it.`);
  try {
    checkSafeName(`undo/${name}`);
  } catch {
    throw new Error(`Not written: ${name} is not a safe file name. Use letters, numbers and dashes.`);
  }
  const names = sourceFiles(dir);
  const twin = names.find((other) => other !== name && other.toLowerCase() === name.toLowerCase());
  if (twin) throw new Error(`Not written: ${twin} already exists with other capitals. Use that exact name.`);
  if (!names.includes(name) && names.length >= MAX_FILES) throw new Error(`Not written: a project holds at most ${MAX_FILES} source files.`);
}

/**
 * Runs the `write` checks on the stored files, which may have been changed in place, and names the
 * first one that fails. `doing` says what was refused.
 */
export function checkStored(dir, doing) {
  for (const name of sourceFiles(dir)) {
    const path = join(dir, 'src', name);
    const fault = tooLarge(statSync(path).size) ? 'it is larger than 200 KB' : faultIn(tidy(readFileSync(path, 'utf8')));
    if (fault) {
      throw new Error(`Not ${doing}: in src/${name}, ${fault}. Copy it out of ${join(dir, 'src')}, fix the copy and write the copy.`);
    }
  }
}

/** Whether `path` is inside `folder`, however either of them is spelled. */
function isInside(path, folder) {
  if (!existsSync(folder)) return false;
  const way = relative(realpathSync.native(folder), realpathSync.native(path));
  return way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way);
}

/** Reads a file the AI wants to add. */
export function readSource(dir, file) {
  const path = resolve(file);
  const stat = statSync(path, { throwIfNoEntry: false });
  if (!stat?.isFile()) throw new Error(`Not written: there is no file at ${path}. Save the file first, then write it.`);
  // Writing a stored file over itself would leave `undo` nothing to go back to.
  if (isInside(path, join(dir, 'src'))) {
    throw new Error(`Not written: ${basename(path)} is in the project's own src folder. Copy it out, edit the copy and write the copy.`);
  }
  if (tooLarge(stat.size)) throw new Error(`Not written: ${basename(path)} is larger than 200 KB. Split it into smaller files.`);
  return { name: basename(path), source: readFileSync(path, 'utf8') };
}

/**
 * Adds or replaces a source file, keeping what was there for one `undo`.
 * Nothing changes if the file is refused: `check` throws when it is not to be taken.
 */
export function writeSource(dir, { name, source }, check = checkSource) {
  checkName(dir, name);
  check({ name, source });
  const path = join(dir, 'src', name);
  const replaced = keepForUndo(dir, name);
  mkdirSync(join(dir, 'src'), { recursive: true });
  replaceFiles([path], source);
  return { replaced };
}

function checkSource({ name, source }) {
  const fault = faultIn(tidy(source));
  if (fault) throw new Error(`Not written: in ${name}, ${fault}.`);
}

/** Keeps a source file as it is now for one `undo`. Says whether it was there. */
export function keepForUndo(dir, name) {
  const path = join(dir, 'src', name);
  const before = existsSync(path) ? readFileSync(path, 'utf8') : null;
  mkdirSync(join(dir, 'undo'), { recursive: true });
  replaceFiles([join(dir, 'undo', UNDO_FILE)], JSON.stringify({ name, before }));
  return before !== null;
}

/** Takes back the last `write`. Returns what was done, in words. */
export function undoWrite(dir) {
  const record = join(dir, 'undo', UNDO_FILE);
  if (!existsSync(record)) return 'There is nothing more to undo. Only one step back is kept.';
  let last;
  try {
    last = JSON.parse(readFileSync(record, 'utf8'));
    // The record may come from someone else's project file: it must not point anywhere else.
    if (basename(last.name) !== last.name || extname(last.name).toLowerCase() !== '.wv') throw new Error();
    if (last.before !== null && typeof last.before !== 'string') throw new Error();
    checkSafeName(`undo/${last.name}`);
  } catch {
    throw new Error('The undo record is damaged, so nothing was undone. Write the file again instead.');
  }
  const path = join(dir, 'src', last.name);
  if (last.before === null) rmSync(path, { force: true });
  else writeFileSync(path, last.before);
  rmSync(record);
  return last.before === null
    ? `Restored: removed src/${last.name}, which the last write had added.`
    : `Restored: src/${last.name} is as it was before the last write.`;
}

const LEVELS = 12;
const medianOf = (level) => 18 + (((level - 1) * 13) % 37);

/** One line for a run of levels that were all won. */
function levelGroup(from, to) {
  const medians = Array.from({ length: to - from + 1 }, (_, i) => medianOf(from + i));
  return `OK  levels ${from}-${to}: won 20/20, median ${Math.min(...medians)} to ${Math.max(...medians)}s`;
}

// Made-up findings that are true whatever problems are open, to fill a reply to its length.
const OTHER_CHECKS = [
  'OK  screen: no overlaps on small phone, large phone, tablet and desktop',
  'OK  speed: about 60 fps (estimate)',
  'OK  difficulty: no sudden jumps between levels',
  'OK  text: readable, contrast passed',
  'OK  menus: every screen can be left',
  'OK  saves: progress kept after closing',
  'OK  tutorial: finished by the hurried beginner',
  'OK  memory: within the budget for a slow phone (estimate)',
];

/** A made-up playtest reply: always 12 lines. */
export function playReply(dir, picture) {
  const problems = openProblems(dir);
  const short = isShort(dir);
  const stuck = problems.some((line) => line.startsWith('FAIL level 7'));
  const levels = (stuck ? [[1, 6], [8, LEVELS]] : [[1, 4], [5, 8], [9, LEVELS]]).map(([from, to]) => levelGroup(from, to));
  const notes = short ? [`NOTE ${progress(dir)}`] : [];
  const fails = problems.filter((line) => line.startsWith('FAIL')).length;
  const total = short
    ? `${notLookedFor(dir)} Write the next file.`
    : problems.length
      ? `${problems.length} open: ${fails} FAIL, ${problems.length - fails} WARN. Fix them, then play again.`
      : 'No problems open. You can ship.';
  const found = [...problems, ...notes, ...levels];
  return [
    'SIMULATED playtest: this test kit does not run your game.',
    ...found,
    ...OTHER_CHECKS.slice(0, 9 - found.length),
    `PICTURE ${picture}`,
    total,
  ].join('\n');
}

/** The topics of the guide's feature list, each with its text. */
function topicsIn(guide) {
  const features = guide.split(/^## /m).find((part) => part.startsWith('Features')) ?? '';
  return new Map(features.split(/^### /m).slice(1).map((part) => {
    const end = part.indexOf('\n');
    return [part.slice(0, end).trim(), part.slice(end + 1).trim()];
  }));
}

/** Help on one topic. `warnings` lists what is open in the project. */
export function inspectReply(guide, topic, dir, self) {
  const topics = topicsIn(guide);
  if (topic === 'warnings') {
    if (!dir) throw new Error(`There is no project yet, so there are no warnings. Start one with: ${self} new "Name"`);
    const open = openProblems(dir);
    if (isShort(dir)) return notLookedFor(dir);
    return open.join('\n') || 'No warnings open.';
  }
  const text = topics.get(topic.toLowerCase());
  if (!text) {
    throw new Error(`No topic called ${JSON.stringify(topic.slice(0, 40))}. Topics: ${[...topics.keys(), 'warnings'].join(', ')}.`);
  }
  return `${topic.toLowerCase()} (help from this test kit)\n${text}`;
}
