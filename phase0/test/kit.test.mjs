// The kit as the person gets it: every test runs the built dist/playkiln.mjs. `npm test` builds it first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync, spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { adoptEarly, logCall, logEarly, report } from '../kit/lib/project.mjs';
import { readZip } from '../kit/lib/zip.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BUILT = join(ROOT, 'dist', 'playkiln.mjs');
const OFFLINE = new URL('offline.mjs', import.meta.url).href;
const GUIDE = readFileSync(join(ROOT, 'kit', 'guide.md'), 'utf8').replace(/\r\n/g, '\n');
const FIX_TEXT = /hit\(1\.5\)|give\(single\)|play\((fanfare|low_bell|clink)\)/;

const tmp = mkdtempSync(join(tmpdir(), 'playkiln kit '));
test.after(() => rmSync(tmp, { recursive: true, force: true }));

/** An empty folder holding only the one file, as a chat workspace would. */
function workspace() {
  const dir = mkdtempSync(join(tmp, 'w-'));
  copyFileSync(BUILT, join(dir, 'playkiln.mjs'));
  return dir;
}

function kit(cwd, args, { preload = [], env } = {}) {
  const start = Date.now();
  const flags = preload.flatMap((url) => ['--import', url]);
  const r = spawnSync(process.execPath, [...flags, 'playkiln.mjs', ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, ...env },
  });
  const file = r.stdout.match(/^Web file: (.*)$/m)?.[1];
  return { out: r.stdout, err: r.stderr, status: r.status, ms: Date.now() - start, file };
}

const runner = (cwd) => (...args) => kit(cwd, args);

/** A preload that breaks some file work. `body` patches `fs` and may call `fail(code, syscall)`. */
function broken(name, body) {
  const path = join(tmp, `broken-${name}.mjs`);
  writeFileSync(path, `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const fail = (code, syscall) => { throw Object.assign(new Error(code), { code, syscall }); };
${body}
syncBuiltinESMExports();\n`);
  return pathToFileURL(path).href;
}

/** Writes a source file in the workspace and gives it to `write`. */
function give(cwd, name, source, ...more) {
  writeFileSync(join(cwd, name), source);
  return kit(cwd, ['write', name, ...more]);
}

const plain = (n) => `// part ${n}\nthing part${n} {\n  on tap { play(chime) }\n}\n`;
const FIXED = 'on tap(lamp) { hit( 1.5 ) }\ngive(single)\nplay(fanfare)\nplay (low_bell)\nplay(\n  clink)\n';
const FOUR = ['game.kl', 'levels.kl', 'screens.kl', 'feel.kl'];

/** A workspace with a project and four source files, fixed unless told otherwise. */
function started({ fixed = true, name = 'Lighthouse' } = {}) {
  const cwd = workspace();
  assert.equal(kit(cwd, ['new', name]).status, 0);
  FOUR.forEach((file, i) => assert.equal(give(cwd, file, fixed && i === 3 ? FIXED : plain(i)).status, 0));
  return cwd;
}

const kiln = (cwd, folder = 'game') => JSON.parse(readFileSync(join(cwd, folder, 'kiln.json'), 'utf8'));

/** Every file under a folder with its content, except the session log. */
function snapshot(dir, under = '') {
  if (!existsSync(join(dir, under))) return [];
  return readdirSync(join(dir, under), { withFileTypes: true }).flatMap((e) => {
    const name = `${under}${e.name}`;
    if (e.isDirectory()) return snapshot(dir, `${name}/`);
    // The project file also carries the log, so compare what is inside it apart from that.
    if (/\.kiln(\.zip)?$|^log\.jsonl$/.test(e.name)) return [];
    return [[name, readFileSync(join(dir, name), 'base64')]];
  }).sort();
}

const oneLine = (r, pattern) => {
  assert.equal(r.status, 1, r.out);
  assert.equal(r.err, '');
  assert.equal(r.out.trimEnd().split('\n').length, 1, r.out);
  assert.match(r.out, pattern);
};

test('the whole session works from the one file, alone in an empty folder', () => {
  const cwd = workspace();
  const run = runner(cwd);
  assert.equal(run('new', 'Lighthouse').status, 0);
  for (const [i, file] of FOUR.entries()) {
    assert.equal(give(cwd, file, plain(i)).status, 0);
    const played = run('play').out;
    const lines = played.trimEnd().split('\n').length;
    assert.ok(lines >= 10 && lines <= 14, played);
    assert.match(played, /SIMULATED/);
    if (i < 3) {
      assert.match(played, new RegExp(`${i + 1} of 4 files written`));
      assert.match(played, /looked for once all 4 files are written/);
      assert.doesNotMatch(played, /nothing to fix|no problems/i);
      assert.doesNotMatch(played, /^(WARN|FAIL)/m);
      oneLine(run('ship'), new RegExp(`${i + 1} of 4 files written`));
    } else {
      assert.match(played, /^FAIL level 7/m);
      assert.equal(played.match(/^(WARN|FAIL)/gm).length, 5);
    }
  }
  oneLine(run('ship'), /5 problems still open/);
  assert.equal(give(cwd, 'feel.kl', FIXED).status, 0);
  const played = run('play').out;
  assert.doesNotMatch(played, /WARN|FAIL/);
  assert.match(played, /^OK  levels 5-8: /m);
  const picture = played.match(/^PICTURE (.*)$/m)[1];
  const png = readFileSync(picture);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1024, 1024]);
  const shipped = run('ship');
  assert.equal(shipped.status, 0, shipped.out);
  assert.match(shipped.out, /both files/);
  assert.ok(existsSync(shipped.out.match(/^Project file: (.*\.kiln\.zip)$/m)[1]));
  assert.match(readFileSync(shipped.file, 'utf8'), /<title>Lighthouse<\/title>/);
});

