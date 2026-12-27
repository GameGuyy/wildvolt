// Plays the finished page in Chrome with real touches.
// Pictures of the main moments go to dist/shots/.

import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { compile } from '../rules/lang.mjs';
import { buildGame } from '../page.mjs';
import { drive } from '../rules/drivers.mjs';
import { STYLES } from '../ui/styles.mjs';
import { placeScreen } from '../../../core/kit/screens.mjs';
import { buildersOf } from '../kit/screens.mjs';
import { CAR_LENGTH, CAR_WIDTH, createRace, fingerprint, stepRace } from '../rules/sim.mjs';

const dist = new URL('../../../dist/', import.meta.url);
const shots = new URL('shots/', dist);
const LAND = { width: 844, height: 390 };
const TALL = { width: 390, height: 844 };

const files = [];
for (const name of await readdir(new URL('../sample/', import.meta.url))) {
  if (name.endsWith('.wv')) files.push({ name, text: await readFile(new URL(`../sample/${name}`, import.meta.url), 'utf8') });
}
const { game } = compile(files);
let browser;

before(async () => {
  await mkdir(shots, { recursive: true });
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
});
after(() => browser?.close());

/** Opens a game as a phone would. Fails the test for any error or any request to the network. */
async function open(t, { size = LAND, of = game, name = 'sample', query = '', init, full = false, start = true } = {}) {
  const file = new URL(`test-${name}.html`, dist);
  await writeFile(file, buildGame(of, { gameId: name, version: 7 }));
  const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true });
  const wrong = [];
  t.after(async () => { await context.close(); assert.deepEqual(wrong, []); });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) wrong.push(m.text()); });
  page.on('pageerror', (e) => wrong.push(String(e.stack)));
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) wrong.push(r.url()); });
  await page.goto(`${file.href}${query}`);
  await page.waitForFunction(() => window.wvr?.ready, null, { timeout: 30000 });
  if (full) await page.evaluate(() => { window.wvr.hooks.quality.hold(1, 0); dispatchEvent(new Event('resize')); });
  if (start) { await page.tap('#start'); await at(page, 'menu'); }
  return page;
}
const at = (page, where) => page.waitForFunction((w) => window.wvr.at === w, where, { timeout: 15000 });
/** Waits until something is true of the race. */
const until = (page, js, timeout = 30000) => page.waitForFunction((text) => {
  const { race } = window.wvr.hooks.state;
  return new Function('race', 'me', `return ${text}`)(race, race.cars[0]);
}, js, { timeout, polling: 30 });
const skip = (page, js, most = 40000) => page.evaluate(([text, n]) => window.wvr.hooks.skip(n, new Function('race', 'me', `return ${text}`)), [js, most]);
const driver = (page, style) => page.evaluate((s) => window.wvr.hooks.driver(s), style);
const me = (page, key) => page.evaluate((k) => window.wvr.hooks.state.race.cars[0][k], key);

async function race(page, index = 0) {
  for (let i = 0; i < index; i++) await page.tap('#raceNext');
  await page.tap('#go');
  await at(page, 'race');
}
/** Goes on without drawing until the lights are out. */
const toGo = (page) => skip(page, "race.phase === 'racing'", 400);

/** Several fingers at once. */
async function fingers(page) {
  const session = await page.context().newCDPSession(page);
  const down = new Map();
  const send = (type) => session.send('Input.dispatchTouchEvent', { type, touchPoints: [...down].map(([id, [x, y]]) => ({ id, x, y })) });
  return {
    async press(id, selector, dx = 0) {
      const box = await page.locator(selector).boundingBox();
      down.set(id, [box.x + box.width / 2 + dx, box.y + box.height / 2]);
      await send('touchStart');
    },
    async move(id, dx) { const [x, y] = down.get(id); down.set(id, [x + dx, y]); await send('touchMove'); },
    /** Only this finger goes up; the others stay. */
    async up(id) { const [x, y] = down.get(id); down.delete(id); await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id, x, y }] }); },
    async lift(id) { down.delete(id); await send(down.size ? 'touchMove' : 'touchEnd'); if (down.size) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [...down].map(([n, [x, y]]) => ({ id: n, x, y })) }); },
  };
}

/** Every button in sight is large enough, inside the screen, and not under another. */
async function layout(page, label) {
  const problems = await page.evaluate(async () => {
    await Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations === 1).map((a) => a.finished.catch(() => {})));
    const found = [];
    const seen = [...document.querySelectorAll('button, #hud .pad')].filter((el) => {
      if (el.closest('[inert]') || el.closest('[hidden]')) return false;
      const box = el.getBoundingClientRect();
      return box.width > 0 && getComputedStyle(el).display !== 'none';
    });
    const boxes = seen.map((el) => [el.id || el.getAttribute('aria-label') || el.textContent, el.getBoundingClientRect(), el]);
    for (const [name, b, el] of boxes) {
      if (b.width < 43.9 || b.height < 43.9) found.push(`${name} is ${Math.round(b.width)}x${Math.round(b.height)}`);
      const scrolls = el.closest('#cards')?.scrollHeight > innerHeight + 1;
      if (b.left < -0.5 || b.right > innerWidth + 0.5 || (!scrolls && (b.top < -0.5 || b.bottom > innerHeight + 0.5))) found.push(`${name} leaves the screen`);
    }
    for (let i = 0; i < boxes.length; i++) for (let k = i + 1; k < boxes.length; k++) {
      const [a, b] = [boxes[i][1], boxes[k][1]];
      const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const high = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (wide > 2 && high > 2) found.push(`${boxes[i][0]} and ${boxes[k][0]} overlap`);
    }
    if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways');
    return found;
  });
  assert.deepEqual(problems, [], label);
}

/** How different the points of the picture are: 0 for one flat colour. */
async function variety(page) {
  const png = (await page.screenshot({ clip: { x: 200, y: 60, width: 200, height: 120 } })).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const c = document.createElement('canvas');
    c.width = 50; c.height = 30;
    const g = c.getContext('2d');
    g.drawImage(image, 0, 0, 50, 30);
    const { data: dots } = g.getImageData(0, 0, 50, 30);
    return new Set(Array.from({ length: 1500 }, (_, i) => dots.slice(i * 4, i * 4 + 3).join())).size;
  }, png);
}

