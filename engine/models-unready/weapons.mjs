// Weapons. The hand closes at the origin; guns point along z, blades stand along y with their edge towards z.
// Every design is made up: none follows a real maker's gun.
import { cos, mix, sin } from '../core/maths.mjs';
import { arc, ball, blade, box, extrude, hoop, lathe, rod, tube } from '../core/models/shapes.mjs';
import { tone } from '../core/models/looks.mjs';
import { around, forward, fromSide, handAt, paints, rightward, screws, spot } from '../core/models/kit.mjs';
import { colour, flag, num, word } from '../core/models/offer.mjs';

const GUN = { colour: colour('#59616c'), second_colour: colour('#2b2f35'), trim: colour('#c8973a'), glow: colour('#4fd8ff'), length: num(1, 0.6, 1.6), wear: num(0.2, 0, 1) };
const EDGE = { colour: colour('#c3ccd6'), grip_colour: colour('#4a3222'), trim: colour('#c8973a'), glow: colour('#4fd8ff'), glowing: flag('no'), length: num(1, 0.5, 1.8), wear: num(0.25, 0, 1) };

const UP = [0, 1, 0.24]; // the way a pistol grip leans
const PISTOL_HOLD = handAt([0, -0.045, -0.008], UP, [0, -0.24, 1]);
/** The other hand under a barrel. */
const under = (z, y) => handAt([0, y, z], [-0.35, 0.15, 1], [0.75, 0.22, 0.42]);
const HANDLE = handAt([0, 0, 0], [0, 1, 0], [0, 0, 1]);

/** A slab seen from the side, from its [z, y] outline. */
const slab = (mesh, line, thick, l, o = {}) => fromSide(mesh, o.x ?? 0, () => extrude(mesh, line, thick, l, o));
const pipe = (mesh, y, from, to, r, l, o = {}) => forward(mesh, [o.x ?? 0, y, from], () => rod(mesh, [0, 0, 0], r, to - from, l, { sides: 12, ...o }));
/** An open pipe end: a dark hole at the front. */
function muzzle(mesh, y, z, r, l, dark) { if (mesh.detail < 2) forward(mesh, [0, y, z], () => lathe(mesh, [0, 0, 0], [[r, -0.002], [r, 0.0015], [r * 0.62, 0.0015], [r * 0.58, -0.001]], (i) => (i === 0 ? l : i === 1 ? tone(l, 1.15) : dark), { sides: 12, crease: 0.4 })); if (mesh.detail < 2) forward(mesh, [0, y, z], () => rod(mesh, [0, -0.001, 0], r * 0.6, 0.0018, dark, { sides: 10, round: 0 })); }

function pistolGrip(mesh, l, back, { tall = 0.105, deep = 0.042, wide = 0.030 } = {}) {
  slab(mesh, [[-deep * 0.62, 0.012], [-deep * 0.62 - tall * 0.24, -tall], [deep * 0.42 - tall * 0.27, -tall - 0.004], [deep * 0.52, -0.03], [deep * 0.6, 0.012]], wide, l, { bevel: 0.007 });
  if (!mesh.detail) for (let i = 0; i < 5; i++) { const y = -0.024 - i * 0.014; box(mesh, [0, y, -0.004 + y * 0.24], [wide + 0.003, 0.005, deep * 0.72], back, { round: 0.001 }); }
}
function guard(mesh, l, z0 = 0.024, z1 = 0.082, y = 0.004, low = -0.040) {
  if (mesh.detail === 2) return;
  tube(mesh, [[0, y, z1], [0, low * 0.6, z1 + 0.002], [0, low, mix(z0, z1, 0.62)], [0, low, mix(z0, z1, 0.2)], [0, low * 0.8, z0 - 0.004]], 0.0052, l, { sides: 4, steps: 2, flat: 1.6, hint: [1, 0, 0] });
  if (!mesh.detail) tube(mesh, [[0, y, mix(z0, z1, 0.45)], [0, low * 0.45, mix(z0, z1, 0.42)], [0, low * 0.72, mix(z0, z1, 0.58)]], 0.0038, tone(l, 0.8), { sides: 4, steps: 2 });
}
function rail(mesh, y, from, to, l, wide = 0.022) {
  box(mesh, [0, y, (from + to) / 2], [wide, 0.008, to - from], l, { round: 0.002 });
  if (mesh.detail) return;
  const n = Math.round((to - from) / 0.02);
  for (let i = 0; i < n; i++) box(mesh, [0, y + 0.0055, from + (i + 0.5) * ((to - from) / n)], [wide, 0.006, 0.010], l, { round: 0.0012 });
}
function magazine(mesh, l, z, y, { tall = 0.15, deep = 0.052, wide = 0.024, bend = 0.02, dark } = {}) {
  const n = 4;
  const side = (offset, back) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [z + offset + bend * t * t + (back ? 0 : 0), y - tall * t]; });
  slab(mesh, [...side(deep / 2), ...side(-deep / 2).reverse()], wide, l, { bevel: 0.004 });
  if (!mesh.detail) { slab(mesh, [[z + deep / 2 + bend + 0.004, y - tall], [z - deep / 2 + bend - 0.004, y - tall + 0.002], [z - deep / 2 + bend - 0.004, y - tall - 0.011], [z + deep / 2 + bend + 0.004, y - tall - 0.013]], wide + 0.005, dark, { bevel: 0.003 }); for (const t of [0.3, 0.5, 0.7]) box(mesh, [0, y - tall * t, z + bend * t * t], [wide + 0.0025, 0.005, deep * 0.62], tone(l, 0.72), { round: 0.001 }); }
}
function sights(mesh, kind, y, from, to, l, c, k = 1) {
  if (kind === 'none') return;
  if (kind === 'iron') {
    if (mesh.detail === 2) return;
    box(mesh, [0, y + 0.012 * k, to - 0.012], [0.006, 0.024 * k, 0.012], l, { taper: [0.7, 0.6] });
    for (const s of [1, -1]) box(mesh, [s * 0.0075, y + 0.010 * k, from + 0.014], [0.006, 0.020 * k, 0.014], l);
    return;
  }
  const z = mix(from, to, 0.42);
  if (kind === 'dot') { // an open window with a point of light
    box(mesh, [0, y + 0.009, z], [0.030, 0.018, 0.058], l, { round: 0.004 });
    if (mesh.detail === 2) return;
    for (const s of [1, -1]) box(mesh, [s * 0.0185, y + 0.031, z + 0.012], [0.005, 0.030, 0.018], l, { round: 0.002, taper: [1, 0.6] });
    box(mesh, [0, y + 0.047, z + 0.012], [0.042, 0.005, 0.014], l, { round: 0.002 });
    box(mesh, [0, y + 0.032, z + 0.014], [0.033, 0.026, 0.003], c.glass, { round: 0 });
    if (!mesh.detail) ball(mesh, [0, y + 0.032, z + 0.0115], 0.0022, c.glow, { sides: 6 });
    return;
  }
  const long = kind === 'long' ? 0.26 : 0.15;
  const r = kind === 'long' ? 0.019 : 0.017;
  const h = y + 0.036;
  forward(mesh, [0, h, z - long / 2], () => lathe(mesh, [0, 0, 0], [[r * 1.12, 0], [r * 1.18, 0.004], [r * 1.18, 0.030], [r * 0.82, 0.042], [r * 0.82, long * 0.62], [r * 1.38, long * 0.76], [r * 1.42, long * 0.8], [r * 1.42, long]], l, { sides: 14 }));
  for (const end of [z - long / 2 - 0.0005, z + long / 2 - 0.0012]) forward(mesh, [0, h, end], () => rod(mesh, [0, 0, 0], end > z ? r * 1.25 : r * 0.95, 0.002, c.glass, { sides: 12, round: 0 }));
  if (mesh.detail) return;
  for (const d of [-0.26, 0.2]) { box(mesh, [0, y + 0.014, z + long * d], [0.024, 0.026, 0.016], tone(l, 0.8)); forward(mesh, [0, h, z + long * d - 0.008], () => rod(mesh, [0, 0, 0], r * 1.0, 0.016, tone(l, 0.8), { sides: 12, round: 0.002 })); }
  rod(mesh, [0, h + r * 0.6, z], 0.009, 0.016, l, { sides: 10 }); rightward(mesh, [r * 0.6, h, z], () => rod(mesh, [0, 0, 0], 0.009, 0.014, l, { sides: 10 }));
}
/** The colours of a gun. */
function gunPaints(m) {
  const p = paints(m);
  return { body: p(m.colour, 'metal'), dark: p(m.second_colour, 'plastic'), steel: p('#4c525b', 'steel'), trim: p(m.trim, 'metal'), brass: p('#c9963f', 'metal'), glow: p(m.glow, 'glow'), glass: p('#243a52', 'glass'), hole: p('#08090b', 'rubber'), wood: p(m.second_colour, 'wood') };
}

