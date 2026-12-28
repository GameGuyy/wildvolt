/*! [coins:on */
// The screen after a race in a game with rewards. It builds up: the place, the stars, the goal, what each thing paid, and
// last one large button that says what helps now. The page and the kit both take it from here.
import { button, col, pair, placedAs, row, say, shade, tiltOf } from '../../../core/ui/parts.mjs';
import { written } from '../../../core/ui/texts.mjs';
import { nextStep } from '../rules/next.mjs';
import { shopOf } from '../rules/shop.mjs';
import { coin, goalLine, goalOf, pieces, purseOf, rivalLine, rivalOf, smallestOn, stepsOf, tiny } from './home.mjs';
import { saidWord } from './playing.mjs';
import { nextText } from './reward-texts.mjs';

/** Seconds after which the name of a won car lands, when the light has passed over it. */
export const LANDS = 1.3;

/** Seconds: the goal after the last star, the pay after the goal, each pay after the one before, and the buttons after all. */
const PACE = { goal: 0.15, pay: 0.35, each: 0.3 };
/** When everything comes, for so many stars and lines of pay. The stars are those of BUILD in finish.mjs. */
export function paceOf(stars, lines) {
  const goal = 0.4 + stars * 0.25 + PACE.goal;
  const pay = goal + PACE.pay;
  return { goal, pay, each: PACE.each, last: pay + (lines + 0.5) * PACE.each };
}

/** The large button, { press, text, why }, and the others, [press, text] each: at most three in all. */
export function leadOf(game, keys, progress, { car, race, round, stars }) {
  const { words } = game;
  const { purse } = progress;
  const steps = stepsOf(game, progress, car);
  const { do: what, line } = nextStep(game, keys, progress);
  const on = nextStep(game, keys, { ...progress, purse: { ...purse, coins: -1 } });
  const again = ['again', words.again];
  // Never a button to the next race that leads to this one.
  const next = on.index === race && on.round === round ? null : ['next', words.next_race];
  // Coins go into the steps first.
  const [near] = steps.filter(({ price }) => price).sort((a, b) => a.short - b.short);
  const sale = !near && shopOf(game, keys, progress).some(({ open, owned, price }) => open && !owned && price <= purse.coins);
  const home = sale ? ['shop', words.shop] : ['home', words.garage];
  if (what === 'buy') {
    const { name, plus, price } = steps.find((one) => one.line === line);
    return { main: { press: `step:${line}`, text: written(words.then_buy, { what: name, n: price }), why: plus }, others: [home, (stars && next) || again] };
  }
  const to = on.why === 'next' ? game.races[on.index].name : nextText(words, on, game);
  if (stars) return { main: { press: (next ?? again)[0], text: (next ?? again)[1], why: to }, others: next ? [home, again] : [home] };
  return { main: { press: 'again', text: words.again, why: near ? written(words.then_save, { what: near.name, n: near.short }) : '' }, others: next ? [home, next] : [home] };
}

/**
 * All of it, for `finishScreen`. `paid` is what `earn` gave, `had` the coins before, and `ahead` whether the player beat the
 * rival of the race; that one is taken before `noteDuel`, or given as `rival`. `ranked` as in the result of a race.
 */
export function payFacts(game, keys, progress, { car, race, round, stars, paid, had, ahead, ranked = true, rival = rivalOf(game, progress, race, round, ahead ? 'says_lost' : 'says_won') }) {
  const { words } = game;
  let first = words.pay_place;
  /*! [rule:unranked */
  if (!ranked) first = words.coins;
  /*! ]rule:unranked */
  return {
    coins: had, rival, goal: goalOf(game, keys, progress, race, round), ...leadOf(game, keys, progress, { car, race, round, stars }),
    rows: [[first, paid.place], [words.pay_skill, paid.skill], [words.pay_goal, paid.goal]].filter(([, n]) => n),
  };
}

