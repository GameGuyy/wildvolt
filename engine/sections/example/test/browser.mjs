// Plays the finished page of the example in Chrome: what every section gets from the core works without racing.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const file = new URL('../../../dist/example.html', import.meta.url);
let browser;
before(async () => { browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] }); });
after(() => browser?.close());

/** `early` runs in the page before anything else, with `given`. */
async function open(t, { early, given, ...more } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, ...more });
  if (early) await context.addInitScript(early, given);
  const wrong = [];
  t.after(async () => { await context.close(); assert.deepEqual(wrong, []); });
  const page = await context.newPage();
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) wrong.push(m.text()); });
  page.on('pageerror', (e) => wrong.push(String(e.stack)));
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) wrong.push(r.url()); });
  await page.goto(`${file.href}?testSeconds=1`);
  await page.waitForFunction(() => window.wvr?.ready, null, { timeout: 30000 });
  await page.tap('#start');
  await at(page, 'menu');
  return page;
}
const at = (page, where) => page.waitForFunction((w) => window.wvr.at === w, where, { timeout: 30000 });

test('a level is played, won and kept', async (t) => {
  const page = await open(t);
  await page.tap('#go');
  await at(page, 'level');
  await page.evaluate(() => window.wvr.hooks.drive('careful'));
  await at(page, 'end');
  assert.match(await page.innerText('.card'), /^Lit/i);
  const stats = await page.evaluate(() => window.wvr.result());
  assert.ok(stats.calls > 0 && stats.calls < 10 && stats.triangles > 100, JSON.stringify(stats));
  await page.reload();
  await page.waitForFunction(() => window.wvr?.ready, null, { timeout: 30000 });
  await page.tap('#start');
  await at(page, 'menu');
  assert.match(await page.innerText('#levelNote'), /won/);
});

test('a touch counts, Back pauses, and the menu comes back', async (t) => {
  const page = await open(t);
  await page.tap('#go');
  await at(page, 'level');
  await page.touchscreen.tap(180, 600);
  await page.waitForFunction(() => window.wvr.hooks.round().used);
  await page.goBack();
  await at(page, 'paused');
  await page.getByRole('button', { name: 'Menu' }).tap();
  await at(page, 'menu');
  await page.tap('#levelNext');
  assert.equal(await page.innerText('#levelName'), 'Wet Night');
});

test('several fingers are told apart, and nothing is held after the page loses them', async (t) => {
  const page = await open(t);
  await page.tap('#go');
  await at(page, 'level');
  const seen = await page.evaluate(() => {
    const { controls } = window.wvr.hooks;
    const area = document.getElementById('touch');
    const told = [];
    controls.move = (touch, dx, dy) => told.push(`moved ${dx} ${dy}`);
    controls.up = (touch) => told.push(`lifted ${touch.at}`);
    const send = (kind, pointerId, clientX, clientY) => area.dispatchEvent(new PointerEvent(kind, { pointerId, clientX, clientY, bubbles: true, cancelable: true }));
    const held = () => [...controls.touches.values()].map((touch) => `${touch.area} ${touch.from} > ${touch.at}`).join('; ');
    send('pointerdown', 11, 40, 500);
    send('pointerdown', 12, 300, 500);
    send('pointermove', 11, 60, 490);
    told.push(held());
    send('pointerup', 11, 60, 490);
    send('pointermove', 11, 90, 490); // no longer down
    send('pointercancel', 12, 0, 0); // taken away: that is no lift
    told.push(held());
    send('pointerdown', 13, 5, 5);
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' }));
    told.push(`${held()} ${[...controls.keys]}`);
    dispatchEvent(new Event('blur'));
    told.push(`${held()}${[...controls.keys]}`);
    return told;
  });
  assert.deepEqual(seen, ['moved 20 -10', 'all 40,500 > 60,490; all 300,500 > 300,500', 'lifted 60,490', '', 'all 5,5 > 5,5 KeyA', '']);
});

test('tilting is felt, and a phone that cannot feel it says so', async (t) => {
  const page = await open(t);
  const tilts = await page.evaluate(() => {
    const { controls } = window.wvr.hooks;
    controls.feelTilt(true);
    const lean = (gamma) => { dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 0, gamma })); return controls.tilt; };
    const felt = [lean(12), lean(1), lean(-80)];
    controls.feelTilt(false);
    return [...felt, controls.tilt, lean(12)];
  });
  assert.deepEqual(tilts, [0.5, 0, -1, 0, 0]);
  await page.evaluate(() => new Promise((done) => {
    const { controls } = window.wvr.hooks;
    controls.onNoTilt = done;
    controls.feelTilt(true);
  }));
});

