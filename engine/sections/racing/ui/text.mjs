// Times and places as words.

export const clockText = (seconds) => {
  const all = Math.max(0, Math.round(seconds * 100));
  const part = all % 6000;
  return `${Math.floor(all / 6000)}:${String(Math.floor(part / 100)).padStart(2, '0')}.${String(part % 100).padStart(2, '0')}`;
};
/** What a km/h is in the unit that a game writes beside its speeds. Any other word for km/h leaves the number as it is. */
const UNITS = [[/^(mph|mi\/h|m\.p\.h\.?|miles)$/i, 0.621371], [/^(kn|kt|kts|knots?)$/i, 0.539957], [/^m\/s$/i, 0.277778]];
export const speedIn = (words, kmh) => kmh * (UNITS.find(([unit]) => unit.test(words.speed_unit.trim()))?.[1] ?? 1);
/** 1st, 2nd, 3rd, 4th in the words of a game. */
export const placeText = (words, n) => [words.first, words.second, words.third][n - 1] ?? words.later.replace('{n}', n);
