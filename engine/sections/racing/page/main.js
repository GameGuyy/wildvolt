// Starts the game and moves between the garage, the race and the cards.

import { Stage } from './stage.js';
import { Camera } from '../../../core/page/camera.js';
import { Racers, groundCar } from './racers.js';
import { Quality, runsWell } from '../../../core/page/quality.js';
import { Sound } from '../../../core/page/sound.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Menu } from './menu.js';
import { Run } from './race.js';
import { Store, allStars, better, clean, emptyProgress, noteRace } from './save.js';
import { closeCard, h, openCard } from '../../../core/page/cards.js';
import { createRace, fingerprint } from '../rules/sim.mjs';
import { frameAt } from '../rules/track.mjs';

const began = performance.now();
const { game, gameId, version } = JSON.parse(document.getElementById('game').textContent);
const $ = (id) => document.getElementById(id);
const pause = () => new Promise((done) => setTimeout(done, 0));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const canvas = $('view');
canvas.setAttribute('aria-label', 'The race');
const store = new Store(gameId);
const kept = store.load();
const progress = kept ? clean(kept, game) : emptyProgress(game);
if (!kept && reduced.matches) progress.settings.calm = true;
progress.opens++;

const stage = new Stage(canvas, game);
const camera = new Camera();
const racers = new Racers(9);
const quality = new Quality((navigator.deviceMemory ?? 4) <= 4 && matchMedia('(pointer: coarse)').matches ? 0.7 : 0.9);
const sound = new Sound(game, progress.settings);
const input = new Input();
const hud = new Hud();

const measured = { gl: false, saves: 'new', ready: 0, fps: 0, p95: 0, opens: progress.opens };
const state = { at: 'boot', paused: false, hidden: document.hidden, lost: false, ready: false, busy: false, race: null, raceIndex: 0, test: null, making: false, resized: false, guarded: Boolean(history.state?.wvr), backed: false };

const app = {
  game, gameId, progress, store, sound,
  save() { store.save(progress); measured.saves = store.state; },
  settingsChanged() { input.setMode(progress.settings.steering); sound.apply(); app.save(); },
  takeProgress(found) { Object.assign(progress.settings, found.settings); Object.assign(progress, better(progress, found)); app.settingsChanged(); show(found.car); },
  showCar(index) { show(index); },
  showRace() { clearTimeout(app.waiting); app.waiting = setTimeout(() => visit(), 260); },
  startRace, again: () => startRace(state.raceIndex, progress.car), toMenu, resume, testPhone,
  nextRace() { menu.race = (state.raceIndex + 1) % game.races.length; startRace(menu.race, progress.car); },
};
const menu = new Menu(app);
const run = new Run({ stage, camera, racers, sound, hud, input, quality, settings: progress.settings, whenFinished, tall: () => innerHeight > innerWidth });

// ---- Loading ----

let last = 0;
/** Lets the page breathe when work has taken a while. */
async function breathe() {
  if (performance.now() - last < 14) return;
  await pause();
  last = performance.now();
}

function bar(share) {
  $('progress').firstElementChild.style.transform = `scaleX(${share})`;
  $('progress').setAttribute('aria-valuenow', Math.round(share * 100));
}

let loading = Promise.resolve();
/** Goes to the place of a race. One at a time; only the newest wish counts. */
function goTo(index) {
  goTo.wanted = index;
  loading = loading.catch(() => {}).then(async () => {
    if (goTo.wanted !== index || state.lost) return;
    const race = createRace(game, index, { seed: seed(), car: menu.car });
    state.busy = true;
    try { await stage.enter(race.track, game.races[index].track, breathe); } finally { state.busy = false; }
    if (goTo.wanted !== index) return;
    state.race = race;
    state.raceIndex = index;
    tint(game.races[index]);
    menu.outline(race.track);
    fit();
  });
  return loading;
}
const seed = () => (run.driver ? 7 : 1 + Math.floor(Math.random() * 1e6));

function tint(race) {
  const { glow } = game.looks[game.tracks.find((t) => t.name === race.track).look];
  const n = parseInt(glow.slice(1), 16);
  const bright = ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 118;
  document.documentElement.style.setProperty('--glow', glow);
  document.documentElement.style.setProperty('--on-glow', bright ? '#06090f' : '#fff');
  hud.glow = glow;
}

