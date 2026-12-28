/*! [shape:car */
// The vehicles of `car` blocks: our own bodies, built from shaped cross-sections, the picture on their paint, and the
// shader of clear-coated paint that mirrors the sky, dark glass and lamps. Only the table in garage.js reaches what is
// here. x right, y up, z forward, in metres, with the ground at 0 and the middle of the car at z = 0.

import { Shape, curve } from '../../../core/page/shape.js';
import { FRAME, clamp, hashText, light, mix, rounded, soft, useTexture } from '../../../core/page/gl.js';
import { LAMPS } from './air.js';
import { MIRROR, vivid } from './paint.js';
import { rideOf } from '../rules/ride.mjs';

// What the car shader reads: [paint 1, second colour .5, glass .25 or own shade 0;
// shade; what glows: a front .5, a back 1; shine]. Paint, glass and the car's
// two ends also read its picture, each in its own way: see `drawPicture`.
const PAINT = [1, 0, 0, 1];
const SECOND = [0.5, 0, 0, 0.45];
const BLACK = [0, 0.13, 0, 0.12];
const DARK = [0, 0.045, 0, 0];
const GLASS = [0.25, 0, 0, 1];
const METAL = [0, 0.55, 0, 0.6];
const NOSE = [1, 0, 0.5, 1];
const TAIL = [1, 0, 1, 1];
const LAMP = [0, 0.1, 0.5, 1]; // a round one; its place on the picture is its place on the glass

/**
 * Lines run from the back to the front as [z, value]:
 * wide (half the width), hip (height of the sides), deck (height of the middle).
 * cabin: [z where the windscreen starts, z where the roof starts, z where it
 * ends, z where the back window ends, roof height, half width below, above].
 * nose, tail and their lamps: [middle of the lamp as a share of the half width,
 * as a share of the height, half the width of its glow in metres].
 */
const BODIES = {
  wedge: {
    back: -2.2, front: 2.3, axles: [-1.32, 1.36], radius: [0.35, 0.33], floor: 0.13, nose: 0.34, tail: 0.1,
    wide: [[-2.2, 0.93], [-1.3, 1.01], [-0.2, 0.92], [0.6, 0.93], [1.4, 0.98], [2.3, 0.8]],
    hip: [[-2.2, 0.84], [-1.35, 0.92], [-0.3, 0.72], [0.5, 0.7], [1.3, 0.79], [2.3, 0.47]],
    deck: [[-2.2, 0.86], [-1.5, 0.87], [0, 0.74], [1.0, 0.68], [1.7, 0.56], [2.3, 0.41]],
    cabin: [1.12, 0.12, -0.5, -1.75, 1.13, 0.75, 0.52],
    noseLamp: [0.74, 0.7, 0.2], tailLamp: [0.72, 0.72, 0.24],
    lights: 'slits', tails: 'bar', scoop: 'sides', pipes: 'middle', louvres: true,
  },
  coupe: {
    back: -2.2, front: 2.35, axles: [-1.35, 1.42], radius: [0.35, 0.35], floor: 0.15, nose: 0.3, tail: 0.14,
    wide: [[-2.2, 0.84], [-1.35, 0.98], [-0.2, 0.92], [0.6, 0.92], [1.4, 0.96], [2.35, 0.78]],
    hip: [[-2.2, 0.82], [-1.35, 0.93], [-0.3, 0.79], [0.5, 0.78], [1.4, 0.83], [2.35, 0.56]],
    deck: [[-2.2, 0.88], [-1.6, 0.91], [0, 0.84], [0.8, 0.84], [1.7, 0.75], [2.35, 0.53]],
    cabin: [0.72, -0.12, -0.75, -1.85, 1.27, 0.76, 0.54],
    noseLamp: [0.8, 0.68, 0.1], tailLamp: [0.7, 0.7, 0.1],
    lights: 'eyes', tails: 'pods', pipes: 'sides',
  },
  muscle: {
    back: -2.3, front: 2.4, axles: [-1.4, 1.45], radius: [0.38, 0.35], floor: 0.18, nose: 0.12, tail: 0.08,
    wide: [[-2.3, 0.94], [-1.4, 1.02], [-0.2, 0.94], [0.6, 0.94], [1.45, 0.99], [2.4, 0.93]],
    hip: [[-2.3, 0.9], [-1.4, 0.98], [-0.3, 0.86], [0.5, 0.86], [1.4, 0.89], [2.4, 0.8]],
    deck: [[-2.3, 0.93], [-1.6, 0.96], [0, 0.93], [0.7, 0.95], [1.7, 0.92], [2.4, 0.81]],
    cabin: [0.5, -0.12, -0.85, -1.7, 1.33, 0.78, 0.6],
    noseLamp: [0.78, 0.66, 0.11], tailLamp: [0.62, 0.72, 0.26],
    lights: 'grille', tails: 'blocks', scoop: 'bonnet', pipes: 'sides',
  },
  rally: {
    back: -1.95, front: 2.05, axles: [-1.22, 1.26], radius: [0.35, 0.35], floor: 0.2, nose: 0.22, tail: 0.1,
    wide: [[-1.95, 0.88], [-1.2, 1.0], [-0.2, 0.89], [0.5, 0.89], [1.25, 0.98], [2.05, 0.8]],
    hip: [[-1.95, 0.92], [-1.2, 0.96], [-0.2, 0.87], [0.5, 0.85], [1.25, 0.89], [2.05, 0.66]],
    deck: [[-1.95, 0.95], [-1.2, 0.95], [0, 0.92], [0.9, 0.93], [1.5, 0.85], [2.05, 0.66]],
    cabin: [0.92, 0.28, -1.35, -1.86, 1.47, 0.76, 0.6],
    noseLamp: [0.8, 0.7, 0.13], tailLamp: [0.93, 0.66, 0.1],
    lights: 'pair', tails: 'pillars', scoop: 'roof', pipes: 'one', fogs: true,
  },
  hyper: {
    back: -2.3, front: 2.35, axles: [-1.36, 1.42], radius: [0.36, 0.34], floor: 0.11, nose: 0.42, tail: 0.18,
    wide: [[-2.3, 0.9], [-1.4, 1.04], [-0.4, 0.86], [0.5, 0.86], [1.4, 1.0], [2.35, 0.78]],
    hip: [[-2.3, 0.86], [-1.4, 0.95], [-0.5, 0.68], [0.5, 0.66], [1.4, 0.81], [2.35, 0.4]],
    deck: [[-2.3, 0.8], [-1.5, 0.84], [-0.3, 0.72], [1.0, 0.62], [1.8, 0.48], [2.35, 0.33]],
    cabin: [1.3, 0.4, -0.25, -1.9, 1.07, 0.66, 0.4],
    noseLamp: [0.76, 0.7, 0.2], tailLamp: [0.62, 0.72, 0.24],
    lights: 'dots', tails: 'ring', scoop: 'sides', pipes: 'middle', fin: true,
  },
  buggy: {
    back: -1.7, front: 1.8, axles: [-1.25, 1.3], radius: [0.46, 0.43], floor: 0.36, nose: 0.3, tail: 0.05, open: true,
    wide: [[-1.7, 0.5], [-0.9, 0.66], [0.3, 0.7], [1.0, 0.55], [1.8, 0.36]],
    hip: [[-1.7, 0.9], [-0.9, 0.86], [0, 0.78], [0.6, 0.8], [1.8, 0.62]],
    deck: [[-1.7, 0.98], [-1.0, 0.98], [0, 0.8], [0.6, 0.94], [1.8, 0.64]],
    cabin: [0.62, 0.15, -0.72, -1.15, 1.62, 0.6, 0.52],
    noseLamp: [0.62, 0.62, 0.08], tailLamp: [0.68, 0.66, 0.09],
    lights: 'eyes', tails: 'pods', pipes: 'one',
  },
};

