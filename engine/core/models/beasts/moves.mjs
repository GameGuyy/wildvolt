// How creatures on four legs, on two, and on the wing move. As with people, a movement writes a few controls and
// `solveBeast` works the joints out, so a paw on the ground stays where it is while the body passes over it.
import { PI, RADIANS, clamp, cos, mix, sin } from '../../maths.mjs';
import { fromAngles, makeKeys, multiply, playKeys, rotate } from '../rig.mjs';
import { soft } from '../space.mjs';

/**
 * Lengths are shares of the leg, turns are degrees. Legs: 0 and 1 the hind right and left, 2 and 3 the front; each has
 * x out, y up, z forward, and p, how far the foot is tipped onto its toes. `fold` closes the wings, `flap` raises them.
 */
const LEG = ['x', 'y', 'z', 'p'];
const NAMES = ['bodyX', 'bodyY', 'bodyZ', 'nod', 'turn', 'lean', 'backNod', 'backTurn', 'neckNod', 'neckTurn', 'headNod', 'headTurn', 'headLean', 'jaw', 'ears',
  'tailNod', 'tailTurn', 'tailCurl', 'fold', 'flap', 'wingTip', 'armNod', 'tilt', 'spin', 'roll', 'rise', 'slide',
  ...[0, 1, 2, 3].flatMap((i) => LEG.map((n) => `${n}${i}`))];
export const B = Object.fromEntries(NAMES.map((n, i) => [n, i]));
export const BEAST_CONTROLS = NAMES.length;
/** The controls that a bite or a roar takes over while the legs go on. */
export const BEAST_UPPER = new Uint8Array(BEAST_CONTROLS);
for (const n of ['neckNod', 'neckTurn', 'headNod', 'headTurn', 'headLean', 'jaw', 'ears', 'armNod']) BEAST_UPPER[B[n]] = 1;

