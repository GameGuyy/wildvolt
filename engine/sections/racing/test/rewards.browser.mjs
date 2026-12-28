// Plays a game with rewards in Chrome with real touches: coins, upgrades, goals, rivals, the shop and the second round.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { compile } from '../rules/lang.mjs';
import { STYLES } from '../ui/styles.mjs';
import { LAND, TALL, at, driver, files, layout, open, race, skip, toGo } from './browser-tools.mjs';

const text = (page, id) => page.evaluate((one) => window.partSeen(one)?.textContent ?? null, id);
const purse = (page) => page.evaluate(() => window.wvr.hooks.progress.purse);
/** Gives a player something, as if it had been won. `change` gets the progress. The garage shows it when it is written next. */
const have = (page, change) => page.evaluate((code) => { new Function('progress', code)(window.wvr.hooks.progress); }, change);
const styled = (base, more = '') => compile([...files, { name: 'mine.wv', text: `style { base: ${base} }\n${more}` }]).game;

describe('rewards', { concurrency: 4 }, () => {
  test('an upgrade is bought with one touch: coins go down, numbers move, the car grows and the engine is deeper', async (t) => {
    const page = await open(t, { name: 'buy', start: false });
    await have(page, 'progress.purse.coins = 300;');
    await page.tap('#start');
    await page.waitForFunction(() => window.wvr.at === 'menu');
    assert.equal(await text(page, 'coinCount'), '300');
    await page.tap('#step-engine');
    assert.equal((await purse(page)).steps.engine, 1);
    await page.waitForFunction(() => window.partSeen('coinCount')?.textContent === '50');
    await page.waitForFunction(() => Number(document.getElementById('felt0').textContent) > 290);
    assert.match(await text(page, 'felt'), /Top speed/);
    assert.match(await text(page, 'step-engine'), /^Engine\s?1 > 2/);
    const seen = await page.evaluate(() => { const { stage, run, sound } = window.wvr.hooks; const { views } = run.scene; return { own: views[0].car === stage.garage.length - 1, deep: sound.deep }; });
    assert.deepEqual(seen, { own: true, deep: 1 });
    // The next one is too dear: it says how much is missing, and nothing is lost.
    await page.tap('#step-tyres');
    assert.match(await text(page, 'notice'), /Tyres 1: 200 coins to go/);
    assert.equal((await purse(page)).coins, 50);
    // What was bought is kept, and the next race begins with it.
    await page.reload();
    await page.waitForFunction(() => window.wvr?.ready);
    await page.tap('#start');
    assert.equal((await purse(page)).steps.engine, 1);
  });

  test('what the last upgrade brought is said at the start of the next race, once', async (t) => {
    const page = await open(t, { name: 'said' });
    await have(page, 'progress.purse.coins = 300;');
    const top = () => page.evaluate(() => window.wvr.hooks.state.race.cars[0].top);
    const usual = await top();
    await page.tap('#step-engine');
    await page.tap('#go');
    await page.waitForFunction(() => window.wvr.at === 'race');
    assert.match(await text(page, 'hint'), /^Engine 1: 4 km\/h faster$/);
    assert.ok(await top() > usual);
  });

  /** Drives a whole race without drawing it, in the first place, and waits for the card. `change` is done to the `run` on the way. */
  const drive = async (page, place = 1, change = '') => {
    await race(page);
    await toGo(page);
    await driver(page, 'careful');
    await skip(page, "race.phase === 'racing' && race.time > 3");
    // The place is what the test wants; everything else is as the race went.
    const lead = () => page.evaluate((mine) => { const { cars } = window.wvr.hooks.state.race; const far = Math.max(...cars.map(({ dist }) => dist)); cars[0].dist = mine === 1 ? far + 200 : cars[0].dist; }, place);
    await lead();
    // The rivals of the last races are faster than this driver.
    await skip(page, "Math.max(...race.cars.map(({ dist }) => dist)) > race.laps * race.track.length * 0.8");
    await lead();
    await page.evaluate((code) => { new Function('run', code)(window.wvr.hooks.run); }, change);
    await skip(page, "race.phase === 'finished' || me.finishedAt");
    await driver(page, null);
    await page.waitForFunction(() => window.wvr.at === 'end', null, { timeout: 15000 });
  };

  test('the finish pays: coins fly and are counted, the large button comes within three seconds and buys the first step', async (t) => {
    const page = await open(t, { name: 'pays' });
    await drive(page);
    const began = Date.now();
    const { coins, goals, duel } = await purse(page);
    assert.ok(coins >= 250 && duel.met === 1, `${coins} ${JSON.stringify(goals)}`);
    assert.equal(await text(page, 'coinCount'), '0');
    // Line after line: the purse on the screen stands at a number between nothing and all on the way.
    await page.waitForFunction((all) => { const n = Number(window.partSeen('coinCount')?.textContent); return n > 0 && n < all; }, coins, { timeout: 5000 });
    await page.waitForFunction((all) => window.partSeen('coinCount')?.textContent === String(all), coins, { timeout: 5000 });
    const main = await page.waitForFunction(() => { const el = document.querySelector('#cards .main'); return el && getComputedStyle(el.closest('.late') ?? el).pointerEvents !== 'none' && el.dataset.press; });
    assert.ok(Date.now() - began < 4500, `${Date.now() - began} ms`);
    assert.equal(await main.jsonValue(), 'step:engine');
    await page.waitForTimeout(500);
    await layout(page, 'finish');
    await page.tap('#cards .main');
    assert.equal((await purse(page)).steps.engine, 1);
    assert.match(await text(page, 'told'), /Engine 1: 4 km\/h faster/);
    await page.waitForFunction((left) => window.partSeen('coinCount')?.textContent === String(left), coins - 250);
    assert.notEqual(await page.evaluate(() => document.querySelector('#cards .main').dataset.press), 'step:engine');
  });

  test('the coins fly to the coin in the purse, wherever it stands', async (t) => {
    for (const base of Object.keys(STYLES)) for (const size of [LAND, TALL]) {
      const page = await open(t, { name: `fly-${base}`, size, of: styled(base) });
      await drive(page);
      const { ends, goal: [x, y], wide } = await page.evaluate(() => new Promise((done) => {
        const look = () => {
          const coins = [...document.body.children].filter(({ tagName }) => tagName === 'svg');
          if (coins.length < 5) { requestAnimationFrame(look); return; }
          const { left, top, width } = [...window.partSeen('coins').querySelectorAll('svg')].at(-1).getBoundingClientRect();
          done({ goal: [left, top], wide: width, ends: coins.map((coin) => { const { e, f } = new DOMMatrix(coin.getAnimations()[0].effect.getKeyframes().at(-1).transform);
            return [parseFloat(coin.style.left) + e, parseFloat(coin.style.top) + f]; }) });
        };
        look();
      }));
      for (const [a, b] of ends) assert.ok(wide < 30 && Math.hypot(a - x, b - y) < 2, `${base} ${size.width}: ${a} ${b} is not ${x} ${y}`);
      await page.close();
    }
  });

  test('a touch shows the end of the finish at once, and does not press what appears under it', async (t) => {
    const page = await open(t, { name: 'hurry' });
    await drive(page);
    const { coins } = await purse(page);
    const box = await page.evaluate(() => { const { x, y, width, height } = document.querySelector('#cards .main').getBoundingClientRect(); return [x + width / 2, y + height / 2]; });
    await page.touchscreen.tap(...box);
    assert.deepEqual([await text(page, 'coinCount'), await page.evaluate(() => window.wvr.at), (await purse(page)).steps.engine], [String(coins), 'end', 0]);
    assert.equal(await page.evaluate(() => document.querySelectorAll('#cards .late').length), 0);
    await page.waitForTimeout(420);
    await page.tap('#cards .main');
    assert.equal((await purse(page)).steps.engine, 1);
  });

  test('the race shows the goal as it counts, who passed whom, the name over a near rival, and the gap in the last race', async (t) => {
    const page = await open(t, { name: 'duel', start: false });
    await have(page, `for (const key of window.wvr.hooks.keys.slice(0, -1)) progress.races[key] = { stars: 1, best: 90 };`);
    await page.tap('#start');
    await at(page, 'menu');
    await page.tap('#raceBack'); // from the first to the last
    await page.tap('#go');
    await at(page, 'race');
    assert.match(await text(page, 'hint'), /^Vex: \S/, 'the rival has a word before the start');
    await layout(page, 'race with goal and gap');
    assert.ok((await text(page, 'goalNow')).length > 3);
    await toGo(page);
    await driver(page, 'careful');
    await skip(page, 'race.time > 6');
    const put = (ahead) => page.evaluate((m) => { const { cars } = window.wvr.hooks.state.race; cars[1].s = cars[0].s + m; cars[1].dist = cars[0].dist + m; cars[1].x = cars[0].x + 3; }, ahead);
    await put(18);
    await page.waitForFunction(() => { const tag = document.querySelector('#flash i'); return tag?.textContent === 'Vex' && tag.style.opacity > 0.5; });
    await page.waitForFunction(() => /^\+0\.[1-9]$/.test(document.getElementById('gap').textContent));
    await put(-6);
    await page.waitForFunction(() => /You passed Vex|Vex passed you/i.test(document.getElementById('say').textContent));
    await page.waitForFunction(() => document.getElementById('gap').textContent.startsWith('−'));
    // The goal of this race is met on the way, and says so before the finish.
    await page.evaluate(() => { const { watch } = window.wvr.hooks.run.rewards; watch.ready = true; watch.judge = () => {}; });
    await page.waitForFunction(() => document.getElementById('goalCount') === null);
  });

  test('in the first race a hint goes as soon as the thing is done, and the moment for a perfect nitro is large', async (t) => {
    const page = await open(t, { name: 'hints' });
    await race(page);
    await toGo(page);
    const { words, large } = await page.evaluate(() => {
      const { run, state } = window.wvr.hooks;
      const me = state.race.cars[0];
      state.busy = true;
      const now = [];
      const say = (time, change = {}, steer = 0) => {
        state.race.time = time;
        Object.assign(me, { nitro: 0, burst: 0, drift: 0 }, change);
        run.input.now.steer = steer;
        run.lesson(me);
        now.push(document.getElementById('hintBox').getAnimations().length ? document.getElementById('hint').textContent : '');
      };
      say(2); say(3, {}, 1); say(5, {}, 1); say(5.1, { drift: 1 }, 1); say(8, { nitro: 0.6 }); say(8.1, { nitro: 0.6, burst: 1 }); say(8.2, { nitro: 0.6, burst: 1 });
      const { nitro } = run.hud.el;
      nitro.classList.add('timing', 'now');
      return { words: now, large: new DOMMatrix(getComputedStyle(nitro.querySelector('.ring')).transform).a };
    });
    assert.match(words[0], /arrow/);
    assert.equal(words[1], '');
    assert.match(words[2], /^Hold Drift/);
    assert.equal(words[3], '', 'the drift is held: the line has done its work');
    assert.match(words[4], /^Touch Nitro/);
    assert.deepEqual(words.slice(5), ['', ''], 'nitro burns');
    assert.ok(large > 1.3);
  });

  test('when the phone takes the picture away, the own car is there again before anything is drawn', async (t) => {
    const page = await open(t, { name: 'again' });
    const there = await page.evaluate(() => new Promise((done) => {
      const { stage, run } = window.wvr.hooks;
      const { enter } = stage;
      stage.enter = function entered(...all) { stage.enter = enter; done(Boolean(this.garage[run.scene.views[0].car])); return enter.apply(this, all); };
      const cut = stage.gl.getExtension('WEBGL_lose_context');
      cut.loseContext();
      setTimeout(() => cut.restoreContext(), 200);
    }));
    assert.equal(there, true);
  });

  test('a car that was won is shown for at most three seconds, a touch ends it, and then the player sits in it', async (t) => {
    const page = await open(t, { name: 'won', start: false });
    await page.tap('#start');
    await at(page, 'menu');
    await drive(page);
    assert.equal(await page.evaluate(() => window.wvr.hooks.progress.car), 0);
    const scene = () => page.waitForFunction(() => document.getElementById('prize')?.textContent, null, { timeout: 8000 });
    await page.tap('#cards');
    await page.waitForTimeout(420);
    await page.tap('[data-press=home]');
    const name = await (await scene()).jsonValue();
    const began = Date.now();
    const dark = await page.evaluate(() => ({ air: window.wvr.hooks.stage.lit?.haze, menu: document.getElementById('menu').hidden, car: window.wvr.hooks.progress.car }));
    assert.deepEqual(dark, { air: [0, 0, 0], menu: true, car: 1 });
    assert.equal(name, (await page.evaluate(() => window.wvr.hooks.stage.game.cars[1].name)));
    await page.waitForFunction(() => !document.getElementById('menu').hidden, null, { timeout: 5000 });
    assert.ok(Date.now() - began < 3600, `${Date.now() - began} ms`);
    assert.equal(await text(page, 'carName'), name);
    assert.equal(await page.evaluate(() => window.wvr.hooks.stage.lit), null);
    // Once more, by the large button of the next race, and with a touch in the middle of it.
    await page.evaluate(() => { const { run } = window.wvr.hooks; run.rewards.prizes = [2]; run.rewards.reveal(); });
    await scene();
    await page.touchscreen.tap(400, 180);
    await page.waitForFunction(() => !document.getElementById('menu').hidden, null, { timeout: 700 });
    assert.equal(await page.evaluate(() => window.wvr.hooks.progress.car), 2);
  });

  /** Taps the middle of a button, and the same place again after `gap` ms, whatever is there by then. */
  const twice = async (page, selector, gap = 90) => {
    const { x, y, width, height } = await page.locator(selector).boundingBox();
    const tap = () => page.touchscreen.tap(x + width / 2, y + height / 2);
    await tap();
    await page.waitForTimeout(gap);
    await tap();
  };
  const bought = async (page) => { const { engine, tyres, nitro } = (await purse(page)).steps; return engine + tyres + nitro; };
  const shown = (page) => page.evaluate(() => ({ at: window.wvr.at, ...Object.fromEntries(['hud', 'menu', 'cards'].map((id) => [id, !document.getElementById(id).hidden])) }));

  test('two quick taps on a way out of the finish show the car that was won, and then home', async (t) => {
    for (const [name, second] of [['next', 'next'], ['home', 'home'], ['next', 'home']]) {
      const page = await open(t, { name: `leave-${name}-${second}` });
      await drive(page);
      await page.tap('#cards');
      await page.waitForTimeout(450);
      if (name === second) await twice(page, `#cards [data-press=${name}]`);
      else {
        const boxes = await Promise.all([name, second].map((one) => page.locator(`#cards [data-press=${one}]`).boundingBox()));
        for (const { x, y } of boxes) await page.touchscreen.tap(x + 20, y + 20);
      }
      await page.waitForTimeout(1200);
      assert.deepEqual(await shown(page), { at: 'menu', hud: false, menu: false, cards: true }, `${name} ${second}`);
      assert.ok(await text(page, 'prize'));
      await page.waitForFunction(() => !document.getElementById('menu').hidden, null, { timeout: 5000 });
      await page.waitForTimeout(600);
      assert.deepEqual(await shown(page), { at: 'menu', hud: false, menu: true, cards: false }, `${name} ${second}`);
    }
  });

  test('a player who leaves by Pause right behind the line sees the car that was won too', async (t) => {
    const page = await open(t, { name: 'leave-pause' });
    await race(page);
    await toGo(page);
    await driver(page, 'careful');
    await skip(page, "race.phase === 'finished'");
    await page.tap('#pause');
    await page.tap('#cards [data-press=home]');
    await page.waitForFunction(() => document.getElementById('prize')?.textContent, null, { timeout: 3000 });
    await page.waitForFunction(() => !document.getElementById('menu').hidden, null, { timeout: 5000 });
    assert.equal(await text(page, 'carName'), 'Drumlin');
  });

  test('two quick taps buy one thing, at the finish, at home and in the shop, and leave its card open', async (t) => {
    const page = await open(t, { name: 'twice' });
    await drive(page);
    await have(page, 'progress.purse.coins = 5000;');
    await page.tap('#cards');
    await page.waitForTimeout(450);
    await twice(page, '#cards .main');
    assert.equal(await bought(page), 1, 'finish');
    await page.waitForTimeout(450);
    await page.tap('#cards .main');
    assert.equal(await bought(page), 2, 'a second purchase after a moment');

    const other = await open(t, { name: 'twice-home', start: false });
    await have(other, 'progress.purse.coins = 5000;');
    await other.tap('#start');
    await at(other, 'menu');
    await other.waitForTimeout(500);
    await twice(other, '#step-engine');
    assert.equal(await bought(other), 1, 'home');
    await other.tap('#step-tyres');
    assert.equal(await bought(other), 2, 'another button answers at once');
    await have(other, "for (const key of window.wvr.hooks.keys) progress.races[key] = { stars: 1, best: 90 };");
    await other.waitForTimeout(450);
    await other.tap('#raceNext');
    await other.tap('#shop');
    await other.waitForTimeout(500);
    const { coins } = await purse(other);
    await twice(other, '[id="pick-flame.3"]');
    assert.deepEqual([(await purse(other)).coins, await other.getAttribute('#buy', 'data-press')], [coins, 'buy:flame.3'], 'a double tap on a thing only shows it');
    await other.waitForTimeout(450);
    await twice(other, '#buy');
    assert.equal((await purse(other)).goods, 4, 'shop: the third flame');
    assert.equal((await shown(other)).cards, true, 'Done, that takes the place of Buy, is not pressed');
    await other.waitForTimeout(450);
    await twice(other, '#cards [data-press=done]');
    await other.waitForTimeout(500);
    assert.deepEqual(await shown(other), { at: 'menu', hud: false, menu: true, cards: false });
  });

  test('in the shop looking is quick: the neighbour answers at once, and tapping wildly on one thing never buys it', async (t) => {
    const page = await open(t, { name: 'look', start: false });
    await have(page, "progress.purse.coins = 5000; for (const key of window.wvr.hooks.keys) progress.races[key] = { stars: 1, best: 90 };");
    await page.tap('#start');
    await at(page, 'menu');
    await page.tap('#shop');
    await page.waitForTimeout(600);
    const [one, two] = await Promise.all(['1', '2'].map((n) => page.locator(`[id="pick-flame.${n}"]`).boundingBox()));
    const onBuy = () => page.getAttribute('#buy', 'data-press');
    await page.touchscreen.tap(one.x + one.width - 6, one.y + 20);
    await page.waitForTimeout(150);
    await page.touchscreen.tap(two.x + 6, two.y + 20);
    assert.equal(await onBuy(), 'buy:flame.2');
    for (let i = 0; i < 6; i++) { await page.touchscreen.tap(two.x + 20, two.y + 20); await page.waitForTimeout(140); }
    assert.equal((await purse(page)).coins, 5000);
    await page.waitForTimeout(450);
    await page.touchscreen.tap(two.x + 20, two.y + 20);
    assert.equal((await purse(page)).goods, 2, 'a second touch after a moment buys');
  });

  test('the count of the finish ends with its card, also without a touch', async (t) => {
    const page = await open(t, { name: 'count', start: false });
    // Every car is open already: nothing is shown on the way out.
    await have(page, 'for (const key of window.wvr.hooks.keys) progress.races[key] = { stars: 3, best: 20 };');
    await page.tap('#start');
    await at(page, 'menu');
    await drive(page);
    await page.waitForFunction(() => [...document.body.children].some(({ tagName }) => tagName === 'svg'), null, { timeout: 5000 });
    await page.evaluate(() => {
      const { sound } = window.wvr.hooks;
      const play = sound.play.bind(sound);
      window.heard = [];
      sound.play = (name, ...more) => { window.heard.push(name); play(name, ...more); };
      document.querySelector('#cards [data-press=home]').click();
    });
    await at(page, 'menu');
    assert.equal(await page.evaluate(() => [...document.body.children].filter(({ tagName }) => tagName === 'svg').length), 0, 'no coin flies over home');
    await page.waitForTimeout(500);
    await page.tap('#step-engine');
    await page.waitForTimeout(2500);
    assert.equal(await text(page, 'coinCount'), String((await purse(page)).coins));
    assert.deepEqual(await page.evaluate(() => window.heard.filter((name) => name === 'coin')), []);
  });

  test('the name over the rival stays in the race, and is that of the rival there', async (t) => {
    const page = await open(t, { name: 'tag-left' });
    const near = async () => {
      await toGo(page);
      await driver(page, 'careful');
      await skip(page, 'race.time > 6');
      await page.evaluate(() => { const { cars } = window.wvr.hooks.state.race; cars[1].s = cars[0].s + 18; cars[1].dist = cars[0].dist + 18; cars[1].x = cars[0].x + 3; });
      await page.waitForFunction(() => document.querySelector('#flash i').style.opacity > 0.5);
    };
    await race(page);
    await near();
    const first = await page.evaluate(() => [window.wvr.hooks.run.rewards.rival.name, document.querySelector('#flash i').textContent]);
    assert.equal(first[0], first[1]);
    await page.tap('#pause');
    await page.tap('#cards [data-press=home]');
    await at(page, 'menu');
    assert.equal(await page.evaluate(() => document.querySelector('#flash i').getClientRects().length), 0, 'home');
    // As when the next race has another rival.
    await page.evaluate(() => { const { game } = window.wvr.hooks.stage; for (const one of game.rivals) one.name = `${one.name} II`; });
    await race(page);
    await near();
    assert.equal(await page.evaluate(() => document.querySelector('#flash i').textContent), `${first[0]} II`);
  });

  test('an author who leaves the rival out of the race screen has no name over the car either', async (t) => {
    for (const [name, off] of [['on', false], ['off', true]]) {
      const page = await open(t, { name: `tag-${name}`, of: styled('street', off ? 'screen playing { rival: off }' : '') });
      await race(page);
      await toGo(page);
      await driver(page, 'careful');
      await skip(page, 'race.time > 6');
      await page.evaluate(() => { const { cars } = window.wvr.hooks.state.race; cars[1].s = cars[0].s + 18; cars[1].dist = cars[0].dist + 18; cars[1].x = cars[0].x + 3; });
      await page.waitForTimeout(500);
      assert.equal(await page.evaluate(() => document.querySelector('#flash i').style.opacity > 0.5), !off, name);
    }
  });

  test('with less movement a won car is lit at once, and coins are counted without flying', async (t) => {
    const page = await open(t, { name: 'calm', start: false });
    await have(page, 'progress.settings.calm = true; progress.settings.sound = false; progress.settings.music = false;');
    await page.tap('#start');
    await at(page, 'menu');
    await drive(page);
    const { coins } = await purse(page);
    await page.waitForFunction((all) => window.partSeen('coinCount')?.textContent === String(all), coins, { timeout: 5000 });
    assert.equal(await page.evaluate(() => [...document.body.children].filter(({ tagName }) => tagName === 'svg').length), 0);
    await page.waitForTimeout(600);
    await page.tap('[data-press=home]');
    await page.waitForFunction(() => window.wvr.hooks.stage.lit, null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => { const { lit } = window.wvr.hooks.stage; return lit.third; }), 0, 'no bar of light passes');
    await page.waitForFunction(() => !document.getElementById('menu').hidden && !window.wvr.hooks.stage.lit, null, { timeout: 5000 });
  });

  test('from an empty save: race, buy, race again, win a car, meet a goal, buy a flame, open the second round, and take all of it to another phone', async (t) => {
    const page = await open(t, { name: 'whole' });
    assert.deepEqual([await text(page, 'coinCount'), await text(page, 'carName')], ['0', 'Comet']);
    const hurry = async (one = page) => { await one.tap('#cards', { position: { x: 5, y: 175 } }); await one.waitForTimeout(420); };
    const home = async () => { await page.tap('#cards [data-press=home]'); await page.waitForFunction(() => !document.getElementById('menu').hidden, null, { timeout: 9000 }); };
    const turnTo = async (key, wanted) => {
      const now = () => page.evaluate((one) => window.wvr.hooks.run.rewards.menu[one], key);
      for (let i = 0; i < 17 && await now() !== wanted; i++) await page.tap('#raceNext', { timeout: 5000 });
      assert.equal(await now(), wanted, `${key} ${JSON.stringify(await page.evaluate(() => window.wvr.hooks.progress))}`);
    };
    // The first race: its goal is one perfect nitro. It pays, wins a paint and the second car.
    await drive(page, 1, 'run.rewards.watch.perfects = 1;');
    await hurry();
    const first = await purse(page);
    assert.equal(Object.values(first.goals)[0], 1, JSON.stringify(first));
    assert.match(await text(page, 'goalSaid'), /One perfect nitro/);
    await page.tap('#cards .main');
    assert.equal((await purse(page)).steps.engine, 1);
    await home();
    assert.notEqual(await text(page, 'carName'), 'Comet');
    // The second race is the next one without a touch on any arrow, and it opens with what was bought.
    const second = await text(page, 'raceName');
    await drive(page);
    assert.equal(await page.evaluate(() => window.wvr.hooks.state.raceIndex), 1, second);
    await hurry();
    await home();
    const earned = (await purse(page)).coins;
    assert.ok(earned > first.coins - 250, String(earned));
    // The first flame.
    await page.evaluate(() => { const { purse } = window.wvr.hooks.progress; purse.coins = Math.max(purse.coins, 400); });
    await page.tap('[data-press=shop]');
    await page.waitForTimeout(400);
    await page.tap('#pick-flame\\.1');
    await page.waitForTimeout(420);
    await page.tap('#pick-flame\\.1');
    assert.equal((await purse(page)).flame, 1);
    await page.tap('[data-press=done]');
    await page.waitForTimeout(420); // the arrow of the races lies where Done was
    // The races between are given; the last one is driven, and a star in it opens the second round.
    await have(page, 'for (const key of window.wvr.hooks.keys.slice(2, -1)) progress.races[key] = { stars: 2, best: 90 };');
    await turnTo('race', 7);
    await drive(page);
    await hurry();
    await home();
    await turnTo('round', 2);
    assert.match(await text(page, 'raceNote'), /Second round/);
    await page.waitForTimeout(500);
    await drive(page);
    await hurry();
    assert.equal(await page.evaluate(() => window.wvr.hooks.state.round), 2);
    await home();
    const all = await purse(page);
    assert.equal(Object.keys(all.again).length, 1);
    // Another phone has the same after one line.
    const lineOf = async (one) => { await one.tap('#openSettings'); await one.tap('.card button:has(:text-is("Move progress"))'); return one.inputValue('.line >> nth=0'); };
    const line = await lineOf(page);
    const other = await open(t, { name: 'whole' });
    await lineOf(other);
    await other.fill('.line >> nth=1', line);
    await other.tap('.card button:has(:text-is("Use this line"))');
    assert.match(await other.textContent('.card .note'), /moved/);
    const there = await purse(other);
    for (const key of ['coins', 'steps', 'flame', 'goals', 'goods']) assert.deepEqual(there[key], all[key], key);
    // A line holds times to a thousandth of a second.
    const [[key, { stars }]] = Object.entries(all.again);
    assert.equal(there.again[key].stars, stars);
    assert.equal(await text(other, 'coinCount'), String(all.coins));
  });

  /** The car in the garage as it is drawn. */
  const seen = (page) => page.evaluate(() => { const [{ flame, smokes, paint, nitro }] = window.wvr.hooks.run.scene.views; return { flame: Boolean(flame), smokes: Boolean(smokes), paint: paint && [...paint], burns: nitro > 0.5 }; });

  test('in the shop a first touch shows a thing on the car, a second one buys it, and what is too dear says what is missing', async (t) => {
    const page = await open(t, { name: 'shop', start: false });
    await have(page, `progress.purse.coins = 700; for (const key of window.wvr.hooks.keys) progress.races[key] = { stars: 1, best: 90 };`);
    await page.tap('#start');
    await at(page, 'menu');
    const { flame } = await seen(page);
    assert.equal(flame, false);
    await page.tap('#shop');
    await layout(page, 'shop');
    await page.waitForFunction(() => { const [{ flame: one, nitro }] = window.wvr.hooks.run.scene.views; return one && nitro > 0.5; });
    assert.equal((await purse(page)).coins, 700, 'only to be seen');
    await page.tap('[id="pick-smoke.2"]');
    assert.deepEqual(await seen(page).then(({ flame: f, smokes }) => [f, smokes]), [false, true]);
    await page.tap('[id="pick-flame.2"]');
    await page.waitForTimeout(420);
    await page.tap('[id="pick-flame.2"]');
    const { coins, goods, flame: worn } = await purse(page);
    assert.deepEqual([goods, worn], [2, 2]);
    assert.ok(coins < 700);
    assert.equal(await text(page, 'pickNote'), 'Owned');
    // A paint that costs more than is left.
    const dear = await page.evaluate(() => [...document.querySelectorAll('[id^="pick-"]')].at(-1).id);
    await have(page, 'progress.purse.coins = 10;');
    await page.tap(`[id="${dear}"]`);
    await page.waitForTimeout(420);
    await page.tap(`[id="${dear}"]`);
    assert.match(await text(page, 'pickNote'), /^\d+ to go$/);
    assert.equal((await purse(page)).coins, 10);
    // What was only looked at is not on the car any more.
    await page.tap('#cards [data-press=done]');
    assert.deepEqual(await seen(page).then(({ flame: f, smokes, paint }) => [f, smokes, paint]), [true, false, null]);
    await page.waitForFunction(() => window.wvr.hooks.run.scene.views[0].nitro < 0.1);
    assert.equal(await page.evaluate(() => document.getElementById('menu').hidden), false);
  });

  test('a paint that was won is worn at the first touch, another one says how to win it, and Back leaves the card', async (t) => {
    const page = await open(t, { name: 'paint', start: false });
    await have(page, 'progress.purse.goals[window.wvr.hooks.keys[0]] = 1;');
    await page.tap('#start');
    await at(page, 'menu');
    const key = await page.evaluate(() => window.wvr.hooks.keys[0]);
    await page.tap('#paints');
    await layout(page, 'paint');
    await page.tap(`[id="pick-${key}.1"]`);
    assert.equal((await purse(page)).paint, `${key}.1`);
    const { paint } = await seen(page);
    await page.evaluate(() => [...document.querySelectorAll('[id^="pick-"]')].at(-2).click());
    assert.match(await text(page, 'pickNote'), /: /);
    assert.equal((await purse(page)).paint, `${key}.1`);
    await page.keyboard.press('Escape');
    assert.deepEqual((await seen(page)).paint, paint);
    assert.equal(await page.evaluate(() => document.getElementById('cards').hidden), true);
  });

  for (const base of Object.keys(STYLES)) {
    test(`home of ${base} is clear on every phone, also left-handed, with a notice and in round two`, async (t) => {
      const page = await open(t, { name: `home-${base}`, of: styled(base), size: { width: 800, height: 360 } });
      const all = "for (const key of window.wvr.hooks.keys) progress.races[key] = { stars: 1, best: 80 }; progress.purse.coins = 300;";
      for (const [width, height] of [[800, 360], [667, 320], [360, 800], [360, 640]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(150);
        await page.tap('#raceNext');
        await layout(page, `${base} ${width}x${height}`);
        await page.tap('#step-nitro');
        await layout(page, `${base} ${width}x${height} told`);
        await have(page, all);
      }
      await have(page, 'progress.settings.tune = { left: true };');
      for (let i = 0; i < 5; i++) await page.tap('#raceBack');
      assert.equal(await text(page, 'raceNote'), 'Second round');
      await layout(page, `${base} round two`);
    });
  }
});
