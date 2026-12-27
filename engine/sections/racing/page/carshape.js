// Our own cars, built from shaped cross-sections. x right, y up, z forward, in
// metres, with the ground at 0 and the middle of the car at z = 0.

import { Shape, curve } from '../../../core/page/shape.js';
import { clamp, mix, soft } from '../../../core/page/gl.js';

// What the car shader reads: [paint 1, second colour .5 or own shade 0; shade;
// lamp: front .5, back 1; shine].
const PAINT = [1, 0, 0, 1];
const SECOND = [0.5, 0, 0, 0.45];
const BLACK = [0, 0.13, 0, 0.12];
const DARK = [0, 0.045, 0, 0];
const GLASS = [0, 0.07, 0, 1];
const METAL = [0, 0.62, 0, 0.75];
const FRONT = [0, 0.9, 0.5, 0.5];
const BACK = [0, 0.3, 1, 0.4];
const SIDE_LIGHT = [0, 0.9, 0.35, 0.4];

/**
 * Lines run from the back to the front as [z, value]:
 * wide (half the width), hip (height of the sides), deck (height of the middle).
 * cabin: [z where the windscreen starts, z where the roof starts, z where it
 * ends, z where the back window ends, roof height, half width below, above].
 */
const BODIES = {
  wedge: {
    back: -2.2, front: 2.3, axles: [-1.32, 1.36], radius: [0.35, 0.33], floor: 0.13, nose: 0.34, tail: 0.1,
    wide: [[-2.2, 0.93], [-1.3, 1.01], [-0.2, 0.92], [0.6, 0.93], [1.4, 0.98], [2.3, 0.8]],
    hip: [[-2.2, 0.84], [-1.35, 0.92], [-0.3, 0.72], [0.5, 0.7], [1.3, 0.79], [2.3, 0.47]],
    deck: [[-2.2, 0.86], [-1.5, 0.87], [0, 0.74], [1.0, 0.68], [1.7, 0.56], [2.3, 0.41]],
    cabin: [1.12, 0.12, -0.5, -1.75, 1.13, 0.75, 0.52],
    front3: 'slits', back3: 'bar', scoop: 'sides', pipes: 'middle', louvres: true,
  },
  coupe: {
    back: -2.2, front: 2.35, axles: [-1.35, 1.42], radius: [0.35, 0.35], floor: 0.15, nose: 0.3, tail: 0.14,
    wide: [[-2.2, 0.84], [-1.35, 0.98], [-0.2, 0.92], [0.6, 0.92], [1.4, 0.96], [2.35, 0.78]],
    hip: [[-2.2, 0.82], [-1.35, 0.93], [-0.3, 0.79], [0.5, 0.78], [1.4, 0.83], [2.35, 0.56]],
    deck: [[-2.2, 0.88], [-1.6, 0.91], [0, 0.84], [0.8, 0.84], [1.7, 0.75], [2.35, 0.53]],
    cabin: [0.72, -0.12, -0.75, -1.85, 1.27, 0.76, 0.54],
    front3: 'eyes', back3: 'pods', pipes: 'sides',
  },
  muscle: {
    back: -2.3, front: 2.4, axles: [-1.4, 1.45], radius: [0.38, 0.35], floor: 0.18, nose: 0.12, tail: 0.08,
    wide: [[-2.3, 0.94], [-1.4, 1.02], [-0.2, 0.94], [0.6, 0.94], [1.45, 0.99], [2.4, 0.93]],
    hip: [[-2.3, 0.9], [-1.4, 0.98], [-0.3, 0.86], [0.5, 0.86], [1.4, 0.89], [2.4, 0.8]],
    deck: [[-2.3, 0.93], [-1.6, 0.96], [0, 0.93], [0.7, 0.95], [1.7, 0.92], [2.4, 0.81]],
    cabin: [0.5, -0.12, -0.85, -1.7, 1.33, 0.78, 0.6],
    front3: 'grille', back3: 'blocks', scoop: 'bonnet', pipes: 'sides',
  },
  rally: {
    back: -1.95, front: 2.05, axles: [-1.22, 1.26], radius: [0.35, 0.35], floor: 0.2, nose: 0.22, tail: 0.1,
    wide: [[-1.95, 0.88], [-1.2, 1.0], [-0.2, 0.89], [0.5, 0.89], [1.25, 0.98], [2.05, 0.8]],
    hip: [[-1.95, 0.92], [-1.2, 0.96], [-0.2, 0.87], [0.5, 0.85], [1.25, 0.89], [2.05, 0.66]],
    deck: [[-1.95, 0.95], [-1.2, 0.95], [0, 0.92], [0.9, 0.93], [1.5, 0.85], [2.05, 0.66]],
    cabin: [0.92, 0.28, -1.35, -1.86, 1.47, 0.76, 0.6],
    front3: 'eyes', back3: 'pods', scoop: 'roof', pipes: 'one', fogs: true,
  },
  hyper: {
    back: -2.3, front: 2.35, axles: [-1.36, 1.42], radius: [0.36, 0.34], floor: 0.11, nose: 0.42, tail: 0.18,
    wide: [[-2.3, 0.9], [-1.4, 1.04], [-0.4, 0.86], [0.5, 0.86], [1.4, 1.0], [2.35, 0.78]],
    hip: [[-2.3, 0.86], [-1.4, 0.95], [-0.5, 0.68], [0.5, 0.66], [1.4, 0.81], [2.35, 0.4]],
    deck: [[-2.3, 0.8], [-1.5, 0.84], [-0.3, 0.72], [1.0, 0.62], [1.8, 0.48], [2.35, 0.33]],
    cabin: [1.3, 0.4, -0.25, -1.9, 1.07, 0.66, 0.4],
    front3: 'slits', back3: 'ring', scoop: 'sides', pipes: 'middle', fin: true,
  },
  buggy: {
    back: -1.7, front: 1.8, axles: [-1.25, 1.3], radius: [0.46, 0.43], floor: 0.36, nose: 0.3, tail: 0.05, open: true,
    wide: [[-1.7, 0.5], [-0.9, 0.66], [0.3, 0.7], [1.0, 0.55], [1.8, 0.36]],
    hip: [[-1.7, 0.9], [-0.9, 0.86], [0, 0.78], [0.6, 0.8], [1.8, 0.62]],
    deck: [[-1.7, 0.98], [-1.0, 0.98], [0, 0.8], [0.6, 0.94], [1.8, 0.64]],
    cabin: [0.62, 0.15, -0.72, -1.15, 1.62, 0.6, 0.52],
    front3: 'eyes', back3: 'pods', pipes: 'one',
  },
};