/** The body of a car. The language knows no others. */
function bodyOf({ body }) {
  if (!BODIES[body]) throw new Error(`No car has the body "${body}"`);
  return BODIES[body];
}

const SPOKES = { wedge: 5, coupe: 7, muscle: 5, rally: 6, hyper: 10, buggy: 8 };
const LIFT = { low: -0.03, normal: 0, high: 0.13 };
const TRACK = 0.86; // from the middle of the car to the middle of a wheel

/** A car as it was made. Upgrades make one thing on it larger each: see `carShape`. */
const NO_STEPS = { engine: 0, tyres: 0, nitro: 0 };

/** The wheels, those at the back first: see `addWheels`. What tyres gain goes to the outside. */
export function wheelsOf(car, { tyres } = NO_STEPS) {
  const body = bodyOf(car);
  const more = 0.022 * tyres;
  const [r, g, b] = light(car.paint);
  const grey = r + g + b > 1.6 ? 0.09 : 0.36; // dark rims on pale cars
  return body.axles.flatMap((z, axle) => [-1, 1].map((side) => ({
    x: side * ((body.open ? 0.94 : TRACK) + more * 0.9), z, radius: body.radius[axle], wide: (body.open ? 0.17 : 0.135 + (axle ? 0 : 0.02)) + more, front: axle === 1,
    rim: [grey, grey, grey * 1.04], spokes: SPOKES[car.body],
  })));
}

/** Where the exhausts end, for flames. */
function pipesOf(car) {
  const body = bodyOf(car);
  const y = (body.open ? 0.62 : 0.3) + (LIFT[car.height] ?? 0);
  const x = { middle: [-0.12, 0.12], sides: [-0.58, 0.58], one: [body.open ? 0 : 0.5] }[body.pipes];
  return x.map((at) => [at, y, body.back - 0.08 - body.tail * 0.8]);
}

const ROUND = 0.055; // how far the nose and tail are rounded off

/** The heights and widths of a car along its length, as functions of z. */
function shell(car) {
  const body = bodyOf(car);
  const lift = LIFT[car.height] ?? 0;
  const { back, front, cabin } = body;
  const [wideLine, hipLine, deckLine] = [body.wide, body.hip, body.deck].map(curve);
  const inset = (z) => {
    const k = 1 - Math.min(ROUND, z - back, front - z) / ROUND;
    return ROUND * (1 - Math.sqrt(Math.max(0, 1 - k * k))); // k may be a hair over 1
  };
  const wide = (z) => wideLine(z) - inset(z);
  const hip = (z) => hipLine(z) + lift - inset(z);
  const deck = (z) => deckLine(z) + lift - inset(z);
  const floor = () => body.floor + lift;
  const top = (z, share) => mix(deck(z), hip(z), soft(0.3, 1, share));
  // The cabin stands on the deck; `roof` is its outline from the side.
  const [z0, z1, z2, z3, high, below] = cabin;
  const base = (z) => top(z, clamp(below / (wide(z) - 0.11), 0, 1)) - 0.03;
  const peak = high + lift;
  const roof = body.open ? null : curve([[z3, base(z3) + 0.01], [mix(z3, z2, 0.55), mix(base(z3), peak, 0.62)], [z2, peak - 0.035], [mix(z2, z1, 0.55), peak], [z1, peak - 0.03], [mix(z1, z0, 0.5), mix(peak, base(z0), 0.47)], [z0, base(z0) + 0.01]]);
  return { body, lift, back, front, wide, hip, deck, floor, top, base, peak, roof };
}

/** Where a point goes when the nose and tail are rounded, as seen from above and from the side. */
function bent(body, lift, x, y, z) {
  const f = soft(body.front - 1.15, body.front, z);
  const b = soft(body.back + 0.8, body.back, z);
  const across = (x * x) / 0.95;
  const high = y - body.floor - lift;
  return [
    x, y,
    z - f * (across * body.nose + Math.abs(high - 0.22) * body.nose * 0.55)
      + b * (across * body.tail - (high > 0.3 ? 0 : (high - 0.3) * 0.45)),
  ];
}

/** Where the lamps are, for their glow: { nose, tail }, each [x, y, z, half the width of the glow]. */
export function lampsOf(car) {
  const { body, lift, wide, hip, floor, back, front } = shell(car);
  const place = ([x, y, size], z) => {
    const across = x * (wide(z) - 0.05);
    const up = mix(floor(z), hip(z), y);
    return [...bent(body, lift, across, up, z), size];
  };
  return { nose: place(body.noseLamp, front), tail: place(body.tailLamp, back) };
}

// The picture of a car: its two ends side by side at the top, then the car from
// above, then from the side.
const SHEET = { wide: 1024, high: 512, long: 5.12, above: 2.2, side: 1.7, end: 2.4, endHigh: 1.3 };
const SMALLER = 0.75; // the picture is made at this size: sharp enough in the garage, and quick to send
const aboveUv = (p) => [(p[2] + SHEET.long / 2) / SHEET.long, 0.4375 + (p[0] / SHEET.above) * 0.375];
const sideUv = (p) => [(p[2] + SHEET.long / 2) / SHEET.long, (clamp(p[1], 0, SHEET.side) / SHEET.side) * 0.248];
/** An end's picture goes on round the corner, so that lamps do too. */
const endUv = (end, middle) => (p) => [
  middle + (clamp(p[0] + Math.sign(p[0]) * Math.abs(p[2] - end) * 0.6, -1.19, 1.19) / SHEET.end) * 0.5,
  0.627 + (clamp(p[1], 0, SHEET.endHigh) / SHEET.endHigh) * 0.373,
];

