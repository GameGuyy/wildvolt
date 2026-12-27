import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs, {
  appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, truncateSync, writeFileSync,
} from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { readZip, writeZip } from '../kit/lib/zip.mjs';
import {
  loadProject, logCall, newGameId, newProject, openProject, report, saveProject, titleFor, writeProject,
} from '../kit/lib/project.mjs';

const B = (text) => Buffer.from(text);
const tmp = mkdtempSync(join(tmpdir(), 'wildvolt-'));
test.after(() => rmSync(tmp, { recursive: true, force: true }));

const fresh = () => mkdtempSync(join(tmp, 'd-'));
const refused = /not a Wildvolt project/;

let files = 0;
const fileOf = (bytes) => {
  const path = join(tmp, `file-${files++}`);
  writeFileSync(path, bytes);
  return path;
};
const volt = { name: 'Lighthouse', gameId: 'a0123456789b', version: 0, secret: 'apple', finished: false, notes: [] };
const voltEntry = (change = {}) => ({ name: 'volt.json', data: B(JSON.stringify({ ...volt, ...change })) });
const entry = (name, data = 'x') => ({ name, data: B(data) });
const zipOf = (...entries) => fileOf(writeZip(entries));
const zipWith = (name) => zipOf(voltEntry(), entry(name));

/** Every file under a folder, as sorted `a/b` paths. */
const tree = (dir, under = '') => readdirSync(join(dir, under), { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? tree(dir, `${under}${e.name}/`) : [under + e.name]))
  .sort();

/** A project with source, an undo copy, a logged call and things that must not be packed. */
function project(name = 'Lighthouse') {
  const dir = fresh();
  newProject(dir, name);
  writeFileSync(join(dir, 'src', 'main.wv'), 'game {}\n'.repeat(100));
  mkdirSync(join(dir, 'undo', 'src'), { recursive: true });
  writeFileSync(join(dir, 'undo', 'src', 'main.wv'), 'game {}\n');
  logCall(dir, { cmd: 'new', ms: 5, inChars: 40, outChars: 80 });
  writeFileSync(join(dir, 'picture.png'), 'png');
  writeFileSync(join(dir, 'lighthouse-v1.html'), 'html');
  return dir;
}

