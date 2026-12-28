/*! [coins:on */
// What the garage of a game with rewards has more than others: coins, three upgrades, the goal and the rival of the next
// race, and the ways to paint and shop. The page and the kit both take it from here; ui/screens.mjs says where it goes.
import { bow, circle, poly } from '../../../core/ui/lines.mjs';
import { SCALE, scaled, TOGETHER } from '../../../core/ui/layout.mjs';
import { button, col, icon, row, say } from '../../../core/ui/parts.mjs';
import { blend } from '../../../core/ui/style.mjs';
import { written } from '../../../core/ui/texts.mjs';
import { castFor, saysOf } from '../rules/cast.mjs';
import { gainOf, nextStep, secondOpen } from '../rules/next.mjs';
import { paintsOf } from '../rules/purse.mjs';
import { LINES, MOST_STEPS } from '../rules/rewards.mjs';
import { shopOf } from '../rules/shop.mjs';
import { goalSays } from '../rules/watch.mjs';
import { gainText, nextText } from './reward-texts.mjs';

// ---- What there is to say ----

/** The goal of a race: { text, met, paint }, the paint that it wins. */
export function goalOf(game, keys, { purse }, race, round) {
  const goal = game.races[race].goals[round - 1];
  return {
    text: goalSays(goal, game.words), met: Boolean((purse.goals[keys[race]] ?? 0) & round),
    paint: game.paints.find((paint) => paint.race === race && paint.round === round),
  };
}

/** The rival of a race: { name, tag, colour, says }, or null in a race alone. `moment` as for saysOf. */
export function rivalOf(game, { purse }, race, round, moment = 'says') {
  const rival = game.rivals[castFor(game, race, round)[0]];
  if (!rival) return null;
  return { name: rival.name, tag: rival.tag, colour: rival.colour, says: saysOf(game, rival, moment, purse.duel) };
}

/**
 * What the three buttons say: { line, name, label, way, n, plus, price, short }. `name` is that of the step to buy, `label` and `way`
 * say what it is and from where to where it goes, and `short` is how many coins are missing. The last step leaves only a name.
 */
export const stepsOf = (game, { purse }, car) => LINES.map((line) => {
  const { words } = game;
  const n = purse.steps[line];
  const name = written(words.step_of, { what: words[line], n: Math.min(MOST_STEPS, n + 1) });
  const gain = gainOf(game, game.cars[car], purse.steps, line);
  if (!gain) return { line, name, label: name, n };
  const { now, then } = gainText(words, gain.now[0], gain.then[0]);
  return { line, name, label: words[line], way: n ? [n, '>', n + 1].join(TOGETHER) : '', n, plus: `+${Math.round(then - now)} ${words.speed_unit}`, price: gain.price, short: Math.max(0, gain.price - purse.coins) };
});

/** All of it, for `menuScreen`. `keys` are those of the races, in order. */
export function homeFacts(game, keys, progress, { car, race, round = 1 }) {
  const { purse } = progress;
  // Why this race is the next one; what to buy is seen on the buttons.
  const next = nextStep(game, keys, { ...progress, purse: { ...purse, coins: -1 } });
  const goods = shopOf(game, keys, progress);
  return {
    coins: purse.coins, steps: stepsOf(game, progress, car), goal: goalOf(game, keys, progress, race, round), rival: rivalOf(game, progress, race, round), round: secondOpen(keys, progress) ? round : 0,
    why: next.index === race && next.round === round && !['next', 'again'].includes(next.why) ? nextText(game.words, next, game) : '',
    paint: colourOf(game, keys, purse, car), shop: Object.keys(progress.races).length > 0 && goods.some(({ owned }) => !owned), sale: goods.some(({ open, owned, price }) => open && !owned && price <= purse.coins),
  };
}

/** The colour that the car has now. */
const colourOf = (game, keys, purse, car) => {
  const paint = paintsOf(purse, game, keys).find(({ id }) => id === purse.paint);
  return paint?.finish ? { finish: paint.finish, colour: game.cars[car].paint } : { colour: paint?.colour ?? game.cars[car].paint };
};

