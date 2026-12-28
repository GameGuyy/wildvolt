/*! [coins:on */
// The two cards of the garage with things for the car: the paints, and the shop. Everything lies side by side as small
// pictures; the car behind the card wears what was touched, and one line says what it is and what it takes.
import { circle } from '../../../core/ui/lines.mjs';
import { button, col, row, say, placedAs, tiltOf } from '../../../core/ui/parts.mjs';
import { written } from '../../../core/ui/texts.mjs';
import { paintsOf, RIVAL_PAINT } from '../rules/purse.mjs';
import { shopOf } from '../rules/shop.mjs';
import { goalSays } from '../rules/watch.mjs';
import { coin, paintSpot, purseOf, smallestOn, tiny } from './home.mjs';

/**
 * What lies on a card: { kind, coins, picked, items, now }. An item has { id, kind, name, note, colour, finish, has, worn,
 * price, can }: `has` it is the player's, `can` it can be bought now. `now` is the one that was `picked`.
 */
export function shelfOf(game, keys, progress, car, kind, picked) {
  const { words } = game;
  const { purse } = progress;
  const goods = shopOf(game, keys, progress);
  const paints = paintsOf(purse, game, keys);
  const rival = goods.find(({ id }) => id === RIVAL_PAINT);
  const toBeat = () => written(words.shop_rival, { rival: rival.name, n: rival.of - rival.at });
  const owned = (item) => ({ ...item, note: item.has ? words.owned : item.note });
  const items = (kind === 'paint' ? [{ id: '', name: game.cars[car].name, colour: game.cars[car].paint, won: true }, ...paints].map(({ race, round, won, ...paint }) => ({
    ...paint, kind, has: won, worn: purse.paint === paint.id,
    note: race === undefined ? rival && toBeat() : `${game.races[race].name}: ${goalSays(game.races[race].goals[round - 1], words)}`,
  })) : goods.map((good) => {
    const { id, race, price, open } = good;
    const n = Number(id.split('.')[1]);
    const short = price - purse.coins;
    const worn = purse[good.kind] === n || purse.paint === id;
    const closed = id === RIVAL_PAINT ? toBeat : () => `${game.races[race].name}: ${words.shop_paint}`;
    return {
      ...good, has: good.owned, worn, can: open && !good.owned && short <= 0,
      name: words[good.kind] && race === undefined ? `${words[good.kind]} ${n}` : paints.find((paint) => paint.id === id).name,
      note: !open ? closed() : short > 0 ? written(words.to_go, { n: short }) : '',
    };
  })).map(owned);
  const first = kind === 'paint' ? items.find(({ worn }) => worn) : items.find(({ has, can }) => !has && can) ?? items.find(({ has }) => !has);
  const now = items.find(({ id }) => id === picked) ?? first ?? items[0];
  return { kind, coins: purse.coins, items, now, picked: now.id };
}

const SMOKE = [[0.34, 0.6, 0.25], [0.64, 0.62, 0.23], [0.5, 0.38, 0.25]];
/** A flame, a cloud or a spot of paint. */
function pictureOf({ kind, colour, finish }, size, edge) {
  if (kind === 'flame') {
    const drop = (w, k) => [0.5, 0.06, 0.86, 0.5, 0.8, 0.68, 0.74, 0.95, 0.5, 0.95, 0.26, 0.95, 0.2, 0.68, 0.14, 0.5].map((v, i) => w * (i % 2 ? 0.95 - (0.95 - v) * k : 0.5 + (v - 0.5) * k));
    const path = ([x, y, a, b, c, d, e, f, g, h, i, j, k, l, m, n]) => ['M', x, y, 'Q', a, b, c, d, 'Q', e, f, g, h, 'Q', i, j, k, l, 'Q', m, n, x, y, 'Z'];
    return { kind: 'drawing', w: size, h: size, shapes: (w) => [{ d: path(drop(w, 1)), fill: colour }, { d: path(drop(w, 0.5)), fill: '#ffffff', alpha: 0.85 }, { d: path(drop(w, 1)), stroke: edge, width: w * 0.05, alpha: 0.8 }] };
  }
  if (kind === 'smoke') return { kind: 'drawing', w: size, h: size, shapes: (w) => [...SMOKE.map(([x, y, r]) => ({ d: circle(x * w, y * w, r * w), stroke: edge, width: w * 0.08 })),
    ...SMOKE.map(([x, y, r]) => ({ d: circle(x * w, y * w, r * w), fill: colour }))] };
  return paintSpot({ colour, finish }, size, edge);
}

