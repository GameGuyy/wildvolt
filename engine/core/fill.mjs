import { PLAIN } from './ui/style.mjs';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * Puts a title and a game's data into a page made by a build.
 * @param {string} page with the places __PK_TITLE__, __PK_LETTERS__ and __PK_GAME__
 * @param {string} title
 * @param {object} data what the page reads from its script element
 * @param {string} letters styles that hold the game's fonts, from core/kit/fonts.mjs
 * @returns {string}
 */
export function fillPage(page, title, data, letters = '') {
  const places = {
    LETTERS: letters,
    TITLE: String(title).replace(/[&<>"']/g, (c) => ENTITIES[c]),
    // JSON inside a script element: only `<` could end it early.
    GAME: JSON.stringify(data).replaceAll('<', '\\u003c'),
  };
  // One pass, so a title that looks like a place is left as it is.
  return onlyUsed(page, data.game).replace(/__PK_(TITLE|LETTERS|GAME)__/g, (_, name) => places[name]);
}

/**
 * A page can show every style; a game needs one. Code for one way only stands in an object between two marks, as in
 * `'[menu:stack': 0, stack() {}, ']menu:stack': 0`, and a whole file for one way only between two comments, as in
 * `/*! [coins:on *\/ ... /*! ]coins:on *\/`. This takes out what the game never shows, and all marks.
 */
export function onlyUsed(page, { style = PLAIN, screens = {}, rewards } = {}) {
  const used = { coins: rewards ? 'on' : 'off', surface: style.surface, icons: style.icons, letters: style.letters, motion: style.motion, taps: style.taps,
    ...Object.fromEntries(Object.entries(screens).map(([name, { arrange }]) => [name, arrange])) };
  const kept = (_, kind, way, code) => (used[kind] && used[kind] !== way ? '' : cut(code));
  const cut = (text) => text.replace(/"\[(\w+):(\w+)":0,([^]*?)"\]\1:\2":0,?/g, kept);
  return cut(page.replace(/\/\*! \[(\w+):(\w+) \*\/([^]*?)\/\*! \]\1:\2 \*\//g, kept));
}
