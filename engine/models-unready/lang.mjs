// NOT READY. The words of models made of free parts, and of things in the hands, on top of core/models/lang.mjs.
// `compileModels(files)` gives { game: { name: model }, problems }.
import { Reader, compileWith, fill, isMark, quote, shown, suggest } from '../core/lang.mjs';
import { drawnTriangles, pointsOf } from '../core/models/build.mjs';
import { HANDS, withModels } from '../core/models/lang.mjs';
import { FIELDS, basesOffered } from '../core/models/offer.mjs';
import { BASES } from '../core/models/registry.mjs';
import { MOST_JOINTS } from '../core/models/rig.mjs';
import { NOT_FOR, PART_FIELDS, SHAPE_FIELDS } from './part-fields.mjs';
import './index.mjs';

const LIMITS = { models: 80, parts: 60, drawn: 240, blobs: 10, deep: 3, triangles: 30_000 };
const carried = (base) => !BASES[base].creature;

class WithParts extends withModels(Reader) {
  /** A model without a base is one of parts alone; `modelOf` says what is wrong when it has none. */
  baseless(into) { into.base = 'none'; }

  part(into) {
    const { value: type, line } = this.take();
    const name = this.now.type === 'string' || this.now.type === 'word' ? this.take().value.trim() : '';
    const part = { type, name, line, lines: {}, values: {} };
    if (!Object.hasOwn(SHAPE_FIELDS, type)) this.report(line, `${quote(type)} is not a kind of part. ${suggest(type, Object.keys(SHAPE_FIELDS))}`);
    else if (!name) this.report(line, `Give the ${type} a name, as in ${type} "badge" { ... }.`);
    else (into.parts ??= []).push(part);
    this.checkName(name, line);
    this.skipLines();
    if (!Object.hasOwn(SHAPE_FIELDS, type)) { this.skipLine(); return; }
    const fields = Object.fromEntries(Object.entries({ ...SHAPE_FIELDS[type], ...PART_FIELDS }).filter(([key]) => !NOT_FOR[type]?.includes(key)));
    const model = this.model;
    this.model = part;
    Reader.prototype.body.call(this, part, fields, `${type} ${quote(name)}`);
    this.model = model;
  }

  value(rule, key, line) {
    if (rule.type !== 'numbers' && rule.type !== 'point') return super.value(rule, key, line);
    const token = this.now;
    if (rule.type === 'point') return token.type === 'word' || token.type === 'string' ? this.take().value.trim() : super.value({ type: 'name', what: 'point' }, key, line);
    const values = [];
    for (;;) {
      if (['number', 'word', 'string', 'colour'].includes(this.now.type)) { values.push(this.take()); continue; }
      // A row of numbers may go on after a comma or on the next line.
      let n = this.at;
      while (this.tokens[n].type === 'newline' || isMark(this.tokens[n], ',')) n++;
      if (n === this.at || values.at(-1)?.type !== 'number' || this.tokens[n].type !== 'number') break;
      this.at = n;
    }
    const wrong = (text) => { this.report(line, text); return undefined; };
    if (!values.length) return wrong(`${key} has no value.`);
    const bad = values.find((v) => v.type !== 'number');
    if (bad) return wrong(`${key} must be numbers with spaces between them, not ${shown(bad)}.`);
    const n = values.length; const { by, few, many, least, most } = rule;
    const shape = by === 1 ? 'numbers' : `groups of ${by}`;
    if (few === many && n !== by * few) return wrong(`${key} needs ${by * few} numbers with spaces between them, not ${n}.`);
    if (n % by || n < by * few || n > by * many) return wrong(`${key} needs ${few} to ${many} ${shape}${by === 1 ? '' : ` (${[0, 'number', 'x y', 'x y z', 'x y z radius'][by]})`}; it has ${n} numbers.`);
    const off = values.find((v, i) => v.value < (by === 4 && i % 4 === 3 ? 0.001 : least) || v.value > most);
    if (off) return wrong(`${key} holds ${off.value} but its numbers must be from ${least} to ${most}.`);
    const list = values.map((v) => v.value);
    return by === 1 || (few === 1 && many === 1) ? list : Array.from({ length: n / by }, (_, i) => list.slice(i * by, i * by + by));
  }
}

