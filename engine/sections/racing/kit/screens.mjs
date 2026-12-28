// The screens of a racing game, with an example of what a player has, over pictures of its own first race.
import { clamp } from '../../../core/maths.mjs';
import { fallingShapes, paperColours } from '../../../core/ui/confetti.mjs';
import { drawScreen, JUDGED, placeScreen, screenFindings, screenSheet, SIZES } from '../../../core/kit/screens.mjs';
import { openMiddle } from '../../../core/ui/layout.mjs';
import { moveCard, noPictureCard, testedCard, testStoppedCard, tuneCard } from '../../../core/ui/cards.mjs';
import { col, pauseScreen, settingsScreen, startScreen } from '../../../core/ui/parts.mjs';
import { written } from '../../../core/ui/texts.mjs';
import { tuned } from '../../../core/ui/tune.mjs';
import { Chase } from '../page/chase.js';
import { OWN } from '../../../core/ui/words.mjs';
import { starsFor } from '../rules/rewards.mjs';
import { rideOf } from '../rules/ride.mjs';
import { frameAt } from '../rules/track.mjs';
import { keyOf } from '../../../core/page/store.js';
import { emptyProgress } from '../page/save.js';
import { earn } from '../rules/purse.mjs';
import { goalNow } from '../ui/duel.mjs';
import { homeFacts } from '../ui/home.mjs';
import { outline } from '../ui/outline.mjs';
import { payFacts, wonScreen } from '../ui/payday.mjs';
import { shelfOf, shelfScreen } from '../ui/shelf.mjs';
import { countWord, finishScreen, lapText, menuFacts, menuScreen, playingScreen, resultText, saidWord } from '../ui/screens.mjs';
import { roadOf } from './playtest.mjs';
import { Scene } from './scene.mjs';

/** The race as it looks with one way to steer. The page makes the parts of all three, and its page.css hides the others. */
const steeredBy = (steer, screen) => (steer === 'buttons' ? screen : { ...screen, parts: screen.parts.map((part) => (part.name !== 'steering' ? part : {
  ...part, make(size) { const node = part.make(size); return { ...node, kids: node.kids.map((kid) => ({ ...kid, other: kid.id !== 'slide' || steer !== 'drag' })) }; },
})) });

/** What a player has in a game with rewards after a few races: enough for one step and not for the next. */
export function richPlayer(game) {
  const progress = emptyProgress(game);
  const keys = game.races.map(({ name }) => keyOf(name));
  for (const key of keys.slice(0, 2)) progress.races[key] = { stars: 2, best: 84 };
  const { prices } = game.rewards;
  progress.purse.coins = Math.round(prices[1] * 0.8);
  progress.purse.steps.engine = 1;
  progress.purse.goals[keys[0]] = 1;
  return { progress, keys };
}
const rewardsOf = (game, car, race) => {
  if (!game.rewards) return {};
  const { progress, keys } = richPlayer(game);
  return homeFacts(game, keys, progress, { car, race });
};

/** What a race shows more: the goal with the longest words, and the gap in the last race. */
const extraOf = (game) => {
  if (!game.rewards) return undefined;
  const all = game.races.flatMap(({ goals }) => goals).map((goal) => goalNow({ goal, at: 0, of: goal.size ?? 1 }, game.words));
  return { goal: all.sort((a, b) => b.text.length - a.text.length)[0], gap: game.rivals.find(({ main }) => main) };
};

/** The card of the paints or of the shop, with one thing picked, as [name of the screen, how it is built]. */
const shelfWith = (game, kind, picked) => {
  const { progress, keys } = richPlayer(game);
  return ['menu', (about) => shelfScreen(about, shelfOf(game, keys, progress, 0, kind, picked), game.screens.menu.places)];
};
const shelves = (game) => (game.rewards ? [...(game.rewards.shop ? ['flame.1', 'smoke.3', 'rival.3'].map((id) => shelfWith(game, 'shop', id)) : []),
  ...['', `${keyOf(game.races.at(-1).name)}.1`].map((id) => shelfWith(game, 'paint', id))] : []);