const LIFT = { low: -0.03, normal: 0, high: 0.13 };
const TRACK = 0.86; // from the middle of the car to the middle of a wheel

/** Where the wheels are: [{ x, z, radius, wide, front }]. */
export function wheelsOf(car) {
  const body = BODIES[car.body] ?? BODIES.coupe;
  return body.axles.flatMap((z, axle) => [-1, 1].map((side) => ({
    x: side * (body.open ? 0.94 : TRACK), z, radius: body.radius[axle], wide: body.open ? 0.17 : 0.135 + (axle ? 0 : 0.02), front: axle === 1,
  })));
}

/** Where the exhausts end, for flames. */
export function pipesOf(car) {
  const body = BODIES[car.body] ?? BODIES.coupe;
  const y = (body.open ? 0.62 : 0.3) + (LIFT[car.height] ?? 0);
  const x = { middle: [-0.12, 0.12], sides: [-0.58, 0.58], one: [body.open ? 0 : 0.5] }[body.pipes];
  return x.map((at) => [at, y, body.back - 0.08 - body.tail * 0.8]);
}

// The picture on the paint: the car from above in the top half, from the side below.
const paintUv = (above) => (p) => [
  (p[2] + 2.56) / 5.12,
  above ? 0.75 + p[0] / 4.4 : clamp(p[1], 0, 1.5) / 3,
];