const pistol = {
  fields: { ...GUN, length: num(1, 0.7, 1.5), sight: word('iron', ['none', 'iron', 'dot']), muzzle: word('plain', ['plain', 'quiet', 'brake']) },
  carry: 'pistol',
  build(mesh, m) {
    const c = gunPaints(m); const L = m.length;
    const end = 0.145 * L;
    pistolGrip(mesh, c.dark, tone(c.dark, 0.7), {});
    // Frame below, slide above.
    slab(mesh, [[-0.034, 0.010], [-0.052, 0.022], [-0.040, 0.030], [end - 0.010, 0.030], [end - 0.010, 0.010], [0.085, 0.004], [0.030, 0.002]], 0.027, c.dark, { bevel: 0.004 });
    slab(mesh, [[-0.046, 0.030], [-0.050, 0.040], [-0.044, 0.062], [end - 0.004, 0.062], [end, 0.052], [end, 0.030]], 0.0295, c.body, { bevel: 0.005 });
    if (!mesh.detail) {
      for (let i = 0; i < 5; i++) for (const z of [-0.036 + i * 0.008, end - 0.052 + i * 0.008]) box(mesh, [0, 0.047, z], [0.0312, 0.022, 0.0032], tone(c.body, 0.62), { round: 0.0006 });
      box(mesh, [0.0045, 0.0585, 0.040], [0.0225, 0.010, 0.036], tone(c.steel, 0.8), { round: 0.002 });
      screws(mesh, 0.0137, [[0.012, 0.016], [0.076, 0.018]], c.steel, 0.003);
      box(mesh, [0, 0.020, 0.05], [0.029, 0.004, 0.018], c.trim, { round: 0.001 });
    }
    guard(mesh, c.dark);
    slab(mesh, [[-0.052, -0.103], [0.000, -0.108], [0.001, -0.118], [-0.056, -0.114]], 0.031, c.body, { bevel: 0.003 });
    sights(mesh, m.sight, 0.062, -0.046, end, c.steel, c, 0.45);
    let tip = end;
    if (m.muzzle === 'plain') { pipe(mesh, 0.046, end - 0.004, end + 0.004, 0.0085, c.steel); tip = end + 0.004; }
    if (m.muzzle === 'quiet') { tip = end + 0.13; pipe(mesh, 0.046, end, tip, 0.0165, c.steel, { sides: 14 }); if (!mesh.detail) for (const z of [0.03, 0.06, 0.09]) pipe(mesh, 0.046, end + z, end + z + 0.003, 0.0170, c.hole, { round: 0 }); }
    if (m.muzzle === 'brake') { tip = end + 0.034; box(mesh, [0, 0.046, end + 0.017], [0.027, 0.031, 0.034], c.steel, { round: 0.004 }); for (const z of [0.010, 0.023]) box(mesh, [0, 0.050, end + z], [0.0285, 0.014, 0.006], c.hole, { round: 0 }); }
    muzzle(mesh, 0.046, tip, m.muzzle === 'quiet' ? 0.013 : 0.008, c.steel, c.hole);
    return { grip: PISTOL_HOLD, support: handAt([-0.006, -0.050, 0.004], [-0.1, 1, 0.3], [0.45, -0.25, 1]), muzzle: spot([0, 0.046, tip]), eject: spot([0.018, 0.056, 0.04], [1, 0.6, -0.2]) };
  },
};
const revolver = {
  fields: { ...GUN, second_colour: colour('#6a4128'), length: num(1, 0.6, 1.8) }, carry: 'pistol',
  build(mesh, m) {
    const c = gunPaints(m); const end = 0.10 + 0.10 * m.length;
    slab(mesh, [[-0.030, 0.034], [-0.046, 0.010], [-0.050, -0.030], [-0.066, -0.080], [-0.060, -0.104], [-0.026, -0.104], [-0.016, -0.080], [-0.006, -0.040], [0.012, -0.010], [0.016, 0.014]], 0.030, c.wood, { bevel: 0.009 });
    slab(mesh, [[-0.034, 0.030], [-0.036, 0.052], [-0.020, 0.064], [0.086, 0.066], [0.086, 0.050], [0.026, 0.048], [0.026, 0.012], [0.086, 0.012], [0.086, 0.002], [0.010, 0.0]], 0.020, c.body, { bevel: 0.004 });
    forward(mesh, [0, 0.031, 0.026], () => { rod(mesh, [0, 0, 0], 0.0225, 0.052, c.steel, { sides: 18, round: 0.003 }); if (!mesh.detail) around(mesh, 6, () => box(mesh, [0, 0.032, 0.0215], [0.007, 0.042, 0.006], tone(c.steel, 0.55), { round: 0.002 }), 30, 390); });
    pipe(mesh, 0.050, 0.080, end, 0.0105, c.body, { sides: 10 });
    slab(mesh, [[0.082, 0.040], [0.086, 0.026], [end * 0.86, 0.030], [end * 0.92, 0.042]], 0.013, c.body, { bevel: 0.003 });
    slab(mesh, [[0.080, 0.058], [0.082, 0.067], [end - 0.004, 0.066], [end - 0.004, 0.058]], 0.009, tone(c.body, 0.85), { bevel: 0.002 });
    slab(mesh, [[end - 0.024, 0.064], [end - 0.010, 0.077], [end - 0.006, 0.077], [end - 0.006, 0.064]], 0.005, c.trim, { bevel: 0.001 });
    slab(mesh, [[-0.034, 0.046], [-0.058, 0.066], [-0.054, 0.073], [-0.030, 0.062]], 0.009, c.steel, { bevel: 0.002 });
    guard(mesh, c.body, 0.016, 0.066, 0.002, -0.036);
    screws(mesh, 0.0102, [[0.004, 0.030], [-0.020, 0.046]], c.trim, 0.0035);
    muzzle(mesh, 0.050, end, 0.0105, c.body, c.hole);
    return { grip: PISTOL_HOLD, support: handAt([-0.006, -0.050, 0.004], [-0.1, 1, 0.3], [0.45, -0.25, 1]), muzzle: spot([0, 0.050, end]) };
  },
};

