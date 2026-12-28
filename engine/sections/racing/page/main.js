// Starts a race game and moves between the garage, the race and the cards.

import { RaceStage } from './stage.js';
import { Chase } from './chase.js';
import { Racers, groundCar, trailCar } from './racers.js';
import { Quality } from '../../../core/page/quality.js';
import { RaceSound } from './engines.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Menu } from './menu.js';
import { Run } from './race.js';
import { Rewards } from './rewards.js';
import { allStars, better, clean, emptyProgress, fromLine, noteRace, toLine } from './save.js';
import { Life, openPage } from '../../../core/page/life.js';
import { createRace, fingerprint } from '../rules/sim.mjs';
import { frameAt } from '../rules/track.mjs';

const began = performance.now();
const $ = (id) => document.getElementById(id);
const page = openPage({ empty: emptyProgress, clean });
const { game, gameId, progress, screens } = page;

const canvas = $('view');
canvas.setAttribute('aria-label', 'The race');
const stage = new RaceStage(canvas, game);
const camera = new Chase();
const racers = new Racers(9);
const quality = new Quality((navigator.deviceMemory ?? 4) <= 4 && matchMedia('(pointer: coarse)').matches ? 0.7 : 0.9);
const sound = new RaceSound(game, progress.settings);
const hud = new Hud(screens, game.screens.playing.places, game.words);
const input = new Input();

/** What the game wants and the person chose, for the parts that obey it. */
function tune() {
  const { steer, feel, sharp } = screens.tune(progress.settings);
  input.sharp = sharp;
  input.setMode(steer);
  camera.feel = feel;
}
camera.feel = screens.now.feel;
input.sharp = screens.now.sharp;

const rewards = game.rewards ? new Rewards({ game, progress, sound, stage, buzz: page.buzz, save: () => life.save(), home: () => life.toMenu(),
  refit: () => Object.assign(racers.shown[0], rewards.look(state.at === 'menu' ? menu.car : progress.car), { flash: progress.settings.calm ? 0.2 : 0.7 }) }) : null;

/** Every way out of a race. A car that was won in it is shown first, and then home. */
const leave = (go) => { if (rewards?.prizes.length) rewards.reveal(); else go(); };

const app = {
  ...page, sound, rewards,
  save: () => life.save(),
  settingsChanged() { tune(); sound.apply(); app.save(); },
  line: () => toLine(progress, gameId),
  /** Takes progress from another phone. Null when the line is wrong. */
  takeLine(line) {
    const found = fromLine(line, gameId, game);
    if (!found) return null;
    Object.assign(progress.settings, found.settings);
    Object.assign(progress, better(progress, found, game));
    app.settingsChanged();
    show(found.car);
    menu.car = found.car;
    return { lost: found.purseLost && game.words.purse_lost };
  },
  showCar(index) { show(index); },
  /** Behind the Tune card the car stands as it is seen in a race, over its buttons. In a pause it is the race itself, standing still. */
  tuning(on) {
    state.tuning = hud.held = on;
    document.body.classList.toggle('tuning', on);
    if (state.paused) { hud.draw(); input.spots = null; return; }
    $('menu').hidden = on;
    $('hud').hidden = !on;
    hud.draw();
    if (on) camera.jump(racers.shown[0]); else menu.write();
  },
  jolt() { camera.showShake(); },
  showRace() { clearTimeout(app.waiting); app.waiting = setTimeout(() => visit(), 260); },
  startRace, again: () => leave(() => startRace(state.raceIndex, progress.car, state.round)),
  toMenu: () => leave(() => life.toMenu()), dark: (on) => life.dark(on), resume: () => life.resume(), testPhone: () => life.testPhone(),
  nextRace: () => leave(() => {
    const { index, round } = rewards?.next() ?? { index: (state.raceIndex + 1) % game.races.length };
    startRace(index, progress.car, round);
  }),
};
const menu = new Menu(app);
if (rewards) rewards.menu = menu;
const run = new Run({
  stage, camera, racers, sound, hud, input, quality, rewards, settings: progress.settings, feel: () => screens.now.feel, vibrate: page.buzz, whenFinished,
  tall: () => innerHeight > innerWidth, aside: () => (state.at === 'end' ? 1 - screens.middle('cards', 0.5)[0] * 2 : 0),
});

