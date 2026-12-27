// What the parts of the core do in a real Chrome, with a profile of its own that is thrown away. Run by `npm run test:browser`.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { phoneLine } from './phone.mjs';

const GAME = new URL('../../dist/example.html', import.meta.url);

/** A server on this computer that gives the same page for every address. */
async function serve(t, page) {
  const server = createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(page);
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  return server.address().port;
}

describe('the phone check', () => {
  /** Runs it with our own Chrome in the place of a phone. `meanwhile` is given the tab once the game tests itself. */
  async function checked(t, meanwhile = async () => {}, seconds = 20) {
    const port = await serve(t, ''); // only to find a number that is free
    const chrome = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader', `--remote-debugging-port=${port + 1}`] });
    t.after(() => chrome.close());
    const context = await chrome.newContext();
    const calls = [];
    let busy;
    const adb = async (...args) => {
      calls.push(args.join(' '));
      if (args[0] === 'devices') return 'List of devices attached\nx\tdevice';
      if (args[0] === 'forward' && args[1] === 'tcp:0') return String(port + 1);
      if (args[0] === 'shell') {
        const tab = await context.newPage();
        await tab.goto(args[args.indexOf('-d') + 1]);
        busy = tab.waitForFunction(() => window.wvr?.at === 'level', null, { timeout: 30_000 }).then(() => meanwhile(tab)).then(() => tab);
      }
      return '';
    };
    const slow = new Promise((_, no) => { setTimeout(() => no(new Error('it hangs')), 25_000).unref(); });
    let result;
    try { result = { line: await Promise.race([phoneLine(await readFile(GAME), adb, { seconds }), slow]) }; } catch (error) { result = { error: error.message }; }
    const rules = calls.filter((call) => /^(reverse|forward)/.test(call)).length;
    return { ...result, rules, context, tab: await busy };
  }

  test('gives the line, and leaves no tab, no progress and no rule', async (t) => {
    const { line, rules, context, tab } = await checked(t, undefined, 1);
    assert.match(line, /^WVR v1 fps=\d+/);
    assert.equal(rules, 4, 'two made, two removed');
    await new Promise((done) => { setTimeout(done, 500); });
    assert.ok(tab.isClosed());
    assert.equal(context.pages().length, 0);
  });

  test('touches nothing of another page that is opened in its tab', async (t) => {
    const other = await serve(t, '<title>Other</title>');
    const { error, rules, tab } = await checked(t, async (page) => {
      await page.goto(`http://127.0.0.1:${other}/`);
      await page.evaluate(() => { localStorage.setItem('mine', 'kept'); localStorage.setItem('wvr.mine', 'kept'); });
    });
    await new Promise((done) => { setTimeout(done, 500); });
    assert.equal(tab.isClosed(), false);
    assert.deepEqual(await tab.evaluate(() => [localStorage.getItem('mine'), localStorage.getItem('wvr.mine')]), ['kept', 'kept']);
    assert.match(error, /another page/);
    assert.equal(rules, 4);
  });

  test('ends, and removes its rules, when the tab is closed', async (t) => {
    const { error, rules } = await checked(t, (page) => page.close());
    assert.match(error, /closed/);
    assert.equal(rules, 4);
  });

  test('removes its rules when it is stopped', async () => {
    const calls = [];
    let stop;
    const stopped = new Promise((_, no) => { stop = () => no(new Error('Stopped.')); });
    const adb = async (...args) => { calls.push(args.slice(0, 2).join(' ')); if (args[0] === 'shell') stop(); return args[0] === 'forward' ? '9' : ''; };
    await assert.rejects(phoneLine('', adb, { stopped }), /Stopped/);
    assert.deepEqual(calls.slice(-2), ['reverse --remove', 'forward --remove']);
  });
});

