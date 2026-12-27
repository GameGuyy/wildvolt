// Plays the finished page of the example in Chrome: what every section gets from the core works without racing.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const file = new URL('../../../dist/example.html', import.meta.url);
let browser;
before(async () => { browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] }); });
after(() => browser?.close());

async function open(t) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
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

test('settings, moving progress and the phone test work', async (t) => {
  const page = await open(t);
  await page.tap('#openSettings');
  await page.getByRole('button', { name: 'Move progress' }).tap();
  assert.match(await page.inputValue('.line'), /^WVR-1-/);
  await page.getByRole('button', { name: 'Back' }).tap();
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
