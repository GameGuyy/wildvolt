// Colours and materials. A look is what one corner of a triangle is made of: red, green, blue, then four numbers that
// the shader understands: [kind + 16 * wear, shine, metal, glow], each from 0 to 255.
import { clamp, mix } from '../src/maths.mjs';

/** What the shader paints on a surface: weave, grain, brushed lines and so on. */
export const KINDS = ['plain', 'skin', 'cloth', 'leather', 'metal', 'wood', 'stone', 'fur', 'leaf', 'glass', 'scales', 'eye', 'brick', 'glow', 'coat', 'plank'];
const kind = (name) => KINDS.indexOf(name);

/** Words for the language: [kind, shine, metal, glow]. */
export const MATERIALS = {
  plain: [kind('plain'), 60, 0, 0],
  painted: [kind('plain'), 150, 0, 0],
  plastic: [kind('plain'), 110, 0, 0],
  rubber: [kind('plain'), 30, 0, 0],
  cloth: [kind('cloth'), 14, 0, 0],
  leather: [kind('leather'), 90, 0, 0],
  metal: [kind('metal'), 170, 255, 0],
  steel: [kind('metal'), 215, 255, 0],
  wood: [kind('wood'), 50, 0, 0],
  plank: [kind('plank'), 50, 0, 0], // wood whose grain runs across, along x
  stone: [kind('stone'), 16, 0, 0],
  brick: [kind('brick'), 12, 0, 0],
  glass: [kind('glass'), 255, 0, 0],
  skin: [kind('skin'), 46, 0, 0],
  hair: [kind('fur'), 74, 0, 0],
  fur: [kind('coat'), 16, 0, 0],
  leaf: [kind('leaf'), 45, 0, 0],
  scales: [kind('scales'), 100, 0, 0],
  bone: [kind('plain'), 80, 0, 0],
  glow: [kind('glow'), 40, 0, 255],
  eye: [kind('eye'), 255, 0, 0],
};

export const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const byte = (x) => Math.round(clamp(x, 0, 255));
export const hex = (c) => `#${c.map((v) => byte(v).toString(16).padStart(2, '0')).join('')}`;
export const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** Darker below 1 and lighter above, leaning a little to the cool side in the dark, as paint does. */
export const shade = (c, k) => (k <= 1 ? [c[0] * k, c[1] * mix(k, 1, 0.04), c[2] * mix(k, 1, 0.1)] : blend(c, [255, 250, 240], k - 1));
export const bright = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;

const NO_WEAR = new Set(['glass', 'glow', 'eye']);
/** One look. `wear` from 0 to 1 is how used it is. */
export function look(colour, material = 'plain', { wear = 0, shine = null, glow = null } = {}) {
  const c = typeof colour === 'string' ? rgb(colour) : colour;
  const [k, s, m, g] = MATERIALS[material];
  return [byte(c[0]), byte(c[1]), byte(c[2]), k + 16 * Math.round(clamp(NO_WEAR.has(material) ? 0 : wear, 0, 1) * 15), byte(shine ?? s), m, byte(glow ?? g)];
}
/** The same material in another colour. */
export const recolour = (from, colour) => [...colour.map(byte), ...from.slice(3)];
/** The same look, darker or lighter. */
export const tone = (from, k) => recolour(from, shade(from, k));
