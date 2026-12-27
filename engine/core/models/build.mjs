// Turns a compiled model into a mesh and its joints. The same model always gives the same bytes.
import { Mesh } from './mesh.mjs';
import { simplifying } from './simplify.mjs';
import { turned } from './space.mjs';
import { Rig } from './rig.mjs';
import { baseOf } from './registry.mjs';
import { PARTS, buildParts, buildingParts } from './parts.mjs';
import { runLater, runNow, through } from './work.mjs';

/** The most triangles at each level of detail: near, further off, far away. */
export const MOST_TRIANGLES = [6000, 1500, 250];

/** The way out of a frame whose axes are square and equally long. */
export const outOf = (f) => {
  const x = [f[0], f[3], f[6]]; const y = [f[1], f[4], f[7]]; const z = [f[2], f[5], f[8]];
  const at = turned([...x, ...y, ...z, 0, 0, 0], f.slice(9));
  return [...x, ...y, ...z, ...at.map((v) => -v)];
};
/** How a person carries this thing: a word of person/moves.mjs. */
export const carryOf = (model) => { const { carry } = baseOf(model); return typeof carry === 'function' ? carry(model) : carry ?? 'ball'; };

/** The joints of an object. A base adds one for each piece that moves by itself. */
export class Joints {
  constructor(list = [{ name: 'body', parent: -1, at: [0, 0, 0] }]) { this.list = list; this.moves = []; }

  /** `move` is { by, axis, amount }; see thing-moves.mjs. */
  add(name, at, move = null, parent = 0) {
    let own = name;
    for (let n = 2; this.list.some((j) => j.name === own); n++) own = `${name}_${n}`;
    this.list.push({ name: own, parent, at });
    const id = this.list.length - 1;
    if (move) this.moves.push({ joint: id, ...move });
    return id;
  }
}
/** Everything in the hand of a person goes with the hand. */
export const inHand = (joint) => ({ add: () => joint, list: [], moves: [] });

/** Draws an object where the mesh's frame is, and gives its points in its own places. */
export const drawThing = (...given) => runNow(drawingThing(...given));
export function* drawingThing(mesh, model, joints) {
  const base = baseOf(model);
  const points = base.build ? base.build(mesh, model, joints) ?? {} : {};
  yield;
  return { ...points, ...(yield* buildingParts(mesh, model, joints, points, undefined, drawingThing)) };
}

/**
 * How many triangles the parts of a model are drawn with before they are simplified, which is what a build costs. Every part
 * is drawn once and counted for each copy; it stops soon after `most`. Gives { all, worst }: `worst` is the dearest part.
 * `known` remembers the models inside this one.
 */
export function drawnTriangles(model, most, known = new Map()) {
  if (known.has(model)) return known.get(model);
  let all = 0; let worst = null; let dearest = 0;
  const drawn = (parts) => { const mesh = new Mesh(0); drawThing(mesh, { ...model, parts }, new Joints()); return mesh.triangles; };
  const own = baseOf(model).build ? drawn([]) : 0;
  all += own;
  for (const thing of Object.values(model.holds ?? {})) all += drawnTriangles(thing, most, known).all;
  for (const p of model.parts) {
    if (all > most) break;
    if (PARTS[p.type].bare) continue;
    const once = p.type === 'piece' ? drawnTriangles(p.model, most, known).all : partAlone(p);
    const cost = once * p.copies * (p.mirror ? 2 : 1);
    if (cost > dearest) { dearest = cost; worst = p; }
    all += cost;
  }
  known.set(model, { all, worst });
  return known.get(model);
}
function partAlone(p) {
  const mesh = new Mesh(0);
  buildParts(mesh, { parts: [{ ...p, on: null, moves: 'none', copies: 1, mirror: false }] }, new Joints());
  return mesh.triangles;
}

function* building(mesh, model) {
  const base = baseOf(model); const joints = new Joints();
  if (base.creature) return yield* through(base.creature(mesh, model, joints, (...given) => buildParts(...given, drawingThing)));
  const points = yield* drawingThing(mesh, model, joints);
  const rig = new Rig('thing', joints.list, Object.fromEntries(Object.entries(points).map(([name, f]) => [name, { joint: f.joint ?? 0, frame: f.slice(0, 12) }])));
  rig.moves = joints.moves;
  return rig;
}
const build = (mesh, model) => runNow(building(mesh, model));
/** The same rig with the joints of added parts behind its own. */
export function grown(rig, joints) {
  const more = new Rig(rig.kind, joints.list, rig.points);
  return Object.assign(more, { measure: rig.measure, holds: rig.holds, moves: joints.moves, own: rig.count });
}