/** A zip as a streaming zipper writes it: sizes and checksum come after each entry's data. */
function streamedZip(entries) {
  // Take checksums from our own writer, then move them behind the data.
  const parts = [], central = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const crc = writeZip([{ name, data }]).readUInt32LE(14);
    const packed = deflateRawSync(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0808, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(name.length, 26);
    const descriptor = Buffer.alloc(16);
    descriptor.writeUInt32LE(0x08074b50, 0);
    descriptor.writeUInt32LE(crc, 4);
    descriptor.writeUInt32LE(packed.length, 8);
    descriptor.writeUInt32LE(data.length, 12);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    local.copy(head, 6, 4, 10);
    head.writeUInt32LE(crc, 16);
    head.writeUInt32LE(packed.length, 20);
    head.writeUInt32LE(data.length, 24);
    head.writeUInt16LE(name.length, 28);
    head.writeUInt32LE(offset, 42);
    const piece = Buffer.concat([local, B(name), packed, descriptor]);
    parts.push(piece);
    central.push(head, B(name));
    offset += piece.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}

// --- zip ---

test('zip round trip keeps bytes and names', () => {
  const z = writeZip([{ name: 'src/a.txt', data: B('hi') }, { name: 'empty', data: B('') }]);
  assert.deepEqual([...readZip(z)], [['src/a.txt', B('hi')], ['empty', B('')]]);
});

test('the same content gives the same bytes, with a standard checksum and UTF-8 names', () => {
  const make = () => writeZip([entry('src/दीया.wv', '123456789')]);
  const zip = make();
  assert.deepEqual(make(), zip);
  assert.equal(zip.readUInt32LE(14), 0xcbf43926);
  assert.equal(zip.readUInt16LE(6) & 0x0800, 0x0800);
  assert.deepEqual([...readZip(zip).keys()], ['src/दीया.wv']);
});

test('another unzip program opens the file', (t) => {
  const zip = join(fresh(), 'game.zip');
  const long = 'light the lamp\n'.repeat(200);
  writeFileSync(zip, writeZip([voltEntry(), entry('src/main.wv', long), entry('src/empty.wv', '')]));

  const run = (command, args, env) => spawnSync(command, args, { encoding: 'utf8', env: { ...process.env, ...env } });
  const has = (command, args, says = '') => {
    const r = run(command, args);
    return r.status === 0 && r.stdout.includes(says);
  };
  const tools = [];
  if (has('unzip', ['-v'])) tools.push(['unzip', (out) => run('unzip', ['-q', zip, '-d', out])]);
  const tar = [join(process.env.SystemRoot ?? '/', 'System32', 'tar.exe'), 'tar', 'bsdtar']
    .find((c) => has(c, ['--version'], 'bsdtar'));
  if (tar) tools.push(['bsdtar', (out) => run(tar, ['-xf', zip, '-C', out])]);
  const shell = ['pwsh', 'powershell'].find((c) => has(c, ['-NoProfile', '-Command', 'Get-Command Expand-Archive']));
  if (shell) {
    tools.push(['Expand-Archive', (out) => run(shell, ['-NoProfile', '-Command',
      '$ErrorActionPreference = "Stop"; Expand-Archive -LiteralPath $env:PK_ZIP -DestinationPath $env:PK_OUT'],
    { PK_ZIP: zip, PK_OUT: out })]);
  }
  if (!tools.length) return t.skip('no unzip, bsdtar or Expand-Archive on this machine');

  for (const [tool, extract] of tools) {
    const out = fresh();
    const r = extract(out);
    assert.equal(r.status, 0, `${tool}: ${r.stderr}`);
    assert.equal(readFileSync(join(out, 'src', 'main.wv'), 'utf8'), long, tool);
    assert.equal(readFileSync(join(out, 'src', 'empty.wv'), 'utf8'), '', tool);
  }
  t.diagnostic(`opened with: ${tools.map(([tool]) => tool).join(', ')}`);
});

// --- titles, ids, new projects ---

test('long, empty and emoji titles', () => {
  assert.equal([...titleFor('x'.repeat(200))].length, 30);
  assert.equal(titleFor('  \n '), 'My Game');
  const family = '👨‍👩‍👧';
  assert.equal(titleFor(family.repeat(40)), family.repeat(30)); // joined emoji stay whole
});

test('titles lose control and direction characters but keep what is seen', () => {
  assert.equal(titleFor(' Light\u0000\u001bhouse\u007f '), 'Lighthouse');
  assert.equal(titleFor('\u202eabc\u202c\u2066d\u2069\u200f\u061c'), 'abcd');
  assert.equal(titleFor('\u200d\u200b\u202e'), 'My Game');
  assert.equal(titleFor('"</script>" दीया'), '"</script>" दीया');
});

test('a game id is a letter and 11 letters or digits', () => {
  const ids = Array.from({ length: 100 }, newGameId);
  for (const id of ids) assert.match(id, /^[a-z][a-z0-9]{11}$/);
  assert.equal(new Set(ids).size, 100);
});

test('a new project is complete and keeps its secret to itself', () => {
  const dir = join(fresh(), 'game');
  const code = `import { newProject } from ${JSON.stringify(new URL('../kit/lib/project.mjs', import.meta.url).href)};
    newProject(process.argv[1], 'Lighthouse');`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code, dir], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout + r.stderr, '');
  const made = loadProject(dir);
  assert.deepEqual({ ...made, gameId: '', secret: '' },
    { name: 'Lighthouse', gameId: '', version: 0, secret: '', finished: false, notes: [] });
  assert.match(made.secret, /^[a-z]+$/);
  assert.ok(existsSync(join(dir, 'src')));
});

test('a second project in the same folder is refused', () => {
  const dir = project();
  const before = loadProject(dir);
  assert.throws(() => newProject(dir, 'Other'), /already has a project/);
  assert.deepEqual(loadProject(dir), before);
});

test('a changed project is written whole, and a failed write leaves no scraps', () => {
  const dir = project();
  const changed = { ...loadProject(dir), version: 1, notes: ['lamp'] };
  writeProject(dir, changed);
  assert.deepEqual(loadProject(dir), changed);
  assert.throws(() => writeProject(dir, { ...changed, version: -1 }), refused);
  assert.deepEqual(loadProject(dir), changed);
  const blocked = fresh();
  mkdirSync(join(blocked, 'volt.json', 'in-the-way'), { recursive: true });
  assert.throws(() => writeProject(blocked, changed));
  assert.deepEqual(readdirSync(blocked), ['volt.json']);
});