async function boot() {
  tint(game.races[0]);
  for (const el of document.querySelectorAll('h1')) el.classList.toggle('long', game.title.length > 18);
  input.setMode(progress.settings.steering === 'tilt' ? 'buttons' : progress.settings.steering);
  let done = 0;
  const parts = game.cars.length + 16;
  const step = async () => { bar(Math.min(1, ++done / parts)); await breathe(); };
  if (!stage.open()) { refuse(); return; }
  try {
    await stage.prepare(step);
    menu.race = menu.suggest();
    await goTo(menu.race);
    if (!stage.ready) throw new Error('no place');
  } catch (error) {
    if (state.lost) return; // tried again when the picture comes back
    console.warn(String(error?.message ?? error));
    refuse();
    return;
  }
  bar(1);
  show(menu.car);
  frame(performance.now());
  stage.settle();
  measured.gl = true;
  measured.ready = performance.now() - began;
  state.ready = true;
  app.save();
  if (state.at === 'boot') {
    state.at = 'title';
    document.body.classList.remove('boot');
    $('progress').hidden = true;
    $('start').hidden = false;
  }
  if (!app.heard) {
    app.heard = true;
    state.making = true;
    sound.prepare(() => new Promise((next) => setTimeout(next, 8))).catch(() => {}).then(() => { state.making = false; });
  }
}

function refuse() {
  openCard([h('h2', { textContent: "This phone can't draw this game" }), h('p', { textContent: 'Try another browser, such as Chrome, or a newer phone.' })], { label: "This phone can't draw this game" });
}

// ---- The garage ----

function show(car) {
  if (!state.race) return;
  state.race = createRace(game, state.raceIndex, { seed: 1, car });
  // In the middle of the road, clear of walls and gates.
  const me = state.race.cars[0];
  me.s = Math.min(34, state.race.track.length / 4);
  me.x = 0;
  const spot = frameAt(state.race.track, me.s, 0);
  me.pos = spot.pos; me.forward = spot.forward; me.up = spot.up;
  racers.enter(state.race, game);
  run.scene.views = [racers.shown[0]];
  stage.effects.clear();
  if (state.at === 'menu') sound.play('shift', 0.6, 0.8);
}

async function visit() {
  const index = menu.race;
  if (state.at !== 'menu') return;
  const other = game.races[index].track !== stage.world?.name;
  if (other) $('shade').className = 'on';
  await new Promise((done) => setTimeout(done, other ? 200 : 0));
  await goTo(index);
  if (state.at !== 'menu' || menu.race !== index) return;
  show(menu.car);
  $('shade').className = '';
}

function toMenu() {
  closeCard();
  state.test = null;
  run.driver = null;
  state.at = 'menu';
  state.paused = false;
  $('hud').hidden = true;
  $('title').hidden = true;
  menu.car = progress.car;
  show(menu.car);
  menu.show();
  sound.setMusic('menu');
  sound.drive(QUIET, true, 0, 0);
  if (menu.race !== state.raceIndex) visit();
}
const QUIET = { speed: 0, top: 50, slide: 0, steer: 0, burst: 0, pad: 0, crashed: 0, wallRest: 0 };

/** Full screen and lying flat, where the browser lets us. */
async function fillScreen() {
  if (!matchMedia('(pointer: coarse)').matches || document.fullscreenElement) return;
  try {
    await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    await screen.orientation?.lock?.('landscape');
  } catch { /* it also works as it is */ }
}

addEventListener('keydown', (e) => { if (state.at === 'title' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('start').click(); } });
$('start').addEventListener('click', () => {
  if (state.at !== 'title') return;
  sound.wake();
  sound.play('go2');
  fillScreen();
  if (progress.settings.steering === 'tilt') input.setMode('tilt');
  $('title').hidden = true;
  toMenu();
});

// ---- The race ----

async function startRace(index, car) {
  if (state.at === 'starting') return;
  state.at = 'starting';
  state.backed = false;
  fillScreen();
  guard();
  closeCard();
  $('shade').className = 'on';
  menu.race = index;
  menu.hide();
  clearTimeout(app.waiting);
  await new Promise((done) => setTimeout(done, 200));
  await goTo(index);
  if (state.lost) return;
  const race = createRace(game, index, { seed: seed(), car });
  state.race = race;
  $('hud').hidden = false;
  input.clear();
  input.measure();
  hud.begin(race, race.laps);
  run.begin(race, game, { teach: !state.test && allStars(progress, game) === 0, trial: Boolean(state.test) });
  state.at = 'race';
  state.paused = false;
  if (app.toSay) { hud.hint(app.toSay, 5200); app.toSay = ''; }
  if (state.hidden || state.backed) stop();
  $('shade').className = '';
}

