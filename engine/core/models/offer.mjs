// Which words a model file may use, for each kind of model. Only the kit reads this: a page gets finished models.
import { colour as aColour, number, word as aWord, yesNo } from '../lang.mjs';

// ---- Rules for a value, with the usual value first ----
const neat = (v) => (v ? Number(v.toPrecision(2)) : v);
export const num = (usual, least, most) => number(neat(least), neat(most), usual);
export const whole = (usual, least, most) => number(least, most, usual, true);
export const word = (usual, words) => aWord(words, usual);
export const flag = (usual) => yesNo(usual === 'yes');
export const colour = (usual) => aColour(usual);
/** The same rule, for a value that may also be none, as it usually is. */
export const orNone = (rule) => ({ ...rule, usual: 'none', orNone: true });

// ---- What is offered ----
/** The kinds: name -> { field: rule }. A rule may hold `later`, words that are not ready, or `notYet`, when none is. */
export const FIELDS = {};
/** Whether models may have free parts, and things in their hands; see offerAll. */
export const OFFERED = { parts: false };
export const offer = (kinds) => Object.assign(FIELDS, kinds);
/** The kinds that a file may ask for. */
export const basesOffered = () => Object.keys(FIELDS).filter((name) => name !== 'none' || OFFERED.parts);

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
/** Offers everything, for the tests and for whoever goes on with what is not ready: see engine/models-unready. */
export function offerAll() {
  OFFERED.parts = true;
  for (const fields of Object.values(FIELDS)) for (const [key, rule] of Object.entries(fields)) {
    if (rule.later) fields[key] = { ...rule, words: [...rule.words, ...rule.later], later: undefined };
    if (rule.notYet) fields[key] = { ...rule, notYet: false };
  }
}
