// The things of the example. The page draws them, and so do the pictures of the kit. A look is red, green, blue and glow.
import { Shape } from '../../../core/page/shape.js';

export function lantern() {
  const shape = new Shape();
  shape.box([0, 0, 0], [0.2, 0.26, 0.2], [1, 0.9, 0.6, 1], { open: false });
  shape.box([0, 0.32, 0], [0.26, 0.06, 0.26], [0.2, 0.2, 0.24, 0], { taper: 0.4, open: false });
  return shape;
}

/** The post and the ground it stands on. */
export function pier() {
  const shape = new Shape();
  shape.post([[[0, -2, 0], 0.12], [[0, -0.5, 0], 0.08]], 8, [0.45, 0.42, 0.4, 0]);
  shape.box([0, -2.2, 0], [60, 0.2, 60], [0.55, 0.55, 0.5, 0]);
  return shape;
}

/** Where the lantern is, from the numbers of a round. */
export const placeOf = (round) => [round.x * 1.6, 0.35 + round.x * round.x * 0.3, 0];