/** `places` are those of the garage. */
export function shelfScreen(ctx, { kind, coins, items, now }, places) {
  const { p, words, tall, style } = ctx;
  const { has, can, price, note } = now;
  const thing = (item) => { const picture = pictureOf(item, 32, p.ink); return {
    dir: 'over', tag: 'button', press: `pick:${item.id}`, id: `pick-${item.id}`, touch: true, w: 46, h: 46, attr: { 'aria-label': item.name, 'aria-pressed': String(item === now) },
    kids: [
      // What is not to be had yet is pale; a ring is round the one that the car wears now.
      item.has || item.can ? picture : { ...picture, shapes: (w) => picture.shapes(w).map((one) => ({ ...one, alpha: (one.alpha ?? 1) * 0.4 })) },
      ...(item === now ? [{ kind: 'drawing', w: 46, h: 46, shapes: (w) => [{ d: circle(w / 2, w / 2, w * 0.46), stroke: p.accentInk, width: w * 0.06 }] }] : []),
      ...(item.worn ? [{ kind: 'drawing', w: 16, h: 16, at: [0.94, 0.94], shapes: (w) => [{ d: circle(w / 2, w / 2, w / 2), fill: p.ink },
        { d: ['M', w * 0.26, w * 0.52, 'L', w * 0.44, w * 0.7, 'L', w * 0.75, w * 0.32], stroke: p.panel, width: w * 0.14 }] }] : []),
    ],
  }; };
  const line = (list) => row(list.map(thing), { gap: 3 });
  const some = (what) => items.filter((item) => item.kind === what);
  const rows = (list) => Array.from({ length: Math.ceil(list.length / 6) }, (_, i) => line(list.slice(i * 6, i * 6 + 6)));
  const group = (what) => (some(what).length ? [col([tiny(words[what], { ink: 'dim' }), line(some(what))], { gap: 0 })] : []);
  const others = items.filter((item) => item.kind !== 'flame' && item.kind !== 'smoke');
  const done = button('done', words.done, has ? { skin: 'main' } : {});
  const deal = button(`buy:${now.id}`, [say(words.buy, words.buy.length > 5 ? 'button' : 'main', { least: 0.5, grow: 1, align: 'end' }), coin(16), say(String(price), 'main', { grow: 1 })],
    { skin: 'main', off: !can, id: 'buy', pad: 4, gap: 4 });
  const card = () => ({ ...col([
    row([say(words[kind], 'item', { tag: 'h2', grow: 1 }), purseOf(ctx, coins)], { gap: 8 }),
    ...(kind === 'shop' ? [row([...group('flame'), ...group('smoke')], { gap: tall ? 8 : 18 })] : []),
    ...rows(others),
    row([say(now.name, 'button', { id: 'pickName', least: 0.6, lines: 2, grow: 1 }), tiny(note || ' ', { id: 'pickNote', grow: 1, least: 0.75, lines: 2, align: 'end', ink: has || can ? 'dim' : 'accentInk' })], { gap: 10, h: 32 }),
    kind === 'shop' && !has ? row([{ ...done, w: 118, pad: 8 }, { ...deal, grow: 1 }]) : done,
  ], { skin: 'card', w: tall ? 334 : 376, gap: 5, pad: [12, tall ? 13 : 20, 14, tall ? 14 : 22] }), tilt: tiltOf(style, 0.8) });
  return { shade: null, smallest: smallestOn(ctx), parts: placedAs([{ name: 'shelf', place: tall ? 'bottom' : 'right', make: card }], { shelf: places.shelf }) };
}
/*! ]coins:on */