describe('racing page', { concurrency: 4 }, () => {
  test('from the garage to the finish card by touch, and the stars stay', async (t) => {
    const page = await open(t);
    await race(page);
    assert.equal(await page.evaluate(() => window.wvr.at), 'race');
    await toGo(page);
    const hand = await fingers(page);
    await until(page, 'me.speed > 24');
    await hand.press(1, '#right');
    await until(page, 'me.steer > 0.6');
    await hand.press(2, '#drift');
    await until(page, 'me.drift === 1');
    await hand.lift(2);
    await hand.lift(1);
    await until(page, 'Math.abs(me.steer) < 0.2');
    await page.evaluate(() => { window.wvr.hooks.state.race.cars[0].nitro = 1; });
    await until(page, '!me.crashed && !me.drift');
    await hand.press(3, '#nitro');
    await until(page, 'me.burst === 1');
    await hand.lift(3);
    // The rest is driven by a test driver.
    await driver(page, 'careful');
    await skip(page, "race.phase === 'finished'");
    await page.waitForSelector('#cards .spot');
    await layout(page, 'finish card');
    const stars = await page.locator('#cards .won').count();
    assert.equal(stars, Math.max(0, 4 - await me(page, 'place')));
    assert.ok(stars > 0, 'a careful driver wins stars in the first race');
    await driver(page, null);
    await page.tap('#cards .main');
    await at(page, 'race');
    assert.equal(await page.evaluate(() => window.wvr.hooks.state.raceIndex), 1);
    await page.reload();
    await page.waitForFunction(() => window.wvr?.ready);
    await page.tap('#start');
    await at(page, 'menu');
    assert.match(await page.textContent('#total'), new RegExp(`^${stars} / 24`));
    assert.equal(await page.evaluate(() => window.wvr.result().saves), 'kept');
  });

  test('steers by buttons, drag, tilt and keys', async (t) => {
    const page = await open(t);
    const turnsTo = (value) => page.waitForFunction((v) => Math.abs(window.wvr.hooks.input.now.steer - v) < 0.05, value, { timeout: 5000 });
    const choose = async (name) => {
      await page.tap('#openSettings');
      await page.tap('[data-press=tune]');
      while (!(await page.innerText('.card')).includes(name)) await page.tap('[data-press="turn:steer:1"]');
      await page.tap('#cards .main');
      await page.tap('#cards .main');
    };
    await choose('Drag');
    await race(page);
    const hand = await fingers(page);
    await hand.press(1, '#slide');
    await turnsTo(0);
    await hand.move(1, 31);
    await turnsTo(0.5);
    await hand.move(1, -120);
    await turnsTo(-1);
    await hand.lift(1);
    await turnsTo(0);
    await page.tap('#pause');
    await page.tap('.card button:has(:text-is("Garage"))');
    // A phone tells how it is held many times a second.
    await page.evaluate(() => { window.held = [0, 0]; setInterval(() => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { gamma: window.held[0], beta: window.held[1], alpha: 0 })), 30); });
    const lean = (gamma, beta) => page.evaluate((held) => { window.held = held; }, [gamma, beta]);
    await choose('Tilt');
    await race(page);
    const turned = await page.evaluate(() => screen.orientation.angle);
    await lean(turned ? 40 : 12, turned === 270 ? -12 : 12);
    await turnsTo(0.5);
    await lean(0, 0);
    await turnsTo(0);
    await hand.press(1, '#steer');
    assert.equal(await page.evaluate(() => window.wvr.hooks.input.now.brake), true, 'the free thumb drifts');
    await hand.lift(1);
    await page.keyboard.down('ArrowLeft');
    await turnsTo(-1);
    await page.keyboard.up('ArrowLeft');
    await turnsTo(0);
  });

  test('goes back to buttons when the phone cannot feel tilting', async (t) => {
    const page = await open(t);
    await page.tap('#openSettings');
    await page.tap('[data-press=tune]');
    await page.tap('[data-press="turn:steer:-1"]');
    await page.waitForFunction(() => window.wvr.hooks.input.mode === 'buttons', null, { timeout: 3000 });
    assert.match(await page.textContent('.card'), /can't feel tilting/);
    assert.match(await page.innerText('.card'), /Buttons/);
    assert.equal(await page.evaluate(() => window.wvr.hooks.progress.settings.tune.steer), 'buttons');
    await layout(page, 'the Tune card with a notice');
    // Chosen, and off to a race before anyone knows.
    await page.tap('[data-press="turn:steer:-1"]');
    await page.tap('#cards .main');
    await page.tap('#cards .main');
    await race(page);
    await page.waitForFunction(() => window.wvr.hooks.input.mode === 'buttons', null, { timeout: 3000 });
    assert.ok(await page.isVisible('#left'));
    assert.match(await page.textContent('#hint'), /can't feel tilting/);
  });

  test('Back pauses the race before it leaves the game', async (t) => {
    const page = await open(t);
    const url = page.url();
    await page.evaluate(() => document.exitFullscreen?.().catch(() => {}));
    await race(page);
    await page.waitForFunction(() => document.fullscreenElement, null, { timeout: 3000 }); // asked for again by Race
    for (let i = 0; i < 2; i++) { // also after going on
      await page.evaluate(() => history.back());
      await at(page, 'paused');
      assert.equal(page.url(), url);
      await page.tap('#cards .main');
      await at(page, 'race');
    }
    // One entry however many races.
    const long = await page.evaluate(() => history.length);
    await page.tap('#pause');
    await page.tap('.card button:has(:text-is("Start again"))');
    await at(page, 'race');
    assert.equal(await page.evaluate(() => history.length), long);
  });

  test('a quick touch on a button that is still sliding in is not lost', async (t) => {
    const tried = [];
    for (const base of Object.keys(STYLES)) {
      const page = await open(t, { name: 'quick', of: compile([...files, { name: 'style.wv', text: `style { base: ${base} }` }]).game });
      const point = await page.evaluate(() => {
        const go = document.getElementById('go');
        const box = () => { const { left, top, right, bottom } = go.getBoundingClientRect(); return [left, top, right, bottom]; };
        document.getAnimations().forEach((one) => { if (one.effect.getTiming().iterations === 1) one.finish(); });
        const rest = box();
        window.wvr.hooks.screens.comeIn('menu');
        const moving = go.closest('.part').getAnimations();
        // As far off as it can be while it already takes a touch.
        for (let ms = 0; ms < 900; ms += 5) {
          for (const one of moving) { one.pause(); one.currentTime = ms; }
          if (getComputedStyle(go).pointerEvents === 'none') continue;
          const now = box();
          for (const x of [now[0] + 3, (now[0] + now[2]) / 2, now[2] - 3]) for (const y of [now[1] + 3, (now[1] + now[3]) / 2, now[3] - 3]) {
            if (document.elementFromPoint(x, y)?.closest('#go') && !(x > rest[0] - 1 && x < rest[2] + 1 && y > rest[1] - 1 && y < rest[3] + 1)) return [x, y];
          }
        }
        return null;
      });
      if (!point) continue; // in this style it moves too little to miss it
      const session = await page.context().newCDPSession(page);
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: point[0], y: point[1] }] });
      await page.evaluate(() => document.getElementById('go').closest('.part').getAnimations().forEach((one) => one.finish()));
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await at(page, 'race');
      tried.push(base);
    }
    assert.ok(tried.length, 'in some style the button moved from under the finger');
  });

  test('a button answers a real touch at once and to the end, also a quick one and one that closes its card', async (t) => {
    for (const base of Object.keys(STYLES)) {
      const page = await open(t, { name: 'answer', of: compile([...files, { name: 'style.wv', text: `style { base: ${base} }` }]).game });
      const hand = await fingers(page);
      await page.evaluate(() => { window.wvr.hooks.state.hidden = true; }); // drawing the garage here takes longer than the answer
      await page.waitForTimeout(700); // until everything has come in
      /** How a button looks in every frame: [ms, how far from its rest]. */
      const watch = (selector) => page.evaluate((s) => {
        const find = () => [...document.querySelectorAll(s)].at(-1);
        const look = (el) => { const kid = el?.children[0]; if (!kid) return ''; const { transform, filter, opacity } = getComputedStyle(kid); return `${transform} ${filter} ${opacity}`; };
        const rest = look(find());
        window.seen = [];
        const began = performance.now();
        const step = () => { const now = look(find()); window.seen.push([performance.now() - began, now !== rest && now !== '']); if (performance.now() - began < 900) requestAnimationFrame(step); };
        step();
      }, selector);
      const lasted = async () => { await page.waitForTimeout(1000); const on = (await page.evaluate(() => window.seen)).filter(([, answering]) => answering); return on.length ? on.at(-1)[0] - on[0][0] : 0; };
      await watch('#raceNext');
      await hand.press(1, '#raceNext');
      await hand.lift(1);
      assert.ok(await lasted() > 160, `${base}: a quick tap shows the whole answer`);
      await watch('#raceNext');
      await hand.press(1, '#raceNext');
      await page.waitForTimeout(400);
      await hand.lift(1);
      assert.ok(await lasted() > 420, `${base}: a finger that stays is answered as long as it stays`);
      await page.tap('#openSettings');
      await page.waitForSelector('#cards .main');
      await page.waitForTimeout(700);
      const ghost = '.ghost button, #cards .main';
      await watch(ghost);
      await hand.press(1, '#cards .main');
      await hand.lift(1);
      assert.ok(await lasted() > 160, `${base}: the answer outlasts the card`);
      assert.equal(await page.locator('.ghost').count(), 0);
    }
  });

  test('a press that is taken back does not count, also while the button slides in', async (t) => {
    const page = await open(t);
    const session = await page.context().newCDPSession(page);
    const touch = (type, ...points) => session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
    await page.evaluate(() => { const go = document.getElementById('go'); go.closest('.part').animate([{ opacity: 1 }, { opacity: 1 }], { duration: 5000 }); });
    const box = await page.locator('#go').boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await touch('touchStart', [x, y]);
    await touch('touchMove', [x - 60, y - 60]);
    await touch('touchMove', [x - 200, y - 150]);
    await touch('touchEnd');
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 200, y - 150, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => window.wvr.at), 'menu');
  });

  test('controls stay clear of the edges where a swipe means Back', async (t) => {
    for (const size of [LAND, { width: 360, height: 640 }]) {
      const page = await open(t, { size });
      await race(page);
      for (const id of ['left', 'nitro']) {
        const box = await page.locator(`#${id}`).boundingBox();
        assert.ok(box.x >= 30 && box.x + box.width <= size.width - 30, `${id} at ${box.x} on ${size.width}`);
      }
      await layout(page, `race at ${size.width}`);
    }
  });

  test('the driving buttons are where the game thinks they are from the first moment, in the slowest style', async (t) => {
    const { game: styled } = compile([...files, { name: 'style.wv', text: 'style { base: chrome }' }]);
    const page = await open(t, { of: styled, name: 'held' });
    await race(page);
    const first = await page.locator('#nitro').boundingBox();
    await page.waitForTimeout(1500);
    assert.deepEqual(await page.locator('#nitro').boundingBox(), first);
  });

  test('stops when hidden and goes on when asked', async (t) => {
    const page = await open(t);
    await race(page);
    await toGo(page);
    await until(page, 'me.speed > 10');
    const hide = (hidden) => page.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await hide(true);
    const steps = await page.evaluate(() => window.wvr.hooks.state.race.steps);
    await page.waitForFunction(() => window.wvr.hooks.sound.state === 'suspended');
    await hide(false);
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => window.wvr.at), 'paused');
    assert.equal(await page.evaluate(() => window.wvr.hooks.state.race.steps), steps);
    await layout(page, 'pause card');
    await page.tap('#cards .main');
    await until(page, `race.steps > ${steps + 5}`);
    await page.waitForFunction(() => window.wvr.hooks.sound.state === 'running');
  });

  test('moves progress by a line, and refuses a wrong one', async (t) => {
    const page = await open(t, { name: 'saves' });
    await race(page);
    await driver(page, 'careful');
    await skip(page, "race.phase === 'finished'");
    await page.waitForSelector('#cards .spot');
    await driver(page, null);
    await page.tap('.card button:has(:text-is("Garage"))');
    const total = await page.textContent('#total');
    const lineOf = async (p) => { await p.tap('#openSettings'); await p.tap('.card button:has(:text-is("Move progress"))'); return p.inputValue('.line >> nth=0'); };
    const line = await lineOf(page);
    assert.match(line, /^WVR-[0-9a-z._-]+$/);
    const other = await open(t, { name: 'saves' });
    assert.match(await other.textContent('#total'), /^0 \//);
    await lineOf(other);
    await other.fill('.line >> nth=1', line.replace(/\.3\./, '.2.').replace(/.$/, (c) => (c === 'a' ? 'b' : 'a')));
    await other.tap('.card button:has(:text-is("Use this line"))');
    assert.match(await other.textContent('.card .note'), /isn't right/);
    assert.match(await other.textContent('#total'), /^0 \//);
    await other.fill('.line >> nth=1', ` ${line.slice(0, 20)}\n${line.slice(20)} `);
    await other.tap('.card button:has(:text-is("Use this line"))');
    assert.match(await other.textContent('.card .note'), /moved/);
    assert.equal(await other.textContent('#total'), total);
  });

  test('plays on where nothing can be kept, and with a spoiled save', async (t) => {
    const shut = await open(t, { name: 'shut', init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('shut'); } }); } });
    assert.equal(await shut.evaluate(() => window.wvr.result().saves), 'blocked');
    assert.match(await shut.textContent('#notice'), /won't be kept/, 'said in the garage');
    assert.ok(await shut.isVisible('#notice'));
    await layout(shut, 'garage with a notice');
    await shut.tap('#openSettings');
    assert.match(await shut.textContent('.card'), /won't be kept/);
    const spoiled = await open(t, { name: 'spoiled', init: () => { localStorage.setItem('wvr.spoiled', '{"car":99,"races":{"x":3},"settings":{"steering":"feet","sound":7}}'); } });
    assert.equal(await spoiled.textContent('#carName'), 'Comet');
    assert.equal(await spoiled.evaluate(() => window.wvr.hooks.input.mode), 'buttons');
    const old = await open(t, { name: 'old', init: () => { localStorage.setItem('wvr.old', '{"settings":{"steering":"drag"}}'); } });
    assert.equal(await old.evaluate(() => window.wvr.hooks.input.mode), 'drag', 'chosen before there was a Tune card');
  });

  test('the Tune card changes the game behind it at once, and the phone keeps it', async (t) => {
    const page = await open(t);
    const tune = async (...keys) => { for (const key of keys) await page.tap(`[data-press="${key}"]`); };
    const now = () => page.evaluate(() => {
      const box = (id) => { const { x, width } = document.getElementById(id).getBoundingClientRect(); return [x, width]; };
      const { screens, run: { camera }, progress } = window.wvr.hooks;
      return { nitro: box('nitro'), left: box('left'), accent: getComputedStyle(document.documentElement).getPropertyValue('--glow'), far: screens.now.feel.far, camera: camera.feel.far, tune: progress.settings.tune };
    });
    await tune('openSettings', 'tune');
    const before = await now();
    assert.ok(before.nitro[1] > 40 && before.nitro[0] > LAND.width / 2, 'the buttons are seen behind the card');
    await tune('turn:size:1');
    assert.ok((await now()).nitro[1] > before.nitro[1] * 1.2);
    await tune('turn:left:1', 'turn:distance:-1', 'turn:accent:1', 'turn:shake:1');
    const after = await now();
    assert.ok(after.nitro[0] < 100 && after.left[0] > LAND.width / 2);
    assert.notEqual(after.accent, before.accent);
    assert.ok(after.far < 1 && after.camera === after.far);
    assert.deepEqual(after.tune, { size: 'L', left: true, distance: 1, shake: 3, accent: 1 });
    for (const base of [LAND, TALL]) { await page.setViewportSize(base); await page.waitForTimeout(200); await layout(page, 'the Tune card'); }
    await page.setViewportSize(LAND);
    // Moved to another phone in the line, and still there after the page was closed.
    await page.tap('#cards .main');
    assert.equal(await page.isVisible('#hud'), false);
    await tune('move');
    const line = await page.inputValue('#mine');
    await page.evaluate(() => { localStorage.clear(); });
    const other = await open(t, { name: 'sample' });
    await other.tap('#openSettings');
    await other.tap('[data-press=move]');
    await other.fill('#theirs', line);
    await other.tap('[data-press=use]');
    await other.reload();
    await other.waitForFunction(() => window.wvr?.ready, null, { timeout: 30000 });
    await other.tap('#start');
    assert.deepEqual(await other.evaluate(() => window.wvr.hooks.progress.settings.tune), after.tune);
    await race(other);
    assert.ok((await other.locator('#nitro').boundingBox()).x < 100, 'and it is so in a race');
    await tune('back', 'tune', 'normal');
    const last = await now();
    assert.deepEqual([last.tune, last.nitro, last.accent, last.far], [{}, before.nitro, before.accent, 1]);
  });

  test('the Tune card opens from a pause, over a race that stands still, and goes back to the pause', async (t) => {
    const page = await open(t);
    await race(page);
    await toGo(page);
    await until(page, 'me.speed > 10');
    await page.tap('#pause');
    await layout(page, 'pause');
    const now = () => page.evaluate(() => { const { state, run: { camera } } = window.wvr.hooks; return { steps: state.race.steps, back: camera.back, eye: [...camera.eye] }; });
    await page.tap('[data-press=tune]');
    await layout(page, 'the Tune card in a pause');
    const before = await now();
    await page.tap('[data-press="turn:distance:1"]');
    await page.tap('[data-press="turn:distance:1"]');
    await page.waitForFunction((back) => window.wvr.hooks.run.camera.back > back * 1.1, before.back, { timeout: 5000 });
    // One short shake for each touch.
    await page.tap('[data-press="turn:shake:1"]');
    assert.ok(await page.evaluate(() => window.wvr.hooks.run.camera.showing) > 0);
    await page.waitForFunction(() => window.wvr.hooks.run.camera.showing === 0, null, { timeout: 5000 });
    await page.tap('[data-press="turn:size:1"]');
    assert.equal((await now()).steps, before.steps, 'the race stands still');
    await page.tap('#cards .main');
    assert.ok(await page.isVisible('[data-press=resume]'));
    await page.tap('[data-press=resume]');
    await until(page, 'me.speed > 10');
    const box = await page.locator('#right').boundingBox();
    const hand = await fingers(page);
    await hand.press(1, '#right');
    await until(page, 'me.steer > 0.6');
    assert.ok(box.width > 80);
  });

  test('no setting of feel changes a race on the page', async (t) => {
    const prints = [];
    for (const v of [0.5, 0, 1]) {
      const of = structuredClone(game);
      for (const key of Object.keys(of.feel)) of.feel[key] = v;
      const page = await open(t, { of, name: `feel${v * 10}` });
      await driver(page, 'average'); // the same race each time
      await race(page);
      // With every frame seen, as in a real race, and the sparks, jolts and slow motion that belong to it.
      prints.push(await page.evaluate(() => {
        const { hooks } = window.wvr;
        const { run, state } = hooks;
        hooks.state.hidden = true;
        run.slowly = (seconds) => { run.slowFor = seconds * run.feel().slow_motion; };
        for (let i = 0; i < 60000 && state.race.steps < 1500; i++) run.advance(1 / 60);
        return [state.race.steps, hooks.fingerprint()];
      }));
    }
    assert.equal(prints[0][0], 1500);
    assert.deepEqual(prints[1], prints[0]);
    assert.deepEqual(prints[2], prints[0]);
  });

  test('draws again after the phone takes the picture away', async (t) => {
    const page = await open(t);
    await race(page);
    await toGo(page);
    await page.evaluate(() => { window.cut = window.wvr.hooks.stage.gl.getExtension('WEBGL_lose_context'); window.cut.loseContext(); });
    await page.waitForFunction(() => window.wvr.hooks.state.lost);
    assert.equal(await page.evaluate(() => window.wvr.at), 'paused');
    await page.evaluate(() => window.cut.restoreContext());
    await page.waitForFunction(() => window.wvr.hooks.stage.ready && !window.wvr.hooks.state.lost, null, { timeout: 15000 });
    await page.tap('#cards .main');
    await until(page, 'me.speed > 5');
    assert.ok(await variety(page) > 40, 'the race is on screen again');
    assert.equal(await page.evaluate(() => window.wvr.hooks.stage.gl.getError()), 0);
    // And says so when it never comes back.
    await page.evaluate(() => { window.wvr.hooks.stage.gl.getExtension('WEBGL_lose_context').loseContext(); });
    await page.waitForSelector('text=can\'t draw this game', { timeout: 15000 });
  });

  test('names can never become part of the page', async (t) => {
    const nasty = '</script><script>window.hacked=1</script><img src=x onerror="window.hacked=1">__PK_GAME__ $& \'"';
    const of = structuredClone(game);
    of.title = nasty;
    of.cars[0].name = of.startCar = `${nasty} car`;
    for (const r of of.races) r.name = `${nasty} ${r.name}`;
    const page = await open(t, { of, name: 'nasty' });
    assert.equal(await page.title(), nasty);
    const [said, label] = await page.evaluate(() => [document.getElementById('name').textContent, document.getElementById('name').getAttribute('aria-label')]);
    assert.equal((label ?? said.replaceAll('\n', ' ')).toLowerCase(), nasty.toLowerCase(), 'the whole name, though there is little room for it');
    await layout(page, 'long names');
    await race(page);
    await driver(page, 'careful');
    await skip(page, "race.phase === 'finished'");
    await page.waitForSelector('#cards .spot');
    await layout(page, 'long names at the finish');
    assert.equal(await page.evaluate(() => window.hacked), undefined);
    assert.equal(await page.locator('img').count(), 0);
  });

  for (const [width, height] of [[568, 320], [667, 375], [1280, 720], [1920, 900], [360, 640], [412, 915]]) {
    test(`fits ${width}x${height}`, async (t) => {
      const page = await open(t, { size: { width, height } });
      await layout(page, 'garage');
      await page.tap('#openSettings');
      await layout(page, 'settings');
      await page.tap('[data-press=tune]');
      await layout(page, 'the Tune card');
      await page.tap('#cards .main');
      await page.tap('.card button:has(:text-is("Move progress"))');
      await layout(page, 'move progress');
      await page.tap('#cards .main');
      await page.tap('#cards .main');
      await race(page);
      await layout(page, 'race');
      await page.tap('#pause');
      await layout(page, 'pause');
    });
  }

  test('runs the race exactly as Node does', async (t) => {
    const page = await open(t);
    const there = await page.evaluate(() => {
      const { hooks } = window.wvr;
      hooks.driver('average');
      return new Promise((done) => { document.getElementById('go').click(); const wait = setInterval(() => {
        if (window.wvr.at !== 'race') return;
        clearInterval(wait);
        const { race: now } = hooks.state;
        hooks.skip(3000 - now.steps);
        done([hooks.fingerprint(), now.steps, now.seed]);
      }, 5); });
    });
    const here = createRace(game, 0, { seed: there[2], car: 0 });
    while (here.steps < there[1]) stepRace(here, drive(here, 0, 'average'));
    assert.equal(there[0], fingerprint(here));
  });

  test('stays within the drawing budget on every track', async (t) => {
    const of = structuredClone(game);
    for (const r of of.races) r.rivals = 7;
    const page = await open(t, { of, name: 'budget', full: true });
    for (let i = 0; i < of.tracks.length; i++) {
      if (i) { await page.tap('.card button:has(:text-is("Garage"))'); await page.tap('#raceNext'); }
      await race(page);
      const worst = await page.evaluate(() => {
        const { hooks } = window.wvr;
        const { run, stage } = hooks;
        hooks.driver('average');
        const most = { calls: 0, triangles: 0 };
        for (let n = 0; n < 170; n++) {
          hooks.skip(n < 40 ? 6 : 26);
          run.advance(1 / 60);
          stage.draw(run.scene, 0);
          most.calls = Math.max(most.calls, stage.stats.calls);
          most.triangles = Math.max(most.triangles, stage.stats.triangles);
        }
        hooks.driver(null);
        return most;
      });
      t.diagnostic(`${of.tracks[i].name}: ${worst.calls} calls, ${worst.triangles} triangles`);
      assert.ok(worst.calls < 60 && worst.triangles < 70000, `${of.tracks[i].name}: ${JSON.stringify(worst)}`);
      if (!await page.locator('#cards:not([hidden])').count()) { await page.waitForTimeout(100); if (await page.isVisible('#pause')) await page.tap('#pause'); }
      await page.waitForSelector('.card button:has(:text-is("Garage"))');
    }
  });

  test('tests the phone in a real race and gives the line', async (t) => {
    const page = await open(t, { query: '?testSeconds=2' });
    await page.tap('#openSettings');
    await page.tap('.card button:has(:text-is("Test my phone"))');
    await page.waitForSelector('text=Send this line', { timeout: 40000 });
    await layout(page, 'test card');
    assert.match(await page.inputValue('.line'), /^WVR v7 fps=\d+ p95=\d+ ready=\d+\.\ds size=\d+x\d+\/\d saves=(new|kept) gl=ok audio=ok$/);
    await page.tap('#cards .main');
    await at(page, 'menu');
    assert.match(await page.textContent('#total'), /^0 \//, 'a test wins no stars');
  });

  test('a finger that is pulled away from the pause button does not pause', async (t) => {
    const page = await open(t);
    await race(page);
    await page.waitForFunction(() => !document.querySelector('#pause').getAnimations({ subtree: true }).length); // it has come in
    const hand = await fingers(page);
    await page.evaluate(() => document.querySelector('#pause').addEventListener('pointerdown', () => { window.pressed = true; }));
    await hand.press(3, '#pause');
    await hand.move(3, -90);
    await hand.lift(3);
    await page.waitForTimeout(120);
    assert.ok(await page.evaluate(() => window.pressed), 'the finger was on it');
    assert.equal(await page.evaluate(() => window.wvr.at), 'race');
    await page.tap('#pause');
    assert.equal(await page.evaluate(() => window.wvr.at), 'paused');
  });

  test('a thumb that lands during a press on pause does not take the press away', async (t) => {
    const page = await open(t);
    await race(page);
    await page.waitForFunction(() => !document.querySelector('#pause').getAnimations({ subtree: true }).length); // it has come in
    const hand = await fingers(page);
    await hand.press(3, '#pause');
    await hand.press(4, '#right');
    // The finger on pause goes up first, while the thumb stays.
    await hand.up(3);
    await page.waitForFunction(() => window.wvr.at === 'paused', null, { timeout: 3000 });
  });

  test('starts in a browser that cannot count letters, with sounds as loud as the game says', async (t) => {
    const of = compile([...files, { name: 'mine.wv', text: 'sound { volume: 0 }' }]).game;
    const page = await open(t, { of, name: 'quiet', init: () => { delete Intl.Segmenter; } });
    const sound = () => page.evaluate(() => window.wvr.hooks.sound.effects.gain.value);
    assert.equal(await sound(), 0);
    await page.tap('#openSettings');
    await page.tap('[data-press="turn:sound"]');
    await page.waitForFunction(() => window.wvr.hooks.sound.effects.gain.value > 0.9);
    await page.reload();
    await page.waitForFunction(() => window.wvr?.ready, null, { timeout: 30000 });
    assert.equal(await page.evaluate(() => window.wvr.hooks.progress.settings.sound), true, 'the phone keeps what was chosen');
  });

  test('a jump in time leaves no word from before it, and the word at the end stands alone', async (t) => {
    const page = await open(t);
    await race(page);
    const words = () => page.evaluate(() => Object.fromEntries(['big', 'say'].map((id) => [id, document.getElementById(id).getAnimations().length])));
    await toGo(page);
    assert.equal((await words()).big, 0, 'Go! is over');
    await driver(page, 'careful');
    await skip(page, 'me.finishedAt > 0');
    assert.equal((await words()).big, 1, 'the word at the end is there');
  });

  test('a phone test that is stopped says so and leads back to the garage', async (t) => {
    const page = await open(t);
    const ways = {
      'the pause button': () => page.tap('#pause'),
      Back: () => page.evaluate(() => history.back()),
      'another app': () => page.evaluate(() => {
        for (const hidden of [true, false]) {
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
          document.dispatchEvent(new Event('visibilitychange'));
        }
      }),
      'a lost picture': () => page.evaluate(() => {
        const cut = window.wvr.hooks.stage.gl.getExtension('WEBGL_lose_context');
        cut.loseContext();
        setTimeout(() => cut.restoreContext(), 300);
      }),
    };
    for (const [name, stop] of Object.entries(ways)) {
      await page.tap('#openSettings');
      await page.tap('.card button:has(:text-is("Test my phone"))');
      await at(page, 'race');
      await toGo(page);
      await stop();
      await page.waitForSelector('text=Test stopped', { timeout: 3000 }).catch(() => assert.fail(`nothing said after ${name}`));
      await page.waitForFunction(() => !window.wvr.hooks.state.lost && window.wvr.hooks.stage.ready);
      await page.tap('#cards .main');
      await at(page, 'menu');
      assert.equal(await page.evaluate(() => window.wvr.hooks.run.driver), null, name);
    }
    await race(page);
    await toGo(page);
    await until(page, 'me.speed > 5');
  });

  test('nothing goes on behind the result of a phone test', async (t) => {
    const page = await open(t, { query: '?testSeconds=1' });
    await page.tap('#openSettings');
    await page.tap('.card button:has(:text-is("Test my phone"))');
    await page.waitForSelector('text=Send this line', { timeout: 40000 });
    const heard = await page.evaluate(async () => {
      const { run, sound } = window.wvr.hooks;
      const before = run.race.steps;
      const drive = sound.drive.bind(sound);
      let loud = 0;
      sound.drive = (car, quiet, ...more) => { if (!quiet) loud++; drive(car, quiet, ...more); };
      await new Promise((done) => setTimeout(done, 700));
      sound.drive = drive;
      return [run.race.steps - before, loud];
    });
    assert.deepEqual(heard, [0, 0], 'steps and engine sounds after the test');
    // Even a race that ran on to its end would leave nothing behind.
    await page.evaluate(() => { const { run } = window.wvr.hooks; for (let i = 0; i < 40000 && run.race.phase !== 'finished'; i++) { run.driver = 'careful'; run.step(); } });
    assert.deepEqual(await page.evaluate(() => window.wvr.hooks.progress.races), {});
  });

  /** Makes every frame seem `ms` long, however fast this computer is. */
  const frames = (page, ms) => page.evaluate((step) => {
    const real = window.realFrame ??= window.requestAnimationFrame.bind(window);
    let time = performance.now();
    window.requestAnimationFrame = (act) => real(() => act(time += step));
  }, ms);

  test('a phone test passes at 50 frames a second and not below', async (t) => {
    for (const [ms, words] of [[18, /runs this well/], [25, /had some trouble/]]) {
      const page = await open(t, { query: '?testSeconds=1' });
      await frames(page, ms);
      await page.tap('#openSettings');
      await page.tap('.card button:has(:text-is("Test my phone"))');
      await page.waitForSelector('text=Send this line', { timeout: 40000 });
      assert.match(await page.textContent('.card h2'), words, `${ms} ms a frame`);
    }
  });

  test('a change of drawing size never shows an empty picture', async (t) => {
    const page = await open(t);
    await page.waitForFunction(() => !window.wvr.hooks.state.making);
    const light = await page.evaluate(async () => {
      const { stage, quality } = window.wvr.hooks;
      const { gl } = stage;
      const real = window.requestAnimationFrame.bind(window);
      const seen = [];
      let n = 0;
      quality.note = () => { n++; if (n % 5) return false; quality.scale = quality.scale > 0.8 ? 0.7 : 0.9; return true; };
      const dot = new Uint8Array(4 * 64);
      window.requestAnimationFrame = (act) => real((now) => {
        act(now);
        // What this frame leaves on the canvas is what the player sees.
        gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 8, 8, gl.RGBA, gl.UNSIGNED_BYTE, dot);
        seen.push(`${gl.drawingBufferWidth}:${dot.some((v, i) => i % 4 < 3 && v > 8)}`);
      });
      await new Promise((done) => { const wait = setInterval(() => { if (seen.length > 24) { clearInterval(wait); done(); } }, 20); });
      return seen;
    });
    assert.ok(new Set(light.map((v) => v.split(':')[0])).size > 1, 'the size changed');
    assert.deepEqual(light.filter((v) => v.endsWith('false')), []);
  });

  test('making the sounds never lowers the quality', async (t) => {
    const page = await open(t, { init: () => {
      const real = OfflineAudioContext.prototype.startRendering;
      OfflineAudioContext.prototype.startRendering = async function held() { await new Promise((done) => { window.release = done; }); return real.call(this); };
    } });
    const now = () => page.evaluate(() => [window.wvr.hooks.quality.scale, window.wvr.hooks.quality.level]);
    await page.waitForFunction(() => window.release, null, { timeout: 15000 });
    await page.evaluate(() => window.wvr.hooks.quality.hold(0.9, 0));
    await page.evaluate(() => { window.wvr.hooks.quality.held = false; });
    await frames(page, 40);
    await page.waitForTimeout(1500);
    assert.deepEqual(await now(), [0.9, 0], 'while the music is being made');
    await page.evaluate(() => window.release());
    await page.waitForFunction(() => window.wvr.hooks.quality.scale < 0.9, null, { timeout: 15000 }); // and then it counts
  });

  test('smoke that cannot be seen is not drawn', async (t) => {
    const page = await open(t);
    /** Whether a puff so far before the eye reaches a single point of the picture. */
    const drawn = (far, dark) => page.evaluate(async ([ahead, hides]) => {
      const { stage, state, run } = window.wvr.hooks;
      const { gl, effects } = stage;
      state.busy = true; // the page draws nothing meanwhile
      const { camera } = run;
      const at = [0, 1, 2].map((i) => camera.eye[i] + camera.forward[i] * ahead);
      effects.clear(); effects.begin();
      effects.puff(0, ...at, 0, 0, 0, 0.3, 1, 1, 0.8, 0.8, 0.8, hides);
      effects.update(0.3);
      const query = gl.createQuery();
      gl.disable(gl.DEPTH_TEST);
      gl.beginQuery(gl.ANY_SAMPLES_PASSED, query);
      effects.drawPuffs(gl, stage.programs, stage.stats);
      gl.endQuery(gl.ANY_SAMPLES_PASSED);
      gl.flush();
      while (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) await new Promise((done) => setTimeout(done, 10));
      state.busy = false;
      return Boolean(gl.getQueryParameter(query, gl.QUERY_RESULT));
    }, [far, dark]);
    assert.equal(await drawn(9, 0.3), true, 'nine metres away');
    assert.equal(await drawn(1.2, 0.3), false, 'right before the eye');
  });

  test('a new player is told one thing at a time, and only what they can do now', async (t) => {
    const page = await open(t);
    await race(page);
    await toGo(page);
    const words = await page.evaluate(() => {
      const { run, state } = window.wvr.hooks;
      const me = state.race.cars[0];
      state.busy = true;
      const now = [];
      const hint = document.getElementById('hint');
      const shown = () => (document.getElementById('hintBox').getAnimations().length ? hint.textContent : '');
      const say = (time, change = {}, steer = 0) => {
        state.race.time = time;
        Object.assign(me, { nitro: 0, burst: 0, drift: 0 }, change);
        run.input.now.steer = steer;
        run.lesson(me);
        now.push(shown());
      };
      say(2); say(9, { nitro: 0.6 }); say(10, {}, 1); say(10.2); say(12); say(12.2, {}, 1); say(13, { drift: 1 }, 1); say(15, { drift: 1 }, 1);
      say(16); say(17, { nitro: 0.6, burst: 1 }); say(18, { nitro: 0.6 }); say(19, { nitro: 0.5, burst: 1 }); say(20, { nitro: 0.5 });
      state.busy = false;
      return now;
    });
    assert.match(words[0], /^Hold an arrow to steer/);
    assert.equal(words[1], words[0], 'nothing else until the player has steered');
    assert.deepEqual(words.slice(2, 5), ['', '', ''], 'gone once they steer, and no word of drifting while the car goes straight');
    assert.match(words[5], /^Hold Drift/);
    assert.deepEqual(words.slice(7, 10), ['', '', ''], 'no word of nitro while there is none, nor while it burns');
    assert.match(words[10], /again[^]*yellow/, 'said when the next nitro is ready');
    assert.deepEqual(words.slice(11), ['', '']);
  });

  test('nothing lies on the word that ends the race, and a word that flashes up is never under a part of the screen', async (t) => {
    for (const base of Object.keys(STYLES)) for (const size of [LAND, TALL]) {
      const page = await open(t, { size, name: 'words', of: compile([...files, { name: 'style.wv', text: `style { base: ${base} }` }]).game });
      await race(page);
      await toGo(page);
      const seen = await page.evaluate(() => {
        const { run, state } = window.wvr.hooks;
        state.busy = true;
        const box = (el) => { const { left, top, right, bottom } = el.getBoundingClientRect(); return [left, top, right, bottom]; };
        const [say, big] = ['say', 'big'].map((id) => document.getElementById(id));
        const moving = (el) => el.getAnimations().length > 0;
        run.hud.say('Double flip!', '#7cffa0', 3);
        for (const one of say.getAnimations({ subtree: true })) { one.pause(); one.currentTime = 300; }
        const word = box(say.firstElementChild ?? say);
        const parts = ['placeNo', 'lap', 'clock', 'speedNo', 'map', 'pause', 'left', 'right', 'drift', 'nitro'].map((id) => [id, box(document.getElementById(id))]);
        run.hud.last('Finish');
        const after = [moving(say), moving(big), moving(document.getElementById('hintBox'))];
        run.hud.say('Knockout!', '#fff', 9);
        state.busy = false;
        return { word, parts, after, late: moving(say) };
      });
      const under = seen.parts.filter(([, [l, tp, r, b]]) => l < seen.word[2] - 2 && seen.word[0] + 2 < r && tp < seen.word[3] - 2 && seen.word[1] + 2 < b).map(([id]) => id);
      assert.deepEqual(under, [], `${base} ${size.width}`);
      assert.deepEqual(seen.after, [false, true, false], base);
      assert.equal(seen.late, false, base);
    }
  });

  test('the numbers before the start never lie on a large speed, which is back when the race runs', async (t) => {
    for (const size of [{ width: 800, height: 360 }, { width: 667, height: 320 }]) {
      const page = await open(t, { size, name: 'count', of: compile([...files, { name: 'style.wv', text: 'screen playing { speed: L }' }]).game });
      await race(page);
      const lying = await page.evaluate(async () => {
        const { run, state } = window.wvr.hooks;
        state.busy = true;
        const box = (el) => { const { left, top, right, bottom } = el.getBoundingClientRect(); return [left, top, right, bottom]; };
        const seen = () => {
          const [l, tp, r, b] = box(document.querySelector('#big > *') ?? document.getElementById('big'));
          return ['speedNo', 'bar'].filter((id) => {
            const el = document.getElementById(id);
            const [x, y, right, low] = box(el);
            return x < r && right > l && y < b && low > tp && getComputedStyle(el.closest('.part')).opacity !== '0';
          });
        };
        document.querySelectorAll('#hud .part').forEach((el) => el.getAnimations().forEach((one) => one.finish()));
        run.hud.count('3');
        const under = seen();
        run.hud.count('Go!');
        await new Promise((done) => { setTimeout(done, 1300); });
        const back = getComputedStyle(document.getElementById('speedNo').closest('.part')).opacity;
        state.busy = false;
        return [under, back];
      });
      assert.deepEqual(lying, [[], '1'], `${size.width}`);
    }
  });

  test('the finish builds up: the place, then star after star, and the buttons last', async (t) => {
    for (const base of Object.keys(STYLES)) {
      const page = await open(t, { name: 'finish', of: compile([...files, { name: 'style.wv', text: `style { base: ${base} }` }]).game });
      // With a driver before the start, the race is the same each time, and this one is won.
      await driver(page, 'careful');
      await race(page);
      await toGo(page);
      await skip(page, "race.phase === 'finished'");
      const starts = await (await page.waitForFunction(() => {
        const main = document.querySelector('#cards .main');
        if (!main) return null;
        // The seconds before a part comes, whether it moves itself, or what it stands on or holds does.
        const when = (el) => {
          const near = [el, ...el.querySelectorAll('*')];
          for (let up = el.parentElement; up && up.id !== 'cards'; up = up.parentElement) near.push(up);
          return Math.max(...near.flatMap((one) => one.getAnimations()).map((one) => one.effect.getTiming().delay));
        };
        return { place: when(document.querySelector('#cards :is(.spot, .stamp)')), stars: [...document.querySelectorAll('#cards .won')].map(when), main: when(main) };
      }, null, { polling: 'raf' })).jsonValue();
      const all = [starts.place, ...starts.stars, starts.main];
      assert.equal(starts.stars.length, 3, base);
      for (let i = 1; i < all.length; i++) assert.ok(all[i] > all[i - 1], `${base}: ${all}`);
      assert.deepEqual(starts.stars.slice(1).map((one, i) => Math.round(one - starts.stars[i])), [250, 250], base);
    }
  });

  for (const [way, size] of [['wide', LAND], ['tall', TALL], ['small', { width: 360, height: 640 }]]) {
    test(`the whole car is in the picture in the garage and at the start, ${way}`, async (t) => {
      const page = await open(t, { size });
      await page.evaluate(([wide, long]) => {
        const { stage, state } = window.wvr.hooks;
        const draw = stage.draw.bind(stage);
        window.edges = {};
        stage.draw = (scene, level) => {
          draw(scene, level);
          const view = scene.views[0];
          const most = window.edges[state.at] ??= { x: 0, y: 0, n: 0 };
          const m = stage.view;
          for (let c = 0; c < 8; c++) {
            const p = [0, 1, 2].map((i) => view.pos[i] + view.right[i] * (c & 1 ? 1 : -1) * wide / 2 + view.forward[i] * (c & 2 ? 1 : -1) * long / 2 + view.up[i] * (c & 4 ? 1.2 : 0));
            const at = (r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r];
            most.x = Math.max(most.x, Math.abs(at(0) / at(3))); most.y = Math.max(most.y, Math.abs(at(1) / at(3)));
          }
          most.n++;
        };
      }, [CAR_WIDTH, CAR_LENGTH]);
      // Once round the car.
      await frames(page, 100);
      await page.waitForFunction(() => window.edges.menu?.n > 330, null, { timeout: 25000 });
      await frames(page, 16.7);
      const garage = await page.evaluate(() => { const { menu } = window.edges; window.edges = {}; return menu; });
      assert.ok(garage.x < 1 && garage.y < 1, `garage: ${JSON.stringify(garage)}`);
      await race(page);
      await until(page, "race.phase === 'racing' || race.steps > 170");
      const { race: start } = await page.evaluate(() => window.edges);
      assert.ok(start.x < 1 && start.y < 1, `start: ${JSON.stringify(start)}`);
    });
  }

  test('less movement keeps the camera calm', async (t) => {
    const page = await open(t);
    const wander = async () => {
      await race(page);
      await driver(page, 'careful');
      await toGo(page);
      const sum = await page.evaluate(() => {
        const { run } = window.wvr.hooks;
        window.wvr.hooks.state.paused = true;
        run.race.cars[0].nitro = 1;
        run.camera.jolt(1);
        let moved = 0;
        for (let i = 0; i < 240; i++) {
          run.advance(1 / 60);
          if (i > 20) moved = Math.max(moved, run.camera.wide);
        }
        window.wvr.hooks.state.paused = false;
        return [moved, run.camera.shake];
      });
      await driver(page, null);
      await page.tap('#pause');
      await page.tap('.card button:has(:text-is("Garage"))');
      return sum;
    };
    const lively = await wander();
    await page.tap('#openSettings');
    await page.tap('[aria-label="Less movement"]');
    await page.tap('#cards .main');
    const calm = await wander();
    assert.ok(calm[0] < lively[0] - 0.03, `${calm} against ${lively}`);
  });

  for (const [way, size] of [['wide', LAND], ['tall', TALL]]) {
    test(`pictures, ${way}`, async (t) => {
      const of = structuredClone(game);
      of.looks.neon_night.weather = 'rain';
      const page = await open(t, { of, size, name: `shots-${way}`, full: true, start: false });
      const shot = async (name) => { await page.screenshot({ path: fileURLToPath(new URL(`${way}-${name}.png`, shots)) }); };
      await page.tap('#start');
      await at(page, 'menu');
      await page.waitForTimeout(900);
      await shot('menu');
      await race(page);
      await until(page, 'race.steps > 60');
      await shot('start');
      await toGo(page);
      await driver(page, 'careful');
      await skip(page, 'me.drift && me.s > 200');
      await page.waitForTimeout(700);
      await shot('drift');
      await skip(page, 'me.burst === 3');
      await page.waitForTimeout(500);
      await shot('nitro');
      await skip(page, 'me.air && me.air.height > 0.6');
      await page.waitForTimeout(350);
      await shot('jump');
      await skip(page, "race.phase === 'finished'");
      await page.waitForSelector('#cards .spot');
      await page.waitForTimeout(1500);
      await shot('finish');
      await page.tap('.card button:has(:text-is("Garage"))');
      await race(page, 3);
      await toGo(page);
      await skip(page, 'me.s > 130');
      await page.waitForTimeout(500);
      await shot('night-rain');
      assert.ok(await variety(page) > 60);
    });
  }

  test('starts on a phone whose browser cannot draw round corners by itself', async (t) => {
    const page = await open(t, { name: 'corners', init: () => { delete CanvasRenderingContext2D.prototype.roundRect; } });
    await race(page);
  });

  for (const base of Object.keys(STYLES)) {
    test(`the style ${base} is whole on both ways to hold a phone, and stands where the kit draws it`, async (t) => {
      const { game: styled } = compile([...files, { name: 'style.wv', text: `style { base: ${base} }` }]);
      const page = await open(t, { of: styled, name: `style-${base}`, size: { width: 800, height: 360 } });
      assert.deepEqual(await page.evaluate(() => [...document.fonts].map(({ family, status }) => `${family} ${status}`).sort()), ['wv-display loaded', 'wv-text loaded']);
      for (const [width, height] of [[800, 360], [360, 800]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(300);
        await layout(page, `${base} garage ${width}x${height}`);
        const onPage = await page.evaluate(() => window.wvr.hooks.screens.shown.get('menu').placed.parts.map(({ name, box }) => [name, box]));
        const inKit = placeScreen(styled, 'menu', buildersOf(styled, false, { stars: 0, won: 0, best: 0 }).menu, [width, height]).placed.parts;
        assert.deepEqual(onPage.map(([name]) => name).sort(), inKit.map(({ name }) => name).sort());
        for (const [name, box] of onPage) {
          const other = inKit.find((part) => part.name === name).box;
          for (let i = 0; i < 4; i++) assert.ok(Math.abs(box[i] - other[i]) <= 2, `${base} ${name} ${width}x${height}: ${box} on the page, ${other} in the kit`);
        }
        await page.tap('#openSettings');
        await layout(page, `${base} settings ${width}x${height}`);
        await page.tap('[data-press=tune]');
        await layout(page, `${base} Tune card ${width}x${height}`);
        await page.tap('#cards .main');
        await page.tap('#cards .main');
      }
      await page.setViewportSize({ width: 800, height: 360 });
      await race(page);
      await layout(page, `${base} race`);
      await page.setViewportSize({ width: 360, height: 800 });
      await page.waitForTimeout(300);
      await layout(page, `${base} race, upright`);
      await page.tap('#pause');
      await layout(page, `${base} pause, upright`);
      await page.setViewportSize({ width: 800, height: 360 });
      await page.waitForTimeout(300);
      await layout(page, `${base} pause`);
    });
  }

  for (const base of [null, ...Object.keys(STYLES)]) {
    test(`after the phone is turned, every button still does what stands on it, ${base ?? 'without a style'}`, async (t) => {
      const { game: styled } = base ? compile([...files, { name: 'style.wv', text: `style { base: ${base} }` }]) : { game };
      const ways = [{ width: 360, height: 800 }, { width: 800, height: 360 }];
      for (const [first, then] of [ways, [...ways].reverse()]) {
        const way = `${base}, opened ${first.width}x${first.height}`;
        const page = await open(t, { of: styled, name: `turn-${base}`, size: first });
        const turn = async (size) => { await page.setViewportSize(size); await page.waitForTimeout(300); };
        const pressed = async (when) => {
          const session = await page.context().newCDPSession(page);
          const seen = {};
          for (const id of ['left', 'right', 'drift', 'nitro']) {
            // What a finger finds is the word or the arrow on the button, not what the page calls it.
            const [x, y] = await page.evaluate((name) => {
              const words = { drift: 'Drift', nitro: 'Nitro' }[name];
              const el = words ? [...document.querySelectorAll('#hud .pad span')].find((one) => one.textContent === words) : document.getElementById(name);
              const r = el.getBoundingClientRect();
              return [r.x + r.width / 2, r.y + r.height / 2];
            }, id);
            await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
            seen[id] = await page.evaluate(() => { const { steer, brake, nitro } = window.wvr.hooks.input.now; return [steer, brake, nitro, [...document.querySelectorAll('#hud .pad.on')].map((el) => el.textContent || el.id).join()]; });
            await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          }
          assert.deepEqual(seen, { left: [-1, false, false, 'left'], right: [1, false, false, 'right'], drift: [0, true, false, 'Drift'], nitro: [0, false, true, 'Nitro'] }, `${way}, ${when}`);
          const full = await page.evaluate(() => {
            const { hud, race } = window.wvr.hooks.run;
            Object.assign(race.cars[0], { nitro: 0.7, burst: 0 });
            hud.update(race, 1);
            const pad = [...document.querySelectorAll('#hud .pad')].find((el) => el.textContent === 'Nitro');
            return pad.querySelector('.run').style.strokeDasharray;
          });
          assert.match(full, /^70/, `the ring round Nitro, ${way}, ${when}`);
        };
        await turn(then);
        const names = () => page.evaluate(() => ['carName', 'raceName'].map((id) => document.getElementById(id).textContent.toLowerCase()));
        const was = await names();
        await page.tap('#carNext');
        const [car] = await names();
        assert.notEqual(car, was[0], way);
        await page.tap('#carBack');
        await page.tap('#raceNext');
        const [same, other] = await names();
        assert.ok(same === was[0] && other !== was[1], way);
        await page.tap('#raceBack');
        assert.deepEqual(await names(), was, way);
        await race(page);
        await toGo(page);
        await driver(page, null);
        await pressed('turned in the garage');
        await turn(first);
        await pressed('turned back in the race');
        await turn(then);
        await pressed('turned again');
        await page.tap('#pause');
        await at(page, 'paused');
        await turn(first);
        await page.tap('#cards [data-press=resume]');
        await at(page, 'race');
        await pressed('turned on pause');
      }
    });
  }

  test('the file is small', async () => {
    const size = Buffer.byteLength(buildGame(game, { gameId: 'sample', version: 1 }));
    assert.ok(size < 400 * 1024, `${size} bytes`);
  });
});