/** Builds one car. `near` is the full model; otherwise a light one. */
export function carShape(car, near) {
  const body = BODIES[car.body] ?? BODIES.coupe;
  const lift = LIFT[car.height] ?? 0;
  const wide = curve(body.wide);
  const hipLine = curve(body.hip);
  const deckLine = curve(body.deck);
  const hip = (z) => hipLine(z) + lift;
  const deck = (z) => deckLine(z) + lift;
  const floor = body.floor + lift;
  const { back, front } = body;
  const shape = new Shape();
  const arch = (axle) => body.radius[axle] + (body.open ? 0 : 0.055) + Math.max(0, lift) * 0.5;

  // ---- Stations from the back to the front, close together over the wheels ----
  const stations = [];
  const arches = body.open ? [] : [0, 1];
  for (const axle of arches) {
    const steps = near ? 10 : 4;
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
  stations.sort((a, b) => a[0] - b[0]);

  // Up the side, as shares of the way from the lower edge to the hip.
  const ups = near ? [0, 0.12, 0.38, 0.66, 0.88, 1] : [0, 0.45, 1];
  const outs = near ? [0.045, 0.005, 0, 0.022, 0.05, 0.11] : [0.03, 0, 0.1];
  // Across the top, as shares of the width at the hip.
  const across = near ? [0.86, 0.64, 0.36, 0] : [0.55, 0];
  const topOf = (z, share) => mix(deck(z), hip(z), soft(0.3, 1, share));
  const inner = 0.56;

  const half = ([z, over]) => {
    const w = wide(z);
    const low = Math.max(floor, over);
    const high = hip(z);
    const points = [[0, floor], [Math.min(inner, w - 0.1), floor], [Math.min(inner, w - 0.1), low]];
    ups.forEach((up, i) => points.push([w - outs[i] + (over && i < 2 ? 0.035 : 0), mix(low, high, up)]));
    const edge = w - outs[outs.length - 1];
    across.forEach((share) => points.push([edge * share, topOf(z, share)]));
    return points;
  };
  const rows = stations.map((station) => {
    const right = half(station);
    const left = right.slice(1, -1).reverse().map(([x, y]) => [-x, y]);
    return [...right, ...left, [0, floor]].map(([x, y]) => [x, y, station[0]]);
  });
  const sides = 2 + ups.length; // columns before the top begins
  const columns = rows[0].length - 1;
  const mirrored = (j) => Math.min(j, columns - 1 - j);
  const zOf = (i) => (stations[i][0] + stations[i + 1][0]) / 2;
  const intake = body.scoop === 'sides' ? body.axles[0] + arch(0) : null;
  const sideLook = (i, j) => {
    const k = mirrored(j);
    if (k < 3) return k === 0 && !near ? null : DARK;
    if (k === 3 && near) return stations[i][1] || stations[i + 1][1] ? BLACK : SECOND;
    if (near && intake !== null && k === 6) {
      const z = zOf(i);
      if (z > intake + 0.02 && z < intake + 0.5) return DARK;
    }
    if (near && k === 6 && !body.open) {
      // Lamps wrap round the corners.
      if (zOf(i) > front - 0.42 && body.front3 !== 'grille') return FRONT;
      if (zOf(i) < back + 0.24) return BACK;
    }
    return PAINT;
  };
  const isTop = (j) => mirrored(j) >= sides;
  shape.grid(rows, (i, j) => (isTop(j) ? null : sideLook(i, j)), paintUv(false));
  shape.grid(rows, (i, j) => (isTop(j) ? PAINT : null), paintUv(true));

  // ---- The faces at the front and back ----
  const face = (z, forward, look) => {
    const w = wide(z);
    const shares = [1, ...across];
    const line = [...shares.map((s) => -s), ...shares.slice(0, -1).reverse()];
    const edge = w - outs[outs.length - 1];
    const rowsAt = ups.map((up, i) => line.map((s) => {
      const y = mix(floor, hip(z), up) + (topOf(z, Math.abs(s)) - hip(z)) * up;
      return [s * mix(w - outs[i], edge, 0) * 1, y, z];
    }));
    // The grid's first direction goes to the viewer's right.
    const turned = line.map((_, c) => rowsAt.map((row) => row[forward ? line.length - 1 - c : c]));
    shape.grid(turned, (c, r) => look(r, Math.abs((line[c] + line[c + 1]) / 2)), (p) => [0.002, 0.002 * p[1]]);
  };
  const last = ups.length - 2;
  face(front, true, (r, out) => {
    if (!near) return r === 0 ? BLACK : PAINT;
    if (r === 0) return SECOND;
    if (body.front3 === 'grille') return r === 2 || r === 3 ? (out > 0.72 ? FRONT : DARK) : r === 1 ? BLACK : PAINT;
    if (r === 1) return out > 0.9 ? PAINT : DARK;
    if (r === 3) return out > (body.front3 === 'slits' ? 0.6 : 0.7) ? FRONT : PAINT;
    return PAINT;
  });
  face(back, false, (r, out) => {
    if (!near) return r === 0 ? BACK : PAINT;
    if (r <= 1) return r === 0 ? DARK : BLACK;
    // The lamps sit in a dark band; see `lamps`.
    if (r === 3) return body.back3 === 'pods' && out < 0.5 ? PAINT : DARK;
    return r === 2 && body.back3 === 'ring' ? BLACK : PAINT;
  });

  if (body.open) cage(shape, body, near, lift);
  else cabin(shape, body, near, (z, x) => topOf(z, clamp(x / (wide(z) - 0.11), 0, 1)));
  if (near) {
    details(shape, body, { floor, deck, hip, wide, lift });
    lamps(shape, body, wide(back) - 0.11, (up) => mix(floor, hip(back), up));
  }
  spoiler(shape, car, body, deck, hip, near);

  // Round the nose and tail; equal points move alike, so no gaps open.
  shape.bend((x, y, z) => {
    const f = soft(front - 1.15, front, z);
    const b = soft(back + 0.8, back, z);
    const across2 = (x * x) / 0.95;
    const high = y - floor;
    return [
      x, y,
      z - f * (across2 * body.nose + Math.abs(high - 0.22) * body.nose * 0.55)
        + b * (across2 * body.tail - (high > 0.3 ? 0 : (high - 0.3) * 0.45)),
    ];
  });
  return shape;
}

function cabin(shape, body, near, surface) {
  const [z0, z1, z2, z3, roofHeight, below, above] = body.cabin;
  const base = (z) => surface(z, below) - 0.03;
  const lift = surface(0, 0) - curve(body.deck)(0);
  const roof = roofHeight + lift;
  const line = curve([[z3, base(z3) + 0.01], [mix(z3, z2, 0.55), mix(base(z3), roof, 0.62)], [z2, roof - 0.035], [mix(z2, z1, 0.55), roof], [z1, roof - 0.03], [mix(z1, z0, 0.5), mix(roof, base(z0), 0.47)], [z0, base(z0) + 0.01]]);
  const pillar = mix(z2, z1, 0.32);
  const stations = near
    ? [z3, mix(z3, z2, 0.25), mix(z3, z2, 0.5), mix(z3, z2, 0.72), z2 - 0.1, z2, pillar - 0.05, pillar + 0.05, mix(z2, z1, 0.65), z1, z1 + 0.07, mix(z1, z0, 0.3), mix(z1, z0, 0.55), mix(z1, z0, 0.8), z0]
    : [z3, z2, z1, z0];
  const rows = stations.map((z) => {
    const low = base(z);
    const high = Math.max(low + 0.004, line(z));
    const share = clamp((high - low) / (roof - base(0)), 0, 1);
    const top = mix(below, above, share);
    const right = near
      ? [[below, low - 0.03], [below - 0.008, Math.min(low + 0.045, high)], [top + 0.035, Math.max(low, high - 0.055)], [top - 0.025, high - 0.008 * share], [top * 0.86, high + 0.012 * share], [top * 0.45, high + 0.035 * share], [0, high + 0.045 * share]]
      : [[below, low - 0.03], [top, high - 0.02], [0, high + 0.03 * share]];
    return [...right, ...right.slice(0, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x, y, z]);
  });
  const columns = rows[0].length - 1;
  const at = (z) => stations.findIndex((s) => Math.abs(s - z) < 1e-6);
  const [first, second, third] = near ? [at(z2 - 0.1), at(z1), at(pillar - 0.05)] : [1, 2, -1];
  const uv = paintUv(true);
  shape.grid(rows, (i, j) => {
    const k = Math.min(j, columns - 1 - j);
    if (!near) return k === 0 || i !== 1 ? GLASS : PAINT;
    const roofed = i >= first && i < second;
    if (k === 0) return BLACK;
    if (k === 1) return i === third || i === 0 || (i >= first - 1 && i < first + 1) ? BLACK : GLASS;
    if (k === 2) return PAINT;
    if (roofed) return PAINT;
    if (k === 3) return i > second ? PAINT : BLACK;
    if (i < first && body.louvres) return i % 2 ? BLACK : GLASS;
    return GLASS;
  }, uv);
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
    shape.box([s * 0.3, roof + 0.1, z1], [0.1, 0.06, 0.04], SIDE_LIGHT, { open: false });
    shape.box([s * 0.1, roof + 0.1, z1], [0.08, 0.06, 0.04], SIDE_LIGHT, { open: false });
  }
  shape.post([[[0.27, 1.28 + lift, -0.38], 0.06], [[0.27, 1.32 + lift, -0.38], 0.13], [[0.27, 1.44 + lift, -0.38], 0.13], [[0.27, 1.52 + lift, -0.38], 0.02]], 8, SECOND);
}

