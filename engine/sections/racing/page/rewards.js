/*! [coins:on */
// What a player has and buys in a game with rewards, as the page shows it: the upgrades in the garage, how the car looks
// with them, and what every race is made with. The rules are in rules/purse.mjs and those beside it.

import { ease, light } from '../../../core/page/gl.js';
import { keyOf } from '../../../core/page/store.js';
import { written } from '../../../core/ui/texts.mjs';
import { Duel, gainOf, nextStep, secondOpen } from '../rules/next.mjs';
import { buy, earn, noteDuel, paintsOf } from '../rules/purse.mjs';
import { priceOf } from '../rules/rewards.mjs';
import { Watch } from '../rules/watch.mjs';
import { homeFacts, placesOf, rivalOf } from '../ui/home.mjs';
import { leadOf, paceOf, payFacts } from '../ui/payday.mjs';
import { gainText } from '../ui/reward-texts.mjs';
import { vivid } from './cars.js';
import { missesOf, winsOf } from './save.js';

const $ = (id) => document.getElementById(id);
const STEEL = [0.5, 0.54, 0.58];
const REV = 1.1; // seconds that the engine is heard after an upgrade
const STANDING = { top: 50, slide: 0, steer: 0, burst: 0, pad: 0, crashed: 0, wallRest: 0 };
const TOLD = 3600; // ms that the garage says what was bought

const counts = new Map();
/** Lets the number in the element `id` run from one value to another, and calls `each` now and then. `ms` 0: it is there at once. */
export function countTo(id, from, to, ms, { digits = 0, each = () => {} } = {}) {
  const began = performance.now();
  counts.set(id, began);
  let shown = null;
  const step = () => {
    if (counts.get(id) !== began) return;
    const part = ms ? Math.min(1, (performance.now() - began) / ms) : 1;
    const text = (from + (to - from) * (1 - (1 - part) ** 2)).toFixed(digits);
    const el = $(id);
    if (el && text !== shown) { el.textContent = text; shown = text; }
    if (part < 1) { each(part); requestAnimationFrame(step); } else counts.delete(id);
  };
  step();
}

export class Rewards {
  /** `parts`: game, progress, sound, stage, buzz, save, and `menu`, set later. */
  constructor(parts) {
    Object.assign(this, parts);
    this.keys = this.game.races.map(({ name }) => keyOf(name));
    this.felt = null; // what the last upgrade changed, while the garage says it
    this.fresh = ''; // the same in one line, for the start of the next race
    this.revving = 0;
    this.press = { step: (line) => this.step(line) };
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
    const { finish, colour } = paintsOf(purse, game, this.keys).find(({ id }) => id === purse.paint) ?? {};
    const { flames = [], smokes = [] } = game.rewards.shop ?? {};
    const [flame, smoke] = [flames[purse.flame - 1], smokes[purse.smoke - 1]];
    return {
      car: stage.grown(car, purse.steps), paint: finish === 'chrome' ? STEEL : colour ? vivid(light(colour)) : null,
      finish: [Number(finish === 'matt'), Number(finish === 'chrome')], flame: flame ? light(flame) : null, smokes: smoke ? light(smoke) : null,
    };
  }

  // ---- The race ----

  /** A race begins: from now on it is watched for what pays, the goal and the rival. */
  begin(race, index, round) {
    this.watch = new Watch(race, this.game.races[index].goals[round - 1]);
    this.duel = new Duel(race, race.cars.length - 1 && 1);
  }

  /** After every step of the race, before the page tells what happened in it. */
  note(race) {
    this.watch.note(race);
    this.duel.note(race);
  }

  // ---- The finish ----

  /** Takes a finished race into the purse. Gives what the finish shows. */
  finish({ cars }, index, round, stars) {
    const { game, keys, progress, purse, watch } = this;
    const [{ place }, other] = cars;
    const had = purse.coins;
    const ahead = place < other.place;
    const rival = rivalOf(game, progress, index, round, ahead ? 'says_lost' : 'says_won');
    const main = cars.find(({ who }) => game.rivals[who]?.main);
    noteDuel(purse, main ? place < main.place : null);
    const paid = earn(purse, game, keys[index], { place, drifts: watch.drifts, perfects: watch.perfects, met: watch.met, round });
    this.at = { car: progress.car, race: index, round, stars };
    this.pay = payFacts(game, keys, progress, { ...this.at, paid, had, rival });
    return this.pay;
  }