const LONGEST = new WeakMap(); // how large each object is, so that details too small to see can be left out
function longestOf(model) {
  if (!LONGEST.has(model)) {
    const mesh = new Mesh(2); build(mesh, model); const p = mesh.points; let most = 0;
    for (let k = 0; k < 3; k++) { let low = Infinity; let high = -Infinity;
      for (let i = k; i < p.length; i += 3) { low = Math.min(low, p[i]); high = Math.max(high, p[i]); } if (p.length) most = Math.max(most, high - low); }
    LONGEST.set(model, most);
  }
  return LONGEST.get(model);
}
/** The names and places of a model's points, and how many joints it has. Quick: it draws the far level only. */
export function pointsOf(model) { const rig = build(new Mesh(2), model); return { points: rig.points, joints: rig.count, moves: rig.moves ?? [] }; }

const EASY = 250; // at a distance no part may cling to its triangles more than this
/**
 * The meshes of a model at the levels asked for, as a job in steps (see work.mjs). The crowd level of a person or an animal
 * is the near one with fewer triangles, so asking for both together costs little more than the near one alone.
 */
function* levels(model, wanted) {
  const { creature } = baseOf(model); const made = [];
  let near = null;
  for (const detail of [...wanted].sort((a, b) => a - b)) {
    const fromNear = creature && detail < 2;
    if (!fromNear || !near) {
      const mesh = new Mesh(fromNear ? 0 : detail);
      if (detail && !creature) mesh.least = longestOf(model) * [0, 0.02, 0.05][detail];
      const rig = yield* building(mesh, model);
      yield;
      yield* simplifying(mesh, MOST_TRIANGLES[fromNear ? 0 : detail]);
      near = { mesh, rig };
      if (fromNear) near.made = yield* finished(mesh);
    }
    const { mesh, rig } = near;
    if (fromNear && detail) {
      mesh.detail = detail; mesh.cares = mesh.cares.map((care) => Math.min(care, EASY));
      yield* simplifying(mesh, MOST_TRIANGLES[detail]);
    }
    yield;
    made[detail] = { ...(fromNear && !detail ? near.made : yield* finished(mesh)), rig };
    if (!fromNear) near = null;
  }
  return wanted.map((detail) => made[detail]);
}
function* finished(mesh) {
  const made = yield* mesh.finishing();
  const low = [Infinity, Infinity, Infinity]; const high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < made.positions.length; i++) { const k = i % 3; low[k] = Math.min(low[k], made.positions[i]); high[k] = Math.max(high[k], made.positions[i]); }
  if (!made.positions.length) { low.fill(0); high.fill(0); }
  return { mesh: made, low, high, triangles: made.indices.length / 3 };
}

/**
 * Builds a compiled model at one level of detail: 0 near the camera, 1 further off, 2 far away.
 * Gives { mesh, rig, low, high, triangles }: typed arrays for the graphics card, the joints and named points, and its box.
 */
export const buildModel = (model, detail = 0) => runNow(levels(model, [detail]))[0];
/** The same at several levels, in the order asked for. */
export const buildLevels = (model, wanted = [0, 1]) => runNow(levels(model, wanted));

/**
 * Builds many models while the page goes on drawing. `next(model, levels)` gives a promise of what `buildLevels` gives, to
 * the byte. Models that say the same share one result, and only one is worked on at a time. `o` goes to `runLater`.
 *
 * Every result is kept, some 0.5 MB for a person, so that asking again costs nothing. Once the meshes are on the graphics
 * card, or when a level is left, `forget(model)` lets go of those of one model and `forget()` of all. Who holds a result
 * keeps it, and the next question builds it anew.
 */
export class Builder {
  constructor(o = {}) { this.o = o; this.made = new Map(); this.last = Promise.resolve(); }

  next(model, wanted = [0, 1]) {
    const key = saysOf(model); const of = String(wanted);
    if (!this.made.has(key)) this.made.set(key, new Map());
    const made = this.made.get(key);
    if (!made.has(of)) {
      const work = this.last.then(() => runLater(levels(model, wanted), this.o));
      this.last = work.catch(() => {}); made.set(of, work);
    }
    return made.get(of);
  }

  /** Lets go of what was built for `model`, and so for every model that says the same, at all levels; or of everything. */
  forget(model) { if (model) this.made.delete(saysOf(model)); else this.made.clear(); }
}
/** What a model says, but for its own name. */
const saysOf = ({ name, ...rest }) => { void name; return JSON.stringify(rest); };