/** Builds one car. `near` is the full model; otherwise a light one. `steps`: engines have larger exhausts, nitro has a larger wing. */
export function carShape(car, near, steps = NO_STEPS) {
  const form = shell(car);
  const { body, lift, back, front, wide, hip, deck, floor, top } = form;
  const shape = new Shape();
  const arch = (axle) => body.radius[axle] + (body.open ? 0 : 0.055) + Math.max(0, lift) * 0.5;

  // ---- Stations from the back to the front, close together over the wheels ----
  const stations = [];
  const arches = body.open ? [] : [0, 1];
  for (const axle of arches) {
    const steps = near ? 10 : 3;
    const r = arch(axle);
    stations.push([body.axles[axle] - r - 0.004, 0], [body.axles[axle] + r + 0.004, 0]);
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI * (1 - i / steps);
      stations.push([body.axles[axle] + Math.cos(a) * r, body.radius[axle] + Math.sin(a) * r]);
    }
  }
  const gap = near ? 0.2 : 0.7;
  for (let i = 0; i <= Math.round((front - back) / gap); i++) {
    const z = back + ((front - back) * i) / Math.round((front - back) / gap);
    if (!arches.some((axle) => Math.abs(z - body.axles[axle]) < arch(axle) + gap * 0.35)) stations.push([z, 0]);
  }
  for (const d of near ? [ROUND * 0.3, ROUND] : body.open ? [] : [ROUND]) stations.push([back + d, 0], [front - d, 0]);
  stations.sort((a, b) => a[0] - b[0]);

  // Up the side, as shares of the way from the lower edge to the hip.
  const ups = near ? [0, 0.12, 0.38, 0.66, 0.88, 1] : [0, 0.45, 1];
  const outs = near ? [0.045, 0.005, 0, 0.022, 0.05, 0.11] : [0.03, 0, 0.1];
  // Across the top, as shares of the width at the hip.
  const across = near ? [0.86, 0.64, 0.36, 0] : [0.55, 0];
  const inner = Math.min(0.56, wide(front) - 0.1); // half the width of the floor

  const half = ([z, over]) => {
    const w = wide(z);
    const under = floor();
    const low = Math.max(under, over);
    const high = hip(z);
    // The roof of a wheel's arch stays under the bonnet.
    const points = [[inner, under], [inner, Math.max(under, Math.min(low, top(z, inner / (w - outs[outs.length - 1])) - 0.03))]];
    ups.forEach((up, i) => points.push([w - outs[i] + (over && i < 2 ? 0.035 : 0), mix(low, high, up)]));
    const edge = w - outs[outs.length - 1];
    across.forEach((share) => points.push([edge * share, top(z, share)]));
    return points;
  };
  const rows = stations.map((station) => {
    const right = half(station);
    const left = right.slice(0, -1).reverse().map(([x, y]) => [-x, y]);
    return [...right, ...left].map(([x, y]) => [x, y, station[0]]);
  });
  const sides = 1 + ups.length; // columns before the top begins
  const columns = rows[0].length - 1;
  const mirrored = (j) => Math.min(j, columns - 1 - j);
  const zOf = (i) => (stations[i][0] + stations[i + 1][0]) / 2;
  const intake = body.scoop === 'sides' ? body.axles[0] + arch(0) : null;
  const atNose = (i) => zOf(i) > front - 0.4;
  const atTail = (i) => zOf(i) < back + 0.3;
  const [noseUv, tailUv] = [endUv(front, 0.25), endUv(back, 0.75)];
  const sideLook = (i, j) => {
    const k = mirrored(j);
    if (k < 2) return DARK;
    if (k === 2 && near) return stations[i][1] || stations[i + 1][1] ? BLACK : SECOND;
    if (near && intake !== null && k === 5 && zOf(i) > intake + 0.02 && zOf(i) < intake + 0.5) return DARK;
    // Lamps wrap round the corners.
    return body.open ? PAINT : atNose(i) ? NOSE : atTail(i) ? TAIL : PAINT;
  };
  const isTop = (j) => mirrored(j) >= sides;
  shape.grid(rows, (i, j) => (isTop(j) ? PAINT : sideLook(i, j)), (p, i, j) => (isTop(j) ? aboveUv : body.open ? sideUv : atNose(i) ? noseUv : atTail(i) ? tailUv : sideUv)(p));
  // The floor. Its ends have the corners of the faces there, so it bends as they do and nothing stays open.
  const ends = [front, back].map((z) => {
    const line = [inner, ...across.map((s) => Math.min(inner, s * (wide(z) - outs[0])))];
    return [...line, ...line.slice(0, -1).reverse().map((x) => -x)].map((x) => [x, floor(), z]);
  });
  shape.grid(ends, DARK);

  // ---- The faces at the front and back ----
  const face = (z, look, uv) => {
    const shares = [1, ...across];
    const line = [...shares.map((s) => -s), ...shares.slice(0, -1).reverse()];
    const w = wide(z);
    const edge = w - outs[outs.length - 1];
    // The outermost points are those of the sides, so no gap opens.
    const turned = line.map((s) => ups.map((up, i) => [s * (Math.abs(s) === 1 ? w - outs[i] : mix(w - outs[i], edge, up)), mix(floor(z), hip(z), up) + (top(z, Math.abs(s)) - hip(z)) * up, z]));
    // The grid's first direction goes to the viewer's right.
    if (z > 0) turned.reverse();
    shape.grid(turned, look, uv);
  };
  face(front, NOSE, noseUv);
  face(back, TAIL, tailUv);

  if (body.open) cage(shape, body, near, lift);
  else cabin(shape, form, near);
  if (near) details(shape, form, steps.engine);
  if (body.fogs) fogs(shape, form, near);
  spoiler(shape, car, body, deck, hip, near, steps.nitro);

  // Round the nose and tail; equal points move alike, so no gaps open.
  shape.bend((x, y, z) => bent(body, lift, x, y, z));
  return shape;
}

function cabin(shape, { body, base, peak, roof }, near) {
  const [z0, z1, z2, z3, , below, above] = body.cabin;
  const stations = near
    ? [z3, mix(z3, z2, 0.25), mix(z3, z2, 0.5), mix(z3, z2, 0.72), z2 - 0.1, z2, mix(z2, z1, 0.5), z1, z1 + 0.07, mix(z1, z0, 0.3), mix(z1, z0, 0.55), mix(z1, z0, 0.8), z0]
    : [z3, mix(z3, z2, 0.5), z2, z1, z0];
  const rows = stations.map((z) => {
    const low = base(z);
    const high = Math.max(low + 0.004, roof(z));
    const share = clamp((high - low) / (peak - base(0)), 0, 1);
    const top = mix(below, above, share);
    const right = near
      ? [[below, low - 0.03], [below - 0.008, Math.min(low + 0.03, high)], [top + 0.035, Math.max(low, high - 0.055)], [top - 0.025, high - 0.008 * share], [top * 0.86, high + 0.012 * share], [top * 0.45, high + 0.035 * share], [0, high + 0.045 * share]]
      : [[below, low - 0.03], [top, high - 0.02], [0, high + 0.03 * share]];
    return [...right, ...right.slice(0, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x, y, z]);
  });
  const columns = rows[0].length - 1;
  const [first, second] = near ? [4, 7] : [2, 3]; // the roof
  const column = (j) => Math.min(j, columns - 1 - j);
  shape.grid(rows, (i, j) => {
    const k = column(j);
    const roofed = i >= first && i < second;
    if (!near) return k && roofed ? PAINT : GLASS;
    if (k === 0) return BLACK;
    if (k === 1) return GLASS; // its frame and pillars are on the picture
    if (roofed) return PAINT;
    return i < first && body.louvres && i % 2 ? BLACK : GLASS;
  }, (p, i, j) => (column(j) < (near ? 2 : 1) ? sideUv : aboveUv)(p));
}

