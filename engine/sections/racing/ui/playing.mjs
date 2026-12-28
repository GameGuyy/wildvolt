// The screen of a race: what the player reads and holds, in each of the three materials. The page fills it with what
// happens, the kit with an example.
import { clearOf } from '../../../core/ui/layout.mjs';
import { col, icon, iconButton, placedAs, row, say, tiltOf } from '../../../core/ui/parts.mjs';
import { blend } from '../../../core/ui/style.mjs';
import { raceParts } from './duel.mjs';
import { outline } from './outline.mjs';
import { speedIn } from './text.mjs';

/** Where the player's own car is while racing, in parts of the screen. Nothing may cover it. */
const CAR = { wide: [0.42, 0.5, 0.16, 0.2], tall: [0.3, 0.53, 0.4, 0.17] };
/** Sideways its wheels come down so far. A number of the usual size may stand close to them, a large one would lie on them. */
const WHEELS = 0.77;

/** The same for a camera that stands closer or further away: it grows upwards, so that the buttons stay as they are. */
function carBox({ tall, near = 1 }) {
  const [x, y, w, h] = CAR[tall ? 'tall' : 'wide'];
  const box = [x - (w * (near - 1)) / 2, y - h * (near - 1), w * near, h * near];
  return { box, whole: tall ? null : [...box.slice(0, 3), WHEELS - box[1]] };
}

const live = (id, text, type, sample, more = {}) => say(text, type, { id, sample, live: true, tight: true, ...more });

// ---- What the player reads ----

/** "/6", on the line of the large number before it. */
const ofAll = (cars, up, more) => ({ ...col([live('placeAll', `/${cars}`, 'item', '/8', more)], { pad: [0, 0, up, 0] }), align2: 'end' });

const placeOf = {
  '[surface:glass': 0,
  glass: ({ place, cars }) => row([live('placeNo', place, 'place', '8', { ink: 'bright' }), ofAll(cars, 6, { ink: 'bright' })], { gap: 3 }),
  ']surface:glass': 0,
  '[surface:paper': 0,
  paper: ({ place, cars }) => ({
    ...row([live('placeNo', place, 'place', '8'), ofAll(cars, 6)], { skin: 'tag', w: 82, h: 58, justify: 'center', gap: 2, pad: [0, 6, 4, 6] }), tilt: -4,
  }),
  ']surface:paper': 0,
  '[surface:metal': 0,
  metal: ({ place, cars }) => row([live('placeNo', place, 'place', '8'), ofAll(cars, 13)], { skin: 'tag', h: 60, justify: 'center', gap: 4, pad: [0, 22, 3, 22] }),
  ']surface:metal': 0,
};

/** Lap and clock: each by itself, or both on one plate (`kids` are then two). */
const timesOf = {
  '[surface:glass': 0,
  glass: (kids, tall) => ({ dir: tall ? 'col' : 'row', align: tall ? 'start' : 'center', gap: tall ? 4 : 14, kids, skin: 'plate', pad: tall ? [6, 18, 6, 14] : [5, 18] }),
  ']surface:glass': 0,
  '[surface:paper': 0,
  paper: (kids) => ({ ...col(kids, { skin: 'tag', gap: 5, pad: [7, 12, 8, 12] }), tilt: 1.5 }),
  ']surface:paper': 0,
  '[surface:metal': 0,
  metal: (kids) => row(kids, { skin: 'tag', h: 46, gap: 14, justify: 'center', pad: [0, 18] }),
  ']surface:metal': 0,
};

const speedOf = {
  '[surface:glass': 0,
  glass: ({ speed }, unit) => row([live('speedNo', speed, 'speed', '888', { align: 'end', ink: undefined }), say(unit, 'small', { align2: 'end' })], { skin: 'plate', gap: 6, h: 50, pad: [0, 20, 3, 14], justify: 'center' }),
  ']surface:glass': 0,
  '[surface:paper': 0,
  paper: ({ speed }, unit) => ({ ...row([live('speedNo', speed, 'speed', '888', { align: 'end' }), say(unit, 'small')], { skin: 'tag', h: 50, pad: [0, 12], gap: 5, justify: 'center' }), tilt: 1.5 }),
  ']surface:paper': 0,
  '[surface:metal': 0,
  metal: ({ speed, dial }, unit) => ({ dir: 'over', skin: 'face', id: 'speedDial', w: 152, h: 114, kids: [
    { kind: 'dial', id: 'needle', value: dial, w: 152, h: 114, half: true, face: true },
    { ...col([live('speedNo', speed, 'speed', '888', { align: 'center' }), say(unit, 'small', { align: 'center', ink: 'dim', least: 0.85, scale: 0.9 })], { align: 'center', gap: 1 }), at: [0.5, 1], dy: -9 },
  ] }),
  ']surface:metal': 0,
};