describe('the parts of the page', () => {
  let browser;
  let parts;
  before(async () => {
    const names = ['controls', 'gl', 'lit', 'painters', 'shape', 'sky', 'stack', 'stage'];
    const contents = names.map((name) => `export * from './${name}.js';`).join('\n');
    const resolveDir = fileURLToPath(new URL('../page/', import.meta.url));
    const { outputFiles } = await build({ stdin: { contents, resolveDir }, bundle: true, write: false, format: 'iife', globalName: 'core' });
    parts = outputFiles[0].text;
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
  });
  after(() => browser?.close());

  /** An empty page with these parts as `core`. */
  async function blank(t) {
    const page = await browser.newPage();
    t.after(() => page.close());
    await page.setContent('<div id="area" style="position:fixed;inset:0"></div>');
    await page.addScriptTag({ content: parts });
    return page;
  }

  /** What the phone reports when its picture stands `raised` degrees up from lying flat, and is rolled to the right. */
  function readings(raised, rolled, angle) {
    const [a, b] = [raised, rolled].map((v) => (v * Math.PI) / 180);
    // Upwards, first as the picture is turned, then as the phone is.
    const [right, up, out] = [-Math.sin(a) * Math.sin(b), Math.sin(a) * Math.cos(b), Math.cos(a)];
    const [x, y] = { 0: [right, up], 90: [up, -right], 180: [-right, -up], 270: [-up, right] }[angle];
    // As the browser standard turns: first beta round x, then gamma round y, which stays within 90 degrees.
    const away = Math.sign(out) * Math.hypot(x, out);
    const degrees = (v) => (v * 180) / Math.PI;
    return { beta: degrees(Math.atan2(y, away)), gamma: degrees(Math.atan2(-x / away, out / away)) };
  }

  test('tilting is the lean of the picture against the ground, however the phone is held', async (t) => {
    const page = await blank(t);
    const held = [[60, 10, 0.36], [80, 2, 0.08], [100, 2, 0.08], [30, 20, 0.41], [80, -10, -0.41], [100, -10, -0.41], [60, 60, 1]];
    for (const angle of [0, 90, 180, 270]) {
      const tilts = await page.evaluate(([turned, all]) => {
        Object.defineProperty(screen.orientation, 'angle', { value: turned, configurable: true });
        const controls = new core.Controls({});
        return all.map((reading) => { controls.onTilt(reading); return controls.tilt; });
      }, [angle, held.map(([raised, rolled]) => readings(raised, rolled, angle))]);
      held.forEach(([raised, rolled, wanted], i) => assert.ok(Math.abs(tilts[i] - wanted) < 0.006, `${angle}: raised ${raised}, rolled ${rolled}: ${tilts[i]}, not ${wanted}`));
    }
  });

  test('in landscape, below upright, tilting is what the phone reports', async (t) => {
    const page = await blank(t);
    const tilts = await page.evaluate(() => [90, 270].map((turned) => {
      Object.defineProperty(screen.orientation, 'angle', { value: turned, configurable: true });
      const controls = new core.Controls({});
      return [-20, -6, 3, 12, 24, 80].map((beta) => { controls.onTilt({ beta, gamma: 40 }); return Math.round(controls.tilt * 1e6) / 1e6; });
    }));
    const wanted = [-0.833333, -0.25, 0.125, 0.5, 1, 1];
    assert.deepEqual(tilts, [wanted, wanted.map((v) => -v)]);
  });

  test('turning the phone lets go of the fingers, not of the keys', async (t) => {
    const page = await blank(t);
    const seen = await page.evaluate(() => {
      const area = document.getElementById('area');
      const controls = new core.Controls({ area });
      let reads = 0;
      controls.read = () => { reads++; };
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' }));
      area.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 5, clientX: 9, clientY: 9 }));
      const before = [controls.touches.size, reads];
      screen.orientation.dispatchEvent(new Event('change'));
      return [before, [controls.touches.size, controls.keys.size, reads]];
    });
    assert.deepEqual(seen, [[1, 2], [0, 1, 3]]);
  });

  test('a part is lit by its height above the ground, wherever its own middle is', async (t) => {
    const page = await blank(t);
    const pictures = await page.evaluate(async () => {
      const { LAYER, PICTURE_PLACES, Shape, Stage, airOf, drawShape, makeShape, paintStack, plain, skin, standing, startShapeProgram, useTexture } = core;
      const stage = new Stage(document.createElement('canvas'), {});
      stage.open();
      stage.resize(80, 80);
      stage.makeNumbers();
      const { gl } = stage;
      const { one } = startShapeProgram(gl)();
      useTexture(gl, PICTURE_PLACES.uWalls, await paintStack(gl, [[LAYER.plain, plain]], [], '#fff', async () => {}), gl.TEXTURE_2D_ARRAY);
      const air = airOf({ time: 'dusk', weather: 'snow', sky: '#5d7fa8', horizon: '#c9d3dc', sun: '#fff4e0', ground: '#8a8d92', glow: '#35e0ff', fog: 0 });
      const camera = { eye: [0, 2, 6], right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, -1], wide: 0.5, near: 0.1, far: 100 };
      return [0, 2].map((hip) => { // a leg with its foot, from the ground up and from the hip down
        const leg = () => {
          const shape = new Shape();
          shape.box([0, 1 - hip, 0], [0.3, 1, 0.3], skin([0.8, 0.5, 0.4]));
          shape.box([0, 0.1 - hip, 0], [0.9, 0.1, 0.9], skin([0.8, 0.5, 0.4]));
          return shape;
        };
        stage.begin(camera, 0, air);
        drawShape(gl, one, makeShape(gl, [leg, leg, 0.9, 1, 1]), standing(new Float32Array(16), [0, hip, 0]), [1, 1, 1, 0], stage.stats, 0);
        const bytes = new Uint8Array(80 * 80 * 4);
        gl.readPixels(0, 0, 80, 80, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        stage.check();
        return [...bytes];
      });
    });
    const [foot, hip] = pictures;
    const seen = foot.filter((v, i) => i % 4 < 3 && v > 20).length;
    assert.ok(seen > 1000, `${seen} bytes of something to see`);
    const other = foot.reduce((most, v, i) => Math.max(most, Math.abs(v - hip[i])), 0);
    assert.ok(other <= 1, `a point differs by ${other}`);
  });

  test('the section is told when tilting is turned off', async (t) => {
    const page = await blank(t);
    const seen = await page.evaluate(() => {
      const controls = new core.Controls({});
      controls.feelTilt(true);
      controls.onTilt({ beta: 0, gamma: 24 });
      let heard = null;
      controls.read = () => { heard = controls.tilt; };
      controls.feelTilt(false);
      return heard;
    });
    assert.equal(seen, 0);
  });
});
