// The kinds of game this kit can make. A section is one object, and the commands know nothing else about its kind:
//
//   kind        its word, as in `new "Name" --kind racing` and `game "Name" { kind: racing }`
//   about       one line that helps to choose it
//   guide       its guide, as text
//   starter     (title) => [{ name, text }], a small game that works
//   mistakes    (file) => [{ line, text }], what is wrong inside one file, whatever the others hold
//   compile     (files) => { game, problems }
//   describe    (game) => its parts in words
//   plain       (game, title) => { same, all }, how many of its parts are still the starter's
//   test        (game, before, until) => results, with `done` false when the time ran out before the end
//   tell        (game, results) => lines that say what happened
//   judge       (game, results, files) => [{ level: 'FAIL' | 'WARN', text }]
//   parts       (game) => names that `play "name"` takes a closer look at
//   pictures    (game, results, files, part) => [{ name, about, png }]
//   unknown     what its playtest cannot tell, in one line
//   page        (game, { gameId, version }) => the web file
import { racing } from './racing/index.mjs';

const READY = [racing];
/** Kinds that are planned. They are named so that an AI can say plainly that they cannot be made yet. */
export const COMING = ['shooter', 'puzzle', 'arcade', 'horror', 'sports'];

export const readyKinds = READY.map(({ kind }) => kind);
export const sections = READY;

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
