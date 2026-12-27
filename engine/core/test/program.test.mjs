// The commands that every section shares, run as an AI runs them: the finished program, alone in a folder. The kit is
// built here with the example section instead of the ready ones, so these tests say nothing about any real kind of game.
import test, { after, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import { execSync, spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildKit } from '../build/kit.mjs';
import { projectIn } from '../kit/carry.mjs';
import { adoptEarly, logCall, logEarly, report } from '../kit/project.mjs';
import { readZip } from '../kit/zip.mjs';

const ENGINE = fileURLToPath(new URL('../../', import.meta.url));
const OFFLINE = new URL('offline.mjs', import.meta.url).href;
/** Builds a kit with these sections. Gives the path of its program. */
async function built(name, kinds) {
  const list = join(tmp, `${name}.mjs`);
  writeFileSync(list, `${kinds.map((kind) => `import ${kind} from ${JSON.stringify(join(ENGINE, 'sections', kind, 'index.mjs'))};`).join('\n')}\nexport const READY = [${kinds}];\nexport const COMING = ['shooter'];\n`);
  await buildKit({ dist: pathToFileURL(`${join(tmp, name)}/`), list });
  return join(tmp, name, 'wildvolt.mjs');
}
const lf = (name) => readFileSync(join(ENGINE, name), 'utf8').replace(/\r\n/g, '\n');
const GUIDE = lf('sections/example/guide.md');

const tmp = mkdtempSync(join(tmpdir(), 'wildvolt core '));
const DIST = join(tmp, 'dist');
const BUILT = join(DIST, 'wildvolt.mjs');
before(() => built('dist', ['example']));
after(() => rmSync(tmp, { recursive: true, force: true }));

/** An empty folder holding only the one file, as a chat workspace would. */
function workspace(program = BUILT) {
  const dir = mkdtempSync(join(tmp, 'w-'));
  copyFileSync(program, join(dir, 'wildvolt.mjs'));
  return dir;
}

function kit(cwd, args, { preload = [], env } = {}) {
  const start = Date.now();
  const flags = preload.flatMap((url) => ['--import', url]);
  const r = spawnSync(process.execPath, [...flags, 'wildvolt.mjs', ...args], { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
  return { out: r.stdout, err: r.stderr, status: r.status, ms: Date.now() - start, file: r.stdout.match(/^Web file: (.*)$/m)?.[1] };
}

/** A preload that changes how some file work goes. `body` patches `fs` and may call `fail(code, syscall)`. */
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

const GAME = (title = 'Lighthouse') => `game "${title}" { kind: example }\nlook dusk { time: dusk, sky: #45306b }\n`;
const LEVELS = 'level "One" { look: dusk, swings: 6, need: 4, speed: 0.5 }\nlevel "Two" { look: dusk, swings: 8, need: 5, speed: 0.6 }\n';

/** A workspace with a whole game of two files, played without anything left open. */
function started({ name = 'Lighthouse' } = {}) {
  const cwd = workspace();
  assert.equal(kit(cwd, ['new', name, '--kind', 'example']).status, 0);
  for (const [file, text] of [['game.wv', GAME()], ['levels.wv', LEVELS]]) assert.equal(give(cwd, file, text).status, 0);
  return cwd;
}

const volt = (cwd, folder = 'game') => JSON.parse(readFileSync(join(cwd, folder, 'volt.json'), 'utf8'));

/** Every file under a folder with its content, except the session log and the project file, which carries it. */
function snapshot(dir, under = '') {
  return readdirSync(join(dir, under), { withFileTypes: true }).flatMap((entry) => {
    const name = `${under}${entry.name}`;
    if (entry.isDirectory()) return snapshot(dir, `${name}/`);
    return /\.volt(\.zip)?$|^log\.jsonl$/.test(entry.name) ? [] : [[name, readFileSync(join(dir, name), 'base64')]];
  }).sort();
}

const oneLine = (r, pattern) => {
  assert.equal(r.status, 1, r.out);
  assert.equal(r.err, '');
  assert.equal(r.out.trimEnd().split('\n').length, 1, r.out);
  assert.match(r.out, pattern);
};

/** What a section's page hands to Life as `play`. Its main.js is run from there on, with something harmless for every name. */
function playOf(kind) {
  const any = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : any) });
  let found = null;
  class Life { constructor(page, parts, play) { found = Object.keys(play); throw found; } }
  const names = new Proxy({ Life }, { has: () => true, get: (own, key) => (key === Symbol.unscopables ? undefined : own[key] ?? any) });
  const code = lf(`sections/${kind}/page/main.js`);
  try {
    new Function('names', `with (names) {${code.slice(code.indexOf('new Life('))}\n}`)(names);
  } catch (thrown) {
    if (thrown !== found) throw thrown;
  }
  return found;
}

