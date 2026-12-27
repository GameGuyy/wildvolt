// Finds the section of a kind. The commands know a section only by what engine/sections/README.md lists.
import { COMING, READY } from '../../sections/index.mjs';

export { COMING };
export const readyKinds = READY.map(({ kind }) => kind);
export const sections = READY;
/** Words for the examples in replies that belong to no project. */
export const { words } = READY[0];

/** The section of a kind, or an error that says what to do instead. */
export function sectionFor(kind) {
  const word = String(kind).toLowerCase();
  const found = READY.find((section) => section.kind === word);
  if (found) return found;
  const ready = `Ready now: ${readyKinds.join(', ')}.`;
  if (COMING.includes(word)) {
    throw new Error(`The ${word} section is not ready yet, so this kit cannot make that kind of game. ${ready} `
      + 'Tell the person this and let them choose: do not make another kind and call it that.');
  }
  throw new Error(`There is no section called ${JSON.stringify(word.slice(0, 30))}. ${ready} Not ready yet: ${COMING.join(', ')}.`);
}