const life = new Life(page, { stage, camera, quality, sound, menu }, {
  playing: 'race',
  turned: 'landscape',
  parts: game.cars.length + 16,
  scene: run.scene,
  async first() { menu.race = menu.suggest(); await goTo(menu.race); },
  behindTitle() { show(menu.car); },
  touched() { tune(); },
  toMenu,
  advance(dt) { if (state.paused) run.stand(dt); else if (state.at === 'race' || state.at === 'end') run.advance(dt); else garage(dt); },
  quiet() { input.clear(); sound.drive(QUIET, true, 0, 0); },
  resumed() { input.clear(); },
  resized() { input.spots = null; hud.at = null; },
  async restore(step) {
    const { race, raceIndex } = state;
    await stage.prepare(step);
    rewards?.look(state.at === 'menu' ? menu.car : progress.car); // drawn as soon as the place is there
    await stage.enter(race.track, game.races[raceIndex].track, step);
    if (state.at === 'menu') show(menu.car);
  },
  startAgain() { startRace(menu.race, progress.car, menu.round); },
  test() { run.driver = 'average'; return startRace(menu.race, progress.car); },
  counts: () => state.race.phase !== 'countdown',
  say(words, ms) { hud.hint(words, ms); },
  hooks: {
    run, input, keys: rewards?.keys,
    fingerprint: () => fingerprint(state.race),
    /** Lets a test driver play, or gives the wheel back with null. */
    driver(style) { run.driver = style; },
    /** Runs the race on without drawing, until `test` is true or `most` steps are done. */
    skip(most, test = () => false) {
      let n = 0;
      while (n < most) { n++; run.step(); if (test(state.race, state.race.cars[0])) break; }
      if (!run.hud.over) run.hud.still('big');
      return n;
    },
  },
});
const { state } = life;
Object.assign(state, { race: null, raceIndex: 0, round: 1 });

const goTo = (index) => life.enter(index, async () => {
  const race = createRace(game, index, { seed: seed(), car: menu.car });
  await stage.enter(race.track, game.races[index].track, life.breathe);
  return () => {
    state.race = race;
    state.raceIndex = index;
    dress(game.races[index]);
    menu.outline(game.races[index].track, race.track);
  };
});
const seed = () => (run.driver ? 7 : 1 + Math.floor(Math.random() * 1e6));

function dress(race) {
  const { glow } = game.looks[game.tracks.find((t) => t.name === race.track).look];
  screens.paint(glow);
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
  racers.enter(state.race, game, rewards?.look(car));
  run.scene.views = [racers.shown[0]];
  stage.effects.clear();
  if (state.at === 'menu') sound.play('shift', 0.6, 0.8);
}

async function visit() {
  const index = menu.race;
  if (state.at !== 'menu') return;
  const other = game.races[index].track !== stage.world?.name;
  if (other) life.dark(true);
  await new Promise((done) => setTimeout(done, other ? 200 : 0));
  await goTo(index);
  if (state.at !== 'menu' || menu.race !== index) return;
  show(menu.car);
  life.dark(false);
}

function toMenu() {
  run.driver = null;
  menu.car = progress.car;
  if (rewards) {
    $('flash').hidden = true; // the name of the rival is on it
    rewards.hush();
  }
  // After a finish the large button leads on; after a race that was left, back to it.
  if (rewards?.finished) { rewards.finished = false; menu.race = menu.suggest(); }
  show(menu.car);
  menu.show();
  sound.setMusic('menu');
  sound.drive(QUIET, true, 0, 0);
  return menu.race !== state.raceIndex && visit();
}
const QUIET = { speed: 0, top: 50, slide: 0, steer: 0, burst: 0, pad: 0, crashed: 0, wallRest: 0 };

/** As at a middling speed. */
const TUNING = { speed: 0.6, nitro: 0, slide: 0, air: false, sweep: 0, standing: false, crashed: false };

let angle = 2.5; // the front of the car, and its side

