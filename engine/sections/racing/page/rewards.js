/*! [coins:on */
// What a player has and buys in a game with rewards, as the page shows it: the upgrades in the garage, how the car looks
// with them, and what every race is made with. The rules are in rules/purse.mjs and those beside it.

import { clamp, ease, light, normalise } from '../../../core/page/gl.js';
import { keyOf } from '../../../core/page/store.js';
import { TOUCH } from '../../../core/ui/layout.mjs';
import { written } from '../../../core/ui/texts.mjs';
import { Duel, gainOf, nextStep, secondOpen } from '../rules/next.mjs';
import { buy, earn, noteDuel, paintsOf } from '../rules/purse.mjs';
import { priceOf } from '../rules/rewards.mjs';
import { buyGood } from '../rules/shop.mjs';
import { Watch } from '../rules/watch.mjs';
import { gapOf, homeFacts, placesOf, rivalOf } from '../ui/home.mjs';
import { gapText, goalNow } from '../ui/duel.mjs';
import { LANDS, leadOf, paceOf, payFacts, wonScreen } from '../ui/payday.mjs';
import { gainText } from '../ui/reward-texts.mjs';
import { shelfOf, shelfScreen } from '../ui/shelf.mjs';
import { vivid } from './paint.js';
import { missesOf, winsOf } from './save.js';

const $ = (id) => document.getElementById(id);
/** The part `id` that the player sees: home, hidden behind the finish, has a purse too. */
const seen = (id) => [...document.querySelectorAll(`[id="${id}"]`)].reverse().find((el) => el.getClientRects().length);
const STEEL = [0.5, 0.54, 0.58];
const REV = 1.1; // seconds that the engine is heard after an upgrade
const STANDING = { top: 50, slide: 0, steer: 0, burst: 0, pad: 0, crashed: 0, wallRest: 0 };
const TOLD = 3600; // ms that the garage says what was bought
const NEAR = 70; // metres within which the rival's name is seen over the car
const SHOWN = 2900; // ms that a won car is shown
const BLACK = [0, 0, 0];
const HUSH = 400; // ms in which the last touch does not press again
const AGAIN = 4; // seconds in which only one of the two is said to have passed the other

const counts = new Map();
/** Lets the number in the element `id` run from one value to another, and calls `each` now and then. `ms` 0: it is there at once. */
function countTo(id, from, to, ms, { digits = 0, each = () => {} } = {}) {
  const began = performance.now();
  counts.set(id, began);
  let shown = null;
  const step = () => {
    if (counts.get(id) !== began) return;
    const part = ms ? Math.min(1, (performance.now() - began) / ms) : 1;
    const text = (from + (to - from) * (1 - (1 - part) ** 2)).toFixed(digits);
    const el = text !== shown && seen(id);
    if (el) { el.textContent = text; shown = text; }
    if (part < 1) { each(part); requestAnimationFrame(step); } else counts.delete(id);
  };
  step();
}

export class Rewards {
  /** `parts`: game, progress, sound, stage, buzz, save, home, and `menu`, set later. */
  constructor(parts) {
    Object.assign(this, parts);
    this.keys = this.game.races.map(({ name }) => keyOf(name));
    this.felt = null; // what the last upgrade changed, while the garage says it
    this.fresh = ''; // the same in one line, for the start of the next race
    this.revving = 0;
    this.prizes = []; // places of the cars that were won and not shown yet
    this.shelf = null; // the open card of paints or of the shop: { kind, picked }
    this.tried = null; // what the car wears only to be seen, as fields of the purse
    this.press = { step: (line) => this.step(line), paints: () => this.lay('paint'), shop: () => this.lay('shop') };
    this.touch = null; // the last click that counted
    this.deaf = 0; // until when it does not press again
    this.only = ''; // what does not press then; without it, whatever lies in that place
    addEventListener('click', (e) => {
      const { touch, only } = this;
      const same = only ? e.target.closest('[data-press]')?.dataset.press === only : Math.hypot(e.clientX - touch?.clientX, e.clientY - touch?.clientY) < TOUCH * 0.7;
      // Tapping on and on does not press either.
      if (same && performance.now() < this.deaf) { e.stopImmediatePropagation(); this.hush(touch, only); } else this.touch = e;
    }, true);
  }

