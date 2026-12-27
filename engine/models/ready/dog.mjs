// The dog, as it is in samples/runner.wv. The maker behind it has many other animals and ways to dress them, none of
// them ready (see ../unready.mjs).
import { BEASTS } from '../beasts.mjs';
import { BEAST_CONTROLS, BEAST_MOVES, BEAST_UPPER, solveBeast } from '../beast-moves.mjs';
import { onlySeen, register } from '../registry.mjs';

const seen = {
  skin: ['fur'], pattern: ['socks'], pattern_colour: null, ears: ['flop'], tail_kind: ['brush'], horns: ['none'], horn_colour: null, mane: ['none'], hair_colour: null,
  wings: ['none'], wing_colour: null, spikes: null, saddle: null, glowing_eyes: null,
};
register({
  bases: { dog: { ...BEASTS.dog, fields: onlySeen(BEASTS.dog.fields, seen) } },
  rigs: { beast: { controls: BEAST_CONTROLS, upper: BEAST_UPPER, moves: BEAST_MOVES, solve: solveBeast, size: (r) => r.beast.leg / 0.75 } },
});