// --- saving ---

test('saving writes two identical files holding the project and nothing else', () => {
  const dir = project();
  const [file, copy] = saveProject(dir);
  assert.deepEqual([file, copy], [join(dir, 'lighthouse.volt'), join(dir, 'lighthouse.volt.zip')]);
  assert.deepEqual(readFileSync(copy), readFileSync(file));
  assert.deepEqual([...readZip(readFileSync(file)).keys()],
    ['volt.json', 'log.jsonl', 'src/main.wv', 'undo/src/main.wv']);
  saveProject(dir); // the files already there are not packed into the next one
  assert.deepEqual(readFileSync(copy), readFileSync(file));
  assert.equal(readZip(readFileSync(file)).size, 4);
});

test('the file name is safe whatever the game is called', () => {
  for (const [name, slug] of [
    ['My  Café: "Night" </script>', 'my-cafe-night-script'],
    ['दीया', 'game'],
    ['🎮🎮', 'game'],
    ['../..', 'game'],
    ['CON', 'con-game'],
    ['lpt1', 'lpt1-game'],
    ['a'.repeat(29) + ' b', 'a'.repeat(29)],
    ['ﬃ'.repeat(30), 'ffi'.repeat(13) + 'f'],
  ]) {
    const [file] = saveProject(project(name));
    assert.ok(file.endsWith(`${slug}.volt`), `${name} gave ${file}`);
  }
});

test('a stopped save leaves the last good file', () => {
  const a = project();
  const [file, copy] = saveProject(a);
  const before = readFileSync(file);
  logCall(a, { cmd: 'write', ms: 1, inChars: 1, outChars: 1 });
  const names = readdirSync(a);
  assert.throws(() => saveProject(a, { failBeforeRename: true }));
  assert.deepEqual(readFileSync(file), before);
  assert.deepEqual(readFileSync(copy), before);
  assert.deepEqual(readdirSync(a), names);
});

test('a project that could not be opened again is not saved', () => {
  const big = project();
  writeFileSync(join(big, 'src', 'big.bin'), Buffer.alloc(21 * 1024 * 1024));
  assert.throws(() => saveProject(big), /20 MB/);
  const many = project();
  for (let i = 0; i < 500; i++) writeFileSync(join(many, 'src', `f${i}`), '');
  assert.throws(() => saveProject(many), /500/);
  assert.ok(!existsSync(join(many, 'lighthouse.volt')));
});

// --- opening ---

test('a project comes back whole, whatever the file is called', () => {
  const a = project();
  const [file] = saveProject(a);
  for (const name of ['lighthouse (1).volt.zip', 'file', 'lighthouse.volt.bin']) {
    copyFileSync(file, join(tmp, name));
    const dir = join(fresh(), 'game');
    assert.deepEqual(openProject(join(tmp, name), dir), loadProject(a));
    assert.deepEqual(tree(dir), ['log.jsonl', 'src/main.wv', 'undo/src/main.wv', 'volt.json']);
    assert.deepEqual(readFileSync(join(dir, 'src', 'main.wv')), readFileSync(join(a, 'src', 'main.wv')));
  }
});

test('a project with no source yet still opens with a source folder', () => {
  const dir = fresh();
  openProject(zipOf(voltEntry()), dir);
  assert.ok(existsSync(join(dir, 'src')));
});

test('entries with data descriptors are read', () => {
  const entries = [voltEntry(), entry('src/main.wv', 'lamp\n'.repeat(50))];
  const dir = fresh();
  assert.deepEqual(openProject(fileOf(streamedZip(entries)), dir), volt);
  assert.deepEqual(readFileSync(join(dir, 'src', 'main.wv')), entries[1].data);
});

test('a project wrapped in a folder or in another zip still opens', () => {
  const inner = writeZip([voltEntry(), entry('src/main.wv')]);
  const folder = (top) => [entry(`${top}/`, ''), { ...voltEntry(), name: `${top}/volt.json` },
    entry(`${top}/src/`, ''), entry(`${top}/src/main.wv`)];
  for (const file of [
    zipOf(...folder('lighthouse (1)')),
    zipOf({ name: 'lighthouse.volt', data: inner }),
    zipOf(entry('files/', ''), { name: 'files/lighthouse (1).volt.zip', data: inner }),
    zipOf({ name: 'lighthouse.volt', data: writeZip(folder('game')) }),
    zipOf(voltEntry(), entry('src/', ''), entry('src/main.wv'), entry('undo/', '')),
  ]) {
    const dir = fresh();
    assert.deepEqual(openProject(file, dir), volt);
    assert.deepEqual(tree(dir), ['src/main.wv', 'volt.json']);
  }
});

