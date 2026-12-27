// A whole person: body, clothes, hair, armour and what is worn or carried.
import { PI, cos, mix, sin } from '../../maths.mjs';
import { add, along, hill, size, soft, sub } from '../space.mjs';
import { Rig, multiply, rotate } from '../rig.mjs';
import { blend, look, rgb, shade, tone } from '../looks.mjs';
import { bodyOf, J } from './body.mjs';
import { buildHair, buildHead, headOf } from './head.mjs';
import { foot, hand, legCloth, legSleeve, limbSleeve, skirtCloth, trunkCloth } from './clothes.mjs';
import { box, ribbon, sheet, steps, tube } from '../shapes.mjs';
import { WARDROBE, wearPack } from './wear.mjs';
import { rigid } from '../mesh.mjs';

const FRONT = PI / 2;

/**
 * out: how far it stands off the body. low: where it ends below. sleeve: down the arm in metres. cuff: least width there.
 * open: half the angle left open in front, at the top and at the bottom. collar: crew, shirt, lapels, hood, stand, none.
 */
const TOPS = {
  none: null,
  vest: { out: 0.007, low: 0.93, high: 1.47, sleeve: 0, collar: 'crew' },
  tshirt: { out: 0.012, low: 0.92, high: 1.50, sleeve: 0.20, cuff: 0.050, collar: 'crew' },
  jersey: { out: 0.013, low: 0.90, high: 1.50, sleeve: 0.22, cuff: 0.053, collar: 'crew', yoke: true },
  shirt: { out: 0.012, low: 0.90, high: 1.505, sleeve: 0.52, cuff: 0.036, collar: 'shirt', buttons: true, loose: 1, band: true },
  jumper: { out: 0.018, low: 0.90, high: 1.505, sleeve: 0.525, cuff: 0.036, collar: 'crew', loose: 1.2, band: true, rib: true },
  hoodie: { out: 0.022, low: 0.90, high: 1.505, sleeve: 0.525, cuff: 0.038, collar: 'hood', loose: 1.4, band: true, rib: true, pocket: true },
  jacket: { out: 0.024, low: 0.93, high: 1.50, sleeve: 0.525, cuff: 0.040, collar: 'stand', open: [0.20, 0.34], loose: 1.3, band: true, rib: true, pockets: true },
  suit: { out: 0.022, low: 0.84, high: 1.49, sleeve: 0.515, cuff: 0.040, collar: 'lapels', open: [0.46, 0.10], loose: 0.6, tie: true, pockets: true },
  coat: { out: 0.028, low: 0.98, high: 1.50, sleeve: 0.53, cuff: 0.048, collar: 'lapels', open: [0.24, 0.20], loose: 0.8, tail: 0.36, belt: true, pockets: true },
  robe: { out: 0.022, low: 0.98, high: 1.50, sleeve: 0.52, cuff: 0.075, collar: 'cross', loose: 0.8, tail: 0.09, closed: true, belt: true },
};
const TIGHT = { out: 0.006, low: 0.93, high: 1.505, sleeve: 0.52, cuff: 0, collar: 'crew', loose: 0 };
export const TOP_WORDS = Object.keys(TOPS);
const BOTTOMS = {
  trousers: { out: 0.010, wide: 0.056, to: 0.07, loose: 1 },
  jeans: { out: 0.008, wide: 0.050, to: 0.065, loose: 1.2, pockets: true, seams: true },
  cargo: { out: 0.015, wide: 0.060, to: 0.10, puff: 0.006, loose: 1.7, pouches: true, cuffed: true },
  joggers: { out: 0.016, wide: 0.058, to: 0.115, puff: 0.014, loose: 1.4, cuffed: true, stripe: true },
  leggings: { out: 0.003, wide: 0, to: 0.075, loose: 0 },
  shorts: { out: 0.016, wide: 0.088, to: 0.53, loose: 0, stripe: true },
  skirt: { skirt: 0.52, flare: 0.13, out: 0.026 },
  long_skirt: { skirt: 0.13, flare: 0.17, out: 0.026 },
};
export const BOTTOM_WORDS = Object.keys(BOTTOMS);
const SHOES = {
  trainers: { material: 'plain', thick: 0.026, laces: true, stripe: true, sole: '#eeeae0' },
  boots: { material: 'leather', thick: 0.028, laces: true, shaft: 0.20, sole: '#26221e', out: 0.007 },
  tall_boots: { material: 'leather', thick: 0.024, shaft: 0.40, sole: '#26221e', out: 0.005, heel: 0.012 },
  smart: { material: 'leather', thick: 0.014, laces: true, sole: '#1c1816', heel: 0.008, out: 0.001 },
  studs: { material: 'plain', thick: 0.016, laces: true, stripe: true, sole: '#d8dc40', studs: true, out: 0.001, socks: 0.42 },
  bare: { bare: true },
};
export const SHOE_WORDS = Object.keys(SHOES);
export const GLOVE_WORDS = ['none', 'gloves', 'gauntlets', 'fingerless'];

