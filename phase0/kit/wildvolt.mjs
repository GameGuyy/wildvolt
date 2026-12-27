#!/usr/bin/env node
// The command line of the phase 0 test kit. `npm run kit` joins it, the guide and the board into one file.
import { spawn } from 'node:child_process';
import fs, { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join, resolve } from 'node:path';
import { findBrowser, findPython, freeSpace, hasProject, howToRun, makeShell } from '../../engine/kit/lib/shell.mjs';
import guide from './guide.md';
import { buildWebFile } from './lib/pack.mjs';
import { contactSheet } from './lib/picture.mjs';
import { newProject, openProject, writeProject } from './lib/project.mjs';
import {
  checkStored, describeFiles, inspectReply, isShort, lineCount, notLookedFor, openProblems, playReply, progress, readSource,
  undoWrite, writeSource,
} from './lib/standin.mjs';

const SELF = howToRun(process.argv[1] ?? '');
const { project, need, common, ship, run } = makeShell(SELF);
// The guide is written for a kit in the current folder.
const guideText = () => guide.replaceAll('node wildvolt.mjs', () => SELF);

const WELCOME = `Wildvolt test kit: not the finished engine.
It measures whether an AI in a chat app can make a small puzzle game with a tool like this.
Its playtest replies are simulated, and the file it makes is always the same demo board.
Tell the person this.

First, read the guide, all of it:
  ${SELF} guide`;

const DIR_LINE = 'Projects go in ./game; choose another folder with --dir <folder>.';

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

  ...common(() => COMMANDS),

  new({ args, dir, say }) {
    const made = newProject(dir, need(args.length ? args.join(' ') : undefined, 'new "Lighthouse"'));
    say(`Started "${made.name}" in ${dir}`);
    say(`Next: save your first source file as a .wv file, then: ${SELF} write <file>`);
  },

  write({ args, dir, say, sent }) {
    need(args[0], 'write levels.wv');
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
    ship({
      dir, current, say, finish, title: current.name, about: 'the demo board, not your source',
      makePage: (version) => buildWebFile({ title: current.name, gameId: current.gameId, version }),
    });
  },

  open({ args, dir, say }) {
    const file = need(args[0], 'open lighthouse.volt.zip');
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
};

// Reading only the start of a long reply is not an error.
process.stdout.on('error', () => process.exit());
run(COMMANDS, process.argv.slice(2));