test('names from outside the project are refused', () => {
  assert.throws(() => openProject(zipWith('../evil.txt'), fresh()), refused);
  assert.ok(!existsSync(join(tmp, 'evil.txt')));
});

test('every unsafe or unknown name is refused before anything is written', () => {
  for (const name of [
    '/evil', '//host/share', 'src/../../evil', '..', 'C:/evil', 'src/c:evil', 'src\\evil', '..\\evil',
    'src/a\u0000b', 'src/a\nb', 'src/a\u007fb', 'src//a', 'src/./a', 'src/a.', 'src/a ', 'src/nul', 'undo/COM1.txt',
    'evil.txt', 'src', 'lib/a.wv', 'volt.json/a', '__MACOSXX/src/a', 'log.jsonl/', 'other/',
  ]) {
    const dir = fresh();
    assert.throws(() => openProject(zipWith(name), dir), refused, JSON.stringify(name));
    assert.deepEqual(readdirSync(dir), [], JSON.stringify(name));
  }
  // Unsafe names are refused inside a wrapper too.
  for (const file of [
    zipOf({ ...voltEntry(), name: 'w/volt.json' }, entry('w/../evil')),
    zipOf({ name: '../a.volt', data: writeZip([voltEntry()]) }),
    zipOf({ name: 'a.volt', data: writeZip([voltEntry(), entry('../evil')]) }),
  ]) assert.throws(() => openProject(file, fresh()), refused);
});

test('two entries that would land on one file are refused', () => {
  for (const names of [['src/a', 'src/a'], ['src/a', 'src/A'], ['src/a', 'src/a/b'], ['src/a/b', 'src/a']]) {
    const dir = fresh();
    assert.throws(() => openProject(zipOf(voltEntry(), ...names.map((n) => entry(n))), dir), refused, `${names}`);
    assert.deepEqual(readdirSync(dir), []);
  }
});

test('a wrong file gives a plain reason', () => {
  const aPhoto = fileOf(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(5000, 7)]));
  assert.throws(() => openProject(aPhoto, fresh()), refused);
  for (const file of [
    fileOf(B('')),
    fileOf(B('PK')),
    zipOf(),
    zipOf(entry('readme.txt')),
    zipOf(entry('src/a')),
    zipOf(entry('volt.json', 'not json')),
    zipOf(entry('volt.json', 'null')),
    zipOf(voltEntry({ gameId: '<script>' })),
    zipOf(voltEntry({ version: '1' })),
    zipOf(voltEntry({ notes: undefined })),
    zipOf(voltEntry({ finished: undefined })),
    zipOf({ name: 'a.volt', data: B('not a zip') }),
    zipOf({ name: 'a.volt', data: writeZip([{ name: 'b.volt', data: writeZip([voltEntry()]) }]) }),
  ]) assert.throws(() => openProject(file, fresh()), refused, file);
});

test('a damaged or cut-short zip is refused', () => {
  const good = writeZip([voltEntry(), entry('src/a', 'abcdef')]);
  const flipped = Buffer.from(good);
  flipped[good.indexOf('abcdef')] ^= 1;
  const cuts = [good.subarray(0, good.length - 1), good.subarray(0, 60), good.subarray(40)];
  for (const bytes of [flipped, ...cuts]) {
    const dir = fresh();
    assert.throws(() => openProject(fileOf(bytes), dir), refused);
    assert.deepEqual(readdirSync(dir), []);
  }
});

