// The family of people. It is ready with the clothes, the face and the hair of the runner in samples/runner.wv; the other
// words are in the code but nobody has looked at them closely, so they are not offered (see ../unready.mjs).
import { AGE_WORDS, BUILD_WORDS, FIGURE_WORDS, J, STYLE_WORDS } from '../body.mjs';
import { buildingParts } from '../parts.mjs';
import { Joints, carryOf, drawThing, drawingThing, grown, inHand, outOf } from '../build.mjs';
import { BEARD_WORDS, BROW_WORDS, EAR_WORDS, EXPRESSION_WORDS, FACE_WORDS, HAIR_STYLES, HORN_WORDS, NOSE_WORDS, TEETH_WORDS } from '../head.mjs';
import { colour, flag, num, whole, word } from '../kit.mjs';
import { MATERIALS } from '../looks.mjs';
import { Mesh, rigid } from '../mesh.mjs';
import { C, CONTROLS, PERSON_MOVES, UPPER, solvePerson } from '../person-moves.mjs';
import { BOTTOM_WORDS, GLOVE_WORDS, SHOE_WORDS, TOP_WORDS, buildPerson, gripFrame, personRig } from '../person.mjs';
import { onlySeen, register } from '../registry.mjs';
import { SELF, within } from '../space.mjs';
import { GEAR_WORDS } from '../wear.mjs';

const fields = {
  style: word('toon', STYLE_WORDS), height: num(1.78, 0.8, 2.6), age: word('teen', AGE_WORDS), figure: word('neutral', FIGURE_WORDS), build: word('slim', BUILD_WORDS),
  skin: colour('#c98f6b'), skin_material: word('skin', ['skin', 'fur', 'scales', 'stone', 'metal', 'bone', 'plastic']),
  face: word('oval', FACE_WORDS), nose: word('small', NOSE_WORDS), eyes: colour('#5a7a94'), eye_glow: flag('no'), brows: word('normal', BROW_WORDS),
  expression: word('smile', EXPRESSION_WORDS), ears: word('round', EAR_WORDS), teeth: word('plain', TEETH_WORDS), horns: word('none', HORN_WORDS), horn_colour: colour('#d8c8a4'),
  hair: word('spiky', HAIR_STYLES), hair_colour: colour('#3a2418'), beard: word('none', BEARD_WORDS),
  top: word('hoodie', TOP_WORDS), top_colour: colour('#3f6ea8'), top_material: word('cloth', Object.keys(MATERIALS)), under_colour: colour('#e8e4da'), trim: colour('#e0b040'),
  pattern: word('plain', ['plain', 'band', 'stripes', 'halves']), number: { ...whole('none', 0, 99), none: true },
  bottom: word('joggers', BOTTOM_WORDS), bottom_colour: colour('#3c4250'), shoes: word('trainers', SHOE_WORDS), shoes_colour: colour('#4a4440'),
  gloves: word('none', GLOVE_WORDS), gloves_colour: colour('#2a2622'), hat: word('none', GEAR_WORDS.hat), hat_colour: colour('#8a3030'),
  glasses: word('none', GEAR_WORDS.glasses), mask: word('none', GEAR_WORDS.mask), mask_colour: colour('#e8e8e8'),
  armour: word('none', GEAR_WORDS.armour), armour_colour: colour('#5a6248'), belt: { ...colour('none'), none: true }, pouches: whole(0, 0, 4),
  pack: word('none', GEAR_WORDS.pack), pack_colour: colour('#5c6a44'), wear: num(0.1, 0, 1), head: num(1, 0.7, 1.8),
};
const seen = {
  style: ['toon'], age: ['teen'], figure: ['neutral'], build: ['slim'], skin_material: ['skin'], face: ['oval'], nose: ['small'], eye_glow: null, brows: ['normal'],
  expression: ['smile'], ears: ['round'], teeth: ['plain'], horns: ['none'], horn_colour: null, hair: ['spiky'], beard: ['none'], top: ['hoodie'], top_material: ['cloth'], under_colour: null,
  pattern: ['plain', 'band'], number: null, bottom: ['joggers'], shoes: ['trainers'], gloves: ['none'], gloves_colour: null, hat: ['none'], hat_colour: null,
  glasses: ['none'], mask: ['none'], mask_colour: null, armour: ['none'], armour_colour: null, belt: null, pouches: null, pack: ['none', 'backpack'],
};

/** Draws a person with what is in the hands and gives the joints. */
function* person(mesh, model) {
  const { body, head } = yield* buildPerson(mesh, model);
  const held = {};
  const extra = {};
  for (const [side, hand] of [[1, 'right'], [-1, 'left']]) {
    const thing = model.holds?.[hand];
    if (!thing) continue;
    const joint = J[`hand_${hand}`];
    // First look where it is held, then lay it there.
    const points = drawThing(new Mesh(2), thing, inHand(joint));
    const grip = points.grip ?? SELF;
    const frame = within(gripFrame(body, side), outOf(grip));
    const back = [mesh.enter(frame), mesh.set({ bind: rigid(joint), care: 3 })];
    yield* drawingThing(mesh, thing, inHand(joint));
    back[1](); back[0]();
    held[hand] = { carry: carryOf(thing), grip, support: points.support };
    for (const [name, f] of Object.entries(points)) extra[`${hand}_${name}`] = { joint, frame: within(frame, f) };
  }
  const rig = personRig(body, head, held);
  Object.assign(rig.points, extra);
  const joints = new Joints(rig.names.map((name, i) => ({ name, parent: rig.parents[i], at: [...rig.rest.slice(i * 3, i * 3 + 3)] })));
  const named = Object.fromEntries(Object.entries(rig.points).map(([name, p]) => [name, p.frame]));
  const own = yield* buildingParts(mesh, model, joints, named, (name) => rig.points[name]?.joint, drawingThing);
  for (const [name, f] of Object.entries(own)) rig.points[name] = { joint: f.joint ?? J.chest, frame: f.slice() };
  return joints.list.length > rig.count ? grown(rig, joints) : rig;
}

register({
  bases: { person: { fields: onlySeen(fields, seen), creature: person, hands: true } },
  rigs: { person: { controls: CONTROLS, upper: UPPER, moves: PERSON_MOVES, solve: solvePerson, size: (r) => r.measure.leg / 0.85, look: [C.aimTurn, C.aimNod] } },
});
