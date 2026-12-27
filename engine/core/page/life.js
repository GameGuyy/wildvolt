// The life of a page: loading, the first touch, Back, leaving and coming back, the picture taken away by the phone,
// the size of the picture, the frames, and the phone test. What is played in between belongs to the section.

import { noPictureCard } from '../ui/cards.mjs';
import { TOUCH } from '../ui/layout.mjs';
import { Cards } from './cards.js';
import { runsWell } from './quality.js';
import { Screens, setBar } from './screens.js';
import { Store } from './store.js';

const $ = (id) => document.getElementById(id);
const TEST_SECONDS = Number(new URLSearchParams(location.search).get('testSeconds')) || 20;

/**
 * What the page was made with, and what this phone kept: { game, gameId, version, store, progress, buzz },
 * with `screens` and `cards`, which put the game's screens on the page.
 * `empty(game)` gives new progress, with `opens` and `settings`; `clean(stored, game)` keeps what makes sense of old.
 */
export function openPage({ empty, clean }) {
  const { game, gameId, version } = JSON.parse($('game').textContent);
  const store = new Store(gameId);
  const kept = store.load();
  const progress = kept ? clean(kept, game) : empty(game);
  if (!kept && matchMedia('(prefers-reduced-motion: reduce)').matches) progress.settings.calm = true;
  progress.opens++;
  const screens = new Screens(game);
  screens.tune(progress.settings);
  /** Shakes the phone for some ms, or for a list of on and off, as strongly as the game and the person want it. */
  const buzz = (ms) => {
    const much = screens.now.feel.buzz;
    const on = (one, i = 0) => (i % 2 ? one : Math.round(one * much));
    if (progress.settings.vibration && much) navigator.vibrate?.(Array.isArray(ms) ? ms.map(on) : on(ms));
  };
  return { game, gameId, version, store, progress, buzz, screens, cards: new Cards(screens) };
}

export class Life {
  /**
   * `page` is what openPage gave. `parts`: stage, camera, quality, sound, menu. `play` is what the section does; its
   * parts are listed in engine/sections/README.md.
   */
  constructor(page, parts, play) {
    Object.assign(this, page, parts, { play });
    this.measured = { gl: false, saves: 'new', ready: 0, fps: 0, p95: 0, opens: this.progress.opens };
    /** `at`: boot, title, menu, starting, the word in `play.playing`, or end. */
    this.state = { at: 'boot', paused: false, hidden: document.hidden, lost: false, ready: false, busy: false, test: null, making: false, resized: false, guarded: Boolean(history.state?.wvr), backed: false };
    this.breath = 0;
    this.before = 0; // when the last frame was drawn
    this.loading = Promise.resolve();
    this.breathe = this.breathe.bind(this);
    this.tick = this.tick.bind(this);
    this.fit = this.fit.bind(this);
    this.touch = this.touch.bind(this);
    this.screens.start(false, this.touch);
    this.listen();
    this.show();
  }

  save() { this.store.save(this.progress); this.measured.saves = this.store.state; }

  // ---- Loading ----

  /** Lets the page breathe when work has taken a while. */
  async breathe() {
    if (performance.now() - this.breath < 14) return;
    await new Promise((done) => setTimeout(done, 0));
    this.breath = performance.now();
  }

  bar(share) {
    setBar($('progress'), share);
    $('progress').setAttribute('aria-valuenow', Math.round(share * 100));
  }

  /**
   * Goes to a place. One at a time; only the newest `wish` counts. `make` builds it, and may give a function: what to
   * do once the place is there and still wanted.
   */
  enter(wish, make) {
    const { state } = this;
    this.wish = wish;
    this.loading = this.loading.catch(() => {}).then(async () => {
      if (this.wish !== wish || state.lost) return;
      let then;
      state.busy = true;
      try { then = await make(); } finally { state.busy = false; }
      if (this.wish !== wish) return;
      then?.();
      this.fit();
    });
    return this.loading;
  }

