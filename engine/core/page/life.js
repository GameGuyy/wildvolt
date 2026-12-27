// The life of a page: loading, the first touch, Back, leaving and coming back, the picture taken away by the phone,
// the size of the picture, the frames, and the phone test. What is played in between belongs to the section.

import { closeCard, h, openCard } from './cards.js';
import { runsWell } from './quality.js';
import { Store } from './store.js';

const $ = (id) => document.getElementById(id);
const TEST_SECONDS = Number(new URLSearchParams(location.search).get('testSeconds')) || 20;

/**
 * What the page was made with, and what this phone kept: { game, gameId, version, store, progress, buzz }.
 * `empty(game)` gives new progress, with `opens` and `settings`; `clean(stored, game)` keeps what makes sense of old.
 */
export function openPage({ empty, clean }) {
  const { game, gameId, version } = JSON.parse($('game').textContent);
  const store = new Store(gameId);
  const kept = store.load();
  const progress = kept ? clean(kept, game) : empty(game);
  if (!kept && matchMedia('(prefers-reduced-motion: reduce)').matches) progress.settings.calm = true;
  progress.opens++;
  /** Shakes the phone for some ms, or for a list of on and off, unless the person turned that off. */
  const buzz = (ms) => { if (progress.settings.vibration) navigator.vibrate?.(ms); };
  return { game, gameId, version, store, progress, buzz };
}

/** Paints the page in the bright colour of a look. */
export function tint(glow) {
  const n = parseInt(glow.slice(1), 16);
  const bright = ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 118;
  document.documentElement.style.setProperty('--glow', glow);
  document.documentElement.style.setProperty('--on-glow', bright ? '#06090f' : '#fff');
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
    $('progress').firstElementChild.style.transform = `scaleX(${share})`;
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
    const { stage, state, measured, play, game } = this;
    this.began = began;
    for (const el of document.querySelectorAll('h1')) el.classList.toggle('long', game.title.length > 18);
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
      $('progress').hidden = true;
      $('start').hidden = false;
    }
    if (!this.heard) {
      this.heard = true;
      state.making = true;
      this.sound.prepare(() => new Promise((next) => setTimeout(next, 8))).catch(() => {}).then(() => { state.making = false; });
    }
  }

  refuse() {
    openCard([h('h2', { textContent: "This phone can't draw this game" }), h('p', { textContent: 'Try another browser, such as Chrome, or a newer phone.' })], { label: "This phone can't draw this game" });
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
    closeCard();
    state.test = null;
    state.at = 'menu';
    state.paused = false;
    $('hud').hidden = true;
    $('title').hidden = true;
    this.play.toMenu();
  }

  /** Before a game: darkens the screen. False when one is starting already. Call `started` once all is ready. */
  starting() {
    const { state } = this;
    if (state.at === 'starting') return false;
    state.at = 'starting';
    state.backed = false;
    this.fillScreen();
    this.guard();
    closeCard();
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

  dark(on) { $('shade').className = on ? 'on' : ''; }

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
    closeCard();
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
    if (state.lost || state.busy || !stage.world || state.paused || state.hidden || state.at === 'starting') return;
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

  listen() {
    const { state, sound, stage } = this;
    addEventListener('keydown', (e) => { if (state.at === 'title' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('start').click(); } });
    $('start').addEventListener('click', () => {
      if (state.at !== 'title') return;
      sound.wake();
      sound.play('go2');
      this.fillScreen();
      this.play.touched();
      $('title').hidden = true;
      this.toMenu();
    });
    // Browsers drop a click that comes right after a swipe, so lifting the finger counts too.
    for (const kind of ['pointerup', 'click']) $('pause').addEventListener(kind, () => { sound.play('click'); this.stop(); });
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
    if (state.test) this.play.say(this.play.testing, 6000);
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
      hooks: { state, stage, quality, progress, sound, ...this.play.hooks },
    };
  }
}
