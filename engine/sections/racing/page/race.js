// One race as the player sees it: steps the simulation, and turns what
// happens in it into sound, sparks, shaking, slow motion and words.

import { clamp, ease, light } from '../../../core/page/gl.js';
import { letFall } from '../../../core/page/motion.js';
import { paperColours } from '../../../core/ui/confetti.mjs';
import { cloud, groundCar, sparks, trailCar } from './racers.js';
import { openingSweep } from './chase.js';
import { LEVELS } from '../../../core/page/quality.js';
import { drive } from '../rules/drivers.mjs';
import { stepRace } from '../rules/sim.mjs';

const STEP = 1 / 60;
const SLOW = 0.32; // how fast time goes in slow motion
const FIRE = ['#ff4d6d', '#ffd23f', '#35e0ff', '#7dff8a', '#c77dff'].map((c) => light(c).map((v) => v * 1.6));
const TRICKS = { flat: 'spin', roll: 'roll', flip: 'flip' };
const TIMES = ['', '', 'double', 'triple'];

export class Run {
  /** `parts`: stage, racers, camera, sound, hud, input, settings, `feel()`, vibrate, what to do at the end, and `aside()`, where a card leaves room. */
  constructor(parts) {
    Object.assign(this, parts);
    this.scene = { camera: this.camera, views: [], time: 0, dt: 0, blur: 0, rush: 0, floor: 0, velocity: [0, 0, 0] };
    this.effectState = { time: 0, dust: null, much: 1 };
    this.follow = { speed: 0, nitro: 0, slide: 0, air: null, sweep: 0, standing: false, crashed: false };
    this.driver = null; // a style from drivers.mjs plays for the person in tests
    this.time = 0;
  }

  /** `trial`: a phone test, which wins nothing. */
  begin(race, game, { teach = false, trial = false, own } = {}) {
    this.race = race;
    this.game = game;
    this.racers.enter(race, game, own);
    this.scene.views = this.racers.shown;
    this.camera.jump(this.racers.shown[0]);
    this.hold = 0;
    this.slow = 1;
    this.slowFor = 0;
    this.ended = 0;
    this.beside = 0; // how far left of the middle the winner's car is seen
    this.rush = 0;
    this.last = false;
    this.fireAt = 0;
    this.teach = teach;
    this.trial = trial;
    this.taught = 0;
    this.learnt = 0;
    this.heard = 0;
    this.fast = false;
    this.stage.effects.clear();
    this.setDust();
    this.sound.setCar(race.cars[0].car.body);
    this.sound.setMusic('play');
  }

  setDust() {
    const { air } = this.stage;
    const weather = this.stage.weather();
    this.effectState.dust = weather === 'rain' ? { tone: [0.72, 0.78, 0.86], much: 1.5, wet: true }
      : weather === 'snow' ? { tone: [0.95, 0.97, 1], much: 1.1, wet: true }
        : weather === 'dust' ? { tone: air.ground.map((v) => v * 0.8 + 0.12), much: 1.1, wet: false } : null;
  }

  /** Moves the race on by one moment of real time. */
  advance(dt) {
    const { race, racers, stage, camera } = this;
    if (this.slowFor > 0) this.slowFor -= dt;
    this.slow += ((this.slowFor > 0 ? SLOW : 1) - this.slow) * ease(this.slowFor > 0 ? 24 : 7, dt);
    const flow = dt * this.slow;
    this.hold += flow;
    let steps = 0;
    while (this.hold >= STEP && steps < 5) {
      this.step();
      this.hold -= STEP;
      steps++;
    }
    if (steps === 5) this.hold = 0; // too slow to keep up: the race runs slower instead of jumping
    this.time += flow;
    const me = race.cars[0];
    const { air } = stage;
    racers.blend(race, this.hold / STEP, flow, camera.eye, stage.world.parts.tile, clamp(air.night * 2 + (stage.weather() === 'rain' ? 1 : 0), 0, 1));
    this.look(me, dt);
    this.trails(flow);
    this.hear(me);
    this.hud.update(race, dt);
    this.rewards?.tellRace(this);
    if (this.ended) this.celebrate(flow);
    if (this.teach) this.lesson(me);
  }