/** Draws a person. A job in steps; see work.mjs. */
export function* buildPerson(mesh, model) {
  const body = bodyOf(model);
  const { wear } = model;
  const { s } = body;
  const skin = look(model.skin, model.skin_material ?? 'skin', { wear: wear * 0.3 });
  const cloth = (hex, material = 'cloth', k = 1) => look(shade(rgb(hex), k), material, { wear });
  const hard = model.armour === 'knight' || model.armour === 'plates';
  // Under hard plates everything is worn tight.
  let top = hard ? TIGHT : TOPS[model.top]; const bottom = hard ? BOTTOMS.leggings : BOTTOMS[model.bottom]; const shoes = SHOES[model.shoes];
  if (bottom.skirt && top && !top.tail && top.low > 0.88) top = { ...top, low: 1.0, band: false, rib: false }; // tucked in
  const colours = { top: cloth(model.top_colour, model.top_material), under: cloth(model.under_colour), trim: cloth(model.trim), bottom: cloth(model.bottom_colour),
    metal: look('#c9c4b4', 'metal', { wear }) };
  const outAt = top ? top.out * s : 0;

  if (top) buildTop(mesh, body, model, top, colours);
  else trunkCloth(mesh, body, { low: 0.98, high: 1.50, sleeve: 0.3, out: () => 0, sleeveOut: () => 0, look: () => skin });
  yield;
  buildBottom(mesh, body, model, bottom, colours, skin, top?.low ?? 1.1, shoes.shaft ?? 0);

  yield;
  const armour = model.armour === 'knight';
  const glove = armour ? 'gauntlets' : model.gloves;
  const gloves = armour ? look(shade(rgb(model.armour_colour), 0.8), 'steel', { wear }) : cloth(model.gloves_colour, 'leather');
  const nails = look(blend(shade(rgb(model.skin), 1.12), [240, 200, 190], 0.25), 'skin', { shine: 130 });
  const sleeve = top ? top.sleeve : 0.3;
  for (const side of [1, -1]) {
    if (sleeve < 0.5) limbSleeve(mesh, body, side, { from: sleeve ? sleeve - 0.05 : 0.05, to: 0.528, out: () => 0, look: () => skin, bare: true });
    if (glove === 'none') hand(mesh, body, side, skin, { nails: mesh.detail ? null : nails });
    else hand(mesh, body, side, glove === 'fingerless' ? skin : gloves, { out: 0.0022, cuff: glove === 'gauntlets' ? tone(gloves, 0.9) : gloves });
    buildShoe(mesh, body, model, side, shoes, cloth, skin);
    yield;
  }
  yield;
  neck(mesh, body, skin);
  WARDROBE.armour?.(mesh, body, model);
  yield;
  const belted = top?.belt || (model.belt && model.belt !== 'none');
  if (belted) WARDROBE.belt?.(mesh, body, look(model.belt === 'none' ? shade(rgb(model.top_colour), 0.55) : model.belt, 'leather', { wear }), outAt + 0.009 * s,
    { buckle: colours.metal, at: top?.belt ? 1.06 : 1.02, pouches: model.pouches });
  wearPack(mesh, body, model, outAt + ({ tactical: 0.036, knight: 0.040, plates: 0.036 }[model.armour] ?? 0.004) * s);

  yield;
  const head = headOf(model, body);
  const full = WARDROBE.full.includes(model.hat);
  head.style = model.hat !== 'none' && model.hat !== 'headset' && model.hat !== 'crown' ? WARDROBE.under[model.hair] ?? model.hair : model.hair;
  if (!full) {
    buildHead(mesh, head, { covered: head.style === 'none' ? 2 : 0.83 });
    yield;
    buildHair(mesh, head);
  }
  yield;
  if (model.hat !== 'none' || model.mask !== 'none' || model.glasses !== 'none') WARDROBE.onHead?.(mesh, head);
  yield;
  return { body, head };
}