/** Tail lamps and the number plate, what a player sees most. */
function lamps(shape, body, half, high) {
  const z = body.back - 0.012;
  const [low, top] = [high(0.67), high(0.87)];
  const middle = (low + top) / 2;
  const tall = (top - low) / 2;
  const lamp = (x, y, w, h, look = BACK) => shape.box([x, y, z], [w, h, 0.02], look, { open: false });
  for (const s of [-1, 1]) {
    if (body.back3 === 'bar') {
      lamp(s * half * 0.5, middle + tall * 0.35, half * 0.5, tall * 0.2);
      for (const i of [0, 1, 2]) lamp(s * half * (0.93 - i * 0.13), middle - tall * 0.35, half * 0.045, tall * 0.42);
    } else if (body.back3 === 'blocks') {
      for (const i of [0, 1, 2]) lamp(s * half * (0.86 - i * 0.24), middle, half * 0.095, tall * 0.78);
    } else if (body.back3 === 'ring') {
      for (const e of [-1, 1]) {
        lamp(s * half * 0.62, middle + e * tall * 0.85, half * 0.36, tall * 0.16);
        lamp(s * half * (0.62 + e * 0.34), middle, half * 0.025, tall * 0.8);
      }
    } else for (const i of [0, 1]) lamp(s * half * (0.86 - i * 0.22), middle, half * 0.085, tall * 0.8, i ? [0, 0.3, 1, 0.9] : BACK);
  }
  if (!body.open) shape.box([0, high(0.5), z], [0.25, 0.06, 0.012], [0, 0.86, 0, 0.1], { open: false });
}

