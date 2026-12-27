// How a game is held and how it feels: what its author wrote in `controls { ... }` and `feel { ... }`, and over that
// what the player chose on the Tune card. Nothing here reaches the rules: a race is the same with every setting.

/** The middle of everything that goes from 0 to 1: the game as its style draws it. */
export const MIDDLE = 0.5;
/** All words of `feel`. A section names those that it obeys. */
export const FEELS = ['shake', 'slow_motion', 'buzz', 'sparks', 'speed_lines', 'camera_distance', 'camera_lag'];

/**
 * How much of each effect there is, 1 being the game as it was made: `far` is the distance of the camera, `quick` how
 * fast it follows. A player who asked for less movement never gets more of anything.
 */
export function feelOf(feel = {}, calm = false) {
  const at = (key) => feel[key] ?? MIDDLE;
  const much = (key) => (calm ? Math.min(1, at(key) * 2) : at(key) * 2);
  const v = at('camera_distance');
  const far = v < MIDDLE ? 0.75 + 0.5 * v : 1 + 0.7 * (v - MIDDLE);
  return {
    shake: much('shake'), slow_motion: much('slow_motion'), buzz: much('buzz'), sparks: much('sparks'), speed_lines: much('speed_lines'),
    far: calm ? Math.max(1, far) : far, quick: calm ? 1 : 2.4 ** (1 - 2 * at('camera_lag')),
  };
}

// ---- What the player chose ----

/** Colours to choose from. Each style makes them a little darker or lighter where they could not be seen. */
export const ACCENTS = ['#ff5a3c', '#ffc02e', '#2fd07a', '#2fb4ff', '#9d6bff', '#ff5fa8'];
/** A bar on the card has this many pieces; a level is from 0 to one less. */
export const LEVELS = 5;
const SIZES = ['S', 'M', 'L'];
export const levelOf = (value) => Math.round(value * (LEVELS - 1));

/** Only what makes sense of what was stored: { size, see, left, steer, distance, shake, accent }, each only when it was chosen. */
export function cleanTune(data, steers = []) {
  const [level, colour] = [LEVELS - 1, ACCENTS.length].map((most) => (v) => Number.isInteger(v) && v >= 0 && v <= most);
  const makes = { size: (v) => SIZES.includes(v), see: level, left: (v) => typeof v === 'boolean', steer: (v) => steers.includes(v), distance: level, shake: level, accent: (v) => colour(v) && v > 0 };
  return Object.fromEntries(Object.entries(makes).filter(([key, fits]) => data && Object.hasOwn(data, key) && fits(data[key])).map(([key]) => [key, data[key]]));
}

/** All of it but the steering as one whole number, for the line that goes to another phone; and back. */
const PACKED = [['size', SIZES], ['left', [false, true]], ...['see', 'distance', 'shake'].map((key) => [key, Array.from({ length: LEVELS }, (_, i) => i)]), ['accent', ACCENTS.map((_, i) => i + 1)]];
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
 * What counts now, for a game and the player's { tune, calm }: { steer, size, asked, see, left, turned, accent, feel }.
 * `asked`: the player chose the size; `turned`: the player holds it the other way round than the author.
 */
export function tuned(game, { tune = {}, calm = false } = {}) {
  const { steer, buttons = 'M', buttons_see: see = MIDDLE, left_handed: left = false } = game.controls ?? {};
  const level = (key, usual) => (tune[key] === undefined ? usual : tune[key] / (LEVELS - 1));
  const mine = tune.left ?? left;
  return {
    steer: tune.steer ?? steer, size: tune.size ?? buttons, asked: tune.size !== undefined, see: level('see', see), left: mine, turned: mine !== left,
    accent: tune.accent ? ACCENTS[tune.accent - 1] : game.style?.accent ?? null,
    feel: feelOf({ ...game.feel, shake: level('shake', game.feel?.shake), camera_distance: level('distance', game.feel?.camera_distance) }, calm),
  };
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