  /** Something was bought, or another thing lies under the finger now: the second half of a double tap does not press it. */
  hush(touch = this.touch, only = '') {
    Object.assign(this, { touch, only });
    this.deaf = touch ? performance.now() + HUSH : 0;
  }

  get purse() { return this.progress.purse; }

  /** For `createRace`: what the player brings, and what the race knows of earlier ones. */
  own(index, round) {
    const { game, progress } = this;
    return { steps: { ...progress.purse.steps }, round, misses: missesOf(progress, game.races[index], round), wins: winsOf(progress) };
  }

  /** For `Racers.enter`: how the player's car looks. */
  look(car) {
    const { game, purse, stage, sound } = this;
    sound.deep = purse.steps.engine;
    const worn = { ...purse, ...this.tried };
    const { finish, colour } = paintsOf(purse, game, this.keys).find(({ id }) => id === worn.paint) ?? {};
    const { flames = [], smokes = [] } = game.rewards.shop ?? {};
    const [flame, smoke] = [flames[worn.flame - 1], smokes[worn.smoke - 1]];
    return {
      car: stage.grown(car, purse.steps), paint: finish === 'chrome' ? STEEL : colour ? vivid(light(colour)) : null,
      finish: [Number(finish === 'matt'), Number(finish === 'chrome')], flame: flame ? light(flame) : null, smokes: smoke ? light(smoke) : null,
    };
  }

  // ---- The race ----

  /** A race begins: from now on it is watched for what pays, the goal and the rival. Gives `extra` for the screen: see raceParts. */
  begin(race, index, round) {
    const { game } = this;
    this.finished = false;
    this.watch = new Watch(race, game.races[index].goals[round - 1]);
    // Whoever races alone has no rival.
    const [, first] = race.cars;
    this.duel = new Duel(race, first ? 1 : -1);
    this.rival = game.rivals[first?.who];
    this.passed = '';
    this.tag?.remove(); // another race can have another rival, or none
    this.tag = this.named = null;
    this.saidAt = -AGAIN;
    this.line = this.rival ? `${this.rival.name}: ${rivalOf(game, this.progress, index, round).says}` : '';
    // A goal that has paid already is not asked for again.
    this.extra = { goal: this.purse.goals[this.keys[index]] & round ? null : goalNow(this.watch, game.words), gap: index === this.keys.length - 1 ? this.rival : null };
    return this.extra;
  }

  /** After every step of the race, before the page tells what happened in it. */
  note(race) {
    this.watch.note(race);
    this.passed = this.duel.note(race) || this.passed;
  }

  /** Every frame of a race: how far the goal is, and where the rival. */
  tellRace({ race, hud, racers, camera, ended }) {
    const { extra, watch, duel, rival, passed, sound } = this;
    const { words } = this.game;
    if (rival) this.nameOver(racers.shown[1], camera, hud.about, ended);
    if (ended) return;
    // Words are made only when something has changed: this runs in every frame.
    if (extra.goal) hud.set('goal', watch.ready ? 'ready' : watch.lost ? 'lost' : watch.of < 2 || watch.goal.kind === 'time' ? 0 : watch.at, (now) => {
      extra.goal = goalNow(watch, words);
      if (!now) return;
      hud.draw();
      if (now !== 'lost') { sound.play(now === 'ready' ? 'star' : 'pick', 0.7); this.beat('goalTag'); }
    });
    if (extra.gap) hud.set('gap', gapText(duel.gap, race.cars[0].speed), (text) => { const el = $('gap'); if (el) el.textContent = el.words = text; });
    // A stronger word is up: this one waits.
    if (!passed || performance.now() < hud.said) return;
    this.passed = '';
    if (race.time < 2 || race.time - this.saidAt < AGAIN) return;
    this.saidAt = race.time;
    hud.say(written(passed === 'you' ? words.you_passed : words.passed_you, { rival: rival.name }), passed === 'you' ? '#7dff8a' : rival.colour, 1);
  }

