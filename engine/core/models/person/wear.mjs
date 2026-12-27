// What people wear that is ready, the backpack, and the hooks for what is not: hats, masks, glasses, armour, belts.
import { PI } from '../../maths.mjs';
import { blend, look, rgb, shade, tone } from '../looks.mjs';
import { box, cushion, ribbon, rod, tube } from '../shapes.mjs';
import { rigid } from '../mesh.mjs';
import { J } from './body.mjs';

const FRONT = PI / 2;
const trunkOf = (body) => (a, v, o) => body.trunk(v, a, o);
const follow = (body) => (a, v, p) => body.trunkBind(p);

/** Every word that a person's fields may hold, ready or not. The makers of all but the backpack are in gear.mjs. */
export const GEAR_WORDS = {
  hat: ['none', 'cap', 'beanie', 'helmet', 'hard_hat', 'knight', 'crown', 'wide_hat', 'wizard', 'hood', 'bandana', 'headset', 'grille', 'space'], mask: ['none', 'cloth', 'bandit', 'gas', 'skull'],
  glasses: ['none', 'round', 'square', 'shades', 'goggles', 'visor'], armour: ['none', 'tactical', 'knight', 'plates', 'leg_pads'],
  pack: ['none', 'backpack', 'satchel', 'quiver', 'cape', 'tank'],
};
/** Filled by gear.mjs when somebody asks for it. */
export const WARDROBE = { onHead: null, armour: null, belt: null, full: [], under: {} };

/** `out` is how far the clothes stand off the body at the back. */
export const PACKS = {
  backpack(mesh, body, l, c, out) {
    const s = body.s; const t = trunkOf(body); const bind = rigid(J.chest);
    const z = t(-FRONT, 1.25, out)[2]; const y = body.lift(1.24);
    cushion(mesh, [0, y, z - 0.085 * s], [0.30 * s, 0.42 * s, 0.17 * s], l, { round: 0.06 * s, puff: 0.12, bind });
    cushion(mesh, [0, y - 0.085 * s, z - 0.18 * s], [0.23 * s, 0.19 * s, 0.07 * s], tone(l, 0.9), { round: 0.03 * s, puff: 0.12, steps: 1, bind });
    cushion(mesh, [0, y + 0.16 * s, z - 0.10 * s], [0.31 * s, 0.13 * s, 0.20 * s], tone(l, 0.93), { round: 0.05 * s, puff: 0.1, steps: 1, bind });
    for (const x of [1, -1]) ribbon(mesh, t,
      [[x > 0 ? 0.5 - FRONT : 1.5 * PI - 0.5, 1.42], [x > 0 ? -0.1 : PI + 0.1, 1.462], [FRONT - x * 0.62, 1.42], [FRONT - x * 0.78, 1.30], [FRONT - x * 1.15, 1.20],
      [x > 0 ? -0.35 : PI + 0.35, 1.13], [x > 0 ? -0.95 : PI + 0.95, 1.10]], 0.046 * s, out + 0.012 * s, tone(l, 0.62), { bind: follow(body) });
    if (mesh.detail) return;
    for (const x of [1, -1]) { box(mesh, [x * 0.07 * s, y + 0.03 * s, z - 0.185 * s], [0.018 * s, 0.24 * s, 0.012 * s], c.trim, { round: 0.003 * s, bind });
      box(mesh, [x * 0.07 * s, y + 0.02 * s, z - 0.192 * s], [0.03 * s, 0.024 * s, 0.012 * s], c.metal, { round: 0.003 * s, bind }); }
    tube(mesh, [[0.03 * s, y + 0.21 * s, z - 0.05 * s], [0, y + 0.255 * s, z - 0.05 * s], [-0.03 * s, y + 0.21 * s, z - 0.05 * s]], 0.007 * s, c.trim, { sides: 5, bind });
    mesh.inside([0, 1, 0, -1, 0, 0, 0, 0, 1, 0.16 * s, y - 0.21 * s, z - 0.09 * s],
      () => rod(mesh, [0, 0, 0], 0.045 * s, 0.32 * s, look('#8b8f6a', 'cloth', { wear: 0.3 }), { sides: 10, round: 0.012 * s, bind }));
  },
};
export function wearPack(mesh, body, model, out) {
  if (model.pack === 'none') return;
  const { wear } = model;
  const material = { quiver: 'leather', satchel: 'leather', tank: 'painted' }[model.pack] ?? 'cloth';
  PACKS[model.pack](mesh, body, look(model.pack_colour, material, { wear }),
    { trim: look(shade(blend(rgb(model.trim), [60, 50, 44], 0.35), 0.8), 'leather', { wear }), metal: look('#c4b48a', 'metal', { wear }) }, out);
}
