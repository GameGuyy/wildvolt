// The style of a game: which words the language has for it, what each complete style fills in, and the colours that
// follow from it. The page and the kit both use this file, so both show the same.
import { colour, dial, word, yesNo } from '../lang.mjs';

/** Words for `style { ... }`. A line that is left out has the value of the complete style named by `base`. */
export const styleFields = (bases) => ({
  base: word(Object.keys(bases), Object.keys(bases)[0]),
  accent: colour(null), second: colour(null), panel: colour(null), panel_see: dial(0.2, 1, null),
  letters: word(['narrow', 'wide', 'round', 'thin', 'stencil', 'hand'], null),
  corners: word(['cut', 'round', 'square', 'pill'], null),
  border: dial(0, 6, null), slant: yesNo(null), icons: word(['line', 'solid'], null),
  motion: word(['snap', 'slide', 'bounce', 'fade', 'none'], null),
  taps: word(['click', 'soft', 'chime', 'metal', 'none'], null),
});

/**
 * The whole style: `given` over the values of its base. A base is { usual, surface, ... }: `usual` has a value for every
 * word above (accent: null means the bright colour of the place), `surface` is what its panels are made of (see skin.mjs).
 */
export function wholeStyle(given, bases) {
  const base = given?.base ?? Object.keys(bases)[0];
  const { usual, surface } = bases[base];
  const own = Object.fromEntries(Object.entries(given ?? {}).filter(([, value]) => value !== null && value !== undefined));
  return { ...usual, ...own, base, surface };
}

/** For a page whose section has no styles of its own. */
export const PLAIN = {
  base: 'plain', surface: 'glass', accent: null, second: '#ffd23f', panel: '#0b0d14', panel_see: 0.7, letters: 'none', corners: 'cut',
  border: 0, slant: true, icons: 'line', motion: 'snap', taps: 'click',
};

// ---- Letters ----

/**
 * For each word: the two fonts, one for what is large or matters and one for the rest, how large they look beside the
 * others, and how far apart their signs stand, in parts of their size. `strong` is the font that stands out over a game,
 * where that is not the first. A game's file holds only its own: see onlyUsed in core/fill.mjs.
 */
export const LETTERS = {
  '[letters:narrow': 0,
  narrow: { display: ['narrow', 1.04, 0.002], text: ['narrow text', 1.08, 0.008] },
  ']letters:narrow': 0,
  '[letters:wide': 0,
  wide: { display: ['wide', 0.7, 0.01], text: ['wide text', 0.92, 0.004], strong: 'text' },
  ']letters:wide': 0,
  '[letters:round': 0,
  round: { display: ['round', 0.92, 0], text: ['round text', 0.94, 0.004] },
  ']letters:round': 0,
  '[letters:thin': 0,
  thin: { display: ['thin', 1, 0.03], text: ['thin text', 1, 0.02], strong: 'text' },
  ']letters:thin': 0,
  '[letters:stencil': 0,
  stencil: { display: ['stencil', 0.86, 0.01], text: ['narrow text', 1.08, 0.01] },
  ']letters:stencil': 0,
  '[letters:hand': 0,
  hand: { display: ['hand', 1.12, 0.004], text: ['hand text', 1.14, 0.002] },
  ']letters:hand': 0,
  none: { display: ['', 0.92, 0], text: ['', 0.92, 0] },
};
/** The fonts that a style needs: { display, text }, each with a name and whether it leans. */
export function fontsOf({ letters, slant }) {
  const { display, text } = LETTERS[letters];
  return { display: { name: display[0], leans: slant && Boolean(display[0]) }, text: { name: text[0], leans: false } };
}

/** Kinds of text: [size, which font: display, text, or the stronger of the two]. `caps` lists those that a surface writes in capitals. */
const TYPES = {
  title: [52, 'display'], name: [30, 'display'], head: [28, 'display'], item: [21, 'display'], main: [25, 'display'], huge: [92, 'display'],
  count: [118, 'display'], said: [31, 'strong'], number: [34, 'strong'], place: [48, 'display'], speed: [36, 'display'],
  button: [17, 'text'], body: [16, 'text'], note: [14, 'text'], small: [13, 'text'],
};
const CAPS = { glass: ['title', 'name', 'main'], paper: [], metal: ['title', 'name', 'main', 'small', 'said'] };