const EAR_OUT = 1;
const v = new Float64Array(9);
const q = new Float64Array(16);
export function solveBeast(pose, c) {
  const { turns: Q, places: P, rig } = pose; const { rest, beast: b } = rig; const { j } = b; const deg = RADIANS; const L = b.leg;
  fromAngles(q, 0, c[B.tilt] * deg, c[B.spin] * deg, c[B.roll] * deg);
  const rise = c[B.rise] * L;
  rotate(P, 0, q, 0, rest[0] + c[B.bodyX] * L, rest[1] + c[B.bodyY] * L, rest[2] + c[B.bodyZ] * L); P[1] += rise; const slide = c[B.slide] * L; P[0] += slide;
  fromAngles(q, 4, c[B.nod] * deg, c[B.turn] * deg, c[B.lean] * deg);
  multiply(Q, 0, q, 0, q, 4);
  const back = c[B.backNod] * deg * 0.5; const bend = c[B.backTurn] * deg * 0.5;
  pose.turn(j.belly, back, bend, 0); pose.turn(j.chest, back, bend, 0);
  const neck = c[B.neckNod] * deg * 0.5; const side = c[B.neckTurn] * deg * 0.5;
  pose.turn(j.neck, neck, side, 0); pose.turn(j.neck_top, neck, side, 0);
  pose.turn(j.head, c[B.headNod] * deg, c[B.headTurn] * deg, c[B.headLean] * deg);
  pose.turn(j.jaw, c[B.jaw] * deg, 0, 0);
  if (j.tongue) { const out = Math.max(0, c[B.jaw] - 6); pose.turn(j.tongue, Math.min(out * 1.1, 24) * deg, 0, c[B.tailTurn] * 0.25 * deg);
    pose.shift(j.tongue, 0, 0, Math.min(out * 0.0035, 0.06) * b.size); }
  // Ears that hang swing out from the head as well as back.
  const ear = c[B.ears] * deg; const wide = b.mild ? Math.abs(ear) * 0.85 : 0;
  pose.turn(j.ear_right, -ear, 0, wide * EAR_OUT); pose.turn(j.ear_left, -ear, 0, -wide * EAR_OUT);
  for (let i = 1; i <= b.tails; i++) pose.turn(b.tail[i - 1], -(i === 1 ? c[B.tailNod] : c[B.tailCurl]) * deg, c[B.tailTurn] * deg * (i === 1 ? 0.7 : 1), 0);
  for (let i = 0; i < b.legs.length; i++) {
    const leg = b.legs[i]; const o = B.x0 + (leg.kind === 'hind' ? 0 : 8) + (leg.side > 0 ? 0 : 4);
    const [upper, lower, cannon, foot] = leg.joints; const f = foot * 3; const front = leg.kind === 'front';
    pose.follow(upper);
    // The bone above the foot leans with p; from its top the two long bones reach up to the body.
    fromAngles(q, 8, c[o + 3] * deg, 0, 0);
    multiply(q, 8, q, 0, q, 8);
    rotate(v, 0, q, 0, rest[f] + leg.side * c[o] * L, rest[f + 1] + c[o + 1] * L, rest[f + 2] + c[o + 2] * L);
    rotate(v, 3, q, 8, rest[cannon * 3] - rest[f], rest[cannon * 3 + 1] - rest[f + 1], rest[cannon * 3 + 2] - rest[f + 2]);
    rotate(v, 6, q, 0, leg.side * 0.12, 0, front ? -1 : 1);
    pose.reach(upper, lower, cannon, v[0] + v[3] + slide, v[1] + v[4] + rise, v[2] + v[5], v[6], v[7], v[8], 0, 0, front ? -1 : 1);
    for (let k = 0; k < 4; k++) Q[cannon * 4 + k] = q[8 + k];
    pose.follow(cannon);
    fromAngles(q, 12, Math.max(0, c[o + 3]) * deg * (b.hoof ? 0.8 : 0.35), 0, 0);
    multiply(Q, foot * 4, q, 0, q, 12);
    pose.follow(foot);
  }
  if (b.arms) for (let i = 0; i < 2; i++) { const a = c[B.armNod] * deg; pose.turn(b.arm[i][0], -a * 0.6, 0, 0); pose.turn(b.arm[i][1], -a, 0, 0); pose.turn(b.arm[i][2], a * 0.4, 0, 0); }
  if (b.wings) for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1; const fold = c[B.fold]; const open = 1 - fold; const [w1, w2, w3] = b.wing[i]; const F = b.wingFold;
    // Folded, the wing lies as F says; its mirror image has two of the four numbers turned round.
    q[8] = F[0] * fold; q[9] = s * F[1] * fold; q[10] = s * F[2] * fold; q[11] = 1 - fold + F[3] * fold;
    const l = Math.sqrt(q[8] * q[8] + q[9] * q[9] + q[10] * q[10] + q[11] * q[11]); for (let n = 8; n < 12; n++) q[n] /= l;
    pose.turn(w1, 0, 0, s * c[B.flap] * open * deg); multiply(Q, w1 * 4, Q, w1 * 4, q, 8);
    pose.turn(w2, 0, s * F[4] * fold * deg, s * c[B.wingTip] * open * deg); gather(P, w2, w1, F[6] * fold);
    pose.turn(w3, 0, s * F[5] * fold * deg, s * c[B.wingTip] * 1.2 * open * deg); gather(P, w3, w2, F[6] * fold);
  }
  pose.write();
}

/** Draws a joint nearer to its parent, as feathers slide over each other when a wing closes. */
function gather(P, j, parent, share) { if (share) for (let k = 0; k < 3; k++) P[j * 3 + k] += (P[parent * 3 + k] - P[j * 3 + k]) * share; }

// ---- Gaits ----

