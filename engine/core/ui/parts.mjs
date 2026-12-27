// What screens are made of, and the screens that every game has: the start, the pause, the settings and other cards.
// A section adds its own in the same way. Each screen is a list of parts for `placeParts`; nothing here touches the page.
import { written } from './texts.mjs';

/** A text of a kind that style.mjs names. */
export const say = (text, type = 'body', more = {}) => ({ text, type, ...more });
export const row = (kids, more = {}) => ({ dir: 'row', align: 'center', gap: 8, kids, ...more });
export const col = (kids, more = {}) => ({ dir: 'col', gap: 8, kids, ...more });
export const icon = (name, size = 24) => ({ kind: 'icon', name, w: size, h: size });
export const stars = (words, won, all = 3, size = 20, more = {}) => ({ kind: 'stars', won, all, size, w: (size * 1.12) * all, h: size, attr: { role: 'img', 'aria-label': written(words.stars_of, { n: won, all }) }, ...more });
/** A button. `press` is the name of what it does, as the page knows it; `what` is its text or what is on it. */
export function button(press, what, { skin = 'quiet', type = skin === 'main' ? 'main' : 'button', w, h = skin === 'main' ? 52 : 46, pad = [0, what.length > 8 && what.length < 15 ? 8 : 14], ...more } = {}) {
  // A long word of the game's own goes on two lines before it gets small.
  const kids = typeof what === 'string' ? [say(what, type, { least: 0.6, ...(what.length > 14 ? { lines: 2, align: 'center' } : {}) })] : what;
  return { dir: 'row', tag: 'button', press, skin, touch: true, justify: 'center', align: 'center', gap: 7, w, h, pad, kids, cls: skin === 'main' ? 'main' : '', ...more };
}
export const iconButton = (press, name, label, { size = 46, skin = 'icon', ...more } = {}) => ({
  dir: 'over', tag: 'button', press, skin, touch: true, w: size, h: size, kids: [icon(name, size * 0.54)], attr: { 'aria-label': label }, ...more,
});

/** Where the author of a game wants the parts, over where the style has them. `given` is { part: { place, size } }. */
export const placedAs = (parts, given = {}) => parts.map((part) => {
  const own = given[part.name];
  return own ? { ...part, home: part.place, place: own.place ?? part.place, size: own.size ?? part.size, asked: true, wants: own.size } : part;
});

/** A darkening of the game behind a screen: { way, stops: [[where, how much], ...] }, from the top or from the left. */
export const shade = {
  all: (much) => ({ way: 'down', stops: [[0, much], [1, much]] }),
  down: (from, to) => ({ way: 'down', stops: [[0, from], [0.35, from], [1, to]] }),
  right: (much) => ({ way: 'right', stops: [[0.3, 0], [1, much]] }),
  left: (much) => ({ way: 'right', stops: [[0, much], [0.7, 0]] }),
};

export const tiltOf = (style, much) => (style.surface === 'paper' ? much : 0);

// ---- The start ----

