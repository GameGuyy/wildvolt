// The project folder, the one file that carries it to a new chat, and the session log.
//
// Folder layout: kiln.json (the Project), log.jsonl (one call per line), src/ (source files)
// and undo/ (one step back).
import { randomBytes, randomInt } from 'node:crypto';
import {
  appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { MAX_BYTES, MAX_ENTRIES, readZip, writeZip } from './zip.mjs';

/**
 * @typedef {{ name: string, gameId: string, version: number, secret: string, finished: boolean,
 *   notes: string[] }} Project
 */

const PROJECT_FILE = 'kiln.json';
const LOG_FILE = 'log.jsonl';
const FOLDERS = ['src', 'undo'];
const SESSION_GAP = 30 * 60_000;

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
  const title = Array.from(seen, (part) => part.segment).slice(0, 30).join('').trim();
  return /[^\s\p{Default_Ignorable_Code_Point}]/u.test(title) ? title : 'My Game';
}

/** A file name from the title that every system accepts. */
function slugFor(title) {
  const slug = title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-/, '').slice(0, 40).replace(/-$/, '');
  if (!slug) return 'game';
  return /^(con|prn|aux|nul|com\d|lpt\d)$/.test(slug) ? `${slug}-game` : slug;
}

function parseProject(bytes) {
  let p;
  try {
    p = JSON.parse(String(bytes));
  } catch {
    p = null;
  }
  const valid = typeof p?.name === 'string'
    && typeof p.gameId === 'string' && /^[a-z][a-z0-9]{11}$/.test(p.gameId)
    && Number.isSafeInteger(p.version) && p.version >= 0
    && typeof p.secret === 'string'
    && typeof p.finished === 'boolean'
    && Array.isArray(p.notes) && p.notes.every((note) => typeof note === 'string');
  if (!valid) throw new Error(`not a Playkiln project: ${PROJECT_FILE} is damaged`);
  return p;
}

/** Writes beside each target, then renames, so a stopped write leaves the old file whole. */
function replaceFiles(paths, data, { failBeforeRename } = {}) {
  const temps = paths.map((path) => `${path}.${randomBytes(4).toString('hex')}.tmp`);
  try {
    for (const temp of temps) writeFileSync(temp, data);
    if (failBeforeRename) throw new Error('stopped before the rename');
    temps.forEach((temp, i) => renameSync(temp, paths[i]));
  } finally {
    for (const temp of temps) rmSync(temp, { force: true });
  }
}

/** Use this for every change to kiln.json. */
export function writeProject(dir, project) {
  const text = `${JSON.stringify(project, null, 2)}\n`;
  parseProject(text);
  replaceFiles([join(dir, PROJECT_FILE)], text);
}

/** @returns {Project} */
export function newProject(dir, name) {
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
  };
  writeProject(dir, project);
  return project;
}

/** @returns {Project} */
export function loadProject(dir) {
  let bytes;
  try {
    bytes = readFileSync(join(dir, PROJECT_FILE));
  } catch {
    throw new Error(`not a Playkiln project: there is no ${PROJECT_FILE} in ${dir}`);
  }
  return parseProject(bytes);
}

const inLayout = (name) => name === PROJECT_FILE || name === LOG_FILE
  || FOLDERS.some((folder) => name.startsWith(`${folder}/`));

