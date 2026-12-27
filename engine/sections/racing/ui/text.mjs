// Times and places as words.

export const clockText = (seconds) => {
  const all = Math.max(0, Math.round(seconds * 100));
  const part = all % 6000;
  return `${Math.floor(all / 6000)}:${String(Math.floor(part / 100)).padStart(2, '0')}.${String(part % 100).padStart(2, '0')}`;
};
export const placeText = (n) => `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n] ?? 'th'}`;
