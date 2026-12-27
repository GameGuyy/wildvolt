// The screens of racing: the garage, the race and the finish, as parts for the core's `placeParts`. The page fills them
// with what the player has, the kit with an example, and both draw the same.
import { button, col, icon, iconButton, pair, placedAs, row, say, shade, stars, tiltOf } from '../../../core/ui/parts.mjs';
import { blend } from '../../../core/ui/style.mjs';
import { outline } from './outline.mjs';

export const clockText = (seconds) => {
  const all = Math.max(0, Math.round(seconds * 100));
  const part = all % 6000;
  return `${Math.floor(all / 6000)}:${String(Math.floor(part / 100)).padStart(2, '0')}.${String(part % 100).padStart(2, '0')}`;
};
export const placeText = (n) => `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n] ?? 'th'}`;

const WEATHER = { clear: '', rain: ', rain', dust: ', dust', snow: ', snow' };
const TIME = { day: 'Day', dusk: 'Dusk', night: 'Night' };
const clamp1 = (v) => Math.max(0.06, Math.min(1, v));

// ---- The garage ----

/** What the garage says about the chosen car and race. `have`: { stars, won, best }, what the player has. */
export function menuFacts(game, carIndex, raceIndex, have) {
  const car = game.cars[carIndex];
  const race = game.races[raceIndex];
  const need = Math.max(0, car.stars - have.stars);
  const speeds = game.cars.map((c) => c.speed);
  const [slow, fast] = [Math.min(...speeds, 250), Math.max(...speeds, 360)];
  const track = game.tracks.find((t) => t.name === race.track);
  const look = game.looks[track.look];
  return {
    title: game.title, have: have.stars, all: game.races.length * 3, need, car: car.name, won: have.won,
    carNote: need ? `Win ${need} more star${need > 1 ? 's' : ''} to drive it` : `Car ${carIndex + 1} of ${game.cars.length}`,
    stats: [['Speed', clamp1(0.3 + 0.7 * ((car.speed - slow) / (fast - slow)))], ['Grip', clamp1(0.15 + 0.85 * car.grip)], ['Nitro', clamp1(0.15 + 0.85 * car.nitro)]],
    race: race.name, where: race.track,
    raceNote: `${track.loop && race.laps > 1 ? `${race.laps} laps` : track.loop ? '1 lap' : 'Sprint'} · ${TIME[look.time] ?? ''}${WEATHER[look.weather] ?? ''}`,
    best: have.best ? `Best ${clockText(have.best)}` : `${race.rivals} rival${race.rivals > 1 ? 's' : ''}`,
  };
}

