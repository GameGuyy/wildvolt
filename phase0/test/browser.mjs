// Opens the built web file from disk in the installed Chrome, as a person would.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { buildWebFile } from '../kit/lib/pack.mjs';

const dist = new URL('../dist/', import.meta.url);
const inDist = (name) => fileURLToPath(new URL(name, dist));
const PHONE = { width: 390, height: 844 };
const EMPTY = '0'.repeat(64);
const GAME = { title: 'Glass Lantern', gameId: 'test-lantern', version: 1 };
const SAVE_KEY = `pk0.${GAME.gameId}`;
const LINE = /^PK0 v1 fps=\d+ p95=\d+ art=\d+\.\ds sound=\d+\.\ds saves=(kept|new|blocked) opens=\d+ gl=(ok|no) wasm=(ok|no) audio=(ok|no)$/;

let browser;
let v1;
let v2;

// Writes a web file under dist and returns its file:// address.
async function put(name, game) {
  const url = new URL(name, dist);
  await mkdir(new URL('.', url), { recursive: true });
  await writeFile(url, buildWebFile(game));
  return url.href;
}

before(async () => {
  v1 = await put('game-v1.html', GAME);
  v2 = await put('other-folder/game-v2.html', { ...GAME, version: 2 });
  // The graphics card when there is one, otherwise Chrome's software drawing.
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
});
after(() => browser?.close());

// A new context is a new phone: nothing is stored on it yet.
async function phone(t, { init, viewport = PHONE, ...options } = {}) {
  const context = await browser.newContext({
    viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true, ...options,
  });
  t.after(() => context.close());
  if (init) await context.addInitScript(init);
  return context;
}

async function open(context, url = v1, { playable = true } = {}) {
  const page = await context.newPage();
  page.problems = [];
  page.outside = [];
  page.on('pageerror', (error) => page.problems.push(String(error)));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) page.problems.push(m.text()); });
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) page.outside.push(r.url()); });
  await page.goto(url);
  if (playable) await page.waitForFunction(() => window.pk0?.ready, null, { timeout: 20000 });
  return page;
}

const result = (page) => page.evaluate(() => window.pk0.result());
const board = (page) => page.evaluate(() => window.pk0.hooks.cells());
const tray = (page) => page.evaluate(() => window.pk0.hooks.tray());
const saved = (page) => page.evaluate((key) => localStorage.getItem(key), SAVE_KEY);
const shown = (page) => page.evaluate(() => document.body.innerText);
const filled = (cells) => [...cells].filter((c) => c !== '0').length;

// Puts a known board and tray in place by the same route as a pasted code.
async function setBoard(page, cells, pieces) {
  assert.equal(await page.evaluate(
    ([c, p]) => window.pk0.bringBack(window.pk0.hooks.codeFor(c, p)), [cells, pieces]), true);
}

// Real touches. `release` false leaves the finger down.
async function drag(page, from, to, { release = true } = {}) {
  const touch = page.touch ??= await page.context().newCDPSession(page);
  const send = (type, point) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
  await send('touchStart', from);
  for (let i = 1; i <= 8; i++) {
    await send('touchMove', { x: from.x + (to.x - from.x) * i / 8, y: from.y + (to.y - from.y) * i / 8 });
  }
  await page.waitForTimeout(80);
  if (release) await send('touchEnd');
}

async function dragPiece(page, slot, [row, col], options) {
  const { from, to } = await page.evaluate(([s, r, c]) => ({
    from: window.pk0.hooks.slotPoint(s), to: window.pk0.hooks.dropPoint(s, r, c),
  }), [slot, row, col]);
  const earlier = await board(page);
  await drag(page, from, to, options);
  return (await board(page)) !== earlier;
}

// Reads pictures in a page of its own and gives one number back.
async function inPixels(pictures, count) {
  const page = await browser.newPage();
  const answer = await page.evaluate(async ([sources, body]) => {
    const all = [];
    for (const src of sources) {
      const image = new Image();
      image.src = src;
      await image.decode();
      const g = new OffscreenCanvas(image.width, image.height).getContext('2d');
      g.drawImage(image, 0, 0);
      all.push(g.getImageData(0, 0, image.width, image.height).data);
    }
    return new Function(`return (${body})`)()(...all);
  }, [pictures.map((png) => `data:image/png;base64,${png.toString('base64')}`), String(count)]);
  await page.close();
  return answer;
}

