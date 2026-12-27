// The words of animals: what each line of a model file may say. Only the kit reads this.
import { FORMS } from './shape.mjs';
import { colour, flag, num, offer, onlySeen, orNone, word } from '../offer.mjs';

const HORNS = ['none', 'small', 'bull', 'curled', 'antlers', 'back', 'one']; const EARS = ['none', 'up', 'round', 'flop', 'side']; const WINGS = ['none', 'feathers', 'leather'];
const TAILS = ['none', 'stub', 'thin', 'tuft', 'brush', 'hair', 'long', 'feathers']; const MANES = ['none', 'lion', 'horse', 'ridge'];
const PATTERNS = ['plain', 'belly', 'stripes', 'spots', 'patches', 'socks', 'saddle'];

/** The fields of an animal of this form, with the usual looks `o`. */
export const fieldsOf = (form, o) => ({
  size: num(o.size, 0.05, 6), colour: colour(o.colour), belly_colour: colour(o.belly), hair_colour: colour(o.hair ?? o.colour), horn_colour: colour(o.horn ?? '#d8c8a4'),
  eyes: colour(o.eyes ?? '#c98a28'), skin: word(o.skin ?? 'fur', ['fur', 'scales', 'skin', 'stone', 'metal', 'bone']),
  pattern: word(o.pattern ?? 'belly', PATTERNS), pattern_colour: colour(o.marks ?? '#2a2018'), bulk: num(1, 0.7, 1.5), head: num(1, 0.6, 1.8), neck: num(1, 0.6, 1.8),
  legs: num(1, 0.7, 1.4), tail: num(1, 0.3, 2),
  ears: word(form.ear[0], EARS), tail_kind: word(form.tail[0], TAILS), horns: word(form.horns ?? 'none', HORNS), mane: word(form.mane ?? 'none', MANES),
  wings: word(form.wings ?? 'none', WINGS), wing_colour: colour(o.wing ?? o.colour),
  spikes: flag(form.spikes ? 'yes' : 'no'), saddle: flag('no'), collar: orNone(colour('#2f7fd8')), glowing_eyes: flag('no'), wear: num(0.1, 0, 1),
});

// Of the dog, only what somebody has looked at and passed is offered.
const seen = {
  skin: ['fur'], pattern: ['socks'], pattern_colour: null, ears: ['flop'], tail_kind: ['brush'], horns: ['none'], horn_colour: null, mane: ['none'], hair_colour: null,
  wings: ['none'], wing_colour: null, spikes: null, saddle: null, glowing_eyes: null,
};
offer({ dog: onlySeen(fieldsOf(FORMS.dog, { size: 0.55, colour: '#a47c54', belly: '#ead9bc', eyes: '#4a2f1c' }), seen) });