describe('a kit with two sections', () => {
  let both;
  before(async () => { both = await built('both', ['racing', 'example']); });

  test('answers from the guide of the project in the folder', () => {
    const cwd = workspace(both);
    assert.equal(kit(cwd, ['new', 'Lantern Pier', '--kind', 'example']).status, 0);
    assert.match(kit(cwd, ['inspect', 'levels']).out, /^## Levels\n[\s\S]*`swings` is 3 to 20/);
    assert.doesNotMatch(kit(cwd, ['inspect', 'look']).out, /road|From the guide of/);
    oneLine(kit(cwd, ['inspect', 'nitro']), /No topic called "nitro"/);
    oneLine(kit(cwd, ['inspect']), /inspect levels/);
    oneLine(kit(cwd, ['write']), /write levels\.wv/);
    oneLine(kit(cwd, ['remove']), /remove levels\.wv/);
  });

  test('searches every guide where there is no project, and says whose each part is', () => {
    const cwd = workspace(both);
    assert.match(kit(cwd, ['inspect', 'levels']).out, /From the guide of example:\n## Levels/);
    const { out } = kit(cwd, ['inspect', 'glow']);
    for (const kind of ['racing', 'example']) assert.equal(out.split(`From the guide of ${kind}:\n`).length, 2, `${kind}: ${out}`);
    oneLine(kit(cwd, ['inspect', 'dragons']), /Topics: racing: .*; example: .*; warnings\./);
  });

  test('takes a project that names no kind for a race: there was no other when it was made', async () => {
    const cwd = workspace(await built('turned', ['example', 'racing']));
    assert.equal(kit(cwd, ['new', 'Old One', '--kind', 'racing']).status, 0);
    const { kind, ...rest } = volt(cwd);
    assert.equal(kind, 'racing');
    writeFileSync(join(cwd, 'game', 'volt.json'), JSON.stringify(rest));
    assert.match(kit(cwd, ['inspect', 'ramps']).out, /ramp 18 height 3/);
  });
});

describe('a section', () => {
  test('is offered, explained, started, written, played and shipped with nothing but what it provides', () => {
    const cwd = workspace();
    const run = (...args) => {
      const r = kit(cwd, args, { preload: [OFFLINE] });
      assert.equal(r.status, 0, `${args}: ${r.out}${r.err}`);
      return r;
    };
    assert.match(run().out, /Ready: example\. Not ready yet: shooter\./);
    assert.match(run('guide').out, /- `example`: touch in time/);
    assert.equal(run('guide', 'example').out, GUIDE);
    assert.match(run('new', 'Lantern Pier', '--kind', 'example').out, /, an example game[\s\S]*starter in game\.wv/);
    assert.match(run('ship', '--keep-warnings').out, /REMINDER: 2 of 2 parts are still the plain starter/);
    give(cwd, 'game.wv', GAME('Lantern Pier'));
    assert.match(give(cwd, 'levels.wv', LEVELS).out, /fits together: 2 levels, 1 look\./);
    const played = run('play').out;
    assert.match(played, /PLAYTEST of "Lantern Pier"\nReally played: each level 20 times[\s\S]*NOT JUDGED: how it feels[\s\S]*Nothing open/);
    const picture = readFileSync(played.match(/^PICTURE (.*?\.png) /m)[1]);
    assert.equal(picture.toString('latin1', 1, 4), 'PNG');
    assert.match(run('play', 'two').out, /PICTURE .*level-one\.png/);
    assert.match(run('inspect', 'levels').out, /`swings` is 3 to 20/);
    const { file, out } = run('ship');
    assert.match(out, /SHIPPED version 2 of "Lantern Pier"/);
    const page = readFileSync(file);
    assert.match(String(page), /<title>Lantern Pier<\/title>/);
    assert.ok(readZip(projectIn(page)).has('src/levels.wv'));
    const other = workspace();
    assert.match(kit(other, ['open', file]).out, /Opened "Lantern Pier", an example game/);
    // Its own words stand in the replies, and no other section's.
    oneLine(kit(cwd, ['write']), /write levels\.wv/);
    oneLine(kit(cwd, ['inspect']), /inspect levels/);
    for (const text of [played, out, run().out, run('guide').out]) assert.doesNotMatch(text, /\b(cars?|tracks?|laps?|drivers? race|ramps?)\b/i);
  });

  test('is tested again by another build of the kit, also one with the same version', () => {
    const cwd = started();
    assert.equal(kit(cwd, ['play']).status, 0);
    const results = () => readFileSync(join(cwd, 'game', 'play', 'results.json'), 'utf8');
    const before = results();
    kit(cwd, ['play']);
    assert.equal(results(), before);
    const program = join(cwd, 'wildvolt.mjs');
    writeFileSync(program, `${readFileSync(program, 'utf8')}\n// a rule was changed\n`);
    assert.equal(kit(cwd, ['play']).status, 0);
    assert.notEqual(JSON.parse(results()).hash, JSON.parse(before).hash);
  });

  test('says what is open, with its file and line', () => {
    const cwd = started();
    give(cwd, 'levels.wv', 'level "Rush" {\n  look: dusk, swings: 20, need: 20\n  speed: 1\n}\nlevel "Nap" { look: dusk, swings: 20, need: 1, speed: 0 }\n');
    const { out } = kit(cwd, ['inspect', 'warnings']);
    assert.match(out, /^FAIL level "Rush": nobody can win it -> .*"levels\.wv" line 2\).*"levels\.wv" line 3/m);
    assert.match(out, /^WARN level "Nap": too easy/m);
    assert.match(kit(cwd, ['ship', '--keep-warnings']).out, /Not shipped: 2 open[\s\S]*FAIL lines must be fixed/);
  });

  test('provides exactly what README.md lists, and so does every other section', async () => {
    const readme = lf('sections/README.md');
    const listed = (title) => [...readme.split(title)[1].split('\n\n').find((part) => part.startsWith('|')).matchAll(/^\| (`.*?) \|/gm)]
      .flatMap(([, names]) => [...names.matchAll(/`(\w+)/g)].map(([, name]) => name)).sort();
    const kinds = readdirSync(join(ENGINE, 'sections'), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name);
    assert.ok(kinds.includes('example'));
    for (const kind of kinds) {
      const { default: section } = await import(pathToFileURL(join(ENGINE, 'dist', `${kind}.section.mjs`)).href);
      assert.equal(section.kind, kind);
      assert.deepEqual(Object.keys(section).sort(), listed('## The object in `index.mjs`'), kind);
      assert.deepEqual(Object.keys(section.words).sort(), ['file', 'name', 'part', 'tested', 'topic']);
      assert.deepEqual(playOf(kind).sort(), listed('`play` is what the section does:'), kind);
    }
  });

  test('that forgets its guide does not build', async () => {
    const dir = join(tmp, 'sections', 'mute');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.mjs'), "export default { kind: 'mute', words: {}, guide: '' };\n");
    const list = join(tmp, 'mute.mjs');
    writeFileSync(list, `import mute from ${JSON.stringify(join(dir, 'index.mjs'))};\nexport const READY = [mute];\nexport const COMING = [];\n`);
    await assert.rejects(buildKit({ dist: pathToFileURL(`${join(tmp, 'none')}/`), list }), /takes its own guide\.md in\. Sections: mute\. Guides: \./);
  });

  test('whose folder is not one plain word does not build', async () => {
    for (const name of ['end-less', 'Endless', 'end_less']) {
      const dir = join(tmp, 'sections', name);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'guide.md'), '# Endless\n');
      writeFileSync(join(dir, 'index.mjs'), "import guide from './guide.md';\nexport default { kind: 'endless', words: {}, guide };\n");
      const list = join(tmp, 'named.mjs');
      writeFileSync(list, `import one from ${JSON.stringify(join(dir, 'index.mjs'))};\nexport const READY = [one];\nexport const COMING = [];\n`);
      await assert.rejects(buildKit({ dist: pathToFileURL(`${join(tmp, 'none')}/`), list }), new RegExp(`"${name}" cannot be the name of a section.*small letters`));
    }
  });

  test('that is only an example is not in the real kit', () => {
    const real = readZip(readFileSync(join(ENGINE, 'dist', 'wildvolt.zip')));
    assert.deepEqual([...real.keys()].filter((name) => /example/.test(name)), []);
    assert.doesNotMatch(String(real.get('wildvolt/wildvolt.mjs')), /Lantern Pier|kind: "example"/);
    assert.deepEqual([...readZip(readFileSync(join(DIST, 'wildvolt.zip'))).keys()].sort(), ['wildvolt/LICENSE', 'wildvolt/SKILL.md', 'wildvolt/guides/example.md', 'wildvolt/wildvolt.mjs']);
  });
});

