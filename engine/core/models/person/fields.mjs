// The words of people: what each line of a model file may say. Only the kit reads this. Ready are the clothes, the face and
// the hair that somebody has looked at closely and passed; the other words are in `fields` but not in `seen`, so a file
// that asks for them is told that they are not ready yet.
import { AGE_WORDS, BUILD_WORDS, FIGURE_WORDS, STYLE_WORDS } from './body.mjs';
import { BEARD_WORDS, BROW_WORDS, EAR_WORDS, EXPRESSION_WORDS, FACE_WORDS, HAIR_STYLES, HORN_WORDS, NOSE_WORDS, TEETH_WORDS } from './head.mjs';
import { MATERIALS } from '../looks.mjs';
import { colour, flag, num, offer, onlySeen, orNone, whole, word } from '../offer.mjs';
import { BOTTOM_WORDS, GLOVE_WORDS, SHOE_WORDS, TOP_WORDS } from './shape.mjs';
import { GEAR_WORDS } from './wear.mjs';

const fields = {
  style: word('toon', STYLE_WORDS), height: num(1.78, 0.8, 2.6), age: word('teen', AGE_WORDS), figure: word('neutral', FIGURE_WORDS), build: word('slim', BUILD_WORDS),
  skin: colour('#c98f6b'), skin_material: word('skin', ['skin', 'fur', 'scales', 'stone', 'metal', 'bone', 'plastic']),
  face: word('oval', FACE_WORDS), nose: word('small', NOSE_WORDS), eyes: colour('#5a7a94'), eye_glow: flag('no'), brows: word('normal', BROW_WORDS),
  expression: word('smile', EXPRESSION_WORDS), ears: word('round', EAR_WORDS), teeth: word('plain', TEETH_WORDS), horns: word('none', HORN_WORDS), horn_colour: colour('#d8c8a4'),
  hair: word('spiky', HAIR_STYLES), hair_colour: colour('#3a2418'), beard: word('none', BEARD_WORDS),
  top: word('hoodie', TOP_WORDS), top_colour: colour('#3f6ea8'), top_material: word('cloth', Object.keys(MATERIALS)), under_colour: colour('#e8e4da'), trim: colour('#e0b040'),
  pattern: word('plain', ['plain', 'band', 'stripes', 'halves']), number: orNone(whole(0, 0, 99)),
  bottom: word('joggers', BOTTOM_WORDS), bottom_colour: colour('#3c4250'), shoes: word('trainers', SHOE_WORDS), shoes_colour: colour('#4a4440'),
  gloves: word('none', GLOVE_WORDS), gloves_colour: colour('#2a2622'), hat: word('none', GEAR_WORDS.hat), hat_colour: colour('#8a3030'),
  glasses: word('none', GEAR_WORDS.glasses), mask: word('none', GEAR_WORDS.mask), mask_colour: colour('#e8e8e8'),
  armour: word('none', GEAR_WORDS.armour), armour_colour: colour('#5a6248'), belt: orNone(colour('#5a4632')), pouches: whole(0, 0, 4),
  pack: word('none', GEAR_WORDS.pack), pack_colour: colour('#5c6a44'), wear: num(0.1, 0, 1), head: num(1, 0.7, 1.8),
};
const seen = {
  style: ['toon'], age: ['teen'], figure: ['neutral'], build: ['slim'], skin_material: ['skin'], face: ['oval'], nose: ['small'], eye_glow: null, brows: ['normal'],
  expression: ['smile'], ears: ['round'], teeth: ['plain'], horns: ['none'], horn_colour: null, hair: ['spiky'], beard: ['none'], top: ['hoodie'], top_material: ['cloth'], under_colour: null,
  pattern: ['plain', 'band'], number: null, bottom: ['joggers'], shoes: ['trainers'], gloves: ['none'], gloves_colour: null, hat: ['none'], hat_colour: null,
  glasses: ['none'], mask: ['none'], mask_colour: null, armour: ['none'], armour_colour: null, belt: null, pouches: null, pack: ['none', 'backpack'],
};
offer({ person: onlySeen(fields, seen) });
