// How a game is held and how it feels: what its author wrote in `controls { ... }` and `feel { ... }`, and over that
// what the player chose on the Tune card. Nothing here reaches the rules: a race is the same with every setting.

/** The middle of everything that goes from 0 to 1: the game as its style draws it. */
export const MIDDLE = 0.5;
/** All words of `feel`. A section names those that it obeys. */
export const FEELS = ['shake', 'slow_motion', 'buzz', 'sparks', 'speed_lines', 'camera_distance', 'camera_lag', 'confetti'];
/** Where each stands when the author says nothing: all in the middle, but no confetti. */
export const usualFeel = (key) => (key === 'confetti' ? 0 : MIDDLE);

/**
 * How much of each effect there is, 1 being the game as it was made: `far` is the distance of the camera, `quick` how
 * fast it follows, and `opens` how far its view widens with speed. A player who asked for less movement never gets more of anything.
 */
export function feelOf(feel = {}, calm = false) {
  const at = (key) => feel[key] ?? usualFeel(key);
  const much = (key) => (calm ? Math.min(1, at(key) * 2) : at(key) * 2);
  const v = at('camera_distance');
  const far = v < MIDDLE ? 0.8 + 0.4 * v : 1 + 0.42 * (v - MIDDLE);
  return {
    shake: much('shake'), slow_motion: much('slow_motion'), buzz: much('buzz'), sparks: much('sparks'), speed_lines: much('speed_lines'),
    confetti: calm ? 0 : at('confetti'), opens: calm ? 1 : 0.4 + 1.2 * at('speed_lines'),
    far: calm ? Math.max(1, far) : far, quick: calm ? 1 : 2.4 ** (1 - 2 * at('camera_lag')),
  };
}

// ---- What the player chose ----

/** Colours to choose from. Each style makes them a little darker or lighter where they could not be seen. */
export const ACCENTS = ['#ff5a3c', '#ffc02e', '#2fd07a', '#2fb4ff', '#9d6bff', '#ff5fa8'];
/** A bar on the card has this many pieces; a level is from 0 to one less. */
export const LEVELS = 5;
const SIZES = ['S', 'M', 'L'];
const EACH = Array.from({ length: LEVELS }, (_, i) => i);
/** How solid the buttons are goes down, because the card asks how much is seen through them. */
const DOWN = [...EACH].reverse();
/** What can be chosen, in order. The colour 0 is the game's own. */
const CHOICES = { size: SIZES, see: DOWN, left: [false, true], turn: EACH, distance: EACH, shake: EACH, accent: [0, ...ACCENTS.map((_, i) => i + 1)] };
/** After the last of these comes the first again. */
const ROUND = ['left', 'steer', 'accent'];

/** Only what makes sense of what was stored: { size, see, left, steer, turn, distance, shake, accent }, each only when it was chosen. */
export function cleanTune(data, steers = []) {
  const all = Object.entries({ ...CHOICES, steer: steers });
  return Object.fromEntries(all.filter(([key, list]) => data && Object.hasOwn(data, key) && list.includes(data[key]) && !(key === 'accent' && !data[key])).map(([key]) => [key, data[key]]));
}

/** All of it but the steering as one whole number, for the line that goes to another phone; and back. */
const PACKED = ['size', 'left', 'see', 'distance', 'shake', 'accent', 'turn'].map((key) => [key, key === 'accent' ? CHOICES.accent.slice(1) : key === 'see' ? EACH : CHOICES[key]]);
/** One more than the largest of these numbers. */
export const TUNES = PACKED.reduce((all, [, list]) => all * (list.length + 1), 1);
export const packTune = (tune) => PACKED.reduceRight((sum, [key, all]) => sum * (all.length + 1) + all.indexOf(tune[key]) + 1, 0);
export function unpackTune(number) {
  const tune = {};
  for (const [key, all] of PACKED) {
    const i = number % (all.length + 1);
    if (i) tune[key] = all[i - 1];
    number = Math.floor(number / (all.length + 1));
  }
  return tune;
}