describe('ship', () => {
  test('raises the version, and the file, the page and the project agree', () => {
    const cwd = started();
    for (const version of [1, 2]) {
      const { file, out } = kit(cwd, ['ship']);
      assert.ok(file.endsWith(`lighthouse-v${version}.html`), out);
      assert.ok(readFileSync(file, 'utf8').includes(`"version":${version},`));
      assert.equal(volt(cwd).version, version);
    }
    const inside = readZip(readFileSync(join(cwd, 'game', 'lighthouse.volt.zip')));
    assert.equal(JSON.parse(inside.get('volt.json')).version, 2);
    const calls = String(inside.get('log.jsonl')).trim().split('\n').map((line) => JSON.parse(line));
    assert.deepEqual(calls.filter(({ cmd }) => cmd === 'ship').map(({ ok }) => ok), [true, true]);
  });

  test('a web file that cannot be written leaves the version alone', () => {
    const cwd = started();
    const preload = [broken('html', `
const real = fs.writeFileSync;
fs.writeFileSync = (path, ...rest) => (String(path).includes('.html') ? fail('ENOSPC', 'open') : real(path, ...rest));`)];
    oneLine(kit(cwd, ['ship'], { preload }), /web file could not be written/);
    assert.equal(volt(cwd).version, 0);
  });

  test('strange titles ship as a whole page with a safe file name', () => {
    for (const title of ['</script><script>alert(1)</script>', "A 'name' & <b>", '🗼 लाइटहाउस']) {
      const cwd = started();
      give(cwd, 'game.wv', GAME(title));
      const shipped = kit(cwd, ['ship']);
      assert.equal(shipped.status, 0, shipped.out);
      assert.match(shipped.file.split(/[\\/]/).pop(), /^[a-z0-9-]+-v1\.html$/);
      const page = readFileSync(shipped.file, 'utf8');
      assert.ok(!page.match(/<title>(.*?)<\/title>/)[1].includes('<'));
      assert.ok(!page.includes('<script>alert'));
      assert.equal(page.split('</script').length, page.split('<script').length);
    }
  });

  /** The files of a game folder that a `ship` could leave behind. */
  const leftovers = (cwd) => readdirSync(join(cwd, 'game')).filter((name) => /\.(html|tmp)$/.test(name));
  const savedVersion = (cwd, file) => JSON.parse(readZip(readFileSync(join(cwd, 'game', file))).get('volt.json')).version;

  test('that cannot save the project file leaves everything as it was', () => {
    for (const blocked of ['lighthouse.volt.zip', 'lighthouse.volt']) {
      const cwd = started();
      const game = join(cwd, 'game');
      rmSync(join(game, blocked));
      mkdirSync(join(game, blocked));
      const earlier = readFileSync(join(game, 'volt.json'), 'utf8');
      for (let attempt = 0; attempt < 2; attempt++) {
        oneLine(kit(cwd, ['ship']), /Not shipped/);
        assert.equal(readFileSync(join(game, 'volt.json'), 'utf8'), earlier);
        assert.deepEqual(leftovers(cwd), []);
      }
      assert.equal(savedVersion(cwd, blocked === 'lighthouse.volt' ? 'lighthouse.volt.zip' : 'lighthouse.volt'), 0);
      rmSync(join(game, blocked), { recursive: true });
      assert.ok(kit(cwd, ['ship']).file.endsWith('lighthouse-v1.html'));
    }
  });

  test('on a disk that fills up removes the web file and says it did not ship', () => {
    const cwd = started();
    const earlier = readFileSync(join(cwd, 'game', 'volt.json'), 'utf8');
    // Every write fails from the first write of the project file onwards.
    const full = broken('full', `
let filled = false;
for (const name of ['writeFileSync', 'appendFileSync']) {
  const real = fs[name];
  fs[name] = (path, ...rest) => {
    filled ||= String(path).includes('.volt');
    return filled ? fail('ENOSPC', 'write') : real(path, ...rest);
  };
}`);
    oneLine(kit(cwd, ['ship'], { preload: [full] }), /^Not shipped.*disk is full.*project file/);
    assert.equal(readFileSync(join(cwd, 'game', 'volt.json'), 'utf8'), earlier);
    assert.deepEqual(leftovers(cwd), []);
  });

  test('that cannot replace volt.json removes the web file and says it did not ship', () => {
    const cwd = started();
    const earlier = readFileSync(join(cwd, 'game', 'volt.json'), 'utf8');
    const stuck = broken('stuck', `
const real = fs.renameSync;
fs.renameSync = (from, to) => (String(to).endsWith('volt.json') ? fail('EPERM', 'rename') : real(from, to));`);
    oneLine(kit(cwd, ['ship'], { preload: [stuck] }), /^Not shipped, and the version is unchanged/);
    assert.equal(readFileSync(join(cwd, 'game', 'volt.json'), 'utf8'), earlier);
    assert.deepEqual(leftovers(cwd), []);
    for (const file of ['lighthouse.volt', 'lighthouse.volt.zip']) assert.equal(savedVersion(cwd, file), 0, file);
    assert.doesNotMatch(readFileSync(join(cwd, 'game', 'log.jsonl'), 'utf8'), /"ship"[^\n]*"ok":true/);
  });

  test('never writes over a web file that is already there', () => {
    const cwd = started();
    const game = join(cwd, 'game');
    for (const n of [1, 2]) writeFileSync(join(game, `lighthouse-v${n}.html`), `earlier ${n}`);
    const { file, out } = kit(cwd, ['ship']);
    assert.ok(file.endsWith('lighthouse-v3.html'), out);
    assert.match(out, /^SHIPPED version 3 /);
    assert.equal(volt(cwd).version, 3);
    assert.equal(savedVersion(cwd, 'lighthouse.volt.zip'), 3);
    assert.deepEqual([1, 2].map((n) => readFileSync(join(game, `lighthouse-v${n}.html`), 'utf8')), ['earlier 1', 'earlier 2']);
  });
});