const [HR, HL, FR, FL] = [B.x0, B.x1, B.x2, B.x3];
const FEET = [HR, HL, FR, FL];
const WALK = [0, 0.5, 0.25, 0.75]; const TROT = [0, 0.5, 0.5, 0]; const GALLOP = [0, 0.12, 0.52, 0.64]; const TWO = [0, 0.5, 0, 0.5];
const briskness = (b, speed) => Math.abs(speed) / Math.sqrt(9.8 * b.leg);
/** How much of a gallop there is at a speed: between a trot and a gallop the feet slide from one order into the other. */
const gallopAt = (b, f) => (b.two ? 0 : soft(0.88, 1.12, f));
/** How much of a round each foot is down, and how far the creature goes in a round. */
const downAt = (b, f, g) => (b.two ? mix(0.62, 0.34, soft(0.4, 1.6, f)) : mix(mix(0.66, 0.46, soft(0.35, 1.1, f)), mix(0.40, 0.24, soft(1, 3, f)), g));
const strideAt = (b, f, g) => Math.min(b.leg * (0.9 + 1.9 * Math.max(f, 0.02)), (b.leg * mix(0.92, 1.10, g)) / downAt(b, f, g));
/** Rounds of the feet a second, for movements that walk and for those that may gallop. */
const walks = ({ beast: b }, speed) => speed / strideAt(b, briskness(b, speed), 0);
const runs = ({ beast: b }, speed) => { const f = briskness(b, speed); return speed / strideAt(b, f, gallopAt(b, f)); };
const wrap = (x) => x - Math.floor(x);
/** One foot at `at` in its round: writes z, y and the tip of the foot. */
function step(c, o, at, down, stride, lift, front, hoof) {
  const half = (stride * down) / 2;
  if (at < down) { const u = at / down; c[o + 2] += mix(half, -half, u); c[o + 3] += mix(-6, front ? 34 : 30, u * u); return; }
  const u = (at - down) / (1 - down); const e = u * u * (3 - 2 * u);
  // It leaves and meets the ground at the speed of the ground.
  const back = -(half * 2 / down) * (1 - down);
  c[o + 2] += (2 * u * u * u - 3 * u * u + 1) * -half + (u * u * u - 2 * u * u + u) * back + (3 * u * u - 2 * u * u * u) * half + (u * u * u - u * u) * back;
  const s = sin(u * PI); c[o + 1] += lift * s * (1 - 0.35 * u) * s;
  c[o + 3] += mix(front ? 34 : 30, -6, e) + s * (front ? (hoof ? 78 : 62) : 26);
}
/** Sets the four feet for `p`, how far they are in their round. `g` is how much of a gallop it is. */
function legs(c, b, p, f, g, lift) {
  const down = downAt(b, f, g); const S = strideAt(b, f, g) / b.leg; const trot = soft(0.45, 0.8, f);
  for (let i = 0; i < 4; i++) {
    const off = b.two ? TWO[i] : mix(mix(WALK[i], i === 3 ? 1 : TROT[i], trot), i === 3 ? 1 + GALLOP[i] : GALLOP[i], g);
    step(c, FEET[i], wrap(p + off), down, S, mix(lift * mix(0.15, 0.24, trot), 0.34, g), i > 1, b.hoof);
  }
}
function stand(c, b) { c.fill(0); c[B.fold] = b.wings ? 1 : 0; c[B.bodyY] = -0.02; c[B.jaw] = 0; }
function breathe(c, t, k = 1) {
  c[B.bodyY] += sin(t * 1.8) * 0.006 * k; c[B.neckNod] += sin(t * 0.9) * 2.2 * k; c[B.neckTurn] += (sin(t * 0.43) + sin(t * 0.91 + 1)) * 6 * k; c[B.headTurn] += sin(t * 0.43 + 0.4) * 5 * k;
  c[B.tailTurn] += sin(t * 1.3) * 7 * k; c[B.tailCurl] += sin(t * 0.8) * 3 * k; const twitch = sin(t * 2.3); c[B.ears] += twitch * twitch * twitch * 7 * k; c[B.jaw] += (1 + sin(t * 1.8)) * 1.2 * k;
}
const idle = (c, { beast: b }, t) => {
  stand(c, b); breathe(c, t);
  // Now and then the tail wags quickly, and the head goes to one side as if it listened.
  const glad = soft(0.1, 0.8, sin(t * 0.7)); const ask = soft(0.35, 0.9, sin(t * 0.7 + 3.4));
  c[B.tailTurn] += sin(t * 11) * 20 * glad; c[B.jaw] += glad * 5; c[B.headLean] += ask * 13; c[B.headTurn] += ask * 5; c[B.ears] -= ask * 9; c[B.lean] += sin(t * 11 - 0.6) * 0.9 * glad;
};
function walk(c, { beast: b }, t, { speed, phase }) {
  const f = clamp(briskness(b, speed), 0, 1.4); const a = phase * 2 * PI;
  stand(c, b); legs(c, b, phase, briskness(b, speed), 0, 1);
  c[B.bodyY] += -0.045 + cos(a * 2) * -0.014; c[B.lean] += sin(a) * 2.2; c[B.backTurn] += cos(a) * 4; c[B.turn] -= cos(a) * 2;
  c[B.neckNod] += sin(a * 2 + 0.6) * mix(3.2, 1.6, f) + 2; c[B.headNod] -= sin(a * 2 + 0.6) * mix(2.4, 1.0, f);
  c[B.tailTurn] += sin(a) * 6; c[B.tailCurl] += sin(a * 2) * 2; c[B.armNod] = sin(a * 2) * 6;
  if (b.two) { c[B.bodyX] += -sin(a + 1.2) * 0.05; c[B.bodyY] -= 0.05; }
}
/** A trot at low speeds and a gallop at high ones, and between them some of both. */
function run(c, { beast: b }, t, { speed, phase }) {
  const f = briskness(b, speed); const g = gallopAt(b, f); const a = phase * 2 * PI; const s = 1 - g;
  stand(c, b); legs(c, b, phase, f, g, 1.5);
  c[B.bodyY] += -0.09;
  if (s > 0) {
    const twice = sin(a * 2);
    c[B.bodyY] -= cos(a * 2 - 0.9) * 0.035 * s; c[B.nod] += b.two ? 6 : 0; c[B.backTurn] += cos(a) * 5 * s; c[B.lean] += sin(a) * 2.5 * s;
    c[B.neckNod] += twice * 3 * s; c[B.headNod] -= (twice * 2 + 3) * s; c[B.armNod] = (20 + twice * 10) * s;
    c[B.ears] += (4 - sin(a * 2 - 1.6) * 16) * s; c[B.tailNod] += 5 * s; c[B.tailTurn] += sin(a) * 20 * s; c[B.tailCurl] += sin(a * 2 - 1) * 5 * s;
    if (b.mild) c[B.jaw] += 11 * s;
  }
  if (g > 0) {
    // The back folds when the hind feet come under the body and opens when they push.
    const k = soft(0.8, 2.2, f); const push = sin(a + 0.5);
    c[B.backNod] += push * 15 * k * g; c[B.nod] += (-push * 7 * k + sin(a - 1.3) * 5) * g; c[B.bodyY] += (sin(a + 2.5) * 0.05 * k + push * 0.02) * g; c[B.bodyZ] += push * 0.03 * g;
    c[B.neckNod] += (10 - push * 8 * k) * g; c[B.headNod] += (-8 + push * 4 * k) * g; c[B.jaw] += (b.mild ? 19 + push * 4 : b.hoof ? 1 : 6) * g;
    // The ears are a quarter of a round behind the body: they fly up as it sinks.
    c[B.ears] += (-2 + sin(a + 2.5 + PI / 2) * 35) * g;
    c[B.tailNod] += (14 + push * 8) * g; c[B.tailCurl] += sin(a - 1) * 11 * g; c[B.tailTurn] += sin(a) * (b.mild ? 25 : 8) * g;
  }
}
/** The landing of a creature that runs on: a short dip while the feet go on with their round. */
function landRunning(c, rig, t, o) {
  run(c, rig, t, o); const k = clamp(t / LAND_RUN, 0, 1); const e = soft(0, 0.3, k) * soft(1, 0.38, k);
  c[B.bodyY] -= 0.10 * e; c[B.neckNod] += 14 * e; c[B.headNod] -= 8 * e; c[B.ears] -= 30 * e; c[B.tailNod] += 12 * e;
}
const LAND_RUN = 0.24;
function creep(c, rig, t, o) { walk(c, rig, t, o); c[B.bodyY] -= 0.16; c[B.neckNod] += 26; c[B.headNod] -= 22; c[B.ears] -= 18; c[B.tailNod] += -8; c[B.tailTurn] *= 0.4; }
function search(c, { beast: b }, t) {
  stand(c, b); const s = sin(t * 1.1); c[B.bodyY] -= b.two ? 0.05 : 0.10; c[B.nod] += b.two ? 24 : 6; c[B.backNod] += b.two ? 10 : 6;
  c[B.neckNod] += (b.two ? 40 : 62) + sin(t * 2.2) * 3; c[B.headNod] += -14 + sin(t * 5.2) * 2; c[B.neckTurn] += s * 24; c[B.headTurn] += s * 8; c[B.tailTurn] += sin(t * 3) * 9; c[B.ears] += 6;
  c[B.x2 + 2] += 0.14; c[B.x3 + 2] -= 0.05;
}
function eased(keys) { return makeKeys(B, keys); }
const BITE = eased([[0, { bodyZ: 0, bodyY: 0, neckNod: 0, headNod: 0, jaw: 0, nod: 0, ears: 0, backNod: 0, y2: 0, y3: 0, z2: 0, z3: 0, armNod: 0 }],
  [0.30, { bodyZ: -0.17, bodyY: -0.13, neckNod: -24, headNod: 8, jaw: 12, nod: -4, ears: -30, backNod: 8, y2: 0, z2: 0, armNod: -10 }],
  [0.44, { jaw: 44, neckNod: 10, bodyZ: 0.16, y2: 0.18, armNod: 50 }],
  [0.54, { bodyZ: 0.36, bodyY: -0.09, neckNod: 26, headNod: -14, jaw: 2, nod: 3, backNod: -8, y2: 0, y3: 0, z2: 0.42, z3: 0.30 }],
  [0.66, { neckNod: 18, jaw: 0, bodyZ: 0.34, y3: 0 }], [1, { bodyZ: 0, bodyY: 0, neckNod: 0, headNod: 0, jaw: 0, nod: 0, ears: 0, backNod: 0, z2: 0, z3: 0, y2: 0, y3: 0, armNod: 0 }]]);