// A buggy has bars and seats instead of a closed cabin.
function cage(shape, body, near, lift) {
  const [z0, z1, z2, z3, top, below, above] = body.cabin;
  const roof = top + lift;
  const bar = (a, b, r = 0.035) => {
    // A square bar between two points.
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...d);
    const u = Math.abs(d[1]) > l * 0.8 ? [0, 0, 1] : [0, 1, 0];
    const s = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]].map((v, _, all) => (v / Math.hypot(...all)) * r);
    const t = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]].map((v) => v / l);
    const ring = [[s, 1], [t, 1], [s, -1], [t, -1], [s, 1]];
    shape.grid(ring.map(([v, k]) => [a, b].map((p) => p.map((q, i) => q + v[i] * k))), SECOND);
  };
  for (const s of [-1, 1]) {
    bar([s * below, 0.8 + lift, z0], [s * above, roof, z1]);
    bar([s * above, roof, z1], [s * above, roof, z2]);
    bar([s * above, roof, z2], [s * below, 0.85 + lift, z3]);
    bar([s * above, roof, z2], [s * below, 0.8 + lift, z2 - 0.05]);
    if (!near) continue;
    for (const [z, x] of [[body.axles[0], 0.55], [body.axles[1], 0.42]]) {
      bar([s * x, 0.55 + lift, z - 0.12], [s * 0.86, 0.46, z], 0.03);
      bar([s * x, 0.7 + lift, z + 0.12], [s * 0.86, 0.5, z], 0.03);
    }
  }
  bar([-above, roof, z1], [above, roof, z1]);
  bar([-above, roof, z2], [above, roof, z2]);
  shape.box([0, roof + 0.02, mix(z1, z2, 0.5)], [above, 0.02, (z1 - z2) / 2], PAINT, { open: false });
  if (!near) return;
  for (const s of [-1, 1]) {
    shape.box([s * 0.27, 1.0 + lift, -0.5], [0.2, 0.32, 0.07], BLACK, { taper: 0.8 });
    shape.box([s * 0.27, 0.78 + lift, -0.25], [0.2, 0.08, 0.25], BLACK);
    for (const x of [0.13, 0.39]) roundLamp(shape, [s * x, roof + 0.12, z1], 0.085, 7);
  }
  shape.post([[[0.27, 1.28 + lift, -0.38], 0.06], [[0.27, 1.32 + lift, -0.38], 0.13], [[0.27, 1.44 + lift, -0.38], 0.13], [[0.27, 1.52 + lift, -0.38], 0.02]], 6, SECOND);
}

/** A round thing lying along the car, from its [z, radius] pairs, back to front. */
function turned(shape, [x, y, z], profile, sides, look, { sx = 1, sy = 1, uv = null } = {}) {
  const rows = [];
  for (let i = 0; i <= sides; i++) {
    const a = -(i / sides) * Math.PI * 2;
    rows.push(profile.map(([dz, r]) => [x + Math.cos(a) * r * sx, y + Math.sin(a) * r * sy, z + dz]));
  }
  shape.grid(rows, look, uv);
}

function roundLamp(shape, [x, y, z], r, sides) {
  turned(shape, [x, y, z], [[-0.07, r * 0.6], [0.01, r], [0.035, 0]], sides, (_, j) => (j ? LAMP : BLACK),
    { uv: (p) => [(p[0] - x) / r, (p[1] - y) / r] });
}

/** Four lamps before the bonnet of a rally car. */
function fogs(shape, { deck, front }, near) {
  for (const x of [-0.45, -0.16, 0.16, 0.45]) {
    const at = [x, deck(front - 0.1) + 0.08, front - 0.02];
    if (near) roundLamp(shape, at, 0.105, 10);
    else shape.quad([x + 0.09, at[1] - 0.08, front], [x - 0.09, at[1] - 0.08, front], [x - 0.09, at[1] + 0.09, front], [x + 0.09, at[1] + 0.09, front], LAMP, [1, -1, -1, -1, -1, 1, 1, 1]);
  }
}

function details(shape, { body, back, front, floor, deck, hip, wide, lift, peak }, engine) {
  const low = floor(0);
  // A blade under the nose, skirts along the sides.
  shape.box([0, low - 0.012, front - 0.12], [wide(front) + 0.07, 0.014, 0.2], BLACK, { open: false });
  if (!body.open) {
    const [a, b] = [body.axles[0] + 0.46, body.axles[1] - 0.46];
    for (const s of [-1, 1]) {
      shape.box([s * (wide((a + b) / 2) - 0.01), low + 0.005, (a + b) / 2], [0.05, 0.02, (b - a) / 2], BLACK, { open: false });
      // Mirrors.
      const z = body.cabin[0] - 0.42;
      const x = s * (body.cabin[5] + 0.18);
      turned(shape, [x, hip(z) + 0.17, z], [[-0.045, 0], [-0.045, 0.86], [-0.03, 1], [0.05, 0.82], [0.1, 0]], 8, (_, j) => (j ? PAINT : METAL), { sx: 0.115, sy: 0.065 });
      shape.box([s * (body.cabin[5] + 0.05), hip(z) + 0.09, z], [0.07, 0.015, 0.025], BLACK, { open: false });
    }
  }
  const pipeY = body.open ? 0.62 + lift : low + 0.16;
  const pipes = { middle: [-0.12, 0.12], sides: [-0.58, 0.58], one: [body.open ? 0 : 0.5] }[body.pipes];
  const [round, long] = [1 + engine * 0.27, engine * 0.028];
  for (const x of pipes) turned(shape, [x * (1 + (Math.abs(x) < 0.2 ? engine * 0.27 : 0)), pipeY, back],
    [[0.02, 0], [-0.03 - long, 0.05], [-0.075 - long, 0.057], [-0.07 - long, 0.066], [0.1, 0.066]].map(([z, r]) => [z, r * round]), 10, (_, j) => (j < 2 ? DARK : METAL));
  if (body.scoop === 'bonnet') {
    shape.box([0, deck(1.15) + 0.05, 1.12], [0.24, 0.07, 0.38], PAINT, { taper: 0.82 });
    shape.box([0, deck(1.45) + 0.045, 1.49], [0.19, 0.045, 0.02], DARK);
  }
  if (body.scoop === 'roof') {
    shape.box([0, peak + 0.06, 0.0], [0.2, 0.06, 0.24], PAINT, { taper: 0.8 });
    shape.box([0, peak + 0.06, 0.24], [0.16, 0.045, 0.02], DARK);
  }
  if (body.fin) shape.box([0, deck(-1.2) + 0.13, -1.5], [0.014, 0.17, 0.6], PAINT, { taper: 0.55 });
}

