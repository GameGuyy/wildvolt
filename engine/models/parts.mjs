// The parts that a model adds of its own: free shapes joined to named points, and other models set inside it.
import { SELF, along, placed, standing, sub, turned, within } from './space.mjs';
import { look } from './looks.mjs';
import { rigid } from './mesh.mjs';
import { ball, blade, blob, box, cushion, extrude, hoop, lathe, rod, tube } from './shapes.mjs';
import { register } from './registry.mjs';
import { HOLD_WORDS, flag, num, puffed, soft, whole, word } from './kit.mjs';
import { MATERIALS } from './looks.mjs';
import { runNow } from './work.mjs';

/** A row of numbers. `by` is how many belong together, `few` and `many` how many such groups there may be. */
const row = (by, few, many, least, most, usual = null) => ({ kind: 'numbers', by, few, many, least, most, usual });
const place = row(3, 1, 1, -100, 100, [0, 0, 0]);
const long = (usual) => num(usual, 0.001, 100);

/** Fields that every free shape has. */
export const PART_FIELDS = {
  on: { kind: 'point', usual: null },
  at: place, turn: row(3, 1, 1, -360, 360, [0, 0, 0]),
  colour: { kind: 'colour', usual: '#b0b4ba' }, material: word('plain', Object.keys(MATERIALS)), shine: { ...whole(null, 0, 255) },
  mirror: flag('no'), copies: whole(1, 1, 40), step: place, step_turn: row(3, 1, 1, -360, 360, [0, 0, 0]),
  moves: word('none', ['none', 'roll', 'steer', 'spin', 'turn_always', 'open', 'slide', 'sway']), axis: word('y', ['x', 'y', 'z']), amount: num(null, -360, 360), hinge: place,
};
/** The free shapes. `needs` are the fields that have no usual value; `end` is the place of the point NAME_end. */
export const PARTS = {
  box: {
    fields: { size: row(3, 1, 1, 0.001, 100), round: num(null, 0, 10), taper: num(1, 0, 3), lean: num(0, -20, 20) }, end: (p) => [0, p.size[1] / 2, 0],
    draw: (mesh, p, l) => box(mesh, [0, 0, 0], p.size, l, { ...(p.round === null ? {} : { round: p.round }), taper: Math.max(0.001, p.taper), lean: p.lean }),
  },
  cushion: {
    fields: { size: row(3, 1, 1, 0.001, 100), round: num(null, 0, 10), puff: num(0.15, 0, 1) }, end: (p) => [0, p.size[1] / 2, 0],
    draw: (mesh, p, l) => cushion(mesh, [0, 0, 0], p.size, l, { ...(p.round === null ? {} : { round: Math.max(0.0005, p.round) }), puff: p.puff, steps: 3 }),
  },
  ball: {
    fields: { size: row(3, 1, 1, 0.001, 100) }, end: (p) => [0, p.size[1] / 2, 0],
    draw: (mesh, p, l) => mesh.inside([p.size[0] / 2, 0, 0, 0, p.size[1] / 2, 0, 0, 0, p.size[2] / 2, 0, 0, 0], () => ball(mesh, [0, 0, 0], 1, l, { sides: 22 })),
  },
  cylinder: {
    fields: { radius: long(null), top: num(null, 0, 100), height: long(null), round: num(null, 0, 10), sides: whole(20, 3, 40) }, end: (p) => [0, p.height, 0],
    draw: (mesh, p, l) => { const top = p.top ?? p.radius; const r = Math.min(p.round ?? p.radius * 0.12, p.radius * 0.95, p.height * 0.45, top ? top * 0.95 : 0);
      rod(mesh, [0, 0, 0], p.radius, p.height, l, { top, round: r, sides: p.sides }); },
  },
  lathe: {
    fields: { line: row(2, 2, 40, -100, 100), smooth: flag('no'), sides: whole(24, 3, 48) }, end: (p) => [0, p.line.at(-1)[1], 0],
    draw: (mesh, p, l) => lathe(mesh, [0, 0, 0], p.smooth ? soft(mesh, p.line, 4) : p.line, l, { sides: p.sides, crease: p.smooth ? 0 : 0.6 }),
  },
  tube: {
    fields: { path: row(3, 2, 30, -100, 100), radius: row(1, 1, 30, 0.001, 50), flat: num(1, 0.05, 4), smooth: flag('yes'), tip: num(0, 0, 10) },
    end: (p) => p.path.at(-1), ahead: (p) => sub(p.path.at(-1), p.path.at(-2)),
    draw: (mesh, p, l) => tube(mesh, p.path, p.radius.length === 1 ? p.radius[0] : p.radius, l, { sides: 12, steps: p.smooth ? 4 : 1, flat: p.flat, tip: p.tip }),
  },
  plate: {
    fields: { outline: row(2, 3, 60, -100, 100), thick: long(0.02), bevel: num(null, 0, 10), puff: flag('no') }, end: (p) => [0, Math.max(...p.outline.map((q) => q[1])), 0],
    draw: (mesh, p, l) => {
      let area = 0; p.outline.forEach(([x, y], i) => { const [a, b] = p.outline[(i + 1) % p.outline.length]; area += x * b - a * y; });
      const line = area < 0 ? [...p.outline].reverse() : p.outline;
      if (p.puff) puffed(mesh, line, p.thick, l); else extrude(mesh, line, p.thick, l, { bevel: Math.min(p.bevel ?? p.thick * 0.18, p.thick * 0.49) });
    },
  },
  ring: {
    fields: { radius: long(null), bar: long(null), smooth: flag('yes') }, end: (p) => [0, p.radius, 0],
    draw: (mesh, p, l) => hoop(mesh, [0, 0, 0], p.radius, p.bar, l, { sides: 28, round: p.smooth ? 9 : 4 }),
  },
  blade: {
    fields: { path: row(3, 2, 20, -100, 100), width: long(null), thick: long(null) }, end: (p) => p.path.at(-1), ahead: (p) => sub(p.path.at(-1), p.path.at(-2)),
    draw: (mesh, p, l) => blade(mesh, p.path, p.width, p.thick, l, { steps: 3 }),
  },
  blob: {
    fields: { balls: row(4, 1, 24, -100, 100), melt: num(0.05, 0, 10), fine: num(0.5, 0, 1) }, end: (p) => [0, Math.max(...p.balls.map((b) => b[1] + b[3])), 0],
    draw: (mesh, p, l) => blob(mesh, p.balls, l, { melt: p.melt, cells: 12 + 16 * p.fine }),
  },
  point: { fields: {}, bare: true },
  piece: { fields: { model: { kind: 'model', usual: undefined }, scale: num(1, 0.02, 50) } },
};
/** Fields that make no sense for a bare point or for another model. */
export const NOT_FOR = { point: ['colour', 'material', 'shine', 'mirror', 'copies', 'step', 'step_turn', 'moves', 'axis', 'amount', 'hinge'], piece: ['colour', 'material', 'shine'] };