/** `ready`: loaded, and waiting for a touch. */
export function startScreen({ style, words: { touch, getting_ready: getting }, tall, h, unit, arrange = 'poster' }, { title, ready = true }) {
  const long = title.length > 18;
  const name = (more) => say(title, 'title', { tag: 'h1', from: 'game', lines: tall || long ? 4 : 2, tight: true, scale: long ? 0.62 : 1, least: 0.4, ...more });
  const wait = { kind: 'bar', id: 'progress', w: 220, h: 7, value: 0.6, cls: 'load', hide: ready, attr: { role: 'progressbar', 'aria-label': getting, 'aria-valuemin': 0, 'aria-valuemax': 100 } };
  const go = (node) => ({ ...node, hide: !ready });
  // A game's file holds only the arrangements that it uses: see onlyUsed in core/fill.mjs.
  const ways = {
    '[start:badge': 0,
    badge() {
      return { shade: { way: 'down', stops: [[0, 0.55], [0.45, 0.05], [0.7, 0.1], [1, 0.6]] }, parts: [
        { name: 'title', place: 'top', make: () => col([name({ w: tall ? 320 : 620, align: 'center', ink: 'bright' }), { skin: 'title', w: tall ? 210 : 380, h: 3, align2: 'center' }], { align: 'center', gap: 12, pad: [tall ? 70 : 22, 0, 0, 0] }) },
        { name: 'start', place: 'bottom', make: () => ({ dir: 'over', kids: [wait, go(button('start', [say(touch, 'main', { lines: 3, align: 'center', w: touch.length > 14 ? 88 : 72, least: 0.5 })], { id: 'start', skin: 'main', round: true, w: 112, h: 112, pad: 10 }))], pad: [0, 0, tall ? 70 : 4, 0] }) },
      ] };
    },
    ']start:badge': 0,
    '[start:sign': 0,
    sign() {
      return { shade: shade.all(0.12), parts: [
        { name: 'title', place: 'top', make: () => col([{ ...col([name({ w: tall ? 270 : 430, align: 'center' })], { skin: 'panel', pad: tall ? [20, 24, 18, 24] : [12, 24, 10, 24], align: 'center' }), tilt: tiltOf(style, -2.5) }], { pad: [tall ? 60 : 4, 0, 0, 0] }) },
        { name: 'start', place: 'bottom', make: () => ({ dir: 'over', pad: [0, 0, tall ? 70 : 14, 0], kids: [wait, go({ ...button('start', touch, { id: 'start', skin: 'main', h: 58, pad: [0, 28] }), tilt: tiltOf(style, 1.6) })] }) },
      ] };
    },
    ']start:sign': 0,
    '[start:poster': 0,
    poster() {
      const room = Math.min(420, (h / unit) * 0.6);
      return { shade: shade.down(0.05, 0.74), parts: [
        { name: 'title', place: tall ? 'bottom' : 'bottom_left', make: () => row([{ skin: 'title', w: 8, h: 8, align2: 'fill' }, name({ w: tall ? 306 : 560, scale: (long ? 0.7 : 1.3) * (room > 200 ? 1 : 0.9) })], { gap: 14, align: 'center' }) },
        { name: 'start', place: { under: 'title' }, make: () => ({ dir: 'over', pad: [8, 0, tall ? 40 : 10, 0], kids: [{ ...wait, at: [0, 0.5] }, go({ ...button('start', touch, { id: 'start', skin: 'main', h: 52, w: 320 }), at: [0, 0.5] })] }) },
      ] };
    },
    ']start:poster': 0,
  };
  return ways[arrange]();
}

// ---- Cards ----

/** One card with a heading, what it says and its buttons, in the way that the style shows cards. */
export function cardScreen({ style, tall }, { head, body = [], buttons = [], wide = false, at = 'middle', dark = 0.5 }) {
  return { shade: shade.all(dark), parts: [
    { name: 'card', place: at, fixed: true, make: () => ({
      ...col([say(head, 'head', { tag: 'h2', lines: 2 }), ...(body.length ? [col(body, { gap: 6, scroll: true })] : []), ...buttons], { skin: 'card', w: tall ? 326 : wide ? 590 : 400, pad: [16, 20, 18, 20], gap: 10 }), tilt: tiltOf(style, -0.7),
    }) },
  ] };
}
export const note = (text, more = {}) => say(text, 'note', { tag: 'p', cls: 'note', lines: 4, ink: 'dim', attr: { role: 'status' }, ...more });
export const field = (more) => ({ kind: 'field', h: 58, ...more });
export const pair = (...buttons) => row(buttons.map((one) => ({ ...one, grow: 1 })), { gap: 8, align: 'fill' });

