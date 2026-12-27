// The letters of a game: only the fonts that its style uses, with only the signs that it needs, inside the web file.
import { packed, sources } from '../../dist/letters.mjs';
import { fontsOf } from '../ui/style.mjs';
import { leaning, unpackFont, widthOf, writeFont } from './letters.mjs';

const ready = new Map();
function font({ name, leans }) {
  const key = `${name}${leans ? ' leaning' : ''}`;
  if (!ready.has(key)) { const upright = unpackFont(packed[name]); ready.set(key, leans ? leaning(upright) : upright); }
  return ready.get(key);
}

/** { display, text }: the outlines of the two fonts of a style. */
export const fontsFor = (style) => Object.fromEntries(Object.entries(fontsOf(style)).map(([face, which]) => [face, font(which)]));

/** Gives the width of a text of size 1, for the layout. */
export function measurer(fonts) {
  const known = new Map();
  return (face, text) => {
    const key = face + text;
    if (!known.has(key)) known.set(key, widthOf(fonts[face], text));
    return known.get(key);
  };
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;!?\'\u2019-/()\u00b7';
/** What the page itself may write in each font. Signs of the game's own texts come on top. */
const SIGNS = { display: LETTERS, text: `${LETTERS}"%&+=#_\u2026` };
/** Points to the square: small text needs fewer than a title. */
const GRID = { display: 450, text: 320 };
const LICENCE = 'The letters are subsets of free fonts under the SIL Open Font License 1.1, https://openfontlicense.org, under names of their own';

/** Every text of a game, for its signs. */
const textsIn = (value) => (typeof value === 'string' ? value : value && typeof value === 'object' ? [...Object.keys(value), ...Object.values(value).map(textsIn)].join('') : '');

/** The styles for fillPage: both fonts as data. */
export function letterStyles(game) {
  if (game.style.letters === 'none') return '';
  const own = textsIn(game) + textsIn(game).toUpperCase();
  const names = fontsOf(game.style);
  const faces = Object.entries(fontsFor(game.style)).map(([face, outlines]) => `@font-face{font-family:wv-${face};src:url(data:font/woff2;base64,${writeFont(outlines, SIGNS[face] + own, `Wildvolt ${face}`, GRID[face]).toString('base64')})}`);
  return `/* ${LICENCE}: ${[...new Set(Object.values(names).map(({ name }) => sources[name]))].join('; ')}. */${faces.join('')}`;
}