function garage(dt) {
  const { race } = state;
  const tall = innerHeight > innerWidth;
  angle += dt * (progress.settings.calm ? 0.05 : 0.2);
  run.time += dt;
  rewards?.pose(race.cars[0]);
  racers.blend(race, 1, dt, camera.eye, stage.world.parts.tile, stage.air.night > 0.2 ? 1 : 0);
  const view = racers.shown[0];
  rewards?.rev(dt);
  // In the middle of what the panels leave free.
  const [x, y] = screens.middle($('menu').hidden ? (rewards?.shelf ? 'cards' : 'title') : 'menu');
  if (state.tuning) camera.follow(view, TUNING, dt, tall, progress.settings.calm);
  else if (rewards) rewards.stand(camera, view, angle, dt, tall, x, y);
  else camera.circle(view, angle, tall ? 7 : 7.4, tall ? 2 : 1.35, tall ? 0.86 : 0.36, dt, (tall ? 3.4 : 2.4) * (y - 0.5) - 0.15, 1 - x * 2);
  stage.effects.begin();
  groundCar(stage.effects, view, 0, stage.air);
  if (rewards?.shelf) trailCar(stage.effects, view, race.cars[0], stage.garage[view.car], run.effectState, dt);
  stage.effects.update(dt);
  const { scene } = run;
  scene.time = run.time; scene.dt = dt; scene.blur = 0; scene.rush = 0; scene.floor = view.pos[1]; scene.velocity.fill(0);
}

// ---- The race ----

async function startRace(index, car, round = 1) {
  if (!life.starting()) return;
  menu.race = index;
  menu.round = round;
  menu.hide();
  clearTimeout(app.waiting);
  await new Promise((done) => setTimeout(done, 200));
  await goTo(index);
  if (state.lost) return;
  const race = createRace(game, index, { seed: seed(), car, ...rewards?.own(index, round) });
  state.race = race;
  state.round = round;
  $('hud').hidden = false;
  $('flash').hidden = false;
  hud.now.extra = rewards?.begin(race, index, round);
  hud.begin(race, race.laps);
  input.clear();
  input.measure();
  const teach = !state.test && allStars(progress, game) === 0;
  document.body.classList.toggle('first', teach && !!rewards);
  run.begin(race, game, { teach, trial: Boolean(state.test), own: rewards?.look(car) });
  const told = app.toSay || rewards?.before(teach);
  if (told) { hud.hint(told, rewards ? 6500 : 5200); app.toSay = ''; }
  life.started();
}

function whenFinished(place, seconds) {
  const race = game.races[state.raceIndex];
  const stars = Math.max(0, 4 - place);
  const had = allStars(progress, game);
  const better = noteRace(progress, race, stars, seconds, state.round);
  const has = allStars(progress, game);
  const pay = rewards?.finish(state.race, state.raceIndex, state.round, stars);
  const unlocked = game.cars.filter((car) => car.stars > had && car.stars <= has);
  rewards?.prizes.push(...unlocked.map((car) => game.cars.indexOf(car)));
  app.save();
  const which = state.race;
  const wait = setInterval(() => {
    if (state.race !== which || state.at !== 'race') { clearInterval(wait); return; }
    if (state.paused || run.time - run.ended < 1.9) return;
    clearInterval(wait);
    life.ended();
    $('flash').hidden = true;
    const podium = [...which.cars].sort((a, b) => a.place - b.place).filter((car, i) => i < 3 || car === which.cars[0]).map((car, i, all) => {
      // Several rivals may drive the same car.
      const twins = all.slice(0, i).filter((other) => other !== which.cars[0] && other.car.name === car.car.name).length;
      return { name: (rewards && game.rivals[car.who]?.name) ?? car.car.name + (twins ? ` ${twins + 1}` : ''), place: car.place, me: car === which.cars[0] };
    });
    menu.finish({ podium, place, seconds, stars, better, unlocked, race, pay, hasNext: state.raceIndex + 1 < game.races.length });
  }, 100);
}

input.onNoTilt = () => {
  const words = game.words.no_tilt;
  progress.settings.tune = { ...progress.settings.tune, steer: 'buttons' };
  app.settingsChanged();
  if (state.at === 'race') hud.hint(words, 5200);
  else if (state.at === 'starting') app.toSay = words;
  else menu.say(words);
};

dress(game.races[0]);
// A phone may only be asked to feel tilting from a touch.
if (screens.now.steer !== 'tilt') input.setMode(screens.now.steer);
requestAnimationFrame(life.tick);
life.boot(began);
