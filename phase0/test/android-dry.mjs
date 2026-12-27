// Runs android.mjs as it is, against a stand-in adb and the installed Chrome. It shows that the script's
// own steps and cleaning up work. It shows nothing about Android.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const SCRIPT = fileURLToPath(new URL('android.mjs', import.meta.url));
const FAKE = fileURLToPath(new URL('fake-adb.cjs', import.meta.url));
const OLD = 'wildvolt-android-test-old.html';

let root;
let port;
let context;

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port: free } = server.address();
  server.close();
  return free;
}

const tabs = async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json())
  .filter((tab) => tab.type === 'page').map((tab) => tab.url).sort();

before(async () => {
  root = await mkdtemp(join(tmpdir(), 'wildvolt android '));
  await mkdir(join(root, 'bin'));
  await copyFile(process.execPath, join(root, 'bin', process.platform === 'win32' ? 'adb.exe' : 'adb'));
  port = await freePort();
  context = await chromium.launchPersistentContext(join(root, 'chrome'), {
    channel: 'chrome', headless: true, hasTouch: true, viewport: null,
    args: [`--remote-debugging-port=${port}`, '--enable-unsafe-swiftshader', '--window-size=390,844', '--force-device-scale-factor=2'],
  });
  // A tab of the person's own, which must still be there afterwards.
  await context.pages()[0].goto('data:text/html,<title>Mine</title>');
});

after(async () => {
  await context?.close();
  await rm(root, { recursive: true, force: true, maxRetries: 5 });
});

/** One run of android.mjs on a fresh fake phone. */
async function dryRun(t, mode, meanwhile) {
  const folder = join(root, mode);
  await mkdir(join(folder, 'Download'), { recursive: true });
  await mkdir(join(folder, 'pictures'));
  await writeFile(join(folder, 'Download', OLD), 'from an earlier run');
  const env = {
    ...process.env,
    NODE_OPTIONS: `--require "${FAKE.replaceAll('\\', '/')}"`,
    FAKE_PHONE: folder,
    FAKE_PORT: String(port),
    FAKE_MODE: mode,
    WILDVOLT_BOARD_WAIT_MS: '8000',
    WILDVOLT_PICTURES: join(folder, 'pictures'),
  };
  const pathName = Object.keys(env).find((name) => name.toUpperCase() === 'PATH');
  env[pathName] = `${join(root, 'bin')}${delimiter}${env[pathName]}`;
  delete env.NODE_TEST_CONTEXT; // so that it reports to us, not to the runner of this file
  const before = await tabs();
  const child = spawn(process.execPath, [SCRIPT], { env });
  t.after(() => child.kill());
  let out = '';
  child.stdout.on('data', (data) => { out += data; });
  child.stderr.on('data', (data) => { out += data; });
  const closed = once(child, 'close');
  await meanwhile?.(folder, child);
  const deadline = setTimeout(() => child.kill(), 180_000);
  const [status, signal] = await closed;
  clearTimeout(deadline);
  const calls = (await readFile(join(folder, 'calls.log'), 'utf8')).split('\n');
  assert.equal(signal, null, `the script did not exit by itself:\n${out}`);
  assert.deepEqual(await readdir(join(folder, 'Download')), [OLD], out);
  assert.deepEqual(await tabs(), before, out);
  assert.ok(calls.some((line) => line.startsWith('forward --remove')), out);
  assert.doesNotMatch(out, /Could not clean up/);
  return { out, status, calls };
}

/** What the test page left in storage, looked at from the same place. */
async function stored(address) {
  const page = await context.newPage();
  await page.route('**/*', (route) => route.fulfill({ contentType: 'text/html', body: '<title>look</title>' }));
  await page.goto(address);
  const keys = await page.evaluate(() => Object.keys(localStorage));
  await page.close();
  return keys;
}

test('a plain run keeps the save across reopening and removes only its own things', async (t) => {
  const { out, status, calls } = await dryRun(t, 'plain');
  assert.equal(status, 0, out);
  assert.match(out, /Opened by: a content:\/\/ view intent/);
  assert.match(out, /board KEPT/);
  assert.match(out, /Result line: PK0 v1 /);
  assert.equal(calls.filter((line) => line.startsWith('reverse')).length, 0);
});

test('after two error pages the page is served, reopened from the same place, and cleared away', async (t) => {
  const { out, status, calls } = await dryRun(t, 'http');
  assert.equal(status, 0, out);
  assert.match(out, /Did not work: a content:\/\/ view intent/);
  assert.match(out, /Did not work: a file:\/\/ view intent/);
  assert.match(out, /opens 1 -> 2, saves=kept, board KEPT/);
  const reverse = calls.filter((line) => /^reverse tcp/.test(line));
  assert.equal(reverse.length, 1, 'one mapping');
  const served = [...new Set(calls.join('\n').match(/http:\/\/127\.0\.0\.1:\d+\/\S+\.html/g))];
  assert.equal(served.length, 1, 'one server');
  assert.deepEqual(calls.filter((line) => line.startsWith('reverse --remove')), [`reverse --remove ${reverse[0].split(' ')[1]}`]);
  assert.deepEqual(await stored(served[0]), []);
});

test('interrupted halfway, it still removes what it made', async (t) => {
  const { out, status } = await dryRun(t, 'interrupt', async (folder, child) => {
    const log = join(folder, 'calls.log');
    // Right after the piece is dragged.
    while (child.exitCode === null && !(await readFile(log, 'utf8').catch(() => '')).includes('input swipe')) {
      await new Promise((done) => setTimeout(done, 100));
    }
    await writeFile(join(folder, 'interrupt'), '');
  });
  assert.equal(status, 1, out);
  assert.match(out, /Interrupted|aborted/i);
  assert.doesNotMatch(out, /Result line:/);
  assert.deepEqual((await stored(pathToFileURL(join(root, 'look.html')).href)).filter((k) => k.startsWith('pk0.test-android')), []);
});