  /** Starts everything. `began` is when the page's code started. */
  async boot(began) {
    const { stage, state, measured, play } = this;
    this.began = began;
    let done = 0;
    const step = async () => { this.bar(Math.min(1, ++done / play.parts)); await this.breathe(); };
    if (!stage.open()) { this.refuse(); return; }
    try {
      await stage.prepare(step);
      await play.first();
      if (!stage.ready) throw new Error('no place');
    } catch (error) {
      if (state.lost) return; // tried again when the picture comes back
      console.warn(String(error?.message ?? error));
      this.refuse();
      return;
    }
    this.bar(1);
    play.behindTitle();
    this.frame(performance.now());
    stage.settle();
    measured.gl = true;
    measured.ready = performance.now() - began;
    state.ready = true;
    this.save();
    if (state.at === 'boot') {
      state.at = 'title';
      document.body.classList.remove('boot');
      this.screens.start(true, this.touch);
    }
    if (!this.heard) {
      this.heard = true;
      state.making = true;
      this.sound.prepare(() => new Promise((next) => setTimeout(next, 8))).catch(() => {}).then(() => { state.making = false; });
    }
  }

  refuse() {
    this.cards.open(noPictureCard, { label: this.game.words.no_picture });
  }

  // ---- From the title to the menu, into a game, and back ----

  /** Full screen and turned as the game wants it, where the browser lets us. */
  async fillScreen() {
    if (!matchMedia('(pointer: coarse)').matches || document.fullscreenElement) return;
    try {
      await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
      await screen.orientation?.lock?.(this.play.turned);
    } catch { /* it also works as it is */ }
  }

  toMenu() {
    const { state } = this;
    this.cards.close();
    state.test = null;
    state.at = 'menu';
    state.paused = false;
    $('hud').hidden = true;
    $('title').hidden = true;
    return this.play.toMenu();
  }

  /** Before a game: darkens the screen. False when one is starting already. Call `started` once all is ready. */
  starting() {
    const { state } = this;
    if (state.at === 'starting') return false;
    state.at = 'starting';
    state.backed = false;
    this.fillScreen();
    this.guard();
    this.cards.close();
    this.dark(true);
    return true;
  }

  started() {
    const { state } = this;
    state.at = this.play.playing;
    state.paused = false;
    if (state.hidden || state.backed) this.stop();
    this.dark(false);
  }

  /** A game is over: the screen for playing goes, and the section shows how it went. */
  ended() {
    this.state.at = 'end';
    $('hud').hidden = true;
  }

  dark(on) { $('black').className = on ? 'on' : ''; }

  stop() {
    const { state, sound, menu } = this;
    if (state.at !== this.play.playing || state.paused) return;
    if (state.test) { this.toMenu(); menu.stopped(); return; } // half a test says nothing
    state.paused = true;
    this.play.quiet();
    sound.setMusic('menu');
    menu.pause();
  }

  resume() {
    const { state, sound } = this;
    this.cards.close();
    if (state.at !== this.play.playing || !state.paused) return;
    sound.wake();
    sound.play('click');
    sound.setMusic('play');
    this.fillScreen();
    this.guard();
    this.play.resumed();
    state.paused = false;
    this.before = 0;
  }

  /** Gives the phone's Back something to take away, so that it pauses the game before it leaves it. */
  guard() {
    if (this.state.guarded) return;
    try { history.pushState({ wvr: true }, ''); this.state.guarded = true; } catch { /* a page inside an app may not */ }
  }

  // ---- Every frame ----

  tick(now) {
    requestAnimationFrame(this.tick);
    this.frame(now);
  }

  frame(now) {
    const { state, stage, quality } = this;
    const gap = this.before ? now - this.before : 16.7;
    this.before = now;
    if (state.lost || state.busy || !stage.world || (state.paused && !state.tuning) || state.hidden || state.at === 'starting') return;
    if (state.resized) this.applySize();
    const work = performance.now();
    this.play.advance(Math.min(0.1, Math.max(0.001, gap / 1000)));
    stage.draw(this.play.scene, quality.level);
    if (state.test) this.sample(gap);
    if (state.making) quality.forget(); // slow for another reason
    else if (quality.note(gap, performance.now() - work)) this.fit();
  }

  /** Asks for a new drawing size. It empties the picture, so it is done right before the next one is drawn. */
  fit() {
    const { state, stage } = this;
    state.resized = true;
    this.play.resized();
    if (state.paused && stage.world && !state.lost) { this.applySize(); stage.draw(this.play.scene, this.quality.level); }
  }

  applySize() {
    this.state.resized = false;
    const [w, tall] = this.quality.size(innerWidth, innerHeight, devicePixelRatio);
    this.stage.resize(w, tall);
    this.camera.aspect = w / tall;
  }

  // ---- What the person and the phone do ----

  /** The first touch. */
  touch() {
    const { state, sound } = this;
    if (state.at !== 'title') return;
    sound.wake();
    sound.play('go2');
    this.fillScreen();
    this.play.touched();
    $('title').hidden = true;
    this.toMenu();
  }

