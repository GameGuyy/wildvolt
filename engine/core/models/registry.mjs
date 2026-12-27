// What this page can make and move. A family puts its kinds in here when it is imported, so a game carries only the
// families that it uses: `import '.../core/models/person/index.mjs'` is enough to build and move people.

/** The kinds: name -> { creature or build, carry }. */
export const BASES = {};
/** The ways to move: the `kind` of a rig -> { controls, upper, moves, solve, size, look }. */
export const RIGS = {};

export function register({ bases = {}, rigs = {} }) { Object.assign(BASES, bases); Object.assign(RIGS, rigs); }

export function baseOf(model) {
  if (Object.hasOwn(BASES, model.base)) return BASES[model.base];
  throw new Error(`Nothing on this page can make a "${model.base}". Import its family, such as core/models/person/index.mjs.`);
}
export function rigKind(rig) {
  if (Object.hasOwn(RIGS, rig.kind)) return RIGS[rig.kind];
  throw new Error(`Nothing on this page can move a "${rig.kind}". Import its family, such as core/models/person/index.mjs.`);
}