export const compileModels = (files, how) => compileWith(files, WithParts, { fields: { model: {} }, nameless: [], example: 'model "Guard" { ... }' }, assemble, how);

function assemble(blocks, reportIn, fine) {
  if (blocks.length > LIMITS.models) { reportIn(blocks[LIMITS.models].file, blocks[LIMITS.models].line, `There are ${blocks.length} models. Use at most ${LIMITS.models}.`); return null; }
  // First what each model is by itself, then what the models use of each other.
  const uses = []; const known = new Map(); const from = new Map();
  for (const block of blocks) {
    const report = (line, text) => reportIn(block.file, line, text);
    if (known.has(block.name)) report(block.line, `There are two models called ${quote(block.name)}. Rename one.`);
    const model = modelOf(block, uses, report);
    if (model) { known.set(block.name, model); from.set(model, { block, report }); }
  }
  for (const u of uses) { // a name of a model, or of a base taken as it is
    let found = known.get(u.name);
    if (!found && Object.hasOwn(FIELDS, u.name) && u.name !== 'none') found = { name: u.name, base: u.name, ...usual(FIELDS[u.name]), parts: [], holds: {} };
    if (!found) { u.report(u.line, `There is no model called ${quote(u.name)}. ${suggest(u.name, [...known.keys()].filter((n) => carried(known.get(n).base)))}`); continue; }
    if (!carried(found.base)) { u.report(u.line, `${quote(u.name)} is a ${found.base} and cannot be ${u.hand ? 'held in a hand' : 'part of another model'}. Use an object.`); continue; }
    if (u.hand) u.model.holds[u.hand] = found; else u.part.model = found;
  }
  const costs = new Map();
  for (const [name, model] of known) checkWhole(model, name, from.get(model), fine, costs);
  return Object.fromEntries(known);
}
const usual = (fields) => Object.fromEntries(Object.entries(fields).map(([key, rule]) => [key, rule.usual]));

function modelOf(block, uses, report) {
  const { name, base, parts = [], values, lines } = block; const title = `model ${quote(name)}`;
  if (!base) return null;
  if (base === 'none' && !lines.base && !parts.length) {
    report(block.line, `${title} needs a base, as in base: person, or parts of its own, as in box "body" { size: 1 1 1 }. There are: ${basesOffered().join(', ')}.`);
    return null;
  }
  const model = { name, base, parts: [], holds: {}, ...fill(block, FIELDS[base], report) };
  for (const [key, hand] of Object.entries(HANDS)) if (values[key]) uses.push({ model, hand, name: values[key], line: lines[key], report });
  if (parts.length > LIMITS.parts) { report(block.line, `${title} has ${parts.length} parts. Use at most ${LIMITS.parts}.`); return null; }
  for (const part of parts) partOf(model, part, title, uses, report);
  return model;
}