  step() {
    const { race, input } = this;
    stepRace(race, this.driver ? drive(race, 0, this.driver) : input.now);
    this.racers.note(race);
    this.rewards?.note(race);
    const { events } = race;
    for (let i = 0; i < events.length; i++) this.happen(events[i]);
  }

  /** Only the eye moves, for a player who changes the camera in a pause. */
  stand(dt) {
    this.look(this.race.cars[0], dt);
    this.scene.dt = 0;
  }

  look(me, dt) {
    const { camera, racers, race, scene, settings, follow } = this;
    const view = racers.shown[0];
    const calm = settings.calm;
    const share = clamp(me.speed / me.top, 0, 1.3);
    const tall = this.tall();
    const from = this.rewards ? 0.8 : 1.1;
    if (this.ended > 0 && this.time - this.ended > from) {
      // Round the winner's car, wherever it rolls.
      const since = this.time - this.ended - from;
      camera.circle(view, (this.rewards ? 2.85 : 2.5) + since * (calm ? 0.08 : 0.2), tall ? 9 : 7.2, 1.9, tall ? 0.6 : 0.46, dt, tall ? -0.6 : 0.4, this.beside += ((tall ? 0 : this.aside()) - this.beside) * ease(2.2, dt));
      racers.makeWay(camera.eye);
    } else {
      follow.speed = share;
      follow.nitro = me.burst ? 0.45 + me.burst * 0.185 : me.pad > 0 ? 0.35 : 0;
      follow.slide = me.slide;
      follow.air = me.air;
      follow.standing = race.phase === 'countdown';
      follow.sweep = follow.standing ? openingSweep((race.steps + this.hold / STEP) / 60) : 0;
      follow.crashed = me.crashed > 0;
      camera.follow(view, follow, dt, tall, calm);
    }
    const rush = this.ended ? 0 : clamp((share - 0.72) * 1.5, 0, 0.5) + (me.burst ? 0.2 + me.burst * 0.1 : 0);
    this.rush += (rush * (calm ? 0.3 : 1) * this.feel().speed_lines - this.rush) * ease(5, dt);
    scene.time = this.time;
    scene.dt = dt * this.slow;
    scene.blur = clamp(me.speed / 58, 0, 1) * (calm ? 0.6 : 1);
    scene.rush = this.rush;
    scene.floor = view.road.pos[1];
    for (let i = 0; i < 3; i++) scene.velocity[i] = view.velocity[i];
  }

  trails(dt) {
    const { race, racers, stage, effectState } = this;
    const { effects, air, garage } = stage;
    effects.begin();
    effectState.time = this.time;
    effectState.much = LEVELS[this.quality.level].smoke;
    for (let i = 0; i < race.cars.length; i++) {
      const car = race.cars[i];
      const view = racers.shown[i];
      groundCar(effects, view, car.air ? car.air.height : 0, air);
      trailCar(effects, view, car, garage[view.car], effectState, dt);
    }
    const me = race.cars[0];
    if (me.wallRest > 0.1 && me.speed > 12 && !me.crashed) this.sparks(racers.shown[0], this.wallSide || 1, 1, 0.7);
    effects.update(dt);
  }

  /** Every third frame: engines change smoothly on their own. */
  hear(me) {
    if (this.heard++ % 3) return;
    const { racers, race, sound } = this;
    let near = 0;
    let side = 0;
    const view = racers.shown[0];
    for (let i = 1; i < race.cars.length; i++) {
      const other = racers.shown[i];
      const x = other.pos[0] - view.pos[0]; const y = other.pos[1] - view.pos[1]; const z = other.pos[2] - view.pos[2];
      const close = 1 - Math.sqrt(x * x + y * y + z * z) / 42;
      if (close > near) { near = close; side = clamp((x * view.right[0] + z * view.right[2]) / 9, -0.8, 0.8); }
    }
    sound.drive(me, false, near, side);
    const fast = !this.ended && (me.burst > 0 || this.last);
    if (fast !== this.fast) { this.fast = fast; sound.setMusic(fast ? 'fast' : this.ended ? 'end' : 'play'); }
  }

