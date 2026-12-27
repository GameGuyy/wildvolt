// What every Wildvolt kit shares: reading the command line, naming itself, keeping the log and the project file up to
// date, and the commands that do not depend on the kind of game.
import { execFileSync } from 'node:child_process';
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import fs, { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, delimiter, dirname, join, resolve } from 'node:path';
import { codePicture } from './picture.mjs';
import {
  adoptEarly, loadProject, logCall, logEarly, plainly, replaceFiles, report, saveProject, slugFor, writeProject,
} from './project.mjs';

/** The commands that must not succeed unless the project file could be saved. */
const CHANGING = ['new', 'write', 'remove', 'undo', 'ship', 'open'];

/**
 * How to call this program from the current folder, as the person or AI would type it. Chat apps may
 * keep the uploaded file in a folder of its own, so then the whole path is given.
 */
export function howToRun(script) {
  if (!script.endsWith('.mjs') || script.includes('node_modules')) return 'wildvolt';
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

export const hasProject = (dir) => existsSync(join(dir, 'volt.json'));

/** Where a program is on PATH, or undefined. */
function onPath(names) {
  const endings = process.platform === 'win32' ? ['.exe'] : [''];
  return (process.env.PATH ?? '').split(delimiter).filter(Boolean)
    .flatMap((folder) => names.flatMap((name) => endings.map((end) => join(folder, name + end))))
    .find((path) => existsSync(path));
}

export function findPython() {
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

export function findBrowser() {
  const found = onPath(['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'chrome', 'msedge', 'firefox']);
  const usual = [
    '/Applications/Google Chrome.app', '/Applications/Firefox.app',
    ...[process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean)
      .flatMap((root) => [join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'), join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe')]),
  ];
  const path = found ?? usual.find((place) => existsSync(place));
  return path ? `yes (${path})` : 'not found';
}

export function freeSpace() {
  try {
    const stats = fs.statfsSync(process.cwd());
    return `${Math.round((stats.bavail * stats.bsize) / 1e6)} MB`;
  } catch {
    return 'unknown (this Node cannot tell)';
  }
}

const hashOf = (digits, salt) => scryptSync(digits, salt, 32);

/** One plain line for any failure. */
export function oneLine(error) {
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

/** Whether the program runs from the folder it was built in, and there: then it leaves no file among its own source. */
function atItsSource() {
  const root = resolve(dirname(process.argv[1] ?? ''), '..');
  return existsSync(join(root, 'build.mjs')) && existsSync(join(root, 'core', 'kit', 'shell.mjs')) && [root, dirname(root)].includes(process.cwd());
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
    else if (!atItsSource()) logEarly(process.cwd(), { ...call, ok });
  } catch {
    // The log is only for measuring.
  }
  if (!ok || !there) return;
  try {
    saveProject(dir, { project: next });
  } catch (error) {
    if (CHANGING.includes(command)) throw error;
  }
}

/** The parts of a kit whose replies say how to call it. */
export function makeShell(self, newExample = 'new "Name"') {
  function splitArgs(argv) {
    const words = [];
    let dir = 'game';
    for (let i = 0; i < argv.length; i++) {
      if (argv[i] === '--dir') {
        dir = argv[++i];
        if (!dir) throw new Error(`--dir needs a folder after it, like: ${self} play --dir game`);
      } else if (argv[i].startsWith('--dir=')) {
        dir = argv[i].slice(6) || 'game';
      } else {
        words.push(argv[i]);
      }
    }
    return { command: words[0] ?? '', args: words.slice(1), dir: resolve(dir) };
  }

  function project(dir) {
    if (!hasProject(dir)) {
      throw new Error(`There is no project in ${dir}. If you started one, the current folder may have changed: go back to it. `
        + `Otherwise start one with: ${self} ${newExample}, or restore one with: ${self} open <file>`);
    }
    return loadProject(dir);
  }

  const need = (value, example) => {
    if (value === undefined) throw new Error(`Something is missing. Use it like this: ${self} ${example}`);
    return value;
  };

  /**
   * Commands that are the same in every kit. `commands` gives the kit's whole list, for its report.
   * `longestWait` keeps `wait` below the time one command may run.
   */
  const common = (commands, { longestWait = 3600, version } = {}) => ({
    async wait({ args, stream }) {
      const seconds = Number(need(args[0], 'wait 30'));
      if (!Number.isInteger(seconds) || seconds < 1 || seconds > longestWait) {
        throw new Error(`Give a whole number of seconds from 1 to ${longestWait}, like: ${self} wait 30`);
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
      if (!/^\d{4}$/.test(digits)) throw new Error(`The answer is 4 digits, like: ${self} answer 1234`);
      let right;
      try {
        const stored = JSON.parse(readFileSync('look.json', 'utf8'));
        right = timingSafeEqual(Buffer.from(stored.hash, 'hex'), hashOf(digits, Buffer.from(stored.salt, 'hex')));
      } catch {
        throw new Error(`There is no picture to answer yet. Run: ${self} look`);
      }
      say(right ? 'Right.' : 'Wrong. Look at look.png again.');
    },

    report({ dir, say }) {
      project(dir);
      if (version) say(`Wildvolt ${version}`);
      const sum = report(dir, [...Object.keys(commands()), 'welcome', 'other']);
      say(`Calls: ${sum.calls}. Sessions: ${sum.sessions}. Minutes inside sessions: ${sum.minutes}.`);
      say(`Sent by the AI: about ${sum.inTokens} tokens. Printed by the kit: about ${sum.outTokens} tokens.`);
      for (const [name, { calls, ms }] of Object.entries(sum.perCommand)) {
        say(`  ${name}: ${calls} call${calls > 1 ? 's' : ''}, ${(ms / 1000).toFixed(1)} s`);
      }
      say('"Sent" counts the command words, plus the file\'s content for write. "Printed" counts what the kit printed.');
      say('Tokens are an estimate (characters divided by 4). Pictures and the AI\'s own thinking are not counted.');
    },
  });

  /**
   * Writes the web file and the project file, or neither. `makePage` gives the page of a version. Both files are
   * named after the project; `title` and `about` are what to say of the game.
   */
  function ship({ dir, current, title, about, makePage, say, finish }) {
    const webFile = (version) => join(dir, `${slugFor(current.name)}-v${version}.html`);
    // An older project file may be open in a folder that already holds later builds: leave those be.
    let version = current.version + 1;
    while (fs.lstatSync(webFile(version), { throwIfNoEntry: false })) version++;
    const web = webFile(version);
    const page = makePage(version);
    // The page first: if it cannot be written, nothing else is touched.
    try {
      replaceFiles([web], page);
    } catch {
      throw new Error(`Not shipped: the web file could not be written at ${web}. Free that name or some space and try again.`);
    }
    const undoLog = keepLog(dir);
    try {
      say(`SHIPPED version ${version} of "${title}" (${about})`);
      say(`Web file: ${web}`);
      say(`Project file: ${join(dir, `${slugFor(current.name)}.volt.zip`)}`);
      say('Give the person both files. The web file plays in a browser; the project file continues this work in a new chat.');
      // Saves the project file and only then raises the version, so a failure leaves volt.json alone.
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
  }

  async function run(commands, argv) {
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
      // Settles when it is printed: a command that goes on to work hard has to wait for that, or nothing shows.
      return new Promise((done) => process.stdout.write(text, done));
    };
    try {
      const parsed = splitArgs(argv);
      dir = parsed.dir;
      if (!Object.hasOwn(commands, parsed.command) && !['help', '--help', '-h'].includes(parsed.command)) {
        throw new Error(`Unknown command ${JSON.stringify(parsed.command.slice(0, 40))}. Run: ${self} guide`);
      }
      command = Object.hasOwn(commands, parsed.command) ? parsed.command : '';
      await commands[command]({
        args: parsed.args,
        dir,
        say: (text) => { out += `${text}\n`; },
        stream,
        sent: (count) => { inChars += count; },
        // For a command that changes volt.json only once the project file is safely saved: log the call,
        // save the file holding `next`, then write `next`.
        finish: (next) => {
          record(command, dir, thisCall(), true, next);
          writeProject(dir, next);
          recorded = true;
        },
      });
    } catch (error) {
      ok = false;
      out = error?.lines ? `${error.lines.join('\n')}\n` : `${oneLine(error)}\n`;
    }
    try {
      if (!recorded) record(command, dir, thisCall(), ok);
    } catch (error) {
      ok = false;
      out = `${oneLine(error)}\n`;
    }
    process.exitCode = ok ? 0 : 1;
    // A command may leave a stuck child behind: leave once everything is printed.
    process.stdout.write(out, () => process.exit());
  }

  return { project, need, common, ship, run };
}