  /** The card of the finish is open: line after line flies to the purse. A touch shows the end at once. */
  count() {
    const { pay, purse, at, menu } = this;
    const { rows } = pay;
    const { pay: from, each, last } = paceOf(at.stars, rows.length);
    const cards = $('cards');
    let coins = pay.coins;
    const waiting = rows.map(([, n], i) => { const had = coins; coins += n; return setTimeout(() => this.fly(i, had, had + n), (from + i * each) * 1000); });
    const hush = (e) => e.stopPropagation();
    const end = (e) => {
      if (pay.still) return;
      // What this touch brings under the finger is not pressed by it.
      if (e && !e.target.closest('[data-press]')) { cards.addEventListener('click', hush, true); setTimeout(() => cards.removeEventListener('click', hush, true), 400); }
      waiting.forEach(clearTimeout);
      cards.removeEventListener('pointerdown', end, true);
      pay.still = true;
      pay.coins = purse.coins;
      countTo('coinCount', coins, coins, 0);
      cards.getAnimations({ subtree: true }).forEach((one) => one.finish());
      menu.app.cards.again();
    };
    waiting.push(setTimeout(() => end(), last * 1000 + 400));
    cards.addEventListener('pointerdown', end, true);
  }

  /** The coins of one line go to the purse, which counts them. */
  fly(i, from, to) {
    const { sound, progress } = this;
    const [line, end] = [$(`pay${i}`), $('coins')];
    const { calm } = progress.settings;
    if (line && end && !calm) {
      const [a, b] = [line.querySelector('svg'), end.querySelector('svg')];
      const [p, q] = [a, b].map((el) => el.getBoundingClientRect());
      for (let k = 0; k < 5; k++) {
        const coin = a.cloneNode(true);
        Object.assign(coin.style, { position: 'fixed', left: `${p.x}px`, top: `${p.y}px`, width: `${p.width}px`, height: `${p.height}px`, zIndex: 9 });
        const [x, y] = [q.x - p.x, q.y - p.y];
        coin.animate([{ opacity: 1 }, { transform: `translate(${x * 0.3 + k * 12 - 24}px,${y * 0.3 + 14}px) scale(1.5)`, offset: 0.4 }, { transform: `translate(${x}px,${y}px)` }], { duration: 380, delay: k * 35, easing: 'ease-in-out', fill: 'backwards' }).onfinish = () => coin.remove();
        document.body.append(coin);
      }
    }
    setTimeout(() => { if (!this.pay.still) countTo('coinCount', from, to, calm ? 0 : 240); }, calm ? 0 : 300);
    [0, 1, 2].forEach((k) => setTimeout(() => sound.play('coin', 0.7, 1 + i * 0.12 + k * 0.06), 300 + k * 70));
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

  /** A part jumps a little under what just happened to it. */
  beat(id) {
    const { calm } = this.progress.settings;
    if (!calm) $(id)?.animate([{ scale: 1 }, { scale: 1.12, offset: 0.3 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
  }

  /** What is said at the start of a race: what the last upgrade brought, once. */
  before() {
    const { fresh } = this;
    this.fresh = '';
    return fresh;
  }

  /** Every frame in the garage: there is less room than in others, so the eye stands further back, and glides when something comes or goes. */
  stand(camera, view, angle, dt, tall, x, y) {
    const at = this.seat ??= [x, y];
    [x, y].forEach((to, i) => { at[i] += (to - at[i]) * ease(5, dt); });
    camera.circle(view, angle, tall ? 7.4 : 8.8, tall ? 2 : 1.45, tall ? 0.86 : 0.36, dt, tall ? 12.5 * (at[1] - 0.5) + 0.5 : 6 * (at[1] - 0.5) + 0.2, tall ? 0 : 1 - at[0] * 2);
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