export function pauseScreen({ style, words, tall, arrange }, { home }) {
  const [on, again, leave] = [['resume', words.go_on, 'play'], ['again', words.start_again, 'again'], ['home', home, 'home']];
  const head = say(words.paused, 'name', { tag: 'h2' });
  const list = (more = {}) => col([button(on[0], on[1], { skin: 'main' }), button(again[0], again[1]), button(leave[0], leave[1])], { gap: 9, ...more });
  const ways = {
    '[pause:band': 0,
    band() {
      // Three large round or square buttons side by side, with their words under them.
      const large = ([press, text, sign], main) => ({ ...col([{ dir: 'over', skin: main ? 'main' : 'quiet', round: true, w: main ? 104 : 80, h: main ? 104 : 80, kids: [icon(sign, main ? 44 : 32)] }, say(text, 'button', { align: 'center', sure: true })], { align: 'center', gap: 7 }), tag: 'button', press, cls: main ? 'main' : '', touch: true, bare: true });
      return { shade: shade.all(0.66), parts: [
        { name: 'card', place: 'middle', fixed: true, make: () => col([{ ...head, ink: 'bright', align: 'center' }, row([large(again), large(on, true), large(leave)], { gap: 34, align: 'end' })], { align: 'center', gap: 20 }) },
      ] };
    },
    ']pause:band': 0,
    '[pause:side': 0,
    side() {
      return { shade: shade.left(0.85), parts: [
        { name: 'card', place: 'left', fixed: true, make: () => col([row([{ skin: 'title', w: 6, h: 6, align2: 'fill' }, head], { gap: 10, align: 'center' }), list({ w: 268 })], { skin: 'card', gap: 18, pad: [22, 22, 22, 22] }) },
      ] };
    },
    ']pause:side': 0,
  };
  // Upright there is only room for a card.
  if (!tall && ways[arrange]) return ways[arrange]();
  return { shade: shade.all(0.45), parts: [
    { name: 'card', place: 'middle', fixed: true, make: () => ({ ...col([{ ...head, align: 'center' }, list({ w: 270 })], { skin: 'card', gap: 14, pad: [22, 24, 24, 24] }), tilt: tiltOf(style, 1.4) }) },
  ] };
}

/** `rows`: { key, text, on } for a switch, or { key, text, value, names } to choose one of several. */
export function settingsScreen({ style, words, tall }, { rows, unkept = '' }) {
  const line = (kids) => row(kids, { h: 50, gap: 10, line: true });
  const choice = ({ key, text, value, names }) => {
    const long = tall && [text, ...Object.values(names)].join('').length > 32;
    const one = ([way, name]) => button(`choose:${key}:${way}`, name, { skin: 'quiet', on: way === value, h: 44, pad: [0, long ? 5 : 11], grow: long ? 1 : undefined, attr: { role: 'radio', 'aria-checked': String(way === value), 'data-way': way } });
    const all = row(Object.entries(names).map(one), { gap: 4, cls: 'pick', attr: { role: 'radiogroup', 'aria-label': text } });
    return long ? col([say(text), all], { gap: 2 }) : line([say(text, 'body', { grow: 1 }), all]);
  };
  const one = (each) => (each.names
    ? choice(each)
    : line([say(each.text, 'body', { grow: 1 }), { kind: 'switch', tag: 'button', press: `turn:${each.key}`, on: each.on, w: 56, h: 30, touch: true, attr: { role: 'switch', 'aria-label': each.text, 'aria-checked': String(each.on) } }]));
  const switches = rows.filter(({ names }) => !names).map(one);
  const half = Math.ceil(switches.length / 2);
  const more = [button('move', words.move_progress), button('test', words.test_phone)];
  const done = button('close', words.done, { skin: 'main', h: 50 });
  return cardScreen({ style, tall }, { head: words.settings, wide: true, buttons: tall ? [pair(...more), done] : [pair(...more, done)], body: [
    ...(tall ? switches : [row([col(switches.slice(0, half), { gap: 0, grow: 1 }), col(switches.slice(half), { gap: 0, grow: 1 })], { gap: 34, align: 'start' })]),
    ...rows.filter(({ names }) => names).map(one),
    note(unkept, { hide: !unkept }),
  ] });
}