/** The finish as the page would show it, with what the race pays in a game with rewards. */
const endOf = (game, about, end, race = 0, car = 0) => {
  let pay;
  if (game.rewards) {
    const { progress, keys } = richPlayer(game);
    const had = progress.purse.coins;
    const paid = earn(progress.purse, game, keys[race], { stars: end.stars, drifts: 3, perfects: 1, met: end.stars > 0, round: 1 });
    pay = payFacts(game, keys, progress, { car, race, round: 1, stars: end.stars, paid, had, ahead: end.place < 2 });
    pay.coins = progress.purse.coins;
  }
  return finishScreen(about, { ...end, result: resultText(game.words, game.races[race], end.value), race: game.races[race].name, pay }, game.screens.finish.places);
};

/**
 * The start, the garage, the race, the pause, the finish and the settings, as the page would build them. `longest`: with
 * the longest names. `have`: what the player has.
 */
export function buildersOf(game, longest, have = { stars: Math.min(7, game.races.length * 3), won: 2, best: 0 }) {
  const { words } = game;
  const { track } = roadOf(game, game.races[0]);
  const cars = game.races[0].rivals + 1;
  const dots = ({ paint, w, h, about }) => {
    const { at } = outline(track, w, h, { wide: 3 * about.unit });
    [0.16, 0.13, 0.1].forEach((part, i) => {
      const [x, y] = at(...[0, 2].map((k) => track.pos[Math.floor(track.count * part) * 3 + k]));
      const r = (i ? 3.2 : 4.8) * about.unit;
      paint([{ d: ['M', x - r, y, 'Q', x - r, y - r, x, y - r, 'Q', x + r, y - r, x + r, y, 'Q', x + r, y + r, x, y + r, 'Q', x - r, y + r, x - r, y, 'Z'], fill: i ? (about.style.surface === 'glass' ? '#ff5a4d' : about.p.ink) : about.p.accent }]);
    });
  };
  // The garage with the longest names, because those must fit too.
  const longestOf = (all) => all.reduce((best, { name }, i) => (name.length > all[best].name.length ? i : best), 0);
  const [car, race] = longest ? [longestOf(game.cars), longestOf(game.races)] : [Math.max(0, game.cars.findIndex(({ name }) => name === game.startCar)), 0];
  const rival = game.cars.at(-1).name;
  return {
    start: (about) => startScreen(about, { title: game.title }),
    menu: (about) => menuScreen(about, { ...menuFacts(game, car, race, have), track: roadOf(game, game.races[race]).track, ...rewardsOf(game, car, race) }, game.screens.menu.places),
    playing: (about) => steeredBy(game.controls.steer, playingScreen(about, {
      place: 2, cars, lap: lapText(words, 1, game.races[0].laps), clock: '0:41.7',
      speed: Math.round(game.cars[0].speed * 0.94), nitro: 0.62, track, dots, hint: words.hint_drift, extra: extraOf(game),
    }, game.screens.playing.places)),
    pause: (about) => pauseScreen(about, { home: words.garage }),
    finish: (about) => endOf(game, about, longest
      ? { place: 5, value: 108.95, stars: 0, news: [words.new_best], hasNext: true, podium: [...[1, 2, 3].map((place) => ({ place, name: game.cars[car].name })), { place: 5, me: true }] }
      : { place: 1, value: 78.95, stars: 3, news: [words.new_best], hasNext: true, podium: [{ me: true, place: 1 }, { name: rival, place: 2 }, { place: 3, name: game.cars[Math.min(1, game.cars.length - 1)].name }] }, race, car),
    settings: (about) => settingsScreen(about, { rows: [
      { key: 'sound', text: words.sound, on: game.sound.volume > 0 }, { key: 'music', text: words.music, on: game.music.volume > 0 },
      { key: 'vibration', text: words.vibration, on: true }, { key: 'calm', text: words.less_movement, on: false },
    ] }),
  };
}