// Share of pixels brighter than a dim purple.
const litPixels = (picture) => inPixels([picture], (data) => {
  let lit = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11 > 40) lit++;
  }
  return lit / (data.length / 4);
});

// Colour values that visibly differ; graphics cards vary by a level or two.
const changedPixels = (one, two) => inPixels([one, two], (a, b) => a.reduce((n, v, i) => n + (Math.abs(v - b[i]) > 8), 0));

const HALF = [
  '00000000',
  '00000300',
  '40000330',
  '40022220',
  '44011005',
  '33311044',
  '22220114',
  '11033114',
].join('');

test('opens from disk, draws, and asks for nothing outside', async (t) => {
  const page = await open(await phone(t));
  const r = await result(page);
  assert.equal(r.gl && r.wasm, true);
  assert.equal(r.saves, 'new');
  assert.equal(r.opens, 1);
  assert.ok(r.buildMs > 0 && r.soundMs > 0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: inDist('shot-empty.png') });
  await setBoard(page, HALF, [3, 1, 0]);
  await page.waitForTimeout(600);
  const picture = await page.screenshot({ path: inDist('shot-half.png') });
  assert.ok(await litPixels(picture) > 0.2);
  assert.deepEqual(page.outside, []);
  assert.deepEqual(page.problems, []);
  assert.ok(Buffer.byteLength(buildWebFile(GAME)) < 1_000_000);
});

test('a real touch places a piece, and the board is there after reopening', async (t) => {
  const context = await phone(t);
  const page = await open(context);
  assert.ok(await dragPiece(page, 0, [3, 3]));
  const cells = await board(page);
  assert.ok(filled(cells) > 0);
  assert.equal((await tray(page))[0], -1);
  await page.close();
  const again = await open(context);
  const r = await result(again);
  assert.equal(r.opens, 2);
  assert.equal(r.saves, 'kept');
  assert.equal(await board(again), cells);
  assert.equal((await tray(again))[0], -1);
});

test('the tray refills after all three pieces are used', async (t) => {
  const page = await open(await phone(t));
  await setBoard(page, EMPTY, [4, 4, 4]);
  await dragPiece(page, 0, [0, 0]);
  await dragPiece(page, 1, [2, 2]);
  assert.deepEqual(await tray(page), [-1, -1, 4]);
  await dragPiece(page, 2, [4, 4]);
  assert.equal(filled(await board(page)), 3);
  assert.ok((await tray(page)).every((piece) => piece >= 0));
});

test('a piece let go outside the board or on filled cells goes back to the tray', async (t) => {
  const page = await open(await phone(t));
  await setBoard(page, HALF, [4, 0, 1]);
  const from = await page.evaluate(() => window.pk0.hooks.slotPoint(1));
  await drag(page, from, { x: from.x + 40, y: from.y + 60 });
  assert.equal(await dragPiece(page, 0, [7, 0]), false);
  assert.equal(await board(page), HALF);
  assert.deepEqual(await tray(page), [4, 0, 1]);
});

test('the bottom row can be reached on a phone on its side', async (t) => {
  for (const [width, height] of [[740, 320], [844, 390]]) {
    for (const [piece, row, cells] of [[4, 7, 1], [0, 6, 4]]) {
      for (const col of [0, 6]) {
        const page = await open(await phone(t, { viewport: { width, height } }));
        await setBoard(page, EMPTY, [piece, 1, 1]);
        const where = `${width}x${height} piece ${piece} column ${col}`;
        const { from, to } = await page.evaluate(([r, c]) => ({
          from: window.pk0.hooks.slotPoint(0), to: window.pk0.hooks.dropPoint(0, r, c),
        }), [row, col]);
        assert.ok(to.y <= height - 12, `${where}: finger at ${to.y}`);
        await drag(page, from, to);
        const now = await board(page);
        assert.equal(filled(now), cells, where);
        assert.notEqual(now[56 + col], '0', where);
        await page.close();
      }
    }
  }
});

test('a dragged piece is shown with the cells it would fill', async (t) => {
  const page = await open(await phone(t));
  await setBoard(page, HALF, [3, 1, 0]);
  await page.waitForTimeout(500);
  assert.equal(await dragPiece(page, 0, [0, 2], { release: false }), false);
  assert.deepEqual(await page.evaluate(() => window.pk0.hooks.target()), [2, 10, 18, 19]);
  await page.waitForTimeout(200);
  await page.screenshot({ path: inDist('shot-drag.png') });
});

