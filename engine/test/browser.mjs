// Plays the finished page in Chrome with real touches.
// Pictures of the main moments go to dist/shots/.

import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { compile } from '../src/lang.mjs';
import { buildGame } from '../src/page.mjs';
import { drive } from '../src/drivers.mjs';
import { createRace, fingerprint, stepRace } from '../src/sim.mjs';

const dist = new URL('../dist/', import.meta.url);
const shots = new URL('shots/', dist);
const LAND = { width: 844, height: 390 };
const TALL = { width: 390, height: 844 };

const files = [];
for (const name of await readdir(new URL('../sample/', import.meta.url))) {
  if (name.endsWith('.kl')) files.push({ name, text: await readFile(new URL(`../sample/${name}`, import.meta.url), 'utf8') });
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
  await page.waitForFunction(() => window.pkr?.ready, null, { timeout: 30000 });
  if (full) await page.evaluate(() => { window.pkr.hooks.quality.hold(1, 0); dispatchEvent(new Event('resize')); });
  if (start) { await page.tap('#start'); await at(page, 'menu'); }
  return page;
}
const at = (page, where) => page.waitForFunction((w) => window.pkr.at === w, where, { timeout: 15000 });
/** Waits until something is true of the race. */
const until = (page, js, timeout = 30000) => page.waitForFunction((text) => {
  const { race } = window.pkr.hooks.state;
  return new Function('race', 'me', `return ${text}`)(race, race.cars[0]);
}, js, { timeout, polling: 30 });
const skip = (page, js, most = 40000) => page.evaluate(([text, n]) => window.pkr.hooks.skip(n, new Function('race', 'me', `return ${text}`)), [js, most]);
const driver = (page, style) => page.evaluate((s) => window.pkr.hooks.driver(s), style);
const me = (page, key) => page.evaluate((k) => window.pkr.hooks.state.race.cars[0][k], key);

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
    assert.equal(await page.evaluate(() => window.pkr.at), 'race');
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
    await page.evaluate(() => { window.pkr.hooks.state.race.cars[0].nitro = 1; });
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
    assert.equal(await page.evaluate(() => window.pkr.hooks.state.raceIndex), 1);
    await page.reload();
    await page.waitForFunction(() => window.pkr?.ready);
    await page.tap('#start');
    await at(page, 'menu');
    assert.match(await page.textContent('#total'), new RegExp(`★ ${stars} / 24`));
    assert.equal(await page.evaluate(() => window.pkr.result().saves), 'kept');
  });

  test('steers by buttons, drag, tilt and keys', async (t) => {
    const page = await open(t);
    const turnsTo = (value) => page.waitForFunction((v) => Math.abs(window.pkr.hooks.input.now.steer - v) < 0.05, value, { timeout: 5000 });
    const choose = async (name) => {
      await page.tap('#openSettings');
      await page.tap(`.pick button:text-is("${name}")`);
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
    await page.tap('.card button:text-is("Garage")');
    await choose('Tilt');
    await race(page);
    const lean = (gamma, beta) => page.evaluate(([g, b]) => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { gamma: g, beta: b, alpha: 0 })), [gamma, beta]);
    const turned = await page.evaluate(() => screen.orientation.angle);
    await lean(turned ? 40 : 12, turned === 270 ? -12 : 12);
    await turnsTo(0.5);
    await lean(0, 0);
    await turnsTo(0);
    await hand.press(1, '#steer');
    assert.equal(await page.evaluate(() => window.pkr.hooks.input.now.brake), true, 'the free thumb drifts');
    await hand.lift(1);
    await page.keyboard.down('ArrowLeft');
    await turnsTo(-1);
    await page.keyboard.up('ArrowLeft');
    await turnsTo(0);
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
    const steps = await page.evaluate(() => window.pkr.hooks.state.race.steps);
    await page.waitForFunction(() => window.pkr.hooks.sound.state === 'suspended');
    await hide(false);
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => window.pkr.at), 'paused');
    assert.equal(await page.evaluate(() => window.pkr.hooks.state.race.steps), steps);
    await layout(page, 'pause card');
    await page.tap('#cards .main');
    await until(page, `race.steps > ${steps + 5}`);
    await page.waitForFunction(() => window.pkr.hooks.sound.state === 'running');
  });

  test('moves progress by a line, and refuses a wrong one', async (t) => {
    const page = await open(t, { name: 'saves' });
    await race(page);
    await driver(page, 'careful');
    await skip(page, "race.phase === 'finished'");
    await page.waitForSelector('#cards .spot');
    await driver(page, null);
    await page.tap('.card button:text-is("Garage")');
    const total = await page.textContent('#total');
    const lineOf = async (p) => { await p.tap('#openSettings'); await p.tap('.card button:text-is("Move progress")'); return p.inputValue('.line >> nth=0'); };
    const line = await lineOf(page);
    assert.match(line, /^PKR-[0-9a-z._-]+$/);
    const other = await open(t, { name: 'saves' });
    assert.match(await other.textContent('#total'), /★ 0/);
    await lineOf(other);
    await other.fill('.line >> nth=1', line.replace(/\.3\./, '.2.').replace(/.$/, (c) => (c === 'a' ? 'b' : 'a')));
    await other.tap('.card button:text-is("Use this line")');
    assert.match(await other.textContent('.card .note'), /isn't right/);
    assert.match(await other.textContent('#total'), /★ 0/);
    await other.fill('.line >> nth=1', ` ${line.slice(0, 20)}\n${line.slice(20)} `);
    await other.tap('.card button:text-is("Use this line")');
    assert.match(await other.textContent('.card .note'), /moved/);
    assert.equal(await other.textContent('#total'), total);
  });

  test('plays on where nothing can be kept, and with a spoiled save', async (t) => {
    const shut = await open(t, { name: 'shut', init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('shut'); } }); } });
    assert.equal(await shut.evaluate(() => window.pkr.result().saves), 'blocked');
    await shut.tap('#openSettings');
    assert.match(await shut.textContent('.card'), /won't be kept/);
    const spoiled = await open(t, { name: 'spoiled', init: () => { localStorage.setItem('pkr.spoiled', '{"car":99,"races":{"x":3},"settings":{"steering":"feet","sound":7}}'); } });
    assert.equal(await spoiled.textContent('#carName'), 'Comet');
    assert.equal(await spoiled.evaluate(() => window.pkr.hooks.progress.settings.steering), 'buttons');
  });

  test('draws again after the phone takes the picture away', async (t) => {
    const page = await open(t);
    await race(page);
    await toGo(page);
    await page.evaluate(() => { window.cut = window.pkr.hooks.stage.gl.getExtension('WEBGL_lose_context'); window.cut.loseContext(); });
    await page.waitForFunction(() => window.pkr.hooks.state.lost);
    assert.equal(await page.evaluate(() => window.pkr.at), 'paused');
    await page.evaluate(() => window.cut.restoreContext());
    await page.waitForFunction(() => window.pkr.hooks.stage.ready && !window.pkr.hooks.state.lost, null, { timeout: 15000 });
    await page.tap('#cards .main');
    await until(page, 'me.speed > 5');
    assert.ok(await variety(page) > 40, 'the race is on screen again');
    assert.equal(await page.evaluate(() => window.pkr.hooks.stage.gl.getError()), 0);
    // And says so when it never comes back.
    await page.evaluate(() => { window.pkr.hooks.stage.gl.getExtension('WEBGL_lose_context').loseContext(); });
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
    assert.equal(await page.textContent('#name'), nasty);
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
      await page.tap('.card button:text-is("Move progress")');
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
      const { hooks } = window.pkr;
      hooks.driver('average');
      return new Promise((done) => { document.getElementById('go').click(); const wait = setInterval(() => {
        if (window.pkr.at !== 'race') return;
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
      if (i) { await page.tap('.card button:text-is("Garage")'); await page.tap('#raceNext'); }
      await race(page);
      const worst = await page.evaluate(() => {
        const { hooks } = window.pkr;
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
      await page.waitForSelector('.card button:text-is("Garage")');
    }
  });

  test('tests the phone in a real race and gives the line', async (t) => {
    const page = await open(t, { query: '?testSeconds=2' });
    await page.tap('#openSettings');
    await page.tap('.card button:text-is("Test my phone")');
    await page.waitForSelector('text=Send this line', { timeout: 40000 });
    await layout(page, 'test card');
    assert.match(await page.inputValue('.line'), /^PKR v7 fps=\d+ p95=\d+ ready=\d+\.\ds size=\d+x\d+\/\d saves=(new|kept) gl=ok audio=ok$/);
    await page.tap('#cards .main');
    await at(page, 'menu');
    assert.match(await page.textContent('#total'), /★ 0/, 'a test wins no stars');
  });

  test('less movement keeps the camera calm', async (t) => {
    const page = await open(t);
    const wander = async () => {
      await race(page);
      await driver(page, 'careful');
      await toGo(page);
      const sum = await page.evaluate(() => {
        const { run } = window.pkr.hooks;
        window.pkr.hooks.state.paused = true;
        run.race.cars[0].nitro = 1;
        run.camera.jolt(1);
        let moved = 0;
        for (let i = 0; i < 240; i++) {
          run.advance(1 / 60);
          if (i > 20) moved = Math.max(moved, run.camera.wide);
        }
        window.pkr.hooks.state.paused = false;
        return [moved, run.camera.shake];
      });
      await driver(page, null);
      await page.tap('#pause');
      await page.tap('.card button:text-is("Garage")');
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
      await page.tap('.card button:text-is("Garage")');
      await race(page, 3);
      await toGo(page);
      await skip(page, 'me.s > 130');
      await page.waitForTimeout(500);
      await shot('night-rain');
      assert.ok(await variety(page) > 60);
    });
  }

  test('the file is small', async () => {
    const size = Buffer.byteLength(buildGame(game, { gameId: 'sample', version: 1 }));
    assert.ok(size < 400 * 1024, `${size} bytes`);
  });
});
