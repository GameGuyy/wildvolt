// The project folder, the one file that carries it to a new chat, and the session log.
//
// Folder layout: volt.json (the Project), log.jsonl (one call per line), src/ (source files)
// and undo/ (one step back).
import { randomBytes, randomInt } from 'node:crypto';
import {
  appendFileSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync,
  rmSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { MAX_BYTES, MAX_ENTRIES, readZip, writeZip } from './zip.mjs';

/**
 * @typedef {{ name: string, gameId: string, version: number, secret: string, finished: boolean,
 *   notes: string[], kit?: string, kind?: string }} Project
 */

const PROJECT_FILE = 'volt.json';
const LOG_FILE = 'log.jsonl';
// Calls made before there is a project, kept in the folder the kit is run from.
const EARLY_FILE = 'wildvolt-early.jsonl';
const FOLDERS = ['src', 'undo'];
const SESSION_GAP = 30 * 60_000;
// A project of 20 MB unpacked is never this big as a file.
const MAX_FILE = 25 * 1024 * 1024;
const MAX_NAME = 200;
const MAX_PARTS = 10;
// Files that systems and unzip programs add by themselves.
const JUNK = /(^|\/)__MACOSX\/|(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i;

const WORDS = (
  'acorn almond amber anchor apple apricot arrow autumn badger bamboo banana basil basket beacon beaver berry ' +
  'biscuit blossom bonnet bottle bramble bread breeze brick bridge brook bubble bucket butter button cabin cactus ' +
  'camel candle canoe carpet carrot castle cedar cello cherry chimney cinnamon clover cobalt cocoa coconut comet ' +
  'compass cookie copper coral cotton cottage cricket crystal cupboard cushion daisy dolphin donkey drum eagle ' +
  'ember engine falcon feather fennel fern fiddle fig flannel flute forest fountain fox garden garlic ginger ' +
  'giraffe glacier goose granite grape guitar hammock harbor hazel hedgehog helmet heron honey island ivory ivy ' +
  'jacket jasmine jelly jigsaw jungle juniper kettle kitten kiwi ladder lagoon lantern lark lemon lentil lettuce ' +
  'lilac lily linen lizard llama lobster locket lotus magnet mango maple marble meadow melon mitten monkey moss ' +
  'muffin mustard nectar needle noodle nutmeg oasis ocean olive onion orange orchid otter owl paddle pancake ' +
  'panda papaya parrot peach peanut pebble pelican pencil penguin pepper piano pickle pigeon pillow pine plum ' +
  'pocket pony poppy potato pretzel puddle pumpkin puzzle quartz quilt rabbit radish rainbow raisin raven ribbon ' +
  'river rocket saddle saffron sandal sapphire scarf shell snail sparrow spoon squirrel starfish sunflower swan ' +
  'teapot thimble thistle tiger tomato tulip turtle violin walnut'
).split(' ');

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

const REASONS = {
  ENOENT: 'something is not there. Check the name and try again',
  ENOSPC: 'the disk is full. Free some space and try again',
  EDQUOT: 'the disk is full. Free some space and try again',
  EACCES: 'a file is locked, or this folder cannot be written to. Close whatever is using it, or use another folder',
  EPERM: 'a file is locked, or this folder cannot be written to. Close whatever is using it, or use another folder',
  EBUSY: 'a file is locked or not allowed. Close whatever is using it and try again',
  EROFS: 'this place is read-only. Use another folder',
  ENOTDIR: 'a file is where a folder is needed. Use another folder',
  EEXIST: 'a file is where a folder is needed. Use another folder',
  EISDIR: 'a folder is where a file is needed. Move it away and try again',
};

/** Runs file work, turning a system error into one plain line. */
export function plainly(doing, work) {
  try {
    return work();
  } catch (error) {
    if (!error.syscall) throw error;
    const reason = REASONS[error.code] ?? 'the system refused. Check the folder and try again';
    throw new Error(`Could not ${doing}: ${reason}.`);
  }
}

function checkFolder(dir) {
  if (statSync(dir, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`${dir} is a file, not a folder. Choose a folder.`);
  }
}

export function newGameId() {
  const pick = (from) => from[randomInt(from.length)];
  return pick(LETTERS) + Array.from({ length: 11 }, () => pick(`${LETTERS}0123456789`)).join('');
}

/** The game's title: what was typed, made safe to show. */
export function titleFor(name) {
  const text = String(name)
    // Control characters, lone halves of characters, and the marks that reverse reading direction.
    // The joiner inside emoji (U+200D) is none of these.
    .replace(/[\p{Cc}\p{Cs}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, '')
    .trim();
  const seen = new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text);
  let title = '';
  let count = 0;
  // The length limit is for characters piled high with marks, which count as one.
  for (const { segment } of seen) {
    if (count++ === 30 || title.length + segment.length > 500) break;
    title += segment;
  }
  title = title.trim();
  return /[^\s\p{Default_Ignorable_Code_Point}]/u.test(title) ? title : 'My Game';
}

/** A file name from the title that every system accepts. */
export function slugFor(title) {
  const slug = title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-/, '').slice(0, 40).replace(/-$/, '');
  if (!slug) return 'game';
  return /^(con|prn|aux|nul|com\d|lpt\d)$/.test(slug) ? `${slug}-game` : slug;
}

/** Reads volt.json, which may come from someone else: the name is cleaned and the rest checked. */
function parseProject(bytes) {
  let p;
  try {
    p = JSON.parse(String(bytes));
  } catch {
    p = null;
  }
  const valid = typeof p?.name === 'string' && p.name.length <= 1000
    && typeof p.gameId === 'string' && /^[a-z][a-z0-9]{11}$/.test(p.gameId)
    && Number.isInteger(p.version) && p.version >= 0 && p.version <= 1_000_000
    && typeof p.secret === 'string' && /^[a-z]{1,20}$/.test(p.secret)
    && typeof p.finished === 'boolean'
    && (p.kit === undefined || (typeof p.kit === 'string' && /^[\d.]{1,20}$/.test(p.kit)))
    && (p.kind === undefined || (typeof p.kind === 'string' && /^[a-z]{1,20}$/.test(p.kind)))
    && Array.isArray(p.notes) && p.notes.length <= 200
    && p.notes.every((note) => typeof note === 'string' && note.length <= 2000);
  if (!valid) throw new Error(`not a Wildvolt project: ${PROJECT_FILE} is damaged`);
  return { ...p, name: titleFor(p.name) };
}

/** Writes beside each target, then renames, so a stopped write leaves the old file whole. */
export function replaceFiles(paths, data, { failBeforeRename } = {}) {
  const temps = paths.map((path) => `${path}.${randomBytes(4).toString('hex')}.tmp`);
  try {
    for (const temp of temps) writeFileSync(temp, data);
    if (failBeforeRename) throw new Error('stopped before the rename');
    temps.forEach((temp, i) => renameSync(temp, paths[i]));
  } finally {
    for (const temp of temps) rmSync(temp, { force: true });
  }
}

/** volt.json as text, refused if it could not be read back. */
function projectText(project) {
  const text = `${JSON.stringify(project, null, 2)}\n`;
  parseProject(text);
  return text;
}

/** Use this for every change to volt.json. */
export function writeProject(dir, project) {
  const text = projectText(project);
  plainly(`save the project in ${dir}`, () => replaceFiles([join(dir, PROJECT_FILE)], text));
}

/** `more` may hold `kit`, the version of the kit that made it, and `kind`, its kind of game. @returns {Project} */
export function newProject(dir, name, more = {}) {
  return plainly(`start a project in ${dir}`, () => {
    checkFolder(dir);
    if (existsSync(join(dir, PROJECT_FILE))) {
      throw new Error(`This folder already has a project: ${dir}. Start the new one in another folder.`);
    }
    mkdirSync(join(dir, 'src'), { recursive: true });
    const project = {
      name: titleFor(name),
      gameId: newGameId(),
      version: 0,
      secret: WORDS[randomInt(WORDS.length)],
      finished: false,
      notes: [],
      ...more,
    };
    writeProject(dir, project);
    return project;
  });
}

/** @returns {Project} */
export function loadProject(dir) {
  return plainly(`read the project in ${dir}`, () => {
    let bytes;
    try {
      bytes = readFileSync(join(dir, PROJECT_FILE));
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
      throw new Error(`not a Wildvolt project: there is no ${PROJECT_FILE} in ${dir}. Open a project file or start one.`);
    }
    return parseProject(bytes);
  });
}

const inLayout = (name) => name === PROJECT_FILE || name === LOG_FILE
  || FOLDERS.some((folder) => name.startsWith(`${folder}/`));

/** Refuses names that point outside the folder or cannot be written on every system. */
export function checkSafeName(name) {
  // First of all: later checks must never work through a huge name.
  const parts = name.length <= MAX_NAME && name.replace(/\/$/, '').split('/');
  if (!parts || parts.length > MAX_PARTS) throw new Error('it holds a file name that is too long or too deep');
  const unsafe = /[\\:<>"|?*\p{Cc}]/u.test(name)
    || parts.some((part) => part === '' || /[. ]$/.test(part) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part));
  if (unsafe) throw new Error(`it holds an unsafe file name, ${JSON.stringify(name)}`);
}

/** Refuses two files with one name (capitals aside), or a file where a folder has to be. */
function checkNoClash(names) {
  const files = new Set();
  const folders = new Set();
  for (const name of names) {
    const parts = name.toLowerCase().split('/');
    const path = parts.join('/');
    const above = parts.slice(1).map((_, i) => parts.slice(0, i + 1).join('/'));
    if (files.has(path) || folders.has(path) || above.some((folder) => files.has(folder))) {
      throw new Error(`two of its files would land on one, ${JSON.stringify(name)}`);
    }
    files.add(path);
    for (const folder of above) folders.add(folder);
  }
}

/** The files in the project's part of the folder, as `a/b` names. Anything else stays behind. */
function projectFiles(dir) {
  const names = [];
  const add = (name) => {
    const stat = lstatSync(join(dir, name), { throwIfNoEntry: false });
    if (stat?.isFile()) names.push(name);
    if (stat?.isDirectory()) for (const child of readdirSync(join(dir, name)).sort()) add(`${name}/${child}`);
  };
  for (const name of [PROJECT_FILE, LOG_FILE, ...FOLDERS]) add(name);
  return names;
}

/**
 * Writes `<slug>.volt` and an identical `<slug>.volt.zip` in the project folder.
 * @param {string} dir
 * @param {{ project?: Project, failBeforeRename?: boolean }} [options] `project` is packed in place of
 *   volt.json, for a change that is only written there once it is safely in the project file;
 *   `failBeforeRename` is for the test of a stopped save
 * @returns {string[]} both paths
 */
export function saveProject(dir, options) {
  const project = options?.project ?? loadProject(dir);
  return plainly(`save the project in ${dir}`, () => {
    const next = options?.project && Buffer.from(projectText(options.project));
    const all = projectFiles(dir)
      .map((name) => ({ name, data: next && name === PROJECT_FILE ? next : readFileSync(join(dir, name)) }));
    const entries = all.filter(({ name }) => !JUNK.test(name));
    // Never write a file that openProject would refuse.
    try {
      if (all.length > MAX_ENTRIES) throw new Error(`it has more than ${MAX_ENTRIES} files`);
      if (all.reduce((sum, e) => sum + e.data.length, 0) > MAX_BYTES) throw new Error('it is larger than 20 MB');
      for (const { name } of all) checkSafeName(name);
      checkNoClash(entries.map((e) => e.name));
    } catch (error) {
      throw new Error(`The project cannot be saved: ${error.message}.`);
    }
    const slug = slugFor(project.name);
    const paths = [join(dir, `${slug}.volt`), join(dir, `${slug}.volt.zip`)];
    replaceFiles(paths, writeZip(entries), options);
    return paths;
  });
}

/** Wildvolt was called Playkiln until 27 December 2026. Its projects had other file names. */
function fromOldNames([name, data]) {
  const now = name.replace(/(^|\/)kiln\.json$/, '$1volt.json').replace(/\.kl$/i, '.wv').replace(/\.kiln(\.zip)?$/i, '.volt$1');
  if (!/(^|\/)undo\/last\.json$/.test(name)) return [now, data];
  return [now, Buffer.from(String(data).replace(/("name"\s*:\s*"[^"\\]{1,60})\.kl"/i, '$1.wv"'))];
}

/**
 * The project's files out of a zip, also when a chat app wrapped them in one outer folder or in
 * an outer zip holding a single .volt file.
 * @returns {Map<string, Buffer>} files only, all inside the layout
 */
function unpack(bytes, mayHoldVolt = true) {
  let all = [...readZip(bytes)].map(fromOldNames);
  for (const [name] of all) checkSafeName(name);
  all = all.filter(([name]) => !JUNK.test(name));
  let files = all.filter(([name]) => !name.endsWith('/'));
  let names = all.map(([name]) => name);

  if (!files.some(([name]) => name === PROJECT_FILE)) {
    if (mayHoldVolt && files.length === 1 && /\.volt(\.zip)?$/i.test(files[0][0])) return unpack(files[0][1], false);
    const top = `${names[0]?.split('/')[0]}/`;
    if (names.every((name) => name.startsWith(top)) && files.some(([name]) => name === top + PROJECT_FILE)) {
      files = files.map(([name, data]) => [name.slice(top.length), data]);
      names = names.map((name) => name.slice(top.length)).filter(Boolean);
    }
  }

  const stray = names.find((name) => !inLayout(name));
  if (stray !== undefined) throw new Error(`it holds a file that does not belong, ${JSON.stringify(stray)}`);
  checkNoClash(files.map(([name]) => name));
  return new Map(files);
}

/** A folder may only be written into if it is free, or already holds this same game. */
function checkTarget(dir, gameId) {
  if (existsSync(join(dir, PROJECT_FILE))) {
    let there;
    try {
      there = loadProject(dir).gameId;
    } catch (error) {
      if (!error.message.startsWith('not a Wildvolt project')) throw error;
      there = null;
    }
    if (there !== gameId) {
      throw new Error(`The folder ${dir} already holds another project. Open this one into an empty folder.`);
    }
  } else if (projectFiles(dir).some((name) => !JUNK.test(name))) {
    throw new Error(`The folder ${dir} already has files in src, undo or ${LOG_FILE}. Open into an empty folder.`);
  }
}

/**
 * Puts the unpacked files in place of the project's parts. The old parts wait in the staging folder
 * until every new one is in, and go back if a step fails.
 */
function replaceParts(dir, files, failAt) {
  mkdirSync(dir, { recursive: true });
  const staging = mkdtempSync(join(dir, '.opening-'));
  const fresh = join(staging, 'new');
  const old = join(staging, 'old');
  const undo = [];
  let keepStaging = false;
  try {
    mkdirSync(old);
    for (const [name, data] of files) {
      mkdirSync(dirname(join(fresh, name)), { recursive: true });
      writeFileSync(join(fresh, name), data);
    }
    // volt.json goes first, and is never missing: if this is stopped dead, opening again finishes it.
    for (const name of [PROJECT_FILE, ...FOLDERS, LOG_FILE]) {
      const here = join(dir, name);
      if (existsSync(here)) {
        if (name === PROJECT_FILE) copyFileSync(here, join(old, name));
        else renameSync(here, join(old, name));
        undo.push(() => renameSync(join(old, name), here));
      }
      if (failAt === name) throw new Error(`stopped at ${name}`);
      if (existsSync(join(fresh, name))) {
        renameSync(join(fresh, name), here);
        // Undone before the old part comes back, as the list runs backwards.
        undo.push(() => renameSync(here, join(fresh, name)));
      }
    }
    mkdirSync(join(dir, 'src'), { recursive: true });
  } catch (error) {
    try {
      for (const step of undo.reverse()) step();
    } catch {
      keepStaging = true; // it may hold the only copy of an old file
      throw new Error(`Could not finish opening into ${dir}. Open the project file there again.`);
    }
    throw error;
  } finally {
    try {
      if (!keepStaging) rmSync(staging, { recursive: true, force: true });
    } catch {
      // A leftover folder does no harm and is never packed.
    }
  }
}

/**
 * Restores a project file, recognised by its contents, not its name. Nothing is written unless the
 * whole file is good. A copy of the same game already in `dir` is replaced.
 * @param {string} file
 * @param {string} dir
 * @param {{ failAt?: string, check?: (files: Map<string, Buffer>) => void, unwrap?: (bytes: Buffer) => Buffer }} [options]
 *   `failAt` is for the test of a stopped replacement; `check` may throw a reason to refuse the files before anything is
 *   written; `unwrap` may take the project out of another kind of file
 * @returns {Project}
 */
export function openProject(file, dir, { failAt, check, unwrap = (all) => all } = {}) {
  const refuse = (why) => new Error(`That file is not a Wildvolt project: ${why}.`);
  const bytes = plainly(`read ${file}`, () => {
    const stat = statSync(file);
    if (!stat.isFile()) throw new Error(`Could not read ${file}: it is a folder. Give the project file itself.`);
    if (stat.size > MAX_FILE) throw refuse('it is larger than 25 MB');
    return readFileSync(file);
  });
  let files, project;
  try {
    files = unpack(unwrap(bytes));
    if (!files.has(PROJECT_FILE)) throw new Error(`there is no ${PROJECT_FILE} inside`);
    project = parseProject(files.get(PROJECT_FILE));
    check?.(files);
  } catch (error) {
    throw refuse(error.message.replace(/^not a Wildvolt project: /, ''));
  }
  plainly(`open the project into ${dir}`, () => {
    checkFolder(dir);
    checkTarget(dir, project.gameId);
    replaceParts(dir, files, failAt);
  });
  return project;
}

/** Adds lines to a log. A line cut off by a stopped command must not swallow the next one. */
function appendLines(path, calls) {
  plainly(`write the log in ${dirname(path)}`, () => {
    const before = existsSync(path) ? readFileSync(path, 'utf8') : '';
    const newline = before && !before.endsWith('\n') ? '\n' : '';
    appendFileSync(path, `${newline}${calls.map((call) => `${JSON.stringify(call)}\n`).join('')}`);
  });
}

const logLine = ({ cmd, ms, inChars, outChars, ok = true, joined, now = Date.now() }) => (
  { at: now, cmd, ms, inChars, outChars, ok, ...(joined && { joined }) }
);

/** Adds one command to the log. `now` is the time the call ended, for tests. */
export function logCall(dir, call) {
  appendLines(join(dir, LOG_FILE), [logLine(call)]);
}

/** Adds one command to the log kept in `folder` until there is a project to hold it. */
export function logEarly(folder, call) {
  appendLines(join(folder, EARLY_FILE), [logLine(call)]);
}

/**
 * Moves the early log of `folder` into the project's log. When a project is being opened, those
 * calls are the start of a new session, and the `open` that follows must be logged as `joined`.
 * @returns {boolean} whether there was anything to move
 */
export function adoptEarly(folder, dir, { opening = false } = {}) {
  const path = join(folder, EARLY_FILE);
  const calls = readCalls(path);
  if (!calls.length) return false;
  if (opening) calls[0].fresh = true;
  appendLines(join(dir, LOG_FILE), calls);
  plainly(`clear the early log in ${folder}`, () => rmSync(path, { force: true }));
  return true;
}

function readCalls(path) {
  const text = plainly(`read the log in ${dirname(path)}`, () => (existsSync(path) ? readFileSync(path, 'utf8') : ''));
  return text.split('\n').flatMap((line) => {
    try {
      const call = JSON.parse(line);
      const valid = typeof call?.cmd === 'string'
        && [call.at, call.ms, call.inChars, call.outChars].every(Number.isFinite);
      return valid ? [call] : [];
    } catch {
      return [];
    }
  });
}

/**
 * What the log adds up to. A new session starts at an `open` that succeeded (or at the calls made just
 * before it in a new chat), or after 30 minutes without a call; the time between sessions is not counted.
 * With `known`, only calls of those names count: the log may come from someone else, and its names are printed.
 */
export function report(dir, known) {
  const sessions = [];
  const perCommand = new Map();
  let calls = 0, inChars = 0, outChars = 0;
  for (const call of readCalls(join(dir, LOG_FILE))) {
    if (known && !known.includes(call.cmd)) continue;
    const start = call.at - call.ms;
    const session = sessions.at(-1);
    const opens = call.fresh || (call.cmd === 'open' && call.ok !== false && !call.joined);
    if (!session || opens || start - session.end >= SESSION_GAP) {
      sessions.push({ start, end: call.at });
    } else {
      session.end = call.at;
    }
    calls += 1;
    inChars += call.inChars;
    outChars += call.outChars;
    const sum = perCommand.get(call.cmd) ?? { calls: 0, ms: 0 };
    perCommand.set(call.cmd, { calls: sum.calls + 1, ms: sum.ms + call.ms });
  }
  const time = sessions.reduce((total, s) => total + Math.max(0, s.end - s.start), 0);
  return {
    calls,
    minutes: Math.round(time / 6000) / 10,
    inTokens: Math.round(inChars / 4),
    outTokens: Math.round(outChars / 4),
    sessions: sessions.length,
    perCommand: Object.fromEntries(perCommand),
    note: 'Tokens are an estimate: characters divided by 4.',
  };
}