/** `facts` from menuFacts, with `track`, the built track, and `notice`, something to tell. `places`: the game's own. */
export function menuScreen(ctx, facts, places = {}) {
  const { style, p, tall, arrange } = ctx;
  const { surface } = style;
  const arrow = (press, name, label, more = {}) => iconButton(press, name, label, { id: press, size: 46, skin: 'quiet', ...more });
  const chooser = (kind, name, note, more = {}) => row([
    arrow(`${kind}Back`, 'back', kind === 'car' ? 'Car before' : 'Race before'),
    col([say(name, 'item', { id: `${kind}Name`, align: 'center', least: 0.55, tag: 'b', attr: { 'aria-live': 'polite' }, ...more }), note], { grow: 1, gap: 0 }),
    arrow(`${kind}Next`, 'next', kind === 'car' ? 'Next car' : 'Next race'),
  ], { gap: 6 });
  const { need } = facts;
  const carNote = (more) => say(facts.carNote, 'small', { id: 'carNote', align: 'center', least: 0.8, lines: 2, ink: need ? 'goldInk' : 'dim', ...more });
  const raceNote = (more) => say([facts.where, ...facts.raceNote.split(' · ')].map((text) => text.replaceAll(' ', '\u00a0')).join(' · '), 'small', { id: 'raceNote', align: 'center', lines: 2, least: 0.9, ink: 'dim', ...more });
  const map = (w, h) => ({ kind: 'drawing', id: 'shape', w, h, shapes: (bw, bh) => (facts.track ? outline(facts.track, bw, bh, { ink: p.ink, under: surface === 'glass' ? '#06080e' : blend(p.panel, p.ink, 0.25), mark: surface === 'glass' ? p.gold : p.accent, wide: 3 * ctx.unit }).shapes : []) });
  const won = (size) => stars(facts.won, 3, size, { id: 'raceStars' });
  const best = (more) => say(facts.best, 'note', { id: 'raceBest', ...more });
  const go = (more = {}, words = need ? 'Locked' : 'Race') => button('go', words, { id: 'go', skin: 'main', off: need > 0, ...more });
  const settings = { name: 'settings', place: 'top_right', make: () => iconButton('openSettings', 'settings', 'Settings', { id: 'openSettings' }) };
  const total = (skin) => ({ ...row([stars(1, 1, 19), say(`${facts.have} / ${facts.all}`, 'button')], { gap: 5, id: 'total', skin, h: 34, pad: [0, 12], attr: { 'aria-label': `${facts.have} of ${facts.all} stars` } }) });
  const notice = facts.notice ? [{ name: 'notice', place: 'top', make: () => ({ ...say(facts.notice, 'note', { lines: 3 }), wrap: true }) }] : [];
  for (const one of notice) one.make = () => col([say(facts.notice, 'note', { id: 'notice', tag: 'p', w: tall ? 280 : 300, lines: 3, align: 'center', attr: { role: 'status' } })], { skin: 'tag', pad: [7, 16] });

  // A game's file holds only the arrangements that it uses: see onlyUsed in core/fill.mjs.
  const ways = {
    '[menu:stack': 0,
    stack() {
      const w = tall ? 320 : 298;
      const stat = ([name, value]) => row([say(name, 'note', { w: 52 }), { kind: 'bar', value, pieces: 6, grow: 1, h: 13, w: undefined }], { gap: 8 });
      const carBox = [chooser('car', facts.car, carNote()), col(facts.stats.map(stat), { gap: tall ? 4 : 3, pad: [0, 10] })];
      const raceBox = [chooser('race', facts.race, raceNote()), row([map(tall ? 84 : 78, tall ? 54 : 46), col([won(23), best()], { gap: 2, align: 'start' })], { gap: 14, justify: 'center' })];
      const apart = places.race?.place;
      const rule = { kind: 'drawing', h: 3, shapes: (bw) => [{ d: ['M', 4, 1.5, 'Q', bw / 3, 0, bw / 2, 1.8, 'Q', bw * 0.8, 3, bw - 4, 1], stroke: p.ink, width: 1.6, alpha: 0.45 }] };
      const sheet = (kids, tilt) => () => ({ ...col(kids, { skin: 'panel', w, gap: tall ? 7 : 5, pad: [14, 12, 12, 12] }), tilt: tiltOf(style, tilt) });
      return { shade: shade.all(0), parts: placedAs([
        { name: 'car', place: tall ? 'bottom' : 'left', gap: 10, make: apart ? sheet(carBox, -1) : sheet([...carBox, rule, ...raceBox], tall ? 0.6 : -1) },
        ...(apart ? [{ name: 'race', place: 'right', make: sheet(raceBox, 1) }] : []),
        { name: 'go', place: tall ? { under: 'car' } : 'bottom_right', make: () => ({ ...go({ h: tall ? 56 : 74, w: tall ? 230 : 190, type: 'name' }, need ? 'Locked' : 'Race!'), tilt: tiltOf(style, tall ? -1.4 : -3.5) }) },
        { ...settings }, { name: 'stars', place: { beside: 'settings' }, make: () => ({ ...total('tag'), h: 46, tilt: tiltOf(style, 1.5) }) },
        { name: 'name', place: tall ? 'top_left' : 'top', make: () => ({ ...col([say(facts.title, 'button', { id: 'name', tag: 'h2', lines: 2, w: tall ? 150 : 170, align: 'center', least: 0.8 })], { skin: 'tag', pad: [8, 12] }), tilt: tiltOf(style, -2) }) },
        ...notice,
      ], places) };
    },
    ']menu:stack': 0,
    '[menu:big_car': 0,
    big_car() {
      const gauge = ([name, value]) => col([{ kind: 'dial', value, w: tall ? 72 : 66, h: tall ? 72 : 66, face: true }, say(name, 'small', { align: 'center', ink: 'bright', sure: true, least: 0.9 })], { align: 'center', gap: 3 });
      const side = (press, name, label) => iconButton(press, name, label, { id: press, size: 58, skin: 'icon' });
      const raceBox = () => col([chooser('race', facts.race, raceNote()), row([map(74, 42), won(20), best()], { gap: 12, justify: 'center' })], { skin: 'panel', w: tall ? 326 : 350, gap: 2, pad: [9, 16, 9, 16] });
      return { shade: { way: 'down', stops: [[0, 0.62], [tall ? 0.2 : 0.3, tall ? 0.42 : 0.04], [tall ? 0.34 : 0.6, 0.02], [0.6, 0.02], [1, 0.55]] }, parts: placedAs([
        { name: 'stars', place: 'top_left', make: () => ({ ...total('tag'), h: 46 }) }, settings,
        { name: 'name', place: 'top', make: () => say(facts.title, 'note', { id: 'name', tag: 'h2', w: tall ? 150 : 300, lines: tall ? 2 : 1, align: 'center', ink: 'bright', least: 0.8 }) },
        { name: 'car', place: { under: 'name' }, wide: true, make: () => col([
          say(facts.car, 'name', { id: 'carName', tag: 'b', align: 'center', ink: 'bright', least: 0.5, w: tall ? 320 : 420, attr: { 'aria-live': 'polite' } }), { skin: 'title', h: 3, w: 150 }, carNote({ ink: need ? 'goldBright' : 'bright', w: 300 }),
        ], { align: 'center', gap: 4, pad: [tall ? 10 : 0, 0, 0, 0] }) },
        { name: 'back', place: 'left', make: () => side('carBack', 'back', 'Car before') },
        { name: 'next', place: 'right', make: () => side('carNext', 'next', 'Next car') },
        { name: 'race', place: tall ? 'bottom' : 'bottom_right', make: () => (tall ? raceBox() : row([raceBox()], {})) },
        { name: 'go', place: tall ? { under: 'race' } : { beside: 'gauges' }, make: () => go(tall ? { h: 62, w: 326 } : { round: true, w: 104, h: 104, pad: 14, type: 'button' }) },
        { name: 'gauges', place: tall ? { over: 'race' } : 'bottom_left', make: () => row(facts.stats.map(gauge), { gap: tall ? 18 : 9 }) },
        ...notice,
      ], places) };
    },
    ']menu:big_car': 0,
    '[menu:sides': 0,
    sides() {
      const stat = ([name, value]) => row([say(name, 'note', { w: 46 }), { kind: 'bar', value, pieces: 12, h: 9, grow: 1 }], { gap: 8 });
      const wide = (w) => (tall ? 332 : w);
      const race = () => col([
        chooser('race', facts.race, raceNote()),
        row([map(92, 52), col([won(21), best()], { gap: 3, align: 'start' })], { gap: 14, pad: [0, 6], justify: tall ? 'center' : 'start' }),
        ...(places.go?.place ? [] : [go()]),
      ], { skin: 'panel', w: wide(300), gap: 8, pad: [10, 12, 12, 14] });
      return { shade: { way: 'down', stops: [[0, 0.62], [0.32, 0], [0.55, 0], [1, 0.4]] }, parts: placedAs([
        { name: 'name', place: 'top_left', make: () => say(facts.title, 'name', { id: 'name', tag: 'h2', w: tall ? 262 : undefined, lines: tall ? 2 : 1, least: 0.6, ink: 'bright', tight: true }) },
        settings,
        { name: 'stars', place: { under: 'name' }, make: () => total('tag') },
        { name: 'car', place: tall ? 'bottom' : 'bottom_left', make: () => col([chooser('car', facts.car, carNote()), col(facts.stats.map(stat), { gap: 5, pad: [0, 6, 0, 6] })], { skin: 'panel', w: wide(278), gap: 8, pad: [10, 12, 12, 14] }) },
        { name: 'race', place: tall ? { under: 'car' } : 'bottom_right', make: race },
        ...(places.go?.place ? [{ name: 'go', place: 'bottom', make: () => go({ w: 200 }) }] : []),
        ...notice,
      ], places) };
    },
    ']menu:sides': 0,
  };
  return ways[arrange]();
}