function neck(mesh, body, l) {
  const n = [14, 8, 6][mesh.detail];
  const heights = [[1.455, 1.50, 1.54, 1.575, 1.66], [1.455, 1.53, 1.62], [1.455, 1.60]][mesh.detail];
  mesh.rows(heights.map((v) => Array.from({ length: n }, (_, j) => { const p = body.trunk(v, (j / n) * 2 * PI, 0); return mesh.point(p, body.trunkBind(p)); })), l);
}

function buildTop(mesh, body, model, top, c) {
  const { s } = body;
  const flat = (v) => mix(top.out, 0.006, soft(1.42, 1.50, v)) * s;
  // Cloth gathers at the waist and hangs clear of it below.
  const gather = (v, a) => (top.band ? 0.012 : 0.004) * s * hill(((v - 0.99) / 0.09) ** 2) * (0.8 + 0.4 * sin(a * 7)) + (top.band ? 0 : 0.010 * s * soft(1.05, 0.92, v));
  const out = (v, a) => flat(v) + gather(v, a) * (top.rib && v < top.low + 0.03 ? 0 : 1);
  const open = top.open ? (v) => mix(top.open[1], top.open[0], soft(0.95, 1.5, v)) : null;
  const ribbed = top.rib ? tone(c.top, 0.84) : c.top;
  const trunkLook = (v, a) => {
    if (top.rib && v < top.low + 0.035) return ribbed;
    if (top.yoke && v > 1.40) return c.trim;
    if (model.pattern === 'stripes' && Math.floor((v - 0.9) / 0.055) % 2) return c.trim;
    if (model.pattern === 'band' && v > 1.225 && v < 1.32) return c.trim;
    if (model.pattern === 'halves' && sin(a) > -2 && cos(a) > 0) return c.trim;
    return c.top;
  };
  const cuffAt = top.sleeve - (top.rib ? 0.035 : 0.045);
  const armLook = (l) => {
    if (top.band && l >= cuffAt - 0.001) return top.rib ? ribbed : tone(c.top, 0.92);
    if (top.yoke && l > 0.12) return c.trim;
    if (model.pattern === 'band' && l > 0.15 && l < 0.245) return c.trim;
    return c.top;
  };
  if (top.open) { // the shirt that shows between the edges
    const under = top.tie ? look('#eef0f2', 'cloth') : c.under;
    sheet(mesh, (a, v, o) => body.trunk(v, a, o), steps(FRONT - 0.95, FRONT + 0.95, 8), [0.95, 1.05, 1.15, 1.24, 1.32, 1.40, 1.455, 1.50], 0.007 * s, under,
      { bind: (a, v, p) => body.trunkBind(p), crease: -2 });
    if (!top.tie) crew(mesh, body, tone(under, 0.9), 0.006 * s, 1.498);
  }
  const sleeveOut = (l) => (top.out + (top.puffed ?? 0)) * s * (l > top.sleeve - 0.02 && top.rib ? 0.75 : 1);
  trunkCloth(mesh, body, {
    low: top.low, high: top.high, sleeve: top.sleeve, out, look: trunkLook, open, sleeveOut, cuff: (top.cuff ?? 0) * s, armLook, loose: top.loose ?? 0.4, hemLook: tone(c.top, 0.45),
  });
  if (top.tail) skirtCloth(mesh, body, { high: 1.05, to: top.tail, out: top.out * s, flare: top.closed ? 0.10 : 0.12, look: () => c.top,
    open: top.closed ? null : (v) => mix(0.20, 0.30, soft(1, 0.4, v)), pleats: 0.6, dark: tone(c.top, 0.5), split: 0.4 });
  COLLARS[top.collar]?.(mesh, body, c, flat(1.49), top, model);

  const t = (a, v, o) => body.trunk(v, a, o);
  const bind = (a, v, p) => body.trunkBind(p);
  if (mesh.detail === 2) return;
  if (top.buttons) {
    ribbon(mesh, t, [[FRONT, top.low + 0.01], [FRONT, 1.0], [FRONT, 1.1], [FRONT, 1.2], [FRONT, 1.3], [FRONT, 1.4], [FRONT, 1.475]], 0.026 * s, (top.out + 0.006) * s,
      tone(c.top, 1.05), { bind, fine: 1, thick: 0.008 * s });
    if (!mesh.detail) for (let i = 0; i < 6; i++) box(mesh, t(FRONT, 0.99 + i * 0.085, (top.out + 0.008) * s), [0.010 * s, 0.010 * s, 0.005 * s], tone(c.top, 0.55),
      { round: 0.002 * s, bind: body.trunkBind(t(FRONT, 0.99 + i * 0.085, 0)) });
  }
  if (top.tie) {
    const o = 0.013 * s;
    sheet(mesh, (u, v, k) => { const p = t(FRONT, v, k); p[0] = u * s * mix(0.030, 0.014, soft(1.1, 1.47, v)); return p; }, [-1, 0, 1], [1.10, 1.2, 1.3, 1.4, 1.462],
      (u) => o + (u ? 0 : 0.006 * s), c.trim, { bind, thick: 0.006 * s, crease: -2 });
    box(mesh, t(FRONT, 1.475, 0.016 * s), [0.036 * s, 0.034 * s, 0.02 * s], tone(c.trim, 0.85), { taper: 1.3, bind: rigid(J.chest) });
  }
  if (top.pocket) sheet(mesh, t, steps(FRONT - 0.62, FRONT + 0.62, 6), [1.0, 1.06, 1.12], (top.out + 0.016) * s, tone(c.top, 0.93), { thick: 0.012 * s, bind });
  if (top.pockets && !mesh.detail) for (const x of [1, -1]) sheet(mesh, t, [FRONT - x * 0.92, FRONT - x * 0.62].sort((a, b) => a - b), [1.03, 1.055],
    (top.out + 0.008) * s, tone(c.top, 0.78), { thick: 0.008 * s, bind });
  if (model.number !== 'none') numbers(mesh, body, model, c, top.out * s);
  if (top.yoke) for (const side of [1, -1]) sheet(mesh, (a, l, o) => body.arm(side, l, a, o), steps(0, 2 * PI, 12).slice(0, -1),
    [top.sleeve - 0.025, top.sleeve + 0.002], (top.out + 0.004) * s, c.top, { closed: true, flip: side > 0, bind: (a, l) => body.armBind(side, l) });
}