const LONG = {
  ...GUN, stock: word('solid', ['none', 'solid', 'open', 'wood']), sight: word('dot', ['none', 'iron', 'dot', 'short', 'long']),
  magazine: word('curved', ['none', 'straight', 'curved', 'drum', 'box']), muzzle: word('brake', ['plain', 'quiet', 'brake']), front_grip: flag('no'),
};
function stock(mesh, kind, c, z, y, long = 0.24) {
  if (kind === 'none') { box(mesh, [0, y, z - 0.006], [0.036, 0.052, 0.014], c.dark); return; }
  const end = z - long;
  if (kind === 'open') {
    for (const s of [1, -1]) tube(mesh, [[s * 0.012, y + 0.016, z + 0.01], [s * 0.012, y + 0.014, end + 0.02]], 0.006, c.steel, { sides: 6, steps: 1 });
    tube(mesh, [[0, y - 0.012, z + 0.01], [0, y - 0.05, end + 0.03]], 0.0065, c.steel, { sides: 6, steps: 1 });
  } else {
    const l = kind === 'wood' ? c.wood : c.dark;
    slab(mesh, [[z + 0.01, y + 0.026], [z - long * 0.3, y + 0.022], [end + 0.014, y + 0.026], [end + 0.010, y - 0.088], [end + 0.045, y - 0.086], [z - long * 0.45, y - 0.034], [z + 0.01, y - 0.024]], 0.034, l, { bevel: 0.009 });
    if (!mesh.detail && kind === 'solid') { slab(mesh, [[z - long * 0.35, y + 0.030], [end + 0.03, y + 0.034], [end + 0.03, y + 0.022], [z - long * 0.35, y + 0.016]], 0.038, tone(l, 1.25), { bevel: 0.005 }); box(mesh, [0, y - 0.03, end + 0.055], [0.0355, 0.026, 0.03], c.hole, { round: 0.004 }); }
  }
  slab(mesh, [[end + 0.014, y + 0.032], [end, y + 0.026], [end - 0.004, y - 0.094], [end + 0.014, y - 0.092]], 0.038, c.hole, { bevel: 0.006 });
}
/** Rifles, submachine guns, shotguns and the like share one maker with different measures. */
function longGun(mesh, m, o) {
  const c = gunPaints(m); const k = m.length;
  const { deep = 0.27, tall = 0.066, wide = 0.040, fore = 0.22, barrel = 0.20, thick = 0.0115, y = 0.050, foreWide = 0.042, foreTall = 0.050 } = o;
  const back = -0.075; const front = back + deep; const foreEnd = front + fore * k; const tip0 = foreEnd + barrel * k;
  const top = y + tall / 2; const low = y - tall / 2;
  pistolGrip(mesh, m.stock === 'wood' ? c.wood : c.dark, tone(c.dark, 0.7), { wide: 0.032, tall: 0.110 });
  guard(mesh, c.dark, 0.026, 0.090, low + 0.006, -0.036);
  // The body in two parts, with the lower one a step narrower.
  slab(mesh, [[back, y - 0.004], [back - 0.008, y + 0.012], [back + 0.012, top], [front, top], [front, y - 0.004]], wide, c.body, { bevel: 0.006 });
  slab(mesh, [[back + 0.004, y - 0.004], [front - 0.004, y - 0.004], [front - 0.010, low - 0.006], [front - 0.090, low - 0.012], [0.09, low], [back + 0.024, low + 0.004]], wide - 0.005, tone(c.body, 0.82), { bevel: 0.005 });
  if (!mesh.detail) {
    box(mesh, [wide / 2, y + 0.012, 0.085], [0.004, 0.018, 0.062], c.hole, { round: 0.001 }); box(mesh, [wide / 2 + 0.0012, y + 0.012, 0.078], [0.004, 0.013, 0.040], c.steel, { round: 0.001 });
    rightward(mesh, [wide / 2 - 0.004, y + 0.024, 0.018], () => rod(mesh, [0, 0, 0], 0.0055, 0.024, c.steel, { sides: 8 }));
    screws(mesh, wide / 2, [[back + 0.022, y + 0.006], [front - 0.018, y + 0.006]], c.steel); screws(mesh, wide / 2 - 0.0025, [[0.004, y - 0.016], [front - 0.016, y - 0.018]], c.steel, 0.0045);
    box(mesh, [0, y - 0.0035, (back + front) / 2], [wide + 0.0015, 0.003, deep * 0.8], c.trim, { round: 0.0006 });
  }
  // The part that the other hand holds.
  const f = o.pump ? 'pump' : m.stock === 'wood' ? 'wood' : 'vents';
  const foreLook = f === 'wood' ? c.wood : c.dark;
  if (f === 'pump') {
    pipe(mesh, y + 0.012, front - 0.01, tip0, thick, c.steel); pipe(mesh, y - 0.018, front - 0.01, tip0 - 0.04 * k, thick * 0.95, c.body);
    const [a, b] = [front + 0.05 * k, foreEnd - 0.01];
    forward(mesh, [0, y - 0.018, a], () => { rod(mesh, [0, 0, 0], 0.0235, b - a, m.stock === 'wood' ? c.wood : c.dark, { sides: 10, round: 0.006 }); if (!mesh.detail) for (let i = 0; i < 6; i++) rod(mesh, [0, 0.016 + i * ((b - a - 0.03) / 5.5), 0], 0.0246, 0.006, tone(c.dark, 0.7), { sides: 10, round: 0.001 }); });
    box(mesh, [0, y - 0.003, tip0 - 0.06 * k], [0.022, 0.046, 0.016], c.steel);
  } else {
    slab(mesh, [[front - 0.004, y + 0.022], [foreEnd - 0.006, y + 0.018], [foreEnd, y + 0.010], [foreEnd, y - foreTall / 2 + 0.006], [foreEnd - 0.010, y - foreTall / 2], [front - 0.004, y - foreTall / 2 - 0.004]], foreWide, foreLook, { bevel: 0.009 });
    if (!mesh.detail && f === 'vents') { const n = Math.max(2, Math.round((fore * k) / 0.045)); for (let i = 0; i < n; i++) slab(mesh, [[0, 0.007], [0.022, 0.007], [0.028, -0.007], [0.006, -0.007]].map(([z, h]) => [front + 0.012 + z + i * ((fore * k - 0.03) / n), y + h - 0.002]), foreWide + 0.0012, c.hole, { bevel: 0.0004 }); }
    pipe(mesh, y + 0.004, foreEnd - 0.01, tip0, thick, c.steel);
    if (!mesh.detail) pipe(mesh, y + 0.004, foreEnd + barrel * k * 0.35, foreEnd + barrel * k * 0.35 + 0.022, thick * 1.45, c.body);
  }
  if (!o.pump || m.sight !== 'none') rail(mesh, top + 0.002, back + 0.03, o.pump ? front - 0.02 : foreEnd - 0.02, c.dark);
  sights(mesh, m.sight, top + 0.006, back + 0.03, m.sight === 'iron' ? (o.pump ? front : foreEnd) - 0.02 : front, c.dark, c);
  stock(mesh, m.stock, c, back, y, o.stockLong ?? 0.24);
  const zm = o.magazineAt ?? 0.135;
  if (m.magazine === 'curved' || m.magazine === 'straight') magazine(mesh, c.dark, zm, low + 0.004, { bend: m.magazine === 'curved' ? 0.036 : 0.004, tall: o.magTall ?? 0.15, dark: c.body });
  if (m.magazine === 'box') { box(mesh, [-0.006, low - 0.045, zm], [0.075, 0.10, 0.10], tone(c.body, 0.9), { round: 0.008 }); if (!mesh.detail) for (let i = 0; i < 5; i++) forward(mesh, [-0.030 + i * 0.002, y - 0.035 + i * 0.012, zm - 0.022], () => rod(mesh, [0, 0, 0], 0.0055, 0.05, c.brass, { sides: 6, top: 0.004 })); }
  if (m.magazine === 'drum') { box(mesh, [0, low - 0.01, zm], [0.024, 0.05, 0.046], c.dark); forward(mesh, [0, low - 0.066, zm - 0.028], () => { rod(mesh, [0, 0, 0], 0.056, 0.056, c.dark, { sides: 20, round: 0.006 }); if (!mesh.detail) { rod(mesh, [0, 0.050, 0], 0.036, 0.009, c.body, { sides: 16, round: 0.002 }); rod(mesh, [0, 0.055, 0], 0.012, 0.008, c.trim, { sides: 8 }); } }); }
  if (m.front_grip && !o.pump) slab(mesh, [[front + 0.06, y - 0.02], [front + 0.052, y - 0.105], [front + 0.082, y - 0.108], [front + 0.092, y - 0.02]], 0.026, c.dark, { bevel: 0.007 });
  const by = o.pump ? y + 0.012 : y + 0.004;
  let tip = tip0;
  if (m.muzzle === 'brake') { tip = tip0 + 0.045; pipe(mesh, by, tip0 - 0.012, tip, thick * 1.6, c.body, { sides: 10 }); if (!mesh.detail) for (const z of [0.004, 0.018]) box(mesh, [0, by, tip0 + z], [thick * 3.3, 0.009, 0.007], c.hole, { round: 0 }); }
  if (m.muzzle === 'quiet') { tip = tip0 + 0.15; pipe(mesh, by, tip0 - 0.03, tip, thick * 1.95, c.dark, { sides: 14 }); }
  muzzle(mesh, by, tip, m.muzzle === 'plain' ? thick : thick * 1.5, c.steel, c.hole);
  if (o.legs && mesh.detail < 2) for (const s of [1, -1]) { tube(mesh, [[s * 0.010, y - 0.012, foreEnd + 0.02], [s * 0.055, y - 0.155, foreEnd + 0.045]], 0.006, c.steel, { sides: 6, steps: 1 }); box(mesh, [s * 0.056, y - 0.16, foreEnd + 0.046], [0.018, 0.012, 0.024], c.hole); }
  return {
    grip: PISTOL_HOLD, support: m.front_grip && !o.pump ? handAt([0, y - 0.066, front + 0.072], [0, 1, -0.05], [0.25, 0.05, 1]) : under(mix(front, foreEnd, o.pump ? 0.6 : 0.55), (o.pump ? y - 0.030 : y - foreTall / 2) + 0.006),
    muzzle: spot([0, by, tip]), eject: spot([wide / 2 + 0.01, y + 0.012, 0.085], [1, 0.5, -0.3]), butt: spot([0, y - 0.03, back - 0.24]),
  };
}
const longField = (o) => ({ ...LONG, ...o });
const rifle = { fields: longField({}), carry: 'rifle', build: (mesh, m) => longGun(mesh, m, {}) };
const smg = { fields: longField({ stock: word('open', LONG.stock.words), magazine: word('straight', LONG.magazine.words) }), carry: 'rifle', build: (mesh, m) => longGun(mesh, m, { deep: 0.235, fore: 0.10, barrel: 0.07, tall: 0.062, magTall: 0.17, stockLong: 0.19 }) };
const shotgun = { fields: longField({ stock: word('wood', LONG.stock.words), second_colour: colour('#7a4a2a'), sight: word('iron', LONG.sight.words), magazine: word('none', LONG.magazine.words), muzzle: word('plain', LONG.muzzle.words) }), carry: 'rifle', build: (mesh, m) => longGun(mesh, m, { deep: 0.22, fore: 0.24, barrel: 0.16, thick: 0.0145, pump: true, stockLong: 0.27 }) };
const sniper = { fields: longField({ sight: word('long', LONG.sight.words), magazine: word('straight', LONG.magazine.words) }), carry: 'rifle', build: (mesh, m) => longGun(mesh, m, { deep: 0.30, fore: 0.24, barrel: 0.40, thick: 0.0125, magTall: 0.075, stockLong: 0.29, legs: true }) };
const machine_gun = { fields: longField({ magazine: word('box', LONG.magazine.words), sight: word('iron', LONG.sight.words) }), carry: 'rifle', build: (mesh, m) => longGun(mesh, m, { deep: 0.33, tall: 0.082, wide: 0.052, fore: 0.20, barrel: 0.30, thick: 0.0155, foreWide: 0.055, foreTall: 0.060, legs: true, stockLong: 0.25 }) };

