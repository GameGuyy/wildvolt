// Times and places as words.

export const clockText = (seconds) => {
  const all = Math.max(0, Math.round(seconds * 100));
  const part = all % 6000;
  return `${Math.floor(all / 6000)}:${String(Math.floor(part / 100)).padStart(2, '0')}.${String(part % 100).padStart(2, '0')}`;
};
/** 1st, 2nd, 3rd, 4th in the words of a game. */
export const placeText = (words, n) => [words.first, words.second, words.third][n - 1] ?? words.later.replace('{n}', n);
