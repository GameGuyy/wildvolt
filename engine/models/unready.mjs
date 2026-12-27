// NOT READY. These families build and move without errors, but nobody has looked at them closely and passed them, so
// `ready.mjs` leaves them out and the model language does not offer them. Importing this file registers them all, and
// offers every word of the person and the dog too. Only the tests and the people who go on with them should do that.
//
// Not ready: wolf, fox, cat, lion, tiger, bear, horse, deer, bull, goat, boar, raptor, dragon, bird, bat; everything in
// crawlers, weapons, sports, furniture, nature, buildings and vehicles; free parts, and things in the hands; and of the person and the dog every word that
// ready/person.mjs and ready/dog.mjs do not list as seen.
import './ready.mjs';
import { openZoo } from './beasts-more.mjs';
import { BUG_MOVES, BUG_NAMES, CHAIN_MOVES, CHAIN_NAMES, SOFT_MOVES, SOFT_NAMES, solveBug, solveChain, solveSoft } from './crawler-moves.mjs';
import { BUILDINGS } from './buildings.mjs';
import { CRAWLERS } from './crawlers.mjs';
import { FURNITURE } from './furniture.mjs';
import { NATURE } from './nature.mjs';
import { SPORTS } from './sports.mjs';
import { VEHICLES } from './vehicles.mjs';
import { WEAPONS } from './weapons.mjs';
import { openWardrobe } from './gear.mjs';
import { openHair } from './hair.mjs';
import { offerAll, register } from './registry.mjs';

const { dog: ready, ...others } = openZoo();
const rig = (names, moves, solve, size) => ({ controls: names.length, upper: new Uint8Array(names.length), moves, solve, size });
register({
  bases: { ...others, ...CRAWLERS, ...WEAPONS, ...SPORTS, ...FURNITURE, ...NATURE, ...BUILDINGS, ...VEHICLES },
  rigs: {
    crawler: rig(BUG_NAMES, BUG_MOVES, solveBug, (r) => r.bug.leg), chain: rig(CHAIN_NAMES, CHAIN_MOVES, solveChain, (r) => r.chain.size),
    soft: rig(SOFT_NAMES, SOFT_MOVES, solveSoft, (r) => r.soft.size),
  },
});
openWardrobe();
openHair();
offerAll();