test('a full row clears', async (t) => {
  const page = await open(await phone(t));
  await setBoard(page, `${'0'.repeat(56)}11110333`, [4, 0, 1]);
  await dragPiece(page, 0, [7, 4]);
  await page.waitForTimeout(330);
  await page.screenshot({ path: inDist('shot-clear.png') });
  assert.equal(await board(page), EMPTY);
});

test('when nothing fits it says so, and Start again empties the board', async (t) => {
  const page = await open(await phone(t));
  // A checkerboard has room only for single blocks.
  const checks = Array.from({ length: 64 }, (_, i) => (((i >> 3) + i) % 2 ? '2' : '0')).join('');
  await setBoard(page, checks, [0, 1, 4]);
  assert.doesNotMatch(await shown(page), /fit/i);
  await setBoard(page, checks, [0, 1, 3]);
  assert.match(await shown(page), /none of these pieces fit/i);
  await page.screenshot({ path: inDist('shot-stuck.png') });
  await page.getByRole('button', { name: 'Start again' }).tap();
  assert.equal(await board(page), EMPTY);
  assert.doesNotMatch(await shown(page), /none of these pieces fit/i);
});

test('without WebGL2 or WebAssembly a plain message shows', async (t) => {
  const textWithout = async (init) => {
    const page = await open(await phone(t, { init }), v1, { playable: false });
    await page.getByRole('alert').waitFor();
    assert.equal(await page.evaluate(() => window.pk0.ready), false);
    return `${await shown(page)} ${await page.getByLabel('Result line').inputValue()}`;
  };
  const noDrawing = await textWithout(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      return kind === 'webgl2' ? null : real.call(this, kind, ...rest);
    };
  });
  assert.match(noDrawing, /This phone can't draw this game\./);
  assert.match(noDrawing, /gl=no wasm=ok audio=no/);
  const noWasm = await textWithout(() => { delete window.WebAssembly; });
  assert.match(noWasm, /This phone can't run this game\./);
  assert.match(noWasm, /gl=ok wasm=no audio=no/);
});

test('a lost picture comes back', async (t) => {
  const page = await open(await phone(t));
  await setBoard(page, HALF, [3, 1, 0]);
  await page.evaluate(() => {
    window.loss = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
    window.loss.loseContext();
  });
  await page.waitForFunction(() => !window.pk0.result().gl);
  await page.waitForTimeout(100);
  await page.evaluate(() => window.loss.restoreContext());
  await page.waitForFunction(() => window.pk0.result().gl, null, { timeout: 20000 });
  await page.waitForTimeout(600);
  assert.ok(await litPixels(await page.screenshot()) > 0.2);
  assert.ok(await dragPiece(page, 0, [0, 1]));
});

test('a picture that stays lost ends in the plain message', async (t) => {
  const page = await open(await phone(t));
  await page.evaluate(() => document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await page.getByRole('alert').waitFor({ timeout: 10000 });
  assert.match(await shown(page), /This phone can't draw this game\./);
});

const losePicture = (page) => page.evaluate(() => {
  window.loss = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
  window.loss.loseContext();
});

test('time in another app does not count towards a lost picture', async (t) => {
  const page = await open(await phone(t));
  const lookAway = (away) => page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }, away);
  await losePicture(page);
  await lookAway(true);
  await page.waitForTimeout(5000);
  await lookAway(false);
  await page.waitForTimeout(1000);
  assert.equal(await page.getByRole('alert').count(), 0);
  await page.evaluate(() => window.loss.restoreContext());
  await page.waitForFunction(() => window.pk0.result().gl);
  assert.ok(await dragPiece(page, 0, [3, 3]));
});

