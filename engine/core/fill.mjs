const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * Puts a title and a game's data into a page made by a build.
 * @param {string} page with the places __PK_TITLE__ and __PK_GAME__
 * @param {string} title
 * @param {object} data what the page reads from its script element
 * @returns {string}
 */
export function fillPage(page, title, data) {
  const places = {
    TITLE: String(title).replace(/[&<>"']/g, (c) => ENTITIES[c]),
    // JSON inside a script element: only `<` could end it early.
    GAME: JSON.stringify(data).replaceAll('<', '\\u003c'),
  };
  // One pass, so a title that looks like a place is left as it is.
  return page.replace(/__PK_(TITLE|GAME)__/g, (_, name) => places[name]);
}