const launcher = {
  fields: { ...GUN, colour: colour('#59623f') }, carry: 'launcher',
  build(mesh, m) {
    const c = gunPaints(m); const k = m.length; const y = 0.125; const a = -0.50 * k; const b = 0.48 * k;
    const p = paints(m); const body = p(m.colour, 'painted');
    pistolGrip(mesh, c.dark, tone(c.dark, 0.7), { tall: 0.115 }); guard(mesh, c.dark, 0.026, 0.090, 0.03, -0.034);
    slab(mesh, [[-0.05, 0.004], [-0.06, 0.075], [0.14, 0.075], [0.12, 0.028], [0.09, 0.006]], 0.034, c.dark, { bevel: 0.006 });
    forward(mesh, [0, y, a], () => lathe(mesh, [0, 0, 0], [[0.085, 0], [0.088, 0.01], [0.062, 0.10], [0.058, 0.12], [0.058, 0.40 * k], [0.064, 0.41 * k], [0.064, 0.52 * k], [0.058, 0.53 * k], [0.058, b - a - 0.09], [0.070, b - a - 0.08], [0.072, b - a - 0.01], [0.070, b - a]], (i) => (i === 5 || i === 9 ? tone(body, 0.72) : body), { sides: 20 }));
    muzzle(mesh, y, b, 0.071, tone(body, 0.8), c.hole);
    forward(mesh, [0, y, b - 0.02], () => lathe(mesh, [0, 0, 0], [[0.040, 0], [0.046, 0.03], [0.034, 0.10], [0.012, 0.15], [0, 0.155]], (i) => (i < 1 ? c.dark : i < 2 ? c.trim : p('#b8402c', 'painted')), { sides: 14 }));
    if (!mesh.detail) { for (const z of [-0.02, 0.18]) forward(mesh, [0, y, z], () => rod(mesh, [0, 0, 0], 0.0605, 0.014, c.trim, { sides: 20, round: 0.002 })); forward(mesh, [0, y, a - 0.002], () => rod(mesh, [0, 0, 0], 0.066, 0.004, c.hole, { sides: 16, round: 0 })); }
    box(mesh, [-0.075, y + 0.055, 0.10], [0.05, 0.075, 0.10], c.dark, { round: 0.008 }); forward(mesh, [-0.075, y + 0.062, 0.149], () => rod(mesh, [0, 0, 0], 0.018, 0.003, c.glass, { sides: 12, round: 0 }));
    slab(mesh, [[0.23, 0.07], [0.215, -0.040], [0.248, -0.042], [0.262, 0.07]], 0.030, c.dark, { bevel: 0.008 });
    return { grip: PISTOL_HOLD, support: handAt([0, 0.005, 0.238], [0, 1, 0], [0.25, 0.05, 1]), muzzle: spot([0, y, b + 0.13]), exhaust: spot([0, y, a], [0, 0, -1]) };
  },
};
/** Guns that throw light: smooth shells, coils and a glowing cell. */
function energy(mesh, m, long) {
  const c = gunPaints(m); const p = paints(m); const shell = p(m.colour, 'painted'); const k = m.length;
  const end = (long ? 0.56 : 0.20) * k; const y = long ? 0.056 : 0.046; const h = long ? 0.040 : 0.032;
  pistolGrip(mesh, c.dark, tone(c.dark, 0.7), {}); guard(mesh, c.dark, 0.026, 0.084, 0.012, -0.036);
  const back = long ? -0.26 : -0.062;
  slab(mesh, long
    ? [[back, y + 0.026], [back + 0.01, y - 0.075], [back + 0.05, y - 0.075], [-0.08, y - 0.030], [0.02, y - h], [end * 0.42, y - h - 0.004], [end * 0.62, y - 0.016], [end * 0.64, y + 0.018], [end * 0.4, y + h + 0.004], [-0.05, y + h], [-0.12, y + 0.022]]
    : [[back, y + 0.008], [back + 0.012, y - 0.020], [0.030, y - h - 0.004], [end * 0.62, y - 0.022], [end * 0.7, y - 0.010], [end * 0.7, y + 0.014], [end * 0.5, y + h - 0.004], [-0.02, y + h], [-0.05, y + 0.026]], long ? 0.050 : 0.038, shell, { bevel: 0.012 });
  slab(mesh, [[-0.03, y - 0.004], [-0.02, y + 0.012], [end * 0.5, y + 0.012], [end * 0.56, y - 0.004]], (long ? 0.050 : 0.038) + 0.004, c.dark, { bevel: 0.003 });
  if (mesh.detail < 2) slab(mesh, [[0.0, y + 0.001], [0.006, y + 0.008], [end * 0.46, y + 0.008], [end * 0.50, y + 0.001]], (long ? 0.050 : 0.038) + 0.0065, c.glow, { bevel: 0.001 });
  pipe(mesh, y, end * 0.6, end, 0.0125, c.steel);
  const coils = mesh.detail === 2 ? 1 : long ? 4 : 3;
  for (let i = 0; i < coils; i++) { const z = mix(end * 0.72, end * 0.95, coils > 1 ? i / (coils - 1) : 0.5); pipe(mesh, y, z, z + 0.010, 0.024 - i * 0.002, i % 2 ? c.glow : c.dark, { sides: 14, round: 0.002 }); }
  forward(mesh, [0, y, end], () => ball(mesh, [0, 0, 0], 0.0145, c.glow, { sides: 10 }));
  if (long) { rail(mesh, y + h + 0.004, -0.04, end * 0.36, c.dark); sights(mesh, 'dot', y + h + 0.008, -0.04, end * 0.36, c.dark, c); if (mesh.detail < 2) forward(mesh, [0, y - h - 0.018, 0.10], () => { rod(mesh, [0, 0, 0], 0.019, 0.07, c.glow, { sides: 12, round: 0.005 }); rod(mesh, [0, -0.008, 0], 0.0215, 0.014, c.dark, { sides: 12 }); rod(mesh, [0, 0.062, 0], 0.0215, 0.014, c.dark, { sides: 12 }); }); } else if (!mesh.detail) tube(mesh, [[0, y + h - 0.004, -0.02], [0, y + h + 0.018, 0.02], [0, y + h - 0.006, end * 0.5]], 0.005, c.trim, { sides: 6, steps: 3 });
  return { grip: PISTOL_HOLD, support: long ? under(end * 0.52, y - h * 0.7) : handAt([-0.006, -0.050, 0.004], [-0.1, 1, 0.3], [0.45, -0.25, 1]), muzzle: spot([0, y, end + 0.02]) };
}
const blaster = { fields: { ...GUN, colour: colour('#dfe4ea') }, carry: 'pistol', build: (mesh, m) => energy(mesh, m, false) };
const ray_rifle = { fields: { ...GUN, colour: colour('#dfe4ea') }, carry: 'rifle', build: (mesh, m) => energy(mesh, m, true) };

// ---- Blades and blunt things ----

