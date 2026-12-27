// The family of animals, of which the dog is ready: importing this lets a page build and move it. fields.mjs has the words.
import { register } from '../registry.mjs';
import { BEAST_CONTROLS, BEAST_MOVES, BEAST_UPPER, solveBeast } from './moves.mjs';
import { make } from './shape.mjs';

register({
  bases: { dog: make('dog') },
  rigs: { beast: { controls: BEAST_CONTROLS, upper: BEAST_UPPER, moves: BEAST_MOVES, solve: solveBeast, size: (r) => r.beast.leg / 0.75 } },
});