/** Refuses names that point outside the folder or cannot be written on every system. */
function checkSafeName(name) {
  const parts = name.replace(/\/$/, '').split('/');
  const unsafe = /[\\:\p{Cc}]/u.test(name)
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

/** The files that travel in the project file, as `a/b` names. Anything else in the folder stays behind. */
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
 * Writes `<slug>.kiln` and an identical `<slug>.kiln.zip` in the project folder.
 * @param {string} dir
 * @param {{ failBeforeRename?: boolean }} [options] for the test of a stopped save
 * @returns {string[]} both paths
 */
export function saveProject(dir, options) {
  const project = loadProject(dir);
  const entries = projectFiles(dir).map((name) => ({ name, data: readFileSync(join(dir, name)) }));
  // Never write a file that openProject would refuse.
  try {
    if (entries.length > MAX_ENTRIES) throw new Error(`it has more than ${MAX_ENTRIES} files`);
    if (entries.reduce((sum, e) => sum + e.data.length, 0) > MAX_BYTES) throw new Error('it is larger than 20 MB');
    for (const { name } of entries) checkSafeName(name);
    checkNoClash(entries.map((e) => e.name));
  } catch (error) {
    throw new Error(`The project cannot be saved: ${error.message}.`);
  }
  const slug = slugFor(project.name);
  const paths = [join(dir, `${slug}.kiln`), join(dir, `${slug}.kiln.zip`)];
  replaceFiles(paths, writeZip(entries), options);
  return paths;
}

/**
 * The project's files out of a zip, also when a chat app wrapped them in one outer folder or in
 * an outer zip holding a single .kiln file.
 * @returns {Map<string, Buffer>} files only, all inside the layout
 */
function unpack(bytes, mayHoldKiln = true) {
  const all = [...readZip(bytes)];
  for (const [name] of all) checkSafeName(name);
  let files = all.filter(([name]) => !name.endsWith('/'));
  let names = all.map(([name]) => name);

  if (!files.some(([name]) => name === PROJECT_FILE)) {
    if (mayHoldKiln && files.length === 1 && /\.kiln(\.zip)?$/i.test(files[0][0])) return unpack(files[0][1], false);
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
    } catch {
      there = null;
    }
    if (there !== gameId) {
      throw new Error(`The folder ${dir} already holds another project. Open this one into an empty folder.`);
    }
  } else if (projectFiles(dir).length) {
    throw new Error(`The folder ${dir} already has files in src, undo or ${LOG_FILE}. Open into an empty folder.`);
  }
}

/**
 * Restores a project file, recognised by its contents, not its name. Nothing is written unless the
 * whole file is good. A copy of the same game already in `dir` is replaced.
 * @returns {Project}
 */
export function openProject(file, dir) {
  let files, project;
  try {
    let bytes;
    try {
      bytes = readFileSync(file);
    } catch {
      throw new Error('that file cannot be read');
    }
    files = unpack(bytes);
    if (!files.has(PROJECT_FILE)) throw new Error(`there is no ${PROJECT_FILE} inside`);
    project = parseProject(files.get(PROJECT_FILE));
  } catch (error) {
    throw new Error(`That file is not a Playkiln project: ${error.message.replace(/^not a Playkiln project: /, '')}.`);
  }
  checkTarget(dir, project.gameId);

  // Unpack to one side first, so a full disk leaves the folder as it was.
  mkdirSync(dir, { recursive: true });
  const staging = mkdtempSync(join(dir, '.opening-'));
  try {
    for (const [name, data] of files) {
      mkdirSync(dirname(join(staging, name)), { recursive: true });
      writeFileSync(join(staging, name), data);
    }
    // kiln.json goes first: if the rest is stopped, opening again finds the same game and finishes.
    renameSync(join(staging, PROJECT_FILE), join(dir, PROJECT_FILE));
    for (const name of [...FOLDERS, LOG_FILE]) {
      rmSync(join(dir, name), { recursive: true, force: true });
      if (existsSync(join(staging, name))) renameSync(join(staging, name), join(dir, name));
    }
    mkdirSync(join(dir, 'src'), { recursive: true });
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
  return project;
}

/** Adds one command to the log. `now` is the time the call ended, for tests. */
export function logCall(dir, { cmd, ms, inChars, outChars, now = Date.now() }) {
  const path = join(dir, LOG_FILE);
  const before = existsSync(path) ? readFileSync(path, 'utf8') : '';
  // A line cut off by a stopped command must not swallow this one.
  const newline = before && !before.endsWith('\n') ? '\n' : '';
  appendFileSync(path, `${newline}${JSON.stringify({ at: now, cmd, ms, inChars, outChars })}\n`);
}

function readLog(dir) {
  const path = join(dir, LOG_FILE);
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8').split('\n').flatMap((line) => {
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
 * What the log adds up to. A new session starts at an `open`, or after 30 minutes without a call;
 * the time between sessions is not counted.
 */
export function report(dir) {
  const sessions = [];
  const perCommand = new Map();
  let calls = 0, inChars = 0, outChars = 0;
  for (const call of readLog(dir)) {
    const start = call.at - call.ms;
    const session = sessions.at(-1);
    if (!session || call.cmd === 'open' || start - session.end >= SESSION_GAP) {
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