/**
 * What counts now, for a game and the player's { tune, calm }: { steer, size, asked, see, left, turned, accent, feel },
 * `sharp`, how sharply it steers, 1 being the usual game, and `turn`, `shake` and `distance` from 0 to 1.
 * `asked`: the player chose the size; `turned`: the player holds it the other way round than the author.
 */
export function tuned(game, { tune = {}, calm = false } = {}) {
  const { steer, buttons = 'M', buttons_see: see = MIDDLE, left_handed: left = false } = game.controls ?? {};
  const level = (key, usual = MIDDLE) => (tune[key] === undefined ? usual : tune[key] / (LEVELS - 1));
  const mine = tune.left ?? left;
  const turn = level('turn');
  const [shake, distance] = [level('shake', game.feel?.shake), level('distance', game.feel?.camera_distance)];
  return {
    steer: tune.steer ?? steer, size: tune.size ?? buttons, asked: tune.size !== undefined, see: level('see', see), left: mine, turned: mine !== left,
    turn, sharp: 2.2 ** (2 * turn - 1),
    accent: tune.accent ? ACCENTS[tune.accent - 1] : game.style?.accent ?? null,
    shake: calm ? 0 : shake, distance: calm ? Math.max(MIDDLE, distance) : distance, feel: feelOf({ ...game.feel, shake, camera_distance: distance }, calm),
  };
}

/**
 * One row of the Tune card: { at, all, less, more }, which of `all` choices counts now, and whether there is one before
 * and after it. `steers`: the ways to steer.
 */
export function choiceOf(key, game, settings, steers) {
  const now = tuned(game, settings);
  const list = key === 'steer' ? steers : CHOICES[key];
  const at = key === 'accent' ? settings.tune.accent ?? 0 : list === EACH || list === DOWN ? list.indexOf(Math.round(now[key] * (LEVELS - 1))) : list.indexOf(now[key]);
  if (ROUND.includes(key)) return { at, all: list.length, less: true, more: true };
  // Less movement: nothing shakes, and the camera comes no closer.
  const [least, most] = !settings.calm ? [0, list.length - 1] : { shake: [0, 0], distance: [(LEVELS - 1) / 2, LEVELS - 1] }[key] ?? [0, list.length - 1];
  return { at, all: list.length, less: at > least, more: at < most };
}

/** What the player chose, after `by` steps from what counts now. */
export function turnTune(key, by, game, settings, steers) {
  const { at, all } = choiceOf(key, game, settings, steers);
  const next = ROUND.includes(key) ? (at + by + all) % all : Math.min(all - 1, Math.max(0, at + by));
  return cleanTune({ ...settings.tune, [key]: (key === 'steer' ? steers : CHOICES[key])[next] }, steers);
}

// ---- The parts that are held ----

const TURN = { left: 'right', right: 'left' };
const otherSide = (place) => (typeof place === 'string' ? place.replace(/left|right/, (side) => TURN[side]) : place);
const inMirror = (node) => ({ ...node, kids: node.kids.map((kid) => (kid.at ? { ...kid, at: [1 - kid.at[0], kid.at[1]] } : kid)) });

/**
 * The parts of a screen as this player holds them. A place or a size that the author gave to one part counts more than
 * `controls`, and what the player chose counts most. `mirrors`: a part whose own buttons change sides with it.
 */
export const heldAs = (parts, { size, asked, left, turned: turnedNow }) => parts.map((part) => {
  if (!part.held) return part;
  const own = part.home !== undefined && part.place !== part.home;
  const turn = own ? turnedNow : left;
  const sized = asked || !part.wants;
  return {
    ...part,
    ...(sized ? { size, ...(size === 'M' ? {} : { wants: size, from: 'controls buttons' }) } : {}),
    ...(turn ? { place: otherSide(part.place), home: otherSide(part.home), ...(part.mirrors ? { make: (size) => inMirror(part.make(size)) } : {}) } : {}),
  };
});