test('too many entries or too many bytes are refused', () => {
  const many = Array.from({ length: 500 }, (_, i) => entry(`src/${i}`, ''));
  assert.throws(() => openProject(zipOf(voltEntry(), ...many), fresh()), refused);
  openProject(zipOf(voltEntry(), ...many.slice(1)), fresh()); // 500 entries are allowed

  const half = { data: Buffer.alloc(11 * 1024 * 1024) };
  assert.throws(() => openProject(zipOf(voltEntry(), { name: 'src/a', ...half }, { name: 'src/b', ...half }), fresh()),
    refused);

  // A zip that claims to be small is stopped while it is being unpacked.
  const bomb = writeZip([{ name: 'src/a', data: Buffer.alloc(21 * 1024 * 1024) }]);
  bomb.writeUInt32LE(10, bomb.indexOf(Buffer.from([0x50, 0x4b, 1, 2])) + 24);
  assert.throws(() => readZip(bomb), /20 MB/);
});

test('another project in the folder is left alone', () => {
  const [file] = saveProject(project('Other'));
  const dir = project();
  const before = tree(dir);
  const was = loadProject(dir);
  assert.throws(() => openProject(file, dir), (e) => e.message.includes(dir) && /another project/.test(e.message));
  assert.deepEqual(tree(dir), before);
  assert.deepEqual(loadProject(dir), was);
});

test('a folder with files but no readable project is left alone', () => {
  const file = zipOf(voltEntry(), entry('src/main.wv'));
  for (const [path, text] of [['src/mine.js', 'keep me'], ['log.jsonl', 'keep me'], ['volt.json', 'keep me']]) {
    const dir = fresh();
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, path), text);
    assert.throws(() => openProject(file, dir), (e) => e.message.includes(dir));
    assert.equal(readFileSync(join(dir, path), 'utf8'), text);
  }
});

test('the same project in the folder is replaced completely', () => {
  const a = project();
  const [file] = saveProject(a);
  const dir = fresh();
  openProject(file, dir);
  writeFileSync(join(dir, 'src', 'later.wv'), 'later');
  writeFileSync(join(dir, 'picture.png'), 'png');
  writeProject(dir, { ...loadProject(dir), version: 9 });
  assert.deepEqual(openProject(file, dir), loadProject(a));
  assert.deepEqual(tree(dir), ['log.jsonl', 'picture.png', 'src/main.wv', 'undo/src/main.wv', 'volt.json']);
  assert.deepEqual(loadProject(dir), loadProject(a));

  openProject(zipOf({ name: 'volt.json', data: readFileSync(join(a, 'volt.json')) }), dir);
  assert.deepEqual(tree(dir), ['picture.png', 'volt.json']);
});

// --- hostile and untidy files, and a failing file system ---

const deep = (parts) => `src/${'a/'.repeat(parts - 2)}f`;

test('very long or very deep names are refused at once', () => {
  openProject(zipWith(deep(10)), fresh());
  openProject(zipWith(`src/${'a'.repeat(196)}`), fresh());
  for (const name of [deep(11), `src/${'a'.repeat(197)}`, deep(1002), `src/${'a/'.repeat(32000)}f`]) {
    for (const file of [
      zipWith(name),
      zipOf({ name: 'a.volt', data: writeZip([voltEntry(), entry(name)]) }),
      zipOf({ ...voltEntry(), name: 'w/volt.json' }, entry(`w/${name}`)),
    ]) {
      const dir = fresh();
      const started = Date.now();
      assert.throws(() => openProject(file, dir), (e) => refused.test(e.message) && e.message.length < 200);
      assert.ok(Date.now() - started < 1000);
      assert.deepEqual(readdirSync(dir), []);
    }
  }
  const dir = project();
  mkdirSync(join(dir, 'src', ...'abcdefghi'), { recursive: true });
  writeFileSync(join(dir, 'src', ...'abcdefghi', 'f'), '');
  assert.throws(() => saveProject(dir), /cannot be saved: .*too deep/);
});

test('names Windows cannot write are refused, opening and saving', (t) => {
  for (const mark of '<>"|?*') {
    const name = `src/a${mark}b`;
    assert.throws(() => openProject(zipWith(name), fresh()), /not a Wildvolt project: .*unsafe file name/, name);
    // Windows cannot make such a file, so the save side is shown the name by a stand-in listing.
    const dir = project();
    const real = fs.readdirSync, realStat = fs.lstatSync;
    t.mock.method(fs, 'readdirSync', (path, ...rest) =>
      (path === join(dir, 'src') ? [`a${mark}b`] : real(path, ...rest)));
    t.mock.method(fs, 'lstatSync', (path, ...rest) =>
      realStat(path.endsWith(`a${mark}b`) ? join(dir, 'volt.json') : path, ...rest));
    t.mock.method(fs, 'readFileSync', ((read) => (path, ...rest) =>
      read(String(path).endsWith(`a${mark}b`) ? join(dir, 'volt.json') : path, ...rest))(fs.readFileSync));
    syncBuiltinESMExports();
    try {
      assert.throws(() => saveProject(dir), /cannot be saved: it holds an unsafe file name/, name);
    } finally {
      t.mock.restoreAll();
      syncBuiltinESMExports();
    }
  }
});