// ---- What it looks like ----

/** A coin: gold with a bright edge. */
const coinShapes = (w) => {
  const [c, r] = [w / 2, w / 2 - w * 0.04];
  return [
    { d: circle(c, c, r), fill: '#a86400' }, { d: circle(c, c - w * 0.03, r * 0.93), fill: { from: [0, 0], to: [w, w], stops: [[0, '#ffe98f'], [0.5, '#ffc21f'], [1, '#e39400']] } },
    { d: circle(c, c - w * 0.03, r * 0.62), stroke: '#a86400', width: w * 0.07, alpha: 0.75 }, { d: bow(c, c - w * 0.03, r * 0.8, 3.4, 4.7), stroke: '#ffffff', width: w * 0.08, alpha: 0.9 },
  ];
};
export const coin = (size) => ({ kind: 'drawing', w: size, h: size, shapes: coinShapes });

/** A spot of a paint. Matt has no light on it, chrome has a sky. */
export const paintSpot = ({ colour, finish }, size, edge) => ({ kind: 'drawing', w: size, h: size, shapes: (w) => {
  const d = circle(w / 2, w / 2, w * 0.44);
  const steel = { from: [0, 0], to: [0, w], stops: [[0, '#f4fbff'], [0.48, '#8fa3b5'], [0.52, '#39434e'], [1, '#d5dde4']] };
  return [{ d, fill: finish === 'chrome' ? steel : colour ?? '#6b7079' }, ...(finish ? [] : [{ d: bow(w / 2, w / 2, w * 0.29, 3.4, 4.7), stroke: '#ffffff', width: w * 0.09, alpha: 0.75 }]), { d, stroke: edge, width: w * 0.06, alpha: 0.8 }];
} });

/** A drop of paint, for the button that opens the paints. */
const DROP = ['M', 0.5, 0.03, 'Q', 0.86, 0.44, 0.86, 0.62, 'Q', 0.86, 0.97, 0.5, 0.97, 'Q', 0.14, 0.97, 0.14, 0.62, 'Q', 0.14, 0.44, 0.5, 0.03, 'Z'];
const dropOf = (paint, size, edge) => {
  const spot = paintSpot(paint, size, edge);
  const drop = (w) => DROP.map((v) => (typeof v === 'number' ? v * w : v));
  return { ...spot, shapes: (w) => spot.shapes(w).map((one, i, all) => ({ ...one, d: one.d === all[0].d ? drop(w) : bow(w * 0.5, w * 0.62, w * 0.22, 3.4, 4.7) })) };
};

/** No text of these screens is smaller, in points: a little less on a small phone. */
export const smallestOn = ({ unit }) => (unit < 1 ? 13 : 14);

/** The smallest text. On metal `small` is in capitals, and these are sentences. */
export const tiny = (text, more) => say(text, 'note', { scale: 0.93, least: 0.9, ...more });

const FLAG = [['M', 6, 21, 'L', 6, 4], poly([[6, 4], [19, 4], [15.5, 8.5], [19, 13], [6, 13]])];
const TICK = [['M', 4, 13, 'L', 10, 19, 'L', 21, 5]];
const CROSS = [['M', 5, 5, 'L', 19, 19], ['M', 19, 5, 'L', 5, 19]];
const BAG = [poly([[4.5, 8.5], [19.5, 8.5], [18, 20.5], [6, 20.5]]), ['M', 8.5, 11, 'Q', 8.5, 3, 12, 3, 'Q', 15.5, 3, 15.5, 11]];
/** A small drawing in lines, in the ink of its panel. */
const sign = (lines, size, ink) => ({ kind: 'drawing', w: size, h: size, shapes: (w) => lines.map((d) => ({ d: d.map((v) => (typeof v === 'number' ? (v * w) / 24 : v)), stroke: ink, width: w * 0.11 })) });