describe('the source files', () => {
  test('write refuses what it cannot take, and changes nothing', () => {
    const cwd = started();
    const earlier = snapshot(join(cwd, 'game'));
    const refused = [
      ['a.txt', LEVELS, /not a plain name/],
      ['a.wv', '', /empty/],
      ['Game.wv', LEVELS, /other capitals/],
      ['a b.wv', LEVELS, /not a plain name.*as in levels\.wv/],
    ];
    for (const [name, source, why] of refused) {
      // Written aside, so that `Game.wv` does not land on `game.wv` where capitals are ignored.
      const aside = mkdtempSync(join(tmp, 's-'));
      writeFileSync(join(aside, name), source);
      oneLine(kit(cwd, ['write', join(aside, name)]), why);
      assert.deepEqual(snapshot(join(cwd, 'game')), earlier, name);
    }
    writeFileSync(join(cwd, 'large.wv'), 'x'.repeat(200_001));
    oneLine(kit(cwd, ['write', 'large.wv']), /larger than 200 KB/);
    oneLine(kit(cwd, ['write', 'absent.wv']), /no file/);
    mkdirSync(join(cwd, 'folder.wv'));
    oneLine(kit(cwd, ['write', 'folder.wv']), /no file/);
    oneLine(kit(cwd, ['write', 'game.wv', 'levels.wv']), /one file at a time/);
    assert.deepEqual(snapshot(join(cwd, 'game')), earlier);
    assert.equal(give(cwd, 'levels.wv', `\uFEFF${LEVELS.replaceAll('\n', '\r\n')}`).status, 0);
  });

  test('write refuses a file from the project src folder, and says how to change it', () => {
    const cwd = started();
    const last = readFileSync(join(cwd, 'game', 'undo', 'last.json'), 'utf8');
    const stored = join(cwd, 'game', 'src', 'game.wv');
    for (const path of [stored, 'game/src/game.wv', 'game/undo/../src/game.wv']) {
      oneLine(kit(cwd, ['write', path]), /copy .*edit the copy.*write/i);
    }
    assert.equal(readFileSync(join(cwd, 'game', 'undo', 'last.json'), 'utf8'), last);
  });

  test('undo goes back one change and then says there is no more', () => {
    const cwd = started();
    const stored = join(cwd, 'game', 'src', 'levels.wv');
    give(cwd, 'levels.wv', LEVELS.replace('need: 4', 'need: 3'));
    assert.match(kit(cwd, ['undo']).out, /src\/levels\.wv is as it was/);
    assert.equal(readFileSync(stored, 'utf8'), LEVELS);
    assert.match(kit(cwd, ['undo']).out, /nothing more to undo/);
    give(cwd, 'more.wv', LEVELS.replace('One', 'Three').split('\n')[0]);
    assert.match(kit(cwd, ['undo']).out, /removed src\/more\.wv/);
    assert.ok(!existsSync(join(cwd, 'game', 'src', 'more.wv')));

    writeFileSync(join(cwd, 'game', 'undo', 'last.json'), JSON.stringify({ name: '../../escaped.wv', before: 'x' }));
    oneLine(kit(cwd, ['undo']), /damaged/);
    assert.ok(!existsSync(join(cwd, 'escaped.wv')));
  });

  test('a change after ship leaves the project unfinished, and open says where the work stopped', () => {
    const cwd = started();
    const reopen = () => {
      const other = workspace();
      copyFileSync(join(cwd, 'game', 'lighthouse.volt.zip'), join(other, 'p.volt.zip'));
      return kit(other, ['open', 'p.volt.zip']).out;
    };
    assert.match(reopen(), /^Not shipped yet\.$/m);
    kit(cwd, ['ship']);
    assert.equal(volt(cwd).finished, true);
    assert.match(reopen(), /^Files: game\.wv \(2 lines\), levels\.wv \(2 lines\)\.[\s\S]*^Shipped as version 1\.$/m);
    give(cwd, 'levels.wv', LEVELS.replace('need: 4', 'need: 3'));
    assert.equal(volt(cwd).finished, false);
    assert.match(reopen(), /^Shipped as version 1; the source has changed since\.$/m);
  });
});