  /** The name of the rival on a small tag over that car, while it is near and before the eye. */
  nameOver(view, camera, { p, style }, ended) {
    const tag = this.tag ??= $('flash').appendChild(document.createElement('i'));
    const to = view.pos.map((v, i) => v + view.baseUp[i] * (view.box.tall + 0.6) - camera.eye[i]);
    const along = (way) => to.reduce((sum, v, i) => sum + v * way[i], 0);
    const far = along(camera.forward);
    const seen = !ended && this.game.screens.playing.places.rival?.place !== 'off' && view.shown && far > 4 && far < NEAR;
    if (seen !== this.named) {
      this.named = seen;
      const { name, colour } = this.rival;
      tag.textContent = name;
      const round = { glass: 0, paper: 4, metal: 12 }[style.surface];
      tag.style.cssText = `position:absolute;left:0;top:0;padding:2px 9px;font:13px wv-text,sans-serif;white-space:nowrap;background:${p.panel};color:${p.ink};border-left:4px solid ${colour};border-radius:${round}px;`
        + `opacity:${seen ? 0.92 : 0};transition:opacity .2s`;
    }
    if (seen) tag.style.transform = `translate(${(0.5 + along(camera.right) / far / camera.wide / camera.aspect / 2) * innerWidth}px,${(0.5 - along(camera.up) / far / camera.wide / 2) * innerHeight}px) translate(-50%,-100%)`;
  }

  // ---- The finish ----

  /** Takes a finished race into the purse. Gives what the finish shows. */
  finish({ cars, result: { stars, ranked } }, index, round) {
    const { game, keys, progress, purse, watch } = this;
    const [{ place }, other] = cars;
    const had = purse.coins;
    const rival = rivalOf(game, progress, index, round, place < other?.place ? 'says_lost' : 'says_won');
    const main = cars.find(({ who }) => game.rivals[who]?.main);
    noteDuel(purse, main ? place < main.place : null);
    const paid = earn(purse, game, keys[index], { stars, drifts: watch.drifts, perfects: watch.perfects, met: watch.met, round });
    this.finished = true;
    this.at = { car: progress.car, race: index, round, stars };
    this.pay = payFacts(game, keys, progress, { ...this.at, paid, had, rival, ranked });
    return this.pay;
  }

  /** The card of the finish is open: line after line flies to the purse. A touch shows the end at once, and so does every way out. */
  count() {
    const { pay, purse, at, menu } = this;
    const { rows } = pay;
    const { pay: from, each, last } = paceOf(at.stars, rows.length);
    const cards = $('cards');
    let coins = pay.coins;
    const waiting = rows.map(([, n], i) => { const had = coins; coins += n; return setTimeout(() => this.fly(i, had, had + n), (from + i * each) * 1000); });
    const end = (e) => {
      if (pay.still) return;
      // What this touch brings under the finger is not pressed by it.
      if (e && !e.target.closest('[data-press]')) this.hush(e);
      waiting.forEach(clearTimeout);
      this.flying.forEach((coin) => coin.remove());
      cards.removeEventListener('pointerdown', end, true);
      pay.still = true;
      pay.coins = purse.coins;
      countTo('coinCount', coins, coins, 0);
      cards.getAnimations({ subtree: true }).forEach((one) => one.finish());
      menu.app.cards.again();
    };
    this.flying = [];
    this.settle = () => end();
    waiting.push(setTimeout(this.settle, last * 1000 + 400));
    cards.addEventListener('pointerdown', end, true);
  }

  /** The buttons of the finish. Enter presses one without a touch before it: the count ends first. */
  settled(press) { return Object.fromEntries(Object.entries(press).map(([name, go]) => [name, (...more) => { this.settle(); go(...more); }])); }