/** { px, face, track, caps } of a kind of text, before the size of the screen. */
export function typeOf(style, type) {
  const [size, kind] = TYPES[type];
  const face = kind === 'strong' ? LETTERS[style.letters].strong ?? 'display' : kind;
  const [, scale, track] = LETTERS[style.letters][face];
  const caps = CAPS[style.surface].includes(type);
  return { px: size * scale, face, track: track + (caps && style.surface === 'metal' ? 0.04 : 0), caps };
}

// ---- Colours ----

const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (rgb) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
/** `a` with the share `t` of `b` in it. */
export const blend = (a, b, t) => { const [p, q] = [parts(a), parts(b)]; return hexOf(p.map((v, i) => v + (q[i] - v) * t)); };
const brightness = (hex) => {
  const [r, g, b] = parts(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** From 1 to 21, as people who judge whether text can be read count it. */
export function contrast(a, b) {
  const [low, high] = [brightness(a), brightness(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}
/** What text needs at least. */
export const READABLE = 4.5;
/** The least contrast of a colour on each of several others. */
const worst = (ink, grounds) => Math.min(...grounds.map((ground) => contrast(ink, ground)));

/** `wanted`, moved towards `safe` as little as makes it readable on every one of `grounds`. */
export function readable(wanted, grounds, safe, least = READABLE) {
  for (let t = 0; t < 1; t += 0.05) {
    const ink = blend(wanted, safe, t);
    if (worst(ink, grounds) >= least) return ink;
  }
  return safe;
}

const INKS = { glass: ['#ffffff', '#0b0e15'], paper: ['#fffaf0', '#28231d'], metal: ['#ffffff', '#0f141b'] };
const GOLD = '#ffcf33';

/**
 * Every colour that the screens use. `glow` is the bright colour of the place, taken when the style names no accent.
 * `see` may come out higher than was asked: below that, the text on a panel could not be read over a bright or dark game.
 */
export function paletteOf(style, glow = '#35e0ff') {
  const inks = INKS[style.surface];
  const accent = style.accent ?? glow;
  const { panel } = style;
  // The first ink of the material that can be read; if neither can, plain black or white always does.
  const best = (ground) => {
    const list = [...inks].sort((a, b) => contrast(b, ground) - contrast(a, ground));
    return contrast(list[0], ground) >= READABLE ? list[0] : ['#000000', '#ffffff'].sort((a, b) => contrast(b, ground) - contrast(a, ground))[0];
  };
  const ink = best(panel);
  /** The panel over the brightest and the darkest game. */
  const over = (see) => [blend('#ffffff', panel, see), blend('#000000', panel, see), panel];
  let see = style.panel_see;
  while (see < 1 && worst(ink, over(see)) < READABLE + 0.9) see = Math.min(1, Math.round((see + 0.02) * 100) / 100);
  const grounds = over(see);
  const quiet = blend(panel, ink, style.surface === 'glass' ? 0.17 : 0.06);
  // On a button, which lies on a panel.
  const onQuiet = [quiet, ...grounds];
  return {
    accent, onAccent: best(accent), second: style.second, onSecond: best(style.second), panel, see, ink, quiet,
    dim: readable(blend(ink, panel, 0.3), onQuiet, ink), accentInk: readable(accent, grounds, ink),
    gold: contrast(GOLD, panel) > 2.4 ? GOLD : '#e09400', edge: blend(panel, ink, 0.3), dark: inks[1], light: inks[0],
  };
}

/** What the person who wrote the style should know: lines of text. */
export function styleNotes(style) {
  const notes = [];
  const { see } = paletteOf(style);
  if (see > style.panel_see + 0.005) notes.push(`panel_see ${style.panel_see} would leave text on the panels hard to read over a bright game, so ${see} is used.`);
  return notes;
}
