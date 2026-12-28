// Reads a compiled game: which of the page's optional code it needs. The rest is cut out of its file, see onlyUsed in
// core/fill.mjs. A kind of mark that is not named here is an error there.

/** What a vehicle is made of: the name of its shape in page/garage.js. */
export const madeOf = ({ parts }) => (parts ? 'parts' : 'car');

/** Fields of `ride` that are ways of moving which wheels have not. */
const MOVES = ['skid', 'rise', 'jump'];

/** Kinds of which every way is code of its own: a game that uses one without any cannot be packed. Fields of `rules` need none for `band`, `mercy`, `roles` and the like. */
export const CODED = ['shape', 'move', 'thing', 'make'];

/** The ways of each kind that a game uses: { kind: Set of ways }. The core adds its own, from the style and the screens. */
export const uses = ({ cars, tracks, races, rewards }) => ({
  coins: new Set([rewards ? 'on' : 'off']),
  shape: new Set(cars.map(madeOf)),
  move: new Set(cars.flatMap(({ ride = {} }) => MOVES.filter((way) => ride[way]))),
  // Fields of a race's rules: what a plain race does without. `measure` is what a race needs that goes by no time, and
  // `unranked` what one needs whose stars may come from something else than the place.
  rule: new Set(races.flatMap(({ rivals, rules = {}, measure }) => [
    ...Object.keys(rules), ...(measure && measure.of !== 'time' ? ['measure'] : []),
    ...(rivals === 0 || rules.par || rules.sides || rules.end?.some(({ gives }) => gives !== 'rank') ? ['unranked'] : []),
  ])),
  thing: new Set(races.flatMap(({ rules: { things = [] } = {} }) => things.map(({ kind }) => kind))),
  make: new Set(tracks.some(({ fresh }) => fresh) ? ['tracks'] : []),
});