  /** The coins of one line go to the purse, which counts them. */
  fly(i, from, to) {
    const { sound, progress, pay, flying } = this;
    const [line, end] = [$(`pay${i}`), seen('coins')];
    const { calm } = progress.settings;
    if (line && end && !calm) {
      // The first drawing in the purse can be its tag: the coin is the last one.
      const [a, b] = [line, end].map((el) => [...el.querySelectorAll('svg')].at(-1));
      const [p, q] = [a, b].map((el) => el.getBoundingClientRect());
      for (let k = 0; k < 5; k++) {
        const coin = a.cloneNode(true);
        Object.assign(coin.style, { position: 'fixed', left: `${p.x}px`, top: `${p.y}px`, width: `${p.width}px`, height: `${p.height}px`, zIndex: 9 });
        const [x, y] = [q.x - p.x, q.y - p.y];
        coin.animate([{ opacity: 1 }, { transform: `translate(${x * 0.3 + k * 12 - 24}px,${y * 0.3 + 14}px) scale(1.5)`, offset: 0.4 }, { transform: `translate(${x}px,${y}px)` }],
          { duration: 380, delay: k * 35, easing: 'ease-in-out', fill: 'backwards' }).onfinish = () => coin.remove();
        document.body.append(coin);
        flying.push(coin);
      }
    }
    setTimeout(() => { if (!pay.still) countTo('coinCount', from, to, calm ? 0 : 240); }, calm ? 0 : 300);
    [0, 1, 2].forEach((k) => setTimeout(() => { if (!pay.still) sound.play('coin', 0.7, 1 + i * 0.12 + k * 0.06); }, 300 + k * 70));
  }

  // ---- A car is won ----

  /** The first car of `prizes` stands alone in the dark, and a light passes over it. A touch ends it. The player then sits in it. */
  async reveal() {
    const { menu, progress, game, sound } = this;
    const { app } = menu;
    const { name } = game.cars[progress.car = this.prizes.shift()];
    this.save();
    app.cards.close(); // at once: a second touch finds nothing to press
    app.dark(true);
    await new Promise((done) => setTimeout(done, 200));
    const there = this.home();
    $('menu').hidden = true; // nothing is pressed in the dark
    await there;
    const end = (e) => {
      e?.stopPropagation();
      this.hush();
      clearTimeout(over);
      removeEventListener('click', end, true);
      this.prize = this.stage.lit = null;
      app.cards.close();
      if (this.prizes.length) this.reveal(); else menu.show();
    };
    const over = setTimeout(end, SHOWN);
    addEventListener('click', end, true);
    this.prize = { time: 0 };
    app.cards.open((about) => wonScreen(about, name, game.screens.finish.places), { name: 'finish', label: written(game.words.new_car, { car: name }), back: end });
    app.dark(false);
    sound.play('up', 0.6, 0.7);
  }

  /** The lamp goes from behind the car to its front, then stays. */
  light(prize, dt, view) {
    const { stage, sound, progress } = this;
    const before = prize.time;
    const now = prize.time += dt;
    if (before < LANDS && now >= LANDS) { this.revving = REV; sound.play('star', 1, 0.7); this.buzz(40); }
    const on = progress.settings.calm ? 1 : clamp((now - 0.2) / (LANDS - 0.2), 0, 1);
    const grey = (v) => [v, v, v];
    const { baseForward: ahead, baseUp, baseRight, pos } = view;
    const dark = { ...stage.air, haze: BLACK, hazeSun: BLACK, thick: 0.05, night: 1, lamps: 0, wet: 0, snow: 0, bounce: grey(0.01) };
    stage.lit = {
      ...dark, sunAt: normalise(ahead.map((v, i) => v * 1.1 + baseUp[i] * 0.7 + baseRight[i] * 0.5)), direct: grey(0.1 + 2.5 * on ** 3), ambient: grey(0.08), thick: 0,
      glow: ahead, third: on < 1 ? 3.2 - 6.6 * on - ahead.reduce((sum, v, i) => sum + v * pos[i], 0) : 0,
      round: { ...dark, direct: grey(0.05 * on), ambient: grey(0.02) },
    };
  }

  // ---- The garage ----

  /** The race to drive next, whatever there is to buy: { index, round, why, ... }. */
  next() { const { game, keys, progress, purse } = this; return nextStep(game, keys, { ...progress, purse: { ...purse, coins: -1 } }); }

