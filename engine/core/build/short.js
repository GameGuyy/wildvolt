// Names of the language that the page uses often. build/page.mjs puts these in their place, so each long name stands in the page once.
// They are found by name in the scope where they stand. So no code of the page may have a name like `Math_max` of its own.
export const { abs: Math_abs, ceil: Math_ceil, cos: Math_cos, exp: Math_exp, floor: Math_floor, hypot: Math_hypot, imul: Math_imul, max: Math_max, min: Math_min, PI: Math_PI, random: Math_random, round: Math_round,
  sin: Math_sin, sqrt: Math_sqrt, tanh: Math_tanh } = Math;
export const { assign: Object_assign, entries: Object_entries, fromEntries: Object_fromEntries, hasOwn: Object_hasOwn, keys: Object_keys, values: Object_values } = Object;
export const { from: Array_from } = Array;
