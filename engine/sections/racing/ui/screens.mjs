// The screens of racing: the garage here, the race and the finish in files of their own, as parts for the core's
// `placeParts`. The page fills them with what the player has, the kit with an example, and both draw the same.
import { button, col, iconButton, placedAs, row, say, shade, stars, tiltOf } from '../../../core/ui/parts.mjs';
import { blend } from '../../../core/ui/style.mjs';
import { written } from '../../../core/ui/texts.mjs';
import { homeScreen } from './home-screen.mjs';
import { outline } from './outline.mjs';
import { clockText, placeText, resultText } from './text.mjs';

export { finishScreen } from './finish.mjs';
export { countWord, lapText, playingScreen, saidAt, saidWord, secondsOn } from './playing.mjs';
export { clockText, placeText, resultText };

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
  const { words } = game;
  const laps = !track.loop ? words.sprint : race.laps > 1 ? written(words.laps, { n: race.laps }) : words.one_lap;
  return {
    title: game.title, have: have.stars, all: game.races.length * 3, need, car: car.name, won: have.won,
    carNote: need ? written(need > 1 ? words.need_stars : words.need_star, { n: need }) : written(words.car_of, { n: carIndex + 1, all: game.cars.length }),
    stats: [[words.speed, clamp1(0.3 + 0.7 * ((car.speed - slow) / (fast - slow)))], [words.grip, clamp1(0.15 + 0.85 * car.grip)], [words.nitro, clamp1(0.15 + 0.85 * car.nitro)]],
    race: race.name, where: race.track,
    raceNote: `${laps} · ${words[look.time]}${look.weather === 'clear' ? '' : `, ${words[look.weather]}`}`,
    best: have.best ? written(words.best, { time: resultText(words, race, have.best).text }) : race.rivals === 1 ? words.one_rival : race.rivals ? written(words.rivals, { n: race.rivals }) : '',
  };
}