test('a picture that comes back late brings the game back', async (t) => {
  const page = await open(await phone(t));
  await setBoard(page, HALF, [3, 1, 0]);
  await losePicture(page);
  await page.getByRole('alert').waitFor({ timeout: 10000 });
  await page.evaluate(() => window.loss.restoreContext());
  await page.waitForFunction(() => window.pk0.ready && window.pk0.result().gl, null, { timeout: 10000 });
  assert.doesNotMatch(await shown(page), /can't draw/);
  assert.equal(await page.getByRole('button', { name: 'Test my phone' }).isVisible(), true);
  await page.waitForTimeout(600);
  assert.ok(await litPixels(await page.screenshot()) > 0.2);
  assert.equal(await board(page), HALF);
  assert.ok(await dragPiece(page, 0, [0, 1]));
});

test('when storage is refused the board still plays and says so', async (t) => {
  const page = await open(await phone(t, {
    init: () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }),
  }));
  assert.equal((await result(page)).saves, 'blocked');
  assert.match(await shown(page), /Progress won't be kept in this browser\./);
  assert.ok(await dragPiece(page, 0, [3, 3]));
});

test('when only writing is refused it says so too', async (t) => {
  const page = await open(await phone(t, {
    init: () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; },
  }));
  assert.equal((await result(page)).saves, 'blocked');
  assert.match(await shown(page), /won't be kept/i);
});

test('a damaged save opens as new', async (t) => {
  const context = await phone(t);
  const first = await open(context);
  await setBoard(first, HALF, [3, 1, 0]);
  const good = await saved(first);
  for (const damaged of ['', '{', good.slice(0, 40), good.replace('3', '9'), `${good}0`, 'null']) {
    await first.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, damaged]);
    const page = await open(context);
    const r = await result(page);
    assert.deepEqual([r.saves, r.opens, await board(page)], ['new', 1, EMPTY], damaged);
    assert.deepEqual(page.problems, []);
    await page.close();
  }
});