function crew(mesh, body, l, out, v) {
  const n = [16, 10, 6][mesh.detail];
  const ring = (h, o) => Array.from({ length: n }, (_, j) => { const p = body.trunk(h, (j / n) * 2 * PI, o); return mesh.point(p, body.trunkBind(p)); });
  if (mesh.detail === 2) return;
  mesh.using({ crease: -2 }, () => mesh.rows([ring(v - 0.022, out - 0.002), ring(v - 0.010, out + 0.006 * body.s), ring(v + 0.006, out + 0.005 * body.s), ring(v + 0.010, out - 0.007 * body.s)], l));
}
const COLLARS = {
  crew(mesh, body, c, out, top, model) { crew(mesh, body, model.pattern === 'plain' && !top.yoke ? tone(c.top, 0.82) : c.trim, out, top.high); },
  shirt(mesh, body, c, out) { foldedCollar(mesh, body, tone(c.top, 1.06), out + 0.002, 0.20, 0.052); },
  stand(mesh, body, c, out) {
    const { s } = body;
    sheet(mesh, (a, v, o) => body.trunk(v, a, o), steps(FRONT + 0.26, FRONT + 2 * PI - 0.26, 16), [1.478, 1.505, 1.545], (a, v) => out + (v > 1.5 ? 0.012 : 0.008) * s,
      tone(c.top, 0.84), { bind: (a, v, p) => body.trunkBind(p), thick: 0.014 * s, crease: -2 });
    if (!mesh.detail) for (const x of [1, -1]) ribbon(mesh, (a, v, o) => body.trunk(v, a, o),
      steps(0.95, 1.49, 6).map((v) => [FRONT - x * mix(0.36, 0.215, soft(0.95, 1.5, v)), v]), 0.012 * s, 0.027 * s, c.metal, { bind: (a, v, p) => body.trunkBind(p), fine: 1 });
  },
  lapels(mesh, body, c, out, top) {
    const { s } = body;
    foldedCollar(mesh, body, tone(c.top, 1.08), out + 0.006 * s, 0.62, 0.055);
    const low = top.tail ? 1.16 : 1.12;
    for (const x of [1, -1]) {
      const vs = [low, 1.22, 1.30, 1.37, 1.425, 1.465];
      const edge = (v) => mix(top.open[1], top.open[0], soft(0.95, 1.5, v));
      const wide = (v) => 0.03 + 0.46 * soft(low - 0.02, 1.38, v) * mix(1, 0.72, soft(1.39, 1.46, v));
      const surface = (u, v, o) => body.trunk(v, FRONT - x * (edge(v) - 0.02 + u * wide(v)), o);
      sheet(mesh, surface, [0, 0.35, 0.7, 1], vs, (u) => (top.out + 0.014 - 0.006 * u) * s, tone(c.top, 1.08), { thick: 0.010 * s, bind: (u, v, p) => body.trunkBind(p), flip: x > 0 });
    }
    if (!mesh.detail) for (const v of top.tail ? [1.12, 1.0] : [1.08, 1.0]) box(mesh, body.trunk(v, FRONT - (top.tail ? 0.34 : 0.17), (top.out + 0.012) * s),
      [0.018 * s, 0.018 * s, 0.008 * s], tone(c.top, 0.5), { bind: rigid(J.belly) });
  },
  cross(mesh, body, c, out, top) {
    const t = (a, v, o) => body.trunk(v, a, o);
    for (const x of [1, -1]) ribbon(mesh, t,
      [[-FRONT + x * 0.02, 1.515], [x > 0 ? -0.2 : PI + 0.2, 1.505], [FRONT - x * 0.75, 1.47], [FRONT - x * 0.35, 1.36], [FRONT + x * 0.12, 1.20],
      [FRONT + x * 0.5, 1.08]], 0.050 * body.s, (top.out + (x > 0 ? 0.014 : 0.008)) * body.s, c.trim, { bind: (a, v, p) => body.trunkBind(p), thick: 0.010 * body.s });
  },
  hood(mesh, body, c, out) { // thrown back
    const { s } = body;
    const at = steps(-1, 1, 10).map((x) => { const g = -FRONT + x * 2.75; const p = body.trunk(1.50 - 0.012 * Math.abs(x), g, out + 0.016 * s);
      const back = hill((x / 0.85) ** 2); return [p[0] * (1 + 0.30 * back), p[1] - 0.018 * s * back, p[2] - 0.050 * s * back]; });
    tube(mesh, at, (k) => (0.016 + 0.042 * hill(((k - 0.5) / 0.52) ** 2)) * s, c.top, { sides: 9, steps: 2, bind: rigid(J.chest) });
    if (mesh.detail) return;
    for (const x of [1, -1]) tube(mesh, [body.trunk(1.475, FRONT - x * 0.35, 0.03 * s), body.trunk(1.42, FRONT - x * 0.24, 0.032 * s),
      body.trunk(1.32, FRONT - x * 0.22, 0.032 * s)], 0.004 * s, c.trim, { sides: 4, steps: 2, bind: rigid(J.chest) });
  },
};
function foldedCollar(mesh, body, l, out, open, deep) {
  if (mesh.detail === 2) return;
  const { s } = body;
  const us = steps(FRONT + open, FRONT + 2 * PI - open, 16);
  // Up from the shirt, over, and down again; the points hang lowest in front.
  const point = (a, k) => {
    const front = soft(0.4, 0.98, sin(a));
    const v = [1.485, 1.532, 1.536, 1.536 - deep * (0.82 + 0.45 * front)][k];
    return body.trunk(v, a + (k === 3 ? (a > FRONT + PI ? 1 : -1) * 0.12 * front : 0), out + [0, 0.006, 0.014, 0.026 + 0.004 * front][k] * s);
  };
  const cols = mesh.detail ? us.filter((_, i) => i % 2 === 0) : us;
  mesh.using({ crease: 0.2 }, () => {
    const rows = [0, 1, 2, 3].map((k) => cols.map((a) => { const p = point(a, k); return mesh.point(p, body.trunkBind(p)); }));
    mesh.between(rows[0], rows[1], tone(l, 0.8), false);
    mesh.between(rows[1], rows[2], l, false);
    mesh.between(rows[3], rows[2], l, false);
    const under = rows[3].map((id) => { const p = mesh.at(id); return mesh.point([p[0] * 0.95, p[1], p[2] * 0.95], mesh.binds[id]); });
    mesh.between(under, rows[3], tone(l, 0.85), false);
  });
}

