// The words of the example: levels, each with a look.
import {
  LOOK, MUSIC, Reader, compileWith, fill, fillOrUsual, name, named, namedBlocks, number, onlyBlock, quote, readBlocks, word,
} from '../../../core/lang.mjs';
import { OWN, ownFields, ownOf } from '../../../core/ui/words.mjs';
import { WORDS } from './words.mjs';

const FIELDS = {
  game: { kind: word(['example']) },
  look: LOOK,
  level: { look: name('look'), swings: number(3, 20, 6, true), need: number(1, 20, 4, true), speed: number(0, 1, 0.4) },
  music: MUSIC,
  ...ownFields(WORDS),
};
const LANGUAGE = { fields: FIELDS, nameless: ['music', ...OWN], example: 'level "First Light" { ... }' };

function assemble(blocks, reportIn) {
  if (!blocks.some(({ type }) => type === 'game')) reportIn(blocks[0]?.file ?? 'the game', 1, 'There is no game block. Add: game "My Game" { kind: example }', 'error', { scope: 'game' });
  const game = onlyBlock(blocks, 'game', reportIn);
  const music = onlyBlock(blocks, 'music', reportIn);
  const all = (type) => namedBlocks(blocks, type, { plural: `${type}s`, most: 20, make: (block, report) => ({ name: block.name, ...fill(block, FIELDS[type], report) }) }, reportIn);
  const [looks, levels] = [all('look'), all('level')];
  for (const { block, value } of levels) {
    named(looks, 'look', value.look, block, 'look', reportIn);
    if (value.need > value.swings) reportIn(block.file, block.lines.need ?? block.line, `level ${quote(value.name)} needs ${value.need} lights in ${value.swings} swings. Use need: ${value.swings} or less.`);
  }
  return {
    title: game?.name ?? '',
    looks: Object.fromEntries(looks.map(({ value }) => [value.name, value])),
    levels: levels.map(({ value }) => value),
    music: fillOrUsual(music, FIELDS.music, (line, text) => reportIn(music.file, line, text)),
    ...ownOf(blocks, WORDS, reportIn),
  };
}

export const compile = (files, how) => compileWith(files, Reader, LANGUAGE, assemble, how);
export const blocksIn = (files) => readBlocks(files, Reader, LANGUAGE);
