// NOT READY. The words of free parts and of things in the hands; core/models/parts.mjs draws them.
import { MATERIALS } from '../core/models/looks.mjs';
import { colour, flag, num, offer, whole, word } from '../core/models/offer.mjs';

/** The ways a person carries things; core/models/person/moves.mjs has the poses. */
export const HOLD_WORDS = ['none', 'pistol', 'rifle', 'launcher', 'torch', 'blade', 'heavy', 'bat', 'racket', 'ball', 'bow', 'shield'];
offer({ none: { hold: word('ball', HOLD_WORDS.filter((w) => w !== 'none')), wear: num(0, 0, 1) } });

/** A row of numbers. `by` is how many belong together, `few` and `many` how many such groups there may be. */
const row = (by, few, many, least, most, usual = null) => ({ type: 'numbers', by, few, many, least, most, usual });
const place = row(3, 1, 1, -100, 100, [0, 0, 0]);
const long = (usual) => num(usual, 0.001, 100);

/** Fields that every free shape has. */
export const PART_FIELDS = {
  on: { type: 'point', usual: null },
  at: place, turn: row(3, 1, 1, -360, 360, [0, 0, 0]),
  colour: colour('#b0b4ba'), material: word('plain', Object.keys(MATERIALS)), shine: whole(null, 0, 255),
  mirror: flag('no'), copies: whole(1, 1, 40), step: place, step_turn: row(3, 1, 1, -360, 360, [0, 0, 0]),
  moves: word('none', ['none', 'roll', 'steer', 'spin', 'turn_always', 'open', 'slide', 'sway']), axis: word('y', ['x', 'y', 'z']), amount: num(null, -360, 360), hinge: place,
};
/** Fields that each free shape has of its own. */
export const SHAPE_FIELDS = {
  box: { size: row(3, 1, 1, 0.001, 100), round: num(null, 0, 10), taper: num(1, 0, 3), lean: num(0, -20, 20) },
  cushion: { size: row(3, 1, 1, 0.001, 100), round: num(null, 0, 10), puff: num(0.15, 0, 1) },
  ball: { size: row(3, 1, 1, 0.001, 100) },
  cylinder: { radius: long(null), top: num(null, 0, 100), height: long(null), round: num(null, 0, 10), sides: whole(20, 3, 40) },
  lathe: { line: row(2, 2, 40, -100, 100), smooth: flag('no'), sides: whole(24, 3, 48) },
  tube: { path: row(3, 2, 30, -100, 100), radius: row(1, 1, 30, 0.001, 50), flat: num(1, 0.05, 4), smooth: flag('yes'), tip: num(0, 0, 10) },
  plate: { outline: row(2, 3, 60, -100, 100), thick: long(0.02), bevel: num(null, 0, 10), puff: flag('no') },
  ring: { radius: long(null), bar: long(null), smooth: flag('yes') },
  blade: { path: row(3, 2, 20, -100, 100), width: long(null), thick: long(null) },
  blob: { balls: row(4, 1, 24, -100, 100), melt: num(0.05, 0, 10), fine: num(0.5, 0, 1) },
  point: {},
  piece: { model: { type: 'model', usual: undefined }, scale: num(1, 0.02, 50) },
};
/** Fields that make no sense for a bare point or for another model. */
export const NOT_FOR = { point: ['colour', 'material', 'shine', 'mirror', 'copies', 'step', 'step_turn', 'moves', 'axis', 'amount', 'hinge'], piece: ['colour', 'material', 'shine'] };