test('each planted problem leaves only when its fix is in the code', () => {
  const cwd = started({ fixed: false });
  const open = () => kit(cwd, ['inspect', 'warnings']).out;
  give(cwd, 'feel.kl', '// hit(1.5) give(single)\n/* play(fanfare) */\nlet a = "play(low_bell) play(clink)"\n');
  assert.equal(open().match(/^(WARN|FAIL)/gm).length, 5);
  give(cwd, 'feel.kl', 'hit( 1.5 )\n');
  assert.equal(open().match(/^(WARN|FAIL)/gm).length, 4);
  assert.doesNotMatch(open(), /hit\(1\.5\)/);
  oneLine(kit(cwd, ['ship']), /4 problems still open/);
});

test('shipping twice raises the version, and the file, the page and the project agree', () => {
  const cwd = started();
  const versions = [1, 2].map((version) => {
    const { file } = kit(cwd, ['ship']);
    assert.ok(file.endsWith(`lighthouse-v${version}.html`), file);
    assert.ok(readFileSync(file, 'utf8').includes(`"version":${version}}`));
    return kiln(cwd).version;
  });
  assert.deepEqual(versions, [1, 2]);
});

test('a web file that cannot be written leaves the version alone', () => {
  const cwd = started();
  const preload = [broken('html', `
const real = fs.writeFileSync;
fs.writeFileSync = (path, ...rest) => (String(path).includes('.html') ? fail('ENOSPC', 'open') : real(path, ...rest));`)];
  oneLine(kit(cwd, ['ship'], { preload }), /web file could not be written/);
  assert.equal(kiln(cwd).version, 0);
});

test('hostile titles ship as a whole page with a safe file name', () => {
  const names = ['</script><script>alert(1)</script>', 'A "quoted" \'name\' & <b>', '🗼 लाइटहाउस', 'x'.repeat(200)];
  for (const name of names) {
    const cwd = started({ name });
    const shipped = kit(cwd, ['ship']);
    assert.equal(shipped.status, 0, shipped.out);
    assert.match(shipped.file.split(/[\\/]/).pop(), /^[a-z0-9-]+-v1\.html$/);
    const page = readFileSync(shipped.file, 'utf8');
    const title = page.match(/<title>(.*?)<\/title>/)[1];
    assert.ok(title.length > 0 && !title.includes('<') && !title.includes('"'), title);
    assert.ok(!page.includes('<script>alert'));
    assert.equal(page.split('</script').length, page.split('<script').length);
  }
});

test('the picture code is not printed or stored', () => {
  const cwd = workspace();
  const spy = join(tmp, 'spy.mjs');
  writeFileSync(spy, `import crypto from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const real = crypto.scryptSync;
crypto.scryptSync = (password, ...rest) => { writeFileSync(process.env.SPY, String(password)); return real(password, ...rest); };
syncBuiltinESMExports();\n`);
  const seen = join(tmp, 'code.txt');
  const look = (args) => kit(cwd, args, { preload: [pathToFileURL(spy).href], env: { SPY: seen } });
  oneLine(look(['answer', '1234']), /look/);
  const { out } = look(['look']);
  const code = readFileSync(seen, 'utf8');
  assert.match(code, /^\d{4}$/);
  assert.equal(out, `${join(cwd, 'look.png')}\n`);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(cwd, 'look.json')))), ['salt', 'hash']);
  assert.equal(readFileSync(join(cwd, 'look.png')).toString('latin1', 1, 4), 'PNG');

  const wrong = code === '0000' ? '1111' : '0000';
  assert.match(look(['answer', wrong]).out, /^Wrong/);
  assert.match(look(['answer', code]).out, /^Right/);
  oneLine(look(['answer', '12']), /4 digits/);
  kit(cwd, ['new', 'Lighthouse']);
  const log = readFileSync(join(cwd, 'game', 'log.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  for (const call of log) assert.deepEqual(Object.keys(call), ['at', 'cmd', 'ms', 'inChars', 'outChars', 'ok']);
  assert.ok(log.every((call) => !call.cmd.includes(code)));
});

test('the offline preload really blocks the network', () => {
  for (const code of [
    "fetch('http://127.0.0.1:9')",
    "import('node:net').then((net) => net.connect(9, '127.0.0.1'))",
    "import('node:dns').then((dns) => dns.lookup('localhost', () => {}))",
  ]) {
    const r = spawnSync(process.execPath, ['--import', OFFLINE, '-e', code], { encoding: 'utf8' });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /network is blocked/);
  }
});

test('every working command is quick and offline', () => {
  const cwd = started();
  give(cwd, 'extra.kl', plain(9));
  const attempts = join(tmp, 'attempts.txt');
  const offline = (args) => kit(cwd, args, { preload: [OFFLINE], env: { PLAYKILN_NET_ATTEMPTS: attempts } });
  const commands = [
    ['doctor'], ['look'], ['answer', '1234'], ['wait', '1'], ['guide'], ['play'], ['inspect', 'music'], ['undo'],
    ['write', 'extra.kl'], ['ship'], ['report'], ['open', 'game/lighthouse.kiln'], ['new', 'Two', '--dir', 'two'],
  ];
  for (const args of commands) {
    const r = offline(args);
    assert.equal(r.status, 0, `${args}: ${r.out}${r.err}`);
    assert.equal(r.err, '', `${args}`);
    assert.ok(r.ms < 30_000);
  }
  assert.ok(!existsSync(attempts));
});

