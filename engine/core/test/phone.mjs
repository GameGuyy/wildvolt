// Opens a built game in Chrome on a phone that is plugged in, lets it test itself, and prints its WVR line.
//   node core/test/phone.mjs dist/racing.html
// It needs adb, Node 22 or later, and a phone that is unlocked and allows USB debugging. With several phones, name
// one in ANDROID_SERIAL. It is not a part of `npm test`. Only the tab that it opens is looked into, and closed again.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);

function findAdb() {
  const own = { win32: ['AppData', 'Local', 'Android', 'Sdk'], darwin: ['Library', 'Android', 'sdk'] }[process.platform] ?? ['Android', 'Sdk'];
  const kits = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(homedir(), ...own)].filter(Boolean);
  const places = [...(process.env.PATH ?? '').split(delimiter).filter(Boolean), ...kits.map((kit) => join(kit, 'platform-tools'))];
  const found = places.map((place) => join(place, process.platform === 'win32' ? 'adb.exe' : 'adb')).find((path) => existsSync(path));
  if (!found) throw new Error('adb was not found. Install the Android platform tools, or put them on the PATH.');
  return found;
}

/** Keeps trying until `look` gives something. */
async function until(what, look, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await pause(500)) {
    const found = await look().catch(() => null);
    if (found) return found;
  }
  throw new Error(`Gave up waiting for ${what}.`);
}

/** Speaks to one tab of Chrome. */
async function attach(tab) {
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await once(socket, 'open');
  const waiting = new Map();
  let last = 0;
  socket.addEventListener('message', ({ data }) => {
    const reply = JSON.parse(data);
    waiting.get(reply.id)?.(reply);
    waiting.delete(reply.id);
  });
  return {
    async ask(expression) {
      const id = ++last;
      const params = { expression, returnByValue: true, awaitPromise: true, userGesture: true };
      const answer = new Promise((done) => { waiting.set(id, done); });
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params }));
      const { result, error } = await answer;
      if (error || result.exceptionDetails) throw new Error(error?.message ?? result.exceptionDetails.exception?.description ?? 'the page failed');
      return result.result.value;
    },
    close: () => socket.close(),
  };
}

/** Finds the page at `address` through Chrome's debugging port, tests the phone with it, and gives the line. */
export async function lineOf(port, address) {
  const tab = await until('the page in Chrome', async () => {
    const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    return tabs.find(({ type, url }) => type === 'page' && url === address);
  }, 30_000);
  const page = await attach(tab);
  try {
    await until('the game to load', () => page.ask('Boolean(window.wvr?.ready)'), 60_000);
    await page.ask("document.getElementById('start').click()");
    await page.ask("document.getElementById('openSettings').click()");
    await page.ask("[...document.querySelectorAll('button')].find((b) => b.textContent === 'Test my phone').click()");
    return await until('the result', () => page.ask("[...document.querySelectorAll('textarea')].map((t) => t.value).find((v) => v.startsWith('WVR v'))"), 90_000);
  } finally {
    // Leaves nothing on the phone. The page is at an address of its own, and would save once more when it is closed.
    await page.ask('Storage.prototype.setItem = () => {}; localStorage.clear()').catch(() => {});
    page.close();
    await fetch(`http://127.0.0.1:${port}/json/close/${tab.id}`).catch(() => {});
  }
}

async function main(file) {
  if (!file) throw new Error('Say which built game to open, like: node core/test/phone.mjs dist/racing.html');
  const page = await readFile(file);
  const path = findAdb();
  const adb = async (...args) => (await run(path, args, { encoding: 'utf8', timeout: 60_000 })).stdout.trim();
  const ready = (await adb('devices')).split('\n').slice(1).filter((line) => /\tdevice\s*$/.test(line));
  if (!ready.length) throw new Error('No phone is ready. Plug one in, unlock it and allow USB debugging.');
  if (ready.length > 1 && !process.env.ANDROID_SERIAL) throw new Error('Several phones are plugged in. Name one in ANDROID_SERIAL.');

  const server = createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(page);
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const from = `tcp:${server.address().port}`;
  let port = null;
  try {
    await adb('reverse', from, from);
    port = await adb('forward', 'tcp:0', 'localabstract:chrome_devtools_remote');
    const address = `http://127.0.0.1:${server.address().port}/${randomBytes(6).toString('hex')}.html`;
    await adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', address, '-p', 'com.android.chrome');
    console.log(await lineOf(port, address));
  } finally {
    await adb('reverse', '--remove', from).catch(() => {});
    if (port) await adb('forward', '--remove', `tcp:${port}`).catch(() => {});
    server.closeAllConnections();
    server.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv[2]).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
