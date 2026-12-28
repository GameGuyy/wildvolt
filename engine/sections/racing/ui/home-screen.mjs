/*! [coins:on */
// The garage of a game with rewards, arranged as the style wants it: the car with its three upgrades, the next race with
// its goal and its rival, and one large button.
import { col, placedAs, row, say, shade, tiltOf } from '../../../core/ui/parts.mjs';
import { feltPlate, homePieces, paintButton, purseOf, shopButton, smallestOn } from './home.mjs';

/** `tools` are the parts that `menuScreen` makes for every garage. */
export function homeScreen(ctx, facts, places, { chooser, carNote, map, won, best, go, settings, total, arrow }) {
  const { style, tall, words } = ctx;
  const gone = (name) => places[name]?.place === 'off';
  const coins = (more) => purseOf(ctx, facts.coins, more);
  const race = (more) => chooser('race', facts.race, facts.round > 1 ? say(words.second_round, 'small', { id: 'raceNote', align: 'center', ink: 'accentInk' }) : null, more);
  /** The buttons that open cards: the shop only when there is something in it. */
  const doors = (place, way = 'beside') => [
    { name: 'paint', place, make: () => paintButton(ctx, facts) },
    ...(facts.shop ? [{ name: 'shop', place: gone('paint') ? place : { [way]: 'paint' }, make: () => shopButton(ctx, facts) }] : []),
  ];
  /** Something to tell, `room` wide. */
  const said = (place, room) => {
    const make = facts.felt ? () => feltPlate(facts.felt) : () => col([say(facts.notice, 'note', { id: 'notice', tag: 'p', w: room - 32, lines: 4, align: 'center', attr: { role: 'status' } })], { skin: 'tag', pad: [7, 16] });
    return facts.felt || facts.notice ? [{ name: 'notice', place, make }] : [];
  };
  /** Sideways there is no room for `Car 1 of 5`, and what is told for a while takes the place of what a car still needs. */
  const noted = (more) => ((tall || facts.need) && !facts.felt && !facts.notice ? carNote(more) : null);
  const next = (node, inside, gap = 6) => col([inside('why'), node], { gap });

  const ways = {
    '[menu:sides': 0,
    sides() {
      const wide = (w) => (tall ? 332 : w);
      const { inside, apart } = homePieces(ctx, facts, places, { wide: wide(278) - 26 });
      const panel = (kids, w) => col(kids, { skin: 'panel', w: wide(w), gap: 7, pad: [9, 12, 11, 14] });
      return { shade: { way: 'down', stops: [[0, 0.62], [0.32, 0], [0.55, 0], [1, 0.4]] }, parts: placedAs([
        // Upright there is not room for both.
        ...(tall && (facts.notice || facts.felt) ? [] : [{ name: 'name', place: 'top_left', make: () => say(facts.title, 'name',
          { id: 'name', tag: 'h2', from: 'game', w: tall ? 262 : undefined, lines: tall ? 2 : 1, least: 0.6, ink: 'bright', tight: true }) }]),
        settings,
        { name: 'stars', place: { under: 'name' }, home: 'top_left', make: () => total('tag', { h: 46 }) },
        { name: 'coins', place: { beside: 'stars' }, make: () => coins({ h: 46 }) },
        ...(tall ? doors({ under: 'settings' }, 'under') : doors({ beside: 'coins' })),
        { name: 'car', place: tall ? 'bottom' : 'bottom_left', make: () => panel([chooser('car', facts.car, noted()), inside('upgrades')], 278) },
        { name: 'race', place: tall ? { under: 'car' } : 'bottom_right', make: () => panel([
          race(), row([map(tall ? 84 : 78, 44), col([won(21), best()], { gap: 2, align: 'start' })], { gap: 14, pad: [0, 6], justify: tall ? 'center' : 'start' }),
          inside('goal'), inside('rival'), ...(places.go?.place ? [inside('why')] : [next(go(), inside, 5)]),
        ], 300) },
        ...(places.go?.place ? [{ name: 'go', place: 'bottom', make: () => go({ w: 200 }) }] : []),
        ...apart(), ...said(tall ? 'top' : { over: 'car' }, tall ? 312 : 278),
      ], places) };
    },
    ']menu:sides': 0,
    '[menu:stack': 0,
    stack() {
      const w = tall ? 326 : 284;
      const { inside, apart } = homePieces(ctx, facts, places, { wide: w - 24 });
      const sheet = (kids, tilt) => ({ ...col(kids, { skin: 'panel', w, gap: tall ? 7 : 5, pad: [14, 12, 12, 12] }), tilt: tiltOf(style, tilt) });
      return { shade: shade.all(0), parts: placedAs([
        { name: 'car', place: tall ? 'bottom' : 'left', gap: 10, make: () => sheet([chooser('car', facts.car, noted()), inside('upgrades')], -1) },
        { name: 'race', place: tall ? { under: 'car' } : { over: 'go' }, gap: 8, make: () => sheet([
          race(), row([map(78, 42), col([won(23), best()], { gap: 2, align: 'start' })], { gap: 14, justify: 'center' }), inside('goal'), inside('rival'), inside('why'),
        ], tall ? 0.6 : 0.8) },
        { name: 'go', place: tall ? { under: 'race' } : 'bottom_right', make: () => ({ ...go({ h: tall ? 56 : 58, w: tall ? 230 : 210, type: 'large' }, facts.need || /\p{P}$/u.test(words.race) ? undefined : `${words.race}!`),
          tilt: tiltOf(style, tall ? -1.4 : -3) }) },
        settings, { name: 'stars', place: { beside: 'settings' }, make: () => ({ ...total('tag', { h: 46 }), tilt: tiltOf(style, 1.5) }) },
        { name: 'coins', place: tall ? { under: 'settings' } : { beside: 'stars' }, make: () => ({ ...coins({ h: 46 }), tilt: tiltOf(style, -1.5) }) },
        ...doors({ beside: 'coins' }),
        ...(tall || places.name ? [{ name: 'name', place: 'top_left', make: () => ({ ...col([say(facts.title, 'button', { id: 'name', tag: 'h2', from: 'game', lines: 2, most: 150, align: 'center', least: 0.8 })],
          { skin: 'tag', pad: [12, 14] }), tilt: tiltOf(style, -2) }) }] : []),
        ...apart(), ...said(tall ? 'top' : { over: 'car' }, tall ? 312 : 278),
      ], places) };
    },
    ']menu:stack': 0,
    '[menu:big_car': 0,
    big_car() {
      const { inside, apart } = homePieces(ctx, facts, places, { wide: tall ? 326 : 294, dial: tall ? 60 : 46 });
      const side = (press, name, label) => arrow(press, name, label, { size: 58, skin: 'icon' });
      const gap = tall ? 6 : 24;
      const large = facts.need ? words.locked : words.race;
      // Over the car, which stands to the right of the middle: on the left are the coins and what they buy.
      const head = tall ? 'top' : { beside: facts.shop ? 'shop' : gone('paint') ? 'coins' : 'paint' };
      return { shade: { way: 'down', stops: [[0, 0.62], [tall ? 0.2 : 0.3, tall ? 0.42 : 0.04], [tall ? 0.34 : 0.6, 0.02], [0.6, 0.02], [1, 0.55]] }, parts: placedAs([
        { name: 'stars', place: 'top_left', gap, make: () => total('tag', { h: 46 }) }, { ...settings, gap },
        { name: 'coins', place: { beside: 'stars' }, make: () => coins({ h: 46 }) },
        ...(places.name ? [{ name: 'name', place: tall ? 'top' : { under: 'stars' }, make: () => say(facts.title, 'note', { id: 'name', tag: 'h2', from: 'game', most: 150, lines: 2, ink: 'bright', least: 0.8 }) }] : []),
        // Sideways a notice stands there for a while.
        ...(!tall && facts.notice && !facts.felt ? [] : [{ name: 'car', place: head, home: 'top', wide: tall, make: () => col([
          say(facts.car, 'name', { id: 'carName', from: `car ${facts.car}`, tag: 'b', align: 'center', ink: 'bright', least: 0.5, w: tall ? 320 : 270, attr: { 'aria-live': 'polite' } }), { skin: 'title', h: 3, w: 150 },
            noted({ ink: facts.need ? 'goldBright' : 'bright', w: 270 }),
        ], { align: 'center', gap: 4 }) }]),
        // They hang from the top, clear of what is below.
        { name: 'back', place: { under: 'stars' }, home: 'left', make: () => side('carBack', 'back', words.car_before) },
        { name: 'next', place: { under: 'settings' }, home: 'right', make: () => side('carNext', 'next', words.next_car) },
        ...doors(tall ? { beside: 'back' } : { beside: 'coins' }),
        { name: 'race', place: tall ? 'bottom' : { beside: 'go' }, make: () => col([
          chooser('race', facts.race, row([won(14), facts.round > 1 ? say(words.second_round, 'note', { id: 'raceNote', ink: 'accentInk' }) : best({ lines: 2 })], { gap: 6, justify: 'center' })),
          inside('goal'), inside('rival'), inside('why'),
        ], { skin: 'panel', w: tall ? 326 : 300, gap: 5, pad: [9, 14, 11, 16] }) },
        { name: 'go', place: tall ? { under: 'race' } : 'bottom_right', make: () => (tall ? go({ h: 62, w: 326 })
          : col([go(large.length > 5 ? { w: large.length > 6 ? 140 : 124, h: 84, pad: 6 } : { round: true, w: 104, h: 104, pad: 19 })], { pad: [20, 0, 0, 0] })) },
        { name: 'gauges', place: tall ? { over: 'race' } : 'bottom_left', make: () => inside('upgrades') ?? { w: 1, h: 1 } },
        ...apart(), ...said(tall ? 'top' : facts.felt ? { over: 'gauges' } : head, 312),
      ], places) };
    },
    ']menu:big_car': 0,
  };
  return { ...ways[ctx.arrange](), smallest: smallestOn(ctx) };
}
/*! ]coins:on */
