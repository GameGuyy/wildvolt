// A page with the runner and the dog and nothing else, on everything that the core gives to a section. It is no section
// and no game: browser.mjs and sheets.mjs drive it.
import '../../../models/beasts/index.mjs';
import '../../../models/person/index.mjs';
import { Mover, speedOf } from '../../../models/move.mjs';
import { Camera } from '../../../page/camera.js';
import { Life, openPage, tint } from '../../../page/life.js';
import { Menus } from '../../../page/menus.js';
import { Quality } from '../../../page/quality.js';
import { Sound } from '../../../page/sound.js';
import { SETTINGS } from '../../../page/store.js';
import { FieldStage } from './stage.js';

const began = performance.now();
const $ = (id) => document.getElementById(id);
const page = openPage({ empty: () => ({ opens: 0, settings: { ...SETTINGS } }), clean: () => ({ opens: 0, settings: { ...SETTINGS } }) });
const { game } = page;
const stage = new FieldStage($('view'), game);
const camera = new Camera({ long: 1, wide: 1 });
const sound = new Sound(game, page.progress.settings);
const quality = new Quality();
const menu = new Menus({ ...page, sound, resume: () => life.resume(), toMenu: () => life.toMenu() }, 'Menu');
const scene = { camera, time: 0, actors: [] };
const came = []; // who has come, and when
let look = Object.keys(game.looks)[0];

const life = new Life(page, { stage, camera, quality, sound, menu }, {
  playing: 'show', turned: 'any', testing: '', parts: 3, scene,
  async first() {
    await goTo(look);
    others();
  },
  behindTitle() { advance(0); }, touched() {}, toMenu() { $('hud').hidden = false; },
  advance, quiet() {}, resumed() {}, resized() {}, startAgain() {}, test() {}, counts: () => true, say() {},
  async restore(step) { await stage.prepare(step); stage.world = null; await stage.enter(look); },
  hooks: { came, scene, camera, goTo: (name) => goTo(name), sheet },
});

const goTo = (name) => life.enter(name, async () => {
  await stage.enter(name);
  look = name;
  if (!scene.actors.length) await join(game.models[0], [0, 0, 0], life.breathe); // the hero first
  return () => { tint(game.looks[name].glow); $('name').textContent = name; };
});
/** The rest comes behind the title, a little in every frame. */
async function others() { for (const model of game.models.slice(1)) await join(model, [0.9, 0, 0.4]); }

async function join(model, at, breathe) {
  const figure = await stage.cast.add(model, breathe);
  const mover = new Mover(figure.rig);
  mover.play('run', { fade: 0 });
  came.push({ name: model.name, at: performance.now() });
  scene.actors.push({ figure, mover, at, turn: 0, holds: mover.rig.points.hand_right ? 'hand_right' : null });
}

function advance(dt) {
  scene.time += dt;
  for (const { mover } of scene.actors) mover.step(dt);
  camera.circle({ pos: [0.3, 0, 0], baseForward: [0, 0, -1], baseUp: [0, 1, 0] }, 0.5 + scene.time * 0.3, 4.2, 1.6, 0.5, dt, 0.8);
}

/** The poses of the sheets as one picture: { picture, notes }. Each cell says who, in which movement, and from where. */
function sheet(cells, { width, height, columns }, air) {
  const out = document.createElement('canvas');
  Object.assign(out, { width, height });
  const paper = out.getContext('2d');
  const [w, h] = [Math.floor(width / columns), Math.floor(height / Math.ceil(cells.length / columns))];
  stage.resize(w, h);
  const spot = new Float32Array(12);
  const notes = cells.map((cell, i) => {
    const { figure } = scene.actors[cell.who];
    const mover = new Mover(figure.rig);
    mover.play(cell.move ?? 'idle', { fade: 0, speed: cell.speed });
    mover.step(cell.t ?? 0);
    for (const [name, seconds, options] of cell.then ?? []) { mover.play(name, options); for (let left = seconds; left > 0; left -= 1 / 60) mover.step(Math.min(left, 1 / 60)); }
    let [high, tall] = cell.focus;
    let mid = [0, 0];
    if (cell.on) { mover.point(cell.on, spot); high = spot[10]; mid = [spot[9], spot[11]]; }
    const { turn = 0, pitch = 0.12 } = cell;
    const eye = new Camera({ long: 1, wide: 1 });
    Object.assign(eye, { wide: 0.2, aspect: w / h, near: 0.1, far: 900 });
    // `turn` 0 shows the face, as in the old viewer: the eye stands ahead, at -z.
    const far = tall / 2 / 0.2;
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    eye.place = [mid[0] * c + mid[1] * s, 0, mid[0] * s - mid[1] * c];
    eye.aim(Math.PI, Math.cos(pitch) * far, high + Math.sin(pitch) * far, high, 0);
    const { bare, crowd, holds, squash, nod, lean, about, tint: dyed } = cell;
    stage.draw({ camera: eye, time: 1, bare, air: air ? { ...stage.air, ...air } : undefined, actors: [{ figure, mover, at: [0, cell.lift ?? 0, 0], turn, crowd, holds, squash, nod, lean, about, tint: dyed }] }, cell.level ?? 0);
    paper.drawImage(stage.canvas, (i % columns) * w, Math.floor(i / columns) * h);
    return { ...stage.stats, speed: speedOf(figure.rig, 'run') };
  });
  life.fit();
  return { picture: out.toDataURL('image/jpeg', 0.9), notes };
}

requestAnimationFrame(life.tick);
life.boot(began);
