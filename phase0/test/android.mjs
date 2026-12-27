// Opens a web file in Chrome on an Android phone or emulator and plays it with real touches.
// A connected phone is used if there is one, otherwise the emulator, which is closed again
// if it was started here. Frame rates are only reported: an emulator's say nothing about a phone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { buildWebFile } from '../kit/lib/pack.mjs';

const AVD = 'Medium_Phone_API_36.0';
const CHROME = 'com.android.chrome';
// Every file the test puts on the phone starts like this, followed by a code made new each run.
const STEM = 'wildvolt-android-test';
const DOWNLOAD = '/sdcard/Download/';
// Shortened, and pictures sent elsewhere, only by the dry run in android-dry.mjs.
const BOARD_WAIT_MS = Number(process.env.WILDVOLT_BOARD_WAIT_MS) || 45_000;
const LINE = /^PK0 v1 fps=\d+ p95=\d+ art=\d+\.\ds sound=\d+\.\ds saves=(kept|new|blocked) opens=\d+ gl=(ok|no) wasm=(ok|no) audio=(ok|no)$/;
const dist = new URL('../dist/', import.meta.url);
const inDist = (name) => fileURLToPath(new URL(name, dist));
const inPictures = (name) => (process.env.WILDVOLT_PICTURES ? join(process.env.WILDVOLT_PICTURES, name) : inDist(name));
const run = promisify(execFile);

// ---- Ctrl+C: stop what is being done, then clean up as usual ----

const halt = new AbortController();
let cleaning = false; // cleaning up is never cut short
const stopSignal = () => (cleaning ? undefined : halt.signal);
const pause = (ms) => sleep(ms, null, { signal: stopSignal() });

function catchInterrupts() {
  for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
    process.removeAllListeners(name); // the test runner's own would exit before the cleaning up
    process.on(name, () => halt.abort(new Error('Interrupted.')));
  }
}

// ---- Finding the Android tools ----

const sdkFolders = () => [
  process.env.ANDROID_HOME,
  process.env.ANDROID_SDK_ROOT,
  process.platform === 'win32' ? process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Android', 'Sdk')
    : join(homedir(), ...(process.platform === 'darwin' ? ['Library', 'Android', 'sdk'] : ['Android', 'Sdk'])),
].filter(Boolean);

function findTool(name, folder) {
  const file = process.platform === 'win32' ? `${name}.exe` : name;
  const onPath = folder === 'platform-tools' ? (process.env.PATH ?? '').split(delimiter).filter(Boolean) : [];
  return [...onPath, ...sdkFolders().map((sdk) => join(sdk, folder))]
    .map((place) => join(place, file)).find((path) => existsSync(path));
}

/** Runs adb against one device. The serial goes in the environment, so it is never printed. */
function adbFor(adb, serial) {
  const env = serial ? { ...process.env, ANDROID_SERIAL: serial } : process.env;
  return async (args, options = {}) => (await run(adb, args, {
    env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60_000, signal: stopSignal(), ...options,
  })).stdout;
}

/** Keeps trying until `look` gives something. */
async function until(what, look, ms = 30_000) {
  const end = Date.now() + ms;
  for (;;) {
    stopSignal()?.throwIfAborted();
    const found = await look().catch(() => null);
    if (found) return found;
    if (Date.now() > end) throw new Error(`Gave up waiting for ${what}.`);
    await pause(500);
  }
}

// ---- A phone, or an emulator ----

