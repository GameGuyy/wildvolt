// What the parts of the core do in a real Chrome, with a profile of its own that is thrown away. Run by `npm run test:browser`.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { after, before, describe, test } from 'node:test';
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