function whenFinished(place, seconds) {
  const race = game.races[state.raceIndex];
  const stars = Math.max(0, 4 - place);
  const had = allStars(progress, game);
  const better = noteRace(progress, race, stars, seconds);
  const has = allStars(progress, game);
  const unlocked = game.cars.filter((car) => car.stars > had && car.stars <= has);
  app.save();
  const which = state.race;
  const wait = setInterval(() => {
    if (state.race !== which || state.at !== 'race') { clearInterval(wait); return; }
    if (state.paused || run.time - run.ended < 1.9) return;
    clearInterval(wait);
    state.at = 'end';
    $('hud').hidden = true;
    menu.finish({ place, seconds, stars, better, unlocked, race, hasNext: state.raceIndex + 1 < game.races.length });
  }, 100);
}

function stop() {
  if (state.at !== 'race' || state.paused) return;
  if (state.test) { toMenu(); menu.stopped(); return; } // half a test says nothing
  state.paused = true;
  input.clear();
  sound.drive(QUIET, true, 0, 0);
  sound.setMusic('menu');
  menu.pause();
}

function resume() {
  closeCard();
  if (state.at !== 'race' || !state.paused) return;
  sound.wake();
  sound.play('click');
  sound.setMusic('race');
  fillScreen();
  guard();
  input.clear();
  state.paused = false;
  before = 0;
}

/** Gives the phone's Back something to take away, so that it pauses the race before it leaves the game. */
function guard() {
  if (state.guarded) return;
  try { history.pushState({ wvr: true }, ''); state.guarded = true; } catch { /* a page inside an app may not */ }
}
addEventListener('popstate', () => {
  if (!state.guarded) return;
  state.guarded = false;
  if (state.at === 'race') stop();
  else if (state.at === 'starting') state.backed = true;
  else history.back(); // no race to protect: leave, as was asked
});

input.onNoTilt = () => {
  const words = "This phone can't feel tilting here. Steering is back to buttons.";
  progress.settings.steering = 'buttons';
  app.settingsChanged();
  if (state.at === 'race') hud.hint(words, 5200);
  else if (state.at === 'starting') app.toSay = words;
  else menu.say(words);
};

// Browsers drop a click that comes right after a swipe, so lifting the finger counts too.
for (const kind of ['pointerup', 'click']) $('pause').addEventListener(kind, () => { sound.play('click'); stop(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'p') stop(); });

// ---- Every frame ----

let before = 0;
let asked = 0;
let angle = 2.5; // the front of the car, and its side

function tick(now) {
  asked = requestAnimationFrame(tick);
  frame(now);
}

function frame(now) {
  const gap = before ? now - before : 16.7;
  before = now;
  if (state.lost || state.busy || !stage.world || !state.race || state.paused || state.hidden || state.at === 'starting') return;
  if (state.resized) applySize();
  const work = performance.now();
  const dt = Math.min(0.1, Math.max(0.001, gap / 1000));
  if (state.at === 'race' || state.at === 'end') run.advance(dt);
  else garage(dt);
  stage.draw(run.scene, quality.level);
  if (state.test) sample(gap);
  if (state.making) quality.forget(); // slow for another reason
  else if (quality.note(gap, performance.now() - work)) fit();
}

function garage(dt) {
  const { race } = state;
  const tall = innerHeight > innerWidth;
  const low = innerHeight < 480 || tall;
  angle += dt * (progress.settings.calm ? 0.05 : 0.2);
  run.time += dt;
  racers.blend(race, 1, dt, camera.eye, stage.world.parts.tile, stage.air.night > 0.2 ? 1 : 0);
  const view = racers.shown[0];
  camera.circle(view, angle, tall ? 7 : 7.4, tall ? 2 : 1.35, tall ? 0.86 : 0.36, dt, tall ? -1.6 : low ? -0.25 : 0.1, tall ? 0 : 0.1); // clear of the panels
  stage.effects.begin();
  groundCar(stage.effects, view, 0, stage.air);
  stage.effects.update(dt);
  const { scene } = run;
  scene.time = run.time; scene.dt = dt; scene.blur = 0; scene.rush = 0; scene.floor = view.pos[1]; scene.velocity.fill(0);
}