/** `{ adb, phone, stop }`, or `{ skip }` with the reason. `stop` only closes what was started here. */
async function findDevice(t) {
  const adbPath = findTool('adb', 'platform-tools');
  if (!adbPath) return { skip: 'No Android tools found (adb). Nothing was tested on Android.' };
  const list = (await adbFor(adbPath)(['devices'])).split('\n').slice(1)
    .map((line) => line.trim().split(/\s+/)).filter(([serial]) => serial);
  const phones = list.filter(([serial]) => !serial.startsWith('emulator-'));
  const ready = phones.find(([, state]) => state === 'device');
  if (ready) return { adb: adbFor(adbPath, ready[0]), phone: true, stop: async () => {} };
  if (phones.length) t.diagnostic('A phone is plugged in but not ready. Unlock it and allow USB debugging to use it.');

  for (const [serial, state] of list) {
    if (!serial.startsWith('emulator-') || state !== 'device') continue;
    const adb = adbFor(adbPath, serial);
    if ((await adb(['emu', 'avd', 'name']).catch(() => '')).split(/\r?\n/)[0] === AVD) {
      t.diagnostic(`Using the ${AVD} emulator that is already running. It is left running.`);
      return { adb, phone: false, stop: async () => {} };
    }
  }

  const emulator = findTool('emulator', 'emulator');
  if (!emulator || !spawnSync(emulator, ['-list-avds'], { encoding: 'utf8' }).stdout?.split(/\r?\n/).includes(AVD)) {
    return { skip: `No phone is connected and there is no ${AVD} emulator. Nothing was tested on Android.` };
  }
  const accel = spawnSync(emulator, ['-accel-check'], { encoding: 'utf8' });
  if (accel.status !== 0) {
    const why = accel.stdout.split(/\r?\n/).find((line) => /[a-z]{3,} [a-z]/i.test(line)) ?? 'no reason given';
    return { skip: `No phone is connected, and the emulator cannot run here: ${why.trim()}. Nothing was tested on Android.` };
  }

  const taken = new Set(list.map(([serial]) => serial));
  let port = 5580;
  while (taken.has(`emulator-${port}`)) port += 2;
  t.diagnostic(`Starting the ${AVD} emulator. It is closed again at the end.`);
  // Read-only and no snapshot: nothing done in this run is kept.
  const child = spawn(emulator, ['-avd', AVD, '-port', String(port), '-read-only', '-no-snapshot-save', '-no-boot-anim'],
    { stdio: 'ignore' });
  const adb = adbFor(adbPath, `emulator-${port}`);
  const running = () => child.exitCode === null && child.signalCode === null;
  const kill = () => {
    if (!running()) return;
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
    else child.kill('SIGKILL');
  };
  process.once('exit', kill);
  const stop = async () => {
    cleaning = true;
    if (!running()) return;
    const gone = once(child, 'exit');
    await adb(['emu', 'kill']).catch(() => {});
    await Promise.race([gone, sleep(30_000, null, { ref: false })]);
    kill();
  };
  try {
    await until('the emulator to start', async () => {
      if (!running()) return 'gone';
      return (await adb(['shell', 'getprop', 'sys.boot_completed'])).trim() === '1';
    }, 300_000);
    if (!running()) throw new Error('The emulator closed while starting.');
    await adb(['shell', 'input', 'keyevent', 'KEYCODE_WAKEUP']);
    await adb(['shell', 'wm', 'dismiss-keyguard']);
    await pause(5000); // the home screen is still settling
  } catch (error) {
    await stop();
    throw error;
  }
  return { adb, phone: false, stop };
}

// ---- Reading Android screens ----

/** Every labelled thing on the screen, with the middle of it. */
async function screenItems(adb) {
  const xml = await adb(['exec-out', 'uiautomator', 'dump', '/dev/tty']);
  return [...xml.matchAll(/<node [^>]*>/g)].map(([node]) => {
    const value = (name) => node.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? '';
    const [left, top, right, bottom] = value('bounds').match(/\d+/g)?.map(Number) ?? [];
    return { labels: [value('text'), value('content-desc')], x: (left + right) / 2, y: (top + bottom) / 2 };
  });
}

async function tapLabel(adb, wanted) {
  const item = (await screenItems(adb)).find((i) => i.labels.some((label) => wanted.test(label)));
  if (item) await adb(['shell', 'input', 'tap', String(Math.round(item.x)), String(Math.round(item.y))]);
  return Boolean(item);
}