const attack = (c, { beast: b }, t) => { stand(c, b); breathe(c, t, 0.2); playKeys(BITE, t / 0.8, c); };
const ROAR = eased([[0, { neckNod: 0, headNod: 0, jaw: 0, bodyY: 0, nod: 0, fold: 1, flap: 0, ears: 0 }],
  [0.2, { neckNod: 22, headNod: 14, jaw: 4, bodyY: -0.08, nod: 3 }],
  [0.42, { neckNod: -18, headNod: -26, jaw: 38, bodyY: 0.0, nod: -5, fold: 0.15, flap: 42, ears: -25 }],
  [0.75, { neckNod: -14, headNod: -22, jaw: 36, fold: 0.15, flap: 34 }], [1, { neckNod: 0, headNod: 0, jaw: 0, bodyY: 0, nod: 0, fold: 1, flap: 0, ears: 0 }]]);
const roar = (c, { beast: b }, t) => { stand(c, b); playKeys(ROAR, t / 2, c); if (!b.wings) c[B.fold] = 0; c[B.headTurn] += sin(t * 31) * 1.4 * soft(0.6, 0.9, t) * soft(1.7, 1.4, t); };
/** As with people, the game lifts the body: the paws leave the ground a quarter of the way in, and the last pose, reaching for the ground, holds until `land`. */
const JUMP = eased([
  [0, { bodyY: 0, bodyZ: 0, nod: 0, neckNod: 0, headNod: 0, backNod: 0, ears: 0, tailNod: 0, tailCurl: 0, jaw: 0, z0: 0, z1: 0, y0: 0, y1: 0, p0: 0, p1: 0, z2: 0, z3: 0, y2: 0, y3: 0, p2: 0, p3: 0 }],
  [0.14, { bodyY: -0.26, bodyZ: -0.05, nod: -4, neckNod: 12, headNod: -8, backNod: 14, ears: 8, tailNod: -14, z0: 0.12, z1: 0.08 }],
  [0.30, { bodyY: 0.03, bodyZ: 0.10, nod: -20, neckNod: 4, headNod: 10, backNod: -10, ears: -26, tailNod: -4, jaw: 9, z0: -0.40, z1: -0.34, p0: 52, p1: 48, z2: 0.26,
    z3: 0.34, y2: 0.24, y3: 0.32, p2: 74, p3: 60 }],
  [0.56, { bodyY: 0.05, bodyZ: 0, nod: -2, neckNod: 6, headNod: -2, backNod: -16, ears: 14, tailNod: 14, tailCurl: 10, z0: -0.52, z1: -0.44, y0: 0.13, y1: 0.18, p0: 62,
    p1: 56, z2: 0.50, z3: 0.56, y2: 0.22, y3: 0.28, p2: 30, p3: 18 }],
  [0.80, { nod: 12, neckNod: -12, headNod: 0, backNod: 16, ears: 34, tailNod: 28, tailCurl: 18, jaw: 6, z0: 0.10, z1: 0.20, y0: 0.32, y1: 0.28, p0: 44, p1: 38, z2: 0.36,
    z3: 0.42, y2: 0.06, y3: 0.10, p2: 4, p3: 0 }],
  [1, { bodyY: 0, nod: 11, neckNod: -12, headNod: 0, backNod: 8, ears: 28, tailNod: 26, tailCurl: 12, jaw: 5, z0: 0.10, z1: 0.18, y0: 0.16, y1: 0.12, p0: 24, p1: 18,
    z2: 0.30, z3: 0.36, y2: 0.0, y3: 0.03, p2: 0, p3: 0 }],
]);
const jump = (c, { beast: b }, t) => { stand(c, b); playKeys(JUMP, t / 0.75, c); if (b.hoof) c[B.jaw] = 0; if (b.wings) c[B.fold] = 0.5; };
/** Down on the front paws first, then the hind ones under the body, a deep squash, and up a little too far. */
const LAND = eased([
  [0, { bodyY: 0, bodyZ: 0, nod: 11, neckNod: -12, headNod: 0, backNod: 8, ears: 28, tailNod: 26, tailCurl: 12, jaw: 5, z0: 0.10, z1: 0.18, y0: 0.16, y1: 0.12, p0: 24,
    p1: 18, z2: 0.30, z3: 0.36, y2: 0, y3: 0 }],
  [0.24, { bodyY: -0.27, bodyZ: 0.03, nod: 7, neckNod: 14, headNod: -6, backNod: 16, ears: -22, tailNod: -12, tailCurl: -6, jaw: 14, z0: 0.24, z1: 0.30, y0: 0, y1: 0,
    p0: 0, p1: 0, z2: 0.24, z3: 0.30 }],
  [0.60, { bodyY: 0.035, bodyZ: 0, nod: -2, neckNod: -5, headNod: 3, backNod: -3, ears: 10, tailNod: 8, tailCurl: 4, jaw: 4, z0: 0.08, z1: 0.10, z2: 0.08, z3: 0.10 }],
  [1, { bodyY: 0, nod: 0, neckNod: 0, headNod: 0, backNod: 0, ears: 0, tailNod: 0, tailCurl: 0, jaw: 0, z0: 0, z1: 0, z2: 0, z3: 0 }],
]);
const land = (c, { beast: b }, t) => { stand(c, b); playKeys(LAND, t / 0.5, c); if (b.hoof) c[B.jaw] = 0; if (b.wings) c[B.fold] = 0.5 + 0.5 * soft(0, 0.5, t); };
/** Under something low: flat on the belly, front legs out ahead and hind legs out behind. */
const SLIDE = eased([
  [0, { bodyY: 0, nod: 0, neckNod: 0, headNod: 0, ears: 0, tailNod: 0, tailCurl: 0, z0: 0, z1: 0, y0: 0, y1: 0, p0: 0, p1: 0, x0: 0, x1: 0, z2: 0, z3: 0, y2: 0, y3: 0, p2: 0, p3: 0 }],
  [0.22, { bodyY: -0.52, nod: 3, neckNod: 34, headNod: -26, ears: -34, tailNod: -16, tailCurl: -10, z0: -0.42, z1: -0.34, p0: 58, p1: 54, x0: 0.10, x1: 0.10, z2: 0.62, z3: 0.54, p2: -30, p3: -24 }],
  [0.76, { bodyY: -0.52, nod: 3, neckNod: 32, headNod: -24, ears: -30, tailNod: -14, tailCurl: -8, z0: -0.44, z1: -0.36, p0: 58, p1: 54, x0: 0.10, x1: 0.10, z2: 0.60, z3: 0.52, p2: -30, p3: -24 }],
  [1, { bodyY: -0.08, nod: -4, neckNod: 6, headNod: -4, ears: 6, tailNod: 8, tailCurl: 4, z0: -0.30, z1: -0.20, p0: 30, p1: 26, x0: 0, x1: 0, y0: 0, y1: 0, z2: 0.24,
    z3: 0.34, y2: 0.06, y3: 0.12, p2: 0, p3: 0 }],
]);
/** It rises straight into the gallop, whose round goes on below it. */
const slide = (c, rig, t, o) => {
  const up = soft(0.74, 1, t / 0.7); stand(c, rig.beast); playKeys(SLIDE, t / 0.7, c); if (up <= 0) return;
  sliding.set(c); run(c, rig, t, o); for (let i = 0; i < c.length; i++) c[i] = mix(sliding[i], c[i], up);
};
const sliding = new Float64Array(BEAST_CONTROLS);
const HIT = eased([[0, { bodyZ: 0, neckTurn: 0, headLean: 0, bodyY: 0, neckNod: 0, jaw: 0, lean: 0, ears: 0 }],
  [0.22, { bodyZ: -0.14, neckTurn: 34, headLean: 14, bodyY: -0.13, neckNod: -12, jaw: 20, lean: 6, ears: -30 }],
  [1, { bodyZ: 0, neckTurn: 0, headLean: 0, bodyY: 0, neckNod: 0, jaw: 0, lean: 0, ears: 0 }]]);
