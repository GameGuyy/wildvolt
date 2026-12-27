// The model language: `model "Name" { ... }` text in, plain model objects out, or a list of mistakes that each name a
// file, a line, what is wrong and the nearest correct word. It reads like the game language in src/lang.mjs.
import './ready.mjs';
import { BASES, OFFERED, basesOffered } from './registry.mjs';
import { NOT_FOR, PARTS, PART_FIELDS } from './parts.mjs';
import { drawnTriangles, pointsOf } from './build.mjs';
import { MOST_JOINTS } from './rig.mjs';
import { COLOURS, baseFor, colourOf, keyFor, spelt, valueFor } from './words.mjs';

const LIMITS = { files: 40, fileBytes: 200_000, name: 40, problems: 40, problem: 6000, fileName: 80, models: 80, parts: 60, drawn: 240, blobs: 10, deep: 3, triangles: 30_000 };

/** Text from the files, short enough to repeat in a mistake. */
const cut = (text, most = LIMITS.name) => (text.length > most ? `${text.slice(0, most).replace(/[\uD800-\uDBFF]$/, '')}...` : text);
const quote = (text) => `"${cut(text)}"`;

/** How many letters must be changed, added, dropped or swapped to turn one word into the other. */
function distance(a, b) {
  let before = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = last;
    last = row;
  }
  return last[b.length];
}
function nearest(wrong, words) {
  const from = wrong.toLowerCase().slice(0, LIMITS.name);
  let best = null; let least = Infinity;
  for (const right of words) {
    const to = right.toLowerCase();
    const d = to.startsWith(from) && from.length > 2 ? 0.5 : distance(from, to);
    if (d < least) [best, least] = [right, d];
  }
  return best !== null && least <= Math.max(1, Math.min(from.length, best.length) * 0.45) ? best : null;
}
/** The nearest correct word as a sentence, or the whole list when nothing is near. */
function suggest(wrong, words) {
  const near = nearest(wrong, words);
  return near ? `Did you mean ${cut(near)}?` : words.length ? `Use one of: ${words.map((w) => cut(w)).join(', ')}.` : '';
}

