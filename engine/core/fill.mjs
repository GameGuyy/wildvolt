import { PLAIN } from './ui/style.mjs';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * Puts a title and a game's data into a page made by a build.
 * @param {string} page with the places __PK_TITLE__, __PK_LETTERS__ and __PK_GAME__
 * @param {string} title
 * @param {object} data what the page reads from its script element
 * @param {{ letters?: string, uses?: Record<string, Set<string>>, coded?: string[] }} own styles that hold the game's
 *   fonts, from core/kit/fonts.mjs, and what the game uses of the section's own code: see onlyUsed
 * @returns {string}
 */
export function fillPage(page, title, data, { letters = '', uses, coded } = {}) {
  const places = {
    LETTERS: letters,
    TITLE: String(title).replace(/[&<>"']/g, (c) => ENTITIES[c]),
    // JSON inside a script element: only `<` could end it early.
    GAME: JSON.stringify(data).replaceAll('<', '\\u003c'),
  };
  // One pass, so a title that looks like a place is left as it is.
  return onlyUsed(page, data.game, uses, coded).replace(/__PK_(TITLE|LETTERS|GAME)__/g, (_, name) => places[name]);
}

/** What a game uses of the core's own code, by its style and its screens. Without any it starts with a poster, as in ui/parts.mjs. */
const usesOf = ({ style = PLAIN, screens = {} }) => ({
  start: new Set(['poster']), pause: new Set(),
  ...Object.fromEntries(['surface', 'icons', 'letters', 'motion', 'taps'].map((kind) => [kind, new Set([style[kind]])])),
  ...Object.fromEntries(Object.entries(screens).map(([name, { arrange }]) => [name, new Set([arrange])])),
});

/**
 * A page can show everything that its section knows; a game needs a part of it. Code for one way only stands between two
 * marks, and this takes out what the game does not use, and all marks. A mark has a kind and a way of it, and stands
 *
 * - round entries of an object: `'[menu:stack': 0, stack() {}, ']menu:stack': 0`;
 * - round a whole file, or statements of a plain function: `/*! [coins:on *\/ ... /*! ]coins:on *\/`.
 *
 * Never in a switch or a class: the build loses those marks, and stops. One piece may stand in another. `uses` has the ways
 * of each kind that the game uses, `{ kind: Set }`. A kind that neither it nor the core names is an error: such code would
 * go into every game unseen. `coded` lists the kinds of which every way is code of its own: there a way that the game uses
 * and that has no mark is an error too, since the game would miss it without a word. So is a mark that has no other end.
 */
export function onlyUsed(page, game, uses, coded = []) {
  const used = { ...usesOf(game), ...uses };
  const there = countMarks(page);
  for (const mark of Object.keys(there)) if (!used[mark.slice(1).split(':')[0]]) throw new Error(`Nobody says which games use the code marked ${mark}. The section does, as \`uses\` of fillPage.`);
  for (const kind of coded) for (const way of used[kind]) if (!there[`[${kind}:${way}`]) throw new Error(`The game needs ${kind}:${way}, and no code of the page is marked for it.`);
  const kept = (_, kind, way, code) => (used[kind].has(way) ? cut(code) : '');
  const cut = (text) => text.replace(/\/\*! \[(\w+):(\w+) \*\/([^]*?)\/\*! \]\1:\2 \*\//g, kept).replace(/"\[(\w+):(\w+)":0,([^]*?)"\]\1:\2":0,?/g, kept);
  const text = cut(page);
  const [left] = Object.keys(countMarks(text));
  if (left) throw new Error(`The mark ${left} has no other end, or stands in a piece of the same name.`);
  return text;
}

/** How often each mark stands in a text, whether as written or as built. */
export function countMarks(text, marks = {}) {
  for (const [, comment, entry] of text.matchAll(/\/\*! ([[\]]\w+:\w+) \*\/|["']([[\]]\w+:\w+)["']: ?0/g)) marks[comment ?? entry] = (marks[comment ?? entry] ?? 0) + 1;
  return marks;
}