describe('the session', () => {
  test('a project opens from a renamed file, and nothing printed gives its secret word away', () => {
    const first = workspace();
    const made = kit(first, ['new', 'Lighthouse', '--kind', 'example']);
    const { secret } = volt(first);
    for (const renamed of ['lighthouse (1).volt.zip', 'upload']) {
      const second = workspace();
      copyFileSync(join(first, 'game', 'lighthouse.volt.zip'), join(second, renamed));
      const opened = kit(second, ['open', renamed]);
      assert.equal(opened.status, 0, opened.out);
      assert.equal(volt(second).secret, secret);
      for (const { out } of [made, opened]) assert.doesNotMatch(out.replaceAll(first, '').replaceAll(second, ''), new RegExp(`\\b${secret}\\b`));
    }
  });

  test('a new chat that runs doctor, guide, then open counts as one new session, and a failed open as none', () => {
    const first = workspace();
    kit(first, ['guide']);
    kit(first, ['new', 'Lighthouse', '--kind', 'example']);
    assert.match(kit(first, ['report']).out, /Sessions: 1\./);

    const second = workspace();
    copyFileSync(join(first, 'game', 'lighthouse.volt.zip'), join(second, 'p.volt.zip'));
    kit(second, ['doctor']);
    kit(second, ['guide']);
    assert.ok(existsSync(join(second, 'wildvolt-early.jsonl')));
    oneLine(kit(second, ['open', 'wrong.volt']), /no file/);
    kit(second, ['open', 'p.volt.zip']);
    assert.ok(!existsSync(join(second, 'wildvolt-early.jsonl')));
    oneLine(kit(second, ['open', 'wrong.volt']), /no file/);
    const { out } = kit(second, ['report']);
    assert.match(out, /Sessions: 2\./);
    assert.match(out, /guide: 2 calls/);
    assert.match(out, /doctor: 1 call,/);
    assert.match(out, /estimate/);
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
    const cwd = started();
    const source = `${LEVELS}// ${'x'.repeat(500)}\n`;
    const { out } = give(cwd, 'levels.wv', source);
    const last = JSON.parse(readFileSync(join(cwd, 'game', 'log.jsonl'), 'utf8').trim().split('\n').at(-1));
    assert.equal(last.inChars, 'write levels.wv'.length + source.length);
    assert.equal(last.outChars, out.length);
  });

  test('a log that cannot be written stops nothing', () => {
    const cwd = workspace();
    mkdirSync(join(cwd, 'wildvolt-early.jsonl'));
    assert.equal(kit(cwd, ['guide']).status, 0);
    assert.equal(kit(cwd, ['new', 'Lighthouse', '--kind', 'example']).status, 0);
    rmSync(join(cwd, 'game', 'log.jsonl'), { force: true });
    mkdirSync(join(cwd, 'game', 'log.jsonl'));
    assert.equal(kit(cwd, ['play']).status, 0);
  });
});