/** A model made of free parts alone. `hold` says how a person carries it. */
register({ bases: { none: { fields: { hold: word('ball', HOLD_WORDS.filter((w) => w !== 'none')), wear: num(0, 0, 1) }, carry: (m) => m.hold, build: () => ({}) } } });

const ACROSS = [-1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const other = (name) => (name?.endsWith('_right') ? name.replace(/_right$/, '_left') : name?.endsWith('_left') ? name.replace(/_left$/, '_right') : name);
/** What a part turns by when no `amount` is given. */
const AMOUNTS = { steer: 30, spin: 1, turn_always: 0.25, open: 90, slide: 0.5, sway: 8 };

/**
 * Draws the parts of `model`. `points` are the places it has already; `jointOf` tells what each of them rides on. Gives
 * the new places: twelve numbers each, with the joint they ride on. `drawingThing` draws another model inside this one, and
 * is a job in steps like this one; see work.mjs.
 */
export const buildParts = (...given) => runNow(buildingParts(...given));
export function* buildingParts(mesh, model, joints, points = {}, jointOf = (name) => points[name]?.joint, drawingThing = null) {
  const own = {};
  const find = (name) => (name ? own[name] ?? points[name] : null) ?? SELF;
  const rides = (name) => (name ? own[name]?.joint ?? jointOf(name) : 0) ?? 0;
  for (const p of model.parts ?? []) {
    const shape = PARTS[p.type]; const from = find(p.on); const here = placed(p.at, p.turn);
    if (shape.bare) { own[p.name] = Object.assign(within(from, here), { joint: rides(p.on) }); continue; }
    const l = p.type === 'piece' ? null : look(p.colour, p.material, { wear: model.wear ?? 0, shine: p.shine });
    const next = placed(p.step, p.step_turn);
    for (const side of p.mirror ? [1, -1] : [1]) {
      let frame = within(from, here); let gone = SELF;
      const parent = rides(side > 0 ? p.on : other(p.on));
      for (let i = 0; i < p.copies; i++) {
        if (i) { gone = within(gone, next); frame = within(from, within(gone, here)); }
        let joint = parent;
        if (p.moves !== 'none') {
          const spot = along(frame.slice(9), turned(frame, p.hinge), 1); spot[0] *= side;
          const size = p.moves === 'roll' ? Math.max(0.01,
            Math.abs(p.amount ?? spot[1])) : (p.amount ?? AMOUNTS[p.moves]) * (side < 0 && p.moves !== 'spin' && (p.moves === 'slide') === (p.axis === 'x') ? -1 : 1);
          joint = joints.add(`${p.name}${side < 0 ? '_left' : ''}`, spot,
            { by: p.moves === 'slide' ? 'open' : p.moves, axis: p.axis, amount: size, slide: p.moves === 'slide', phase: i * 1.7 }, parent);
        }
        const back = [side > 0 ? null : mesh.enter(ACROSS), mesh.enter(frame), mesh.set({ bind: rigid(joint) })];
        if (p.type === 'piece') {
          back.push(mesh.enter([p.scale, 0, 0, 0, p.scale, 0, 0, 0, p.scale, 0, 0, 0]));
          yield* drawingThing(mesh, p.model, { add: () => joint, list: [], moves: [] });
        } else shape.draw(mesh, p, l);
        while (back.length) back.pop()?.();
        yield;
        if (!i) {
          const f = side > 0 ? frame : [-frame[0], frame[1], frame[2], -frame[3], frame[4], frame[5], -frame[6], frame[7], frame[8], -frame[9], frame[10], frame[11]];
          const name = side > 0 ? p.name : `${p.name}_left`;
          own[name] = Object.assign([...f], { joint });
          if (shape.end) { const at = shape.end(p); const ahead = shape.ahead?.(p); own[`${name}_end`] = Object.assign(within(f, ahead ? standing(at, ahead) : placed(at)), { joint }); }
        }
      }
    }
  }
  return own;
}
