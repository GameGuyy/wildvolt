// A game of 20 races with rewards on a computer that is ten times slower than this one, as an AI app may have. The goals take
// many test races, so they are chosen once, in as many commands as it takes, and `write` does not wait for them.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { files } from './sample.mjs';

const KIT = fileURLToPath(new URL('../../../dist/wildvolt.mjs', import.meta.url));
const cwd = mkdtempSync(join(tmpdir(), 'wildvolt large '));
after(() => rmSync(cwd, { recursive: true, force: true }));
const slow = join(cwd, 'slow.mjs');
writeFileSync(slow, 'const now = Date.now.bind(Date); const start = now();\nDate.now = () => start + (now() - start) * 10;\n');

function kit(args, ...flags) {
  const start = Date.now();
  const { stdout, stderr, status } = spawnSync(process.execPath, [...flags, KIT, ...args], { cwd, encoding: 'utf8' });
  assert.deepEqual([status, stderr], [0, ''], stdout);
  return { out: stdout, ms: Date.now() - start };
}
const slowly = (...args) => kit(args, '--import', pathToFileURL(slow).href);

const TRACKS = ['Harbour Run', 'Salt Road', 'Pinewhite Pass', 'Glass Mile'];
const races = Array.from({ length: 20 }, (_, i) => (
  `race "Run ${i + 1}" { track: "${TRACKS[i % 4]}", laps: ${i % 4 === 3 || !i ? 1 : 1 + (i % 3)}, rivals: ${4 + (i % 4)}, level: ${(0.2 + i * 0.035).toFixed(2)} }`
)).join('\n');
const KEPT = join(cwd, 'game', 'play', 'worked-out.json');

test('a large game is finished on a slow computer, and nothing is paid twice', () => {
  kit(['new', 'Long Way', '--kind', 'racing']);
  for (const { name, text } of [...files.filter(({ name: one }) => one !== 'races.wv'), { name: 'races.wv', text: `${races}\nrewards { on: yes, coins: normal }\n` }]) {
    writeFileSync(join(cwd, name), text);
    const { ms, out } = kit(['write', name]);
    assert.match(out, name === 'races.wv' ? /fits together: .*20 races/ : /^OK/);
    assert.ok(ms < 3000, `write ${name} took ${ms} ms`);
  }
  assert.ok(!existsSync(KEPT), 'write chooses no goals');

  const first = slowly('play').out;
  const far = /Not finished yet: the kit is still working out goals for (\d+) of 20 races, (\d+) test games so far\. What is done is kept\.\nGo on with the rest by running the same command again: .* play\n$/;
  assert.match(first, far);
  assert.ok(Number(first.match(far)[2]) > 0);
  let calls = 1;
  let last = first;
  for (; calls < 12 && !/PLAYTEST of/.test(last); calls++) {
    const before = last;
    last = slowly('play').out;
    assert.notEqual(last, before, 'an AI must see that it goes on');
  }
  assert.match(last, /PLAYTEST of/, `not done after ${calls} calls`);
  if (process.env.TELL) console.log(`${calls} calls`);

  const kept = readFileSync(KEPT, 'utf8');
  const again = kit(['play']);
  assert.match(again.out, /PLAYTEST of/);
  assert.equal(readFileSync(KEPT, 'utf8'), kept);
  writeFileSync(join(cwd, 'races.wv'), `${races}\nrewards { on: yes, coins: few }\n`);
  assert.ok(kit(['write', 'races.wv']).ms < 3000);
});