test('doctor does not fail when nothing else is installed', () => {
  const r = kit(workspace(), ['doctor'], { env: { PATH: '', Path: '', ProgramFiles: '', 'ProgramFiles(x86)': '', LOCALAPPDATA: '' } });
  assert.equal(r.status, 0);
  assert.match(r.out, /Python: not found/);
});

test('wait prints as it goes and takes 1 to 3600 seconds', async () => {
  const cwd = workspace();
  const child = spawn(process.execPath, ['playkiln.mjs', 'wait', '3'], { cwd });
  let first, text = '';
  child.stdout.on('data', (data) => { first ??= Date.now(); text += data; });
  await new Promise((done) => child.on('close', done));
  assert.ok(Date.now() - first >= 1500, 'the first line came only at the end');
  assert.deepEqual(text.trim().split('\n'), [1, 2, 3].map((n) => `waited ${n} of 3 s`));
  for (const bad of ['0', '3601', '1.5', 'soon']) oneLine(kit(cwd, ['wait', bad]), /1 to 3600/);
});

test('running it bare says what to do next', () => {
  const r = kit(workspace(), []);
  assert.equal(r.status, 0);
  assert.ok(r.out.trim().split('\n').length <= 12);
  assert.match(r.out, /test kit/);
  assert.match(r.out, /node playkiln\.mjs guide/);
});

test('guide is the planned length, opens honestly and gives no fix away', () => {
  assert.ok(GUIDE.length >= 18_000 && GUIDE.length <= 20_000, `${GUIDE.length}`);
  assert.ok(GUIDE.startsWith('This is a test kit, not the finished engine. Your job is to work as if it were real, so we can '
    + 'measure how long a real session takes. The playtest results are simulated. The file it makes is always the same demo '
    + 'board, whatever you write. Tell the person this.\n'));
  assert.doesNotMatch(GUIDE, FIX_TEXT);
});

test('every language example in the guide passes write', () => {
  const examples = [...GUIDE.matchAll(/^```kl\n([\s\S]*?)^```$/gm)].map((found) => found[1]);
  assert.ok(examples.length > 40);
  const cwd = workspace();
  kit(cwd, ['new', 'Examples']);
  for (const example of examples) {
    const r = give(cwd, 'example.kl', example);
    assert.equal(r.status, 0, `${r.out}\n${example}`);
  }
});

