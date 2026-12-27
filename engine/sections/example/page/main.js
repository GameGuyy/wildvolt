// Starts an example game and moves between the menu, a level and the cards.
import { button, cardScreen, pair, say } from '../../../core/ui/parts.mjs';
import { written } from '../../../core/ui/texts.mjs';
import { Camera } from '../../../core/page/camera.js';
import { Controls } from '../../../core/page/controls.js';
import { Life, openPage } from '../../../core/page/life.js';
import { Menus } from '../../../core/page/menus.js';
import { Quality } from '../../../core/page/quality.js';
import { Sound } from '../../../core/page/sound.js';
import { keyOf, newSettings, openLine, packSettings, sealLine, takeSettings, unpackSettings, whole } from '../../../core/page/store.js';
import { STEP, createRound, driverOf, isWon, stepRound } from '../rules/sim.mjs';
import { placeOf } from './shapes.js';
import { LanternStage } from './stage.js';

const began = performance.now();
const $ = (id) => document.getElementById(id);

// ---- What this phone keeps: which levels are won ----

const empty = (game) => ({ opens: 0, won: [], settings: newSettings(game) });
function clean(data, game) {
  const progress = empty(game);
  if (!data || typeof data !== 'object') return progress;
  progress.opens = whole(data.opens, 1e6);
  progress.won = game.levels.map(({ name }) => keyOf(name)).filter((key) => Array.isArray(data.won) && data.won.includes(key));
  if (data.settings && typeof data.settings === 'object') takeSettings(progress.settings, data.settings);
  return progress;
}

const page = openPage({ empty, clean });
const { game, gameId, progress } = page;
const texts = game.words;
const stage = new LanternStage($('view'), game);
const camera = new Camera({ long: 1.8, wide: 1.8 });
const quality = new Quality();
const sound = new Sound(game, progress.settings);
/** A finger anywhere, or the space bar, counts once. */
class Touch extends Controls {
  down() { touched = true; }
  read() { if (this.keys.delete('Space')) touched = true; }
}
const controls = new Touch({ all: $('touch') });
const scene = { camera, time: 0, place: [0, 0, 0], bright: 0 };
let [index, round, touched, driver, left] = [0, createRound(game.levels[0]), false, null, 0];

// ---- The menu ----

class LevelMenu extends Menus {
  tuning(on) { $('menu').hidden = on; }
  turned(key) { if (key === 'shake') camera.jolt(0.8); }
  write() {
    const level = game.levels[index];
    $('name').textContent = game.title;
    $('levelName').textContent = level.name;
    $('levelNote').textContent = `${written(texts.lights, { n: level.need, all: level.swings })}${progress.won.includes(keyOf(level.name)) ? `, ${texts.won}` : ''}`;
    const words = this.words || this.unkept();
    $('notice').textContent = words;
    $('notice').hidden = !words;
  }
}

const app = {
  ...page, sound,
  save: () => life.save(),
  settingsChanged() { page.screens.tune(progress.settings); sound.apply(); app.save(); },
  line: () => sealLine([progress.opens.toString(36), packSettings(progress.settings).toString(36), progress.won.join('_') || '0'], gameId),
  /** Takes progress from another phone. False when the line is wrong. */
  takeLine(line) {
    const parts = openLine(line, gameId, '([0-9a-z]{1,6})-([0-9a-z]{1,5})-([0-9a-z_]{1,2000})');
    if (!parts) return false;
    const found = clean({ opens: 0, won: parts[2].split('_'), settings: unpackSettings(parseInt(parts[1], 36)) }, game);
    progress.won = [...new Set([...progress.won, ...found.won])];
    Object.assign(progress.settings, found.settings);
    app.settingsChanged();
    return true;
  },
  again: () => start(), resume: () => life.resume(), toMenu: () => life.toMenu(), testPhone: () => life.testPhone(),
};
const menu = new LevelMenu(app, texts.menu);