/** How many coins there are. The tag has room for `full` of them. */
export const purseOf = ({ words }, coins, more, full = coins) => ({ ...row([coin(20), say(String(coins), 'button', { id: 'coinCount', sample: '0'.repeat(String(full).length) })],
  { gap: 6, id: 'coins', skin: 'tag', h: 34, pad: [0, 12], attr: { 'aria-label': `${words.coins}: ${coins}` }, ...more }) });

/** The mark before a goal: a flag, a tick when it is met or `ready`, a cross when it is `lost`. */
export const goalMark = (p, state) => (state === 'lost' ? sign(CROSS, 14, p.ink) : sign(state ? TICK : FLAG, 16, state ? p.accentInk : p.ink));

/** The goal of the race, with a spot of the paint that it wins. */
export const goalLine = ({ p }, { text, met, paint }, more) => row([
  goalMark(p, met), say(text, 'note', { lines: 2, least: 0.8, grow: 1, ...more }), ...(paint ? [paintSpot(paint, 16, p.ink)] : []),
], { gap: 7 });

/** Across a wide phone the car stands in the widest gap at half height: how far from the left, 0 to 1. `taken` are the boxes of the parts. */
export function gapOf(taken, wide, high) {
  let [end, best, at] = [0, 0, 0.5];
  const rows = taken.filter(([, y, , h]) => y < high * 0.52 && y + h > high * 0.4).sort((a, b) => a[0] - b[0]);
  for (const [x, , w] of [...rows, [wide, 0, 0]]) {
    if (x - end > best) { best = x - end; at = (x + end) / 2 / wide; }
    end = Math.max(end, x + w);
  }
  return at;
}

/** A line in the colour of a rival. */
export const rivalMark = (p, colour) => ({ kind: 'drawing', w: 5, h: 5, align2: 'fill', shapes: (w, h) => [{ d: poly([[0, 0], [w, 0], [w, h], [0, h]]), fill: colour, stroke: p.edge, width: 1 }] });

/** The rival of the race and what that one says. */
export const rivalLine = ({ p }, { name, tag, colour, says }) => row([
  rivalMark(p, colour),
  col([row([say(name, 'note', { ink: 'accentInk', from: `rival ${name}`, least: 0.8, id: 'rivalName' }), tiny(tag, { ink: 'dim', grow: 1, short: true })], { gap: 6 }), tiny(says, { lines: 2, id: 'rivalSays' })], { gap: 1, grow: 1 }),
], { gap: 8 });

const why = (ctx, text) => tiny(text, { id: 'why', align: 'center', lines: 2, ink: 'accentInk' });

/** What a step costs: on a bright plate when it can be bought, else with what is missing. */
function priceOf({ words, style }, { price, short }, coins, dial) {
  if (price === undefined) return tiny(words.owned, { align: 'center', ink: 'dim' });
  if (!short) return row([coin(15), say(String(price), 'button', { least: 0.7 })], { skin: 'main', h: { glass: 25, paper: 33, metal: 29 }[style.surface], gap: 5, pad: [0, 10], justify: 'center' });
  const both = [row([coin(12), tiny(String(price))], { gap: 4 }), ...(coins ? [tiny(written(words.to_go, { n: short }), { ink: 'dim' })] : [])];
  // The screws of a metal plate leave less room below.
  return col(dial ? both.reverse() : both, { gap: 0, align: 'center' });
}