function edgePaints(m) {
  const p = paints(m);
  const steel = m.glowing ? p(m.glow, 'glow') : p(m.colour, 'steel');
  return { steel, edge: m.glowing ? tone(steel, 1.3) : tone(steel, 1.18), wrap: p(m.grip_colour, 'leather'), wood: p(m.grip_colour, 'wood'), trim: p(m.trim, 'metal'), glow: p(m.glow, 'glow'), dark: p('#2a2c31', 'metal'), p };
}
function wrapped(mesh, l, from, to, r = 0.0145) {
  tube(mesh, [[0, from, 0], [0, (from + to) / 2, 0], [0, to, 0]], [r * 0.92, r * 1.08, r * 0.95], l, { sides: 10, steps: 1, flat: 1.25 });
  if (mesh.detail) return;
  const n = Math.round((to - from) / 0.02);
  for (let i = 0; i < n; i++) { const y = from + ((i + 0.5) * (to - from)) / n; mesh.inside([1, 0.10, 0, -0.10, 1, 0, 0, 0, 1, 0, y, 0], () => lathe(mesh, [0, 0, 0], [[r * 1.0, -0.007], [r * 1.13, 0], [r * 1.0, 0.007]], tone(l, 0.84), { sides: 10, wide: 1.22, crease: 0 })); }
}
/** A flat blade up the y axis from [y, front, back] stations, thick in its middle and sharp at its edges. */
function edged(mesh, stations, thick, l, edge, ridge = 0.5) {
  const list = mesh.detail === 2 && stations.length > 4 ? stations.filter((_, i) => i % 2 === 0 || i === stations.length - 1) : stations;
  mesh.using({ crease: 0.86 }, () => {
    const rows = list.map(([y, front, back, t = 1]) => { const mid = mix(back, front, ridge); const wide = thick * t; const f = mix(mid, front, 0.62); const b = mix(mid, back, 0.62);
      return [[0, y, front], [-wide / 2, y, f], [-wide / 2 * 0.96, y, b], [0, y, back], [wide / 2 * 0.96, y, b], [wide / 2, y, f]].map((q) => mesh.point(q)); });
    mesh.rows(rows, (_, j) => (j === 1 || j === 4 ? l : edge));
    mesh.cap(rows[0], l, false); mesh.cap(rows.at(-1), edge, true);
  });
}
const pommel = (mesh, y, l, r = 0.022) => lathe(mesh, [0, y, 0], [[0.010, 0.012], [r, 0], [r * 1.1, -0.012], [r * 0.7, -0.026], [0.006, -0.032]].reverse(), l, { sides: 12 });