/**
 * What else a player may read, as [name of the screen, how it is built][]: the smaller cards, words that flash up,
 * hints, and what the garage and the finish say in other cases.
 */
export function wordScreens(game) {
  const { words } = game;
  const line = 'WVR-1-0-7-0-abcdef';
  const card = (build, told) => ['card', (about) => build(about, { ...told, line, home: words.garage })];
  const facts = { ...menuFacts(game, 0, 0, { stars: 0, won: 0, best: 0 }), track: null, ...rewardsOf(game, 0, 0) };
  const menu = (more) => ['menu', (about) => menuScreen(about, { ...facts, ...more }, game.screens.menu.places)];
  const hint = (key) => ['playing', (about) => playingScreen(about, { place: 1, cars: 6, lap: words.sprint, clock: '0:41.7', speed: 288, nitro: 0.5, track: null, dots: () => {}, hint: words[key] }, game.screens.playing.places)];
  const flash = (build, text) => ['flash', (about) => ({ shade: null, parts: [{ name: 'said', place: 'middle', make: () => build(about, text, '#7dff8a') }] })];
  const tune = (name, notice) => ['tune', (about) => tuneCard(about, { notice, rows: [['size', 'button_size', 1, 3], ['see', 'button_see_through', 2, 5], ['left', 'left_handed', 0, 2],
    ['steer', 'steering', 0, 3, name], ['turn', 'sensitivity', 2, 5], ['distance', 'camera_distance', 2, 5], ['shake', 'shaking', 2, 5], ['accent', 'colour', 0, 7]]
    .map(([key, text, at, all, one]) => ({ key, text: words[text], at, all, less: true, more: true, name: one && words[one] })) })];
  const air = (time, weather) => `${words[time]}, ${words[weather]}`;
  return [
    ...['by_buttons', 'by_drag', 'by_tilt'].map((name) => tune(name)), tune('by_buttons', words.no_tilt),
    ...['moved', 'wrong_line', 'move_how', 'copy_by_hand', 'copied'].map((key) => card(moveCard, { told: words[key] })),
    card(testStoppedCard), card(testedCard, { good: true }), card(testedCard, { good: false }), card(testedCard, { told: words.copy_by_hand }), card(noPictureCard),
    menu({ notice: words.no_tilt, need: 1, carNote: written(words.need_star, { n: 1 }), raceNote: `${written(words.laps, { n: 3 })} · ${air('day', 'rain')}`, best: words.one_rival }),
    menu({ notice: words.not_kept, need: 12, carNote: written(words.need_stars, { n: 12 }), raceNote: `${words.one_lap} · ${air('dusk', 'dust')}`, best: written(words.rivals, { n: 5 }) }),
    menu({ raceNote: `${words.sprint} · ${air('night', 'snow')}`, best: written(words.best, { time: '1:18.95' }) }),
    ...['hint_buttons', 'hint_drag', 'hint_tilt', 'hint_nitro', 'hint_again', 'testing', 'no_tilt'].map(hint),
    ...['perfect', 'near_miss', 'crash', 'knockout', 'knocked_out', 'last_lap', 'trick'].map((key) => flash(saidWord, words[key])),
    ...['spin', 'roll', 'flip', 'trick'].flatMap((key) => ['double', 'triple'].map((times) => flash(saidWord, `${words[times]} ${words[key]}!`))),
    ...['go', 'win', 'finish'].map((key) => flash(countWord, words[key])),
    ...(game.rewards ? ['passed_you', 'you_passed'].map((key) => flash(saidWord, written(words[key], { rival: game.rivals.find(({ main }) => main).name }))) : []),
    ...[1, 2, 3, 4].map((place) => ['finish', (about) => endOf(game, about, { place, value: 80, stars: starsFor(place), news: [written(words.new_car, { car: game.cars[0].name })], podium: [{ place, me: true }], hasNext: place > 1 })]),
    ...shelves(game),
    ...(game.rewards ? game.cars.slice(1).map(({ name }) => ['finish', (about) => wonScreen(about, name, game.screens.finish.places)]) : []),
  ];
}