test('a replacement stopped partway leaves the old project whole', () => {
  const a = project();
  const [file] = saveProject(a);
  const dir = fresh();
  openProject(file, dir);
  writeFileSync(join(dir, 'src', 'main.wv'), 'newer work');
  writeFileSync(join(dir, 'undo', 'src', 'main.wv'), 'newer undo');
  writeProject(dir, { ...loadProject(dir), version: 7 });
  logCall(dir, { cmd: 'write', ms: 1, inChars: 1, outChars: 1 });
  const snapshot = () => tree(dir).map((name) => [name, readFileSync(join(dir, name), 'utf8')]);
  const before = snapshot();
  for (const failAt of ['volt.json', 'src', 'undo', 'log.jsonl']) {
    assert.throws(() => openProject(file, dir, { failAt }), /stopped at/);
    assert.deepEqual(snapshot(), before, failAt);
    assert.deepEqual(readdirSync(dir).sort(), ['log.jsonl', 'src', 'undo', 'volt.json']);
  }
  assert.deepEqual(openProject(file, dir), loadProject(a));
  assert.deepEqual(readdirSync(dir).sort(), ['log.jsonl', 'src', 'undo', 'volt.json']);

  const empty = fresh();
  assert.throws(() => openProject(file, empty, { failAt: 'log.jsonl' }));
  assert.deepEqual(readdirSync(empty), []);
});

