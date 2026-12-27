import { page } from './board.generated.mjs';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * One web page with everything inside it.
 * @param {{ title: string, gameId: string, version: number }} game
 * @returns {string}
 */
export function buildWebFile({ title, gameId, version }) {
  const places = {
    TITLE: String(title).replace(/[&<>"']/g, (c) => ENTITIES[c]),
    // JSON inside a script element: only `<` could end it early.
    GAME: JSON.stringify({ gameId, version }).replaceAll('<', '\\u003c'),
  };
  // One pass, so a title that looks like a place is left as it is.
  return page.replace(/__PK_(TITLE|GAME)__/g, (_, name) => places[name]);
}