/** Width, height and pieces of the bar that shows the nitro. */
const BARS = { glass: [176, 16, 12], paper: [120, 16, 0], metal: [116, 15, 0] };
const MAPS = { glass: 92, paper: 68, metal: 92 };

function mapOf({ track, dots }, { surface }, p, unit) {
  const size = MAPS[surface];
  const inner = size - { glass: 4, paper: 8, metal: 28 }[surface];
  // On paper the road is drawn with ink; on the others it is light on dark.
  const paper = surface === 'paper';
  const line = { ink: paper ? p.ink : '#ffffff', under: paper ? blend(p.panel, p.ink, 0.22) : '#06080e', mark: p.second, wide: (paper ? 2.6 : 3) * unit };
  return { dir: 'over', w: size, h: size, skin: { glass: undefined, paper: 'icon', metal: 'tag' }[surface], round: surface === 'metal', tilt: tiltOf({ surface }, 2.5), kids: [
    { kind: 'drawing', w: inner, h: inner, shapes: (w, h) => (track ? outline(track, w, h, line).shapes : []) },
    { kind: 'canvas', id: 'map', w: inner, h: inner, dots },
  ] };
}

// ---- What the player holds ----

const pad = (id, way, kids, w, h, more) => ({ dir: 'over', id, way, w, h, skin: 'pad', cls: 'pad', kids, ...more });

/** Upright both thumbs share the width of a hand, so there large buttons grow in height, not all round. */
const UPRIGHT = { S: 0.8, M: 1, L: 1 };

function steering(surface, tall, size) {
  const [w, h] = tall ? (size === 'L' ? [80, 116] : [76, surface === 'glass' ? 88 : 82]) : surface === 'glass' ? [86, 82] : [86, 80];
  return { dir: 'over', id: 'steerBox', w: w * 2 + 8, h, kids: [
    { ...pad('left', 'left', [icon('left', 38)], w, h), at: [0, 1] },
    { ...pad('right', 'right', [icon('right', 38)], w, h), at: [1, 1] },
    { dir: 'over', id: 'slide', w: w * 2, h: 14, skin: 'pad', kids: [{ kind: 'knob', w: 46, h: 46 }], other: true, at: [0.5, 0.5] },
  ] };
}

function actions(words, nitro, tall, size) {
  const large = tall && size === 'L';
  const [big, less] = large ? [104, 88] : [94, 76];
  const word = (text) => say(text, 'button', { align: 'center', sure: true });
  const [a, b, w, h] = tall ? [[0.2, 1], [1, 0], large ? 118 : 110, big + less + 2] : [[0, 1], [1, 0], big + less + 12, big + 12];
  return { dir: 'over', w, h, kids: [
    { ...pad('drift', 'small', [word(words.drift)], less, less), at: a },
    { ...pad('nitro', 'large', [{ kind: 'ring', way: 'large', w: big, h: big, value: nitro }, word(words.nitro)], big, big), at: b },
  ] };
}

/** The number under the lap, or beside it: seconds left where a race ends by them, else those that are gone. */
export function secondsOn({ time, cars: [me], rules, clock }) {
  /*! [rule:clock */
  if (rules.clock) return clock;
  /*! ]rule:clock */
  /*! [rule:end */
  const end = rules.end.find(({ when }) => when === 'time');
  if (end) return Math.max(0, end.at - time);
  /*! ]rule:end */
  return me.finishedAt || time;
}

/** Laps of a race where nobody comes in are counted without an end. */
export function lapText(words, lap, laps) {
  /*! [rule:end */
  if (laps === Infinity) return `${words.lap} ${lap}`;
  /*! ]rule:end */
  return laps > 1 ? `${words.lap} ${lap}/${laps}` : words.sprint;
}

// ---- The whole screen ----

