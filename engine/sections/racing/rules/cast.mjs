// The rivals as people: who drives in which race, and what a mood changes. Everything here uses the numbers that every
// test driver has, so an angry rival is no other kind of driver, only a braver one.

/** What a mood fixes in a rival; the rest is left to chance. brave and steady: see `newMind`. */
export const MOODS = {
  calm: { brave: 0.35, steady: 1, avoid: 1 },
  friendly: { brave: 0.5, avoid: 1 },
  proud: { brave: 0.8, steady: 0.9, nitro: 0.45 },
  sly: { brave: 0.6, shortcuts: 0.95, spot: -12 },
  angry: { brave: 1, avoid: 0.15, nitro: 0.3, spot: 15 },
};

/**
 * Who starts in a race, as numbers in `game.rivals`: the main rival in the first race, in the last one, in every third
 * one between, and in all of the second round. The others take turns, so that the player meets everybody again. The
 * first one is the rival of the race, who is named on its card.
 */
export function castFor(game, index, round = 1) {
  const all = game.rivals.map((_, i) => i);
  const main = all.filter((i) => game.rivals[i].main);
  const others = all.filter((i) => !game.rivals[i].main);
  const from = (index * 3 + round - 1) % Math.max(1, others.length);
  const turns = [...others.slice(from), ...others.slice(0, from)];
  const meets = round > 1 || index % 3 === 0 || index === game.races.length - 1;
  return (meets ? [...main, ...turns] : [...turns, ...main]).slice(0, game.races[index].rivals);
}

/*! [coins:on */
/**
 * What a rival says: 'says' before a race, 'says_won' after winning it and 'says_lost' after losing it to the player.
 * Lines take turns with the races, `duel.met`. The main rival comes back to a lost race once: when `duel.won` is 1. Both
 * are in the purse, see `noteDuel`. Words of the author are never mixed with those of the kit.
 */
export function saysOf(game, rival, moment, { met = 0, won = 0 } = {}) {
  const usual = game.lines[rival.mood];
  const again = rival.says_again ?? (rival.says ? null : usual.says_again);
  const lines = moment === 'says' && rival.main && won === 1 && again ? again : rival[moment] ?? usual[moment];
  return lines[met % lines.length];
}
/*! ]coins:on */