/** Asks for a new drawing size. It empties the picture, so it is done right before the next one is drawn. */
function fit() {
  state.resized = true;
  input.spots = null;
  if (state.paused && stage.world && !state.lost) { applySize(); stage.draw(run.scene, quality.level); }
}
function applySize() {
  state.resized = false;
  const [w, tall] = quality.size(innerWidth, innerHeight, devicePixelRatio);
  stage.resize(w, tall);
  camera.aspect = w / tall;
}
addEventListener('resize', fit);

// ---- Leaving, coming back, and losing the picture ----

document.addEventListener('visibilitychange', () => {
  state.hidden = document.hidden;
  sound.hide(state.hidden);
  if (state.hidden) { stop(); app.save(); } else before = 0;
});
addEventListener('pagehide', () => app.save());
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) stop(); });
for (const kind of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(kind, () => sound.wake(), { capture: true, passive: true });
document.addEventListener('contextmenu', (e) => { if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault(); });

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  state.lost = true;
  stage.ready = false;
  stop();
  let waited = 0;
  clearInterval(app.giveUp);
  app.giveUp = setInterval(() => {
    if (!document.hidden) waited += 250;
    if (waited >= 6000 && state.lost) { clearInterval(app.giveUp); refuse(); }
  }, 250);
});
canvas.addEventListener('webglcontextrestored', async () => {
  clearInterval(app.giveUp);
  state.lost = false;
  if (state.at === 'boot') { boot(); return; }
  const { race, at } = state;
  try {
    await stage.prepare(breathe);
    await stage.enter(race.track, game.races[state.raceIndex].track, breathe);
  } catch { if (!state.lost) refuse(); return; }
  before = 0;
  if (at === 'starting') { state.at = 'menu'; startRace(menu.race, progress.car); }
  else fit();
});

// ---- Test my phone: a real race driven by a test driver ----

const TEST_SECONDS = Number(new URLSearchParams(location.search).get('testSeconds')) || 20;

async function testPhone() {
  state.test = { gaps: new Float32Array(6000), count: 0, time: 0 };
  run.driver = 'average';
  await startRace(menu.race, progress.car);
  if (state.test) hud.hint('Testing. The game drives by itself for a moment.', 6000);
}

function sample(gap) {
  const { test, race } = state;
  if (race.phase === 'countdown' || state.at !== 'race' || state.making || gap > 1000) return;
  test.time += gap / 1000;
  if (test.count < test.gaps.length) test.gaps[test.count++] = gap;
  if (test.time < TEST_SECONDS) return;
  const sorted = test.gaps.slice(0, test.count).sort();
  measured.fps = 1000 / sorted[test.count >> 1];
  measured.p95 = sorted[Math.min(test.count - 1, Math.floor(test.count * 0.95))];
  const line = resultLine();
  toMenu(); // the race ends here: nothing goes on behind the card
  menu.tested(runsWell(measured.fps, measured.p95), line);
}

function result() {
  return { ...measured, audio: sound.state === 'running', size: `${canvas.width}x${canvas.height}`, scale: quality.scale, level: quality.level, ...stage.stats };
}
function resultLine() {
  const r = result();
  const ok = (v) => (v ? 'ok' : 'no');
  return `WVR v${version} fps=${Math.round(r.fps)} p95=${Math.round(r.p95)} ready=${(r.ready / 1000).toFixed(1)}s size=${r.size}/${r.level} saves=${r.saves} gl=${ok(r.gl)} audio=${ok(r.audio)}`;
}

// Read by our own tests, in a computer's browser and on a phone.
window.wvr = {
  get ready() { return state.ready; },
  get at() { return state.paused ? 'paused' : state.at; },
  result, resultLine,
  hooks: {
    state, run, stage, quality, input, progress, sound,
    fingerprint: () => fingerprint(state.race),
    /** Lets a test driver play, or gives the wheel back with null. */
    driver(style) { run.driver = style; },
    /** Runs the race on without drawing, until `test` is true or `most` steps are done. */
    skip(most, test = () => false) {
      let n = 0;
      while (n < most) { n++; run.step(); if (test(state.race, state.race.cars[0])) break; }
      return n;
    },
  },
};

requestAnimationFrame(tick);
boot();