/** `now`: { place, cars, lap, clock, speed, nitro, track, hint }, with the speed in km/h, what it shows at first; the page then writes what changes. `extra`: see raceParts. */
export function playingScreen(ctx, now, places = {}) {
  const { style, p, tall, unit, words } = ctx;
  const { surface } = style;
  const usual = { ...ctx.places, ...(tall ? ctx.places.tall : {}) };
  const lap = () => live('lap', now.lap, 'clock', `${words.lap} 8/8`);
  const clock = () => live('clock', now.clock, 'clock', '8:88.8');
  // Lap and clock share a plate until the game moves one of them.
  const together = surface !== 'metal' && !places.lap && !places.clock;
  const [w, h, pieces] = BARS[surface];
  const all = [
    { name: 'steering', held: 'steer', scales: tall && UPRIGHT, make: (size) => steering(surface, tall, size) },
    { name: 'buttons', held: 'act', mirrors: true, scales: tall && UPRIGHT, make: (size) => actions(words, now.nitro, tall, size) },
    { name: 'pause', first: true, make: () => iconButton('pause', 'pause', words.pause, { id: 'pause' }) },
    { name: 'place', first: true, make: () => placeOf[surface](now) },
    { name: 'lap', also: together ? 'clock' : undefined, make: () => timesOf[surface](together ? [lap(), clock()] : [lap()], tall) },
    ...(together ? [] : [{ name: 'clock', make: () => timesOf[surface]([clock()], tall) }]),
    { name: 'map', make: () => mapOf(now, style, p, unit) },
    { name: 'speed', make: () => speedOf[surface]({ dial: now.speed / 400, speed: Math.round(speedIn(words, now.speed)) }, words.speed_unit) },
    { name: 'nitro_bar', make: () => ({ kind: 'bar', id: 'bar', value: now.nitro, pieces, w, h, keep: true }) },
  ].map((part) => ({ ...part, place: usual[part.name] })).concat(now.extra ? raceParts(ctx, now.extra) : []);
  // Who races alone has no place. What hangs on it goes where it would be.
  let shown = placedAs(all, places);
  /*! [rule:unranked */
  if (now.cars === 1) shown = shown.map((part) => (part.name === 'place' ? { ...part, home: part.home ?? part.place, place: 'off' } : part));
  /*! ]rule:unranked */
  return {
    shade: surface === 'glass' ? { way: 'down', stops: [[0, 0.55], [tall ? 0.24 : 0.34, 0], [1, 0]] } : null,
    keep: { what: 'the player\'s car', ...carBox(ctx) },
    parts: [...shown, { name: 'hint', place: 'top', last: true, make: () => hintOf(now.hint, words, style, tall) }],
  };
}

function hintOf(text, words, style, tall) {
  const line = say(text ?? '', 'note', { id: 'hint', most: tall ? 250 : 350, lines: tall ? 3 : 2, sample: text || words.hint_drift, align: 'center', attr: { role: 'status' }, ink: style.surface === 'metal' ? 'goldInk' : undefined });
  return { ...col([line], { skin: 'hint', pad: [9, 14], id: 'hintBox', hide: !text }), tilt: tiltOf(style, -0.8) };
}

// ---- Words that flash up ----

/** A short word about what just happened, on its plate. `tone` is the colour of what happened. */
export const saidWord = ({ style: { surface } }, text, tone) => col(
  [say(text, 'said', { least: 0.4, tone: surface === 'glass' ? tone : undefined, tight: true, align: 'center' })],
  { skin: 'said', tone, pad: { glass: [8, 26, 12, 24], paper: [6, 26, 14, 26], metal: [8, 26, 16, 26] }[surface] },
);
/** The numbers before the start, and the word at the end. */
export const countWord = ({ style }, text) => (style.surface === 'glass' ? say(text, 'count', { least: 0.35, ink: 'bright', tight: true, align: 'center' })
  : col([say(text, 'count', { least: 0.35, scale: text.length > 3 ? 0.62 : 1, tight: true, align: 'center' })], { skin: 'said', pad: style.surface === 'paper' ? [8, 34, 18, 34] : [16, 40, 24, 40] }));
/**
 * How far from the top a word flashes up that is `w` x `h`: clear of `boxes`, what the screen shows, but never lower than
 * the car: where there is no room above the car, it goes higher up. `big`: a count.
 */
export function saidAt(boxes, w, h, ctx, big = false) {
  const from = ctx.h * (big ? 0.24 : ctx.tall ? 0.2 : 0.26);
  const least = ctx.h * CAR[ctx.tall ? 'tall' : 'wide'][1] - h;
  const box = [(ctx.w - w) / 2, from, w, h];
  const below = clearOf(boxes, box);
  if (below <= least) return below;
  const above = clearOf(boxes, box, true);
  return above >= 6 ? above : Math.max(10, least);
}
