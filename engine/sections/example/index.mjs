// The example section, as small as one can be. It is not a kind that the kit offers: `../index.mjs` does not name it.
// A test builds, plays and ships it, so what README.md says about sections stays true.
import { STYLES } from './rules/sim.mjs';
import { blocksIn, compile } from './rules/lang.mjs';
import { TIMES, judge, test } from './kit/playtest.mjs';
import { levelSheet } from './kit/pictures.mjs';
import { starter } from './kit/starter.mjs';
import { buildGame } from './page.mjs';
import guide from './guide.md';

const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** The parts of a game without their names, so that a renamed starter is still the starter. */
const partsOf = (game) => [...Object.values(game.looks), ...game.levels].map(({ name, ...rest }) => JSON.stringify(rest));

export default {
  kind: 'example',
  about: 'touch in time to light a swinging lantern',
  guide,
  pages: {},
  aboutStyle: () => '',
  words: { name: 'Lantern Pier', file: 'levels.wv', topic: 'levels', tested: 'The levels are played now', part: 'one level' },
  starter,
  blocks: blocksIn,
  mistakes: ({ name, text }) => compile([{ name, text }], { alone: true }).problems.filter(({ level }) => level === 'error'),
  compile: (files) => compile(files),
  describe: (game) => `${count(game.levels.length, 'level')}, ${count(Object.keys(game.looks).length, 'look')}`,
  plain(game, title) {
    const old = new Set(partsOf(compile(starter(title)).game));
    const parts = partsOf(game);
    return { same: parts.filter((part) => old.has(part)).length, all: parts.length };
  },
  test,
  sofar: (game, { levels }) => `${levels.length} of ${game.levels.length} levels played`,
  tell: (game, { levels }) => [
    `Really played: each level ${TIMES} times by ${Object.keys(STYLES).length} test drivers, with the rules of the finished game.`,
    ...game.levels.map(({ name }, i) => `  ${i + 1} ${JSON.stringify(name)}. Wins: ${Object.entries(levels[i]).map(([style, won]) => `${style} ${won}/${TIMES}`).join(', ')}`),
  ],
  judge,
  parts: (game) => game.levels.map(({ name }) => name),
  pictures(game, results, files, part) {
    const levels = game.levels.filter(({ name }) => !part || name === part);
    return [{
      name: part ? 'level-one' : 'levels',
      key: [levels, game.looks],
      draw(until) {
        const { png, whole } = levelSheet(game, levels, until);
        return { png, whole, about: whole ? 'each level with its look' : 'the first levels; there was no time for the rest' };
      },
    }];
  },
  screens: () => ({ findings: [], notes: [], pictures: [] }),
  unknown: 'how it feels, sounds and runs on the phone, and whether it is fun.',
  page: buildGame,
};