describe('the small commands', () => {
  test('every working command is quick and offline', () => {
    const cwd = started();
    const attempts = join(tmp, 'attempts.txt');
    const commands = [
      ['doctor'], ['look'], ['answer', '1234'], ['wait', '1'], ['guide'], ['play'], ['inspect', 'levels'], ['undo'],
      ['write', 'levels.wv'], ['ship'], ['report'], ['open', 'game/lighthouse.volt'], ['new', 'Two', '--kind', 'example', '--dir', 'two'],
    ];
    for (const args of commands) {
      const r = kit(cwd, args, { preload: [OFFLINE], env: { WILDVOLT_NET_ATTEMPTS: attempts } });
      assert.equal(r.status, 0, `${args}: ${r.out}${r.err}`);
      assert.equal(r.err, '', `${args}`);
      assert.ok(r.ms < 30_000);
    }
    assert.ok(!existsSync(attempts));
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
    assert.match(look(['answer', code === '0000' ? '1111' : '0000']).out, /^Wrong/);
    assert.match(look(['answer', code]).out, /^Right/);
    oneLine(look(['answer', '12']), /4 digits/);
    kit(cwd, ['new', 'Lighthouse', '--kind', 'example']);
    const log = readFileSync(join(cwd, 'game', 'log.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
    for (const call of log) assert.deepEqual(Object.keys(call), ['at', 'cmd', 'ms', 'inChars', 'outChars', 'ok']);
    assert.ok(log.every((call) => !call.cmd.includes(code)));
  });

  test('look in a folder that cannot be written to says to use another', () => {
    // Folder permissions work differently on each system, so the refusal is put in by hand.
    const locked = broken('locked', `
const real = fs.writeFileSync;
fs.writeFileSync = (path, ...rest) => (String(path).includes('look.') ? fail('EACCES', 'open') : real(path, ...rest));`);
    const r = kit(workspace(), ['look'], { preload: [locked] });
    oneLine(r, /folder cannot be written to/);
    assert.match(r.out, /another folder/);
  });

  test('doctor does not fail when nothing else is installed', () => {
    const r = kit(workspace(), ['doctor'], { env: { PATH: '', Path: '', ProgramFiles: '', 'ProgramFiles(x86)': '', LOCALAPPDATA: '' } });
    assert.equal(r.status, 0);
    assert.match(r.out, /Python: not found/);
  });

  test('wait prints as it goes and takes whole seconds up to its limit', async () => {
    const cwd = workspace();
    const child = spawn(process.execPath, ['wildvolt.mjs', 'wait', '3'], { cwd });
    let [first, text] = [0, ''];
    child.stdout.on('data', (data) => { first ||= Date.now(); text += data; });
    await new Promise((done) => { child.on('close', done); });
    assert.ok(Date.now() - first >= 1500, 'the first line came only at the end');
    assert.deepEqual(text.trim().split('\n'), [1, 2, 3].map((n) => `waited ${n} of 3 s`));
    for (const wrong of ['0', '46', '1.5', 'soon']) oneLine(kit(cwd, ['wait', wrong]), /1 to 45/);
  });

  test('mistakes give one plain line with the next step', () => {
    const cwd = workspace();
    oneLine(kit(cwd, ['dance']), /Unknown command "dance".*guide/);
    for (const args of [['new'], ['write'], ['inspect'], ['open'], ['wait'], ['answer']]) oneLine(kit(cwd, args), /Use it like this/);
    for (const args of [['play'], ['ship'], ['undo'], ['report'], ['write', 'a.wv']]) {
      oneLine(kit(cwd, args), /no project.*current folder may have changed.*new "Lantern Pier" --kind example.*open <file>/);
    }
    oneLine(kit(cwd, ['open', 'absent.volt']), /no file/);
    oneLine(kit(cwd, ['play', '--dir']), /--dir needs a folder/);
    writeFileSync(join(cwd, 'junk.volt'), 'not a zip');
    oneLine(kit(cwd, ['open', 'junk.volt']), /not a Wildvolt project/);
  });

  test('--dir works before or after the command, and odd names work', () => {
    const cwd = workspace();
    const name = 'My "Big" 🗼 game';
    assert.equal(kit(cwd, ['--dir', 'a folder 🗼', 'new', name, '--kind', 'example']).status, 0);
    assert.equal(volt(cwd, 'a folder 🗼').name, name);
    assert.equal(kit(cwd, ['play', '--dir=a folder 🗼']).status, 0);
    assert.ok(!existsSync(join(cwd, 'game')));
  });
});

describe('the program', () => {
  test('an old Node gets one plain line', () => {
    const old = join(tmp, 'old.mjs');
    writeFileSync(old, "Object.defineProperty(process.versions, 'node', { value: '16.20.0' });\n");
    const r = kit(workspace(), ['guide'], { preload: [pathToFileURL(old).href] });
    assert.equal(r.status, 1);
    assert.equal(r.out, 'Wildvolt needs Node 18 or later; this is Node 16.20.0.\n');
  });

  test('SKILL.md can be installed: name, description and length', () => {
    const [, head, body] = lf('core/kit/SKILL.md').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    assert.match(head, /^name: wildvolt$/m);
    const description = head.match(/^description: (.*)$/m)[1];
    assert.ok(description.length < 1024, `${description.length}`);
    assert.doesNotMatch(description, /[<>]|: /); // plain YAML text without quotes
    assert.ok(body.split('\n').length < 200);
    assert.match(body, /new chat has no memory/);
  });

  test('all installs run the same program', () => {
    const program = readFileSync(BUILT);
    assert.ok(program.toString('utf8', 0, 20).startsWith('#!/usr/bin/env node\n'));
    assert.ok(!program.includes('\r'));
    const { version } = JSON.parse(lf('package.json'));
    const prefix = mkdtempSync(join(tmp, 'prefix '));
    execSync(`npm install -g --offline --no-audit --no-fund --prefix "${prefix}" "${join(DIST, `wildvolt-${version}.tgz`)}"`, { stdio: 'pipe' });
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== 'PATH'));
    env.PATH = [prefix, join(prefix, 'bin'), process.env.PATH].join(delimiter);
    const installed = (command) => execSync(`wildvolt ${command}`, { cwd: mkdtempSync(join(tmp, 'i-')), env, encoding: 'utf8' });
    assert.equal(installed('guide example'), GUIDE);
    assert.match(installed(''), /^ {2}wildvolt guide$/m);
    const globals = join(prefix, existsSync(join(prefix, 'node_modules')) ? '' : 'lib', 'node_modules', 'wildvolt');
    assert.deepEqual(readdirSync(globals).sort(), ['LICENSE', 'README.md', 'package.json', 'wildvolt.mjs']);
    assert.ok(readFileSync(join(globals, 'wildvolt.mjs')).equals(program));
  });

  test('run from another folder, every printed command works as printed', () => {
    const upload = mkdtempSync(join(tmp, 'up load '));
    const cwd = mkdtempSync(join(tmp, 'work here '));
    const script = join(upload, 'wildvolt.mjs');
    copyFileSync(BUILT, script);
    const self = `node "${script}"`;
    const typed = (command) => execSync(command, { cwd, encoding: 'utf8' });
    const run = (...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' }).stdout;
    const welcome = run().match(/^ {2}(node .*guide)$/m)[1];
    assert.equal(welcome, `${self} guide`);
    assert.doesNotMatch(typed(welcome), /node wildvolt\.mjs/);
    for (const args of [['play'], ['inspect'], ['dance']]) assert.ok(run(...args).includes(`${self} `), `${args}`);
    const next = run('new', 'Lighthouse', '--kind', 'example').match(/then: (node .*) <file>$/m)[1];
    writeFileSync(join(cwd, 'game.wv'), `${GAME()}${LEVELS}`);
    const written = typed(`${next} game.wv`).match(/^Next: (node .*)$/m)[1];
    assert.match(typed(written), /PLAYTEST of/);
  });

  test('a kit folder with shell characters in its name is quoted so the command still runs', () => {
    /** The shells a person on this system might paste a command into. */
    const shells = () => {
      if (process.platform !== 'win32') return { sh: ['/bin/sh', '-c'] };
      // Git's own bash: the one on PATH may belong to something else.
      const bash = join(execSync('git --exec-path', { encoding: 'utf8' }).trim(), '..', '..', '..', 'bin', 'bash.exe');
      return { powershell: ['powershell.exe', '-NoProfile', '-Command'], bash: [bash, '-c'] };
    };
    const run = (folder, names) => {
      const script = join(mkdtempSync(join(tmp, folder)), 'wildvolt.mjs');
      copyFileSync(BUILT, script);
      const cwd = workspace();
      const command = spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' }).stdout.match(/^ {2}(node .*) guide$/m)[1];
      for (const name of names) {
        const [shell, ...flags] = shells()[name];
        const r = spawnSync(shell, [...flags, `${command} inspect levels`], { cwd, encoding: 'utf8' });
        assert.match(r.stdout ?? '', /^## Levels/, `${name}: ${command}\n${r.stderr}`);
      }
    };
    run('up $HOME `x` ', Object.keys(shells()));
    // No one quoting suits both shells for this pair; chat workspaces use the first of these.
    run("up $HOME it's ", Object.keys(shells()).filter((name) => name !== 'powershell'));
  });

  test('no file of the engine has a backslash path, a Windows-only call or a wrongly cased import', () => {
    const files = readdirSync(ENGINE, { recursive: true }).map((name) => name.replaceAll('\\', '/'))
      .filter((name) => /^(build\.mjs|core|sections)/.test(name) && /\.m?js$/.test(name) && !/(^|\/)test\//.test(name));
    assert.ok(files.length > 60);
    for (const file of files) {
      const source = readFileSync(join(ENGINE, file), 'utf8');
      assert.doesNotMatch(source, /(['"`])(?:(?!\1)[^\n])*[\w.]\\\\[\w.](?:(?!\1)[^\n])*\1/, `${file}: backslash path`);
      assert.doesNotMatch(source, /\b(cmd\.exe|cmd \/c|powershell|taskkill|wmic|reg\.exe|\.bat\b)/i, `${file}: Windows only`);
      for (const [, specifier] of source.matchAll(/(?:from\s+|import\(\s*|new URL\()'(\.{1,2}\/[^']*)'/g)) {
        if (specifier.includes('/dist/')) continue; // made by the build
        let folder = dirname(join(ENGINE, file));
        for (const part of posix.normalize(specifier).split('/').filter(Boolean)) {
          if (part !== '..') assert.ok(readdirSync(folder).includes(part), `${file}: ${specifier}`);
          folder = join(folder, part);
        }
      }
    }
  });

  test('the core takes nothing from a section, and no section from another', () => {
    const files = readdirSync(ENGINE, { recursive: true }).map((name) => name.replaceAll('\\', '/')).filter((name) => /^(core|sections)\/.*\.m?js$/.test(name) && !/\/test\//.test(name));
    for (const file of files) {
      const own = file.match(/^sections\/(\w+)\//)?.[1];
      if (file === 'sections/index.mjs') continue;
      for (const [, specifier] of readFileSync(join(ENGINE, file), 'utf8').matchAll(/from\s+'(\.[^']*)'/g)) {
        const target = posix.join(posix.dirname(file), specifier);
        // The one door: the kit asks `sections/index.mjs` which sections there are.
        if (target === 'sections/index.mjs') assert.equal(file, 'core/kit/sections.mjs');
        else if (target.startsWith('sections/')) assert.equal(target.split('/')[1], own, `${file} takes ${specifier}`);
        else assert.match(target, /^(core|dist)\//, `${file} takes ${specifier}`);
      }
    }
  });
});
