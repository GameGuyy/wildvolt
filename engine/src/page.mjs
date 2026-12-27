import { page } from '../dist/page.generated.mjs';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * A finished game: one web page with everything inside it.
 * @param {object} game what `compile` gives
 * @param {{ gameId: string, version: number }} about
 * @returns {string}
 */
export function buildGame(game, { gameId, version }) {
  const places = {
    TITLE: String(game.title).replace(/[&<>"']/g, (c) => ENTITIES[c]),
    // JSON inside a script element: only `<` could end it early.
    GAME: JSON.stringify({ gameId, version, game }).replaceAll('<', '\\u003c'),
  };
  // One pass, so a title that looks like a place is left as it is.
  return page.replace(/__PK_(TITLE|GAME)__/g, (_, name) => places[name]);
}