  /** The race after or before one: the second round follows the first. */
  turn(index, round, by) {
    const { length } = this.keys;
    const all = length * (secondOpen(this.keys, this.progress) ? 2 : 1);
    const at = (index + (round - 1) * length + by + all) % all;
    return [at % length, at < length ? 1 : 2];
  }

  facts({ car, race, round }) { return { ...homeFacts(this.game, this.keys, this.progress, { car, race, round }), felt: this.felt }; }

  /** What was told in the garage is over. */
  quiet() { clearTimeout(this.telling); this.felt = null; }

  /** Tells for a while what was bought, or what is missing. */
  tell({ felt = null, words = '' }) {
    const { menu } = this;
    this.quiet();
    this.felt = felt;
    menu.words = words;
    menu.write();
    this.telling = setTimeout(() => { this.felt = null; if (menu.words === words) menu.words = ''; menu.write(); }, TOLD);
  }

  /** An upgrade was touched: buys the next step when there are coins for it, and lets it be felt. */
  step(line) {
    const { game, purse, menu, progress, sound } = this;
    const { words } = game;
    const { calm } = progress.settings;
    const gain = gainOf(game, game.cars[menu.car], purse.steps, line);
    if (!gain) { sound.play('click'); return; }
    const name = written(words.step_of, { what: words[line], n: purse.steps[line] + 1 });
    const had = purse.coins;
    if (!buy(purse, game, line)) {
      sound.play('down');
      this.tell({ words: written(words.then_save, { what: name, n: priceOf(game, purse.steps, line) - had }) });
      this.beat('coins');
      return;
    }
    this.save();
    this.hush();
    const rows = gain.now.map((one, i) => gainText(words, one, gain.then[i]));
    this.fresh = `${name}: ${rows[0].faster}`;
    if (menu.app.cards.isOpen) {
      // At the finish the button that bought it says what comes next.
      Object.assign(this.pay, { coins: purse.coins, told: this.fresh, ...leadOf(game, this.keys, progress, this.at) });
      menu.app.cards.again();
    } else { this.tell({ felt: { name, rows } }); this.revving = REV; }
    countTo('coinCount', had, purse.coins, calm ? 0 : 500);
    rows.forEach(({ now, then }, i) => countTo(`felt${i}`, now, then, calm ? 0 : 700, { digits: placesOf({ now, then }) }));
    sound.play('buy');
    this.buzz([20, 30, 40]);
    this.beat(`step-${line}`);
    this.refit();
  }

  // ---- Paint and shop ----

  goods() { return shelfOf(this.game, this.keys, this.progress, this.menu.car, this.shelf.kind, this.shelf.picked); }

  /** Opens the card of the paints or of the shop beside the car. */
  lay(kind) {
    const { menu, game, sound } = this;
    const { app } = menu;
    sound.play('click');
    if (this.prizes.length) { this.reveal(); return; }
    if (app.cards.isOpen) this.home();
    this.hush();
    this.quiet();
    this.shelf = { kind };
    $('menu').hidden = true;
    const done = () => {
      sound.play('back');
      this.hush();
      this.shelf = this.tried = null;
      app.cards.close();
      $('menu').hidden = false;
      menu.write(false);
      this.refit();
    };
    app.cards.open((about) => shelfScreen(about, this.goods(), game.screens.menu.places), { name: 'menu', label: game.words[kind], back: done,
      press: { done, pick: (id) => this.pick(id), buy: (id) => { this.shelf.picked = id; this.pick(id); } } });
    this.wear();
  }

  /** The car wears what was picked, also what is not bought yet. */
  wear() {
    const { id, kind } = this.goods().now;
    const own = kind === 'flame' || kind === 'smoke';
    this.tried = own ? { [kind]: Number(id.split('.')[1]) } : { paint: id };
    this.refit();
  }