/** Chrome's first-run screens. Only ever called on an emulator, where nothing is kept. */
async function passFirstRun(adb) {
  for (let i = 0; i < 4; i++) {
    const tapped = await tapLabel(adb, /^(Use without an account|Accept & continue|No,? thanks|Got it|Continue)$/i).catch(() => false);
    if (!tapped) return;
    await pause(2000);
  }
}

// ---- The page, through Chrome's debugging port ----

async function allTabs(port) {
  const all = await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(5000) })).json();
  return all.filter((tab) => tab.type === 'page');
}

/** Only tabs with our title are ever looked into. */
const ourTabs = async (port, title) => (await allTabs(port)).filter((tab) => tab.title === title);

async function attach(tab) {
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await once(socket, 'open');
  const waiting = new Map();
  let id = 0;
  socket.addEventListener('message', ({ data }) => {
    const reply = JSON.parse(data);
    const to = waiting.get(reply.id);
    waiting.delete(reply.id);
    to?.(reply);
  });
  const send = (method, params = {}) => new Promise((done, failed) => {
    const number = ++id;
    const timer = setTimeout(() => failed(new Error(`Chrome did not answer ${method}.`)), 30_000);
    waiting.set(number, (reply) => {
      clearTimeout(timer);
      if (reply.error) failed(new Error(reply.error.message));
      else done(reply.result);
    });
    socket.send(JSON.stringify({ id: number, method, params }));
  });
  const evaluate = async (expression) => {
    stopSignal()?.throwIfAborted();
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  return { send, evaluate, close: () => socket.close() };
}

// ---- Ways of opening the file, most like a person first ----

async function viaFilesApp({ adb, file }) {
  await adb(['shell', 'am', 'start', '-a', 'android.intent.action.VIEW_DOWNLOADS']);
  await pause(3000);
  await until('the file in the Files app', () => tapLabel(adb, new RegExp(`^${file.replaceAll('.', '\\.')}$`)), 15_000);
  await pause(2000);
  // Android may ask which app should open it. "Just once" sets no default.
  if (await tapLabel(adb, /^Chrome$/)) {
    await pause(1000);
    await tapLabel(adb, /^Just once$/i);
  }
}

/** Asks Chrome to show an address, and remembers it so that its tab can be closed later. */
async function view(device, address, ...more) {
  device.addresses.add(address);
  await device.adb(['shell', 'am', 'start', '-a', 'android.intent.action.VIEW',
    '-d', address, '-t', 'text/html', ...more, '-p', CHROME]);
}

async function viaContent(device) {
  const found = await device.adb(['shell', `content query --uri content://media/external/file --projection _id --where "_data='/storage/emulated/0/Download/${device.file}'"`]);
  const row = found.match(/_id=(\d+)/)?.[1];
  if (!row) throw new Error('Android has not listed the file.');
  await view(device, `content://media/external/file/${row}`, '--grant-read-uri-permission');
}

const viaFile = (device) => view(device, `file://${DOWNLOAD}${device.file}`);

// Called again to reopen: the same server and port, or the page would be on a new origin with no save.
async function viaHttp(device) {
  if (!device.server) {
    const page = await readFile(inDist(`android/${device.file}`));
    device.server = createServer((request, response) => {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(page);
    });
    device.server.listen(0, '127.0.0.1');
    await once(device.server, 'listening');
  }
  const { port } = device.server.address();
  if (!device.reversed) {
    await device.adb(['reverse', `tcp:${port}`, `tcp:${port}`]);
    device.reversed = port;
  }
  await view(device, `http://127.0.0.1:${port}/${device.file}`);
}

const ROUTES = [
  { name: 'tapping it in the Files app', go: viaFilesApp, emulatorOnly: true },
  { name: 'a content:// view intent to Chrome', go: viaContent },
  { name: 'a file:// view intent to Chrome', go: viaFile },
  { name: 'a page served over http from this computer (opening from Downloads NOT shown to work)', go: viaHttp },
];

/** Opens the file and waits until the board can be played. */
async function openWith(route, device, port, title) {
  await route.go(device);
  if (!device.phone) await passFirstRun(device.adb);
  return until('the board', async () => {
    for (const tab of await ourTabs(port, title)) {
      const page = await attach(tab);
      let ready = false;
      try {
        ready = await page.evaluate('Boolean(window.pk0?.ready)');
      } finally {
        if (!ready) page.close();
      }
      if (ready) return { ...page, id: tab.id };
    }
    return null;
  }, BOARD_WAIT_MS);
}

/** The names of this test's files in Download. */
const downloads = async (adb) => (await adb(['shell', 'ls', '-1', DOWNLOAD]))
  .split('\n').map((name) => name.trim()).filter((name) => name.startsWith(STEM));

/**
 * Removes what this run made, and only that. Returns what could not be removed.
 * `made` holds what is known to have been made: the port, the tabs and files seen beforehand, and so on.
 */
async function tidy(device, made) {
  cleaning = true;
  const { adb } = device;
  const { port, title, gameId, route, tabsBefore, filesBefore } = made;
  let { page } = made;
  const left = [];
  const attempt = async (what, work) => {
    try {
      await work();
    } catch {
      left.push(what);
    }
  };

  // The saved progress first: only a page from the same place can remove it.
  if (made.saved) {
    await attempt(`the entry pk0.${gameId} in Chrome's site storage`, async () => {
      if (!page) {
        const [tab] = await ourTabs(port, title);
        if (tab) page = await attach(tab);
        else if (!halt.signal.aborted) page = await openWith(route, device, port, title);
      }
      await page.evaluate(`localStorage.removeItem('pk0.${gameId}')`);
    });
  }
  page?.close();

  if (port) {
    await attempt('test tabs in Chrome', async () => {
      let unknown = 0;
      for (const tab of await allTabs(port)) {
        if (tabsBefore?.has(tab.id)) continue;
        const ours = tab.title === title || tab.url.includes(device.file.replace('.html', '')) || device.addresses.has(tab.url);
        if (ours) await fetch(`http://127.0.0.1:${port}/json/close/${tab.id}`, { signal: AbortSignal.timeout(5000) });
        else if (tabsBefore) unknown++;
      }
      if (unknown) left.push(`${unknown} new Chrome tab(s) that may or may not be the test's`);
    });
    await attempt('the adb port forward', () => adb(['forward', '--remove', `tcp:${port}`]));
  }
  if (device.reversed) await attempt('the adb reverse mapping', () => adb(['reverse', '--remove', `tcp:${device.reversed}`]));
  device.server?.close();
  device.server?.closeAllConnections();

  if (filesBefore) {
    await attempt(`new files named ${STEM}* in Download`, async () => {
      const added = async () => (await downloads(adb)).filter((name) => !filesBefore.includes(name));
      for (const name of await added()) {
        await adb(['shell', `rm -f '${DOWNLOAD}${name.replaceAll("'", "'\\''")}'`]);
      }
      const still = await added();
      if (still.length) left.push(`${still.join(', ')} in Download`);
    });
  }
  await rm(inDist(`android/${device.file}`), { force: true });
  return left;
}

// ---- Touching the page ----

const swipe = (adb, from, to, ms) => adb(['shell', 'input', 'swipe',
  ...[from.x, from.y, to.x, to.y, ms].map((n) => String(Math.round(n)))]);

/** Finds where the page sits on the screen by tapping twice on the empty board. */
async function measureScreen(adb, page) {
  const [wide, high] = (await adb(['shell', 'wm', 'size'])).match(/\d+x\d+(?![\s\S]*\d+x\d+)/)[0].split('x').map(Number);
  await page.evaluate("window.taps = []; addEventListener('pointerdown', (e) => taps.push([e.clientX, e.clientY]), true)");
  const points = [{ x: wide * 0.4, y: high * 0.4 }, { x: wide * 0.6, y: high * 0.5 }].map(
    ({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }));
  for (const point of points) await adb(['shell', 'input', 'tap', String(point.x), String(point.y)]);
  const [one, two] = await until('two taps to reach the page', () => page.evaluate('taps.length >= 2 && taps'), 15_000);
  const scale = (points[1].x - points[0].x) / (two[0] - one[0]);
  const left = points[0].x - one[0] * scale;
  const top = points[0].y - one[1] * scale;
  return { scale, left, top, at: ({ x, y }) => ({ x: left + x * scale, y: top + y * scale }) };
}

/** A screenshot cut down to the page, saved, and measured. */
async function picture(adb, page, screen, name) {
  const png = await adb(['exec-out', 'screencap', '-p'], { encoding: 'buffer' });
  const found = await page.evaluate(`(async () => {
    const image = new Image();
    image.src = 'data:image/png;base64,${png.toString('base64')}';
    await image.decode();
    const scale = ${screen.scale}, left = ${screen.left}, top = ${screen.top};
    const cut = (x, y, w, h) => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w);
      canvas.height = Math.round(h);
      canvas.getContext('2d').drawImage(image, x, y, w, h, 0, 0, canvas.width, canvas.height);
      return canvas;
    };
    const [l, t, r, b] = pk0.hooks.sceneBox();
    const data = cut(left + l * scale, top + t * scale, (r - l) * scale, (b - t) * scale);
    const pixels = data.getContext('2d').getImageData(0, 0, data.width, data.height).data;
    let lit = 0, gold = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const [red, green, blue] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      if (red * 0.3 + green * 0.59 + blue * 0.11 > 40) lit++;
      if (red > 150 && green > 90 && blue < 110 && red > blue + 90) gold++;
    }
    const count = pixels.length / 4;
    return { lit: lit / count, gold: gold / count,
      png: cut(left, top, innerWidth * scale, innerHeight * scale).toDataURL().split(',')[1] };
  })()`);
  await writeFile(inPictures(name), Buffer.from(found.png, 'base64'));
  return found;
}

// ---- The test ----

test('the web file plays in Chrome on Android', async (t) => {
  if (!globalThis.WebSocket) return t.skip('This test needs Node 22 or later.');
  catchInterrupts();
  const device = await findDevice(t);
  if (device.skip) return t.skip(device.skip);
  const { adb, phone } = device;
  const where = phone ? 'a real phone' : 'an emulator, not a phone';
  const note = (text) => t.diagnostic(text);
  t.after(device.stop);

  if (phone && /(mDreamingLockscreen|isKeyguardShowing)=true/.test(await adb(['shell', 'dumpsys', 'window']))) {
    return t.skip('The phone is locked. Unlock it and run this again. Nothing was tested on Android.');
  }
  const property = async (name) => (await adb(['shell', 'getprop', name])).trim();
  note(`Device: ${where}, ${await property('ro.product.model')}, Android ${await property('ro.build.version.release')}`);
  note(`Chrome: ${(await adb(['shell', 'dumpsys', 'package', CHROME])).match(/versionName=(\S+)/)?.[1] ?? 'not found'}`);

  const mark = Math.random().toString(36).slice(2, 8);
  const title = `Wildvolt check ${mark}`;
  const gameId = `test-android-${mark}`;
  Object.assign(device, { file: `${STEM}-${mark}.html`, addresses: new Set() });
  await mkdir(new URL('android/', dist), { recursive: true });
  await writeFile(inDist(`android/${device.file}`), buildWebFile({ title, gameId, version: 1 }));

  const made = { title, gameId };
  try {
    made.filesBefore = await downloads(adb);
    if (made.filesBefore.length) note(`Left alone, from before this run: ${made.filesBefore.join(', ')} in Download.`);
    await adb(['push', inDist(`android/${device.file}`), `${DOWNLOAD}${device.file}`]);
    const port = Number((await adb(['forward', 'tcp:0', 'localabstract:chrome_devtools_remote'])).trim());
    made.port = port;
    // Unknown if Chrome is not running yet; then only tabs that are plainly the test's get closed.
    made.tabsBefore = await allTabs(port).then((tabs) => new Set(tabs.map((tab) => tab.id)), () => null);

    for (const next of ROUTES.filter((r) => !(phone && r.emulatorOnly))) {
      try {
        made.page = await openWith(next, device, port, title);
        made.route = next;
        break;
      } catch (error) {
        halt.signal.throwIfAborted();
        note(`Did not work: ${next.name} (${error.message.split('\n')[0]})`);
        if (phone && next.go === viaFile) note('Chrome may be asking for permission on the phone. If it is, say no.');
      }
    }
    const { route } = made;
    assert.ok(route, 'The file could not be opened in Chrome by any route.');
    made.saved = true;
    let { page } = made;
    note(`Opened by: ${route.name}`);
    note(`Address kind: ${await page.evaluate('location.protocol')}`);
    await pause(2000);

    const screen = await measureScreen(adb, page);
    const first = await picture(adb, page, screen, 'android-open.png');
    note(`Picture: ${Math.round(first.lit * 100)}% of the board area is lit, ${(first.gold * 100).toFixed(1)}% is gold rim.`);
    assert.ok(first.lit > 0.15, 'The screen is black or nearly black where the board should be.');
    assert.ok(first.gold > 0.005, 'The gold rim of the board is not on the screen.');
    const opens = await page.evaluate('pk0.result().opens');

    const [from, to] = await page.evaluate('[pk0.hooks.slotPoint(0), pk0.hooks.dropPoint(0, 3, 3)]');
    await swipe(adb, screen.at(from), screen.at(to), 900);
    const cells = await until('the piece to land', () => page.evaluate('/[1-9]/.test(pk0.hooks.cells()) && pk0.hooks.cells()'), 10_000);
    assert.equal((await page.evaluate('pk0.hooks.tray()'))[0], -1);
    note('A piece dragged with a touch landed on the board.');
    await pause(1000);
    await picture(adb, page, screen, 'android-placed.png');

    // Close the tab. On an emulator, also close Chrome itself, a moment later as a person would.
    await pause(5000);
    page.close();
    made.page = null;
    await fetch(`http://127.0.0.1:${port}/json/close/${page.id}`);
    if (!phone) await adb(['shell', 'am', 'force-stop', CHROME]);
    await pause(2000);
    page = made.page = await openWith(route, device, port, title);
    const again = await page.evaluate('({ ...pk0.result(), cells: pk0.hooks.cells() })');
    note(`After closing ${phone ? 'the tab' : 'the tab and Chrome'} and opening again: opens ${opens} -> ${again.opens}, `
      + `saves=${again.saves}, board ${again.cells === cells ? 'KEPT' : 'NOT KEPT'}.`);

    // Test my phone, started with a touch like the rest.
    await pause(2000);
    const button = await page.evaluate("(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(document.getElementById('test').getBoundingClientRect())");
    await swipe(adb, screen.at(button), screen.at(button), 80);
    const line = await until('the result line', () => page.evaluate("document.querySelector('#card textarea')?.value"), 180_000);
    note(`Result line: ${line}`);
    await picture(adb, page, screen, 'android-result.png');
    assert.match(line, LINE);
    if (!phone) note('This is an emulator: its speed says nothing about a real phone.');
    note('Pictures: dist/android-open.png, android-placed.png, android-result.png');
  } finally {
    const left = await tidy(device, made);
    if (left.length) note(`Could not clean up: ${left.join('; ')}.`);
  }
});
