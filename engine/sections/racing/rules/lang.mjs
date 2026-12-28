// The words of a racing game: `.wv` text in, one plain Game object out, or a list of mistakes. How the language is read
// and how mistakes are told is in core/lang.mjs, and what vehicles, roads and races are told with is in words/.
import {
  MUSIC, Reader, compileWith, fill, fillOrUsual, isMark, name, named, namedBlocks, onlyBlock, readBlocks, shown, word,
} from '../../../core/lang.mjs';
import { OWN, ownFields, ownOf, uiFields, uiOf } from '../../../core/ui/words.mjs';
import { SCREENS, STYLES } from '../ui/styles.mjs';
import { OURS } from '../ui/words.mjs';
import { RACES } from './words/races.mjs';
import { LOOKS, ROADS } from './words/roads.mjs';
import { VEHICLES } from './words/vehicles.mjs';

/**
 * The parts of the language. To add blocks and lines, change the file of a part, or name a new one here. A part may have:
 * - `blocks`, by type. A block has `fields`, and `many` and `most`: its plural, and how many a game may have. `least: 0` when
 *   it needs none. Without `many` it has no name, and a game has one or none. `fill(block, report)` gives what the game keeps
 *   of it, where that is more than its name and its values, and `holds()` the lists that its own lines fill.
 * - `lines`, by the list that they fill, in a block or in a piece of one: `words` that start such a line, and `read(reader, into)`.
 * - `same`: other words for one of its types.
 * - `odd(key, fields, given)` and `stray(word, given)`: what to say of a line that no block knows, and of a word between the blocks.
 * - `check(all)`: what its blocks say of others, see `assemble` for `all`. It may leave something there for `give`.
 * - `give(all)`: its part of the game, and `finish(game, all)`: what needs a game without mistakes.
 * A field is a rule of core/lang.mjs. Here it may also have `said`, [words, what to write instead] for each wish that it
 * cannot meet, and `read(reader, key, { said, wrong, plain })` for a value of its own: `said` is the word, `wrong(text)`
 * refuses it and `plain()` reads it as usual.
 */
const PARTS = [LOOKS, VEHICLES, ROADS, RACES];
const BLOCKS = Object.assign({}, ...PARTS.map(({ blocks }) => blocks));
const LINES = Object.assign({}, ...PARTS.map(({ lines }) => lines));

const GAME = { kind: word(['racing']), start_car: name('car', null) };
export const LANGUAGE = {
  fields: { game: GAME, ...Object.fromEntries(Object.entries(BLOCKS).map(([type, { fields }]) => [type, fields])), music: MUSIC, ...uiFields(STYLES, SCREENS), ...ownFields(OURS) },
  nameless: ['music', ...Object.keys(BLOCKS).filter((type) => !BLOCKS[type].many), 'style', ...OWN],
  same: Object.assign({}, ...PARTS.map(({ same }) => same)),
  example: 'car "Comet" { ... }',
};

/** What the first part that has something to say answers, or ''. */
function ask(what, ...about) {
  for (const part of PARTS) {
    const said = part[what]?.(...about);
    if (said) return said;
  }
  return '';
}

/** Reads what the parts have beside `key: value`: lines and values of their own, and the wishes of people. */
class RaceReader extends Reader {
  extras(type) { return BLOCKS[type]?.holds?.() ?? {}; }

  ownWords(into) { return Object.keys(LINES).flatMap((list) => (into[list] ? LINES[list].words : [])); }

  own(into) {
    const list = Object.keys(LINES).find((each) => into[each] && LINES[each].words.includes(this.now.value));
    if (list) LINES[list].read(this, into);
    return Boolean(list);
  }

  stray(word) { return ask('stray', word, isMark(this.now, ':') ? String(this.after.value) : ''); }

  field(into, fields, title) {
    const { value: key, line } = this.now;
    if (typeof key === 'string' && !Object.hasOwn(fields, key)) {
      const said = ask('odd', key, fields, isMark(this.after, ':') ? String(this.tokens[this.at + 2]?.value) : '');
      if (said) {
        this.report(line, said);
        return this.skipLine();
      }
    }
    return super.field(into, fields, title);
  }

  value(rule, key, at) {
    const { type, value } = this.now;
    const said = type === 'word' || type === 'string' ? String(value) : '';
    const wrong = (text) => {
      this.report(this.take().line, text);
      return undefined;
    };
    const wish = rule.said && !rule.words.includes(said) && rule.said.find(([words]) => words.test(said));
    if (wish) return wrong(`${key} cannot be ${shown(this.now)}. ${wish[1]}`);
    const plain = () => super.value(rule, key, at);
    return rule.read ? rule.read(this, key, { said, wrong, plain }) : plain();
  }
}

/** Checks what one block says about another, and gives the finished game. */
function assemble(blocks, reportIn, fine, kept) {
  const missing = (text) => reportIn(blocks[0]?.file ?? 'the game', 1, text, 'error', { scope: 'game' });
  if (!blocks.some(({ type }) => type === 'game')) missing('There is no game block. Add: game "My Game" { kind: racing }');
  const gameBlock = onlyBlock(blocks, 'game', reportIn);
  const musicBlock = onlyBlock(blocks, 'music', reportIn);

  /** The blocks of the parts by type, each as { block, value }: a list of them, or the only one. */
  const made = {};
  for (const [type, { fields, many, most, least, fill: own }] of Object.entries(BLOCKS)) {
    const make = (block) => {
      const report = (line, ...more) => reportIn(block.file, line, ...more);
      return own ? own(block, report) : { name: block.name, ...fill(block, fields, report) };
    };
    if (many) made[type] = least === 0 && !blocks.some((block) => block.type === type) ? [] : namedBlocks(blocks, type, { plural: many, most, make }, reportIn);
    else {
      const block = onlyBlock(blocks, type, reportIn);
      made[type] = block && { block, value: make(block) };
    }
  }
  const used = new Set();
  /** The thing a line refers to, which is then `used`, or null after saying which name was meant. */
  const find = (type, wanted, block, key) => {
    const found = named(made[type], type, wanted, block, key, reportIn);
    if (found) used.add(found);
    return found;
  };
  const value = gameBlock && fill(gameBlock, GAME, (line, text) => reportIn(gameBlock.file, line, text));
  const all = { blocks, game: gameBlock && { block: gameBlock, value }, made, find, used, missing, reportIn, fine, kept };
  // Races name tracks and tracks name looks, so what nobody used is known at the end.
  for (const part of [...PARTS].reverse()) part.check?.(all);

  const game = Object.assign({ title: gameBlock?.name ?? '', startCar: '' }, ...PARTS.map((part) => part.give?.(all)), {
    music: fillOrUsual(musicBlock, MUSIC, (line, text) => reportIn(musicBlock.file, line, text)),
    ...uiOf(blocks, STYLES, SCREENS, reportIn), ...ownOf(blocks, OURS, reportIn),
  });
  for (const part of PARTS) part.finish?.(game, all);
  return game;
}

/** The test races for goals in this run of the program. */
const REMEMBERED = new Map();
/**
 * Turns the game's files, a list of { name, text }, into { game, problems }: see `compileWith`, also for `how`. `kept`
 * remembers test races between commands, see `addRewards`; null leaves the goals out, which take most of the time.
 */
export const compile = (files, { kept = REMEMBERED, ...how } = {}) => (
  compileWith(files, RaceReader, LANGUAGE, (blocks, report, fine) => assemble(blocks, report, fine, how.alone ? null : kept), how)
);

/** The blocks of the files, each with the line of everything in it. */
export const blocksIn = (files) => readBlocks(files, RaceReader, LANGUAGE);
