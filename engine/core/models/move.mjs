// Plays movements on a built model: by name, blended from one to the next, with the arms free to do something else.
// Making a mover sets aside all the memory it needs; playing takes none.
import { clamp } from '../maths.mjs';
import { Pose } from './rig.mjs';
import { register, rigKind } from './registry.mjs';
import { THING_MOVES, THING_NAMES, solveThing, turnOwnParts } from './thing-moves.mjs';

register({ rigs: { thing: { controls: THING_NAMES.length, upper: new Uint8Array(THING_NAMES.length), moves: THING_MOVES, solve: solveThing, size: () => 1 } } });
const usable = (rig, move) => move && (!move.wings || rig.beast?.wings);
const kindOf = rigKind;

/**
 * The movements this rig has: [{ name, long, once, stays, arms, speed, lifts, low }], with speeds in metres a second
 * for its size. `lifts` says at what share of a jump the feet leave the ground. `low` is { from, to }
 * for a slide, else null: between those shares of its time it is down; how low, `slideHeight` measures.
 */
export function movementsOf(rig) {
  const kind = kindOf(rig);
  return Object.entries(kind.moves).filter(([, m]) => usable(rig, m))
    .map(([name, { long = 0, once = false, stays = false, arms = false, lifts = 0, low = null }]) => ({ name, long, once, stays, arms, speed: speedOf(rig, name), lifts, low: low && { ...low } }));
}
/** How fast a movement is meant to go for a rig of this size, in metres a second. */
export function speedOf(rig, name) {
  const kind = kindOf(rig); const move = Object.hasOwn(kind.moves, name) ? kind.moves[name] : null;
  if (!move?.speed) return 0;
  const size = kind.size(rig);
  return rig.kind === 'thing' ? move.speed : rig.kind === 'person' || rig.kind === 'beast' ? move.speed * Math.sqrt(size) : move.speed * size;
}
/**
 * How high a built model still reaches while its slide is down, in metres over the ground, with hair, hands and tail: a bar
 * to slide under hangs higher than this. A big head or a long tail counts, so it is measured, in a few milliseconds: ask
 * once for each model. 0 for one that cannot slide.
 */
export function slideHeight({ rig, mesh: { positions, joints, weights } }) {
  const mover = new Mover(rig); if (!mover.has('slide')) return 0;
  const { long, low } = kindOf(rig).moves.slide; const m = mover.joints; const STEPS = 8; let high = 0;
  mover.play('slide', { fade: 0 }); mover.step(low.from * long);
  for (let n = 0; n <= STEPS; n++) {
    for (let i = 0; i < positions.length; i += 3) {
      let y = 0; const four = (i / 3) * 4;
      for (let k = four; k < four + 4; k++) if (weights[k]) { const o = joints[k] * 12 + 4; y += weights[k] * (m[o] * positions[i] + m[o + 1] * positions[i + 1] + m[o + 2] * positions[i + 2] + m[o + 3]); }
      if (y > high) high = y;
    }
    mover.step(((low.to - low.from) * long) / STEPS);
  }
  return high / 255;
}
/** A number from outside, or `usual` when it is none. */
const number = (v, usual = 0) => (Number.isFinite(v) ? v : usual);
const LONGEST_STEP = 10; // seconds
const CHANGE = 36; // metres a second in a second: the most that the steps follow a change of speed within one gait

export class Mover {
  constructor(rig) {
    const kind = kindOf(rig);
    this.rig = rig; this.kind = kind;
    this.pose = new Pose(rig);
    this.now = new Float64Array(kind.controls); // what is shown
    this.from = new Float64Array(kind.controls); // what a change of movement starts from
    this.top = new Float64Array(kind.controls); // the movement of the arms
    this.options = { speed: 0, aim: 0, steer: 0, phase: 0, travel: 0 };
    this.name = 'idle'; this.gait = 'idle'; this.time = 0; this.pace = 1; this.speed = 0; this.aim = 0; this.steer = 0; this.open = 0; this.age = 0;
    this.fade = 0; this.fadeLong = 0;
    this.pacing = 0; // the speed that the steps have now; within a gait it follows `speed`
    this.was = ''; this.wasTime = 0; this.wasSpeed = 0; // the gait that goes on under a change to another, so that the feet keep walking
    this.armsName = ''; this.armsTime = 0; this.armsShare = 0;
    this.lookTurn = 0; this.lookNod = 0;
    // How far the feet are in their round, from 0 to 1. It is kept, never worked out from the distance gone, so that a
    // change of speed, which changes how long the steps are, does not move a foot.
    this.phase = 0;
    this.travel = 0; // metres gone in this gait
    this.step(0);
  }

  has(name) { return Object.hasOwn(this.kind.moves, name) && Boolean(usable(this.rig, this.kind.moves[name])); }