test('progress moves to a new version by copy and paste', async (t) => {
  const context = await phone(t, { permissions: ['clipboard-read', 'clipboard-write'] });
  const old = await open(context);
  await setBoard(old, HALF, [3, -1, 0]);
  await old.getByRole('button', { name: 'Copy my progress' }).tap();
  const code = await old.getByLabel('Your progress').inputValue();
  assert.equal(code, await old.evaluate(() => window.pk0.copyProgress()));
  assert.doesNotMatch(code, /\s/);
  assert.match(await shown(old), /Copied/);
  assert.equal(await old.evaluate(() => navigator.clipboard.readText()), code);

  const page = await open(await phone(t), v2);
  assert.equal(await board(page), EMPTY);
  const earlier = [await board(page), await tray(page), await saved(page)];
  await page.getByRole('button', { name: 'Bring back progress' }).tap();
  const field = page.getByLabel('Progress code');
  const confirm = page.getByRole('button', { name: 'Bring it back' });
  for (const broken of ['broken', '', code.slice(1), code.slice(0, -1)]) {
    await field.fill(broken);
    await confirm.tap();
    assert.match(await shown(page), /That progress code doesn't work\./);
    assert.deepEqual([await board(page), await tray(page), await saved(page)], earlier);
  }
  // Chat apps can add spaces or break the line.
  await field.fill(` ${code.slice(0, 30)}\n${code.slice(30)} `);
  await confirm.tap();
  assert.equal(await board(page), await board(old));
  assert.deepEqual(await tray(page), [3, -1, 0]);
  await page.reload();
  await page.waitForFunction(() => window.pk0?.ready);
  assert.equal(await board(page), HALF);
});

test('a code from another game is refused', async (t) => {
  const other = await open(await phone(t), await put('other-game.html', { ...GAME, gameId: 'someone-else' }));
  const code = await other.evaluate(() => window.pk0.copyProgress());
  const page = await open(await phone(t));
  assert.equal(await page.evaluate((line) => window.pk0.bringBack(line), code), false);
});

test('no value can break out of the page', async (t) => {
  const context = await phone(t);
  const titles = ['</script><b>Hi</b> "🐱"', "it's `${1}` $& $' \\ <!--<script>", 'रोशनी का घर', '__PK_GAME__ &amp; __PK_TITLE__'];
  for (const [i, title] of titles.entries()) {
    const page = await open(context, await put(`title-${i}.html`, { title, gameId: `"</script>${i}`, version: 1 }));
    assert.equal(await page.locator('h1').textContent(), title);
    assert.equal(await page.title(), title);
    assert.equal(await page.locator('b').count(), 0);
    assert.equal(await page.evaluate((k) => localStorage.getItem(k) !== null, `pk0."</script>${i}`), true);
    assert.deepEqual(page.problems, []);
    await page.close();
  }
  const long = await open(context, await put('title-long.html', { ...GAME, title: 'W'.repeat(200) }));
  assert.equal(await long.evaluate(() => document.documentElement.scrollWidth), PHONE.width);
});

test('nothing fits: the keyboard cannot get round the message', async (t) => {
  const page = await open(await phone(t));
  const checks = Array.from({ length: 64 }, (_, i) => (((i >> 3) + i) % 2 ? '2' : '0')).join('');
  await setBoard(page, checks, [0, 1, 3]);
  for (const key of ['Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Tab', 'Tab', 'Tab', 'Tab']) {
    await page.keyboard.press(key);
    assert.equal(await page.evaluate(() => Boolean(document.activeElement.closest('footer'))), false, key);
  }
  await page.keyboard.press('Escape');
  assert.match(await shown(page), /none of these pieces fit/i);
  // However another card came to be open, closing it shows the message again.
  await page.evaluate(() => document.querySelector('#copy').click());
  await page.getByLabel('Your progress').waitFor();
  await page.keyboard.press('Escape');
  assert.match(await shown(page), /none of these pieces fit/i);
  await page.getByRole('button', { name: 'Start again' }).tap();
  assert.equal(await board(page), EMPTY);
  assert.doesNotMatch(await shown(page), /none of these pieces fit/i);
  await page.getByRole('button', { name: 'Copy my progress' }).tap(); // the page is usable again
});

test('getting ready is timed from the start of the script until play', async (t) => {
  const page = await open(await phone(t, {
    init: () => {
      // The script's first act is to look for its game details.
      const find = Document.prototype.getElementById;
      Document.prototype.getElementById = function (id) {
        window.begunAt ??= performance.now();
        return find.call(this, id);
      };
      let api;
      Object.defineProperty(window, 'pk0', {
        get: () => api,
        set(value) {
          api = value;
          let { ready } = value;
          Object.defineProperty(value, 'ready', {
            get: () => ready,
            set(now) { if (now) window.readyAt ??= performance.now(); ready = now; },
          });
        },
      });
    },
  }), `${v1}?testSeconds=0.5`);
  const whole = await page.evaluate(() => window.readyAt - window.begunAt);
  await page.getByRole('button', { name: 'Test my phone' }).tap();
  const field = page.getByLabel('Result line');
  await field.waitFor();
  const [, art, sound] = /art=(\S+)s sound=(\S+)s/.exec(await field.inputValue()).map(Number);
  assert.ok(Math.abs(art + sound - whole / 1000) <= 0.1, `${art} + ${sound} against ${whole} ms`);
  const r = await result(page);
  assert.ok(Math.abs(r.buildMs + r.soundMs - whole) < 50);
});

test('Test my phone reports honestly and leaves the board and save alone', async (t) => {
  const page = await open(await phone(t), `${v1}?testSeconds=1.5`);
  await setBoard(page, HALF, [3, 1, 0]);
  const earlier = [await board(page), await tray(page), await saved(page)];
  await page.getByRole('button', { name: 'Test my phone' }).tap();
  await page.waitForTimeout(700);
  assert.match(await shown(page), /Testing your phone/);
  await page.screenshot({ path: inDist('shot-testing.png') });
  await page.evaluate(() => window.pk0.forceSave());
  const field = page.getByLabel('Result line');
  await field.waitFor();
  const line = await field.inputValue();
  assert.match(line, LINE);
  assert.match(line, /saves=new opens=1 gl=ok wasm=ok audio=ok$/);
  const r = await result(page);
  assert.ok(r.fps > 0 && r.p95 > 0 && 1000 / r.fps <= r.p95 + 1);
  assert.match(line, new RegExp(`fps=${Math.round(r.fps)} p95=${Math.round(r.p95)} art=\\d+\\.\\ds sound=${(r.soundMs / 1000).toFixed(1)}s`));
  await page.waitForTimeout(300);
  await page.screenshot({ path: inDist('shot-result.png') });
  await page.getByRole('button', { name: 'Close' }).tap();
  assert.deepEqual([await board(page), await tray(page), await saved(page)], earlier);
  assert.ok(await dragPiece(page, 0, [0, 1]));
});

test('a picture lost during the phone test is reported', async (t) => {
  const page = await open(await phone(t), `${v1}?testSeconds=1.5`);
  await page.getByRole('button', { name: 'Test my phone' }).tap();
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const loss = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
    loss.loseContext();
    setTimeout(() => loss.restoreContext(), 300);
  });
  const field = page.getByLabel('Result line');
  await field.waitFor({ timeout: 20000 });
  assert.match(await field.inputValue(), /gl=no wasm=ok/);
  assert.match(await shown(page), /Not smooth/);
});