const hit = (c, { beast: b }, t) => { stand(c, b); playKeys(HIT, t / 0.45, c); };
function fall(c, { beast: b }, t) { // over onto its side
  stand(c, b); const k = clamp(t / 1.1, 0, 1); const buckle = soft(0, 0.4, k); const over = k * k * (3 - 2 * k);
  const a = 88 * over; c[B.roll] = a;
  c[B.bodyY] -= 0.16 * buckle; c[B.rise] = b.half * sin(a * RADIANS); c[B.slide] = 0.72 * sin(a * RADIANS); c[B.neckNod] += 24 * over; c[B.neckTurn] += -10 * over;
  c[B.jaw] += 14 * over; c[B.headLean] += 6 * over;
  for (let i = 0; i < 4; i++) { const o = FEET[i]; const low = i % 2 === 0 ? 1 : 0; c[o + 1] += 0.16 * over; c[o + 2] += (i > 1 ? 0.24 : -0.16) * over * (low ? 1 : 0.4);
    c[o + 3] += 34 * over; c[o] += (low ? -0.05 : -0.16) * over; }
  c[B.tailNod] -= 6 * over; c[B.fold] = b.wings ? 1 - 0.3 * over : 0;
}
function fly(c, { beast: b }, t, { speed = 0 }) {
  stand(c, b); c[B.fold] = 0; const beat = (b.size > 0.8 ? 1.15 : b.size > 0.4 ? 2.4 : 4.5) * 2 * PI; const s = sin(t * beat); const l = sin(t * beat - 1.1); const go = soft(0, 4, speed);
  c[B.flap] = 12 + s * 40; c[B.wingTip] = -4 + l * 17; c[B.rise] = 1.0 - s * 0.09; c[B.nod] = mix(-16, 4, go); c[B.neckNod] = mix(10, 20, go);
  c[B.headNod] = mix(6, -22, go); c[B.tailNod] = 6 + l * 7; c[B.tailCurl] = l * 6;
  for (let i = 0; i < 4; i++) { const o = FEET[i]; c[o + 1] += i > 1 ? 0.34 : 0.22; c[o + 2] += (i > 1 ? -0.16 : -0.42) + l * 0.03; c[o + 3] += i > 1 ? 110 : 62; }
}
const glide = (c, rig, t, o) => { fly(c, rig, 0.05, o); c[B.flap] = 10 + sin(t * 1.4) * 3; c[B.wingTip] = 3; c[B.lean] = sin(t * 0.7) * 7; c[B.nod] = 4;
  c[B.neckNod] = 18; c[B.headNod] = -20; c[B.rise] = 1; };