function spoiler(shape, car, body, deck, hip, near, nitro) {
  const { back } = body;
  const own = car.spoiler ?? 'none';
  const kind = own === 'none' && nitro ? 'lip' : own;
  const roofed = body.scoop === 'roof' || body.open;
  if (kind === 'none') return;
  const w = body.open ? 0.6 : 0.86;
  if (kind === 'lip') {
    const y = Math.max(deck(back + 0.1), hip(back + 0.1));
    shape.grid([-1, -0.5, 0, 0.5, 1].map((x) => [[x * w, y - 0.03, back + 0.42], [x * w, y + 0.09 + nitro * 0.035, back - 0.04 - nitro * 0.02], [x * w, y + 0.075 + nitro * 0.035, back - 0.07 - nitro * 0.02],
      [x * w, y - 0.03, back - 0.02]]).reverse(), PAINT);
    return;
  }
  const tall = kind === 'tall';
  const y = (roofed ? body.cabin[4] + (tall ? 0.3 : 0.12) : deck(back) + (tall ? 0.52 : 0.3)) + nitro * 0.035;
  const z = roofed ? body.cabin[2] - 0.35 : back + 0.12;
  const deep = (tall ? 0.2 : 0.17) + nitro * 0.03;
  // The blade: a thin wing, curved like the car's back.
  const blade = (lift, size, shift) => {
    const profile = [[-1, 0.045], [-0.35, 0.03], [0.4, 0.012], [1, 0], [0.4, -0.022], [-0.35, -0.012], [-1, 0.045]];
    const spans = near ? [-1, -0.5, 0, 0.5, 1] : [-1, 1];
    shape.grid(spans.map((x) => profile.map(([a, b]) => [x * w * 1.06, y + lift + b * 1.6 - (1 - x * x) * 0.02, z + shift + a * size])).reverse(), (_, j) => (j < 3 ? PAINT : SECOND));
  };
  blade(0, deep, 0);
  if ((tall || nitro > 1) && near) blade(-0.12, deep * 0.6, 0.1);
  for (const s of [-1, 1]) {
    shape.box([s * w * 1.07, y + 0.0, z], [0.014, 0.1, deep * 1.05], SECOND, { open: false });
    if (!roofed) {
      const low = deck(back + 0.2) - 0.05;
      shape.box([s * w * 0.6, (low + y) / 2, z + 0.03], [0.018, (y - low) / 2, 0.07], BLACK, { taper: 0.8 });
    }
  }
}

/** The number a car wears, always the same for one name. Some numbers stand for things nobody wants on a car. */
export function numberOf(name) {
  const n = (hashText(name) % 98) + 1;
  return [14, 18, 69, 88].includes(n) ? n + 1 : n;
}

const PICTURE = [SHEET.wide * SMALLER, SHEET.high * SMALLER];

/**
 * Draws the car's picture. Its colours are not colours but what is there:
 * on paint: red for dark lines, green for the stripe, blue for white;
 * on glass: red for the pane, whose soft edge makes its black frame, blue for light on it, and nothing for painted pillars;
 * on the ends: red for lamp glass, red and blue for what shines in it, green for openings, blue for white.
 */
function drawPicture(g, car, number = numberOf(car.name)) {
  const form = shell(car);
  const { body } = form;
  g.scale(SMALLER, SMALLER);
  g.fillStyle = '#000';
  g.fillRect(0, 0, SHEET.wide, SHEET.high);
  // Each part is drawn in metres, inside its own frame.
  const part = (left, top, wide, high, matrix, draw) => {
    g.save();
    g.beginPath(); g.rect(left, top, wide, high); g.clip();
    g.transform(...matrix);
    draw(g);
    g.restore();
  };
  const along = SHEET.wide / SHEET.long;
  part(0, 194, 1024, 188, [along, 0, 0, -192 / SHEET.above, 512, 288], () => fromAbove(g, car, form, number));
  part(0, 386, 1024, 126, [along, 0, 0, -127 / SHEET.side, 512, 512], () => fromTheSide(g, car, form));
  for (const end of [0, 1]) part(end * 512, 0, 511, 190, [512 / SHEET.end, 0, 0, -191 / SHEET.endHigh, 256 + end * 512, 191], () => (end ? tailPicture : nosePicture)(g, form, number));
}

const line = (g, points, wide, colour, closed = false) => {
  g.strokeStyle = colour; g.lineWidth = wide; g.lineJoin = g.lineCap = 'round';
  g.beginPath(); points.forEach(([x, y]) => g.lineTo(x, y)); if (closed) g.closePath();
  g.stroke();
};
const area = (g, points, colour) => { g.fillStyle = colour; g.beginPath(); points.forEach(([x, y]) => g.lineTo(x, y)); g.fill(); };
/** A gap between panels, with light on its lower edge. */
const gap = (g, points, closed) => { line(g, points.map(([x, y]) => [x + 0.006, y - 0.016]), 0.012, '#000048', closed); line(g, points, 0.013, '#d00000', closed); };
const lettering = (g, text, size) => {
  g.font = '900 50px Bahnschrift, "Roboto Condensed", "Arial Narrow", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.scale(size / 50, size / 50);
  g.fillText(text, 0, 0);
};
const striped = (car) => car.stripe && car.stripe !== 'none';

function fromAbove(g, car, { body, front }, number) { // z to the right, x up
  const [z0, z1, z2, z3, , below, above] = body.cabin;
  if (striped(car)) {
    g.fillStyle = '#0f0';
    if (body === BODIES.muscle || body === BODIES.coupe) for (const x of [-0.2, 0.2]) g.fillRect(-3, x - 0.11, 6, 0.22);
    else if (body === BODIES.rally || body === BODIES.buggy) { g.fillRect(-3, 0.22, 6, 0.4); g.fillRect(-3, 0.07, 6, 0.07); }
    else for (const s of [-1, 1]) area(g, [[2.6, s * 0.05], [2.6, s * 0.12], [-2.6, s * 0.52], [-2.6, s * 0.24]], '#0f0');
  }
  gap(g, [[z0 + 0.12, 0.72], [front - 0.32, 0.55], [front - 0.32, -0.55], [z0 + 0.12, -0.72]]);
  if (z3 > body.back + 0.3 || !body.open) gap(g, [[z3 - 0.05, 0.66], [body.back + 0.14, 0.6], [body.back + 0.14, -0.6], [z3 - 0.05, -0.66]]);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) line(g, [[1.35 + i * 0.13, s * 0.3], [1.3 + i * 0.13, s * 0.5]], 0.035, '#f00');
  if (body.open) return;
  // Windscreen and back window: painted pillars beside them, a black frame, light across the glass.
  for (const [low, high] of [[z0, z1], [z3, z2]]) {
    const pane = [[low, below - 0.09], [high, above - 0.07], [high, 0.07 - above], [low, 0.09 - below]];
    area(g, pane, '#f00');
    g.save();
    g.beginPath(); pane.forEach(([x, y]) => g.lineTo(x, y)); g.clip();
    const long = high - low;
    for (const [x, wide2, light] of [[-0.34, 0.2, '#ff0078'], [-0.02, 0.05, '#ff0060']]) area(g, [[low - long * 0.1, x], [low - long * 0.1, x + wide2], [high, x + wide2 + 0.34], [high, x + 0.34]], light);
    line(g, [[high, -1], [high, 1]], 0.09, '#800000'); // tinted at the top
    g.restore();
    line(g, pane, 0.045, '#800000', true);
  }
  g.fillStyle = '#00f'; // a number on the roof, to be read from behind
  g.translate((z1 + z2) / 2, 0);
  g.transform(0, 1, -1, 0, 0, 0);
  lettering(g, String(number), 0.52);
}