/** One upgrade as a button, `w` wide: its name, how good the car is in it, what the next step brings and its price. */
function tile(ctx, step, value, coins, w, dial) {
  const { line, label, way, plus = '' } = step;
  const how = Math.min(1, value * 0.8 + step.n * 0.067);
  const gauge = dial ? { kind: 'dial', value: how, w: dial, h: dial, face: true, id: `how-${line}` } : { kind: 'bar', value: how, pieces: 8, h: 8, w: w - (way ? 53 : 18), keep: true, id: `how-${line}` };
  const kids = [...(dial ? [gauge] : []), say(dial && way ? `${label} ${way}` : label, 'note', { align: 'center', lines: 2, least: 0.85 }),
    ...(dial ? [] : [way ? row([say(way, 'note'), gauge], { gap: 5, justify: 'center' }) : gauge]), tiny(plus, { align: 'center' }),
    col([priceOf(ctx, step, coins, dial)], { justify: 'center', align: 'center', h: 33 })];
  return button(`step:${line}`, kids, { id: `step-${line}`, dir: 'col', gap: 2, w, h: undefined, pad: [7, dial ? 2 : 4, 6, dial ? 2 : 4], ...(dial ? { skin: 'panel' } : {}) });
}

const LOOK = [['engine', 0], ['tyres', 1], ['nitro', 2]];
/** The three upgrades side by side, in a room of `w`. `dial`: with round dials of that size. */
export const upgrades = (ctx, { steps, stats, coins }, w, dial) => ({ ...row(LOOK.map(([, i]) => tile(ctx, steps[i], stats[i][1], coins, (w - 12) / 3, dial)), { gap: 6, align: 'fill' }) });

/** A button for the paints with the colour of the car, and one for the shop, with a mark when something can be bought. */
export const paintButton = ({ p, words }, { paint }) => ({ dir: 'over', tag: 'button', press: 'paints', id: 'paints', skin: 'icon', touch: true, w: 46, h: 46, kids: [dropOf(paint, 27, p.ink)], attr: { 'aria-label': words.paint } });
export const shopButton = ({ p, words }, { sale }) => ({ dir: 'over', tag: 'button', press: 'shop', id: 'shop', skin: 'icon', touch: true, w: 46, h: 46,
  kids: [sign(BAG, 26, p.ink), ...(sale ? [{ ...coin(15), at: [0.92, 0.08] }] : [])], attr: { 'aria-label': words.shop } });

/** How many places the numbers of a change need. */
export const placesOf = ({ now, then }) => (Number.isInteger(now) && Number.isInteger(then) ? 0 : 2);
/** What a step changed: numbers from before and now, near the button. `felt`: { name, rows: [{ name, now, then }] }. */
export const feltPlate = ({ name, rows }) => col(rows.map((one, i) => {
  const [now, then] = [one.now, one.then].map((value) => value.toFixed(placesOf(one)));
  return row([tiny(one.name, { ink: 'dim', grow: 1 }), say(now, 'note'), icon('next', 12), say(then, 'button', { id: `felt${i}`, ink: 'accentInk' })], { gap: 6 });
}), { id: 'felt', skin: 'tag', gap: 0, pad: [5, 16], attr: { role: 'status', 'aria-label': name } });

/**
 * The new pieces of a screen. Each stands inside another part until the author gives it a place of its own: `inside(name)` is
 * the piece there, or null, and `apart()` those that stand alone. `pieces`: { name: make }.
 */
export function pieces(places, make) {
  const own = (name) => places[name]?.place;
  return {
    inside: (name) => (own(name) || !make[name] ? null : scaled(make[name](), SCALE[places[name]?.size ?? 'M'])),
    apart: () => Object.keys(make).filter((name) => own(name) && make[name]()).map((name) => ({
      name, place: 'top', make: () => { const node = make[name](); return node.skin ? node : { ...col([{ ...node, w: node.w ?? (node.text === undefined ? 250 : undefined) }], { skin: 'panel', pad: [10, 14] }) }; },
    })),
  };
}

/** The pieces of the garage. `w` is the room of its two panels: [for the upgrades, for the race]. */
export function homePieces(ctx, facts, places, { wide, dial }) {
  return pieces(places, {
    upgrades: () => upgrades(ctx, facts, wide, dial),
    goal: () => goalLine(ctx, facts.goal),
    ...(facts.rival ? { rival: () => rivalLine(ctx, facts.rival) } : {}),
    ...(facts.why ? { why: () => why(ctx, facts.why) } : {}),
  });
}

/*! ]coins:on */