function details(shape, body, { floor, deck, hip, wide, lift }) {
  const { back, front } = body;
  const w = wide(front);
  // A blade under the nose, skirts along the sides, fins under the tail.
  shape.box([0, floor - 0.012, front - 0.12], [w + 0.05, 0.014, 0.2], BLACK, { open: false });
  if (!body.open) {
    const [a, b] = [body.axles[0] + 0.46, body.axles[1] - 0.46];
    for (const s of [-1, 1]) {
      shape.box([s * (wide((a + b) / 2) - 0.01), floor + 0.005, (a + b) / 2], [0.05, 0.02, (b - a) / 2], BLACK, { open: false });
      // Mirrors.
      const z = body.cabin[0] - 0.42;
      shape.box([s * (body.cabin[5] + 0.17), hip(z) + 0.17, z], [0.1, 0.055, 0.055], PAINT, { open: false, taper: 0.8 });
      shape.box([s * (body.cabin[5] + 0.05), hip(z) + 0.09, z], [0.07, 0.02, 0.025], BLACK, { open: false });
    }
  }
  const pipeY = body.open ? 0.62 + lift : floor + 0.16;
  const pipes = { middle: [-0.12, 0.12], sides: [-0.58, 0.58], one: [body.open ? 0 : 0.5] }[body.pipes];
  for (const x of pipes) {
    const ring = [];
    for (let i = 0; i <= 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      ring.push([[x + c * 0.03, pipeY + s * 0.03, back + 0.1], [x + c * 0.05, pipeY + s * 0.05, back - 0.05], [x + c * 0.065, pipeY + s * 0.065, back - 0.05], [x + c * 0.065, pipeY + s * 0.065, back + 0.1]]);
    }
    shape.grid(ring, (_, j) => (j === 0 ? DARK : METAL));
  }
  if (body.scoop === 'bonnet') {
    shape.box([0, deck(1.15) + 0.05, 1.12], [0.24, 0.07, 0.38], PAINT, { taper: 0.82 });
    shape.box([0, deck(1.45) + 0.045, 1.49], [0.19, 0.045, 0.02], DARK);
  }
  if (body.scoop === 'roof') {
    const y = body.cabin[4] + lift;
    shape.box([0, y + 0.06, 0.0], [0.2, 0.06, 0.24], PAINT, { taper: 0.8 });
    shape.box([0, y + 0.06, 0.24], [0.16, 0.045, 0.02], DARK);
  }
  if (body.fogs) {
    for (const x of [-0.42, -0.15, 0.15, 0.42]) shape.box([x, deck(front) + 0.02, front + 0.03], [0.1, 0.09, 0.05], SIDE_LIGHT, { open: false, taper: 0.85 });
  }
  if (body.fin) {
    const y = deck(-1.2);
    shape.box([0, y + 0.13, -1.5], [0.014, 0.17, 0.6], PAINT, { taper: 0.55 });
  }
}