// ---- Numbers on a shirt, from strokes ----
const DIGITS = {
  0: [[[0, 1], [0, 0], [1, 0], [1, 1], [0, 1]]], 1: [[[0.15, 0.78], [0.55, 1], [0.55, 0]]], 2: [[[0, 1], [1, 1], [1, 0.55], [0, 0.42], [0, 0], [1, 0]]],
  3: [[[0, 1], [1, 1], [1, 0], [0, 0]], [[0.25, 0.52], [1, 0.52]]], 4: [[[0.1, 1], [0, 0.38], [1, 0.38]], [[0.75, 0.8], [0.75, 0]]], 5: [[[1, 1], [0, 1], [0, 0.56], [1, 0.52], [1, 0], [0, 0]]],
  6: [[[1, 1], [0, 1], [0, 0], [1, 0], [1, 0.52], [0, 0.52]]], 7: [[[0, 1], [1, 1], [0.35, 0]]], 8: [[[0, 1], [0, 0], [1, 0], [1, 1], [0, 1]], [[0, 0.52], [1, 0.52]]],
  9: [[[1, 0.48], [0, 0.48], [0, 1], [1, 1], [1, 0], [0, 0]]],
};
function numbers(mesh, body, model, c, out) {
  const text = String(model.number);
  const { s } = body;
  for (const [middle, tall, wide, heights] of [[-FRONT, 0.17, 0.090, 1.17], [FRONT, 0.075, 0.040, 1.30]]) {
    if (mesh.detail && middle > 0) continue;
    const gap = wide * 1.45;
    [...text].forEach((digit, i) => {
      const from = (i - (text.length - 1) / 2) * gap - wide / 2;
      for (const line of DIGITS[digit]) for (let k = 0; k + 1 < line.length; k++) {
        // Read from the left by somebody who looks at it, where angles grow to the right.
        const place = ([x, y]) => [middle + (from + x * wide) / 0.155, heights + y * tall];
        const [a, b] = [place(line[k]), place(line[k + 1])];
        const reach = wide * 0.115;
        const l = Math.sqrt(((b[0] - a[0]) * 0.155) ** 2 + (b[1] - a[1]) ** 2) || 1;
        const d = [((b[0] - a[0]) / l) * reach, ((b[1] - a[1]) / l) * reach];
        ribbon(mesh, (u, v, o) => body.trunk(v, u, o), [[a[0] - d[0], a[1] - d[1]], [b[0] + d[0], b[1] + d[1]]], wide * 0.24 * s, out + 0.012 * s, c.trim,
          { bind: (u, v, p) => body.trunkBind(p), fine: 1, thick: 0.004 * s });
      }
    });
  }
}

