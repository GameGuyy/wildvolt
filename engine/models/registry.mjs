// What this page can make and move. A family puts its kinds in here when it is imported, so a game carries only the
// families that it uses: `import './ready/person.mjs'` is enough to build and move people.

/** The kinds: name -> { fields, creature or build, carry }. */
export const BASES = {};
/** The ways to move: the `kind` of a rig -> { controls, upper, moves, solve, size, look }. */
export const RIGS = {};

/** Whether models may have free parts, and things in their hands; see offerAll. */
export const OFFERED = { parts: false };
/** The kinds that a file may ask for. */
export const basesOffered = () => Object.keys(BASES).filter((name) => name !== 'none' || OFFERED.parts);

export function register({ bases = {}, rigs = {} }) { Object.assign(BASES, bases); Object.assign(RIGS, rigs); }

export function baseOf(model) {
  if (Object.hasOwn(BASES, model.base)) return BASES[model.base];
  throw new Error(`Nothing on this page can make a "${model.base}". Import its family, such as models/ready/person.mjs.`);
}
export function rigKind(rig) {
  if (Object.hasOwn(RIGS, rig.kind)) return RIGS[rig.kind];
  throw new Error(`Nothing on this page can move a "${rig.kind}". Import its family, such as models/ready/person.mjs.`);
}

/**
 * Offers only what somebody has looked at and passed. `seen` gives, for a field, the words that are ready, the first being
 * the usual one, or null for a field that is not ready at all. The rest stays in the code, marked `later`.
 */
export function onlySeen(fields, seen) {
  const out = { ...fields };
  for (const [key, words] of Object.entries(seen)) {
    const rule = fields[key];
    out[key] = words ? { ...rule, usual: words[0], words, later: rule.words.filter((w) => !words.includes(w)) } : { ...rule, notYet: true };
  }
  return out;
}
/** Offers everything again, for the tests and for whoever goes on with what is not ready: see unready.mjs. */
export function offerAll() {
  OFFERED.parts = true;
  for (const base of Object.values(BASES)) for (const [key, rule] of Object.entries(base.fields)) {
    if (rule.later) base.fields[key] = { ...rule, words: [...rule.words, ...rule.later], later: undefined };
    if (rule.notYet) base.fields[key] = { ...rule, notYet: false };
  }
}