/** `facts` from menuFacts, with `track`, the built track, and `notice`, something to tell. `places`: the game's own. */
export function menuScreen(ctx, facts, places = {}) {
  const { style, p, tall, arrange, words } = ctx;
  const { surface } = style;
  const arrow = (press, name, label, more = {}) => iconButton(press, name, label, { id: press, size: 46, skin: 'quiet', ...more });
  const chooser = (kind, name, note, more = {}) => row([
    arrow(`${kind}Back`, 'back', words[`${kind}_before`]),
    col([say(name, 'item', { id: `${kind}Name`, from: `${kind} ${name}`, align: 'center', least: 0.55, tag: 'b', attr: { 'aria-live': 'polite' }, ...more }), note], { grow: 1, gap: 0 }),
    arrow(`${kind}Next`, 'next', words[`next_${kind}`]),
  ], { gap: 6 });
  const { need } = facts;
  /** Room for the names of the three gauges: as much as the longest needs. */
  const nameWidth = (least) => Math.max(least, ...facts.stats.map(([name]) => name.length * 8));
  const carNote = (more) => say(facts.carNote, 'small', { id: 'carNote', align: 'center', least: 0.8, lines: facts.steps ? 3 : 2, ink: need ? 'goldInk' : 'dim', ...more });
  const about = [facts.where, ...facts.raceNote.split(' · ')].map((text) => text.replaceAll(' ', '\u00a0')).join(' · ');
  const raceNote = (more) => say(about, 'small', { id: 'raceNote', from: `race ${facts.race}`, align: 'center', lines: about.length > 40 ? 3 : 2, least: 0.9, ink: 'dim', ...more });
  const map = (w, h) => ({ kind: 'drawing', id: 'shape', w, h, shapes: (bw, bh) => (facts.track ? outline(facts.track, bw, bh, { ink: p.ink, under: surface === 'glass' ? '#06080e' : blend(p.panel, p.ink, 0.25), mark: surface === 'glass' ? p.gold : p.accent, wide: 3 * ctx.unit }).shapes : []) });
  const won = (size) => stars(words, facts.won, 3, size, { id: 'raceStars' });
  const best = (more) => say(facts.best, 'note', { id: 'raceBest', ...more });
  const go = (more = {}, text = need ? words.locked : words.race) => button('go', text, { id: 'go', skin: 'main', off: need > 0, ...more });
  const settings = { name: 'settings', place: 'top_right', make: () => iconButton('openSettings', 'settings', words.settings, { id: 'openSettings' }) };
  const total = (skin, more) => ({ ...row([stars(words, 1, 1, 19), say(`${facts.have} / ${facts.all}`, 'button')],
    { gap: 5, id: 'total', skin, h: 34, pad: [0, 12], attr: { 'aria-label': written(words.stars_of, { n: facts.have, all: facts.all }) }, ...more }) });
  const told = () => col([say(facts.notice, 'note', { id: 'notice', tag: 'p', w: tall ? 280 : 300, lines: 3, align: 'center', attr: { role: 'status' } })], { skin: 'tag', pad: [7, 16] });
  const notice = facts.notice ? [{ name: 'notice', place: 'top', make: told }] : [];
  if (facts.steps) return homeScreen(ctx, facts, places, { arrow, chooser, carNote, map, won, best, go, settings, total });

  // A game's file holds only the arrangements that it uses: see onlyUsed in core/fill.mjs.
  const ways = {
    '[coins:off': 0,
    '[menu:stack': 0,
    stack() {
      const w = tall ? 320 : 298;
      const stat = ([name, value]) => row([say(name, 'note', { w: nameWidth(52) }), { kind: 'bar', value, pieces: 6, grow: 1, h: 13, w: undefined }], { gap: 8 });
      const carBox = [chooser('car', facts.car, carNote()), col(facts.stats.map(stat), { gap: tall ? 4 : 3, pad: [0, 10] })];
      const raceBox = [chooser('race', facts.race, raceNote()), row([map(tall ? 84 : 78, tall ? 54 : 46), col([won(23), best()], { gap: 2, align: 'start' })], { gap: 14, justify: 'center' })];
      const apart = places.race?.place;
      const rule = { kind: 'drawing', h: 3, shapes: (bw) => [{ d: ['M', 4, 1.5, 'Q', bw / 3, 0, bw / 2, 1.8, 'Q', bw * 0.8, 3, bw - 4, 1], stroke: p.ink, width: 1.6, alpha: 0.45 }] };
      const sheet = (kids, tilt) => () => ({ ...col(kids, { skin: 'panel', w, gap: tall ? 7 : 5, pad: [14, 12, 12, 12] }), tilt: tiltOf(style, tilt) });
      return { shade: shade.all(0), parts: placedAs([
        { name: 'car', place: tall ? 'bottom' : 'left', gap: 10, make: apart ? sheet(carBox, -1) : sheet([...carBox, rule, ...raceBox], tall ? 0.6 : -1) },
        ...(apart ? [{ name: 'race', place: 'right', make: sheet(raceBox, 1) }] : []),
        { name: 'go', place: tall ? { under: 'car' } : 'bottom_right', make: () => ({ ...go({ h: tall ? 56 : 74, w: tall ? 230 : 190, type: 'large' }, need ? words.locked : /\p{P}$/u.test(words.race) ? words.race : `${words.race}!`), tilt: tiltOf(style, tall ? -1.4 : -3.5) }) },
        { ...settings }, { name: 'stars', place: { beside: 'settings' }, make: () => ({ ...total('tag'), h: 46, tilt: tiltOf(style, 1.5) }) },
        { name: 'name', place: tall ? 'top_left' : { beside: 'stars' }, make: () => ({ ...col([say(facts.title, 'button', { id: 'name', tag: 'h2', from: 'game', lines: 2, most: 150, align: 'center', least: 0.8 })], { skin: 'tag', pad: [12, 14] }), tilt: tiltOf(style, -2) }) },
        ...notice.map((one) => ({ ...one, place: tall ? 'top' : { over: 'go' } })),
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
        { name: 'name', place: tall ? 'top' : { beside: 'stars' }, make: () => row([say(facts.title, 'note', { id: 'name', tag: 'h2', from: 'game', most: tall ? 150 : 120, lines: 2, align: tall ? 'center' : 'start', ink: 'bright', least: 0.8 })], { h: tall ? undefined : 46 }) },
        { name: 'car', place: tall ? { under: 'name' } : 'top', wide: tall, make: () => col([
          say(facts.car, 'name', { id: 'carName', from: `car ${facts.car}`, tag: 'b', align: 'center', ink: 'bright', least: 0.5, w: tall ? 320 : 290, attr: { 'aria-live': 'polite' } }), { skin: 'title', h: 3, w: 150 }, carNote({ ink: need ? 'goldBright' : 'bright', w: 290 }),
        ], { align: 'center', gap: 4, pad: [tall ? 10 : 0, 0, 0, 0] }) },
        { name: 'back', place: 'left', make: () => side('carBack', 'back', words.car_before) },
        { name: 'next', place: 'right', make: () => side('carNext', 'next', words.next_car) },
        { name: 'race', place: tall ? 'bottom' : { beside: 'go' }, make: raceBox },
        { name: 'go', place: tall ? { under: 'race' } : 'bottom_right', make: () => go(tall ? { h: 62, w: 326 } : (need ? words.locked : words.race).length > 6 ? { w: 140, h: 84, pad: 6 } : { round: true, w: 108, h: 108, pad: need || words.race.length > 5 ? 12 : 19 }) },
        { name: 'gauges', place: tall ? { over: 'race' } : 'bottom_left', make: () => row(facts.stats.map(gauge), { gap: tall ? 18 : 9, pad: [0, 0, tall ? 8 : 0, 0] }) },
        ...notice,
      ], places) };
    },
    ']menu:big_car': 0,
    '[menu:sides': 0,
    sides() {
      const stat = ([name, value]) => row([say(name, 'note', { w: nameWidth(46) }), { kind: 'bar', value, pieces: 12, h: 9, grow: 1 }], { gap: 8 });
      const wide = (w) => (tall ? 332 : w);
      const race = () => col([
        chooser('race', facts.race, raceNote()),
        row([map(92, 52), col([won(21), best()], { gap: 3, align: 'start' })], { gap: 14, pad: [0, 6], justify: tall ? 'center' : 'start' }),
        ...(places.go?.place ? [] : [go()]),
      ], { skin: 'panel', w: wide(300), gap: 8, pad: [10, 12, 12, 14] });
      return { shade: { way: 'down', stops: [[0, 0.62], [0.32, 0], [0.55, 0], [1, 0.4]] }, parts: placedAs([
        { name: 'name', place: 'top_left', make: () => say(facts.title, 'name', { id: 'name', tag: 'h2', from: 'game', w: tall ? 262 : undefined, lines: tall ? 2 : 1, least: 0.6, ink: 'bright', tight: true }) },
        settings,
        { name: 'stars', place: { under: 'name' }, make: () => total('tag') },
        { name: 'car', place: tall ? 'bottom' : 'bottom_left', make: () => col([chooser('car', facts.car, carNote()), col(facts.stats.map(stat), { gap: 5, pad: [0, 6, 0, 6] })], { skin: 'panel', w: wide(278), gap: 8, pad: [10, 12, 12, 14] }) },
        { name: 'race', place: tall ? { under: 'car' } : 'bottom_right', make: race },
        ...(places.go?.place ? [{ name: 'go', place: 'bottom', make: () => go({ w: 200 }) }] : []),
        ...notice,
      ], places) };
    },
    ']menu:sides': 0,
    ']coins:off': 0,
  };
  return ways[arrange]();
}