// ---- The life of the page ----

const life = new Life(page, { stage, camera, quality, sound, menu }, {
  playing: 'level',
  turned: 'any',
  parts: 2,
  scene,
  first: () => goTo(),
  behindTitle() { look(0); },
  touched() {},
  toMenu() { driver = null; menu.write(); $('menu').hidden = false; sound.setMusic('menu'); },
  advance(dt) {
    if (state.at === 'level') play(dt);
    look(dt);
  },
  quiet() { controls.clear(); touched = false; },
  resumed() { touched = false; },
  resized() {},
  async restore(step) { await stage.prepare(step); await stage.enter(game.levels[index].look); },
  startAgain() { start(); },
  test() { driver = driverOf('average', 7); return start(); },
  counts: () => true,
  say(words) { $('hint').textContent = words; },
  hooks: { controls, buzz: page.buzz, enter: (wish, make) => life.enter(wish, make), round: () => round, drive(style) { driver = driverOf(style, 7); } },
});
const { state } = life;

const goTo = () => life.enter(index, async () => {
  const { look: name } = game.levels[index];
  await stage.enter(name);
  return () => page.screens.paint(game.looks[name].glow);
});

/** Puts the eye and the lantern where they are now. */
function look(dt) {
  scene.time += dt;
  scene.place = placeOf(round);
  scene.bright += ((round.event === 'lit' || round.used ? 1.6 : 0.5) - scene.bright) * Math.min(1, dt * 8);
  const { feel } = page.screens.now;
  camera.circle({ pos: [0, 0, 0], baseForward: [0, 0, -1], baseUp: [0, 1, 0] }, 0, 5 * feel.far, 0.8, 0.5, dt, 0);
  camera.shake *= Math.exp(-4 * dt);
  camera.tremble(progress.settings.calm ? 0 : (0.004 + camera.shake ** 2 * 0.2) * feel.shake);
}

async function start() {
  if (!life.starting()) return;
  $('menu').hidden = true;
  await goTo();
  if (state.lost) return;
  round = createRound(game.levels[index]);
  [touched, left] = [false, 0];
  $('hud').hidden = false;
  $('hint').textContent = texts.hint;
  sound.setMusic('play');
  life.started();
}

function play(dt) {
  for (left += dt; left >= STEP && !round.over; left -= STEP) {
    stepRound(round, driver ? driver(round) : touched);
    touched = false;
    if (round.event) sound.play(round.event === 'lit' ? 'star' : 'down');
    if (round.event === 'lit' && !driver) page.buzz(20);
  }
  $('count').textContent = `${round.lit} / ${round.level.need}`;
  if (!round.over) return;
  if (state.test) { round = createRound(round.level); return; } // the phone test has its own end
  const won = isWon(round);
  const key = keyOf(round.level.name);
  if (won && !progress.won.includes(key)) progress.won.push(key);
  life.save();
  life.ended();
  sound.setMusic('end');
  const head = won ? texts.lit : texts.still_dark;
  const words = written(texts.lights, { n: round.lit, all: round.level.need });
  page.cards.open((about) => cardScreen(about, { head, body: [say(words)], buttons: [pair(button('home', texts.menu), button('again', texts.play_again, { skin: 'main', h: 48 }))] }), {
    name: 'finish', label: head, press: { home: () => life.toMenu(), again: () => start() },
  });
}

$('go').textContent = texts.play;
$('openSettings').setAttribute('aria-label', texts.settings);
$('pause').setAttribute('aria-label', texts.pause);
$('levelNext').setAttribute('aria-label', texts.next_level);
$('go').addEventListener('click', () => { sound.play('go2'); start(); });
$('openSettings').addEventListener('click', () => { sound.play('click'); menu.settings(); });
$('levelNext').addEventListener('click', () => { index = (index + 1) % game.levels.length; sound.play('click'); goTo(); menu.write(); });
requestAnimationFrame(life.tick);
life.boot(began);