/** Follows what a model uses, so that nothing holds itself, and checks its points and its size. */
function checkWhole(model, name, { block, report }, fine, costs) {
  const { line, parts = [] } = block; const lineOf = (p) => parts.find((b) => b.name === p.name)?.line ?? line; const title = `model ${quote(name)}`;
  let drawn = 0; let blobs = 0; let sound = true;
  const walk = (m, path, times) => {
    if (path.includes(m)) { report(line, `${title} holds itself through ${quote(m.name)}.`); return false; }
    if (path.length > LIMITS.deep) { report(line, `${title} holds models inside models too deep. Use at most ${LIMITS.deep} levels.`); return false; }
    for (const p of m.parts) { const n = times * p.copies * (p.mirror ? 2 : 1); drawn += n; if (p.type === 'blob') blobs += n;
      if (p.type === 'piece' && (!p.model?.base || drawn > LIMITS.drawn || !walk(p.model, [...path, m], n))) return false; }
    for (const held of Object.values(m.holds)) if (!walk(held, [...path, m], times)) return false;
    return true;
  };
  sound = walk(model, [], 1);
  if (drawn > LIMITS.drawn || blobs > LIMITS.blobs) {
    report(line, drawn > LIMITS.drawn ? `${title} draws ${drawn} parts, counting copies. Use at most ${LIMITS.drawn}.` : `${title} has ${blobs} blobs, counting copies. Use at most ${LIMITS.blobs}.`);
    return;
  }
  if (!sound || !model.parts.length) return;
  // The points that the base itself has depend on its kind, so ask the maker.
  const { points } = pointsOf({ ...model, parts: [], holds: {} });
  const names = Object.keys(points);
  for (const p of model.parts) {
    if (p.on && !names.includes(p.on)) { report(lineOf(p), `${p.type} ${quote(p.name)} sits on ${quote(p.on)}, but ${title} has no such point here. ${suggest(p.on, names)}`); sound = false; }
    names.push(p.name, `${p.name}_end`); if (p.mirror) names.push(`${p.name}_left`, `${p.name}_left_end`);
  }
  if (!sound || !fine()) return;
  const cost = drawnTriangles(model, LIMITS.triangles, costs);
  if (cost.all > LIMITS.triangles) {
    const { worst } = cost;
    report(worst ? lineOf(worst) : line, `${title} is drawn with more than ${LIMITS.triangles} triangles, counting copies${worst ? `, most of them in ${worst.type} ${quote(worst.name)}` : ''}. That would hold up a phone: use fewer copies or points.`);
    return;
  }
  const { joints } = pointsOf(model);
  if (joints > MOST_JOINTS) report(line, `${title} has ${joints} moving pieces. Use at most ${MOST_JOINTS}; give fewer parts a moves line.`);
}

function partOf(model, block, title, uses, report) {
  const { type, name, line, values, lines } = block; const own = `${type} ${quote(name)}`; const given = (key) => Object.hasOwn(lines, key);
  if (model.parts.some((p) => p.name === name)) report(line, `${title} has two parts called ${quote(name)}. Rename one.`);
  const part = { type, name, ...usual({ ...PART_FIELDS, ...SHAPE_FIELDS[type] }) };
  for (const [key, value] of Object.entries(values)) if (value !== undefined) part[key] = value;
  for (const key of NEEDED[type] ?? []) if (!given(key)) report(line, `${own} needs ${key}, as in ${key}: ${LIKE[key]}.`);
  if (type === 'piece' && typeof part.model === 'string') uses.push({ model, part, name: part.model, line: lines.model, report });
  if (part.moves === 'none') for (const key of ['axis', 'amount', 'hinge']) if (given(key)) report(line, `${own} has ${key} but no moves. Add moves: spin, or leave ${key} out.`);
  const { path } = part;
  if ((type === 'tube' || type === 'blade') && path?.every((q) => q.every((v, k) => v === path[0][k]))) report(line,
    `${own} has a path whose points all lie in one place, so there is nothing to draw. Move one of them.`);
  if (part.copies > 1 && !given('step') && !given('step_turn')) report(line, `${own} has copies that all lie in one place. Add step: x y z or step_turn: x y z.`);
  if (type === 'tube' && part.radius?.length > part.path?.length) report(line, `${own} has ${part.radius.length} radii for ${part.path.length} points. Give one radius, or up to one for each point.`);
  model.parts.push(part);
}
const NEEDED = { box: ['size'], cushion: ['size'], ball: ['size'], cylinder: ['radius', 'height'], lathe: ['line'], tube: ['path', 'radius'], plate: ['outline'],
  ring: ['radius', 'bar'], blade: ['path', 'width', 'thick'], blob: ['balls'], piece: ['model'] };
const LIKE = { size: '0.4 0.2 0.3', radius: '0.1', height: '0.5', line: '0.1 0  0.2 0.3  0 0.5', path: '0 0 0  0 0.5 0.1', outline: '-0.1 0  0.1 0  0 0.3', bar: '0.02',
  width: '0.1', thick: '0.02', balls: '0 0 0 0.2  0 0.2 0 0.1', model: '"Lamp"' };