const TOKEN = /[ \t]+|\/\/[^\n]*|(\n)|"([^"\n]*)("?)|(#\w*)|(-?(?:\d+\.?\d*|\.\d+))([A-Za-z%°/]*)|([A-Za-z_]\w*)|([{}:,])|([^])/gu;

/** The words of a file. Each is { type, value, line }; `newline` and `end` are among them. */
function tokenise(text, report) {
  const tokens = []; let line = 1;
  const push = (type, value) => tokens.push({ type, value, line });
  for (const [, newline, string, closed, hash, digits, unit, plain, mark, other] of text.matchAll(TOKEN)) {
    if (newline) { push('newline', 'the end of the line'); line++; } else if (string !== undefined) {
      if (!closed) report(line, `The text ${quote(string)} has no closing ".`);
      push('string', string);
    } else if (hash) {
      if (!/^#[0-9a-f]{6}$/i.test(hash)) { report(line, `${quote(hash)} is not a colour. Write # and six of 0-9 or a-f, as in #ff8a4c.`); push('colour', null);
        } else push('colour', hash.toLowerCase());
    } else if (digits) {
      if (unit) report(line, `Write numbers without units: ${cut(digits)}, not ${quote(digits + unit)}.`);
      push('number', Number(digits));
    } else if (plain) push('word', plain);
    else if (mark) push('mark', mark);
    else if (other) report(line,
      `The mark ${quote(other)} is not part of the language.${other === '/' ? ' Comments start with //.' : other === ';' ? ' End a line without a mark, or use a comma.' : ''}`);
  }
  push('end', 'the end of the file');
  return tokens;
}
const isMark = (t, mark) => t.type === 'mark' && t.value === mark;
const shown = (t) => (t.type === 'string' || t.type === 'word' ? quote(t.value) : t.value === null ? 'that' : cut(String(t.value)));

/** Reads a file into blocks: { type, name, line, lines: [{ key, line, values }], blocks }. Parts may not hold blocks. */
class Reader {
  constructor(tokens, report, skip) { this.tokens = tokens; this.at = 0; this.report = report; this.skip = skip; }

  get now() { return this.tokens[this.at]; }

  peek(n) { return this.tokens[Math.min(this.at + n, this.tokens.length - 1)]; }

  /** Whether a block opens here: a word, a name if there is one, and { on this line or the next. */
  opens() {
    if (this.now.type !== 'word') return false;
    let n = 1;
    if (this.peek(n).type === 'string' || this.peek(n).type === 'word') n++;
    while (this.peek(n).type === 'newline') n++;
    return isMark(this.peek(n), '{');
  }

  /** Leaves the rest of a line that went wrong, and any block that it opens. */
  skipLine() {
    let depth = 0;
    while (this.now.type !== 'end') {
      if (isMark(this.now, '{')) depth++;
      else if (isMark(this.now, '}')) { if (depth <= 0) return; depth--; } else if (depth === 0 && (this.now.type === 'newline' || isMark(this.now, ','))) return;
      this.at++;
    }
  }

  file() {
    const found = [];
    for (;;) {
      while (this.now.type === 'newline') this.at++;
      if (this.now.type === 'end') return found;
      const t = this.now;
      if (t.type === 'word' && t.value === 'model') { const b = this.block(0); if (b) found.push(b); continue; }
      if (t.type === 'word' && this.skip.includes(t.value)) { while (this.now.type !== 'end' && !isMark(this.now, '{') && this.now.type !== 'newline') this.at++;
        while (this.now.type === 'newline') this.at++; this.skipLine(); if (isMark(this.now, '}')) this.at++; continue; }
      this.report(t.line,
        t.type === 'word' ? `${quote(t.value)} does not start a block. ${suggest(t.value, ['model', ...this.skip])}` : `Expected a block such as model "Guard" { ... } but found ${shown(t)}.`);
      this.at++; this.skipLine(); if (this.now.type !== 'end') this.at++;
    }
  }

  block(depth) {
    const { value: type, line } = this.now; this.at++;
    let name = '';
    if (this.now.type === 'string' || this.now.type === 'word') { name = this.now.value.trim(); this.at++; }
    const block = { type, name, line, lines: [], blocks: [] }; const title = `${type}${name ? ` ${quote(name)}` : ''}`;
    if (!name) this.report(line, `Give the ${type} a name, as in ${type} "${depth ? 'badge' : 'Guard'}" { ... }.`);
    if (name.length > LIMITS.name) this.report(line, `The name ${quote(name)} is too long. Use at most ${LIMITS.name} letters.`);
    if (/\p{C}/u.test(name)) this.report(line, 'The name holds letters that cannot be seen. Type it again.');
    if (name in {}) this.report(line, `${quote(name)} cannot be used as a name. Choose another.`);
    while (this.now.type === 'newline') this.at++;
    if (!isMark(this.now, '{')) { this.report(line, `Expected { after ${title} but found ${shown(this.now)}.`); this.skipLine(); return null; }
    this.at++;
    for (;;) {
      while (this.now.type === 'newline' || isMark(this.now, ',')) this.at++;
      const t = this.now;
      if (isMark(t, '}')) { this.at++; return block; }
      if (t.type === 'end' || (t.type === 'word' && t.value === 'model' && this.opens())) { this.report(line, `The { of ${title} is never closed. Add a } before line ${t.line}.`); return block; }
      if (t.type !== 'word') { this.report(t.line, `Expected a line such as colour: #ff8a4c in ${title} but found ${shown(t)}.`); this.at++; if (!isMark(t, '{')) this.skipLine(); continue; }
      if (this.opens()) {
        if (depth) { this.report(t.line, `${title} cannot hold another block. Close it with a } first.`); this.at++; this.skipLine(); continue; }
        const b = this.block(1); if (b) block.blocks.push(b); continue;
      }
      this.at++;
      if (!isMark(this.now, ':')) { this.report(t.line, `Put a : after ${cut(t.value)}, as in ${cut(t.value)}: ...`); this.skipLine(); continue; }
      this.at++;
      const values = [];
      for (;;) {
        const v = this.now;
        if (v.type === 'number' || v.type === 'word' || v.type === 'string' || v.type === 'colour') { values.push(v); this.at++; continue; }
        // A row of numbers may go on after a comma or on the next line.
        if (values.at(-1)?.type !== 'number') break;
        let n = 0; while (this.peek(n).type === 'newline' || isMark(this.peek(n), ',')) n++;
        if (!n || this.peek(n).type !== 'number') break;
        this.at += n;
      }
      if (!values.length) this.report(t.line, `${cut(t.value)} has no value.`);
      else block.lines.push({ key: t.value, line: t.line, values });
      if (isMark(this.now, '{') || isMark(this.now, ':')) {
        this.report(this.now.line, `Did not expect ${shown(this.now)} here. Write one line for each value, as in colour: #ff8a4c.`); this.skipLine(); }
    }
  }
}

/** Checks the values of one line against a rule. Something wrong is reported and gives undefined. */
function valueOf(rule, key, { line, values }, report) {
  const wrong = (text) => { report(line, text); return undefined; };
  const [t] = values;
  if (rule.kind === 'numbers') {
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
  if (values.length > 1) return wrong(`${key} takes one value, not ${values.length}. Put the next line on its own line or after a comma.`);
  if (rule.kind === 'number') {
    if (rule.none && t.type === 'word' && t.value === 'none') return 'none';
    if (t.type !== 'number') return wrong(`${key} must be a number from ${rule.least} to ${rule.most}${rule.none ? ', or none' : ''}, not ${shown(t)}.`);
    if (t.value < rule.least || t.value > rule.most) return wrong(`${key} is ${t.value} but must be from ${rule.least} to ${rule.most}.`);
    if (rule.whole && !Number.isInteger(t.value)) return wrong(`${key} must be a whole number, not ${t.value}.`);
    return t.value;
  }
  if (rule.kind === 'colour') {
    const also = [rule.none && 'none', rule.auto && 'auto'].filter(Boolean);
    if (t.type === 'word' && also.includes(t.value)) return t.value;
    const named = t.type === 'word' || t.type === 'string' ? colourOf(t.value) : undefined;
    if (named) return named;
    if (t.type !== 'colour') return wrong(`${key} must be a colour such as #ff8a4c${also.length ? ` or ${also.join(' or ')}` : ''}, not ${shown(t)}. Colours with a name: ${Object.keys(COLOURS).join(', ')}.`);
    return t.value ?? undefined;
  }
  if (rule.kind === 'model' || rule.kind === 'point') {
    if (t.type !== 'string' && t.type !== 'word') return wrong(`${key} must be the name of a ${rule.kind}, not ${shown(t)}.`);
    return t.value.trim();
  }
  const words = rule.kind === 'flag' ? ['yes', 'no'] : rule.words;
  if (rule.later?.includes(t.value)) return wrong(`${key}: ${t.value} is not ready yet. Ready are: ${words.join(', ')}.`);
  const meant = t.type === 'word' || t.type === 'string' ? valueFor(t.value) : undefined;
  if (meant && !words.includes(t.value)) {
    if (words.includes(meant)) return wrong(`${key} cannot be ${shown(t)}. Write ${key}: ${meant}.`);
    if (rule.later?.includes(meant)) return wrong(`${key}: ${shown(t)} would be ${meant}, which is not ready yet. Ready are: ${words.join(', ')}.`);
  }
  if ((t.type !== 'word' && t.type !== 'string') || !words.includes(t.value)) return wrong(`${key} cannot be ${shown(t)}. ${suggest(t.type === 'word' || t.type === 'string' ? t.value : '', words)}`);
  return rule.kind === 'flag' ? t.value === 'yes' : t.value;
}
const usualOf = (rule) => (rule.kind === 'flag' ? rule.usual === 'yes' : rule.usual);

/** The line to write for one that begins with an everyday word: `shirt: red` is `top_colour: #d8362c`. */
function instead({ key, values: [t] }, fields) {
  const ours = keyFor(spelt(key)); const known = (k) => ours && Object.hasOwn(fields, k) && !fields[k].notYet;
  const text = t.type === 'word' || t.type === 'string' ? t.value : ''; const hex = t.type === 'colour' ? t.value : colourOf(text);
  if (hex && known(`${ours}_colour`)) return `Write ${ours}_colour: ${hex}.`;
  const none = (list) => list?.length === 1 && list[0] === 'none';
  if (ours && Object.hasOwn(fields, ours) && (fields[ours].notYet || none(fields[ours].words))) return `It would be ${ours}, which is not ready yet. Leave it out.`;
  if (!known(ours)) return null;
  const { words, later, kind } = fields[ours]; const among = (list) => [text, valueFor(text)].find((v) => v && list?.includes(v));
  if (kind === 'colour') return `Write ${ours}: ${hex ?? '#ff8a4c'}.`;
  if (!words) return `Write ${ours}: ...`;
  const value = among(words); const missing = value ? undefined : among(later);
  return `${missing ? `${ours}: ${missing} is not ready yet. ` : ''}Write ${ours}: ${value ?? words.find((w) => w !== 'none')}.`;
}

/** Fills `into` from the lines of a block. */
function fill(into, lines, fields, title, report) {
  const seen = new Set();
  for (const entry of lines) {
    const { line } = entry; const key = Object.hasOwn(fields, entry.key) ? entry.key : spelt(entry.key);
    if (!Object.hasOwn(fields, key)) { report(line,
      `${quote(key)} is not known in ${title}. ${instead(entry, fields) ?? suggest(key, Object.keys(fields).filter((k) => !fields[k].notYet))}`); continue; }
    if (fields[key].notYet) { report(line, `${key} is not ready yet in ${title}. Leave it out.`); continue; }
    if (seen.has(key)) report(line, `${key} is given twice in ${title}. Keep one.`);
    seen.add(key);
    const value = valueOf(fields[key], key, entry, report);
    if (value !== undefined) into[key] = value;
  }
  return seen;
}
/** Which base has this word among its kinds: "fridge" is a kind of cupboard. */
function kindElsewhere(text) {
  for (const [base, { fields }] of Object.entries(BASES)) for (const [key,
    rule] of Object.entries(fields)) if ((key === 'kind' || key === 'shape' || key === 'form') && rule.words?.includes(text)) return `Write base: ${base} and ${key}: ${text}.`;
  return null;
}
/** The base that an everyday word means: a girl or a zombie is a person. */
const everyday = (text) => { const base = baseFor(text); return base && Object.hasOwn(BASES, base) ? `Write base: ${base} and give it its looks with the lines below.` : null; };
const carried = (name) => !BASES[name].creature;
/** The fields for what a person holds. They wait until there is something ready to hold. */
const hands = () => { const rule = { kind: 'model', usual: null, notYet: !basesOffered().some(carried) }; return { right_hand: rule, left_hand: rule }; };

class Full extends Error {}

/**
 * Reads models. `files` is [{ name, text }]; `skip` names blocks that belong to other languages and are passed over.
 * Gives { models, problems }: `models` maps each name to its model and is null when anything is wrong, `problems` is
 * [{ file, line, level: 'error' | 'warn', text }].
 */
export function compileModels(files, { skip = [] } = {}) {
  const problems = []; let failed = false; const wrong = () => failed;
  const reporter = (file, level = 'error') => (line, text) => {
    if (level === 'error') failed = true;
    problems.push({ file, line, level, text: cut(text, LIMITS.problem) });
    if (problems.length >= LIMITS.problems) throw new Full();
  };
  const models = {};
  try { compileInto(models, files, skip, reporter, wrong); } catch (error) { if (!(error instanceof Full)) throw error; failed = true; }
  return { models: failed ? null : models, problems };
}

function compileInto(models, files, skip, reporter, wrong) {
  const blocks = [];
  if (!Array.isArray(files) || files.some((f) => typeof f?.name !== 'string' || typeof f?.text !== 'string')) { reporter('')(0, 'compileModels needs a list of { name, text }.'); return; }
  if (files.length > LIMITS.files) { reporter('')(0, `There are ${files.length} files. Use at most ${LIMITS.files}.`); return; }
  for (const { name, text } of files) {
    const file = cut(name.replace(/\p{C}/gu, '?'), LIMITS.fileName); const report = reporter(file);
    if (text.length > LIMITS.fileBytes) { report(0, `The file is ${text.length} letters long. Use at most ${LIMITS.fileBytes}.`); continue; }
    for (const b of new Reader(tokenise(text.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, ''), report), report, skip).file()) blocks.push({ ...b, report, warn: reporter(file, 'warn') });
  }
  if (blocks.length > LIMITS.models) { const b = blocks[LIMITS.models]; b.report(b.line, `There are ${blocks.length} models. Use at most ${LIMITS.models}.`); return; }

  // First what each model is by itself, then what the models use of each other.
  const uses = [];
  const known = new Map();
  for (const b of blocks) {
    const { report } = b; const title = `model ${quote(b.name)}`;
    if (known.has(b.name)) report(b.line, `There are two models called ${quote(b.name)}. Rename one.`);
    if (b.blocks.length && !OFFERED.parts) { for (const p of b.blocks) report(p.line, `${p.type} ${quote(p.name)}: parts of your own are not ready yet. Leave it out.`); continue; }
    const bases = b.lines.filter((l) => l.key === 'base');
    let base = 'none';
    if (bases.length) {
      const [t] = bases[0].values;
      if (bases.length > 1) report(bases[1].line, `base is given twice in ${title}. Keep one.`);
      if ((t.type === 'word' || t.type === 'string') && basesOffered().includes(t.value)) base = t.value;
      else { report(bases[0].line,
        `base cannot be ${shown(t)}. ${t.type === 'word' || t.type === 'string' ? (kindElsewhere(t.value) ?? everyday(t.value) ?? suggest(t.value, basesOffered())) : suggest('', basesOffered())}`);
        continue; }
    } else if (!b.blocks.length) {
      report(b.line, `${title} needs a base, as in base: person${OFFERED.parts ? ', or parts of its own, as in box "body" { size: 1 1 1 }' : `. There are: ${basesOffered().join(', ')}`}.`); continue; }
    const model = { name: b.name, base, parts: [], holds: {} };
    known.set(b.name, model);
    const { fields } = BASES[base];
    for (const [key, rule] of Object.entries(fields)) model[key] = usualOf(rule);
    const all = BASES[base].hands ? { ...fields, ...hands() } : fields;
    const given = {};
    fill(given, b.lines.filter((l) => l.key !== 'base'), all, `${title} (${base})`, report);
    for (const [key, value] of Object.entries(given)) {
      if (key === 'right_hand' || key === 'left_hand') uses.push({ model, hand: key === 'right_hand' ? 'right' : 'left', name: value, line: b.lines.find((l) => l.key === key).line, report });
      else model[key] = value;
    }
    if (b.blocks.length > LIMITS.parts) { report(b.line, `${title} has ${b.blocks.length} parts. Use at most ${LIMITS.parts}.`); continue; }
    for (const part of b.blocks) partOf(model, part, title, uses, report);
    model.parts.at = b; // only for the checks below
  }
  for (const u of uses) { // a name of a model, or of a base taken as it is
    let found = known.get(u.name);
    if (!found && Object.hasOwn(BASES, u.name) && u.name !== 'none') { found = { name: u.name, base: u.name, parts: [], holds: {} };
      for (const [key, rule] of Object.entries(BASES[u.name].fields)) found[key] = usualOf(rule); }
    if (!found) { u.report(u.line, `There is no model called ${quote(u.name)}. ${suggest(u.name, [...known.keys()].filter((n) => carried(known.get(n).base)))}`); continue; }
    if (!carried(found.base)) { u.report(u.line, `${quote(u.name)} is a ${found.base} and cannot be ${u.hand ? 'held in a hand' : 'part of another model'}. Use an object.`); continue; }
    if (u.hand) u.model.holds[u.hand] = found; else u.part.model = found;
  }
  const costs = new Map();
  for (const [name, model] of known) checkWhole(model, name, wrong, costs);
  for (const [name, model] of known) models[name] = model;
  for (const model of known.values()) delete model.parts.at;
}

/** Follows what a model uses, so that nothing holds itself, and checks its points and its size. */
function checkWhole(model, name, wrong, costs) {
  const { report, line, blocks } = model.parts.at; const lineOf = (p) => blocks.find((b) => b.name === p.name)?.line ?? line; const title = `model ${quote(name)}`;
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
    report(line,
    drawn > LIMITS.drawn ? `${title} draws ${drawn} parts, counting copies. Use at most ${LIMITS.drawn}.` : `${title} has ${blobs} blobs, counting copies. Use at most ${LIMITS.blobs}.`); return; }
  if (!sound || !model.parts.length) return;
  // The points that the base itself has depend on its kind, so ask the maker.
  const { points } = pointsOf({ ...model, parts: [], holds: {} });
  const names = Object.keys(points);
  for (const p of model.parts) {
    if (p.on && !names.includes(p.on)) { report(lineOf(p), `${p.type} ${quote(p.name)} sits on ${quote(p.on)}, but ${title} has no such point here. ${suggest(p.on, names)}`); sound = false; }
    names.push(p.name, `${p.name}_end`); if (p.mirror) names.push(`${p.name}_left`, `${p.name}_left_end`);
  }
  if (!sound || wrong()) return;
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
  const { type, name, line } = block;
  if (!Object.hasOwn(PARTS, type)) { report(line, `${quote(type)} is not a kind of part. ${suggest(type, Object.keys(PARTS))}`); return; }
  const own = `${type} ${quote(name)}`;
  if (model.parts.some((p) => p.name === name)) report(line, `${title} has two parts called ${quote(name)}. Rename one.`);
  const fields = Object.fromEntries(Object.entries({ ...PARTS[type].fields, ...PART_FIELDS }).filter(([key]) => !NOT_FOR[type]?.includes(key)));
  const part = { type, name };
  for (const [key, rule] of Object.entries({ ...PART_FIELDS, ...PARTS[type].fields })) part[key] = usualOf(rule);
  const given = fill(part, block.lines, fields, own, report);
  for (const [key, rule] of Object.entries(fields)) if ((rule.usual === null || rule.usual === undefined) && !given.has(key) && NEEDED[type]?.includes(key)) report(line,
    `${own} needs ${key}, as in ${key}: ${LIKE[key]}.`);
  if (type === 'piece' && typeof part.model === 'string') uses.push({ model, part, name: part.model, line: block.lines.find((l) => l.key === 'model').line, report });
  if (part.moves === 'none') for (const key of ['axis', 'amount', 'hinge']) if (given.has(key)) report(line, `${own} has ${key} but no moves. Add moves: spin, or leave ${key} out.`);
  const { path } = part;
  if ((type === 'tube' || type === 'blade') && path?.every((q) => q.every((v, k) => v === path[0][k]))) report(line,
    `${own} has a path whose points all lie in one place, so there is nothing to draw. Move one of them.`);
  if (part.copies > 1 && !given.has('step') && !given.has('step_turn')) report(line, `${own} has copies that all lie in one place. Add step: x y z or step_turn: x y z.`);
  if (type === 'tube' && part.radius.length > part.path?.length) report(line, `${own} has ${part.radius.length} radii for ${part.path.length} points. Give one radius, or up to one for each point.`);
  model.parts.push(part);
}
const NEEDED = { box: ['size'], cushion: ['size'], ball: ['size'], cylinder: ['radius', 'height'], lathe: ['line'], tube: ['path', 'radius'], plate: ['outline'],
  ring: ['radius', 'bar'], blade: ['path', 'width', 'thick'], blob: ['balls'], piece: ['model'] };
const LIKE = { size: '0.4 0.2 0.3', radius: '0.1', height: '0.5', line: '0.1 0  0.2 0.3  0 0.5', path: '0 0 0  0 0.5 0.1', outline: '-0.1 0  0.1 0  0 0.3', bar: '0.02',
  width: '0.1', thick: '0.02', balls: '0 0 0 0.2  0 0.2 0 0.1', model: '"Lamp"' };