function fromTheSide(g, car, { body, base, roof, hip, floor }) { // z to the right, y up
  const [z0, z1, z2, z3] = body.cabin;
  if (striped(car)) area(g, [[body.axles[0] + 0.3, 0.72], [body.axles[1] + 0.1, 0.47], [body.axles[1] + 0.1, 0.43], [body.axles[0] + 0.3, 0.56]], '#0f0');
  if (body.open) { gap(g, [[-0.6, 0.86], [-0.6, 0.55], [0.4, 0.55], [0.4, 0.86]]); return; }
  const [a, b] = [z2 + 0.02, Math.min(z0 - 0.3, body.axles[1] - 0.44)]; // the door
  const sill = floor(0) + 0.13;
  gap(g, [[a, hip(a) - 0.02], [a - 0.05, mix(sill, hip(a), 0.5)], [a + 0.1, sill], [b - 0.05, sill], [b, sill + 0.1], [b, hip(b) - 0.02]]);
  line(g, [[body.axles[0] + 0.5, sill + 0.12], [body.axles[1] - 0.46, sill + 0.05]], 0.05, '#500000'); // a fold low on the door
  line(g, [[body.axles[0] + 0.5, sill + 0.085], [body.axles[1] - 0.46, sill + 0.02]], 0.02, '#000048');
  line(g, [[a + 0.1, hip(a) - 0.13], [a + 0.24, hip(a) - 0.135]], 0.03, '#f00');
  line(g, [[a + 0.1, hip(a) - 0.115], [a + 0.24, hip(a) - 0.12]], 0.01, '#0000a0');
  // Windows between painted pillars.
  const [from, to] = [mix(z3, z2, 0.42), mix(z0, z1, 0.2)];
  const middle = mix(z2, z1, 0.3);
  for (const [l, r] of [[from, middle - 0.035], [middle + 0.035, to]]) {
    const span = Array.from({ length: 7 }, (_, i) => l + ((r - l) * i) / 6);
    const pane = [...span.map((z) => [z, Math.max(base(z) + 0.05, roof(z) - 0.085)]), ...span.reverse().map((z) => [z, base(z) + 0.02])];
    area(g, pane, '#f00');
    g.save();
    g.beginPath(); pane.forEach(([x, y]) => g.lineTo(x, y)); g.clip();
    for (const [x, wide] of [[0.3, 0.2], [0.62, 0.05]]) area(g, [[l + x, 0], [l + x + wide, 0], [l + x + wide - 0.5, 1.7], [l + x - 0.5, 1.7]], '#ff0070');
    g.restore();
    line(g, pane, 0.035, '#800000', true);
  }
}

const [LENS, HOT, HOLE, WHITE] = ['#f00', '#f0f', '#0f0', '#00f'];
/** Tools to draw on both halves of an end at once. */
function halves(g) {
  const both = (draw) => { for (const s of [-1, 1]) { g.save(); g.scale(s, 1); draw(); g.restore(); } };
  const outline = (x, y, w, h, r) => rounded(g, x - w, y - h, w * 2, h * 2, r);
  return {
    disc: (x, y, r, colour) => both(() => { g.fillStyle = colour; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }),
    ring: (x, y, r, wide, colour) => both(() => { g.strokeStyle = colour; g.lineWidth = wide; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }),
    block: (x, y, w, h, r, colour) => both(() => { g.fillStyle = colour; outline(x, y, w, h, r); g.fill(); }),
    frame: (x, y, w, h, r, wide, colour) => both(() => { g.strokeStyle = colour; g.lineWidth = wide; outline(x, y, w, h, r); g.stroke(); }),
    area: (points, colour) => both(() => area(g, points, colour)),
    line: (points, wide, colour) => both(() => line(g, points, wide, colour)),
  };
}

function nosePicture(g, { body, front, wide, hip, floor }) { // x to the right, y up
  const d = halves(g);
  const [w, low, high] = [wide(front) - 0.05, floor(front), hip(front)];
  const [x, y] = [body.noseLamp[0] * w, mix(low, high, body.noseLamp[1])];
  const tall = high - low;
  const mesh = (l, r, bottom, top) => { for (let k = l; k < r; k += 0.05) d.line([[k, bottom], [k + 0.03, top]], 0.009, '#009000'); };
  if (body.lights !== 'grille') { // an opening low in the middle, and one on each side
    const wideHole = body.lights === 'eyes' ? 0.42 : 0.56;
    d.block(0, low + tall * 0.2, w * wideHole, tall * 0.13, 0.03, HOLE);
    mesh(0, w * wideHole - 0.04, low + tall * 0.1, low + tall * 0.3);
    if (!body.open) d.area([[w * (wideHole + 0.1), low + tall * 0.08], [w * (wideHole + 0.08), low + tall * 0.3], [w * 0.98, low + tall * 0.42], [w * 0.98, low + tall * 0.1]], HOLE);
  }
  // Each glass has a dark edge, or it would be lost on a white car.
  const lamp = (points) => { d.line([...points, points[0]], 0.035, HOLE); d.area(points, LENS); };
  if (body.lights === 'slits') { // a swept glass with two bright eyes over a bright line
    const k = tall / 0.3;
    lamp([[w + 0.19, y + 0.085 * k], [w * 0.62, y + 0.055 * k], [w * 0.36, y - 0.04 * k], [w * 0.44, y - 0.06 * k], [w + 0.05, y - 0.03 * k]]);
    d.line([[w * 0.42, y - 0.045 * k], [w * 0.7, y - 0.032 * k], [w + 0.05, y - 0.01 * k], [w + 0.13, y + 0.045 * k]], 0.016, HOT);
    d.disc(w * 0.72, y + 0.013 * k, 0.03, HOT); d.disc(w * 0.88, y + 0.024 * k, 0.03, HOT);
  } else if (body.lights === 'dots') { // a black line with four eyes and a hook round the corner
    lamp([[w + 0.22, y + 0.075], [w * 0.38, y + 0.024], [w * 0.38, y - 0.032], [w + 0.04, y - 0.018]]);
    for (const i of [0, 1, 2, 3]) d.disc(w * (0.47 + i * 0.14), y + 0.002 + i * 0.008, 0.02 + i * 0.002, HOT);
    d.line([[w * 1.02, y - 0.002], [w + 0.17, y + 0.055]], 0.018, HOT);
  } else if (body.lights === 'grille') { // everything behind one wide opening
    d.block(0, y, w - 0.02, tall * 0.19, 0.05, HOLE);
    d.block(0, low + tall * 0.2, w * 0.6, tall * 0.09, 0.03, HOLE);
    for (let i = -2; i < 3; i++) d.line([[0, y + i * 0.045], [w * 0.6, y + i * 0.045]], 0.01, '#007000');
    d.line([[0, y], [w * 0.6, y]], 0.014, WHITE);
    d.disc(0, y, 0.045, WHITE); d.disc(0, y, 0.03, HOLE);
    d.disc(x, y, 0.105, LENS); d.ring(x, y, 0.082, 0.02, HOT); d.disc(x, y, 0.036, HOT);
    d.block(w * 0.82, low + tall * 0.21, 0.06, 0.018, 0.018, HOT);
  } else if (body.lights === 'pair') { // a rounded glass with two eyes and a brow
    d.block(0, y, w * 0.5, 0.04, 0.03, HOLE);
    d.block(x + 0.03, y, 0.222, 0.112, 0.06, HOLE); d.block(x + 0.03, y, 0.2, 0.09, 0.05, LENS);
    d.disc(x - 0.09, y - 0.008, 0.05, HOT); d.disc(x + 0.04, y - 0.008, 0.05, HOT);
    d.line([[x - 0.14, y + 0.066], [x + 0.2, y + 0.066]], 0.014, HOT);
  } else { // one round eye
    const r = body.open ? 0.085 : 0.11;
    d.disc(x, y, r * 1.12, HOLE); d.disc(x, y, r, LENS); d.ring(x, y, r * 0.76, 0.018, HOT); d.disc(x, y, r * 0.36, HOT);
  }
}

