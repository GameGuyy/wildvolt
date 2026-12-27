// The things of the example. The page draws them, and so do the pictures of the kit.
import { packCopies } from '../../../core/page/copies.js';
import { random } from '../../../core/page/gl.js';
import { skin } from '../../../core/page/lit.js';
import { GLOW, TREE } from '../../../core/page/scenery.js';
import { Shape } from '../../../core/page/shape.js';

function lantern() {
  const shape = new Shape();
  shape.box([0, 0, 0], [0.2, 0.26, 0.2], GLOW, { open: false });
  shape.box([0, 0.32, 0], [0.26, 0.06, 0.26], skin([0.2, 0.2, 0.24]), { taper: 0.4, open: false });
  return shape;
}

/** The post and the ground it stands on. */
function pier() {
  const shape = new Shape();
  shape.post([[[0, 0, 0], 0.12], [[0, 1.5, 0], 0.08]], 8, skin([0.45, 0.42, 0.4]));
  shape.box([0, -0.2, 0], [60, 0.2, 60], skin([0.55, 0.55, 0.5]));
  return shape;
}

export const LANTERN = [lantern, lantern, 0.7, 1e9, 100];
export const PIER = [pier, pier, 0.7, 1e9, 100];

/** What there are many of, by name. */
export const MANY = { tree: TREE };
const GROUND = -2;
export const PIER_AT = [0, GROUND, 0];

/** The trees behind the pier: one group round one ball. */
export function placeTrees() {
  const rnd = random(5);
  const list = Array.from({ length: 16 }, (_, i) => {
    const size = 0.8 + rnd() * 0.5;
    return [0, i * 3.4 - 26, GROUND, -16 - rnd() * 14, rnd() * 7, size, size, size, 0, 0.12 + rnd() * 0.1, 0.24, 0.06, rnd()];
  });
  return { packed: { tree: packCopies(list, 1, () => 0) }, groups: 1, balls: new Float32Array([0, GROUND, -20, 0]) };
}

/** Where the lantern is, from the numbers of a round. */
export const placeOf = (round) => [round.x * 1.6, 0.35 + round.x * round.x * 0.3, 0];
/** Its colour: the look's bright one, and its own number, which it has no use for. */
export const toneOf = (glow, bright) => [...glow.map((v) => v * bright), 0];
