// Times, places and results as words.
import { written } from '../../../core/ui/texts.mjs';

export const clockText = (seconds) => {
  const all = Math.max(0, Math.round(seconds * 100));
  const part = all % 6000;
  return `${Math.floor(all / 6000)}:${String(Math.floor(part / 100)).padStart(2, '0')}.${String(part % 100).padStart(2, '0')}`;
};
/**
 * What a race came to, in what it is measured in: `name` stands before it, `text` is the number, or '' where there is none,
 * and `news` says that it is a new best.
 */
export function resultText(words, { measure }, value) {
  /*! [rule:measure */
  if (measure?.of === 'score' || measure?.of === 'dist') {
    const text = `${Math.round(value)}${measure.of === 'dist' ? ' m' : ''}`;
    return { name: words.you, text, news: written(words.best, { time: text }) };
  }
  /*! ]rule:measure */
  return { name: words.your_time, text: value === null ? '' : clockText(value), news: words.new_best };
}
/** What a km/h is in the unit that a game writes beside its speeds. Any other word for km/h leaves the number as it is. */
const UNITS = [[/^(mph|mi\/h|m\.p\.h\.?|miles)$/i, 0.621371], [/^(kn|kt|kts|knots?)$/i, 0.539957], [/^m\/s$/i, 0.277778]];
export const speedIn = (words, kmh) => kmh * (UNITS.find(([unit]) => unit.test(words.speed_unit.trim()))?.[1] ?? 1);
/** 1st, 2nd, 3rd, 4th in the words of a game. */
export const placeText = (words, n) => [words.first, words.second, words.third][n - 1] ?? words.later.replace('{n}', n);