function rest(c, { beast: b }, t) { // lying down with the head up
  stand(c, b); breathe(c, t, 0.7); const low = b.two ? 0.42 : 0.50; c[B.bodyY] -= low; c[B.tailTurn] += 16; c[HR + 2] += 0.18; c[HL + 2] += 0.18; c[HR] += 0.12;
  c[HL] += 0.12; c[FR + 2] += 0.42; c[FL + 2] += 0.42; c[HR + 3] = 40; c[HL + 3] = 40; c[FR + 3] = -72; c[FL + 3] = -72;
}
const m = (play, long, more = {}) => ({ play, long, once: false, stays: false, arms: false, speed: 0, ...more });
/** Speeds are for shoulders a metre high; `speedOf` in move.mjs fits them to the creature. */
export const BEAST_MOVES = {
  idle: m(idle, 6), walk: m(walk, 1, { speed: 1.2, rate: walks }), trot: m(run, 1, { speed: 2.45, rate: runs }), run: m(run, 1, { speed: 6.5, rate: runs }),
  creep: m(creep, 1, { speed: 0.6, rate: walks }), search: m(search, 6), rest: m(rest, 6),
  attack: m(attack, 0.8, { once: true, arms: true }), roar: m(roar, 2, { once: true, arms: true }), jump: m(jump, 0.75, { once: true, stays: true, lifts: 0.22 }),
  land_run: m(landRunning, LAND_RUN, { once: true, speed: 6.5, rate: runs, start: 0.36 }), slide: m(slide, 0.7, { once: true, speed: 6.5, rate: runs, low: { from: 0.27, to: 0.75 } }), land: m(land, 0.5, { once: true }),
  hit: m(hit, 0.45, { once: true }), fall: m(fall, 1.1, { once: true, stays: true }),
  fly: m(fly, 1, { speed: 6, wings: true }), glide: m(glide, 1, { speed: 8, wings: true }),
};