  shake(power) { if (!this.settings.calm) this.camera.jolt(power); }
  buzz(ms) { if (!this.driver) this.vibrate(ms); }
  slowly(seconds) { if (!this.settings.calm && !this.driver) this.slowFor = Math.max(this.slowFor, seconds * this.feel().slow_motion); }
  /** Part of a spark is a chance of one. */
  sparks(view, side, count, power) { sparks(this.stage.effects, view, side, Math.floor(count * this.feel().sparks + Math.random()), power); }

  happen(event) {
    const { kind, car, power, other, n } = event;
    const { hud, sound, racers, stage, race } = this;
    const mine = car === 0;
    const texts = this.game.words;
    const view = racers.shown[car] ?? racers.shown[0];
    const loud = mine ? 1 : clamp(1 - view.far / 60, 0, 1) * 0.6;
    const { effects } = stage;
    const smoke = SMOKE;
    switch (kind) {
      case 'count': hud.count(String(n)); sound.play('count'); this.buzz(20); break;
      case 'go': hud.count(texts.go); sound.play('go'); this.buzz(60); this.shake(0.25); break;
      case 'nitro': if (mine) { sound.play('nitro', 0.8, power > 0.5 ? 1.15 : 1); this.buzz(25); this.shake(0.3); } break;
      case 'perfect': if (mine) { sound.play('perfect'); hud.say(texts.perfect, '#ffd23f', 3); this.buzz([20, 30, 50]); this.shake(0.55); } break;
      case 'boost': if (mine) { sound.play('boost', 0.8); this.buzz(18); this.shake(0.25); } break;
      case 'jump': if (mine) { sound.play('jump', 0.8); if (power > 0.42) this.slowly(0.5); } break;
      case 'land':
        if (loud > 0.1) sound.play('land', loud);
        if (view.far < 80) cloud(effects, view, 9, this.effectState.dust?.tone ?? smoke, 0.8);
        if (mine) { this.shake(0.45 + power * 0.35); this.buzz(45); }
        break;
      case 'trick': if (mine) {
        const text = `${[TIMES[Math.min(n, 3)], TRICKS[race.cars[0].trick] ?? 'trick'].filter(Boolean).map((key) => texts[key]).join(' ')}!`;
        hud.say(text[0].toUpperCase() + text.slice(1), '#7dff8a', 2);
        sound.play('trick');
      } break;
      case 'near': if (mine) { hud.say(texts.near_miss, '#fff', 1); sound.play('near', 0.9, 1.1); } break;
      case 'hit':
        if (loud > 0.05) sound.play('hit', loud * (0.4 + power * 0.6), 0.9 + power * 0.2);
        if (view.far < 70) this.sparks(view, 1, 8, 0.8);
        if (mine || other === 0) { this.shake(0.25 + power * 0.45); this.buzz(30); }
        break;
      case 'wall':
        if (view.far < 70) this.sparks(view, n, 7, 0.5 + power);
        if (mine) { this.wallSide = n; sound.play('wall', 0.35 + power * 0.65); this.shake(0.15 + power * 0.5); this.buzz(20); }
        break;
      case 'crash':
        if (loud > 0.05) sound.play('crash', loud);
        if (view.far < 110) { cloud(effects, view, 14, smoke, 1.2); this.sparks(view, 1, 14, 1.4); this.sparks(view, -1, 14, 1.4); }
        if (mine) { this.shake(1); this.buzz(140); this.slowly(0.35); hud.say(texts.crash, '#ff6b5e', 3); }
        break;
      case 'back': view.flash = 1; if (mine) sound.play('up', 0.8); break;
      case 'knockout':
        if (mine) { hud.say(texts.knockout, '#ff8a3d', 4); sound.play('knockout'); this.shake(0.7); this.buzz([40, 30, 80]); this.slowly(0.55); }
        break;
      case 'knocked': if (mine) { hud.say(texts.knocked_out, '#ff6b5e', 4); sound.play('knockout', 0.8, 0.85); } break;
      case 'lap': if (mine) sound.play('lap'); break;
      case 'last_lap': if (mine) { this.last = true; hud.say(texts.last_lap, '#ffd23f', 3); } break;
      case 'place': if (mine && race.time > 2) sound.play(power ? 'up' : 'down', 0.45); break;
      case 'finish': if (mine) this.finish(); break;
      default:
    }
  }