test('the phone shakes only when the person wants that', async (t) => {
  const page = await open(t, { early: () => { window.shaken = []; navigator.vibrate = (ms) => window.shaken.push(ms); } });
  await page.evaluate(() => { const { buzz, progress } = window.wvr.hooks; buzz(20); progress.settings.vibration = false; buzz(30); });
  assert.deepEqual(await page.evaluate(() => window.shaken), [20]);
});

test('a place that asks for nothing afterwards is entered too', async (t) => {
  const page = await open(t);
  await page.evaluate(() => window.wvr.hooks.enter('other', async () => {}));
});

test('a phone that wants less movement starts calm, until the person says otherwise', async (t) => {
  const page = await open(t, { reducedMotion: 'reduce' });
  const calm = () => page.evaluate(() => window.wvr.hooks.progress.settings.calm);
  assert.equal(await calm(), true);
  await page.tap('#openSettings');
  await page.getByRole('switch', { name: 'Less movement' }).tap();
  assert.equal(await calm(), false);
  await page.reload();
  await page.waitForFunction(() => window.wvr?.ready, null, { timeout: 30000 });
  assert.equal(await calm(), false);
});

test('in an app, the app keeps the progress', async (t) => {
  const shell = ({ kept, broken }) => {
    window.WildvoltShell = {
      load() { if (broken) throw new Error('shut'); return kept; },
      save(text) { if (broken) throw new Error('shut'); window.given = text; },
    };
  };
  const page = await open(t, { early: shell, given: { kept: null } });
  const text = await page.evaluate(() => window.given);
  assert.equal(JSON.parse(text).opens, 1);
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  const again = await open(t, { early: shell, given: { kept: text } });
  assert.equal(await again.evaluate(() => JSON.parse(window.given).opens), 2);
  assert.equal(await again.evaluate(() => window.wvr.result().saves), 'kept');
  const shut = await open(t, { early: shell, given: { broken: true } });
  assert.equal(await shut.innerText('#notice'), "Progress won't be kept in this browser.");
});

test('settings, moving progress and the phone test work', async (t) => {
  const page = await open(t);
  await page.tap('#openSettings');
  await page.getByRole('button', { name: 'Move progress' }).tap();
  assert.match(await page.inputValue('.line'), /^WVR-1-/);
  await page.getByRole('button', { name: /^back$/i }).tap();
  // The Tune card has the rows that this game obeys.
  await page.getByRole('button', { name: 'Make it yours' }).tap();
  assert.equal(await page.getByRole('button', { name: /, more$/ }).count(), 3);
  const { feel, accent } = await page.evaluate(() => window.wvr.hooks.screens.now);
  await page.getByRole('button', { name: 'Camera distance, more' }).tap();
  await page.getByRole('button', { name: 'Colour, more' }).tap();
  const now = await page.evaluate(() => window.wvr.hooks.screens.now);
  assert.ok(now.feel.far > feel.far && now.accent !== accent);
  await page.screenshot({ path: fileURLToPath(new URL('../../../dist/shots/example-tune.png', import.meta.url)) });
  await page.getByRole('button', { name: 'Done' }).tap();
  await page.getByRole('button', { name: 'Test my phone' }).tap();
  await page.waitForSelector('text=Send this line back to the chat', { timeout: 60000 });
  assert.match(await page.inputValue('.line'), /^WVR v1 fps=\d+/);
});

test('a lost picture comes back, and nothing of racing is in the page', async (t) => {
  const page = await open(t);
  await page.evaluate(async () => {
    const { stage, state } = window.wvr.hooks;
    const lose = stage.gl.getExtension('WEBGL_lose_context');
    lose.loseContext();
    await new Promise((done) => { setTimeout(done, 300); });
    lose.restoreContext();
    while (state.lost || !stage.ready) await new Promise((done) => { setTimeout(done, 30); });
  });
  await page.tap('#go');
  await at(page, 'level');
  assert.doesNotMatch(await readFile(file, 'utf8'), /\b(cars?|laps?|nitro|garage|drift|rivals?|racers?|uRoad)\b/i);
});