/** `tools` are the parts that finish.mjs makes for every game; `still`: all of it is there at once. */
export function payScreen(ctx, end, places, { place, stamp, won, times, none, steps }) {
  const { style, tall, words, p } = ctx;
  const { pay } = end;
  const { still, main, rows } = pay;
  // The large button of street has its arrows on the right.
  const align = style.surface === 'glass' ? 'start' : 'center';
  const pace = paceOf(end.stars, rows.length);
  const late = (node, after) => (still ? node : { ...node, cls: `${node.cls ?? ''} late`.trim(), after });
  const last = still ? 0 : pace.last;
  const { inside, apart } = pieces(places, {
    goal: () => late({ ...goalLine(ctx, pay.goal), id: 'goalSaid' }, pace.goal),
    pay: () => row(rows.map(([name, n], i) => late({ ...col([tiny(name, { ink: 'dim', align: 'center' }), row([coin(15), say(`+${n}`, 'button')], { gap: 4, justify: 'center' })], { gap: 0, grow: 1 }), id: `pay${i}` },
      pace.pay + i * pace.each)), { gap: 6 }),
    ...(pay.rival ? { rival: () => rivalLine(ctx, pay.rival) } : {}),
  });
  const news = pay.told ?? end.news[0] ?? (end.stars ? '' : none);
  const told = () => (news ? say(news, 'note', { id: 'told', cls: 'news', align: 'center', lines: 2, ink: end.stars || pay.told ? 'accentInk' : 'dim' }) : null);
  const lead = (more) => button(main.press, [col([say(main.text, main.text.length > 25 ? 'body' : 'main', { least: 0.5, lines: main.text.length > 25 ? 2 : 1, most: align === 'start' ? 204 : undefined }),
    main.why ? tiny(main.why, { id: 'why' }) : null], { gap: 1, align })], { skin: 'main', h: style.surface === 'paper' ? 68 : 62, justify: align, ...more });
  const others = pay.others.map(([press, text]) => button(press, text));
  const full = still ? pay.coins : rows.reduce((sum, [, n]) => sum + n, pay.coins);
  const purse = { name: 'coins', place: ctx.arrange === 'side' && !tall ? 'top_left' : 'top_right', make: () => purseOf(ctx, pay.coins, { h: 40 }, full) };
  const alone = (where, pad = 9) => ({ name: 'rival', place: where, make: () => { const node = inside('rival'); return node && { ...col([node], { skin: 'panel', w: 262, pad: [pad, 12] }), tilt: tiltOf(style, 1) }; } });
  const parts = (dark, list) => ({ shade: dark, parts: placedAs([purse, ...list.filter(({ name }) => name !== 'rival' || (pay.rival && !places.rival?.place)), ...apart()], places) });

  const ways = {
    '[finish:side': 0,
    side: () => parts(tall ? shade.down(0, 0.8) : shade.right(0.85), [
      ...(tall ? [] : [alone('bottom_left')]),
      { name: 'card', place: tall ? 'bottom' : 'right', make: () => col([
        row([{ skin: 'title', w: 8, h: 8, align2: 'fill' }, place('huge', { scale: 0.86 }), col([won(30), times('time', { scale: 1.33, align: 'start' })], { gap: 4, align: 'end', grow: 1 })], { gap: 14 }),
        told(), inside('goal'), inside('pay'), tall ? inside('rival') : null, late(pair(...others), last), late(lead(), last),
      ], { skin: 'card', w: tall ? 332 : 340, gap: 7, pad: [10, 20, 14, 22] }) },
    ]),
    ']finish:side': 0,
    '[finish:report': 0,
    report: () => parts(shade.all(0.16), [
      { name: 'card', place: tall ? 'bottom' : 'left', make: () => ({ ...col([
        row([stamp(108),
          col([say(end.race, 'item', { from: `race ${end.race}`, lines: 2, least: 0.7 }), won(34), times('time', { align: 'start' })], { gap: 5, align: 'start', grow: 1 })], { gap: 16 }),
        told(), inside('goal'), inside('pay'), inside('rival'),
      ], { skin: 'card', w: tall ? 326 : 356, pad: [16, 18, 14, 18], gap: 8 }), tilt: tiltOf(style, tall ? -1 : -1.8) }) },
      { name: 'do', place: tall ? { under: 'card' } : 'right', after: last, make: () => (tall ? col([lead({ w: 290 }), pair(...others)], { gap: 10, w: 290, pad: [6, 0, 0, 0] })
        : col([{ ...lead({ h: 78, w: 226 }), tilt: tiltOf(style, 2) }, ...others], { gap: 12, w: 226 })) },
    ]),
    ']finish:report': 0,
    '[finish:podium': 0,
    podium: () => parts(tall ? { way: 'down', stops: [[0, 0.72], [0.3, 0.1], [0.55, 0.1], [1, 0.8]] } : shade.left(0.86), [
      { name: 'card', place: 'top_left', make: () => col([
        row([place('place', { ink: 'bright' }), col([won(26, { open: true }), times('button', { ink: 'bright', align: 'start' })], { gap: 4, align: 'start' })], { gap: 16 }),
        col([told(), inside('goal'), inside('pay')], { skin: 'panel', w: 300, gap: 4, pad: [7, 18, 8, 18] }),
      ], { gap: 8, align: 'start' }) },
      { name: 'podium', place: tall ? { over: 'do' } : 'bottom_left', gap: 10, make: steps }, alone({ under: 'card' }, 5),
      { name: 'do', place: tall ? 'bottom' : 'bottom_right', after: last, make: () => (tall ? col([lead({ w: 326 }), pair(...others)], { gap: 10, w: 326 })
        : col([lead({ w: 300 }), pair(...others)], { gap: 9, w: 300 })) },
    ]),
    ']finish:podium': 0,
  };
  return { ...ways[ctx.arrange](), smallest: smallestOn(ctx) };
}

/** A car was won: its name lands under it. The page makes the dark round the car, and the light that passes over it. */
export function wonScreen(ctx, name, places) {
  const plate = saidWord(ctx, name, ctx.p.accent);
  Object.assign(plate.kids[0], { id: 'prize', least: 0.4 });
  // The words say `New car: {car}`: what is beside the name stands over it.
  const over = ctx.words.new_car.replace('{car}', '').replace(/^[\s:]+|[\s:]+$/g, '');
  if (over) plate.kids.unshift(say(over, 'button', { align: 'center', least: 0.7 }));
  return { shade: null, parts: placedAs([{ name: 'new_car', place: 'bottom', gap: 10, make: () => ({ ...plate, align: 'center', cls: 'stamp', after: LANDS }) }], places) };
}
/*! ]coins:on */
