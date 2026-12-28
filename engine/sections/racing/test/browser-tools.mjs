// What the tests need that play the finished page in Chrome with real touches: a browser, a phone, fingers.

import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { after, before } from 'node:test';
import { chromium } from 'playwright-core';
import { compile } from '../rules/lang.mjs';
import { buildGame } from '../page.mjs';

export const dist = new URL('../../../dist/', import.meta.url);
export const shots = new URL('shots/', dist);
export const LAND = { width: 844, height: 390 };
export const TALL = { width: 390, height: 844 };

export const files = [];
for (const name of await readdir(new URL('../sample/', import.meta.url))) {
  if (name.endsWith('.wv')) files.push({ name, text: await readFile(new URL(`../sample/${name}`, import.meta.url), 'utf8') });
}
export const { game } = compile(files);
export let browser;

before(async () => {
  await mkdir(shots, { recursive: true });
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
});
after(() => browser?.close());

/** Opens a game as a phone would. Fails the test for any error or any request to the network. */
export async function open(t, { size = LAND, of = game, name = 'sample', query = '', init, full = false, start = true } = {}) {
  const file = new URL(`test-${name}.html`, dist);
  await writeFile(file, buildGame(of, { gameId: name, version: 7 }));
  const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true });
  const wrong = [];
  t.after(async () => { await context.close(); assert.deepEqual(wrong, []); });
  // Two screens can have a part of the same name, and the hidden one comes first in the page: tests read what a player sees.
  await context.addInitScript(() => { window.partSeen = (id) => [...document.querySelectorAll(`[id="${id}"]`)].findLast((el) => el.getClientRects().length); });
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
export const at = (page, where) => page.waitForFunction((w) => window.wvr.at === w, where, { timeout: 15000 });
/** Waits until something is true of the race. */
export const until = (page, js, timeout = 30000) => page.waitForFunction((text) => {
  const { race } = window.wvr.hooks.state;
  return new Function('race', 'me', `return ${text}`)(race, race.cars[0]);
}, js, { timeout, polling: 30 });
export const skip = (page, js, most = 40000) => page.evaluate(([text, n]) => window.wvr.hooks.skip(n, new Function('race', 'me', `return ${text}`)), [js, most]);
export const driver = (page, style) => page.evaluate((s) => window.wvr.hooks.driver(s), style);
export const me = (page, key) => page.evaluate((k) => window.wvr.hooks.state.race.cars[0][k], key);

export async function race(page, index = 0) {
  for (let i = 0; i < index; i++) await page.tap('#raceNext');
  if (await page.evaluate(() => Boolean(window.wvr.hooks.run.rewards))) await page.waitForTimeout(420); // the place of the last touch rests that long: Start can lie where Race is now
  await page.tap('#go');
  await at(page, 'race');
}
/** Goes on without drawing until the lights are out. */
export const toGo = (page) => skip(page, "race.phase === 'racing'", 400);

/** Several fingers at once. */
export async function fingers(page) {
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
export async function layout(page, label) {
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
export async function variety(page) {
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
