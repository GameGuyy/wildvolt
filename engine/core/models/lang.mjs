// The block `model "Name" { ... }` of the game language: a person or an animal in plain words. A section switches it on
// with `...MODEL` in its fields, `withModels(Reader)` as its Reader, and `modelsIn(blocks, reportIn)` in `assemble`.
// Only the kit reads this. A page gets the finished models as plain JSON.
import '../models/person/fields.mjs';
import '../models/beasts/fields.mjs';
import { Reader, compileWith, fill, isMark, namedBlocks, quote, shown, suggest } from '../lang.mjs';
import { FIELDS, OFFERED, basesOffered } from './offer.mjs';
import { COLOURS, baseFor, colourOf, keyFor, spelt, valueFor } from './words.mjs';

/** Put this among the fields of a section's language. */
export const MODEL = { model: {} };

const isText = (token) => token.type === 'word' || token.type === 'string';
/** The things that a hand may hold, by the names of their fields. They wait until something is ready to be held. */
export const HANDS = { right_hand: 'right', left_hand: 'left' };
const fieldsFor = (base) => {
  const rule = { type: 'model', usual: null, notYet: !OFFERED.parts };
  return { base: { type: 'base' }, ...FIELDS[base], ...(base === 'person' ? Object.fromEntries(Object.keys(HANDS).map((key) => [key, rule])) : {}) };
};

/** The line to write for one that begins with an everyday word: `shirt: red` is `top_colour: #d8362c`. */
function instead(key, token, fields) {
  const ours = keyFor(spelt(key));
  const known = (k) => ours && Object.hasOwn(fields, k) && !fields[k].notYet;
  const text = isText(token) ? token.value : '';
  const hex = token.type === 'colour' ? token.value : colourOf(text);
  if (hex && known(`${ours}_colour`)) return `Write ${ours}_colour: ${hex}.`;
  if (ours && Object.hasOwn(fields, ours) && (fields[ours].notYet || fields[ours].words?.join() === 'none')) return `It would be ${ours}, which is not ready yet. Leave it out.`;
  if (!known(ours)) return null;
  const { words, later, type } = fields[ours];
  const among = (list) => [text, valueFor(text)].find((v) => v && list?.includes(v));
  if (type === 'colour') return `Write ${ours}: ${hex ?? '#ff8a4c'}.`;
  if (!words) return `Write ${ours}: ...`;
  const value = among(words);
  const missing = value ? undefined : among(later);
  return `${missing ? `${ours}: ${missing} is not ready yet. ` : ''}Write ${ours}: ${value ?? words.find((w) => w !== 'none')}.`;
}

/** What to write for a base that is none: "girl" is a person, and "fridge" a kind of cupboard. */
function baseMeant(token) {
  const text = isText(token) ? token.value : '';
  for (const base of basesOffered()) for (const [key, rule] of Object.entries(FIELDS[base])) {
    if (['kind', 'shape', 'form'].includes(key) && rule.words?.includes(text)) return `Write base: ${base} and ${key}: ${text}.`;
  }
  const base = baseFor(text);
  return base && basesOffered().includes(base) ? `Write base: ${base} and give it its looks with the lines below.` : suggest(text, basesOffered());
}