function buildBottom(mesh, body, model, bottom, c, skin, covered, shaft) {
  const { s } = body;
  const legs = c.bottom;
  if (bottom.skirt) {
    legCloth(mesh, body, { high: 1.0, to: 0.09, out: () => 0, look: () => skin, dark: null });
    skirtCloth(mesh, body, { high: 1.045, to: bottom.skirt, out: bottom.out * s, flare: bottom.flare, look: () => legs, pleats: 1 });
    return;
  }
  const short = bottom.to > 0.4;
  const paint = (v, a, part) => {
    if (bottom.stripe && part === 'leg' && Math.abs(cos(a)) > 0.93 && v < 0.86) return c.trim;
    if (bottom.cuffed && v < bottom.to + 0.03) return tone(legs, 0.82);
    return legs;
  };
  legCloth(mesh, body, {
    high: Math.min(1.055, covered + 0.11), to: bottom.to - (mesh.detail === 2 && bottom.cuffed ? 0.05 : 0), tuck: bottom.to < shaft ? shaft : 0, look: paint,
    wide: short ? 0 : bottom.wide * s, drawn: bottom.cuffed ? bottom.to : 0, loose: bottom.loose,
    out: (v) => (v > covered + 0.015 ? 0.002 : short ? bottom.out + 0.020 * soft(0.85, 0.55,
      v) : bottom.out * (v > 1 ? 0.7 : 1) + (bottom.cuffed ? bottom.puff * hill(((v - 0.235) / 0.10) ** 2) + 0.008 * hill(((v - 0.74) / 0.16) ** 2) : 0)) * s,
  });
  for (const side of [1, -1]) {
    if (short) legSleeve(mesh, body, side, { from: bottom.to + 0.06, to: SHOES[model.shoes].socks ? SHOES[model.shoes].socks - 0.03 : 0.06, out: () => 0, look: () => skin, dark: null });
    if (mesh.detail === 2) continue;
    const surface = (a, v, o) => body.leg(side, v, side > 0 ? a : PI - a, o);
    const o = { bind: (a, v) => body.legBind(side, v), flip: side < 0 };
    if (bottom.pouches) {
      sheet(mesh, surface, [-0.62, -0.2, 0.25, 0.62], [0.56, 0.61, 0.665, 0.70], (bottom.out + 0.016) * s, tone(legs, 0.94), { ...o, thick: 0.016 * s });
      sheet(mesh, surface, [-0.68, 0, 0.68], [0.672, 0.71], (bottom.out + 0.021) * s, tone(legs, 0.82), { ...o, thick: 0.010 * s });
    }
    if (bottom.pockets && !mesh.detail) ribbon(mesh, (a, v, k) => body.trunk(v, a, k),
      [[side > 0 ? 0.62 : PI - 0.62, 1.035], [side > 0 ? 0.42 : PI - 0.42, 0.975], [side > 0 ? 0.05 : PI - 0.05, 0.955]], 0.006 * s, (bottom.out + 0.003) * s,
      tone(legs, 1.25), { bind: (a, v, p) => body.trunkBind(p), thick: 0.003 * s });
    if (bottom.seams && !mesh.detail) ribbon(mesh, surface, [0.84, 0.70, 0.55, 0.49, 0.42, 0.28, 0.09].map((v) => [0, v]), 0.005 * s,
      Math.max(bottom.out, 0) * s + 0.0035 * s, tone(legs, 1.2), { bind: o.bind, thick: 0.004 * s, fine: 1 });
  }
}

