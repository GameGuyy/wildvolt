// What the player reads while racing. Nothing here is written unless it changed.

import { Callouts } from '../../../core/page/callouts.js';
import { stay } from '../../../core/page/motion.js';
import { setBar, setNeedle } from '../../../core/page/screens.js';
import { KMH, NITRO_MIN, PERFECT_FROM, PERFECT_TO } from '../rules/sim.mjs';
import { outline } from '../ui/outline.mjs';
import { speedIn } from '../ui/text.mjs';
import { clockText, countWord, playingScreen, saidAt, saidWord } from '../ui/screens.mjs';

const $ = (id) => document.getElementById(id);
const BURST_SHOWN = 1.35; // seconds that one turn of the ring stands for

export class Hud extends Callouts {
  /** `places` are the game's own places for the parts. */
  constructor(screens, places, texts) {
    super(screens.style.motion);
    this.screens = screens;
    this.places = places;
    this.texts = texts;
    this.now = { place: 1, cars: 6, lap: '', clock: clockText(0).slice(0, -1), speed: 0, nitro: 0, track: null };
    this.el = {};
    this.held = false; // whether only what is held is shown, as behind the Tune card
    this.draw();
  }

  /** Builds the screen, or puts it in its places again, and finds the parts that change. A game may have turned some off. */
  draw() {
    this.screens.draw('playing', (about) => {
      this.about = about;
      this.at = null;
      const screen = playingScreen(about, this.now, this.places);
      return this.held ? { ...screen, shade: null, parts: screen.parts.filter(({ held }) => held) } : screen;
    }, { into: 'hud', quiet: true });
    for (const id of ['placeNo', 'placeAll', 'lap', 'clock', 'map', 'speedNo', 'needle', 'bar', 'nitro']) this.el[id] = $(id);
    const { nitro } = this.el;
    this.run = nitro.querySelector('.run');
    const [a, b] = [PERFECT_FROM, PERFECT_TO].map((t) => (t / BURST_SHOWN) * 100);
    nitro.querySelector('.mark').setAttribute('stroke-dasharray', `0 ${a} ${b - a} 100`);
    this.pen = this.el.map?.getContext('2d');
    this.words.hint = $('hintBox');
  }

  /** Words that flash up stand on a plate of the game's style, clear of everything that is seen now. */
  put(el, text, colour) {
    const big = el === this.words.big;
    const { parts } = this.screens.shown.get('hud').placed;
    const boxes = parts.filter(({ name }) => name !== 'hint' || (big && performance.now() < this.hintUntil)).map(({ box }) => box);
    this.screens.sign(el, (about) => (big ? countWord(about, text) : saidWord(about, text, colour)), (w, h, about) => {
      const y = saidAt(boxes, w, h, about, big);
      // Nothing is read under such a word. After a count it comes back, after the word at the end it does not.
      if (big) for (const { box: [px, py, pw, ph], el: part, held, name } of parts) {
        if (held) continue;
        const under = py < y + h && py + ph > y && px < (about.w + w) / 2 && px + pw > (about.w - w) / 2;
        // How strong a hint is seen is moved already.
        if (name === 'hint') part.style.visibility = under && this.now.extra ? 'hidden' : '';
        else part.style.opacity = under ? 0 : '';
      }
      return y;
    });
  }

  count(text) {
    super.count(text);
    clearTimeout(this.bare);
    if (!this.over) this.bare = setTimeout(() => { for (const { el } of this.screens.shown.get('hud').placed.parts) el.style.opacity = el.style.visibility = ''; }, 1050); // a little longer than from one number to the next
  }

  still(name) { super.still(name); if (name === 'hint') this.hintUntil = 0; }

  begin(race, laps) {
    this.laps = laps;
    this.now.hint = '';
    Object.assign(this.now, { track: race.track, cars: race.cars.length, place: race.cars[0].place, lap: this.lapText(1) });
    this.draw();
    this.screens.comeIn('hud');
    this.clear();
    this.tick = 0;
    this.update(race, 1);
  }

  lapText(lap) { return this.laps > 1 ? `${this.texts.lap} ${lap}/${this.laps}` : this.texts.sprint; }

  update(race, dt) {
    const car = race.cars[0];
    this.set('fill', Math.round(car.nitro * 100), this.writeFill ??= (v) => { this.now.nitro = v / 100; setBar(this.el.bar, v / 100); });
    const timing = car.burst === 1 && car.burstTime < BURST_SHOWN;
    const now = timing && car.burstTime >= PERFECT_FROM && car.burstTime <= PERFECT_TO;
    this.set('timing', timing, this.writeTiming ??= (v) => { this.el.nitro.classList.toggle('timing', v); });
    this.set('now', now, this.writeNow ??= (v) => { this.el.nitro.classList.toggle('now', v); });
    this.set('ring', Math.round(timing ? (car.burstTime / BURST_SHOWN) * 100 : car.nitro * 100), this.writeRing ??= (v) => { this.run.style.strokeDasharray = `${v} 200`; });
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = 0.09;
    this.set('low', car.nitro < NITRO_MIN && !car.burst, this.writeLow ??= (v) => { this.el.bar?.classList.toggle('low', v); this.el.nitro.classList.toggle('empty', v); });
    this.set('speed', Math.round(car.speed * KMH), this.writeSpeed ??= (v) => { this.now.speed = v; this.write('speedNo', Math.round(speedIn(this.texts, v))); setNeedle(this.el.needle, v / 400); });
    this.set('place', car.place, this.writePlace ??= (v) => { this.now.place = v; this.write('placeNo', v); });
    this.set('lap', Math.min(car.lap, this.laps), this.writeLap ??= (v) => { this.now.lap = this.lapText(v); this.write('lap', this.now.lap); });
    this.set('clock', Math.floor((car.finishedAt || race.time) * 10), this.writeClock ??= (v) => { this.now.clock = clockText(v / 10).slice(0, -1); this.write('clock', this.now.clock); });
    this.drawMap(race);
  }

  /** `words` is what the core's Screens compares with, so that it does not write an old text again. */
  write(id, text) { const el = this.el[id]; if (el) el.textContent = el.words = String(text); }

  drawMap(race) {
    const g = this.pen;
    if (!g) return;
    const { width, height } = g.canvas;
    const { p, unit, style } = this.about;
    const k = width / (g.canvas.offsetWidth || 1);
    this.at ??= outline(race.track, width / k, height / k, { wide: 3 * unit }).at;
    g.clearRect(0, 0, width, height);
    for (let i = race.cars.length - 1; i >= 0; i--) {
      const { pos } = race.cars[i];
      const [x, y] = this.at(pos[0], pos[2]);
      g.beginPath();
      g.arc(x * k, y * k, (i ? 3.2 : 4.8) * unit * k, 0, 7);
      g.fillStyle = i ? (style.surface === 'glass' ? '#ff5a4d' : p.ink) : p.accent;
      g.fill();
      if (!i) { g.lineWidth = 1.6 * unit * k; g.strokeStyle = '#fff'; g.stroke(); }
    }
  }

  /** The hint is a part of the screen, with a box that grows with its words. */
  hint(text, ms = 4200) {
    this.now.hint = text;
    this.draw();
    this.hintUntil = performance.now() + ms;
    stay(this.words.hint, ms);
  }
}