  listen() {
    const { state, sound, stage } = this;
    addEventListener('keydown', (e) => { if (state.at === 'title' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.touch(); } });
    // Browsers drop a click that comes right after a swipe, so lifting the finger counts too.
    // One that was pulled away from the button is taken back.
    let from = null; // the finger on pause; others may come and go meanwhile
    const onPause = ({ target }) => target.closest('#pause');
    $('hud').addEventListener('pointerdown', (e) => { if (onPause(e)) from = [e.clientX, e.clientY, e.pointerId]; });
    const pressed = (e) => {
      if (!onPause(e) || (e.type === 'pointerup' && !(from?.[2] === e.pointerId && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < TOUCH / 2))) return;
      sound.play('click');
      this.stop();
    };
    for (const kind of ['pointerup', 'click']) $('hud').addEventListener(kind, pressed);
    addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'p') this.stop(); });
    addEventListener('popstate', () => {
      if (!state.guarded) return;
      state.guarded = false;
      if (state.at === this.play.playing) this.stop();
      else if (state.at === 'starting') state.backed = true;
      else history.back(); // nothing to protect: leave, as was asked
    });
    addEventListener('resize', this.fit);

    document.addEventListener('visibilitychange', () => {
      state.hidden = document.hidden;
      sound.hide(state.hidden);
      if (state.hidden) { this.stop(); this.save(); } else this.before = 0;
    });
    addEventListener('pagehide', () => this.save());
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) this.stop(); });
    for (const kind of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(kind, () => sound.wake(), { capture: true, passive: true });
    document.addEventListener('contextmenu', (e) => { if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault(); });

    stage.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      state.lost = true;
      stage.ready = false;
      this.stop();
      let waited = 0;
      clearInterval(this.giveUp);
      this.giveUp = setInterval(() => {
        if (!document.hidden) waited += 250;
        if (waited >= 6000 && state.lost) { clearInterval(this.giveUp); this.refuse(); }
      }, 250);
    });
    stage.canvas.addEventListener('webglcontextrestored', async () => {
      clearInterval(this.giveUp);
      state.lost = false;
      if (state.at === 'boot') { this.boot(this.began); return; }
      const { at } = state;
      try {
        await this.play.restore(this.breathe);
      } catch { if (!state.lost) this.refuse(); return; }
      this.before = 0;
      if (at === 'starting') { state.at = 'menu'; this.play.startAgain(); }
      else this.fit();
    });
  }

  // ---- Test my phone: a real game driven by a test driver ----

  async testPhone() {
    const { state } = this;
    state.test = { gaps: new Float32Array(6000), count: 0, time: 0 };
    await this.play.test();
    if (state.test) this.play.say(this.game.words.testing, 6000);
  }

  sample(gap) {
    const { state, measured } = this;
    const { test } = state;
    if (!this.play.counts() || state.at !== this.play.playing || state.making || gap > 1000) return;
    test.time += gap / 1000;
    if (test.count < test.gaps.length) test.gaps[test.count++] = gap;
    if (test.time < TEST_SECONDS) return;
    const sorted = test.gaps.slice(0, test.count).sort();
    measured.fps = 1000 / sorted[test.count >> 1];
    measured.p95 = sorted[Math.min(test.count - 1, Math.floor(test.count * 0.95))];
    const line = this.resultLine();
    this.toMenu(); // the game ends here: nothing goes on behind the card
    this.menu.tested(runsWell(measured.fps, measured.p95), line);
  }

  result() {
    const { stage, quality } = this;
    return { ...this.measured, audio: this.sound.state === 'running', size: `${stage.canvas.width}x${stage.canvas.height}`, scale: quality.scale, level: quality.level, ...stage.stats };
  }

  resultLine() {
    const r = this.result();
    const ok = (v) => (v ? 'ok' : 'no');
    return `WVR v${this.version} fps=${Math.round(r.fps)} p95=${Math.round(r.p95)} ready=${(r.ready / 1000).toFixed(1)}s size=${r.size}/${r.level} saves=${r.saves} gl=${ok(r.gl)} audio=${ok(r.audio)}`;
  }

  /** Read by our own tests, in a computer's browser and on a phone. */
  show() {
    const { state, stage, quality, progress, sound } = this;
    window.wvr = {
      get ready() { return state.ready; },
      get at() { return state.paused ? 'paused' : state.at; },
      result: () => this.result(), resultLine: () => this.resultLine(),
      hooks: { state, screens: this.screens, stage, quality, progress, sound, ...this.play.hooks },
    };
  }
}
