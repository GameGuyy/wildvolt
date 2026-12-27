// The style of a game: which words the language has for it, what each complete style fills in, and the colours that
// follow from it. The page and the kit both use this file, so both show the same.
import { colour, dial, word, yesNo } from '../lang.mjs';

/** Words for `style { ... }`. A line that is left out has the value of the complete style named by `base`. */
export const styleFields = (bases) => ({
  base: word(Object.keys(bases), Object.keys(bases)[0]),
  accent: colour(null), second: colour(null), stars: colour(null), panel: colour(null), panel_see: dial(0.2, 1, null),
  letters: word(['narrow', 'wide', 'round', 'thin', 'stencil', 'hand'], null),
  text: word(['M', 'L'], null), corners: word(['cut', 'round', 'square', 'pill'], null),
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
  // A second colour that the author names is that of the stars too, until those have one of their own.
  return { text: 'M', ...usual, stars: own.second ?? null, ...own, base, surface };
}

/** For a page whose section has no styles of its own. */
export const PLAIN = {
  base: 'plain', surface: 'glass', accent: null, second: '#ffd23f', panel: '#0b0d14', panel_see: 0.7, letters: 'none', corners: 'cut',
  border: 0, slant: true, icons: 'line', motion: 'snap', taps: 'click',
};

// ---- Letters ----

/**
 * For each word: the two fonts, one for what is large or matters and one for the rest, how large they look beside the
 * others, and how far apart their signs stand, in parts of their size. On a game itself `strong` is for large words where
 * the first is too thin, and `small` for small ones. A game's file holds only its own: see onlyUsed in core/fill.mjs.
 */
export const LETTERS = {
  '[letters:narrow': 0,
  narrow: { display: ['narrow', 1.04, 0.002], text: ['narrow text', 1.08, 0.008] },
  ']letters:narrow': 0,
  '[letters:wide': 0,
  wide: { display: ['wide', 0.7, 0.01], text: ['wide text', 0.92, 0.004] },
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
  hand: { display: ['hand', 1.12, 0.004], text: ['hand text', 1.14, 0.002], small: 'display' },
  ']letters:hand': 0,
  none: { display: ['', 0.92, 0], text: ['', 0.92, 0] },
};
/** The fonts that a style needs: { display, text }, each with a name and whether it leans. */
export function fontsOf({ letters, slant }) {
  const { display, text } = LETTERS[letters];
  return { display: { name: display[0], leans: slant && Boolean(display[0]) }, text: { name: text[0], leans: false } };
}

/** Kinds of text: [size, which font: display, text, or the stronger of the two]. CAPS lists those that a surface writes in capitals. */
const TYPES = {
  title: [52, 'display'], name: [30, 'display'], head: [28, 'display'], item: [21, 'display'], main: [25, 'strong'], large: [30, 'strong'],
  huge: [92, 'strong'], count: [118, 'strong'], said: [44, 'strong'], place: [48, 'strong'], speed: [42.5, 'strong'], clock: [20.5, 'text'], time: [21, 'strong'],
  button: [17, 'text'], body: [16, 'text'], note: [14, 'text'], small: [13, 'text'],
};
/** Where a surface needs another size. */
const SIZES = { glass: {}, paper: { said: 36, speed: 36, clock: 17.5, count: 96 }, metal: { said: 52, place: 62, speed: 46, clock: 22, count: 124 } };
const CAPS = { glass: ['title', 'name', 'main'], paper: [], metal: ['title', 'name', 'main', 'small'] };

/** How much larger the texts of a screen are that the style wants large. What is read while playing has sizes of its own. */
export const largerOn = (screen, style) => (style.text === 'L' && !['', 'playing', 'flash'].includes(screen) ? 1.22 : 1);

/** { px, face, track, caps } of a kind of text, before the size of the screen. `open`: it stands on the game itself. */
export function typeOf(style, type, open = false) {
  const [usual, kind] = TYPES[type];
  const size = SIZES[style.surface][type] ?? usual;
  const { strong = 'display', small = 'text' } = LETTERS[style.letters];
  const face = kind === 'strong' || (open && kind === 'display' && type !== 'title') ? strong : open && kind === 'text' ? small : kind;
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
/** Below this no surface is see-through, whatever is asked for. */
const CLEAREST = { glass: 0, paper: 0.94, metal: 0.9 };
/** What an accent fills must stand out by this much from the panel. */
const SEEN = 3;
/** Stars that differ from the panel by less than this are filled lighter, or darker on a light one. */
const LOST = 2;
/** An accent nearer to the panel than this is no colour of its own any more: then it is the ink. */
const SAME = 1.25;
/** Words in the accent may be so much brighter than it on a dark panel, or they lose its colour. */
const PALER = 1.5;
/** How strongly the lines of ruled paper are drawn, and how see-through a plate is that flashes up over the road. */
const RULED = 0.17;
const FLASHED = 0.85;

/** A colour over the brightest and over the darkest game. */
export const overGame = (colour, see) => [blend('#ffffff', colour, see), blend('#000000', colour, see)];

/**
 * How a surface shades what is not flat, from the top down: [where, towards which colour, how much]. The palette makes
 * all of it weaker where words could not be read otherwise.
 */
const SHADES = {
  panel: { glass: [[0, '#ffffff', 0]], paper: [[0, '#ffffff', 0]], metal: [[0, '#ffffff', 0.62], [0.5, '#ffffff', 0.12], [0.62, '#1d2633', 0.1], [1, '#ffffff', 0.3]] },
  button: { glass: [[0, '#ffffff', 0.18], [1, '#0b0e15', 0.08]], paper: [[0, '#ffffff', 0]], metal: [[0, '#ffffff', 0.3], [0.5, '#ffffff', 0], [1, '#000000', 0.24]] },
};
const shaded = (colour, shades, much) => shades.map(([at, to, t]) => [at, blend(colour, to, t * much)]);
const WEAKER = [1, 0.75, 0.5, 0.3, 0.15, 0];

/** The ink for a panel, and how strongly the panel may be shaded so that the ink can be read everywhere on it. */
function inkFor(panel, shades, see, inks, least, drawn = []) {
  for (const much of WEAKER) {
    const grounds = [...shaded(panel, shades, much).flatMap(([, colour]) => overGame(colour, see)), ...drawn];
    const ink = [...inks].sort((a, b) => worst(b, grounds) - worst(a, grounds))[0];
    if (worst(ink, grounds) >= least) return { see, ink, much, grounds };
  }
  return null;
}

/** A panel that its words can be read on: as clear as was asked, or less. */
function panelOf({ surface, panel, second, panel_see: asked }) {
  const shades = SHADES.panel[surface];
  // The lines of the paper lie under words too.
  const drawn = (ruled) => (surface === 'paper' ? [blend(panel, second, ruled)] : []);
  for (let see = Math.max(asked, CLEAREST[surface]); see < 1; see = Math.round((see + 0.02) * 100) / 100) {
    const found = inkFor(panel, shades, see, INKS[surface], READABLE + 0.4, drawn(RULED));
    if (found) return { ...found, ruled: RULED };
  }
  // The ink of the material if it can be read; if not, plain black or white always can, on lines as weak as that needs.
  const found = inkFor(panel, shades, 1, INKS[surface], READABLE + 0.4, drawn(RULED));
  if (found) return { ...found, ruled: RULED };
  for (const ruled of [RULED, 0.12, 0.08, 0.04, 0]) {
    const plain = inkFor(panel, shades, 1, ['#000000', '#ffffff'], READABLE, drawn(ruled));
    if (plain) return { ...plain, ruled };
  }
}

/** So little of black in a colour is not noticed. */
const UNSEEN = 0.1;
/**
 * The button that matters: { fill, ink, stops }. It has the colour that was asked for: for white words it gets darker
 * only as far as nobody notices, and where that is not enough the words are dark.
 */
function buttonOf(accent, shades, [light, dark]) {
  const ways = [...(contrast(light, accent) >= SEEN ? [0, UNSEEN / 2, UNSEEN].map((t) => [light, t]) : []), ...[dark, '#000000', '#ffffff'].map((ink) => [ink, 0])];
  for (const [ink, t] of ways) {
    const fill = blend(accent, '#000000', t);
    for (const much of WEAKER) {
      const stops = shaded(fill, shades, much);
      if (worst(ink, stops.map(([, colour]) => colour)) >= READABLE + 0.05) return { fill, ink, stops };
    }
  }
}

/** Whether two colours can hardly be told apart, also by their tone. */
const alike = (a, b) => contrast(a, b) < SAME && Math.hypot(...parts(a).map((v, i) => v - parts(b)[i])) < 60;

/**
 * Every colour that the screens use. `glow` is the bright colour of the place, taken when the style names no accent.
 * What was asked for stays: words take another ink where they could not be read, `see` may come out higher, and an accent
 * that is as bright as the panel gets an edge of the colour `seam`. An accent that is the panel's own colour is seen on
 * the button, inside that edge; bars and marks are drawn with the ink then.
 */
export function paletteOf(style, glow = '#35e0ff') {
  const { panel, surface } = style;
  const inks = INKS[surface];
  const { see, ink, much, grounds, ruled } = panelOf(style);
  const lit = brightness(ink) > 0.2;
  // A quiet button is a little lighter than its panel, or darker where its words need that.
  const share = surface === 'glass' ? 0.17 : 0.06;
  const near = blend(panel, ink, share);
  const quiet = contrast(ink, near) >= READABLE + 0.4 ? near : blend(panel, lit ? '#000000' : '#ffffff', share);
  // Pads are clearer than panels, as far as their words allow.
  let padSee = Math.max(0.6, see - 0.06);
  while (padSee < 1 && worst(ink, overGame(panel, padSee)) < READABLE + 0.1) padSee += 0.02;
  const asked = style.accent;
  const accent = !asked ? readable(glow, [panel], lit ? '#ffffff' : '#000000', SEEN) : alike(asked, panel) ? ink : asked;
  const stops = shaded(panel, SHADES.panel[surface], much);
  let saidSee = Math.max(FLASHED, CLEAREST[surface]);
  if (surface === 'metal') for (saidSee = FLASHED; saidSee < 1 && worst(ink, stops.flatMap(([, colour]) => overGame(colour, saidSee))) < READABLE + 0.1;) saidSee += 0.02;
  const button = buttonOf(asked ?? accent, SHADES.button[surface], inks);
  // On a dark panel a lighter red is pink, and no red any more: then the words have the ink.
  const inAccent = readable(accent, grounds, ink);
  const named = style.stars;
  const onQuiet = [quiet, ...grounds];
  return {
    accent, button, seam: contrast(asked ?? accent, panel) < SEEN - 0.1 ? ink : null, onAccent: button.ink, second: style.second, panel, see, padSee: Math.min(1, padSee), ink, quiet, grounds, ruled,
    stops, saidSee: Math.min(1, saidSee),
    dim: readable(blend(ink, panel, 0.3), onQuiet, ink), accentInk: lit && asked && contrast(inAccent, asked) > PALER ? ink : inAccent,
    gold: named ? (surface === 'paper' ? named : readable(named, [panel], ink, LOST)) : (contrast(GOLD, panel) > 2.4 ? GOLD : '#e09400'),
    starSeam: named && contrast(named, panel) < SEEN ? ink : null, edge: blend(panel, ink, 0.3), dark: inks[1], light: inks[0],
    unlit: ['#8a93a0', '#55606e', '#c5ccd4'].find((one) => contrast(one, panel) >= 1.7),
  };
}

/** What the person who wrote the style should know: { about: the word that it is about, text }[]. */
export function styleNotes(style) {
  const notes = [];
  const { see, accent, ink } = paletteOf(style);
  if (see > style.panel_see + 0.005) notes.push({ about: 'panel_see', text: `panel_see ${style.panel_see} would leave text on the panels hard to read over a bright game, so ${see} is used.` });
  if (style.accent && accent !== style.accent) {
    const same = `accent ${style.accent} is the panel colour ${style.panel} over again.`;
    notes.push({ about: 'accent', text: `${same} The button keeps it inside an edge of ${ink}; bars and marks use ${accent}. Choose an accent or a panel much lighter or darker.` });
  }
  return notes;
}