  /**
   * Goes over to a movement in `fade` seconds. `speed` in metres a second; left out, it is the movement's own, but one that
   * ends, such as a jump or a slide, keeps the speed that there is, and the gait from before it goes on with that.
   * Asking for the movement that is already going
   * changes only its speed, unless it is one that ends or `again` is set. The steps follow a change of speed of up to
   * 36 metres a second in a second at once and a larger one within a moment, so that no foot jumps; a game that must have
   * no sliding at all changes its own speed no faster than that.
   * A movement that ends can be fitted to the game: `from` starts it part of the way in, from 0 to 1, and `long` is how
   * many seconds the rest takes. A jump that leaves the ground at once and lands with the game is
   * play('jump', { from: lifts, long: seconds in the air }), with `lifts` from `movementsOf`.
   * Movements of the arms alone, such as `shoot`, are laid over what the legs do. Gives false for an unknown name.
   */
  play(name, { speed, fade = 0.18, again = false, from = 0, long } = {}) {
    if (!this.has(name)) return false;
    const move = this.kind.moves[name];
    if (move.arms) { this.armsName = name; this.armsTime = 0; return true; }
    const before = this.pacing;
    const going = this.speed || this.kind.moves[this.name].speed; // on the way already, if only at no speed at all
    if (Number.isFinite(speed)) this.speed = speed;
    else if (move.once ? move.speed && !going : name !== this.gait) this.speed = speedOf(this.rig, name);
    if (!move.once) this.gait = name;
    if (name === this.name && !move.once && !again) return true;
    const both = this.kind.moves[this.name].speed && move.speed;
    this.was = both && this.fade <= 0 ? this.name : ''; this.wasTime = this.time; this.wasSpeed = before; this.pacing = this.speed;
    this.from.set(this.now); this.fade = Math.max(0, number(fade, 0.18)); this.fadeLong = this.fade;
    this.name = name; this.time = 0; this.pace = 1;
    if (move.once) {
      this.time = clamp(number(from), 0, 1) * move.long;
      if (long > 0 && Number.isFinite(long) && this.time < move.long) this.pace = (move.long - this.time) / long;
      // Who slides is down in time, however short the slide: `slideHeight` counts on it.
      if (move.low) { this.fade = Math.min(this.fade, Math.max(0, move.low.from * move.long - this.time) / this.pace); this.fadeLong = this.fade; }
    }
    if (!both) { this.travel = 0; this.phase = move.start ?? 0; }
    return true;
  }

  /** Whether a movement that ends has ended. */
  get done() { const move = this.kind.moves[this.name]; return Boolean(move.once) && this.time >= move.long - 1e-9; }

  /** Goes on by `dt` seconds and works out `pose.joints`. */
  step(dt) {
    const { kind, rig, now, from, top, options } = this;
    const move = kind.moves[this.name];
    const by = dt > 0 ? Math.min(dt, LONGEST_STEP) : 0; // neither back in time nor into nowhere
    this.time += by * this.pace;
    this.pacing += clamp(this.speed - this.pacing, -CHANGE * by, CHANGE * by);
    if (move.speed) {
      this.travel += by * this.pacing;
      if (move.rate) { const p = this.phase + by * move.rate(rig, this.pacing); this.phase = p - Math.floor(p); }
    }
    options.aim = clamp(number(this.aim), 0, 1); options.speed = move.speed ? this.pacing : 0; options.steer = number(this.steer);
    options.phase = this.phase; options.travel = this.travel;
    move.play(now, rig, move.once ? Math.min(this.time, move.long) : this.time, options);
    if (this.fade > 0) {
      this.fade = Math.max(0, this.fade - by);
      if (this.was) {
        const old = kind.moves[this.was]; this.wasTime += by; options.speed = this.wasSpeed; // the old steps stay as long as they were
        old.play(from, rig, old.once ? Math.min(this.wasTime, old.long) : this.wasTime, options);
      }
      const u = 1 - this.fade / (this.fadeLong || 1); const s = u * u * (3 - 2 * u);
      for (let i = 0; i < now.length; i++) now[i] = from[i] + (now[i] - from[i]) * s;
    }
    if (this.armsName) {
      const arms = kind.moves[this.armsName];
      this.armsTime += by;
      const ends = clamp((arms.long + 0.14 - this.armsTime) / 0.14, 0, 1);
      this.armsShare = Math.min(1, this.armsTime / (options.aim > 0.5 ? 0.02 : 0.09)) * ends;
      if (ends <= 0) { this.armsName = ''; this.armsShare = 0; } else {
        options.speed = 0;
        arms.play(top, rig, Math.min(this.armsTime, arms.long), options);
        const { upper } = kind; const s = this.armsShare;
        for (let i = 0; i < now.length; i++) if (upper[i]) now[i] += (top[i] - now[i]) * s;
      }
    }
    if (kind.look) { now[kind.look[0]] = number(this.lookTurn); now[kind.look[1]] = number(this.lookNod); }
    kind.solve(this.pose, now);
    if (rig.own) { this.age += by; turnOwnParts(this.pose, this.age, this.travel, options.steer, number(this.open)); }
  }

  /** The matrices for the shader: three rows of four numbers for each joint. */
  get joints() { return this.pose.joints; }

  /** Writes where a named point is now: its x, y and z directions and its place, twelve numbers. */
  point(name, out) { return this.pose.point(name, out); }
}