function spoiler(shape, car, body, deck, hip, near) {
  const { back } = body;
  const kind = car.spoiler ?? 'none';
  const roofed = body.scoop === 'roof' || body.open;
  if (kind === 'none') return;
  const w = body.open ? 0.6 : 0.86;
  if (kind === 'lip') {
    const y = Math.max(deck(back + 0.1), hip(back + 0.1));
    shape.grid([-1, -0.5, 0, 0.5, 1].map((x) => [[x * w, y - 0.03, back + 0.42], [x * w, y + 0.09, back - 0.04], [x * w, y + 0.075, back - 0.07], [x * w, y - 0.03, back - 0.02]]).reverse(), PAINT);
    return;
  }
  const tall = kind === 'tall';
  const y = roofed ? body.cabin[4] + (tall ? 0.3 : 0.12) : deck(back) + (tall ? 0.52 : 0.3);
  const z = roofed ? body.cabin[2] - 0.35 : back + 0.12;
  const deep = tall ? 0.2 : 0.17;
  // The blade: a thin wing, curved like the car's back.
  const blade = (lift, size, shift) => {
    const profile = [[-1, 0.045], [-0.35, 0.03], [0.4, 0.012], [1, 0], [0.4, -0.022], [-0.35, -0.012], [-1, 0.045]];
    const spans = near ? [-1, -0.5, 0, 0.5, 1] : [-1, 1];
    shape.grid(spans.map((x) => profile.map(([a, b]) => [x * w * 1.06, y + lift + b * 1.6 - (1 - x * x) * 0.02, z + shift + a * size])).reverse(), (_, j) => (j < 3 ? PAINT : SECOND));
  };
  blade(0, deep, 0);
  if (tall && near) blade(-0.12, deep * 0.6, 0.1);
  for (const s of [-1, 1]) {
    shape.box([s * w * 1.07, y + 0.0, z], [0.014, 0.1, deep * 1.05], SECOND, { open: false });
    if (!roofed) {
      const low = deck(back + 0.2) - 0.05;
      shape.box([s * w * 0.6, (low + y) / 2, z + 0.03], [0.018, (y - low) / 2, 0.07], BLACK, { taper: 0.8 });
    }
  }
}