/** A Reader that also knows the block `model`. `Base` is the core's Reader or the section's own. */
export const withModels = (Base = Reader) => class extends Base {
  body(into, fields, title) {
    if (into.type !== 'model') { super.body(into, fields, title); return; }
    const token = this.baseAhead();
    into.base = token && isText(token) && basesOffered().includes(token.value) ? token.value : null;
    if (!token) this.baseless(into, title);
    else if (!into.base) this.report(token.line, `base cannot be ${shown(token)}. ${baseMeant(token)}`);
    this.model = into;
    super.body(into, into.base ? fieldsFor(into.base) : {}, into.base ? `${title} (${into.base})` : title);
    this.model = null;
  }

  /** What stands behind `base:` in the block that opens here, wherever that line is, or null. */
  baseAhead() {
    const { tokens } = this;
    let depth = 0;
    for (let i = this.at; tokens[i].type !== 'end'; i++) {
      const token = tokens[i];
      const keyed = token.type === 'word' && isMark(tokens[i + 1], ':');
      if (isMark(token, '{')) depth++;
      else if (isMark(token, '}') && --depth <= 0) return null;
      else if (depth === 1 && keyed && token.value === 'base') return tokens[i + 2];
      else if (token.type === 'word' && !keyed && !isMark(tokens[i - 1], ':') && Object.hasOwn(this.language.fields, token.value)) return null; // the next block
    }
    return null;
  }

  baseless(into, title) { this.report(into.line, `${title} needs a base, as in base: person. There are: ${basesOffered().join(', ')}.`); }

  own(into) {
    if (into !== this.model) return super.own(into);
    let n = this.at + 1;
    if (isText(this.tokens[n])) n++;
    while (this.tokens[n].type === 'newline') n++;
    if (!isMark(this.tokens[n], '{')) return false;
    this.part(into);
    return true;
  }

  /** A block inside a model: a part of its own. */
  part() {
    const { value: type, line } = this.take();
    this.report(line, `${type} ${isText(this.now) ? quote(this.now.value) : ''}: parts of your own are not ready yet. Leave it out.`);
    this.skipLine();
  }

  field(into, fields, title) {
    const key = this.now;
    if (into !== this.model || key.type !== 'word') { super.field(into, fields, title); return; }
    const own = Object.hasOwn(fields, key.value) ? key.value : spelt(key.value);
    const rule = Object.hasOwn(fields, own) ? fields[own] : null;
    if (rule && !rule.notYet) {
      this.tokens[this.at] = { ...key, value: own };
      super.field(into, fields, title);
      return;
    }
    this.take();
    if (rule) this.report(key.line, `${own} is not ready yet in ${title}. Leave it out.`);
    else if (into.type !== 'model' || into.base) {
      const said = isMark(this.now, ':') ? instead(key.value, this.after, fields) : null;
      const ready = Object.keys(fields).filter((k) => !fields[k].notYet);
      this.report(key.line, `${quote(key.value)} is not known in ${title}. ${said ?? suggest(key.value, ready, ready.length)}`);
    }
    this.skipLine();
  }

  value(rule, key, line) {
    const token = this.now;
    if (rule.type === 'base') return super.value({ type: 'name', what: 'base' }, key, line);
    if (rule.type === 'model') return super.value({ type: 'name', what: 'model' }, key, line);
    if (!this.model || !(isText(token) || rule.type === 'colour')) return super.value(rule, key, line);
    const take = (value) => { this.at++; return value; };
    const wrong = (text) => { this.report(token.line, text); return take(undefined); };
    if (rule.orNone && token.value === 'none') return take('none');
    if (rule.type === 'colour') {
      if (token.type === 'colour' || token.type === 'newline' || token.type === 'end' || token.type === 'mark') return super.value(rule, key, line);
      const named = isText(token) ? colourOf(token.value) : undefined;
      return named ? take(named) : wrong(`${key} must be a colour such as #ff8a4c${rule.orNone ? ' or none' : ''}, not ${shown(token)}. Colours with a name: ${Object.keys(COLOURS).join(', ')}.`);
    }
    const { words, later } = rule;
    const ready = words && `Ready are: ${words.join(', ')}.`;
    if (words?.includes(token.value)) return take(token.value);
    if (later?.includes(token.value)) return wrong(`${key}: ${token.value} is not ready yet. ${ready}`);
    const meant = valueFor(token.value);
    if (meant && (words ?? (rule.type === 'yesno' ? ['yes', 'no'] : [])).includes(meant)) return wrong(`${key} cannot be ${shown(token)}. Write ${key}: ${meant}.`);
    if (meant && later?.includes(meant)) return wrong(`${key}: ${shown(token)} would be ${meant}, which is not ready yet. ${ready}`);
    return super.value(rule, key, line);
  }
};

/** A finished model: its name, its base and a value for every field of the base. */
const make = (block, report) => (block.base ? { name: block.name, base: block.base, ...fill(block, FIELDS[block.base], report), parts: [], holds: {} } : { name: block.name });

/** The models of a game, each as { block, value } and as `named` of core/lang.mjs takes them. None at all is no mistake. */
export const modelsIn = (blocks, reportIn, most = 20) => (blocks.some(({ type }) => type === 'model') ? namedBlocks(blocks, 'model', { plural: 'models', most, make }, reportIn) : []);

/** Files that hold nothing but models, for our own tools and tests: { game: { name: model }, problems }. */
export const compileModels = (files, how) => compileWith(files, withModels(), { fields: MODEL, nameless: [], example: 'model "Guard" { ... }' },
  (blocks, reportIn) => Object.fromEntries(modelsIn(blocks, reportIn, 80).map(({ value }) => [value.name, value])), how);
