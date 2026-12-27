// The blocks of the game language that make a game somebody's own: `words`, `controls`, `feel` and `sound` for every section,
// `style` and `screen playing` for those that have styles.
import { SOUND, dial, fillOrUsual, onlyBlock, place, quote, suggest, text, word, yesNo } from '../lang.mjs';
import { styleFields, styleNotes, wholeStyle } from './style.mjs';
import { TEXTS } from './texts.mjs';
import { MIDDLE, usualFeel } from './tune.mjs';

const BUTTONS = { S: 'S', M: 'M', L: 'L', small: 'S', medium: 'M', big: 'L', large: 'L' };
/** `steers`: the ways to steer, the usual one first. */
const controlFields = (steers) => ({
  steer: word(steers, steers[0]), buttons: word(Object.keys(BUTTONS), 'M'), buttons_see: dial(0, 1, MIDDLE), left_handed: yesNo(false),
});

/**
 * The fields of the blocks that every section has. `own` is what the section says of itself: `texts`, the words that it
 * adds, as in texts.mjs; `feels`, which words of `feel` it obeys; and `steers`, its ways to steer, when parts are held.
 */
export const ownFields = ({ texts, feels, steers }) => ({
  ...(steers ? { controls: controlFields(steers) } : {}),
  feel: Object.fromEntries(feels.map((key) => [key, dial(0, 1, usualFeel(key))])),
  sound: SOUND,
  words: wordFields({ ...TEXTS, ...texts }),
});
/** What is put in while the game runs is needed; the name of another word, as in {nitro}, is not. */
const wordFields = (all) => Object.fromEntries(Object.entries(all).map(([key, of]) => {
  const rule = text(...of);
  return [key, { ...rule, needs: rule.holes.filter((hole) => !Object.hasOwn(all, hole.slice(1, -1))) }];
}));
/** Their names: a game has one of each, and it needs no name of its own. */
export const OWN = ['words', 'controls', 'feel', 'sound'];

/** { words, controls, feel, sound } of a game, with every value filled in. */
export function ownOf(blocks, own, reportIn) {
  const fields = ownFields(own);
  const read = (type) => { const block = onlyBlock(blocks, type, reportIn); return fillOrUsual(block, fields[type], () => {}); };
  return { words: joined(read('words')), feel: read('feel'), sound: read('sound'), ...(own.steers ? { controls: buttonsIn(read('controls')) } : {}) };
}

const buttonsIn = (read) => ({ ...read, buttons: BUTTONS[read.buttons] });

/** Puts the names of words in: {nitro} becomes the game's word for it. */
function joined(words) {
  const small = (said) => (/^\p{Lu}\p{Ll}/u.test(said) ? said[0].toLowerCase() + said.slice(1) : said);
  return Object.fromEntries(Object.entries(words).map(([key, said]) => [key, (said ?? '').replace(/\{(\w+)(:small)?\}/g, (hole, name, low) => {
    if (!Object.hasOwn(words, name)) return hole;
    return low ? small(words[name] ?? '') : words[name] ?? '';
  })]));
}

/** The fields of `style` and `screen`, for a section's language. `styles` and `screens` are as in sections/racing/ui/styles.mjs. */
export function uiFields(styles, screens) {
  const of = ({ arrange, parts }) => ({
    ...(arrange.length ? { arrange: word(arrange, null) } : {}),
    ...Object.fromEntries(Object.entries(parts).map(([name, stays]) => [name, place(Object.keys(parts), stays)])),
  });
  const fields = Object.fromEntries(Object.entries(screens).map(([name, screen]) => [name, of(screen)]));
  return {
    style: styleFields(styles),
    screen(block, reader) {
      if (Object.hasOwn(fields, block.name)) return fields[block.name];
      if (block.name) reader.report(block.line, `There is no screen ${quote(block.name)}. ${suggest(block.name, Object.keys(fields))}`);
      return Object.assign({}, ...Object.values(fields));
    },
  };
}

/**
 * { style, screens } of a game, with every value filled in from the complete style that it is based on. Each of
 * `screens` is { arrange, usual, places }: `usual` is where the style has the parts, `places` where the game wants them.
 */
export function uiOf(blocks, styles, screens, reportIn) {
  const block = onlyBlock(blocks, 'style', reportIn);
  const report = (line, text, level) => reportIn(block.file, line, text, level);
  const style = wholeStyle(fillOrUsual(block, styleFields(styles), report), styles);
  if (block) for (const { about, text } of styleNotes(style)) report(block.lines[about] ?? block.line, text, 'note');
  const base = styles[style.base].screens;
  const seen = {};
  const whole = Object.fromEntries(Object.keys(screens).map((name) => {
    const { arrange, ...usual } = base[name] ?? {};
    return [name, { arrange: arrange ?? null, usual, places: {} }];
  }));
  for (const one of blocks.filter(({ type }) => type === 'screen')) {
    if (!Object.hasOwn(screens, one.name)) continue; // told already
    if (seen[one.name]) reportIn(one.file, one.line, `There is already a screen ${one.name} in ${seen[one.name].file} on line ${seen[one.name].line}. Keep one.`);
    seen[one.name] = one;
    const { arrange, ...places } = one.values;
    if (arrange) whole[one.name].arrange = arrange;
    for (const [part, where] of Object.entries(places)) if (where) whole[one.name].places[part] = where;
  }
  return { style, screens: whole };
}