/** One wheel, a metre in radius and half a metre to each side, to be scaled. */
export function wheelShape(near) {
  const TYRE = [0, 0.12, 0, 0];
  const RIM = [1, 0.6, 0, 1];
  const profile = near
    ? [[0.55, 0], [0.5, 0.22], [0.78, 0.62], [0.9, 0.7], [0.97, 0.74], [1, 0.9], [0.86, 1], [-0.86, 1], [-1, 0.9], [-0.97, 0.74], [-0.6, 0.6], [-0.6, 0]]
    : [[0.7, 0], [0.9, 0.72], [0.95, 1], [-0.95, 1], [-0.9, 0.72], [-0.7, 0]];
  const sides = near ? 16 : 9;
  const shape = new Shape();
  const rows = [];
  for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    rows.push(profile.map(([x, r]) => [x, Math.cos(a) * r, Math.sin(a) * r]));
  }
  shape.grid(rows, (_, j) => {
    const r = Math.max(profile[j][1], profile[j + 1][1]);
    return r <= 0.721 ? RIM : TYRE;
  });
  return shape;
}

/** Draws what lies on the paint: gaps between panels, stripes and a number. */
export function paintPicture(car, number) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const body = BODIES[car.body] ?? BODIES.coupe;
  // Red: dark lines. Green: the stripe's colour. Blue: white lettering.
  g.fillStyle = '#000';
  g.fillRect(0, 0, 512, 256);
  g.globalCompositeOperation = 'lighter';
  const px = (z) => (z + 2.56) * 100;
  const above = (x) => (0.25 - x / 4.4) * 256;
  const beside = (y) => 256 - (y / 3) * 256;

  if (car.stripe && car.stripe !== 'none') {
    g.fillStyle = '#0f0';
    if (body === BODIES.muscle || body === BODIES.coupe) {
      for (const x of [-0.2, 0.2]) g.fillRect(0, above(x + 0.11), 512, (0.22 / 4.4) * 256);
    } else if (body === BODIES.rally || body === BODIES.buggy) {
      g.fillRect(0, above(0.62), 512, (0.4 / 4.4) * 256);
      g.fillRect(0, above(0.14), 512, (0.07 / 4.4) * 256);
    } else {
      g.beginPath();
      for (const s of [-1, 1]) {
        g.moveTo(px(2.6), above(s * 0.05)); g.lineTo(px(2.6), above(s * 0.12)); g.lineTo(px(-2.6), above(s * 0.52)); g.lineTo(px(-2.6), above(s * 0.24)); g.closePath();
      }
      g.fill();
    }
    g.beginPath(); // a flash along the side
    g.moveTo(px(-2.2), beside(0.78)); g.lineTo(px(1.9), beside(0.45)); g.lineTo(px(1.9), beside(0.41)); g.lineTo(px(-2.2), beside(0.6));
    g.fill();
  }

  g.strokeStyle = '#f00';
  g.lineWidth = 1.6;
  const [z0, , z2] = body.cabin;
  const door = [z0 - 0.35, z2 + 0.05];
  g.strokeRect(px(door[1]), beside(0.9), (door[0] - door[1]) * 100, (0.58 / 3) * 256);
  g.beginPath();
  g.moveTo(px(z0 + 0.12), above(0.72)); g.lineTo(px(body.front - 0.35), above(0.55)); g.lineTo(px(body.front - 0.35), above(-0.55)); g.lineTo(px(z0 + 0.12), above(-0.72));
  g.stroke();
  g.lineWidth = 4;
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    g.beginPath(); g.moveTo(px(1.35 + i * 0.13), above(s * 0.3)); g.lineTo(px(1.3 + i * 0.13), above(s * 0.5)); g.stroke();
  }
  g.fillStyle = '#f00';
  g.fillRect(px(door[1]) + 8, beside(0.74), 14, 3);

  if (body !== BODIES.buggy) { // a number on the roof, to be read from behind
    g.font = '900 30px Bahnschrift, "Roboto Condensed", "Arial Narrow", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#00f';
    g.save();
    g.translate(px((body.cabin[1] + body.cabin[2]) / 2), above(0));
    g.rotate(-Math.PI / 2);
    g.scale(1, 1.7);
    g.fillText(String(number), 0, 0);
    g.restore();
  }
  return canvas;
}