test('the phone test takes 20 seconds unless a test asks for less', async (t) => {
  const page = await open(await phone(t));
  await page.getByRole('button', { name: 'Test my phone' }).tap();
  await page.waitForTimeout(500);
  assert.match(await shown(page), /(20|19) seconds left/);
});

test('refused sound does not stop play, and is reported', async (t) => {
  const page = await open(await phone(t, {
    init: () => { window.AudioContext = window.webkitAudioContext = class { constructor() { throw new Error('no sound'); } }; },
  }), `${v1}?testSeconds=0.5`);
  assert.ok(await dragPiece(page, 0, [3, 3]));
  await page.getByRole('button', { name: 'Test my phone' }).tap();
  const field = page.getByLabel('Result line');
  await field.waitFor();
  assert.match(await field.inputValue(), /audio=no$/);
  assert.deepEqual(page.problems, []);
});

test('the phone app link is used for saves and vibration when present', async (t) => {
  const page = await open(await phone(t, {
    init: () => {
      window.kept = {};
      window.buzzes = [];
      window.PlaykilnShell = {
        load: (key) => window.kept[key] ?? '',
        save: (key, value) => { window.kept[key] = value; },
        vibrate: (ms) => window.buzzes.push(ms),
      };
    },
  }));
  assert.ok(await dragPiece(page, 0, [3, 3]));
  assert.equal(await page.evaluate((key) => window.kept[key], SAVE_KEY), await page.evaluate(() => window.pk0.copyProgress()));
  assert.equal(await saved(page), null);
  assert.ok((await page.evaluate(() => window.buzzes)).length > 0);
});

test('with reduced motion the picture stands still', async (t) => {
  const changes = async (reducedMotion) => {
    const page = await open(await phone(t, { reducedMotion }));
    await setBoard(page, HALF, [3, 1, 0]);
    await page.waitForTimeout(800);
    const one = await page.screenshot();
    await page.waitForTimeout(700);
    return changedPixels(one, await page.screenshot());
  };
  assert.ok(await changes('no-preference') > 10000);
  assert.equal(await changes('reduce'), 0);
});

test('everything fits, and buttons are big enough, on every screen', async (t) => {
  const sizes = [[320, 568], [360, 640], [390, 844], [844, 390], [768, 1024], [1920, 900]];
  for (const [width, height] of sizes) {
    const page = await open(await phone(t, { viewport: { width, height } }));
    if (height === 844) { // phone cut-outs
      const session = await page.context().newCDPSession(page);
      await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 50, bottom: 34 } });
      await page.waitForTimeout(100);
    }
    await setBoard(page, HALF, [3, 1, 2]);
    await page.waitForTimeout(500);
    await page.screenshot({ path: inDist(`shot-${width}x${height}.png`) });
    const { buttons, stage, scene } = await page.evaluate(() => {
      const box = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
      return {
        buttons: [...document.querySelectorAll('button')].filter((b) => b.offsetParent).map(box),
        stage: box(document.querySelector('#stage')),
        scene: window.pk0.hooks.sceneBox(),
      };
    });
    const where = `${width}x${height}`;
    assert.equal(buttons.length, 3, where);
    for (const [l, tp, r, b] of buttons) {
      assert.ok(r - l >= 44 && b - tp >= 44, `${where} button size`);
      assert.ok(l >= 0 && tp >= 0 && r <= width && b <= height, `${where} button inside`);
    }
    assert.ok(scene[0] >= stage[0] - 1 && scene[1] >= stage[1] - 1 && scene[2] <= stage[2] + 1 && scene[3] <= stage[3] + 1, `${where} board inside`);
    if (height === 844) {
      // The board sits in the middle of what the cut-outs leave.
      assert.ok(Math.abs((scene[1] + scene[3]) / 2 - (stage[1] + stage[3]) / 2) < 3);
      assert.ok((await page.locator('h1').boundingBox()).y >= 50);
      assert.ok(buttons.every((b) => b[3] <= height - 34));
    }
  }
});