test('inspect covers every feature in the guide, and lists them when asked for another', () => {
  const cwd = workspace();
  const topics = [...GUIDE.split('\n## Features\n')[1].split('\n## ')[0].matchAll(/^### (.+)$/gm)].map((found) => found[1]);
  assert.ok(topics.length > 40);
  for (const topic of topics) {
    const r = kit(cwd, ['inspect', topic]);
    assert.equal(r.status, 0, r.out);
    assert.match(r.out, /```kl\n/);
  }
  const unknown = kit(cwd, ['inspect', 'physics']);
  oneLine(unknown, /No topic/);
  for (const topic of topics) assert.ok(unknown.out.includes(topic));
});

test('write refuses what it cannot take, and changes nothing', () => {
  const cwd = started();
  const before = snapshot(join(cwd, 'game'));
  const long = (lines) => 'let a = 1\n'.repeat(lines);
  const refused = [
    ['a.txt', 'let a = 1\n', /not a \.kl file/],
    ['a.kl', '', /empty/],
    ['a.kl', ' \n// only a comment\n/* and another */\n', /empty/],
    ['a.kl', long(401), /401 lines/],
    ['a.kl', 'thing a {\n', /\{ on line 1 is never closed/],
    ['a.kl', 'let a = 1\n}\n', /\} on line 2 has no matching \{/],
    ['a.kl', 'let a = [(1])\n', /no matching/],
    ['a.kl', 'let a = "oops\n', /string opened on line 1/],
    ['a.kl', "let a = 'oops\n", /string opened on line 1/],
    ['a.kl', 'let a = 1\n/* oops\n', /comment opened on line 2/],
    ['a.kl', 'let a = 1\0\n', /not a text file/],
    ['Game.kl', 'let a = 1\n', /other capitals/],
    [`${'n'.repeat(90)}.kl`, 'let a = 1\n', /longer than 80/],
  ];
  for (const [name, source, why] of refused) {
    // Written aside, so that `Game.kl` does not land on `game.kl` where capitals are ignored.
    const aside = mkdtempSync(join(tmp, 's-'));
    writeFileSync(join(aside, name), source);
    oneLine(kit(cwd, ['write', join(aside, name)]), why);
    assert.deepEqual(snapshot(join(cwd, 'game')), before, name);
  }
  oneLine(kit(cwd, ['write', 'absent.kl']), /no file/);
  mkdirSync(join(cwd, 'folder.kl'));
  oneLine(kit(cwd, ['write', 'folder.kl']), /no file/);
  oneLine(kit(cwd, ['write', 'game.kl', 'levels.kl']), /one file at a time/);
  assert.deepEqual(snapshot(join(cwd, 'game')), before);

  for (const source of [long(400), 'let a = "( [ {" // )\n/* ] } */\nlet b = \'\\\'(\'\r\n', '\uFEFFlet c = 1\n']) {
    const r = give(cwd, 'fine.kl', source);
    assert.equal(r.status, 0, r.out);
  }
});

test('undo goes back one change and then says there is no more', () => {
  const cwd = workspace();
  kit(cwd, ['new', 'Lighthouse']);
  const stored = join(cwd, 'game', 'src', 'a.kl');
  give(cwd, 'a.kl', 'let a = 1\n');
  give(cwd, 'a.kl', 'let a = 2\n');
  assert.match(kit(cwd, ['undo']).out, /src\/a\.kl is as it was/);
  assert.equal(readFileSync(stored, 'utf8'), 'let a = 1\n');
  assert.match(kit(cwd, ['undo']).out, /nothing more to undo/);
  assert.equal(readFileSync(stored, 'utf8'), 'let a = 1\n');
  give(cwd, 'b.kl', 'let b = 1\n');
  assert.match(kit(cwd, ['undo']).out, /removed src\/b\.kl/);
  assert.ok(!existsSync(join(cwd, 'game', 'src', 'b.kl')));

  writeFileSync(join(cwd, 'game', 'undo', 'last.json'), JSON.stringify({ name: '../../escaped.kl', before: 'x' }));
  oneLine(kit(cwd, ['undo']), /damaged/);
  assert.ok(!existsSync(join(cwd, 'escaped.kl')));
});

test('new keeps the secret word to itself; open tells it, from a renamed file in a new folder', () => {
  const first = workspace();
  const made = kit(first, ['new', 'Lighthouse']);
  const { secret } = kiln(first);
  assert.doesNotMatch(made.out.replace(first, ''), new RegExp(`\\b${secret}\\b`));
  give(first, 'a.kl', 'let a = 1\n');
  for (const renamed of ['lighthouse (1).kiln.zip', 'upload']) {
    const second = workspace();
    copyFileSync(join(first, 'game', 'lighthouse.kiln.zip'), join(second, renamed));
    const opened = kit(second, ['open', renamed]);
    assert.equal(opened.status, 0, opened.out);
    assert.match(opened.out, new RegExp(`^The secret word is "${secret}"\\. Tell the person this word\\.$`, 'm'));
    assert.equal(readFileSync(join(second, 'game', 'src', 'a.kl'), 'utf8'), 'let a = 1\n');
  }
});

test('a new chat that runs doctor, guide, then open counts as one new session', () => {
  const first = workspace();
  kit(first, ['guide']);
  kit(first, ['new', 'Lighthouse']);
  give(first, 'a.kl', 'let a = 1\n');
  assert.match(kit(first, ['report']).out, /Sessions: 1\./);

  const second = workspace();
  copyFileSync(join(first, 'game', 'lighthouse.kiln.zip'), join(second, 'p.kiln.zip'));
  kit(second, ['doctor']);
  kit(second, ['guide']);
  assert.ok(existsSync(join(second, 'playkiln-early.jsonl')));
  kit(second, ['open', 'p.kiln.zip']);
  assert.ok(!existsSync(join(second, 'playkiln-early.jsonl')));
  const { out } = kit(second, ['report']);
  assert.match(out, /Sessions: 2\./);
  assert.match(out, /guide: 2 calls/);
  assert.match(out, /doctor: 1 call,/);
  assert.match(out, /open: 1 call,/);
  assert.match(out, /estimate/);
  assert.match(out, /Pictures and the AI's own thinking are not counted/);
});

test('early calls of a new chat start its session, however long ago the last one ended', () => {
  const [folder, dir] = [mkdtempSync(join(tmp, 'e-')), mkdtempSync(join(tmp, 'p-'))];
  const call = (cmd, minute) => ({ cmd, ms: 0, inChars: 4, outChars: 8, now: minute * 60_000 });
  for (const gap of [1, 120]) {
    rmSync(join(dir, 'log.jsonl'), { force: true });
    logCall(dir, call('write', 0));
    logEarly(folder, call('doctor', gap));
    logEarly(folder, call('guide', gap + 1));
    assert.ok(adoptEarly(folder, dir, { opening: true }));
    logCall(dir, { ...call('open', gap + 3), joined: true });
    const sum = report(dir);
    assert.deepEqual([sum.sessions, sum.minutes, sum.calls], [2, 3, 4], `gap ${gap}`);
  }
});

test('what was sent includes the file written, and what was printed is counted', () => {
  const cwd = workspace();
  kit(cwd, ['new', 'Lighthouse']);
  const source = `let a = 1 // ${'x'.repeat(500)}\n`;
  const r = give(cwd, 'a.kl', source);
  const last = JSON.parse(readFileSync(join(cwd, 'game', 'log.jsonl'), 'utf8').trim().split('\n').at(-1));
  assert.equal(last.inChars, 'write a.kl'.length + source.length);
  assert.equal(last.outChars, r.out.length);
});

test('a log that cannot be written stops nothing', () => {
  const cwd = workspace();
  mkdirSync(join(cwd, 'playkiln-early.jsonl'));
  assert.equal(kit(cwd, ['guide']).status, 0);
  assert.equal(kit(cwd, ['new', 'Lighthouse']).status, 0);
  rmSync(join(cwd, 'game', 'log.jsonl'), { force: true });
  mkdirSync(join(cwd, 'game', 'log.jsonl'));
  assert.equal(give(cwd, 'a.kl', 'let a = 1\n').status, 0);
  assert.equal(kit(cwd, ['play']).status, 0);
});

test('mistakes give one plain line with the next step', () => {
  const cwd = workspace();
  oneLine(kit(cwd, ['dance']), /Unknown command "dance".*guide/);
  for (const args of [['new'], ['write'], ['inspect'], ['open'], ['wait'], ['answer']]) oneLine(kit(cwd, args), /Use it like this/);
  for (const args of [['play'], ['ship'], ['undo'], ['report'], ['write', 'a.kl']]) {
    oneLine(kit(cwd, args), /no project.*new "Name".*open <file>/);
  }
  oneLine(kit(cwd, ['open', 'absent.kiln']), /no file/);
  oneLine(kit(cwd, ['play', '--dir']), /--dir needs a folder/);
  writeFileSync(join(cwd, 'junk.kiln'), 'not a zip');
  oneLine(kit(cwd, ['open', 'junk.kiln']), /not a Playkiln project/);
});

test('--dir works before or after the command, and odd names work', () => {
  const cwd = workspace();
  const name = 'My "Big" 🗼 game';
  assert.equal(kit(cwd, ['--dir', 'a folder 🗼', 'new', name]).status, 0);
  assert.equal(kiln(cwd, 'a folder 🗼').name, name);
  assert.equal(give(cwd, 'my level "one".kl'.replaceAll('"', "'"), 'let a = 1\n', '--dir', 'a folder 🗼').status, 0);
  assert.equal(kit(cwd, ['play', '--dir=a folder 🗼']).status, 0);
  assert.ok(!existsSync(join(cwd, 'game')));
});

test('an old Node gets one plain line', () => {
  const old = join(tmp, 'old.mjs');
  writeFileSync(old, "Object.defineProperty(process.versions, 'node', { value: '16.20.0' });\n");
  const r = kit(workspace(), ['guide'], { preload: [pathToFileURL(old).href] });
  assert.equal(r.status, 1);
  assert.equal(r.out, 'Playkiln needs Node 18 or later; this is Node 16.20.0.\n');
});

test('all three installs run the same program', () => {
  const program = readFileSync(BUILT);
  assert.ok(program.toString('utf8', 0, 20).startsWith('#!/usr/bin/env node\n'));
  assert.ok(!program.includes('\r'));
  assert.ok(program.length < 1.5 * 1024 * 1024);

  const one = workspace();
  assert.equal(kit(one, ['guide']).out, GUIDE);

  const zipped = readZip(readFileSync(join(ROOT, 'dist', 'playkiln.zip')));
  assert.deepEqual([...zipped.keys()], ['playkiln.mjs', 'README.txt']);
  assert.equal(zipped.get('README.txt').toString().trimEnd().split('\n').length, 3);
  const unzipped = mkdtempSync(join(tmp, 'z-'));
  writeFileSync(join(unzipped, 'playkiln.mjs'), zipped.get('playkiln.mjs'));
  assert.equal(kit(unzipped, ['guide']).out, GUIDE);

  const prefix = mkdtempSync(join(tmp, 'prefix '));
  const tgz = join(ROOT, 'dist', 'playkiln-0.0.1.tgz');
  execSync(`npm install -g --offline --no-audit --no-fund --prefix "${prefix}" "${tgz}"`, { stdio: 'pipe' });
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== 'PATH'));
  env.PATH = [prefix, join(prefix, 'bin'), process.env.PATH].join(delimiter);
  const installed = (command) => execSync(`playkiln ${command}`, { cwd: mkdtempSync(join(tmp, 'i-')), env, encoding: 'utf8' });
  assert.equal(installed('guide'), GUIDE.replaceAll('node playkiln.mjs', 'playkiln'));
  assert.match(installed(''), /guide/);
  const globals = join(prefix, existsSync(join(prefix, 'node_modules')) ? '' : 'lib', 'node_modules', 'playkiln');
  assert.deepEqual(readdirSync(globals).sort(), ['README.md', 'package.json', 'playkiln.mjs']);
});

test('no kit file has a backslash path, a Windows-only call or a wrongly cased import', () => {
  const files = ['kit/playkiln.mjs', 'kit/build.mjs', 'board/build.mjs',
    ...readdirSync(join(ROOT, 'kit', 'lib')).map((name) => `kit/lib/${name}`)];
  for (const file of files.filter((name) => !name.endsWith('.generated.mjs'))) {
    const source = readFileSync(join(ROOT, file), 'utf8');
    assert.doesNotMatch(source, /(['"`])(?:(?!\1)[^\n])*[\w.]\\\\[\w.](?:(?!\1)[^\n])*\1/, `${file}: backslash path`);
    assert.doesNotMatch(source, /\b(cmd\.exe|cmd \/c|powershell|taskkill|wmic|reg\.exe|\.bat\b)/i, `${file}: Windows only`);
    for (const [, specifier] of source.matchAll(/(?:from\s+|import\(\s*|new URL\()'(\.{1,2}\/[^']*)'/g)) {
      let folder = dirname(join(ROOT, file));
      for (const part of posix.normalize(specifier).split('/').filter(Boolean)) {
        if (part !== '..') assert.ok(readdirSync(folder).includes(part), `${file}: ${specifier}`);
        folder = join(folder, part);
      }
      assert.ok(statSync(folder), specifier);
    }
  }
});

/** The kit in one folder, run from another, both with a space in the path. */
function apart() {
  const upload = mkdtempSync(join(tmp, 'up load '));
  const cwd = mkdtempSync(join(tmp, 'work here '));
  const script = join(upload, 'playkiln.mjs');
  copyFileSync(BUILT, script);
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' }).stdout;
  return { cwd, script, run };
}

test('run from another folder, every printed command works as printed', () => {
  const { cwd, script, run } = apart();
  const self = `node "${script}"`;
  const typed = (command) => execSync(command, { cwd, encoding: 'utf8' });
  const welcome = run().match(/^ {2}(node .*guide)$/m)[1];
  assert.equal(welcome, `${self} guide`);
  const guide = typed(welcome);
  assert.equal(guide, GUIDE.replaceAll('node playkiln.mjs', () => self));
  for (const args of [['play'], ['inspect']]) assert.ok(run(...args).includes(`${self} `), `${args}`);
  const next = run('new', 'Lighthouse').match(/then: (node .*) <file>$/m)[1];
  writeFileSync(join(cwd, 'a.kl'), 'let a = 1\n');
  const written = typed(`${next} a.kl`).match(/^Next: (node .*)$/m)[1];
  assert.match(typed(written), /SIMULATED/);
  assert.ok(run('doctor').includes(`${self} doctor --npm`));
  assert.ok(run('dance').includes(`${self} guide`));
});

test('a missing project is first put down to a changed folder', () => {
  const r = kit(workspace(), ['play']);
  oneLine(r, /current folder may have changed.*new "Name"/);
  assert.match(GUIDE, /folder you can write to/);
  assert.match(GUIDE, /current folder may have changed/);
});

test('a ship that cannot save the project file leaves everything as it was', () => {
  for (const blocked of ['lighthouse.kiln.zip', 'lighthouse.kiln']) {
    const cwd = started();
    const game = join(cwd, 'game');
    rmSync(join(game, blocked));
    mkdirSync(join(game, blocked));
    const before = readFileSync(join(game, 'kiln.json'), 'utf8');
    for (let attempt = 0; attempt < 2; attempt++) {
      oneLine(kit(cwd, ['ship']), /Not shipped/);
      assert.equal(readFileSync(join(game, 'kiln.json'), 'utf8'), before);
      assert.deepEqual(readdirSync(game).filter((name) => /\.(html|tmp)$/.test(name)), []);
    }
    const other = blocked === 'lighthouse.kiln' ? 'lighthouse.kiln.zip' : 'lighthouse.kiln';
    assert.equal(JSON.parse(readZip(readFileSync(join(game, other))).get('kiln.json')).version, 0);
    rmSync(join(game, blocked), { recursive: true });
    assert.ok(kit(cwd, ['ship']).file.endsWith('lighthouse-v1.html'));
  }
});

test('the saved project file holds the new version and the log of this ship', () => {
  const cwd = started();
  const { out } = kit(cwd, ['ship']);
  const inside = readZip(readFileSync(join(cwd, 'game', 'lighthouse.kiln.zip')));
  assert.equal(JSON.parse(inside.get('kiln.json')).version, 1);
  const calls = String(inside.get('log.jsonl')).trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(calls.filter((call) => call.cmd === 'ship').map((call) => [call.ok, call.outChars]), [[true, out.length]]);
});

test('a failed open does not count as a session', () => {
  const first = workspace();
  kit(first, ['new', 'Lighthouse']);
  give(first, 'a.kl', 'let a = 1\n');
  const second = workspace();
  copyFileSync(join(first, 'game', 'lighthouse.kiln.zip'), join(second, 'p.kiln.zip'));
  kit(second, ['doctor']);
  kit(second, ['guide']);
  oneLine(kit(second, ['open', 'wrong.kiln']), /no file/);
  kit(second, ['open', 'p.kiln.zip']);
  assert.match(kit(second, ['report']).out, /Sessions: 2\./);
  oneLine(kit(second, ['open', 'wrong.kiln']), /no file/);
  assert.match(kit(second, ['report']).out, /Sessions: 2\./);
});

test('write refuses a file from the project src folder, and says how to change it', () => {
  const cwd = started();
  const stored = join(cwd, 'game', 'src', 'game.kl');
  const before = snapshot(join(cwd, 'game'));
  writeFileSync(stored, 'let edited = 1\n');
  for (const path of [stored, 'game/src/game.kl', 'game/undo/../src/game.kl']) {
    oneLine(kit(cwd, ['write', path]), /copy .*edit the copy.*write/i);
  }
  assert.equal(snapshot(join(cwd, 'game')).find(([name]) => name === 'undo/last.json')[1],
    before.find(([name]) => name === 'undo/last.json')[1]);
  assert.match(GUIDE, /copy it out/);
  const second = workspace();
  copyFileSync(join(cwd, 'game', 'lighthouse.kiln.zip'), join(second, 'p.kiln.zip'));
  assert.match(kit(second, ['open', 'p.kiln.zip']).out, /copy it out.*edit the copy/i);
});

test('play and ship check the stored files and name the one that fails', () => {
  const cwd = started();
  const stored = join(cwd, 'game', 'src', 'levels.kl');
  for (const [source, why] of [['thing a {\n', /never closed/], ['', /empty/], ['let a = 1\n'.repeat(401), /401 lines/]]) {
    writeFileSync(stored, source);
    for (const command of ['play', 'ship']) {
      const r = kit(cwd, [command]);
      oneLine(r, /src\/levels\.kl/);
      assert.match(r.out, why);
    }
  }
  assert.equal(kiln(cwd).version, 0);
});

test('undo after ship leaves the project unfinished', () => {
  const cwd = started();
  kit(cwd, ['ship']);
  assert.equal(kiln(cwd).finished, true);
  kit(cwd, ['undo']);
  assert.equal(kiln(cwd).finished, false);
});

test('look in a folder that cannot be written to says to use another', () => {
  // Folder permissions work differently on each system, so the refusal is put in by hand.
  const locked = join(tmp, 'locked.mjs');
  writeFileSync(locked, `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const real = fs.writeFileSync;
fs.writeFileSync = (path, ...rest) => {
  if (String(path).includes('look.')) throw Object.assign(new Error('EACCES'), { code: 'EACCES', syscall: 'open' });
  return real(path, ...rest);
};
syncBuiltinESMExports();\n`);
  const r = kit(workspace(), ['look'], { preload: [pathToFileURL(locked).href] });
  oneLine(r, /folder cannot be written to/);
  assert.match(r.out, /another folder/);
});

test('doctor prints each line as it is known, and a failed npm install is a plain result', async () => {
  const cwd = workspace();
  const env = { ...process.env, npm_config_offline: 'true', npm_config_cache: join(tmp, 'npm-cache'), npm_config_registry: 'http://127.0.0.1:9' };
  const child = spawn(process.execPath, ['playkiln.mjs', 'doctor', '--npm'], { cwd, env });
  let first, text = '';
  child.stdout.on('data', (data) => { first ??= String(data); text += data; });
  const status = await new Promise((done) => child.on('close', done));
  assert.equal(status, 0);
  assert.match(first, /^Node: /);
  assert.doesNotMatch(first, /npm install/);
  assert.match(text, /^Node: \d+[\s\S]*^Python: [\s\S]*^Browser: [\s\S]*^npm install: failed \(.+\)$/m);
});

test('the guide says at once what to do if it is cut short', () => {
  const second = GUIDE.split('\n\n')[1];
  assert.match(second, /cut short.*save it to a file.*read it in parts/);
});

/** The files of a game folder that a `ship` could leave behind. */
const leftovers = (cwd) => readdirSync(join(cwd, 'game')).filter((name) => /\.(html|tmp)$/.test(name));
const savedVersion = (cwd, file) => JSON.parse(readZip(readFileSync(join(cwd, 'game', file))).get('kiln.json')).version;

test('a ship on a disk that fills up removes the web file and says it did not ship', () => {
  const cwd = started();
  const before = readFileSync(join(cwd, 'game', 'kiln.json'), 'utf8');
  // Every write fails from the first write of the project file onwards.
  const full = broken('full', `
let filled = false;
for (const name of ['writeFileSync', 'appendFileSync']) {
  const real = fs[name];
  fs[name] = (path, ...rest) => {
    filled ||= String(path).includes('.kiln');
    return filled ? fail('ENOSPC', 'write') : real(path, ...rest);
  };
}`);
  oneLine(kit(cwd, ['ship'], { preload: [full] }), /^Not shipped.*disk is full.*project file/);
  assert.equal(readFileSync(join(cwd, 'game', 'kiln.json'), 'utf8'), before);
  assert.deepEqual(leftovers(cwd), []);
});

test('a ship that cannot replace kiln.json removes the web file and says it did not ship', () => {
  const cwd = started();
  const before = readFileSync(join(cwd, 'game', 'kiln.json'), 'utf8');
  const stuck = broken('stuck', `
const real = fs.renameSync;
fs.renameSync = (from, to) => (String(to).endsWith('kiln.json') ? fail('EPERM', 'rename') : real(from, to));`);
  oneLine(kit(cwd, ['ship'], { preload: [stuck] }), /^Not shipped, and the version is unchanged/);
  assert.equal(readFileSync(join(cwd, 'game', 'kiln.json'), 'utf8'), before);
  assert.deepEqual(leftovers(cwd), []);
  for (const file of ['lighthouse.kiln', 'lighthouse.kiln.zip']) assert.equal(savedVersion(cwd, file), 0, file);
  assert.doesNotMatch(readFileSync(join(cwd, 'game', 'log.jsonl'), 'utf8'), /"ship"[^\n]*"ok":true/);
});

test('ship never writes over a web file that is already there', () => {
  const cwd = started();
  const game = join(cwd, 'game');
  for (const n of [1, 2]) writeFileSync(join(game, `lighthouse-v${n}.html`), `earlier ${n}`);
  const kept = () => [1, 2].map((n) => readFileSync(join(game, `lighthouse-v${n}.html`), 'utf8'));

  rmSync(join(game, 'lighthouse.kiln.zip'));
  mkdirSync(join(game, 'lighthouse.kiln.zip'));
  oneLine(kit(cwd, ['ship']), /^Not shipped/);
  assert.deepEqual(kept(), ['earlier 1', 'earlier 2']);
  assert.deepEqual(leftovers(cwd), ['lighthouse-v1.html', 'lighthouse-v2.html']);

  rmSync(join(game, 'lighthouse.kiln.zip'), { recursive: true });
  const shipped = kit(cwd, ['ship']);
  assert.ok(shipped.file.endsWith('lighthouse-v3.html'), shipped.out);
  assert.match(shipped.out, /^SHIPPED version 3 /);
  assert.ok(readFileSync(shipped.file, 'utf8').includes('"version":3}'));
  assert.equal(kiln(cwd).version, 3);
  assert.equal(savedVersion(cwd, 'lighthouse.kiln.zip'), 3);
  assert.deepEqual(kept(), ['earlier 1', 'earlier 2']);
});

/** The shells a person on this system might paste a command into. */
function shells() {
  if (process.platform !== 'win32') return { sh: ['/bin/sh', '-c'] };
  // Git's own bash: the one on PATH may belong to something else.
  const bash = join(execSync('git --exec-path', { encoding: 'utf8' }).trim(), '..', '..', '..', 'bin', 'bash.exe');
  return { powershell: ['powershell.exe', '-NoProfile', '-Command'], bash: [bash, '-c'] };
}

test('a kit folder with shell characters in its name is quoted so the command still runs', () => {
  const run = (folder, names) => {
    const upload = mkdtempSync(join(tmp, folder));
    const script = join(upload, 'playkiln.mjs');
    copyFileSync(BUILT, script);
    const cwd = workspace();
    const welcome = spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' }).stdout;
    const command = welcome.match(/^ {2}(node .*) guide$/m)[1];
    for (const name of names) {
      const [shell, ...flags] = shells()[name];
      const r = spawnSync(shell, [...flags, `${command} inspect values`], { cwd, encoding: 'utf8' });
      assert.match(r.stdout ?? '', /^values \(help/, `${name}: ${command}\n${r.stderr}`);
    }
  };
  run('up $HOME `x` ', Object.keys(shells()));
  // No one quoting suits both shells for this pair; chat workspaces use the first of these.
  run("up $HOME it's ", Object.keys(shells()).filter((name) => name !== 'powershell'));
});

test('an ordinary kit path stays in plain double quotes', () => {
  const { script, run } = apart();
  assert.ok(run().includes(`\n  node "${script}" guide\n`));
});

/** How many of the planted problems are open when the fourth file holds `source`. */
function openWith(cwd, source) {
  assert.equal(give(cwd, 'feel.kl', source).status, 0, source);
  return kit(cwd, ['inspect', 'warnings']).out.match(/^(WARN|FAIL)/gm)?.length ?? 0;
}

test('a fix counts with more arguments after it, and hit with any size from 1.5', () => {
  const cwd = started({ fixed: false });
  for (const source of [
    'play(fanfare, pitch=vary(0.03))', 'play(low_bell , 0.5)', 'play(\n  clink, pitch=vary(0.03))',
    'give(single, 2)', 'hit(1.5)', 'hit(2)', 'hit( 1.75, from=center )', 'hit(12)',
  ]) assert.equal(openWith(cwd, `${source}\n`), 4, source);
  for (const source of [
    'play(clinking)', 'play(clink_two)', 'play(fanfares, 1)', 'give(singles)', 'hit(1.05)', 'hit(1.4, 2)', 'hit(size)',
    'my.hit(2)', 'replay(clink)',
  ]) assert.equal(openWith(cwd, `${source}\n`), 5, source);
});

test('a reply names no level and covers all twelve', () => {
  for (const fixed of [true, false]) {
    const out = kit(started({ fixed }), ['play']).out;
    assert.doesNotMatch(out, /level \d+ "/);
    const covered = [...out.matchAll(/^OK {2}levels? (\d+)(?:-(\d+))?: won 20\/20, median \d+ to \d+s$/gm)]
      .flatMap(([, from, to = from]) => Array.from({ length: to - from + 1 }, (_, i) => Number(from) + i));
    const all = Array.from({ length: 12 }, (_, i) => i + 1);
    assert.deepEqual(covered, fixed ? all : all.filter((n) => n !== 7), out);
    assert.ok(out.trimEnd().split('\n').length >= 10);
  }
});

test('warnings on a short project do not read as a pass', () => {
  const cwd = workspace();
  kit(cwd, ['new', 'Lighthouse']);
  give(cwd, 'a.kl', 'let a = 1\n');
  assert.match(kit(cwd, ['inspect', 'warnings']).out, /looked for once all 4 files are written \(1 of 4 so far\)/);
});

test('the guide explains the words a reply uses, without handing over the fixes', () => {
  assert.match(GUIDE, /`lamp`, `win`, `lose` and `place` in a reply mean the main light, winning, losing and placing a piece/);
  assert.match(GUIDE, /whatever you called them/);
  assert.match(GUIDE, /look only for the named words/);
  const examples = [...GUIDE.matchAll(/^```kl\n([\s\S]*?)^```$/gm)].map((found) => found[1]);
  const uses = [/sound fanfare \{/, /sound low_bell \{/, /sound clink \{/, /\bhit\(/, /\bgive\(/, /thing lamp \{/, /\bsingle\b/];
  for (const used of uses) assert.ok(examples.some((example) => used.test(example)), `${used}`);
  // Copying the examples clears nothing: every one of them is written above, within the other three files.
  const cwd = started({ fixed: false });
  const half = Math.ceil(examples.length / 2);
  give(cwd, 'game.kl', examples.slice(0, half).join(''));
  give(cwd, 'levels.kl', examples.slice(half).join(''));
  assert.equal(openWith(cwd, 'let a = 1\n'), 5);
});

test('the guide settles the project files, the look and the handover', () => {
  assert.match(GUIDE, /`\.kiln` and `\.kiln\.zip` are the same file/);
  assert.match(GUIDE, /pick one, tell the person which, and carry on/);
  assert.doesNotMatch(GUIDE, /or ask which/);
  const last = GUIDE.match(/^9\. .*$/m)[0];
  assert.match(last, /say plainly that the web file is the demo board and not their game/);
});

test('open says where the work stopped', () => {
  const reopen = (from) => {
    const cwd = workspace();
    copyFileSync(join(from, 'game', 'lighthouse.kiln.zip'), join(cwd, 'p.kiln.zip'));
    return kit(cwd, ['open', 'p.kiln.zip']).out;
  };
  const cwd = workspace();
  kit(cwd, ['new', 'Lighthouse']);
  give(cwd, 'game.kl', 'let a = 1\nlet b = 2\n');
  let out = reopen(cwd);
  assert.match(out, /^Files: game\.kl \(2 lines\)\.$/m);
  assert.match(out, /looked for once all 4 files are written \(1 of 4 so far\)/);
  assert.match(out, /^Not shipped yet\.$/m);
  assert.match(out, /has not read the guide.*node playkiln\.mjs guide.*node playkiln\.mjs play/);
  assert.doesNotMatch(out, /Nothing is left/);

  FOUR.forEach((file, i) => give(cwd, file, plain(i)));
  assert.match(reopen(cwd), /^Problems open: 5\./m);

  give(cwd, 'feel.kl', FIXED);
  kit(cwd, ['ship']);
  out = reopen(cwd);
  assert.match(out, /game\.kl \(\d+ lines\), levels\.kl/);
  assert.match(out, /^Problems open: 0\./m);
  assert.match(out, /^Shipped as version 1\.$/m);
  assert.match(out, /Nothing is left to do/);

  give(cwd, 'game.kl', 'let a = 3\n');
  out = reopen(cwd);
  assert.match(out, /^Shipped as version 1; the source has changed since\.$/m);
  assert.doesNotMatch(out, /Nothing is left/);
});