function tailPicture(g, { body, back, wide, hip, floor }, number) { // x to the right, y up
  const d = halves(g);
  const [w, low, high] = [wide(back) - 0.05, floor(back), hip(back)];
  const [x, y] = [body.tailLamp[0] * w, mix(low, high, body.tailLamp[1])];
  const tall = high - low;
  if (body.open) {
    d.block(0, low + 0.03, w, 0.06, 0.02, HOLE);
    d.disc(x, y, 0.098, HOLE); d.disc(x, y, 0.085, LENS); d.ring(x, y, 0.055, 0.02, HOT);
    return;
  }
  // Under the bumper: an opening with fins that carry on the paint.
  d.area([[0, 0], [0, low + tall * 0.3], [w * 0.62, low + tall * 0.3], [w * 0.76, low + tall * 0.17], [w + 0.4, low + tall * 0.17], [w + 0.4, 0]], HOLE);
  for (const at of [0.24, 0.36, 0.48]) d.line([[at * 0.92, low], [at, low + tall * 0.24]], 0.014, '#00d800');
  d.block(w * 0.88, low + tall * 0.27, 0.07, 0.014, 0.014, '#a00000');
  d.line([[0, low + tall * 0.36], [w * 0.7, low + tall * 0.36], [w + 0.1, low + tall * 0.3]], 0.012, '#00a000');
  if (body.tails === 'bar') { // one line from side to side, with three teeth under each end
    d.block(0, y - 0.01, w + 0.2, 0.115, 0.05, HOLE);
    d.block(0, y + 0.045, w + 0.13, 0.026, 0.02, LENS);
    d.block(0, y + 0.045, w + 0.12, 0.012, 0.01, HOT);
    for (const i of [0, 1, 2]) { d.block(w * (0.92 - i * 0.16), y - 0.046, 0.055, 0.034, 0.014, LENS); d.block(w * (0.92 - i * 0.16), y - 0.046, 0.035, 0.014, 0.008, HOT); }
  } else if (body.tails === 'blocks') { // three upright blocks
    d.block(w * 0.66, y, w * 0.37, 0.1, 0.03, HOLE);
    for (const i of [0, 1, 2]) {
      const at = w * (0.9 - i * 0.235);
      d.block(at, y, 0.082, 0.078, 0.022, LENS); d.frame(at, y, 0.05, 0.047, 0.012, 0.022, HOT);
    }
  } else if (body.tails === 'ring') { // a bright loop in black mesh
    d.block(0, y, w + 0.02, 0.115, 0.03, HOLE);
    for (let k = 0; k < w; k += 0.045) d.line([[k, y - 0.1], [k + 0.05, y + 0.1]], 0.008, '#009000');
    d.block(x, y, 0.27, 0.085, 0.05, LENS); d.block(x, y, 0.19, 0.03, 0.02, HOLE);
    d.frame(x, y, 0.235, 0.062, 0.04, 0.022, HOT);
  } else if (body.tails === 'pillars') { // tall, on the very corners
    d.block(x + 0.03, y, 0.15, 0.2, 0.05, HOLE); d.block(x + 0.03, y, 0.13, 0.18, 0.04, LENS);
    d.line([[x + 0.1, y + 0.13], [x - 0.05, y + 0.13], [x - 0.05, y - 0.13], [x + 0.1, y - 0.13]], 0.032, HOT);
    d.block(x + 0.05, y, 0.035, 0.03, 0.015, WHITE);
  } else { // two round lamps on each side
    for (const at of [x + 0.12, x - 0.12]) { d.disc(at, y, 0.112, HOLE); d.disc(at, y, 0.095, LENS); d.ring(at, y, 0.062, 0.022, HOT); }
  }
  // A third lamp that only shows when braking, and the plate.
  if (body.tails !== 'bar') d.block(0, high - 0.035, 0.16, 0.012, 0.01, LENS);
  const plate = low + tall * (body.tails === 'pillars' ? 0.5 : 0.41);
  d.block(0, plate, 0.25, 0.058, 0.012, HOLE); d.block(0, plate, 0.238, 0.047, 0.01, WHITE);
  g.fillStyle = HOLE;
  g.translate(0, plate); g.scale(1.25, -1);
  lettering(g, String(number), 0.095);
}

// ---- How it is drawn ----

const CAR_VERTEX = `${FRAME}${LAMPS}
layout(location=0) in vec3 aAt;
layout(location=1) in vec4 aNormal;
layout(location=2) in vec4 aLook;
layout(location=3) in vec2 aUv;
uniform vec3 uRight, uUp, uForward, uPos;
uniform float uAlong;
out vec3 vNormal, vToEye;
out mediump vec4 vLook, vHaze;
out mediump vec2 vUv;
out mediump vec3 vLight;
out mediump float vShade;
void main() {
  vec3 p = uPos + uRight * aAt.x + uUp * aAt.y + uForward * aAt.z;
  vec3 n = uRight * aNormal.x + uUp * aNormal.y + uForward * aNormal.z;
  vNormal = n;
  vToEye = uEye.xyz - p;
  vLook = aLook;
  vUv = aUv;
  vHaze = hazeAt(p);
  // Less light reaches the lower body and what faces down.
  vShade = mix(.30, 1., smoothstep(.02, .62, aAt.y)) * mix(.55, 1., smoothstep(-.9, .1, aNormal.y));
  float lamp = lampAt(uAlong + aAt.z * 1.3);
  vLight = mix(uGnd.rgb, uAmb.rgb, n.y * .5 + .5) + vec3(1., .80, .55) * lamp * max(n.y * .8 + .3, .06);
  gl_Position = uView * vec4(p, 1.);
}`;