/** Runs `work` while one fs function fails the way the system would. */
function failing(t, method, code, work) {
  t.mock.method(fs, method, () => {
    throw Object.assign(new Error(`${code}: ${method} 'x.tmp'`), { code, syscall: method });
  });
  syncBuiltinESMExports();
  try {
    work();
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
}

const plain = (says) => (error) => {
  assert.match(error.message, says);
  assert.doesNotMatch(error.message, /\n|\bE[A-Z]{3,}\b|\.tmp|\.opening-/);
  return true;
};

test('a full disk or a locked file gives one plain line', (t) => {
  const dir = project();
  const [file] = saveProject(dir);
  const target = fresh();
  openProject(file, target);
  failing(t, 'writeFileSync', 'ENOSPC', () => {
    assert.throws(() => saveProject(dir), plain(/disk is full/));
    assert.throws(() => writeProject(dir, loadProject(dir)), plain(/disk is full/));
    assert.throws(() => openProject(file, target), plain(/disk is full/));
  });
  failing(t, 'renameSync', 'EPERM', () => {
    assert.throws(() => openProject(file, fresh()), plain(/locked/));
    assert.throws(() => saveProject(dir), plain(/locked/));
  });
  failing(t, 'readFileSync', 'EBUSY', () => {
    assert.throws(() => openProject(file, fresh()), plain(/locked/));
    assert.throws(() => loadProject(dir), plain(/locked/));
    assert.throws(() => report(dir), plain(/locked/));
  });
  failing(t, 'appendFileSync', 'EACCES', () =>
    assert.throws(() => logCall(dir, { cmd: 'x', ms: 1, inChars: 1, outChars: 1 }), plain(/locked/)));
  assert.deepEqual(loadProject(target), loadProject(dir));
});

test('a missing input file is named plainly', () => {
  const missing = join(tmp, 'no-such-file');
  assert.throws(() => openProject(missing, fresh()), plain(/Could not read .*no-such-file: .*not there\. Check/));
  assert.throws(() => openProject(fresh(), fresh()), plain(/it is a folder/));
});

test('a file where the folder should be is named plainly', () => {
  const [file] = saveProject(project());
  const dir = fileOf(B('keep me'));
  assert.throws(() => openProject(file, dir), plain(/is a file, not a folder\. Choose/));
  assert.throws(() => newProject(dir, 'x'), plain(/is a file, not a folder/));
  assert.throws(() => openProject(file, join(dir, 'game')), plain(/Could not open the project into/));
  assert.throws(() => saveProject(dir), plain(/no volt\.json/));
  assert.equal(readFileSync(dir, 'utf8'), 'keep me');
});

test('a file over 25 MB is refused without being read', (t) => {
  const huge = fileOf(B(''));
  truncateSync(huge, 25 * 1024 * 1024 + 1);
  failing(t, 'readFileSync', 'EBUSY', () =>
    assert.throws(() => openProject(huge, fresh()), /not a Wildvolt project: it is larger than 25 MB/));
});

const junk = ['__MACOSX/._volt.json', '__MACOSX/src/._main.wv', '.DS_Store', 'src/.DS_Store', 'src/Thumbs.db',
  'undo/desktop.ini'];

test('files that systems add are ignored when opening', () => {
  const inner = writeZip([voltEntry(), entry('src/main.wv')]);
  const extra = junk.map((name) => entry(name));
  for (const file of [
    zipOf(voltEntry(), entry('src/main.wv'), entry('__MACOSX/', ''), ...extra),
    zipOf({ ...voltEntry(), name: 'game/volt.json' }, entry('game/src/main.wv'), entry('game/.DS_Store'),
      entry('game/__MACOSX/a'), ...extra),
    zipOf({ name: 'lighthouse.volt', data: inner }, ...extra),
  ]) {
    const dir = fresh();
    assert.deepEqual(openProject(file, dir), volt);
    assert.deepEqual(tree(dir), ['src/main.wv', 'volt.json']);
  }
});

test('files that systems add are not saved and do not block opening', () => {
  const dir = project();
  for (const name of ['src/.DS_Store', 'src/Thumbs.db', 'undo/desktop.ini']) writeFileSync(join(dir, name), 'x');
  mkdirSync(join(dir, 'src', '__MACOSX'));
  writeFileSync(join(dir, 'src', '__MACOSX', 'a'), 'x');
  const [file] = saveProject(dir);
  assert.deepEqual([...readZip(readFileSync(file)).keys()],
    ['volt.json', 'log.jsonl', 'src/main.wv', 'undo/src/main.wv']);
  const target = fresh();
  mkdirSync(join(target, 'src'));
  writeFileSync(join(target, 'src', '.DS_Store'), 'x');
  openProject(file, target);
});

test('files that systems add still count and must still be safe', () => {
  const many = Array.from({ length: 500 }, () => 0).map((_, i) => entry(`__MACOSX/${i}`, ''));
  assert.throws(() => openProject(zipOf(voltEntry(), ...many), fresh()), /500/);
  const big = { name: '.DS_Store', data: Buffer.alloc(21 * 1024 * 1024) };
  assert.throws(() => openProject(zipOf(voltEntry(), big), fresh()), /20 MB/);
  for (const name of ['__MACOSX/../evil', '../.DS_Store']) {
    assert.throws(() => openProject(zipWith(name), fresh()), /unsafe file name/);
  }
  const dir = project();
  writeFileSync(join(dir, 'src', '.DS_Store'), Buffer.alloc(21 * 1024 * 1024));
  assert.throws(() => saveProject(dir), /20 MB/);
});

test('a title from someone else is cleaned, and the other fields are checked', () => {
  const dir = fresh();
  const opened = openProject(zipOf(voltEntry({ name: `\u202e Light\u0000house${'!'.repeat(60)}` })), dir);
  assert.equal(opened.name, `Lighthouse${'!'.repeat(20)}`);
  assert.deepEqual(loadProject(dir), opened);
  for (const change of [
    { name: 'x'.repeat(1001) }, { name: 7 }, { version: 1.5 }, { version: 2_000_000 }, { secret: 'a\nb' },
    { secret: 'a'.repeat(21) }, { secret: 7 }, { finished: 'yes' }, { notes: 'x' }, { notes: [7] },
    { notes: ['x'.repeat(2001)] }, { notes: Array(201).fill('') },
  ]) assert.throws(() => openProject(zipOf(voltEntry(change)), fresh()), refused, JSON.stringify(change));

  for (const name of [`a${'\u0301'.repeat(2000)}`, `ab${'\u0301'.repeat(600)}`, ' \u0301 x', '👨‍👩‍👧'.repeat(40)]) {
    const made = join(fresh(), 'game');
    const fromNew = newProject(made, name);
    const [file] = saveProject(made);
    assert.deepEqual(loadProject(made), fromNew);
    assert.deepEqual(openProject(file, fresh()), fromNew);
  }
});

// --- session log ---

const minute = 60_000;
const call = (dir, cmd, endMinute, ms = 0, inChars = 0, outChars = 0) =>
  logCall(dir, { cmd, ms, inChars, outChars, now: endMinute * minute });

test('the report adds up calls, time and estimated tokens', () => {
  const dir = fresh();
  call(dir, 'new', 1, minute, 400, 800);
  call(dir, 'write', 4, 1000, 4000, 100);
  call(dir, 'write', 10, 500, 2, 1);
  const r = report(dir);
  assert.equal(r.calls, 3);
  assert.equal(r.minutes, 10); // first call started at minute 0
  assert.equal(r.inTokens, 1101);
  assert.equal(r.outTokens, 225);
  assert.equal(r.sessions, 1);
  assert.match(r.note, /estimate/);
  assert.deepEqual(r.perCommand, { new: { calls: 1, ms: minute }, write: { calls: 2, ms: 1500 } });
});

test('a call is stored with the current time', () => {
  const dir = fresh();
  const before = Date.now();
  logCall(dir, { cmd: 'new', ms: 1, inChars: 1, outChars: 1 });
  const { at } = JSON.parse(readFileSync(join(dir, 'log.jsonl'), 'utf8'));
  assert.ok(at >= before && at <= Date.now());
});

test('a gap of 30 minutes starts a new session and is not counted', () => {
  const dir = fresh();
  call(dir, 'new', 0);
  call(dir, 'write', 29);
  assert.equal(report(dir).sessions, 1);
  call(dir, 'write', 59);
  call(dir, 'play', 64);
  const r = report(dir);
  assert.equal(r.sessions, 2);
  assert.equal(r.minutes, 29 + 5);
});

test('opening in a new chat keeps the log and counts a new session', () => {
  const a = project();
  const [file] = saveProject(a);
  const reopened = fresh();
  openProject(file, reopened);
  logCall(reopened, { cmd: 'open', ms: 3, inChars: 10, outChars: 10 });
  assert.equal(report(reopened).calls, 2);
  assert.equal(report(reopened).sessions, 2);
});

test('an open that is the first call is the first session', () => {
  const dir = fresh();
  call(dir, 'open', 0);
  assert.equal(report(dir).sessions, 1);
});

test('damaged log lines are ignored, and the next call still counts', () => {
  const dir = fresh();
  call(dir, 'new', 0);
  writeFileSync(join(dir, 'log.jsonl'), readFileSync(join(dir, 'log.jsonl'), 'utf8') + 'null\n{"at":12,"cm');
  assert.equal(report(dir).calls, 1);
  call(dir, 'write', 1);
  assert.equal(report(dir).calls, 2);
});

test('an empty log reports nothing', () => {
  const r = report(fresh());
  assert.deepEqual([r.calls, r.minutes, r.inTokens, r.outTokens, r.sessions, r.perCommand], [0, 0, 0, 0, 0, {}]);
});

test('only a successful open starts a session, and a line that does not say counts as successful', () => {
  const dir = fresh();
  const call = (cmd, minute, more) => logCall(dir, { cmd, ms: 0, inChars: 4, outChars: 4, now: minute * 60_000, ...more });
  call('write', 0);
  call('open', 1, { ok: false });
  assert.equal(report(dir).sessions, 1);
  call('open', 2);
  assert.equal(report(dir).sessions, 2);
  appendFileSync(join(dir, 'log.jsonl'), `${JSON.stringify({ at: 180_000, cmd: 'open', ms: 0, inChars: 4, outChars: 4 })}\n`);
  assert.equal(report(dir).sessions, 3);
});

test('a folder without permission or a locked file suggests another folder', () => {
  const real = fs.mkdirSync;
  fs.mkdirSync = () => { throw Object.assign(new Error('no'), { code: 'EACCES', syscall: 'mkdir' }); };
  syncBuiltinESMExports();
  try {
    assert.throws(() => newProject(join(tmp, 'no-permission'), 'x'), /locked.*cannot be written to.*another folder/);
  } finally {
    fs.mkdirSync = real;
    syncBuiltinESMExports();
  }
});
