/*! [coins:on */
// The shop of a game with rewards, for the coins that are left when all steps are bought. It sells only what the eye sees:
// nothing here changes a race.
import { secondOpen } from './next.mjs';
import { GOODS, MOST_BEAT, RIVAL_PAINT, goodPrice } from './purse.mjs';

/**
 * All that there is: [{ id, kind, price, owned, open }], first `flame` and `smoke` with a `colour`; then `rival`, the colours
 * of the main rival, with `name`, `colour`, and `at` out of `of` wins against that one; then `paint`, the paint of each goal
 * that was not met, with its `race` and `round`. Those open once round one is done and the race has a star.
 */
export function shopOf(game, keys, { purse, races }) {
  const { shop } = game.rewards ?? {};
  if (!shop) return [];
  const main = game.rivals.find((rival) => rival.main);
  const goods = GOODS.map((id, i) => {
    const [kind, n] = id.split('.');
    const good = { id, kind, price: goodPrice(game, id), owned: Boolean(purse.goods & (1 << i)), open: true };
    if (id === RIVAL_PAINT) return { ...good, name: main.name, colour: main.colour, at: purse.duel.beat, of: MOST_BEAT, open: purse.duel.beat >= MOST_BEAT };
    return { ...good, colour: (kind === 'flame' ? shop.flames : shop.smokes)[n - 1] };
  }).filter(({ colour }) => colour);
  const done = secondOpen(keys, { races });
  const paints = game.paints.filter(({ race, round }) => !((purse.goals[keys[race]] ?? 0) & round)).map((paint) => {
    const key = keys[paint.race];
    const stars = (paint.round > 1 ? purse.again : races)[key]?.stars > 0;
    return { ...paint, id: `${key}.${paint.round}`, kind: 'paint', price: shop.paint, owned: Boolean((purse.paid[key] ?? 0) & paint.round), open: done && stars };
  });
  return [...goods, ...paints];
}

/** Buys one of them and puts it on the car. False when it is not there or not open, owned already, or too dear. */
export function buyGood(game, keys, progress, id) {
  const { purse } = progress;
  const good = shopOf(game, keys, progress).find((each) => each.id === id);
  if (!good || !good.open || good.owned || good.price > purse.coins) return false;
  purse.coins -= good.price;
  if (good.kind === 'paint') purse.paid[keys[good.race]] = (purse.paid[keys[good.race]] ?? 0) | good.round;
  else purse.goods |= 1 << GOODS.indexOf(id);
  if (good.kind === 'flame' || good.kind === 'smoke') purse[good.kind] = Number(id.split('.')[1]);
  else purse.paint = id;
  return true;
}
/*! ]coins:on */
