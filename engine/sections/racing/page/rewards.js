/*! [coins:on */
// What a player has and buys in a game with rewards, as the page shows it: the upgrades in the garage, how the car looks
// with them, and what every race is made with. The rules are in rules/purse.mjs and those beside it.

import { ease, light } from '../../../core/page/gl.js';
import { keyOf } from '../../../core/page/store.js';
import { written } from '../../../core/ui/texts.mjs';
import { gainOf, nextStep, secondOpen } from '../rules/next.mjs';
import { buy, paintsOf } from '../rules/purse.mjs';
import { priceOf } from '../rules/rewards.mjs';
import { homeFacts, placesOf } from '../ui/home.mjs';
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
    this.tell({ felt: { name, rows } });
    countTo('coinCount', had, purse.coins, calm ? 0 : 500);
    rows.forEach(({ now, then }, i) => countTo(`felt${i}`, now, then, calm ? 0 : 700, { digits: placesOf({ now, then }) }));
    sound.play('buy');
    this.buzz([20, 30, 40]);
    this.beat(`step-${line}`);
    this.refit();
    this.revving = REV;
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
