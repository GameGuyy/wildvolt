// A build, and trying the program that it made, must leave the source as it was: nothing changed and nothing added.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ENGINE = fileURLToPath(new URL('../../', import.meta.url));
const MADE = ['node_modules', 'dist'];
const tmp = mkdtempSync(join(tmpdir(), 'wildvolt-build-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

/** Each file under `folder`, but not what Git leaves out on purpose, with a print of its bytes. */
function filesOf(folder, from = folder) {
  return Object.assign({}, ...readdirSync(folder, { withFileTypes: true }).filter(({ name }) => !MADE.includes(name)).map((one) => {
    const path = join(folder, one.name);
    return one.isDirectory() ? filesOf(path, from) : { [relative(from, path)]: createHash('sha1').update(readFileSync(path)).digest('hex') };
  }));
}

for (const [ends, sign] of [['of Windows', '\r\n'], ['of other systems', '\n']]) {
  test(`a build leaves a clean tree, with the line ends ${ends}`, (t) => {
    const root = mkdtempSync(join(tmp, 'copy-'));
    const engine = join(root, 'engine');
    cpSync(ENGINE, engine, { recursive: true, filter: (path) => !MADE.includes(basename(path)) });
    cpSync(join(ENGINE, '..', 'LICENSE'), join(root, 'LICENSE'));
    const packages = join(engine, 'node_modules');
    symlinkSync(join(ENGINE, 'node_modules'), packages, 'junction');
    // Only the link goes, before anything clears the copy.
    t.after(() => unlinkSync(packages));
    const licences = join(engine, 'letters', 'LICENSES.txt');
    writeFileSync(licences, readFileSync(licences, 'utf8').replace(/\r?\n/g, sign));
    const before = filesOf(root);
    execFileSync(process.execPath, ['build.mjs', '--kit'], { cwd: engine, stdio: 'pipe' });
    for (const cwd of [engine, root]) execFileSync(process.execPath, [join(engine, 'dist', 'wildvolt.mjs'), 'doctor'], { cwd, stdio: 'pipe' });
    assert.deepEqual(filesOf(root), before);
  });
}
