/*! [coins:on */
// What the numbers and names of the rules are in the words of the game, for the screens of a game with rewards.
import { written } from '../../../core/ui/texts.mjs';
import { speedIn } from './text.mjs';

/** What to do next, from `nextStep`. `game` gives the names of the races. */
export function nextText(words, step, game) {
  if (step.do === 'buy') return written(words.then_buy, { what: words[step.line], n: step.price });
  const key = step.why === 'car' && step.stars === 1 ? 'then_car_one' : `then_${step.why}`;
  return written(words[key], { n: step.stars, car: step.car, name: step.paint ?? game.races[step.index].name });
}

/** What a step changes, from `gainOf`: { name, now, then, faster }. Speeds are in the unit of the game, and `faster` says the difference of one in words. */
export function gainText(words, now, then) {
  const speed = ['top', 'push', 'burst'].includes(now.of);
  const value = (one) => { const all = speed ? speedIn(words, one.value) : one.value; return now.of === 'top' || now.of === 'burst' ? Math.round(all) : Math.round(all * 100) / 100; };
  const [before, after] = [value(now), value(then)];
  const name = written(words[`gain_${now.of}`], { n: Math.round(speedIn(words, now.to ?? 0)) });
  return { name, now: before, then: after, faster: speed ? written(words.faster, { n: Math.round((after - before) * 100) / 100 }) : null };
}

/** The name of something from `shopOf`. */
export const goodText = (words, { kind, name }) => (kind === 'rival' ? written(words.rival_paint, { rival: name }) : name ?? words[kind]);
/*! ]coins:on */