const glowOf = (game) => game.looks[game.tracks.find(({ name }) => name === game.races[0].track).look].glow;
const placed = (game, screens, size) => screens.map(([name, build]) => placeScreen(game, name, build, size, glowOf(game)));

/** Blocks without a name, of which a game has one. */
const PLAIN_BLOCKS = ['style', ...OWN];

/** The line of the game that a finding is about, in words. `key` is as in screenFindings. */
function lineOf(key, find, title) {
  const [type, name, part] = key.split(' ');
  const rest = key.slice(type.length + 1);
  const { file, line } = PLAIN_BLOCKS.includes(type) ? find.at(type, '', name) : type === 'screen' ? find.at('screen', name, part) : find.at(type, type === 'game' ? title : rest);
  if (file) return `${JSON.stringify(file)} line ${line}`;
  return PLAIN_BLOCKS.includes(type) ? `add a line "${name}: ..." to a ${type} block` : `add a block: screen ${name} { ... }`;
}

/** What is wrong with the screens, and what is only told: { findings, notes }, both { level, text }[], each with the line to change. `find` is from makeFinder. */
export function judgeScreens(game, find) {
  const seen = new Map();
  const all = [...[false, true].map((longest) => Object.entries(buildersOf(game, longest))), wordScreens(game)];
  for (const screens of all) {
    for (const size of JUDGED) {
      for (const screen of placed(game, screens, size)) {
        for (const { part, key, text, note, once } of screenFindings(screen)) {
          const same = once ?? `${screen.name} ${part} ${text.replace(/ when (the|a small) phone is held \w+/, '')}`;
          if (!seen.has(same)) seen.set(same, { level: note ? 'NOTE' : 'WARN', text: `Screen ${screen.name}: ${text} -> ${lineOf(key, find, game.title)}` });
        }
      }
    }
  }
  const told = [...seen.values()];
  return { findings: told.filter(({ level }) => level === 'WARN'), notes: told.filter(({ level }) => level === 'NOTE') };
}

/** The eye behind a car, where the page's camera settles, also for a phone held upright. */
function follow({ car, pos, forward, up, right, speed }, tall, feel) {
  const camera = new Chase();
  camera.feel = { ...feel, shake: 0 };
  const view = { pos, travel: forward, road: { forward, up, right }, box: rideOf(car) };
  camera.jump(view);
  for (let i = 0; i < 40; i++) camera.follow(view, { speed: clamp(speed / 80, 0, 1), nitro: 0, slide: 0, air: false, sweep: 0, crashed: false }, 0.1, tall, false);
  return camera;
}

/** What the game shows behind its screens: the car in the garage and in a race, for a size of screen. `fine`: how many points it is drawn with, against that size. */
function behind(game, scene, track, middle, kind, [w, h], fine) {
  const half = [Math.round(w * fine), Math.round(h * fine)];
  const car = game.cars.find(({ name }) => name === game.startCar) ?? game.cars[0];
  const spot = (s, x) => { const { pos, forward, up, right } = frameAt(track, s, x); return { car, pos: [...pos], forward: [...forward], up: [...up], right: [...right], height: 0, speed: 72, steer: 0 }; };
  const tall = h > w;
  if (kind === 'race') {
    const s = track.length * 0.1;
    const rivals = [[14, 2.4], [30, -2.2]].map(([ahead, x], i) => ({ ...spot(s + ahead, x), car: game.cars[(i + 1) % game.cars.length] }));
    const me = spot(s, 0);
    return { width: half[0], height: half[1], bytes: scene.picture(...half, follow(me, tall, tuned(game).feel), [me, ...rivals]) };
  }
  const me = spot(Math.min(34, track.length / 4), 0);
  const camera = new Chase();
  const seen = { pos: me.pos, baseForward: me.forward, baseUp: me.up, box: rideOf(car) };
  if (kind === 'end') {
    camera.circle(seen, 2.9, tall ? 9 : 7.2, 1.9, tall ? 0.6 : 0.46, 10, tall ? -0.6 : 0.4, tall ? 0 : 1 - middle[0] * 2);
    return { width: half[0], height: half[1], bytes: scene.picture(...half, camera, [me]) };
  }
  const [x, y] = middle;
  camera.circle(seen, 2.5, tall ? 7 : 7.4, tall ? 2 : 1.35, tall ? 0.86 : 0.36, 10, (tall ? 3.4 : 2.4) * (y - 0.5) - 0.15, clamp(1 - x * 2, -1, 1));
  return { width: half[0], height: half[1], bytes: scene.picture(...half, camera, [me]) };
}

