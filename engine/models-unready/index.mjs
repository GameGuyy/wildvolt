// NOT READY: see README.md. Importing this file registers all families and offers every word, of the person and the dog
// too. Only the tests and the people who go on with them should do that.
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
import '../core/models/lang.mjs';
import { offer, offerAll } from '../core/models/offer.mjs';
import { register } from '../core/models/registry.mjs';
import '../core/models/person/index.mjs';
import '../core/models/beasts/index.mjs';
import './part-fields.mjs';

const bases = { ...openZoo(), ...CRAWLERS, ...WEAPONS, ...SPORTS, ...FURNITURE, ...NATURE, ...BUILDINGS, ...VEHICLES };
const rig = (names, moves, solve, size) => ({ controls: names.length, upper: new Uint8Array(names.length), moves, solve, size });
register({
  bases,
  rigs: {
    crawler: rig(BUG_NAMES, BUG_MOVES, solveBug, (r) => r.bug.leg), chain: rig(CHAIN_NAMES, CHAIN_MOVES, solveChain, (r) => r.chain.size),
    soft: rig(SOFT_NAMES, SOFT_MOVES, solveSoft, (r) => r.soft.size),
  },
});
offer(Object.fromEntries(Object.entries(bases).map(([name, { fields }]) => [name, fields])));
openWardrobe();
openHair();
offerAll();