// ---- The race ----

/** `now`: { place, cars, lap, clock, speed, nitro, track }, what it shows at first; the page then writes what changes. */
export function playingScreen(ctx, now, places = {}) {
  const { style, p, tall } = ctx;
  const { surface } = style;
  const usual = { ...ctx.places, ...(tall ? ctx.places.tall : {}) };
  const tag = (kids, more) => row(kids, { skin: 'tag', pad: [0, 16], h: 34, gap: 4, justify: 'center', ...more });
  const place = {
    '[surface:glass': 0,
    glass: () => row([say(String(now.place), 'place', { id: 'placeNo', sample: '8', ink: 'bright', tight: true }), say(`/${now.cars}`, 'item', { id: 'placeAll', sample: '/8', ink: 'bright', align2: 'end' })], { gap: 3 }),
    ']surface:glass': 0,
    '[surface:paper': 0,
    paper: () => ({ ...row([say(String(now.place), 'place', { id: 'placeNo', sample: '8', tight: true }), say(`/${now.cars}`, 'item', { id: 'placeAll', sample: '/8', align2: 'end' })], { skin: 'tag', w: 82, h: 58, justify: 'center', gap: 2, pad: [0, 6, 4, 6] }), tilt: -4 }),
    ']surface:paper': 0,
    '[surface:metal': 0,
    metal: () => tag([say(String(now.place), 'name', { id: 'placeNo', sample: '8', ink: 'accentInk' }), say(`/${now.cars}`, 'button', { id: 'placeAll', sample: '/8' })], { h: 46, pad: [0, 18] }),
    ']surface:metal': 0,
  }[surface];
  const small = (id, text, sample) => ({
    '[surface:glass': 0,
    glass: () => say(text, 'button', { id, sample, live: true, ink: 'bright', tight: true }),
    ']surface:glass': 0,
    '[surface:paper': 0,
    paper: () => ({ ...tag([say(text, 'button', { id, sample, live: true, align: 'center' })], { h: 30, pad: [0, 10] }), tilt: id === 'lap' ? 2 : -1 }),
    ']surface:paper': 0,
    '[surface:metal': 0,
    metal: () => tag([say(text, 'button', { id, sample, live: true, align: 'center' })], { h: 46, pad: [0, 16] }),
    ']surface:metal': 0,
  })[surface];
  const fill = (w, h, pieces) => ({ kind: 'bar', id: 'bar', value: now.nitro, pieces, w, h, keep: true });
  const speed = {
    '[surface:glass': 0,
    glass: () => row([say(String(now.speed), 'speed', { id: 'speedNo', sample: '888', align: 'end', ink: 'bright', tight: true }), say('km/h', 'small', { ink: 'bright', align2: 'end' })], { gap: 5 }),
    ']surface:glass': 0,
    '[surface:paper': 0,
    paper: () => ({ ...tag([say(String(now.speed), 'head', { id: 'speedNo', sample: '888', align: 'end' }), say('km/h', 'small', { align2: 'center' })], { h: 46, pad: [0, 12], gap: 5 }), tilt: 1.5 }),
    ']surface:paper': 0,
    '[surface:metal': 0,
    metal: () => ({ dir: 'over', skin: 'face', id: 'speedDial', w: 128, h: 100, kids: [
      { kind: 'dial', id: 'needle', value: now.speed / 400, w: 128, h: 100, half: true, face: true },
      { ...col([say(String(now.speed), 'head', { id: 'speedNo', sample: '888', align: 'center', tight: true }), say('km/h', 'small', { align: 'center', ink: 'dim', least: 0.85, scale: 0.9 })], { align: 'center', gap: 0 }), at: [0.5, 1], dy: -9 }] }),
    ']surface:metal': 0,
  }[surface];
  const bar = { glass: () => fill(176, 11, 14), paper: () => ({ ...row([fill(116, 15, 6)], { skin: 'tag', pad: [5, 10] }), tilt: 1.5 }), metal: () => row([fill(104, 12)], { skin: 'tag', pad: [6, 12] }) }[surface];
  const size = { glass: 92, paper: 92, metal: 92 }[surface];
  const map = () => ({ dir: 'over', w: size, h: size, skin: surface === 'glass' ? undefined : 'icon', round: surface === 'metal', tilt: tiltOf(style, 2.5), kids: [
    { kind: 'drawing', w: size - (surface === 'metal' ? 24 : 4), h: size - (surface === 'metal' ? 24 : 4), shapes: (w, h) => (now.track ? outline(now.track, w, h, { ink: surface === 'glass' ? '#ffffff' : p.ink, under: surface === 'glass' ? '#06080e' : blend(p.panel, p.ink, 0.22), mark: p.second, wide: 3 * ctx.unit }).shapes : []) },
    { kind: 'canvas', id: 'map', w: size - (surface === 'metal' ? 24 : 4), h: size - (surface === 'metal' ? 24 : 4), dots: now.dots },
  ] });
  const round = surface !== 'glass';
  const pad = (id, kids, w, h, more) => ({ dir: 'over', id, w, h, skin: 'pad', cls: 'pad', round, kids, ...more });
  const [sw, sh] = tall ? [76, 88] : surface === 'glass' ? [86, 82] : [82, 82];
  const steering = () => ({ dir: 'over', id: 'steerBox', w: sw * 2 + 8, h: round ? Math.max(sw, sh) : sh, kids: [
    { ...pad('left', [icon('left', 38)], round ? sw : sw, round ? sw : sh), at: [0, 1] }, { ...pad('right', [icon('right', 38)], sw, round ? sw : sh), at: [1, 1] },
    { dir: 'over', id: 'slide', w: sw * 2, h: 14, skin: 'pad', kids: [{ kind: 'knob', w: 46, h: 46 }], other: true, at: [0.5, 0.5] },
  ] });
  const word = (text) => say(text, 'button', { align: 'center', sure: true });
  const [big, less] = [94, 76];
  const buttons = () => {
    const drift = pad('drift', [word('Drift')], less, less, { round: true });
    const nitro = pad('nitro', [{ kind: 'ring', w: big, h: big, value: now.nitro }, word('Nitro')], big, big, { round: true });
    return tall ? { dir: 'over', w: 110, h: 172, kids: [{ ...nitro, at: [1, 0] }, { ...drift, at: [0.2, 1] }] } : { dir: 'over', w: big + less + 12, h: big + 12, kids: [{ ...drift, at: [0, 1] }, { ...nitro, at: [1, 0] }] };
  };
  const all = [
    { name: 'steering', held: 'steer', make: steering }, { name: 'buttons', held: 'act', make: buttons },
    { name: 'pause', first: true, make: () => iconButton('pause', 'pause', 'Pause', { id: 'pause' }) },
    { name: 'place', first: true, make: place }, { name: 'lap', make: small('lap', now.lap, 'Lap 8/8') }, { name: 'clock', make: small('clock', now.clock, '8:88.8') },
    { name: 'map', make: map }, { name: 'speed', make: speed }, { name: 'nitro_bar', make: bar },
  ].map((part) => ({ ...part, place: usual[part.name] }));
  return {
    shade: surface === 'glass' ? { way: 'down', stops: [[0, 0.55], [tall ? 0.24 : 0.34, 0], [1, 0]] } : null,
    parts: [
      ...placedAs(all, places),
      { name: 'hint', place: 'top', last: true, make: () => col([say(now.hint ?? '', 'note', { id: 'hint', w: tall ? 250 : 270, lines: 3, sample: now.hint || 'Hold Drift while you steer. Drifting fills your nitro.', align: 'center', attr: { role: 'status' } })], { skin: 'tag', pad: [8, 16], id: 'hintBox', hide: !now.hint }) },
    ],
  };
}