  finish() {
    const { sound, race } = this;
    const me = race.cars[0];
    this.ended = this.time || 0.001;
    this.last = false;
    this.fast = false;
    sound.play('crowd', me.place <= 3 ? 1 : 0.55);
    sound.setMusic('end');
    if (this.rewards) setTimeout(() => sound.play(me.place > 3 ? 'down' : 'fanfare', 0.8, me.place === 1 ? 1 : 0.8), 450);
    this.buzz([60, 40, 120]);
    this.slowly(0.6);
    this.hud.last(me.place === 1 ? this.game.words.win : this.game.words.finish);
    const { confetti } = this.feel();
    if (me.place === 1 && confetti) letFall(confetti, paperColours(this.hud.screens.p));
    if (!this.trial) this.whenFinished(me.place, me.finishedAt);
  }

  /** Fireworks for the first three. */
  celebrate(dt) {
    const me = this.race.cars[0];
    this.fireAt -= dt;
    if (me.place > 3 || this.fireAt > 0 || this.time - this.ended > 14) return;
    this.fireAt = 0.3 + Math.random() * 0.25;
    const view = this.racers.shown[0];
    const [r, g, b] = FIRE[Math.floor(Math.random() * FIRE.length)];
    const side = (Math.random() - 0.5) * 22;
    const { forward } = this.camera; // where the player can see them
    const [x, y, z] = [0, 1, 2].map((i) => view.pos[i] + view.velocity[i] * 0.6 + this.camera.right[i] * side + forward[i] * 16 + (i === 1 ? 6 + Math.random() * 4 : 0));
    for (let i = 0; i < 34 * this.feel().sparks; i++) {
      const a = Math.random() * 6.283;
      const up = Math.random() * 2 - 1;
      const flat = Math.sqrt(1 - up * up) * (8 + Math.random() * 3);
      this.stage.effects.puff(1, x, y, z, Math.cos(a) * flat, up * 9 + 3, Math.sin(a) * flat, 0.1, 0, 0.8 + Math.random() * 0.5, r, g, b, 0);
    }
  }

  /**
   * Tells a new player what the buttons do, each when it can be used: to steer, until the player has steered; to drift,
   * once they steer; the nitro, when there is some and none is burning.
   */
  lesson(me) {
    const { hud, race, input } = this;
    const texts = this.game.words;
    if (race.phase !== 'racing' || this.ended) return;
    const steers = Math.abs(input.now.steer) > 0.3;
    const ready = me.nitro > 0.3 && !me.burst;
    const tell = (words, ms) => { hud.hint(words, ms); this.taught++; this.learnt = race.time; };
    const learn = () => { hud.still('hint'); this.taught++; this.learnt = race.time; };
    const steps = [
      () => { if (steers) { this.taught = 2; this.learnt = race.time; } else if (race.time > 1.2) tell(texts[`hint_${input.mode}`], Infinity); },
      () => { if (steers) learn(); },
      () => { if (me.drift) this.taught = 4; else if (steers && race.time > this.learnt + 0.8) tell(texts.hint_drift, 5200); },
      () => { if (me.drift && (this.rewards || race.time > this.learnt + 1.5)) learn(); else if (race.time > this.learnt + 5.2) this.taught++; },
      () => { if (me.burst) this.taught = 6; else if (ready && race.time > 5) tell(texts.hint_nitro, Infinity); },
      () => { if (me.burst) learn(); },
      () => { if (ready) tell(texts.hint_again, Infinity); },
      () => { if (me.burst) learn(); },
    ];
    steps[this.taught]?.();
  }
}
const SMOKE = [0.72, 0.72, 0.74];
