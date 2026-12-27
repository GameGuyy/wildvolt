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

const PROBLEMS = [
  {
    fix: /(?<![\w.])hit\s*\(\s*1\.5\s*\)/,
    line: 'WARN lamp: tap area 31px on a 360px-wide phone, needs 44 -> add hit(1.5)',
  },
  {
    fix: /(?<![\w.])give\s*\(\s*single\s*\)/,
    line: 'FAIL level 7: can get stuck after move 9 -> add a spare piece with give(single)',
  },
  { fix: /(?<![\w.])play\s*\(\s*fanfare\s*\)/, line: 'WARN win: no sound -> add play(fanfare)' },
  { fix: /(?<![\w.])play\s*\(\s*low_bell\s*\)/, line: 'WARN lose: no sound -> add play(low_bell)' },
  { fix: /(?<![\w.])play\s*\(\s*clink\s*\)/, line: 'WARN place: no sound -> add play(clink)' },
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
  const lines = source.replace(/\n$/, '').split('\n').length;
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
    .filter((entry) => entry.isFile() && extname(entry.name).toLowerCase() === '.kl')
    .map((entry) => entry.name)
    .sort();
}

/** "2 of 4 files written" while the game is still short, otherwise the count. */
export function progress(dir) {
  const count = sourceFiles(dir).length;
  return count < WANTED_FILES ? `${count} of ${WANTED_FILES} files written` : `${count} files written`;
}

export const isShort = (dir) => sourceFiles(dir).length < WANTED_FILES;

/** The planted problems still in the project. They only show once all the files are there. */
export function openProblems(dir) {
  if (isShort(dir)) return [];
  const code = sourceFiles(dir).map((name) => codeOf(readFileSync(join(dir, 'src', name), 'utf8')).code).join('\n');
  return PROBLEMS.filter(({ fix }) => !fix.test(code)).map(({ line }) => line);
}

/** Refuses a file name that the project file could not hold. */
function checkName(dir, name) {
  if (extname(name).toLowerCase() !== '.kl') throw new Error(`Not written: ${name} is not a .kl file. Name source files like levels.kl.`);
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
 * Nothing changes if the file is refused.
 */
export function writeSource(dir, { name, source }) {
  checkName(dir, name);
  const fault = faultIn(tidy(source));
  if (fault) throw new Error(`Not written: in ${name}, ${fault}.`);
  const path = join(dir, 'src', name);
  const before = existsSync(path) ? readFileSync(path, 'utf8') : null;
  mkdirSync(join(dir, 'src'), { recursive: true });
  mkdirSync(join(dir, 'undo'), { recursive: true });
  replaceFiles([join(dir, 'undo', UNDO_FILE)], JSON.stringify({ name, before }));
  replaceFiles([path], source);
  return { replaced: before !== null };
}

/** Takes back the last `write`. Returns what was done, in words. */
export function undoWrite(dir) {
  const record = join(dir, 'undo', UNDO_FILE);
  if (!existsSync(record)) return 'There is nothing more to undo. Only one step back is kept.';
  let last;
  try {
    last = JSON.parse(readFileSync(record, 'utf8'));
    // The record may come from someone else's project file: it must not point anywhere else.
    if (basename(last.name) !== last.name || extname(last.name).toLowerCase() !== '.kl') throw new Error();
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

const LEVELS = [
  'First Light', 'Low Tide', 'Two Gulls', 'The Stair', 'Driftwood', 'Fog Bank',
  'Broken Lens', 'Night Ferry', 'High Water', 'The Squall', 'Lamp Oil', 'Last Beacon',
];

/** A made-up playtest reply: always 12 lines. */
export function playReply(dir, picture) {
  const problems = openProblems(dir);
  const short = isShort(dir);
  const stuck = problems.some((line) => line.startsWith('FAIL level 7'));
  const levels = LEVELS.map((name, i) => `OK  level ${i + 1} "${name}": won 20/20, median ${18 + ((i * 13) % 37)}s`)
    .filter((_, i) => !(stuck && i === 6));
  if (!stuck && !short) levels.unshift(levels.splice(6, 1)[0]); // show that level 7 now passes
  const notes = short ? [`NOTE ${progress(dir)}; problems are looked for when all ${WANTED_FILES} are in`] : [];
  const fails = problems.filter((line) => line.startsWith('FAIL')).length;
  const total = problems.length
    ? `${problems.length} open: ${fails} FAIL, ${problems.length - fails} WARN. Fix them, then play again.`
    : short ? 'Nothing to fix so far. Write the next file.' : 'No problems open. You can ship.';
  return [
    'SIMULATED playtest: this test kit does not run your game.',
    ...problems,
    ...notes,
    ...levels.slice(0, 9 - problems.length - notes.length),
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
    return open.length ? open.join('\n') : `No warnings open (${progress(dir)}).`;
  }
  const text = topics.get(topic.toLowerCase());
  if (!text) {
    throw new Error(`No topic called ${JSON.stringify(topic.slice(0, 40))}. Topics: ${[...topics.keys(), 'warnings'].join(', ')}.`);
  }
  return `${topic.toLowerCase()} (help from this test kit)\n${text}`;
}
