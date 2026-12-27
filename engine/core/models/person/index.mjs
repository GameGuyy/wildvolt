// The family of people: importing this lets a page build and move them. fields.mjs has the words for them.
import { buildingParts } from '../parts.mjs';
import { Joints, carryOf, drawThing, drawingThing, grown, inHand, outOf } from '../build.mjs';
import { Mesh, rigid } from '../mesh.mjs';
import { register } from '../registry.mjs';
import { SELF, within } from '../space.mjs';
import { J } from './body.mjs';
import { C, CONTROLS, PERSON_MOVES, UPPER, solvePerson } from './moves.mjs';
import { buildPerson, gripFrame, personRig } from './shape.mjs';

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
  bases: { person: { creature: person } },
  rigs: { person: { controls: CONTROLS, upper: UPPER, moves: PERSON_MOVES, solve: solvePerson, size: (r) => r.measure.leg / 0.85, look: [C.aimTurn, C.aimNod] } },
});