const CAR_FRAGMENT = `${FRAME}${MIRROR}
uniform mediump sampler2D uDetail;
uniform vec3 uPaint, uTrim, uStripe;
uniform vec4 uState; // brake, front lamps, heat of the exhaust, white flash
uniform vec2 uFinish; // matt, chrome: 0 or 1
in vec3 vNormal, vToEye;
in mediump vec4 vLook, vHaze;
in mediump vec2 vUv;
in mediump vec3 vLight;
in mediump float vShade;
out mediump vec4 outColor;
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vToEye);
  float facing = max(dot(n, v), 0.);
  mediump vec3 marks = texture(uDetail, vUv).rgb;
  float back = step(.75, vLook.z), shine = vLook.w;
  float lens = 0., hot = 0., glass = 0.;
  vec3 paint = uPaint, base;
  if (vLook.x > .15) {
    if (vLook.x < .4) { // glass between black frames and painted pillars
      glass = smoothstep(.6, .9, marks.r);
      base = paint * smoothstep(.4, .1, marks.r);
      shine = max(glass, 1. - smoothstep(.1, .4, marks.r));
    } else if (vLook.x < .75) base = uTrim + .006;
    else if (vLook.z > .2) { // the nose or the tail
      lens = marks.r;
      hot = marks.r * marks.b;
      base = mix(paint, vec3(.012), max(lens, marks.g));
      base = mix(base, vec3(.62), marks.b * (1. - marks.r));
      base += lens * mix(vec3(.05, .055, .06), vec3(.10, .003, .004), back);
      shine *= 1. - max(marks.g, back * lens) * .9;
    } else {
      paint = mix(paint, uStripe, marks.g);
      base = mix(paint * (1. - marks.r * .85), vec3(.88), marks.b);
      shine *= 1. - marks.r;
    }
    // Paint is deeper where it turns away.
    base *= mix(.62, 1.12, facing);
  } else {
    base = vec3(vLook.y * vLook.y);
    if (vLook.z > .2) { // a round lamp in its ring
      float r = dot(vUv, vUv);
      lens = step(r, .74); hot = smoothstep(.62, .12, r);
      base += .3 * (1. - lens);
    }
  }
  float sun = max(dot(n, uSun.xyz), 0.);
  vec3 c = base * (vLight + uSunCol.rgb * sun) * vShade;

  vec3 r = reflect(-v, n);
  float edge = 1. - facing;
  edge *= edge;
  float strength = (.05 + .20 * edge + .66 * edge * edge) * shine;
  strength = vLook.x < .15 && vLook.y > .5 ? shine * .5 : strength; // bare metal
  // A streak of sky lies across the deck and the roof when they are seen from behind.
  strength += step(.15, vLook.x) * shine * .3 * smoothstep(.07, .02, abs(r.y - .24)) * step(.7, n.y);
  strength += glass * (.09 + .3 * edge + marks.b * .45) + lens * .10;
  // Matt paint mirrors next to nothing, chrome is nearly all mirror.
  float coat = step(.15, vLook.x) * (1. - glass) * (1. - lens);
  strength = mix(mix(strength, strength * .12, uFinish.x * coat), max(strength, .78), uFinish.y * coat);
  shine *= 1. - uFinish.x * coat * .92;
  vec3 seen = mirror(r, 1. - glass);
  c = c * (1. - strength * .6) + seen * strength * mix(.45, 1., vShade) * 1.25;
  float glint = max(dot(r, uSun.xyz), 0.);
  glint *= glint; glint *= glint; glint *= glint; glint *= glint;
  float wide = glint;
  glint *= glint; glint *= glint; glint *= glint; glint *= glint;
  c += uSunCol.rgb * (glint * 3.4 + wide * .16 * base) * shine * vShade;

  // In front the eyes of a lamp shine. At the back a thin line does, and the whole glass when braking.
  vec3 ahead = hot * mix(vec3(.75, .78, .8), vec3(2.6, 2.7, 2.9), uState.y) + lens * uState.y * vec3(.07, .08, .09);
  vec3 behind = hot * vec3(1.7, .045, .025) * (.62 + uState.y * .38 + uSunCol.a * .7) + (lens * vec3(2.6, .10, .05) + hot * vec3(.6, .7, .45)) * uState.x;
  c += mix(ahead, behind, back) * (.55 + .45 * facing);
  // At night the lights of the place run along the edges of the paint.
  c += (base * .22 + (uAmb.rgb + .04) * edge * .9) * (1.1 - base) * uSunCol.a * step(.15, vLook.x) * shine;
  if (uGlow.w != 0.) { // a bar of light passes over a car in the dark: uGlow is then the way ahead, and where the bar is
    float ahead = dot(uEye.xyz - vToEye, uGlow.xyz) + uGlow.w;
    c = c * smoothstep(.5, -.6, ahead) + (base + .22) * 2.2 * exp(-ahead * ahead * 16.) * (.3 + facing);
  }
  c = mix(c, vec3(1.6), uState.w);
  outColor = vec4(show(mix(c, vHaze.rgb, vHaze.a)), 1.);
}`;

/** The garage item of a car. `steps`: what upgrades have made larger on it. */
function makeCar(car, steps) {
  const wheels = wheelsOf(car, steps);
  return {
    near: carShape(car, true, steps), far: carShape(car, false, steps), wheels, contacts: wheels.filter(({ front }) => !front),
    pipes: pipesOf(car), lamps: lampsOf(car), box: rideOf(car), paint: vivid(light(car.paint)),
    trim: light(car.trim), stripe: car.stripe && car.stripe !== 'none' ? light(car.stripe) : null,
  };
}

/** Sends what the shader of cars asks for beside the place of the body. */
function dressCar(gl, at, item, view) {
  const paint = view.paint ?? item.paint;
  useTexture(gl, 6, item.picture);
  gl.uniform1f(at.uAlong, view.s);
  gl.uniform3fv(at.uPaint, paint);
  gl.uniform3fv(at.uTrim, item.trim);
  gl.uniform3fv(at.uStripe, item.stripe ?? paint);
  gl.uniform2fv(at.uFinish, view.finish);
  gl.uniform4f(at.uState, view.brake, view.lamps, view.nitro, view.flash);
}

export const CAR = { shaders: [CAR_VERTEX, CAR_FRAGMENT], make: makeCar, dress: dressCar, art: { size: PICTURE, draw: drawPicture } };
/*! ]shape:car */