function buildShoe(mesh, body, model, side, shoes, cloth, skin) {
  const { s } = body;
  if (shoes.bare) { foot(mesh, body, side, { look: skin, bare: true, out: -0.002 }); return; }
  const l = model.armour === 'knight' ? look(model.armour_colour, 'steel', { wear: model.wear }) : cloth(model.shoes_colour, shoes.material);
  if (shoes.material === 'plain') l[4] = 70;
  foot(mesh, body, side, { look: l, sole: look(shoes.sole, 'rubber', { wear: model.wear }), thick: shoes.thick, heel: shoes.heel ?? 0, out: shoes.out ?? 0.004,
    laces: shoes.laces ? look(shoes.material === 'plain' ? '#f4f2ec' : '#4a4038', 'cloth') : null, stripe: shoes.stripe ? cloth(model.trim, 'plain') : null,
    toe: model.shoes === 'boots' ? tone(l, 0.85) : null });
  const leg = (a, v, o) => body.leg(side, v, a, o);
  const bind = (a, v) => body.legBind(side, v);
  const round = steps(0, 2 * PI, [14, 8, 6][mesh.detail]).slice(0, -1);
  if (shoes.socks) sheet(mesh, leg, round, [0.05, 0.12, 0.22, 0.32, shoes.socks - 0.03, shoes.socks], (a, v) => (v > shoes.socks - 0.035 ? 0.007 : 0.004) * s,
    cloth(model.top_colour), { closed: true, bind, thick: 0.006 * s, crease: -2 });
  if (shoes.shaft && model.armour !== 'knight') {
    const over = 0.013 * s;
    const top = shoes.shaft;
    sheet(mesh, leg, round, [0.055, 0.085, 0.12, ...(top > 0.3 ? [0.2, 0.3] : []), top - 0.03, top],
      (a, v) => over + (v < 0.07 ? -0.006 : v > top - 0.01 ? 0.005 : 0) * s, l, { closed: true, bind, thick: 0.012 * s, crease: -2 });
    if (!mesh.detail) sheet(mesh, leg, round, [top - 0.026, top + 0.004], over + 0.008 * s, tone(l, 0.8), { closed: true, bind, thick: 0.008 * s });
  }
}

// ---- The joints of a person ----

const D = Math.sqrt(0.5);
/** The turn that takes the three directions (each square to the others) at rest to those of a frame. */
function turnBetween(from, to) {
  // to * transposed(from), as a quaternion.
  const m = (r, c) => to[0][r] * from[0][c] + to[1][r] * from[1][c] + to[2][r] * from[2][c];
  const t = m(0, 0) + m(1, 1) + m(2, 2);
  let q;
  if (t > 0) { const k = Math.sqrt(t + 1) * 2; q = [(m(2, 1) - m(1, 2)) / k, (m(0, 2) - m(2, 0)) / k, (m(1, 0) - m(0, 1)) / k, k / 4]; }
  else if (m(0, 0) > m(1, 1) && m(0, 0) > m(2, 2)) { const k = Math.sqrt(1 + m(0, 0) - m(1, 1) - m(2, 2)) * 2; q = [k / 4, (m(0, 1) + m(1, 0)) / k, (m(0, 2) + m(2, 0)) / k, (m(2, 1) - m(1, 2)) / k]; }
  else if (m(1, 1) > m(2, 2)) { const k = Math.sqrt(1 + m(1, 1) - m(0, 0) - m(2, 2)) * 2; q = [(m(0, 1) + m(1, 0)) / k, k / 4, (m(1, 2) + m(2, 1)) / k, (m(0, 2) - m(2, 0)) / k]; }
  else { const k = Math.sqrt(1 + m(2, 2) - m(0, 0) - m(1, 1)) * 2; q = [(m(0, 2) + m(2, 0)) / k, (m(1, 2) + m(2, 1)) / k, k / 4, (m(1, 0) - m(0, 1)) / k]; }
  return Float64Array.from(q);
}
const axes = (f) => [f.slice(0, 3), f.slice(3, 6), f.slice(6, 9)];
/**
 * Where a hand holds things while the arms are at rest: x away from the palm for the right hand, y towards the thumb,
 * z along the fingers. A held thing is laid with its `grip` on this frame.
 */