  /** The first touch shows a thing on the car. What is the player's is worn from then on, and taken off by another; what is not is bought by another. */
  pick(id) {
    const { game, keys, progress, purse, sound, menu, shelf } = this;
    this.hush(this.touch, `pick:${id}`);
    const again = shelf.picked === id;
    shelf.picked = id;
    const { has, can, kind, worn } = this.goods().now;
    const had = purse.coins;
    if (has) {
      if (kind === 'flame' || kind === 'smoke') purse[kind] = worn && again ? 0 : Number(id.split('.')[1]);
      else purse.paint = id;
      this.save();
    } else if (again && can) {
      buyGood(game, keys, progress, id);
      this.save();
      this.buzz([20, 30, 40]);
    }
    const bought = purse.coins < had;
    if (bought) this.hush();
    sound.play(bought ? 'buy' : again && !has ? 'down' : kind === 'flame' ? 'nitro' : 'pick', kind === 'flame' ? 0.5 : 1);
    menu.app.cards.again();
    if (bought) countTo('coinCount', had, purse.coins, progress.settings.calm ? 0 : 500);
    if (again) this.beat(bought ? `pick-${id}` : 'pickNote');
    this.wear();
  }

  /** Every frame in the garage: a flame or a smoke that is looked at burns, though the car stands. */
  pose(me) {
    const kind = this.shelf && this.goods().now.kind;
    me.burst = kind === 'flame' ? 3 : 0;
    me.drift = kind === 'smoke' ? 1 : 0;
    this.behind = Boolean(me.burst || me.drift);
  }

  /** A part jumps a little under what just happened to it. */
  beat(id) {
    const { calm } = this.progress.settings;
    if (!calm) seen(id)?.animate([{ scale: 1 }, { scale: 1.12, offset: 0.3 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
  }

  /** What is said at the start of a race: what the last upgrade brought, once, or a line of the rival. A new player reads how to drive instead. */
  before(teach) {
    const said = this.fresh || (teach ? '' : this.line);
    this.fresh = '';
    return said;
  }

  /** Every frame in the garage: there is less room than in others, so the eye stands further back, and glides when something comes or goes. */
  stand(camera, view, angle, dt, tall, x, y) {
    const { prize } = this;
    if (prize) {
      this.light(prize, dt, view);
      this.facing = 2.25 + prize.time * (this.progress.settings.calm ? 0 : 0.14);
      camera.circle(view, this.facing, tall ? 5.6 : 5, 0.95, tall ? 0.8 : 0.42, dt, tall ? 0.2 : 0.2, 0);
      return;
    }
    if (!tall) {
      const { placed } = this.menu.app.screens.shown.get($('menu').hidden ? 'cards' : 'menu') ?? {};
      if (placed && placed !== this.placed) this.gap = gapOf(placed.taken, innerWidth, innerHeight);
      this.placed = placed;
      [x, y] = [(this.gap ?? 0.5) + (this.behind ? 0.05 : 0), 0.5];
    }
    const at = this.seat ??= [x, y];
    // Flames and smoke are seen from behind.
    const to = this.behind ? 0.42 : angle;
    this.facing ??= to;
    const way = to - this.facing;
    angle = this.facing += Math.atan2(Math.sin(way), Math.cos(way)) * ease(4, dt);
    [x, y].forEach((to, i) => { at[i] += (to - at[i]) * ease(5, dt); });
    camera.circle(view, angle, tall ? 7.4 : this.behind ? 10.4 : 8.8, tall ? 2 : 1.45, tall ? 0.86 : 0.36, dt, tall ? 12.5 * (at[1] - 0.5) + 0.5 : 6 * (at[1] - 0.5) + 0.2, tall ? 0 : 1 - at[0] * 2);
  }

  /** Every frame in the garage: lets the engine be heard after an upgrade. */
  rev(dt) {
    const { revving, sound, game, menu } = this;
    if (revving <= 0) return;
    if (revving === REV) sound.setCar(game.cars[menu.car].body);
    this.revving = Math.max(0, revving - dt);
    const up = Math.sin(Math.PI * Math.min(1, ((REV - revving) / REV) * 1.25));
    sound.drive({ ...STANDING, speed: 6 + 38 * up }, !this.revving, 0, 0);
  }
}
/*! ]coins:on */
