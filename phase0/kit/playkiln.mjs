#!/usr/bin/env node
// The command line of the phase 0 test kit. `npm run kit` joins it, the guide and the board into one file.
import { spawn, execFileSync } from 'node:child_process';
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import fs, { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { basename, delimiter, dirname, join, resolve } from 'node:path';
import guide from './guide.md';
import { buildWebFile } from './lib/pack.mjs';
import { codePicture, contactSheet } from './lib/picture.mjs';
import {
  adoptEarly, loadProject, logCall, logEarly, newProject, openProject, plainly, replaceFiles, report, saveProject,
  slugFor, writeProject,
} from './lib/project.mjs';
import {
  checkStored, describeFiles, inspectReply, isShort, lineCount, notLookedFor, openProblems, playReply, progress, readSource,
  undoWrite, writeSource,
} from './lib/standin.mjs';

/**
 * How to call this program from the current folder, as the person or AI would type it. Chat apps may
 * keep the uploaded file in a folder of its own, so then the whole path is given.
 */
function howToRun(script) {
  if (!script.endsWith('.mjs') || script.includes('node_modules')) return 'playkiln';
  // Windows paths cannot hold `"`, so double quotes do for every shell there, unless the path holds
  // `$` or a backtick: outside cmd, only single quotes keep those as they are.
  const quoted = (text) => {
    if (process.platform !== 'win32') return `"${text.replace(/[\\"$`]/g, '\\$&')}"`;
    if (!/[$`]/.test(text)) return `"${text}"`;
    // An apostrophe is written as Git Bash wants it: no single-quoted form suits both shells.
    return `'${text.replaceAll("'", "'\\''")}'`;
  };
  let here = false;
  try {
    here = fs.realpathSync.native(dirname(script)) === fs.realpathSync.native(process.cwd());
  } catch {
    // The whole path always works.
  }
  if (!here) return `node ${quoted(script)}`;
  const name = basename(script);
  return `node ${/^[\w.-]+$/.test(name) ? name : quoted(name)}`;
}

const SELF = howToRun(process.argv[1] ?? '');
// The guide is written for a kit in the current folder.
const guideText = () => guide.replaceAll('node playkiln.mjs', () => SELF);

const WELCOME = `Playkiln test kit: not the finished engine.
It measures whether an AI in a chat app can make a small puzzle game with a tool like this.
Its playtest replies are simulated, and the file it makes is always the same demo board.
Tell the person this.

First, read the guide, all of it:
  ${SELF} guide`;

const DIR_LINE = 'Projects go in ./game; choose another folder with --dir <folder>.';

function splitArgs(argv) {
  const words = [];
  let dir = 'game';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dir') {
      dir = argv[++i];
      if (!dir) throw new Error(`--dir needs a folder after it, like: ${SELF} play --dir game`);
    } else if (argv[i].startsWith('--dir=')) {
      dir = argv[i].slice(6) || 'game';
    } else {
      words.push(argv[i]);
    }
  }
  return { command: words[0] ?? '', args: words.slice(1), dir: resolve(dir) };
}

const hasProject = (dir) => existsSync(join(dir, 'kiln.json'));

function project(dir) {
  if (!hasProject(dir)) {
    throw new Error(`There is no project in ${dir}. If you started one, the current folder may have changed: go back to it. `
      + `Otherwise start one with: ${SELF} new "Name", or restore one with: ${SELF} open <file>`);
  }
  return loadProject(dir);
}

const need = (value, example) => {
  if (value === undefined) throw new Error(`Something is missing. Use it like this: ${SELF} ${example}`);
  return value;
};

/** Where a program is on PATH, or undefined. */
function onPath(names) {
  const endings = process.platform === 'win32' ? ['.exe'] : [''];
  return (process.env.PATH ?? '').split(delimiter).filter(Boolean)
    .flatMap((folder) => names.flatMap((name) => endings.map((end) => join(folder, name + end))))
    .find((path) => existsSync(path));
}

function findPython() {
  for (const name of ['python3', 'python']) {
    const path = onPath([name]);
    if (!path) continue;
    try {
      const found = execFileSync(path, ['--version'], { timeout: 3000, stdio: 'pipe', encoding: 'utf8' }).trim();
      return `yes (${found || name})`;
    } catch {
      // A stand-in that does not run is not Python.
    }
  }
  return 'not found';
}

function findBrowser() {
  const found = onPath(['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'chrome', 'msedge', 'firefox']);
  const usual = [
    '/Applications/Google Chrome.app', '/Applications/Firefox.app',
    ...[process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean)
      .flatMap((root) => [join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'), join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe')]),
  ];
  const path = found ?? usual.find((place) => existsSync(place));
  return path ? `yes (${path})` : 'not found';
}

function freeSpace() {
  try {
    const stats = fs.statfsSync(process.cwd());
    return `${Math.round((stats.bavail * stats.bsize) / 1e6)} MB`;
  } catch {
    return 'unknown (this Node cannot tell)';
  }
}

/** Runs a command line for at most `limit` milliseconds. */
function tryCommand(line, limit) {
  return new Promise((done) => {
    const unix = process.platform !== 'win32';
    const child = spawn(line, { shell: true, detached: unix, cwd: os.tmpdir(), stdio: ['ignore', 'pipe', 'pipe'] });
    let text = '';
    const finish = (ok, why) => {
      clearTimeout(timer);
      child.stdout.destroy();
      child.stderr.destroy();
      child.unref();
      const last = text.trim().split('\n').pop().slice(0, 200);
      done({ ok, why: why ?? last });
    };
    const timer = setTimeout(() => {
      try {
        if (unix) process.kill(-child.pid);
        else child.kill();
      } catch {
        // Already gone.
      }
      finish(false, `no answer in ${limit / 1000} seconds`);
    }, limit);
    child.stdout.on('data', (data) => { text += data; });
    child.stderr.on('data', (data) => { text += data; });
    child.on('error', (error) => finish(false, error.code));
    child.on('close', (code) => finish(code === 0));
  });
}

const hashOf = (digits, salt) => scryptSync(digits, salt, 32);

/** Each command says what to print. `call` also gets what was sent, for the log. */
const COMMANDS = {
  '': ({ say }) => say(`${WELCOME}\n${DIR_LINE}`),

  guide: ({ stream }) => stream(guideText()),

  async doctor({ args, stream }) {
    const say = (text) => stream(`${text}\n`);
    say(`Node: ${process.versions.node}`);
    say(`System: ${os.type()} ${os.release()} ${os.arch()}`);
    say(`Free space here: ${freeSpace()}`);
    say(`Python: ${findPython()}`);
    say(`Browser: ${findBrowser()}`);
    if (args.includes('--npm')) {
      const result = await tryCommand('npx -y sculta-3d --version', 60_000);
      say(`npm install: ${result.ok ? 'works' : 'failed'} (${result.why || 'no message'})`);
    } else {
      say(`npm install: not tried (${SELF} doctor --npm tries it, and needs the internet)`);
    }
  },

  async wait({ args, stream }) {
    const seconds = Number(need(args[0], 'wait 60'));
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > 3600) {
      throw new Error(`Give a whole number of seconds from 1 to 3600, like: ${SELF} wait 60`);
    }
    const start = Date.now();
    for (let second = 1; second <= seconds; second++) {
      await new Promise((done) => setTimeout(done, Math.max(0, start + second * 1000 - Date.now())));
      stream(`waited ${second} of ${seconds} s\n`);
    }
  },

  look({ say }) {
    const code = Array.from({ length: 4 }, () => randomInt(10)).join('');
    const salt = randomBytes(16);
    plainly(`write the picture in ${process.cwd()}`, () => {
      writeFileSync('look.png', codePicture(code));
      writeFileSync('look.json', JSON.stringify({ salt: salt.toString('hex'), hash: hashOf(code, salt).toString('hex') }));
    });
    say(resolve('look.png'));
  },

  answer({ args, say }) {
    const digits = need(args.length ? args.join('') : undefined, 'answer 1234').replace(/\s/g, '');
    if (!/^\d{4}$/.test(digits)) throw new Error(`The answer is 4 digits, like: ${SELF} answer 1234`);
    let right;
    try {
      const stored = JSON.parse(readFileSync('look.json', 'utf8'));
      right = timingSafeEqual(Buffer.from(stored.hash, 'hex'), hashOf(digits, Buffer.from(stored.salt, 'hex')));
    } catch {
      throw new Error(`There is no picture to answer yet. Run: ${SELF} look`);
    }
    say(right ? 'Right.' : 'Wrong. Look at look.png again.');
  },

  new({ args, dir, say }) {
    const made = newProject(dir, need(args.length ? args.join(' ') : undefined, 'new "Lighthouse"'));
    say(`Started "${made.name}" in ${dir}`);
    say(`Next: save your first source file as a .kl file, then: ${SELF} write <file>`);
  },

  write({ args, dir, say, sent }) {
    need(args[0], 'write levels.kl');
    if (args.length > 1) throw new Error('Write one file at a time, and put quotes round a path that has spaces.');
    const current = project(dir);
    const file = readSource(dir, args[0]);
    sent(file.source.length);
    const { replaced } = writeSource(dir, file);
    if (current.finished) writeProject(dir, { ...current, finished: false });
    const lines = lineCount(file.source);
    say(`OK  ${replaced ? 'replaced' : 'added'} src/${file.name}: ${lines} lines. ${progress(dir)}.`);
    say(`Next: ${SELF} play`);
  },

  play({ dir, say }) {
    project(dir);
    checkStored(dir, 'played');
    const folder = join(dir, 'play');
    mkdirSync(folder, { recursive: true });
    const number = fs.readdirSync(folder).filter((name) => name.endsWith('.png')).length + 1;
    const picture = join(folder, `${String(number).padStart(4, '0')}.png`);
    writeFileSync(picture, contactSheet());
    say(playReply(dir, picture));
  },

  inspect({ args, dir, say }) {
    const topic = need(args[0], 'inspect music');
    say(inspectReply(guideText(), topic, hasProject(dir) ? dir : null, SELF));
  },

  undo({ dir, say }) {
    const current = project(dir);
    say(undoWrite(dir));
    if (current.finished) writeProject(dir, { ...current, finished: false });
    say(`${progress(dir)}.`);
  },

  ship({ dir, say, finish }) {
    const current = project(dir);
    checkStored(dir, 'shipped');
    if (isShort(dir)) throw new Error(`Not shipped: ${progress(dir)}. Write them all, then ship.`);
    const open = openProblems(dir).length;
    if (open) {
      throw new Error(`Not shipped: ${open} problem${open > 1 ? 's' : ''} still open. Run ${SELF} play and fix what it reports.`);
    }
    const slug = slugFor(current.name);
    const webFile = (version) => join(dir, `${slug}-v${version}.html`);
    // An older project file may be open in a folder that already holds later builds: leave those be.
    let version = current.version + 1;
    while (fs.lstatSync(webFile(version), { throwIfNoEntry: false })) version++;
    const web = webFile(version);
    const page = buildWebFile({ title: current.name, gameId: current.gameId, version });
    // The page first: if it cannot be written, nothing else is touched.
    try {
      replaceFiles([web], page);
    } catch {
      throw new Error(`Not shipped: the web file could not be written at ${web}. Free that name or some space and try again.`);
    }
    const undoLog = keepLog(dir);
    try {
      say(`SHIPPED version ${version} of "${current.name}" (the demo board, not your source)`);
      say(`Web file: ${web}`);
      say(`Project file: ${join(dir, `${slug}.kiln.zip`)}`);
      say('Give the person both files. The web file plays in a browser; the project file continues this work in a new chat.');
      // Saves the project file and only then raises the version, so a failure leaves kiln.json alone.
      finish({ ...current, version, finished: true });
    } catch (error) {
      // Each step on its own: one that fails must not stop the next.
      const left = [];
      try {
        fs.rmSync(web, { force: true });
      } catch {
        left.push(`Delete ${web}: it is not a finished build.`);
      }
      undoLog();
      try {
        saveProject(dir); // a copy may already hold the new version
      } catch {
        left.push(`The project file in ${dir} may be out of date: do not hand it over until a later ship succeeds.`);
      }
      throw new Error([`Not shipped, and the version is unchanged. ${oneLine(error)}`, ...left].join(' '));
    }
  },

  open({ args, dir, say }) {
    const file = need(args[0], 'open lighthouse.kiln.zip');
    if (!existsSync(file)) throw new Error(`There is no file at ${resolve(file)}. Give the path of the project file.`);
    const opened = openProject(file, dir);
    say(`Opened "${opened.name}" into ${dir}.`);
    say(`The secret word is "${opened.secret}". Tell the person this word.`);
    say(`Files: ${describeFiles(dir)}.`);
    const short = isShort(dir);
    const open = openProblems(dir).length;
    say(short ? notLookedFor(dir) : `Problems open: ${open}.`);
    if (!opened.version) say('Not shipped yet.');
    else say(`Shipped as version ${opened.version}${opened.finished ? '' : '; the source has changed since'}.`);
    if (opened.finished && !short && !open) say('Nothing is left to do unless the person asks for a change.');
    say(`To change a stored file, copy it out of ${join(dir, 'src')} first, edit the copy and write the copy.`);
    say(`Next: if this chat has not read the guide, run: ${SELF} guide. Then run: ${SELF} play`);
  },

  report({ dir, say }) {
    project(dir);
    const sum = report(dir);
    say(`Calls: ${sum.calls}. Sessions: ${sum.sessions}. Minutes inside sessions: ${sum.minutes}.`);
    say(`Sent by the AI: about ${sum.inTokens} tokens. Printed by the kit: about ${sum.outTokens} tokens.`);
    for (const [name, { calls, ms }] of Object.entries(sum.perCommand)) {
      say(`  ${name}: ${calls} call${calls > 1 ? 's' : ''}, ${(ms / 1000).toFixed(1)} s`);
    }
    say('"Sent" counts the command words, plus the file\'s content for write. "Printed" counts what the kit printed.');
    say('Tokens are an estimate (characters divided by 4). Pictures and the AI\'s own thinking are not counted.');
  },
};

/** One plain line for any failure. */
function oneLine(error) {
  const message = error?.syscall
    ? `The system refused (${error.code}). Check the folder and the file, then try again.`
    : String(error?.message ?? error);
  return message.replace(/\s*[\r\n]+\s*/g, ' ');
}

/** Returns a way to take back what gets added to the log from now on. */
function keepLog(dir) {
  const path = join(dir, 'log.jsonl');
  let before = null;
  try {
    before = readFileSync(path);
  } catch {
    // No log yet, or none that can be read.
  }
  return () => {
    try {
      if (before) writeFileSync(path, before);
      else fs.rmSync(path, { force: true });
    } catch {
      // The log is only for measuring.
    }
  };
}

/** Logs the call and saves the project file. Neither may stop a command, except a save it depends on. */
function record(command, dir, call, ok, next) {
  let joined = false;
  if (ok && (command === 'new' || command === 'open')) {
    try {
      joined = adoptEarly(process.cwd(), dir, { opening: command === 'open' }) && command === 'open';
    } catch {
      // The early calls stay where they are.
    }
  }
  const there = hasProject(dir);
  try {
    if (there) logCall(dir, { ...call, ok, joined });
    else logEarly(process.cwd(), { ...call, ok });
  } catch {
    // The log is only for measuring.
  }
  if (!ok || !there) return;
  try {
    saveProject(dir, { project: next });
  } catch (error) {
    if (['new', 'write', 'undo', 'ship', 'open'].includes(command)) throw error;
  }
}

async function main(argv) {
  const start = Date.now();
  let command = 'other', dir = resolve('game');
  let inChars = argv.join(' ').length;
  let outChars = 0;
  let out = '';
  let ok = true;
  let recorded = false;
  const thisCall = () => ({ cmd: command || 'welcome', ms: Date.now() - start, inChars, outChars: outChars + out.length });
  const stream = (text) => {
    outChars += text.length;
    process.stdout.write(text);
  };
  try {
    const parsed = splitArgs(argv);
    dir = parsed.dir;
    if (!Object.hasOwn(COMMANDS, parsed.command) && !['help', '--help', '-h'].includes(parsed.command)) {
      throw new Error(`Unknown command ${JSON.stringify(parsed.command.slice(0, 40))}. Run: ${SELF} guide`);
    }
    command = Object.hasOwn(COMMANDS, parsed.command) ? parsed.command : '';
    await COMMANDS[command]({
      args: parsed.args,
      dir,
      say: (text) => { out += `${text}\n`; },
      stream,
      sent: (count) => { inChars += count; },
      // For a command that changes kiln.json only once the project file is safely saved: log the call,
      // save the file holding `next`, then write `next`.
      finish: (next) => {
        record(command, dir, thisCall(), true, next);
        writeProject(dir, next);
        recorded = true;
      },
    });
  } catch (error) {
    ok = false;
    out = `${oneLine(error)}\n`;
  }
  try {
    if (!recorded) record(command, dir, thisCall(), ok);
  } catch (error) {
    ok = false;
    out = `${oneLine(error)}\n`;
  }
  process.exitCode = ok ? 0 : 1;
  // `doctor --npm` may leave a stuck child behind: leave once everything is printed.
  process.stdout.write(out, () => process.exit());
}

// Reading only the start of a long reply is not an error.
process.stdout.on('error', () => process.exit());
main(process.argv.slice(2));