/** The air that rushes past at speed, as the page has it: `much` 1 is the usual game. */
function rushing(much, w, h) {
  const part = (i, by) => (i * by) % 1;
  return Array.from({ length: Math.round(34 * much) }, (_, i) => {
    const angle = part(i, 0.618034) * Math.PI * 2;
    const [from, long] = [0.5 + part(i, 0.37) * 0.45, 0.1 + part(i, 0.73) * 0.16];
    const at = (far) => [w / 2 + (Math.cos(angle) * far * w) / 1.6, h * 0.45 + (Math.sin(angle) * far * h) / 1.6];
    return { d: ['M', ...at(from), 'L', ...at(from + long)], stroke: '#ffffff', width: 1.6, alpha: Math.min(0.5, 0.2 * much) };
  });
}

/** What only a picture of a moment shows: the word after a win. */
const momentsOf = (game) => ({ win: (about) => ({ shade: null, parts: [{ name: 'said', place: 'top', make: () => col([countWord(about, game.words.win)], { pad: [about.h * 0.2, 0, 0, 0] }) }] }) });

/** The screens for one way to hold the phone, side by side: { png, about, whole }. Less fine with little time, and without any only the first. */
function drawScreens(game, size, until) {
  const left = until - Date.now();
  const fine = left > 5000 ? 0.8 : left > 1500 ? 0.4 : 0.25;
  const { def, track } = roadOf(game, game.races[0]);
  const scene = new Scene(game, def, track);
  const [w, h] = SIZES[size];
  const pictures = {};
  const all = placed(game, Object.entries({ ...buildersOf(game, false), ...momentsOf(game) }), SIZES[size]);
  const { feel } = tuned(game);
  const drawn = [];
  for (const screen of all) {
    if (drawn.length && Date.now() > until) break;
    const kind = { playing: 'race', pause: 'race', finish: 'end', win: 'end' }[screen.name] ?? 'garage';
    const key = kind !== 'garage' ? kind : screen.name === 'settings' ? 'menu' : screen.name;
    pictures[key] ??= behind(game, scene, track, openMiddle(screen.placed.taken, w, h, kind === 'end' ? 0.5 : 0), kind, [w, h], fine);
    const between = kind === 'end' ? fallingShapes(feel.confetti, paperColours(screen.about.p), w, h) : kind === 'race' ? rushing(feel.speed_lines, w, h) : [];
    drawn.push({ name: screen.name, ...drawScreen(screen, pictures[key], size === 'wide' ? 0.95 : 0.7, between) });
  }
  const whole = drawn.length === all.length;
  const names = drawn.map(({ name }) => name);
  const said = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  return { png: screenSheet(drawn, size === 'wide' ? 2 : 8), whole, about: `${said} with the phone held ${size === 'wide' ? 'sideways' : 'upright'}, in the game's own letters${whole ? '' : '; no time for more'}` };
}

/** The pictures of the screens, as `play` wants them. */
export const screenPictures = (game) => Object.keys(SIZES).map((size) => ({ name: `screens-${size}`, key: [size, game], draw: (until) => drawScreens(game, size, until) }));