export function gripFrame(body, side) {
  const wrist = body.at[side > 0 ? 'hand_right' : 'hand_left']; const k = body.armLong * body.hands;
  const d = [side * D, -D, 0]; const back = [side * D, D, 0];
  const at = along(along(wrist, d, 0.080 * k), back, -0.030 * k);
  return [...back.map((n) => n * side), 0, 0, 1, ...d, ...at];
}

/** `held` is { right, left }, each { carry, grip, support } with frames in the held thing's own places. */
export function personRig(body, head, held = {}) {
  const joints = body.names.map((name, i) => ({ name, parent: body.parents[i], at: body.at[name] }));
  const { at, armLong } = body;
  const far = (a, b) => size(sub(at[a], at[b]));
  const [right, left] = [gripFrame(body, 1), gripFrame(body, -1)];
  const plain = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const own = (hand, thing) => { // the turn of the hand against that of the thing in it
    const g = thing?.grip ? axes(thing.grip) : plain;
    return turnBetween(axes(hand), g);
  };
  const rig = new Rig('person', joints);
  const sub3 = (a, b) => sub(a, b);
  const thing = held.right;
  const gripLeft = own(left, held.left);
  let support = [0, 0, 0]; let supportTurn = Float64Array.of(0, 0, 0, 1);
  if (thing?.support) {
    supportTurn = turnBetween(plain, axes(thing.support));
    // From the middle of the grip to the left wrist, in the thing's own directions.
    const offset = sub3(at.hand_left, left.slice(9));
    const t = new Float64Array(8); t.set(supportTurn, 0); multiply(t, 0, t, 0, gripLeft, 0);
    const o = [0, 0, 0]; rotate(o, 0, t, 0, ...offset);
    support = add(sub3(thing.support.slice(9), thing.grip.slice(9)), o);
  }
  rig.measure = {
    leg: at.thigh_right[1], bones: far('thigh_right', 'shin_right') + far('shin_right', 'foot_right'), arm: 0.54 * armLong,
    ball: at.toes_right[2] - at.foot_right[2], heel: -0.045 * body.legs, ankle: at.foot_right[1],
    grip: right.slice(9), gripRight: own(right, thing), gripLeft, support, supportTurn,
  };
  rig.holds = { right: thing?.carry ?? 'none', left: held.left?.carry ?? 'none', two: Boolean(thing?.support) };
  const s = body.s;
  const place = (p) => [1, 0, 0, 0, 1, 0, 0, 0, 1, ...p];
  Object.assign(rig.points, {
    hand_right: { joint: J.hand_right, frame: right }, hand_left: { joint: J.hand_left, frame: left },
    head: { joint: J.head, frame: place(add(at.head, [0, body.headTall * 0.5, 0])) }, crown: { joint: J.head, frame: place([0, body.chin + body.headTall, at.head[2]]) },
    eyes: { joint: J.head, frame: place(head.place([0, head.eyeY, head.eyeZ + 0.1])) }, mouth: { joint: J.head, frame: place(head.place([0, 0.17, 0.42])) },
    chest: { joint: J.chest, frame: place(body.trunk(1.32, PI / 2, 0)) }, back: { joint: J.chest, frame: place(body.trunk(1.3, -PI / 2, 0)) },
    hips: { joint: J.hips, frame: place(at.hips) }, foot_right: { joint: J.foot_right, frame: place([at.foot_right[0], 0, at.foot_right[2]]) },
    foot_left: { joint: J.foot_left, frame: place([at.foot_left[0], 0, at.foot_left[2]]) },
    shoulder_right: { joint: J.chest, frame: place(add(at.shoulder_right, [0, 0.07 * s, 0])) }, shoulder_left: { joint: J.chest, frame: place(add(at.shoulder_left, [0, 0.07 * s, 0])) },
  });
  return rig;
}