const sword = {
  fields: { ...EDGE, blade: word('straight', ['straight', 'curved', 'wide', 'thin']), guard: word('cross', ['none', 'cross', 'round', 'winged']), hands: num(1, 1, 2) },
  carry: (m) => (m.hands > 1.5 ? 'heavy' : 'blade'),
  build(mesh, m) {
    const c = edgePaints(m); const two = m.hands > 1.5; const long = (two ? 1.02 : 0.74) * m.length; const low = two ? -0.21 : -0.055; const y0 = 0.066;
    wrapped(mesh, c.wrap, low, 0.056); pommel(mesh, low, c.trim, two ? 0.026 : 0.022);
    const w = { straight: 0.030, curved: 0.024, wide: 0.050, thin: 0.013 }[m.blade] * (two ? 1.18 : 1);
    const S = (t, f, b, k = 1) => [y0 + long * t, f, b, k];
    if (m.blade === 'curved') { const bow = (t) => -0.13 * long * t * t; edged(mesh, [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.88, 1].map((t) => { const wide = t < 0.7 ? mix(0.9, 1.18, t / 0.7) : mix(1.18, 0.05, ((t - 0.7) / 0.3) ** 2); return S(t, bow(t) + w * wide, bow(t) - w * (t > 0.7 ? wide * 0.7 : 0.55), t > 0.95 ? 0.3 : 1); }), 0.011, c.steel, c.edge, 0.12); }
    else if (m.blade === 'wide') edged(mesh, [S(0, w * 0.8, -w * 0.8), S(0.06, w, -w), S(0.5, w * 1.05, -w * 1.05), S(0.8, w * 1.25, -w * 1.1), S(0.9, w * 0.85, -w * 0.9, 0.8), S(1, 0.002, -0.004, 0.2)], 0.014, c.steel, c.edge);
    else edged(mesh, [S(0, w * 0.82, -w * 0.82), S(0.03, w, -w), S(0.45, w * 0.86, -w * 0.86), S(0.86, w * 0.66, -w * 0.66, 0.9), S(0.95, w * 0.36, -w * 0.36, 0.6), S(1, 0.001, -0.001, 0.2)], m.blade === 'thin' ? 0.009 : 0.013, c.steel, c.edge);
    if (mesh.detail === 0 && !m.glowing && m.blade !== 'curved' && m.blade !== 'thin') box(mesh, [0, y0 + long * 0.32, 0], [0.0142, long * 0.60, w * 0.34], tone(c.steel, 0.66), { round: 0.001 });
    if (m.guard === 'cross') { box(mesh, [0, 0.062, 0], [0.034, 0.022, 0.05], c.trim, { round: 0.005 }); for (const s of [1, -1]) { tube(mesh, [[0, 0.062, s * 0.02], [0, 0.064, s * 0.06], [0, 0.074, s * 0.096]], [0.010, 0.0085, 0.0085], c.trim, { sides: 8, steps: 2 }); ball(mesh, [0, 0.076, s * 0.100], 0.0125, c.trim, { sides: 8 }); } if (!mesh.detail) ball(mesh, [0.016, 0.062, 0], 0.009, c.glow, { sides: 8 }); }
    if (m.guard === 'round') { rod(mesh, [0, 0.056, 0], 0.046, 0.009, c.trim, { sides: 20, round: 0.003 }); box(mesh, [0, 0.072, 0], [0.016, 0.018, w * 1.9], c.dark); }
    if (m.guard === 'winged') { box(mesh, [0, 0.062, 0], [0.036, 0.026, 0.05], c.trim, { round: 0.005 }); for (const s of [1, -1]) for (const [i, k] of [[0, 1], [1, 0.72], [2, 0.48]]) blade(mesh, [[0, 0.056 + i * 0.012, s * 0.018], [0, 0.066 + i * 0.020, s * 0.075 * k], [0, 0.10 + i * 0.024, s * 0.125 * k]], 0.020, 0.007, c.trim, { hint: [1, 0, 0], root: 0.8 }); ball(mesh, [0.016, 0.064, 0], 0.011, c.glow, { sides: 8 }); ball(mesh, [-0.016, 0.064, 0], 0.011, c.glow, { sides: 8 }); }
    return { grip: HANDLE, ...(two ? { support: handAt([0, -0.145, 0], [0, 1, 0], [0, 0, 1]) } : {}), tip: spot([0, y0 + long, 0], [0, 1, 0], [0, 0, -1]), middle: spot([0, y0 + long * 0.55, 0], [0, 1, 0], [0, 0, -1]) };
  },
};
const knife = {
  fields: { ...EDGE, blade: word('straight', ['straight', 'curved', 'saw']) }, carry: 'blade',
  build(mesh, m) {
    const c = edgePaints(m); const long = 0.19 * m.length; const y = 0.056;
    wrapped(mesh, c.wrap, -0.052, 0.05, 0.0135); pommel(mesh, -0.05, c.dark, 0.016); box(mesh, [0, 0.053, 0.002], [0.020, 0.010, 0.056], c.dark, { round: 0.003 });
    const bow = m.blade === 'curved' ? -0.032 : 0;
    edged(mesh, [0, 0.12, 0.4, 0.68, 0.86, 1].map((t) => { const e = t < 0.68 ? 1 : mix(1, 0.02, ((t - 0.68) / 0.32) ** 2); return [y + long * t, bow * t * t + 0.0175 * e, bow * t * t - 0.0125 * (t < 0.6 ? 1 : mix(1, -0.6, (t - 0.6) / 0.4)), t > 0.9 ? 0.4 : 1]; }), 0.0068, c.steel, c.edge, 0.2);
    if (m.blade === 'saw' && !mesh.detail) for (let i = 0; i < 6; i++) box(mesh, [0, y + 0.018 + i * 0.012, -0.013], [0.0060, 0.006, 0.006], tone(c.steel, 0.6), { round: 0 });
    return { grip: HANDLE, tip: spot([0, y + long, 0], [0, 1, 0], [0, 0, -1]) };
  },
};
/** A long handle for two hands, `low` below the upper hand and `high` above it. */
function shaft(mesh, c, low, high, r = 0.0155) {
  tube(mesh, [[0, low, 0], [0, (low + high) / 2, 0], [0, high, 0]], [r * 1.12, r, r * 0.95], c.wood, { sides: 10, steps: 1, flat: 1.2 });
  if (mesh.detail) return;
  wrapped(mesh, c.wrap, -0.07, 0.07, r * 1.05); lathe(mesh, [0, low - 0.012, 0], [[r * 0.8, 0], [r * 1.5, 0.008], [r * 1.5, 0.03], [r * 1.15, 0.038]], c.dark, { sides: 10, wide: 1.2 });
}
const TWO = handAt([0, -0.27, 0], [0, 1, 0], [0, 0, 1]);
const axe = {
  fields: { ...EDGE, grip_colour: colour('#7a5232'), heads: num(1, 1, 2), hands: num(2, 1, 2) }, carry: (m) => (m.hands > 1.5 ? 'heavy' : 'blade'),
  build(mesh, m) {
    const c = edgePaints(m); const two = m.hands > 1.5; const k = two ? 1 : 0.68; const high = (two ? 0.52 : 0.34) * m.length; const low = two ? -0.40 : -0.10;
    shaft(mesh, c, low, high + 0.05 * k);
    const head = (s) => { // from the eye of the axe out to a wide curved edge
      const line = [[0.012, 0.045], [0.06, 0.034], [0.10, 0.062], [0.135, 0.115], [0.158, 0.06], [0.165, 0.0], [0.156, -0.07], [0.128, -0.135], [0.10, -0.070], [0.06, -0.036], [0.012, -0.045]].map(([z, y]) => [s * z * k, high + y * k]);
      fromSide(mesh, 0, () => extrude(mesh, line, 0.026 * k, c.steel, { bevel: 0.011 * k, inset: 0.018 * k, edge: c.edge }));
    };
    head(1); if (m.heads > 1.5) head(-1); else { fromSide(mesh, 0, () => extrude(mesh, [[-0.012, 0.034], [-0.012, -0.034], [-0.058, -0.026], [-0.066, 0.0], [-0.058, 0.026]].map(([z, y]) => [z * k, high + y * k]), 0.040 * k, c.steel, { bevel: 0.006 })); }
    box(mesh, [0, high, 0], [0.046 * k, 0.104 * k, 0.052 * k], c.dark, { round: 0.006 }); if (!mesh.detail) { for (const y of [-0.03, 0.03]) box(mesh, [0, high + y * k, 0], [0.050 * k, 0.010, 0.056 * k], c.trim, { round: 0.003 }); if (m.glowing) ball(mesh, [0, high + 0.07 * k, 0], 0.02, c.glow, { sides: 10 }); }
    return { grip: HANDLE, ...(two ? { support: TWO } : {}), tip: spot([0, high, 0.16 * k], [0, 0, 1]) };
  },
};
const hammer = {
  fields: { ...EDGE, grip_colour: colour('#6a4a30'), hands: num(2, 1, 2), spike: flag('yes') }, carry: (m) => (m.hands > 1.5 ? 'heavy' : 'blade'),
  build(mesh, m) {
    const c = edgePaints(m); const two = m.hands > 1.5; const k = two ? 1 : 0.6; const high = (two ? 0.54 : 0.30) * m.length; const low = two ? -0.40 : -0.09;
    const iron = c.p(m.colour, 'metal');
    shaft(mesh, c, low, high + 0.02);
    box(mesh, [0, high, 0], [0.090 * k, 0.095 * k, 0.12 * k], iron, { round: 0.010 * k });
    for (const s of m.spike ? [1] : [1, -1]) forward(mesh, [0, high, 0], () => mesh.inside([1, 0, 0, 0, s, 0, 0, 0, s, 0, 0, 0], () => lathe(mesh, [0, 0, 0], [[0.040 * k, 0.05 * k], [0.046 * k, 0.075 * k], [0.068 * k, 0.088 * k], [0.072 * k, 0.098 * k], [0.072 * k, 0.145 * k], [0.062 * k, 0.157 * k]], (i) => (i === 2 ? c.trim : iron), { sides: 8, crease: 0.8, from: 0.5 })));
    if (m.spike) mesh.inside([1, 0, 0, 0, 0, -1, 0, 1, 0, 0, high, 0], () => lathe(mesh, [0, 0, 0], [[0.036 * k, 0.05 * k], [0.032 * k, 0.09 * k], [0.018 * k, 0.15 * k], [0, 0.21 * k]], c.steel, { sides: 4, crease: 0.9 }));
    if (!mesh.detail) { for (const x of [1, -1]) box(mesh, [x * 0.0455 * k, high, 0], [0.006, 0.05 * k, 0.05 * k], m.glowing ? c.glow : c.trim, { round: 0.002 }); lathe(mesh, [0, high + 0.045 * k, 0], [[0.03 * k, 0], [0.024 * k, 0.016 * k], [0.0, 0.03 * k]], c.trim, { sides: 10 }); }
    return { grip: HANDLE, ...(two ? { support: TWO } : {}), tip: spot([0, high, 0.157 * k], [0, 0, 1]) };
  },
};
const mace = {
  fields: { ...EDGE, spikes: flag('yes') }, carry: 'blade',
  build(mesh, m) {
    const c = edgePaints(m); const high = 0.40 * m.length;
    wrapped(mesh, c.wrap, -0.055, 0.055); pommel(mesh, -0.055, c.trim); tube(mesh, [[0, 0.05, 0], [0, high, 0]], 0.0115, c.dark, { sides: 10, steps: 1 }); rod(mesh, [0, 0.052, 0], 0.022, 0.012, c.trim, { sides: 12 });
    ball(mesh, [0, high + 0.045, 0], 0.044, m.glowing ? c.glow : c.steel, { sides: 14 }); rod(mesh, [0, high - 0.012, 0], 0.024, 0.018, c.trim, { sides: 12 });
    if (m.spikes) for (const [tilt, n] of [[0, 6], [0.8, 4]]) { if (mesh.detail === 2 && tilt) continue; around(mesh, n, () => mesh.inside([1, 0, 0, 0, sin(tilt), cos(tilt), 0, -cos(tilt), sin(tilt), 0, high + 0.045, 0], () => lathe(mesh, [0, 0, 0], [[0.013, 0.038], [0.009, 0.056], [0, 0.082]], c.edge, { sides: 6 }))); }
    else around(mesh, 6, () => fromSide(mesh, 0, () => extrude(mesh, [[0.03, high - 0.012], [0.066, high + 0.02], [0.074, high + 0.05], [0.058, high + 0.085], [0.02, high + 0.10]], 0.012, c.steel, { bevel: 0.003, edge: c.edge })));
    return { grip: HANDLE, tip: spot([0, high + 0.09, 0], [0, 1, 0], [0, 0, -1]) };
  },
};
const spear = {
  fields: { ...EDGE, grip_colour: colour('#8a6440'), head: word('leaf', ['leaf', 'three', 'hook']) }, carry: 'heavy',
  build(mesh, m) {
    const c = edgePaints(m); const high = 0.86 * m.length; const low = -0.72 * m.length;
    shaft(mesh, c, low, high, 0.0135); lathe(mesh, [0, high - 0.05, 0], [[0.0145, 0], [0.020, 0.01], [0.017, 0.06], [0.013, 0.075]], c.trim, { sides: 10 });
    const leaf = (at, z, k) => edged(mesh, [[at, z + 0.010 * k, z - 0.010 * k], [at + 0.05 * k, z + 0.030 * k, z - 0.030 * k], [at + 0.10 * k, z + 0.026 * k, z - 0.026 * k], [at + 0.22 * k, z + 0.001, z - 0.001, 0.3]], 0.014 * k, c.steel, c.edge);
    if (m.head === 'three') { leaf(high + 0.02, 0, 1); for (const s of [1, -1]) { tube(mesh, [[0, high + 0.01, 0], [0, high + 0.02, s * 0.05], [0, high + 0.075, s * 0.065]], 0.0085, c.steel, { sides: 6, steps: 2 }); leaf(high + 0.07, s * 0.065, 0.6); } } else leaf(high + 0.02, 0, 1.25);
    if (m.head === 'hook') fromSide(mesh, 0, () => extrude(mesh, [[0.0, high + 0.035], [0.05, high + 0.03], [0.105, high + 0.075], [0.115, high - 0.02], [0.09, high - 0.075], [0.055, high - 0.02], [0.0, high - 0.03]], 0.016, c.steel, { bevel: 0.007, inset: 0.012, edge: c.edge }));
    if (!mesh.detail) for (const s of [1, -1, 0.3]) blade(mesh, [[0, high - 0.055, 0], [s * 0.03, high - 0.10, 0.02 * s], [s * 0.022, high - 0.18, 0.01]], 0.026, 0.004, c.p('#a83428', 'cloth'), { tip: 0.4 });
    return { grip: HANDLE, support: handAt([0, -0.36, 0], [0, 1, 0], [0, 0, 1]), tip: spot([0, high + 0.28, 0], [0, 1, 0], [0, 0, -1]) };
  },
};
const staff = {
  fields: { ...EDGE, grip_colour: colour('#6a4a34'), head: word('claw', ['claw', 'ring', 'orb', 'plain']) }, carry: 'blade',
  build(mesh, m) {
    const c = edgePaints(m); const high = 0.62 * m.length; const low = -0.86 * m.length;
    tube(mesh, [[0.004, low, 0], [-0.006, low * 0.5, 0.006], [0.004, 0, 0], [-0.005, high * 0.6, -0.004], [0, high, 0]], [0.012, 0.0155, 0.0145, 0.016, 0.020], c.wood, { sides: 9, steps: 3 }); if (!mesh.detail) wrapped(mesh, c.wrap, -0.07, 0.07, 0.0155);
    rod(mesh, [0, high - 0.03, 0], 0.024, 0.02, c.trim, { sides: 12 });
    const y = high + 0.085;
    if (m.head === 'claw') { ball(mesh, [0, y, 0], 0.040, c.glow, { sides: 12 }); around(mesh, mesh.detail === 2 ? 2 : 4, () => tube(mesh, [[0, high - 0.02, 0.008], [0, high + 0.03, 0.052], [0, high + 0.10, 0.060], [0, high + 0.155, 0.026]], [0.013, 0.011, 0.008, 0.002], c.wood, { sides: 6, steps: 3 })); }
    if (m.head === 'ring') { hoop(mesh, [0, y, 0], 0.078, 0.010, c.trim, { sides: 24, round: 7, axis: 'x' }); ball(mesh, [0, y, 0], 0.030, c.glow, { sides: 10 }); }
    if (m.head === 'orb') ball(mesh, [0, y - 0.02, 0], 0.052, c.glow, { sides: 14 });
    if (m.head === 'plain') lathe(mesh, [0, high - 0.01, 0], [[0.020, 0], [0.028, 0.02], [0.024, 0.05], [0, 0.065]], c.trim, { sides: 10 });
    return { grip: HANDLE, tip: spot([0, y, 0]) };
  },
};
const bow = {
  fields: { ...EDGE, colour: colour('#7a4e2c'), grip_colour: colour('#3a2a20'), arrow: flag('yes') }, carry: 'bow', hand: 'left',
  build(mesh, m) {
    const c = edgePaints(m); const h = 0.62 * m.length; const wood = c.p(m.colour, 'wood');
    wrapped(mesh, c.wrap, -0.06, 0.06, 0.0155);
    for (const s of [1, -1]) {
      tube(mesh, [[0, s * 0.055, 0], [0, s * h * 0.30, 0.026], [0, s * h * 0.66, -0.045], [0, s * h * 0.92, -0.135], [0, s * h, -0.128]], [0.016, 0.0155, 0.012, 0.0085, 0.006], wood, { sides: 8, steps: 4, flat: 0.62, hint: [0, 0, 1] });
      if (!mesh.detail) { rod(mesh, [0, s > 0 ? 0.058 : -0.070, 0], 0.0185, 0.012, c.trim, { sides: 10 }); rod(mesh, [0, s * h * 0.66 - 0.01, -0.044], 0.0135, 0.02, c.trim, { sides: 8 }); }
      tube(mesh, [[0, s * h * 0.955, -0.140], [0, 0, -0.160]], 0.0018, c.p('#e8e2d0', 'cloth'), { sides: 4, steps: 1 });
    }
    if (m.arrow) arrowAt(mesh, c, -0.158, 0.60);
    return { grip: HANDLE, string: spot([0, 0, -0.16], [0, 0, -1]), muzzle: spot([0.012, 0.02, 0.05]) };
  },
};
function arrowAt(mesh, c, from, long) {
  tube(mesh, [[0.013, 0.018, from], [0.013, 0.018, from + long]], 0.0035, c.p('#d8b880', 'wood'), { sides: 5, steps: 1 });
  mesh.inside([1, 0, 0, 0, 0, 1, 0, -1, 0, 0.013, 0.018, from + long], () => lathe(mesh, [0, 0, 0], [[0.004, -0.004], [0.010, 0.0], [0, 0.036]], c.p('#aeb6c0', 'steel'), { sides: 4, crease: 0.9 }));
  if (mesh.detail < 2) for (const a of [0.5, 2.6, 4.7]) mesh.inside([cos(a), sin(a), 0, -sin(a), cos(a), 0, 0, 0, 1, 0.013, 0.018, from + 0.05], () => box(mesh, [0, 0.011, 0], [0.0016, 0.018, 0.065], c.p(('#c23a2c'), 'cloth'), { round: 0 }));
}
const crossbow = {
  fields: { ...EDGE, colour: colour('#6b4427'), arrow: flag('yes') }, carry: 'rifle',
  build(mesh, m) {
    const c = edgePaints(m); const wood = c.p(m.colour, 'wood'); const k = m.length; const front = 0.36 * k;
    pistolGrip(mesh, wood, tone(wood, 0.8), { tall: 0.09 }); guard(mesh, c.dark, 0.024, 0.084, 0.024, -0.034);
    slab(mesh, [[-0.32, 0.065], [-0.32, -0.045], [-0.285, -0.045], [-0.13, 0.010], [front, 0.022], [front + 0.02, 0.045], [front, 0.062], [-0.10, 0.066]], 0.040, wood, { bevel: 0.009 });
    box(mesh, [0, 0.066, front * 0.45], [0.020, 0.008, front * 1.02], c.dark); box(mesh, [0, 0.045, front + 0.005], [0.055, 0.045, 0.04], c.dark, { round: 0.006 });
    for (const s of [1, -1]) { tube(mesh, [[s * 0.02, 0.050, front], [s * 0.14, 0.052, front - 0.01], [s * 0.27, 0.054, front - 0.075], [s * 0.315, 0.055, front - 0.10]], [0.0125, 0.0115, 0.008, 0.006], c.p(m.grip_colour, 'metal'), { sides: 8, steps: 3, flat: 1.5, hint: [0, 1, 0] }); tube(mesh, [[s * 0.31, 0.058, front - 0.098], [0, 0.074, 0.04]], 0.002, c.p('#e8e2d0', 'cloth'), { sides: 4, steps: 1 }); }
    if (!mesh.detail) { tube(mesh, [[0.024, 0.045, front + 0.02], [0.028, 0.02, front + 0.07], [0, 0.012, front + 0.085], [-0.028, 0.02, front + 0.07], [-0.024, 0.045, front + 0.02]], 0.005, c.dark, { sides: 6, steps: 3 }); screws(mesh, 0.020, [[-0.02, 0.045], [0.1, 0.044], [0.2, 0.042]], c.trim); box(mesh, [0, 0.082, 0.03], [0.014, 0.020, 0.03], c.dark); }
    if (m.arrow) mesh.inside([1, 0, 0, 0, 1, 0, 0, 0, 1, -0.013, 0.058, 0], () => arrowAt(mesh, c, 0.05, 0.36 * k));
    return { grip: PISTOL_HOLD, support: under(front * 0.62, 0.022), muzzle: spot([0, 0.076, front + 0.08]) };
  },
};
const shield = {
  fields: { ...EDGE, colour: colour('#2f5f9e'), shape: word('kite', ['round', 'kite', 'tower', 'riot']), size: num(1, 0.6, 1.4) }, carry: 'shield', hand: 'left',
  build(mesh, m) {
    const c = edgePaints(m); const k = m.size; const face = c.p(m.colour, m.shape === 'riot' ? 'glass' : 'painted'); const z = 0.06;
    const line = { round: arc(0, 0, 0.30, 0, 345, 23), tower: [[-0.23, 0.40], [0, 0.44], [0.23, 0.40], [0.25, 0], [0.23, -0.40], [0, -0.44], [-0.23, -0.40], [-0.25, 0]], riot: [[-0.24, 0.44], [0.24, 0.44], [0.26, 0.40], [0.26, -0.40], [0.24, -0.44], [-0.24, -0.44], [-0.26, -0.40], [-0.26, 0.40]], kite: [[-0.25, 0.30], [-0.13, 0.335], [0, 0.35], [0.13, 0.335], [0.25, 0.30], [0.26, 0.08], [0.215, -0.13], [0.12, -0.32], [0, -0.45], [-0.12, -0.32], [-0.215, -0.13], [-0.26, 0.08]] }[m.shape].map(([x, y]) => [x * k, y * k]);
    if (m.shape !== 'round') line.reverse();
    // Curved like a piece of a barrel: rings of the outline, each smaller and further forward.
    const deep = (x, y) => (m.shape === 'round' ? 0.085 * (1 - (x * x + y * y) / (0.09 * k * k)) : 0.09 * (1 - (x / (0.26 * k)) ** 2)) * k;
    const levels = [1, 0.97, 0.90, 0.62, 0.3];
    mesh.using({ crease: 0.72 }, () => {
      const ring = (s, back = 0) => line.map(([x, y]) => mesh.point([-x * s, y * s, z + deep(x * s, y * s) - back]));
      const rows = levels.map((s, i) => ring(s, i === 2 ? 0.012 * k : i > 2 ? 0.010 * k : 0));
      const rim = c.p(m.trim, 'metal');
      mesh.rows(rows, (i) => (i < 2 ? rim : face)); mesh.cap(rows.at(-1), face, true, [0, 0, 0.008 * k]);
      const back = levels.map((s) => ring(s, 0.022 * k)); const wood = c.p(m.grip_colour, 'wood');
      mesh.between(back[0], rows[0], rim); mesh.rows([back[4], back[3], back[2], back[0]], wood); mesh.cap(back[4], wood, false);
      });
    if (mesh.detail < 2) {
      if (m.shape !== 'riot') { forward(mesh, [0, 0, z + deep(0, 0) - 0.02], () => lathe(mesh, [0, 0, 0], [[0.075 * k, 0], [0.078 * k, 0.018], [0.060 * k, 0.040], [0.030 * k, 0.056], [0, 0.060]], (i) => (i < 1 ? c.trim : c.p(m.colour, 'painted', 1.15)), { sides: 16 })); }
      if (m.shape === 'kite' || m.shape === 'tower') for (const y of [0.18, -0.22]) mesh.inside([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, y * k, z + deep(0, 0) - 0.006], () => box(mesh, [0, 0, 0], [0.024 * k, 0.17 * k, 0.010], c.trim, { round: 0.003 }));
      if (m.shape === 'round' && !mesh.detail) around(mesh, 1, () => forward(mesh, [0, 0, 0], () => around(mesh, 12, () => ball(mesh, [0, z + deep(0.28 * k, 0), -0.283 * k], 0.010 * k, c.trim, { sides: 6 }))));
      tube(mesh, [[0, 0.07, z + 0.04], [0, 0.055, 0.008], [0, 0, 0], [0, -0.055, 0.008], [0, -0.07, z + 0.04]], 0.0125, c.wrap, { sides: 7, steps: 2 });
    }
    return { grip: handAt([0, 0, 0], [0, 1, 0], [1, 0, 0]), face: spot([0, 0, z + deep(0, 0)]) };
  },
};
const grenade = {
  fields: { ...GUN, colour: colour('#56623c'), shape: word('ribbed', ['ribbed', 'smooth', 'can', 'glow']) }, carry: 'ball',
  build(mesh, m) {
    const c = gunPaints(m); const p = paints(m); const l = m.shape === 'glow' ? c.glow : p(m.colour, 'painted');
    if (m.shape === 'can') { rod(mesh, [0, -0.05, 0], 0.029, 0.10, l, { sides: 16, round: 0.004 }); rod(mesh, [0, -0.01, 0], 0.0295, 0.016, c.trim, { sides: 16, round: 0.001 }); }
    else {
      ball(mesh, [0, 0, 0], 0.036, l, { sides: 14, tall: 1.18 });
      if (m.shape === 'ribbed' && !mesh.detail) for (const y of [-0.026, -0.009, 0.008, 0.025]) around(mesh, 9, () => box(mesh, [0, y, Math.sqrt(Math.max(0.0001, 0.036 ** 2 - (y / 1.18) ** 2)) * 0.99], [0.0175, 0.0135, 0.008], l, { round: 0.003 }));
      if (m.shape === 'glow') for (const y of [-0.020, 0.012]) rod(mesh, [0, y, 0], 0.0345, 0.010, c.dark, { sides: 16 });
    }
    rod(mesh, [0, 0.040, 0], 0.014, 0.022, c.steel, { sides: 10 }); 
    if (mesh.detail < 2) { tube(mesh, [[0, 0.060, 0], [0, 0.064, 0.020], [0, 0.045, 0.042], [0, 0.0, 0.044], [0, -0.022, 0.040]], 0.0062, c.steel, { sides: 4, steps: 2, flat: 0.4, hint: [0, 0, 1] }); hoop(mesh, [0.027, 0.052, 0], 0.013, 0.0022, c.trim, { sides: 14, round: 4 }); }
    return { grip: handAt([0, 0, 0], [0, 1, 0], [0, 0, 1]) };
  },
};
const TORCH_HOLD = handAt([0, 0, 0], [0, 0.68, 0.73], [0, -0.73, 0.68]);
const flashlight = {
  fields: { ...GUN, glow: colour('#fff2cc'), colour: colour('#2c3036'), on: flag('yes') }, carry: 'torch',
  build(mesh, m) {
    const c = gunPaints(m); const k = m.length;
    forward(mesh, [0, 0, -0.10 * k], () => { lathe(mesh, [0, 0, 0], [[0.013, 0], [0.017, 0.004], [0.017, 0.025], [0.0155, 0.028], [0.0155, 0.15 * k], [0.019, 0.156 * k], [0.028, 0.185 * k], [0.030, 0.192 * k], [0.030, 0.226 * k], [0.026, 0.228 * k], [0.025, 0.216 * k]], (i) => (i === 7 ? c.dark : i > 7 ? c.steel : c.body), { sides: 16 }); rod(mesh, [0, 0.214 * k, 0], 0.0255, 0.004, m.on ? c.glow : c.glass, { sides: 16, round: 0 }); if (!mesh.detail) for (let i = 0; i < 9; i++) rod(mesh, [0, 0.042 + i * 0.011 * k, 0], 0.0163, 0.004, c.dark, { sides: 14, round: 0.001 }); });
    box(mesh, [0, 0.018, 0.035], [0.012, 0.007, 0.018], c.trim, { round: 0.002 });
    return { grip: TORCH_HOLD, light: spot([0, 0, 0.13 * k]) };
  },
};
const torch = {
  fields: { ...EDGE, glow: colour('#ff7a1c'), grip_colour: colour('#6b4a2e'), on: flag('yes') }, carry: 'blade',
  build(mesh, m) {
    const c = edgePaints(m); const h = 0.34 * m.length;
    tube(mesh, [[0, -0.14, 0], [0.004, 0.1, 0], [0, h, 0]], [0.012, 0.015, 0.020], c.wood, { sides: 8, steps: 2 });
    lathe(mesh, [0, h - 0.06, 0], [[0.021, 0], [0.032, 0.02], [0.035, 0.06], [0.028, 0.085]], c.p('#c9b48c', 'cloth', 0.7), { sides: 10 });
    if (!mesh.detail) for (const y of [-0.045, 0.0]) rod(mesh, [0, h + y, 0], 0.036, 0.010, c.dark, { sides: 10 });
    if (m.on) { const f = (x, z, k, l) => blade(mesh, [[x * 0.4, h + 0.015, z * 0.4], [x, h + 0.075 * k, z], [x * 0.8 + 0.01, h + 0.14 * k, z * 0.7], [x * 0.2, h + 0.21 * k, z * 0.2]], 0.062 * k, 0.030 * k, l, { root: 0.6, tip: 0.02, belly: 0.35, steps: 2 }); f(0, 0, 1, c.glow); f(0.022, 0.008, 0.72, tone(c.glow, 0.8)); f(-0.022, -0.006, 0.62, tone(c.glow, 0.72)); f(0, 0.02, 0.5, tone(c.glow, 1.5)); }
    return { grip: HANDLE, light: spot([0, h + 0.1, 0]) };
  },
};
const lantern = {
  fields: { ...EDGE, colour: colour('#3a3d42'), glow: colour('#ffc15a'), on: flag('yes') }, carry: 'torch',
  build(mesh, m) {
    const c = edgePaints(m); const l = c.p(m.colour, 'metal'); const y = -0.255;
    tube(mesh, [[-0.052, y + 0.19, 0], [-0.045, -0.02, 0], [0, 0, 0], [0.045, -0.02, 0], [0.052, y + 0.19, 0]], 0.0045, l, { sides: 6, steps: 3 });
    lathe(mesh, [0, y, 0], [[0.060, 0], [0.064, 0.008], [0.060, 0.030], [0.044, 0.040]], l, { sides: 14 });
    lathe(mesh, [0, y + 0.15, 0], [[0.046, 0], [0.066, 0.006], [0.050, 0.034], [0.024, 0.048], [0.024, 0.060], [0, 0.066]], l, { sides: 14 });
    lathe(mesh, [0, y + 0.036, 0], [[0.036, 0], [0.047, 0.03], [0.047, 0.085], [0.038, 0.115]], m.on ? c.glow : c.p('#b8ccd8', 'glass'), { sides: 14 });
    if (mesh.detail < 2) around(mesh, 4, () => tube(mesh, [[0, y + 0.03, 0.054], [0, y + 0.155, 0.054]], 0.0042, l, { sides: 5, steps: 1 }));
    return { grip: handAt([0, 0, 0], [0, 0.1, 1], [0, -1, 0.1]), light: spot([0, y + 0.09, 0]) };
  },
};

export const WEAPONS = { pistol, revolver, smg, rifle, shotgun, sniper, machine_gun, launcher, blaster, ray_rifle, sword, knife, axe, hammer, mace, spear, staff, bow, crossbow, shield, grenade, flashlight, torch, lantern };
