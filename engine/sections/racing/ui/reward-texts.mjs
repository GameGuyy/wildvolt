// What the numbers and names of the rules are in the words of the game, for the screens of a game with rewards.
import { written } from '../../../core/ui/texts.mjs';

/** What to do next, from `nextStep`. `game` gives the names of the races. */
export function nextText(words, step, game) {
  if (step.do === 'buy') return written(words.then_buy, { what: words[step.line], n: step.price });
  const key = step.why === 'car' && step.stars === 1 ? 'then_car_one' : `then_${step.why}`;
  return written(words[key], { n: step.stars, car: step.car, name: step.paint ?? game.races[step.index].name });
}

/** The name of something from `shopOf`. */
export const goodText = (words, { kind, name }) => (kind === 'rival' ? written(words.rival_paint, { rival: name }) : name ?? words[kind]);
