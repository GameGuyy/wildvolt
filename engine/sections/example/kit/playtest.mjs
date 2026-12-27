// Plays every level with the test drivers, and says what is wrong with it.
import { findLines } from '../../../core/lang.mjs';
import { blocksIn } from '../rules/lang.mjs';
import { STYLES, createRound, driverOf, isWon, stepRound } from '../rules/sim.mjs';

export const TIMES = 20;

function playOnce(level, style, seed) {
  const round = createRound(level);
  const touches = driverOf(style, seed);
  while (!round.over) stepRound(round, touches(round));
  return isWon(round);
}

/** Goes on from `before` until `until`, a time as Date.now gives it, but always gets one level further. */
export function test(game, before, until = Infinity) {
  const levels = [...(before?.levels ?? [])];
  const from = levels.length;
  while (levels.length < game.levels.length && (levels.length === from || Date.now() < until)) {
    const level = game.levels[levels.length];
    levels.push(Object.fromEntries(Object.keys(STYLES).map((style) => [
      style, Array.from({ length: TIMES }, (_, seed) => playOnce(level, style, seed + 1)).filter(Boolean).length,
    ])));
  }
  return { levels, done: levels.length === game.levels.length };
}

export function judge(game, results, files) {
  const lines = findLines(blocksIn(files));
  const at = (name, key) => { const { file, line } = lines.at('level', name, key); return `(${JSON.stringify(file)} line ${line})`; };
  return game.levels.flatMap(({ name }, i) => {
    const { careful, hurried } = results.levels[i];
    if (!careful) return [{ level: 'FAIL', text: `level ${JSON.stringify(name)}: nobody can win it -> a lower need ${at(name, 'need')} or speed ${at(name, 'speed')}` }];
    if (hurried === TIMES) return [{ level: 'WARN', text: `level ${JSON.stringify(name)}: too easy, even the hurried driver always wins -> a higher speed ${at(name, 'speed')}` }];
    return [];
  });
}
