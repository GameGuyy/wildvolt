// The source files of a project: taking them in, taking them out, and one step back.
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { checkSafeName, replaceFiles } from './project.mjs';

const MAX_FILE_BYTES = 200_000;
const MAX_FILE_NAME = 80;
const MAX_FILES = 50;
const UNDO_FILE = 'last.json';

const tooLarge = (bytes) => bytes > MAX_FILE_BYTES;

/** The names of the source files in the project. */
export function sourceFiles(dir) {
  const folder = join(dir, 'src');
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && extname(entry.name).toLowerCase() === '.wv')
    .map((entry) => entry.name)
    .sort();
}

export const lineCount = (source) => source.replace(/\n$/, '').split('\n').length;

/** "game.wv (251 lines), levels.wv (260 lines)", or "none yet". */
export function describeFiles(dir) {
  const described = sourceFiles(dir).map((name) => {
    const lines = lineCount(readFileSync(join(dir, 'src', name), 'utf8'));
    return `${name} (${lines} line${lines === 1 ? '' : 's'})`;
  });
  return described.join(', ') || 'none yet';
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
export function writeSource(dir, { name, source }, check) {
  checkName(dir, name);
  check({ name, source });
  const path = join(dir, 'src', name);
  const replaced = keepForUndo(dir, name);
  mkdirSync(join(dir, 'src'), { recursive: true });
  replaceFiles([path], source);
  return { replaced };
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