// ---- The finish ----

/** `end`: { place, seconds, stars, race, news: [text], hasNext, podium: [{ name, me }], first }. */
export function finishScreen(ctx, end) {
  const { style, p, tall, arrange } = ctx;
  const next = (more) => button('next', end.hasNext ? 'Next race' : 'First race', { skin: 'main', ...more });
  const others = [button('home', 'Garage'), button('again', 'Again')];
  const words = [
    ...end.news.map((text) => say(text, 'button', { cls: 'news', ink: 'accentInk', align: 'center', lines: 2 })),
    ...(end.stars ? [] : [say('Finish in the first three to win stars.', 'note', { cls: 'note', align: 'center', lines: 2, ink: 'dim' })]),
  ];
  const times = say(clockText(end.seconds), 'head', { cls: 'times', align: 'center' });
  const text = placeText(end.place);

  const ways = {
    '[finish:report': 0,
    report() {
      const line = (name, value) => row([say(name, 'body', { ink: 'dim' }), say(value, 'item', { least: 0.6 })], { justify: 'between', gap: 12 });
      const card = () => ({ ...col([
        row([
          { dir: 'over', w: 112, h: 112, skin: 'spot', tilt: -11, cls: 'stamp', kids: [say(text, 'place', { cls: 'spot', ink: 'accentInk', align: 'center', scale: 1.1 })] },
          col([say(end.race, 'item', { lines: 2, least: 0.7 }), stars(end.stars, 3, 34, { cls: 'pop' })], { gap: 6, align: 'start', grow: 1 }),
        ], { gap: 16 }),
        line('Your time', clockText(end.seconds)), ...words,
      ], { skin: 'card', w: tall ? 326 : 356, pad: [18, 20, 16, 20], gap: 8 }), tilt: tiltOf(style, -1.8) });
      return { shade: shade.all(0.16), parts: [
        { name: 'card', place: tall ? 'bottom' : 'left', make: card },
        { name: 'do', place: tall ? { under: 'card' } : 'right', make: () => (tall ? { ...col([next({ w: 270, h: 60 }), pair(...others)], { gap: 10, w: 270, pad: [8, 0, 0, 0] }) }
          : { ...col([{ ...next({ h: 74, w: 212, type: 'name' }), tilt: tiltOf(style, 2) }, ...others], { gap: 12, w: 212 }) }) },
      ] };
    },
    ']finish:report': 0,
    '[finish:podium': 0,
    podium() {
      const highs = tall ? [104, 78, 58] : [96, 70, 50];
      const step = (i) => {
        const one = end.podium[i];
        return col([say(one?.me ? 'You' : one?.name ?? '', 'note', { align: 'center', ink: one?.me ? 'goldBright' : 'bright', lines: 2, least: 0.8, w: tall ? 98 : 112 }),
          { dir: 'col', pad: [19, 6, 4, 6], w: tall ? 98 : 112, h: highs[i], skin: 'step', on: Boolean(one?.me), kids: [say(String(i + 1), i ? 'head' : 'name', { align: 'center' })] }], { gap: 5 });
      };
      const head = () => col([
        say(end.place > 3 ? `${text} place` : text, 'title', { cls: 'spot', ink: 'bright', align: 'center', scale: 0.9, tight: true }), { skin: 'title', w: 190, h: 3, align2: 'center' },
        row([stars(end.stars, 3, 30, { cls: 'pop' }), say(clockText(end.seconds), 'button', { cls: 'times', ink: 'bright' })], { gap: 16, justify: 'center' }),
        ...words.map((one) => ({ ...one, ink: 'bright' })),
      ], { gap: 7, align: 'center' });
      return { shade: shade.all(0.55), parts: [
        { name: 'card', place: 'top', make: head },
        { name: 'podium', place: tall ? { over: 'do' } : { under: 'card' }, gap: 10, make: () => row([step(1), step(0), step(2)], { gap: 4, align: 'end' }) },
        { name: 'do', place: 'bottom', make: () => (tall ? col([next({ h: 56 }), pair(...others)], { gap: 10, w: 320 }) : row([others[0], next({ h: 54, w: 210 }), others[1]].map((one, i) => ({ ...one, w: i === 1 ? 210 : 130 })), { gap: 12 })) },
      ] };
    },
    ']finish:podium': 0,
    '[finish:side': 0,
    side() {
      return { shade: tall ? shade.down(0, 0.8) : shade.right(0.85), parts: [
        { name: 'card', place: tall ? 'bottom' : 'right', make: () => col([
          row([{ skin: 'title', w: 8, h: 8, align2: 'fill' }, say(text, 'huge', { cls: 'spot', tight: true, scale: 1 }), col([stars(end.stars, 3, 32, { cls: 'pop' }), { ...times, align: 'start' }], { gap: 4, align: 'end', grow: 1 })], { gap: 14 }),
          say(end.race, 'item', { lines: 2, least: 0.7, ink: 'dim' }), ...words.map((one) => ({ ...one, align: 'start' })), pair(...others), next(),
        ], { skin: 'card', w: tall ? 332 : 340, gap: 10, pad: [18, 20, 20, 22] }) },
      ] };
    },
    ']finish:side': 0,
  };
  return ways[arrange]();
}
