// How people move. A movement writes a few dozen controls: where the hips, hands and feet are and how the back and
// head turn. `solvePerson` works the joints out from them, so feet stay where they are put and knees bend forwards.
import { PI, RADIANS, clamp, cos, mix, sin } from '../../maths.mjs';
import { between, fromAngles, fromAxis, makeKeys, multiply, playKeys, rotate } from '../rig.mjs';
import { soft } from '../space.mjs';
import { J } from './body.mjs';

/**
 * Lengths are shares of the arm or leg, turns are degrees. Each hand has: x out from its shoulder, y up, z forward,
 * e elbow out, f wrist bent to the palm, s wrist bent sideways, t forearm twist, p w o the turn of what it holds
 * (nod, right, lean) which counts by k from 0 to 1, c fingers closed, u thumb closed, l shoulder raised.
 * Each foot has: x out, y up, z forward, p heel up, w toes out, k knee out, t toes bent up.
 */
const HAND = ['x', 'y', 'z', 'e', 'f', 's', 't', 'p', 'w', 'o', 'k', 'c', 'u', 'l'];
const FOOT = ['x', 'y', 'z', 'p', 'w', 'k', 't'];
const NAMES = [
  'hipsX', 'hipsY', 'hipsZ', 'hipsNod', 'hipsTurn', 'hipsLean', 'backNod', 'backTurn', 'backLean', 'headNod', 'headTurn', 'headLean',
  ...HAND.map((n) => `r${n}`), ...HAND.map((n) => `l${n}`), ...FOOT.map((n) => `R${n}`), ...FOOT.map((n) => `L${n}`),
  'both', 'lids', 'eyesTurn', 'eyesNod', 'tailNod', 'tailLean', 'capeNod', 'tilt', 'spin', 'roll', 'rise', 'aimTurn', 'aimNod',
];
export const C = Object.fromEntries(NAMES.map((n, i) => [n, i]));
export const CONTROLS = NAMES.length;
/** The controls that a movement of the arms alone takes over. */
const UPPER = new Uint8Array(CONTROLS);
for (const n of [...HAND.flatMap((x) => [`r${x}`, `l${x}`]), 'both', 'backNod', 'backTurn', 'backLean', 'headNod', 'headTurn', 'headLean']) UPPER[C[n]] = 1;
export { UPPER };

// ---- From controls to joints ----

const v = new Float64Array(12);
const q = new Float64Array(24);
const item = new Float64Array(12);
const SIDES = [
  { sign: 1, hand: C.rx, foot: C.Rx, name: 'right' }, { sign: -1, hand: C.lx, foot: C.Lx, name: 'left' },
].map((s) => ({ ...s, j: Object.fromEntries(['collar', 'shoulder', 'arm', 'elbow', 'forearm', 'hand', 'fingers', 'tips', 'thumb', 'hip', 'thigh', 'knee', 'shin', 'foot',
  'toes'].map((n) => [n, J[`${n}_${s.name}`]])) }));
const DOWN = Math.sqrt(0.5);

export function solvePerson(pose, c) {
  const { turns: Q, places: P, rig } = pose;
  const { rest, measure: m } = rig;
  const deg = RADIANS;
  // q 0: the whole body, about the point where it stands.
  fromAngles(q, 0, c[C.tilt] * deg, c[C.spin] * deg, c[C.roll] * deg);
  const rise = c[C.rise] * m.leg;

  // The hips come down as far as the lower foot needs, never leaving a leg stretched off the ground.
  let hx = c[C.hipsX] * m.leg; let hy = rest[1] + c[C.hipsY] * m.leg; const hz = rest[2] + c[C.hipsZ] * m.leg;
  fromAngles(q, 4, c[C.hipsNod] * deg, c[C.hipsTurn] * deg, c[C.hipsLean] * deg);
  for (let i = 0; i < 2; i++) {
    const { sign, foot, j } = SIDES[i];
    rotate(v, 0, q, 4, rest[j.thigh * 3] - rest[0], rest[j.thigh * 3 + 1] - rest[1], rest[j.thigh * 3 + 2] - rest[2]);
    const dx = rest[j.foot * 3] + sign * c[foot] * m.leg - hx - v[0]; const dz = rest[j.foot * 3 + 2] + c[foot + 2] * m.leg - hz - v[2];
    const y = rest[j.foot * 3 + 1] + c[foot + 1] * m.leg;
    const flat = dx * dx + dz * dz; const long = m.bones * 0.996;
    const most = y + Math.sqrt(Math.max(long * long - flat, 0.01)) - v[1];
    if (hy > most) hy = most;
  }
  rotate(P, 0, q, 0, hx, hy, hz); P[1] += rise;
  multiply(Q, 0, q, 0, q, 4);

  const aimTurn = c[C.aimTurn]; const aimNod = c[C.aimNod];
  const nod = (c[C.backNod] + aimNod * 0.7) * deg / 2; const turn = (c[C.backTurn] + aimTurn * 0.85) * deg / 2; const lean = c[C.backLean] * deg / 2;
  pose.turn(J.belly, nod, turn, lean);
  pose.turn(J.chest, nod, turn, lean);
  const headNod = (c[C.headNod] + aimNod * 0.25) * deg / 2; const headTurn = (c[C.headTurn] + aimTurn * 0.12) * deg / 2; const headLean = c[C.headLean] * deg / 2;
  pose.turn(J.neck, headNod, headTurn, headLean);
  pose.turn(J.head, headNod, headTurn, headLean);
  pose.turn(J.lids, c[C.lids] * deg, 0, 0);
  pose.turn(J.eye_right, c[C.eyesNod] * deg, c[C.eyesTurn] * deg, 0);
  pose.turn(J.eye_left, c[C.eyesNod] * deg, c[C.eyesTurn] * deg, 0);
  pose.turn(J.tail, c[C.tailNod] * deg, 0, c[C.tailLean] * deg);
  pose.turn(J.cape, c[C.capeNod] * deg, 0, 0);

  // The turn of what is held, in the space the person stands in, with the aim.
  for (let i = 0; i < 2; i++) {
    const { sign, hand: h, j } = SIDES[i];
    const chest = J.chest;
    pose.turn(j.collar, 0, -sign * c[h + 13] * 0.25 * deg, sign * c[h + 13] * deg);
    pose.follow(j.arm);
    // Where the hand goes, seen from where the shoulder is at rest.
    let tx; let ty; let tz;
    const s = j.arm * 3;
    rotate(v, 0, Q, chest * 4, rest[s] - rest[chest * 3] + sign * c[h] * m.arm, rest[s + 1] - rest[chest * 3 + 1] + c[h + 1] * m.arm, rest[s + 2] - rest[chest * 3 + 2] + c[h + 2] * m.arm);
    tx = P[chest * 3] + v[0]; ty = P[chest * 3 + 1] + v[1]; tz = P[chest * 3 + 2] + v[2];
    const both = i === 1 ? c[C.both] : 0;
    if (both > 0) { // the left hand keeps hold of what the right one carries
      rotate(v, 3, item, 0, m.support[0], m.support[1], m.support[2]);
      tx = mix(tx, item[4] + v[3], both); ty = mix(ty, item[5] + v[4], both); tz = mix(tz, item[6] + v[5], both);
    }
    const out = (18 + c[h + 3]) * deg;
    rotate(v, 6, Q, chest * 4, sign * sin(out), -0.42, -cos(out));
    pose.reach(j.arm, j.forearm, j.hand, tx, ty, tz, v[6], v[7], v[8], 0, 0, -1);
    // The hand as the forearm carries it.
    const dx = sign * DOWN; const dy = -DOWN; // along the fingers at rest
    fromAxis(q, 8, dx, dy, 0, sign * c[h + 6] * deg);
    multiply(q, 8, Q, j.forearm * 4, q, 8);
    fromAxis(q, 12, 0, 0, 1, -sign * c[h + 4] * deg);
    multiply(q, 12, q, 8, q, 12);
    fromAxis(q, 16, dy * -sign, dx * sign, 0, sign * c[h + 5] * deg);
    multiply(Q, j.hand * 4, q, 12, q, 16);
    // The hand as the thing in it wants to lie.
    const held = Math.max(c[h + 10], both);
    if (held > 0) {
      fromAngles(q, 12, aimNod * deg, aimTurn * deg, 0);
      fromAngles(q, 16, c[h + 7] * deg, c[h + 8] * deg, c[h + 9] * deg);
      multiply(q, 12, q, 12, q, 16); multiply(q, 12, q, 0, q, 12);
      if (both > 0) { multiply(q, 20, item, 0, m.supportTurn, 0); between(q, 12, q, 12, q, 20, both); }
      multiply(q, 12, q, 12, i === 0 ? m.gripRight : m.gripLeft, 0);
      between(Q, j.hand * 4, Q, j.hand * 4, q, 12, held);
    }
    // Half of the hand's twist belongs to the forearm.
    multiply4conj(q, 20, Q, j.forearm * 4, Q, j.hand * 4);
    const w = q[23]; const t = q[20] * dx + q[21] * dy;
    const l = Math.sqrt(w * w + t * t) || 1;
    const half = (t / l) * (w < 0 ? -1 : 1) * 0.55;
    q[8] = dx * half; q[9] = dy * half; q[10] = 0; q[11] = Math.sqrt(1 - half * half);
    multiply(Q, j.forearm * 4, Q, j.forearm * 4, q, 8);
    pose.follow(j.hand);
    pose.halfway(j.shoulder, j.collar, j.arm);
    pose.halfway(j.elbow, j.arm, j.forearm);
    const curl = c[h + 11] * deg;
    pose.turnAbout(j.fingers, 0, 0, 1, -sign * curl);
    pose.turnAbout(j.tips, 0, 0, 1, -sign * curl * 1.15);
    pose.turnAbout(j.thumb, dx * 0.55, dy * 0.55, 0, sign * c[h + 12] * deg);
    if (i === 0) { // where the held thing is now, for the other hand: its turn, then the place of its grip
      multiply4conj2(item, 0, Q, j.hand * 4, m.gripRight, 0);
      rotate(item, 4, Q, j.hand * 4, m.grip[0] - rest[j.hand * 3], m.grip[1] - rest[j.hand * 3 + 1], m.grip[2] - rest[j.hand * 3 + 2]);
      for (let k = 0; k < 3; k++) item[4 + k] += P[j.hand * 3 + k];
    }
  }

  for (let i = 0; i < 2; i++) {
    const { sign, foot: f, j } = SIDES[i];
    pose.follow(j.thigh);
    rotate(v, 0, q, 0, rest[j.foot * 3] + sign * c[f] * m.leg, rest[j.foot * 3 + 1] + c[f + 1] * m.leg, rest[j.foot * 3 + 2] + c[f + 2] * m.leg);
    const out = (c[f + 4] * 0.6 + c[f + 5]) * deg;
    rotate(v, 3, q, 0, sign * sin(out), clamp(c[f + 2], -0.9, 0.9), cos(out)); // the knee points forward, and down when the foot is far behind
    pose.reach(j.thigh, j.shin, j.foot, v[0], v[1] + rise, v[2], v[3], v[4], v[5], 0, 0, 1);
    fromAngles(q, 8, c[f + 3] * deg, sign * c[f + 4] * deg, 0);
    multiply(Q, j.foot * 4, q, 0, q, 8);
    pose.follow(j.foot);
    pose.turn(j.toes, -c[f + 6] * deg, 0, 0);
    pose.halfway(j.hip, 0, j.thigh);
    pose.halfway(j.knee, j.thigh, j.shin);
  }
  pose.write();
}
/** out = (a turned back) * b */
function multiply4conj(out, o, a, i, b, j) { q0[0] = -a[i]; q0[1] = -a[i + 1]; q0[2] = -a[i + 2]; q0[3] = a[i + 3]; multiply(out, o, q0, 0, b, j); }
/** out = a * (b turned back) */
function multiply4conj2(out, o, a, i, b, j) { q0[0] = -b[j]; q0[1] = -b[j + 1]; q0[2] = -b[j + 2]; q0[3] = b[j + 3]; multiply(out, o, a, i, q0, 0); }
const q0 = new Float64Array(4);

// ---- Standing, and holding things ----

const set = (values) => Object.entries(values).map(([n, value]) => { if (!(n in C)) throw new Error(`No control is called ${n}.`); return [C[n], value]; });
const STAND = new Float64Array(CONTROLS);
for (const [i, value] of set({
  hipsY: -0.012, backNod: 1, headNod: 1, rl: -7, ll: -7,
  rx: 0.15, ry: -0.965, rz: 0.06, rf: 6, rc: 24, ru: 12, lx: 0.15, ly: -0.965, lz: 0.06, lf: 6, lc: 24, lu: 12,
  Rx: 0.02, Rw: 9, Lx: 0.03, Lw: 11, Lz: -0.02,
})) STAND[i] = value;

/** How each kind of thing is held, at rest and when it is used. Only what differs from standing. */
const GRIP = { rc: 62, ru: 38, rk: 1 };
const LEFT = { lc: 58, lu: 34, both: 1 };
const HOLDS = {
  none: { rest: {}, aim: { rx: -0.10, ry: -0.34, rz: 0.62, rc: 70, ru: 45, re: 12, lx: -0.06, ly: -0.38, lz: 0.68, lc: 70, lu: 45, le: 8, backTurn: -14, Rz: -0.14, Lz: 0.14, hipsY: -0.03 } },
  pistol: { rest: { ...GRIP, rx: 0.02, ry: -0.74, rz: 0.40, rp: 38, rw: -8 },
    aim: { ...GRIP, ...LEFT, rx: -0.27, ry: -0.02, rz: 0.90, re: 4, le: 6, backTurn: -4, headLean: 0, Rz: -0.12, Lz: 0.12, hipsY: -0.03 } },
  rifle: { rest: { ...GRIP, ...LEFT, rx: -0.02, ry: -0.60, rz: 0.30, rp: 24, rw: -42, re: 30, le: 14, backTurn: 6 },
    aim: { ...GRIP, ...LEFT, rx: -0.16, ry: -0.12, rz: 0.46, re: 42, le: 4, backTurn: 18, headTurn: -14, headLean: 7, headNod: 6, rl: 6, Rz: -0.17, Lz: 0.17, Rw: 24, hipsY: -0.04, backNod: 5 } },
  launcher: { rest: { ...GRIP, ...LEFT, rx: -0.02, ry: -0.60, rz: 0.36, rp: 20, rw: -40, re: 26, le: 14 },
    aim: { ...GRIP, ...LEFT, rx: -0.02, ry: -0.06, rz: 0.52, re: 50, le: 8, backTurn: 12, headTurn: -10, headLean: -4, Rz: -0.18, Lz: 0.18, Rw: 24, hipsY: -0.05 } },
  torch: { rest: { ...GRIP, rx: 0.0, ry: -0.52, rz: 0.58, rp: 4, rw: -4, re: 8 }, aim: { ...GRIP, rx: -0.12, ry: -0.16, rz: 0.80, re: 10 } },
  blade: { rest: { ...GRIP, rx: 0.12, ry: -0.74, rz: 0.40, rp: 52, rw: 4, ro: -8, re: 6 },
    aim: { ...GRIP, rx: -0.06, ry: -0.42, rz: 0.58, rp: 22, rw: -10, ro: 4, re: 22, lx: 0.02, ly: -0.42, lz: 0.42, lc: 50, le: 20, backTurn: 12, Rz: -0.18, Lz: 0.18,
    Rw: 26, hipsY: -0.06, backNod: 6 } },
  heavy: { rest: { ...GRIP, ...LEFT, rx: 0.0, ry: -0.46, rz: 0.50, rp: 10, rw: 0, ro: -34, re: 20, le: 26 },
    aim: { ...GRIP, ...LEFT, rx: 0.0, ry: -0.26, rz: 0.50, rp: -8, rw: 0, ro: -24, re: 40, le: 24, backTurn: 16, Rz: -0.2, Lz: 0.2, Rw: 28, hipsY: -0.07, backNod: 7 } },
  bat: { rest: { ...GRIP, ...LEFT, rx: -0.28, ry: -0.74, rz: 0.42, rp: 176, rw: -8, ro: 0, re: 14, le: 14, backNod: 20, backTurn: 38, hipsTurn: 24, headTurn: -58,
    headNod: -4, hipsY: -0.08, Rz: -0.17, Lz: 0.17, Rw: 62, Lw: 30 },
    aim: { ...GRIP, ...LEFT, rx: -0.12, ry: -0.42, rz: 0.30, rp: 216, rw: -8, ro: 0, re: 34, le: 22, backNod: 16, backTurn: 46, hipsTurn: 26, headTurn: -66, headNod: -4,
    hipsY: -0.09, Rz: -0.17, Lz: 0.19, Rw: 62, Lw: 30 } },
  racket: { rest: { ...GRIP, rx: 0.02, ry: -0.60, rz: 0.50, rp: 48, rw: -30, re: 10, lx: -0.1, ly: -0.55, lz: 0.55, hipsY: -0.05, backNod: 10 },
    aim: { ...GRIP, rx: 0.10, ry: -0.36, rz: 0.52, rp: 26, rw: -20, re: 24, lx: -0.05, ly: -0.42, lz: 0.62, hipsY: -0.08, backNod: 12, Rz: -0.1, Lz: 0.1 } },
  ball: { rest: { ...GRIP, rc: 34, ru: 20, rx: 0.02, ry: -0.60, rz: 0.52, rp: 0, ro: -70, re: 6 }, aim: { ...GRIP, rc: 34, ru: 20, rx: 0.04, ry: 0.12, rz: 0.36, ro: -60, re: 40, backTurn: 16 } },
  bow: { rest: { lc: 62, lu: 38, lk: 1, lx: 0.10, ly: -0.72, lz: 0.42, lp: 30, lw: 14, lo: 26 },
    aim: { lc: 62, lu: 38, lk: 1, lx: -0.06, ly: -0.02, lz: 0.985, lw: 0, lo: 8, le: 40, rx: -0.12, ry: 0.0, rz: 0.24, re: 74, rc: 70, rt: -50, backTurn: 46,
    headTurn: -42, Rz: -0.16, Lz: 0.18, Rw: 48, hipsTurn: 20 } },
  shield: { rest: { lc: 62, lu: 38, lk: 1, lx: 0.06, ly: -0.62, lz: 0.46, lw: -16, lo: 0, le: 24 }, aim: { lc: 62, lu: 38, lk: 1, lx: -0.12, ly: -0.36, lz: 0.62, lw: 4, le: 40 } },
};
for (const hold of Object.values(HOLDS)) { hold.rest = set(hold.rest); hold.aim = set(hold.aim); }

function lay(c, list, share) { for (let i = 0; i < list.length; i++) c[list[i][0]] += (list[i][1] - c[list[i][0]]) * share; }
const LEGS_OF_HOLD = new Set(set({ Rz: 0, Lz: 0, Rw: 0, Lw: 0, hipsY: 0, hipsTurn: 0 }).map(([i]) => i));
function layArms(c, list, share) { for (let i = 0; i < list.length; i++) if (!LEGS_OF_HOLD.has(list[i][0])) c[list[i][0]] += (list[i][1] - c[list[i][0]]) * share; }

/** Standing with what is in the hands. `aim` from 0 to 1 raises it. */
function stand(c, rig, aim, legs = true) {
  c.set(STAND);
  const { right, left } = rig.holds;
  if (legs) { lay(c, HOLDS[right].rest, 1 - aim); lay(c, HOLDS[right].aim, aim); } else { layArms(c, HOLDS[right].rest, 1 - aim); layArms(c, HOLDS[right].aim, aim); }
  if (left !== 'none') { const list = HOLDS[left]; if (legs) { lay(c, list.rest, 1 - aim); lay(c, list.aim, aim); } else { layArms(c, list.rest, 1 - aim); layArms(c, list.aim, aim); } }
}

function breathe(c, t, deep) {
  const b = sin(t * 1.7);
  c[C.backNod] += b * -0.9 * deep; c[C.headNod] += b * 0.7 * deep; c[C.hipsY] += b * 0.0015 * deep;
  c[C.rl] += (b + 1) * 1.1 * deep; c[C.ll] += (b + 1) * 1.1 * deep; c[C.ry] += b * 0.004 * deep; c[C.ly] += b * 0.004 * deep;
  const sway = sin(t * 0.62);
  c[C.hipsX] += sway * 0.010 * deep; c[C.hipsLean] += sway * 1.1 * deep; c[C.backLean] -= sway * 1.6 * deep; c[C.headLean] += sway * 1.0 * deep;
  c[C.headTurn] += (sin(t * 0.41) + sin(t * 0.97 + 1)) * 3.2 * deep;
  c[C.capeNod] += sin(t * 1.1) * 1.5; c[C.tailNod] += sin(t * 1.3) * 1.2;
}

// ---- Walking and running ----

const swift = (speed, leg) => Math.abs(speed) / Math.sqrt(9.8 * leg);
const FULL = 2; // about 6 m/s: from here on a runner takes quicker steps more than longer ones
/** How far one full step cycle goes at a speed, both in metres, for legs `leg` long. */
export const strideOf = (speed, leg) => { const u = swift(speed, leg); return leg * (0.80 + 1.42 * (u < FULL ? u : FULL + (u - FULL) * 0.36)); };
/** How much of the cycle a foot is on the ground. */
const groundShare = (u) => mix(0.62, 0.32, soft(0.55, 1.25, u)) - 0.06 * soft(1.25, 2.4, u) - 0.03 * soft(2.4, 4, u);
/** How far a run is on its way to the fastest one, from 0 at some 5 m/s to 1 at some 12. */
const dash = (u) => clamp((u - 1.75) / 2.4, 0, 1);
/** Keeps a foot that is in the air from going further than `most` from under the hips; up to `free` nothing changes. */
const within = (z, free, most) => { const far = Math.abs(z) - free; if (far <= 0) return z; const room = most - free; return Math.sign(z) * (free + far * room / (far + room)); };
/** How many rounds of the feet a second; below nothing when the person goes backwards. */
const stepsAt = (share) => (rig, speed) => speed / (strideOf(Math.abs(speed), rig.measure.leg) * share);
const STEALTH = 0.72; // how short the steps of somebody who creeps are

/**
 * One foot at `p` of its cycle, from 0 where the heel lands. While it is on the ground it goes straight back at the
 * speed the person moves, so to the world it stands still; it rolls over its heel and its ball.
 */
function step(c, f, rig, p, stride, share, run, lift) {
  const { leg, ball, heel, ankle } = rig.measure;
  const reach = stride * share; // on the ground, from front to back
  const front = reach * mix(0.50, 0.42, run);
  let z; let y = 0; let pitch; let toes = 0;
  if (p < share) {
    const t = p / share;
    z = front - reach * t;
    const land = mix(-17, -5, run) * (1 - soft(0, 0.20, t));
    const off = mix(36, 44, run) * soft(mix(0.62, 0.45, run), 1, t);
    pitch = land + off; toes = off * 0.85;
  } else {
    const t = (p - share) / (1 - share);
    // Leaves and lands as fast as the ground goes by, so there is no jerk.
    const away = -reach + front; const speed = -stride * (1 - share);
    const t2 = t * t; const t3 = t2 * t;
    z = (2 * t3 - 3 * t2 + 1) * away + (t3 - 2 * t2 + t) * speed + (3 * t2 - 2 * t3) * front + (t3 - t2) * speed;
    z = z > 0 ? within(z, Math.max(front, 0.5 * leg), Math.max(front, 0.5 * leg) + 0.34 * leg) : within(z, Math.max(-away, 0.5 * leg), Math.max(-away, 0.5 * leg) + 0.32 * leg);
    const up = sin(PI * Math.sqrt(t)) ** 2;
    const drive = sin(PI * t * (0.55 + 0.45 * t)); // running, the knee is driven up in front
    y = lift * leg * up * (1 - 0.35 * t) + 0.16 * run * leg * drive * drive;
    pitch = mix(mix(36, 44, run) + mix(16, 46, run) * sin(PI * Math.min(1, t * 1.9)), mix(-17, -5, run), soft(0.12, 0.92, t));
    toes = mix(30, 0, soft(0, 0.3, t));
  }
  // From where the sole touches to where the ankle is.
  const a = pitch * RADIANS;
  const from = pitch > 0 ? ball : heel; // how far the turning point lies in front of the ankle
  const s = sin(a); const k = cos(a);
  const up = ankle * k + from * s; const along = from - from * k + ankle * s;
  c[f + 1] = (y + up - ankle) / leg; c[f + 2] = (z + along) / leg;
  c[f + 3] = pitch; c[f + 6] = toes;
}

/** Walks at low speeds and runs at high ones. `p` is how far the feet are in their round, from 0 to 1. */
function go(c, rig, p, speed, { aim = 0 } = {}, low = 0, stealth = 0) {
  const { leg } = rig.measure;
  const u = swift(speed, leg);
  const run = soft(0.58, 0.95, u); const sprint = soft(1.2, 2.3, u); const fast = dash(u) * (1 - stealth);
  const stride = strideOf(Math.abs(speed), leg) * mix(1, STEALTH, stealth);
  const share = mix(groundShare(u), 0.66, stealth);
  stand(c, rig, aim, false);
  const swing = clamp(u * 1.7, 0, 1);
  const lift = mix(mix(0.055, 0.34, run) + 0.10 * sprint + 0.24 * fast, 0.13, stealth);
  step(c, C.Rx, rig, p, stride, share, run, lift);
  step(c, C.Lx, rig, p < 0.5 ? p + 0.5 : p - 0.5, stride, share, run, lift);
  if (run > 0) { // between the steps nothing touches the ground
    const half = p < 0.5 ? p : p - 0.5;
    if (half > share) { const s = sin(PI * (half - share) / (0.5 - share)); const air = s * s * mix(0.17, 0.085, sprint) * run * (1 - stealth); c[C.Ry] += air; c[C.Ly] += air; }
  }
  c[C.Rx] = mix(-0.03, -0.018, run); c[C.Lx] = c[C.Rx]; c[C.Rw] = 5; c[C.Lw] = 5;
  const a = p * 2 * PI;
  // Lowest just after a heel lands; when running, highest between the steps.
  const bounce = cos(2 * a - mix(0.75, 2.2, run));
  c[C.hipsY] = mix(-0.030, -0.058, run) - 0.02 * sprint - 0.08 * fast - low - bounce * mix(0.020, 0.066, run) * swing;
  c[C.hipsX] = sin(a + 0.35) * mix(0.030, 0.026, run) * swing;
  c[C.hipsTurn] = -cos(a) * mix(8, 13, run) * swing; c[C.hipsLean] = -sin(a) * (mix(4.2, 5.5, run) + 5 * fast) * swing;
  c[C.hipsNod] = mix(1, 10, run) + 3 * sprint + 9 * fast;
  const arms = (1 - aim * 0.85) * swing;
  const back = cos(a) * (mix(13, 30, run) + 18 * fast) * arms;
  c[C.backTurn] = c[C.backTurn] * mix(1, 0.5, run * (1 - aim)) + back; c[C.backLean] += sin(a) * (mix(2.2, 6, run) + 10 * fast) * swing;
  c[C.backNod] += mix(1, 9, run) + 5 * sprint + 12 * fast - bounce * 1.4 * swing;
  c[C.headNod] -= mix(1, 13, run) + 5 * sprint + 16 * fast; c[C.headTurn] -= back * 0.45; c[C.headLean] -= sin(a) * 1.2 * swing;
  const { right, left } = rig.holds;
  for (let i = 0; i < 2; i++) { // arms swing against the legs unless they carry something
    const h = i ? C.lx : C.rx; const w = (i ? -1 : 1) * cos(a - 0.25);
    const kind = i ? left : right;
    if (kind === 'none' && !(i && c[C.both] > 0)) {
      // Running, the hands stay beside the body and the elbows come out behind it, where they are seen past a pack.
      c[h] = mix(mix(0.15, 0.13, swing), mix(0.34, 0.17, (1 - w) / 2), run);
      c[h + 1] = mix(-0.965 + 0.05 * swing * (1 - w) * 0.5, mix(-0.56, -0.40 + 0.05 * sprint, (1 - w) / 2), run);
      c[h + 2] = mix(0.05 - 0.34 * w * swing, mix(0.60, -0.36, (1 + w) / 2), run);
      if (fast > 0) { // the faster, the further the arms pump: the hand up before the chin, then the elbow high behind
        const behind = soft(-0.2, 1, w);
        c[h] += fast * mix(0.02, 0.33, behind); c[h + 1] += fast * mix(0.46, -0.16, behind); c[h + 2] += fast * mix(0.06, 0.20, behind);
      }
      c[h + 3] = mix(0, 34, run) + 50 * fast; c[h + 11] = mix(26, 62, run); c[h + 12] = mix(12, 40, run); c[h + 4] = mix(6, 0, run);
    } else {
      c[h + 1] += bounce * 0.018 * swing - 0.02 * run * (1 - aim); c[h + 2] -= w * mix(0.03, 0.06, run) * arms;
    }
  }
  c[C.capeNod] = -mix(8, 34, run) * swing - 12 * sprint + sin(a * 2) * 4 * swing; c[C.tailNod] = -mix(3, 24, run) * swing + sin(a * 2 + 1) * mix(3, 9, run) * swing; c[C.tailLean] = sin(a) * 6 * swing;
}

/** A trip while running: the feet go on at the speed of the ground while the body pitches forward and the arms whirl. */
function stumble(c, rig, t, o) {
  go(c, rig, o.phase, o.speed, o);
  const k = clamp(t / 0.95, 0, 1); const e = soft(0, 0.20, k) * soft(1, 0.55, k); const late = soft(0.12, 0.42, k) * soft(1, 0.62, k); const w = t * 15;
  c[C.backNod] += 34 * e; c[C.hipsNod] += 12 * e; c[C.hipsY] -= 0.13 * e; c[C.hipsZ] += 0.10 * e; c[C.headNod] -= 34 * e; c[C.backLean] += sin(w * 0.7) * 11 * late;
  c[C.hipsLean] -= sin(w * 0.7) * 5 * late; c[C.headLean] -= sin(w * 0.7) * 6 * late; c[C.backTurn] += cos(w * 0.7) * 10 * late;
  for (let i = 0; i < 2; i++) {
    if (rig.holds[i ? 'left' : 'right'] !== 'none' || (i && c[C.both] > 0)) continue;
    const h = i ? C.lx : C.rx; const a = w + i * 2.4;
    c[h] = mix(c[h], 0.60, e); c[h + 1] = mix(c[h + 1], -0.02 + cos(a) * 0.46, e); c[h + 2] = mix(c[h + 2], 0.30 + sin(a) * 0.46, e); c[h + 3] = mix(c[h + 3], 26, e);
    c[h + 11] = mix(c[h + 11], 6, e); c[h + 12] = mix(c[h + 12], 0, e);
  }
}

/** The landing of somebody who runs on: a short give in the knees while the feet go on with their steps. */
function landRunning(c, rig, t, o) {
  go(c, rig, o.phase, o.speed, o);
  const k = clamp(t / LAND_RUN, 0, 1); const e = soft(0, 0.32, k) * soft(1, 0.38, k); const arms = soft(1, 0, k);
  c[C.hipsY] -= 0.10 * e; c[C.hipsNod] += 4 * e; c[C.backNod] += 7 * e; c[C.headNod] -= 9 * e;
  for (let i = 0; i < 2; i++) {
    if (rig.holds[i ? 'left' : 'right'] !== 'none' || (i && c[C.both] > 0)) continue;
    const h = i ? C.lx : C.rx; c[h] += 0.16 * arms; c[h + 1] += (0.22 - 0.16 * e) * arms;
  }
}
const LAND_RUN = 0.24;

// ---- Movements written as poses ----

const K = (keys) => makeKeys(C, keys);
const HOME = { hipsY: -0.012, hipsNod: 0, hipsTurn: 0, hipsZ: 0, backNod: 1, backTurn: 0, headNod: 1, headTurn: 0 };
const ARMS_HOME = { rx: 0.15, ry: -0.965, rz: 0.06, re: 0, lx: 0.15, ly: -0.965, lz: 0.06, le: 0 };
const FEET_HOME = { Ry: 0, Rz: 0, Rp: 0, Rt: 0, Ly: 0, Lz: -0.02, Lp: 0, Lt: 0 };

const KEYS = {
  jump: K([ // a quick dip, a push off the toes, legs split as in a long stride, and the front leg reaches for the ground
    [0, { ...HOME, ...ARMS_HOME, ...FEET_HOME }],
    [0.11, { hipsY: -0.19, hipsZ: -0.02, hipsNod: 16, backNod: 18, headNod: -14, rx: 0.24, ry: -0.66, rz: -0.52, lx: 0.24, ly: -0.70, lz: -0.40, re: 20, le: 20, Rp: 6, Lp: 10 }],
    [0.24, { hipsY: 0.06, hipsZ: 0.02, hipsNod: 5, backNod: 0, headNod: -8, backTurn: 6, rx: 0.36, ry: 0.80, rz: 0.46, re: 40, lx: 0.30, ly: -0.30, lz: 0.30, le: 26,
      Rp: 30, Lp: 60, Rt: 20, Lt: 26, Ry: 0.22, Ly: 0.12, Rz: 0.10, Lz: -0.24 }],
    [0.46, { hipsY: 0.02, hipsNod: 10, backNod: 14, headNod: 0, backTurn: 16, hipsTurn: -12, rx: 0.42, ry: 0.86, rz: 0.36, re: 50, lx: 0.32, ly: -0.44, lz: -0.34,
      le: 35, Ry: 0.46, Rz: 0.30, Rp: 4, Ly: 0.30, Lz: -0.36, Lp: 66, Rt: 0, Lt: 0 }],
    [0.82, { hipsY: 0, hipsNod: 8, backNod: 10, headNod: 8, backTurn: 14, hipsTurn: -10, rx: 0.46, ry: 0.74, rz: 0.42, re: 50, lx: 0.30, ly: -0.50, lz: -0.30, le: 35,
      Ry: 0.32, Rz: 0.40, Rp: -2, Ly: 0.32, Lz: -0.44, Lp: 62 }],
    [1, { hipsY: 0, hipsNod: 7, backNod: 10, headNod: 10, backTurn: 12, hipsTurn: -8, rx: 0.48, ry: 0.52, rz: 0.46, re: 50, lx: 0.30, ly: -0.50, lz: -0.28, le: 35,
      Ry: 0.06, Rz: 0.38, Rp: -4, Ly: 0.32, Lz: -0.50, Lp: 66 }],
  ]),
  slide: K([ // down onto one hip, a leg out in front and the other folded, a hand behind; then up onto the feet again
    [0, { ...HOME, ...ARMS_HOME, ...FEET_HOME, Lk: 0, backLean: 0 }],
    [0.20, { hipsY: -0.60, hipsZ: -0.06, hipsNod: -26, hipsTurn: -14, backNod: 4, backTurn: 10, backLean: 6, headNod: 26, rx: 0.40, ry: -0.44, rz: 0.50, re: 34, rc: 14,
      lx: 0.44, ly: -0.60, lz: -0.40, le: 30, lc: 4, lf: -50, Rz: 0.66, Ry: 0.06, Rp: -24, Lz: 0.12, Ly: 0.03, Lp: 58, Lk: 40 }],
    [0.32, { hipsY: -0.77, hipsNod: -44, headNod: 32, Rz: 0.74, Ry: 0.02, Rp: -28, Lz: 0.16 }],
    [0.76, { hipsY: -0.76, hipsNod: -42, hipsTurn: -12, backNod: 4, backTurn: 12, backLean: 6, headNod: 32, rx: 0.42, ry: -0.42, rz: 0.52, re: 34, lx: 0.44, ly: -0.58,
      lz: -0.42, le: 30, Rz: 0.74, Ry: 0.02, Rp: -28, Lz: 0.16, Ly: 0.03, Lp: 58, Lk: 40 }],
    [0.90, { hipsY: -0.36, hipsZ: 0.02, hipsNod: 14, backNod: 20, headNod: -8, rx: 0.26, ry: -0.50, rz: -0.20, lx: 0.26, ly: -0.44, lz: 0.40, Rz: 0.26, Ry: 0, Rp: 0,
      Lz: -0.20, Lp: 48, Ly: 0.04, Lk: 6 }],
    [1, { hipsY: -0.08, hipsNod: 8, hipsTurn: -10, backNod: 10, backTurn: 14, backLean: 0, headNod: -8, rx: 0.32, ry: -0.54, rz: -0.30, re: 34, rc: 60, lx: 0.18,
      ly: -0.42, lz: 0.52, le: 34, lc: 60, lf: 0, Rz: 0.16, Ry: 0, Rp: -4, Lz: -0.34, Ly: 0.20, Lp: 60, Lk: 0 }],
  ]),
  land: K([
    [0, { hipsY: -0.02, hipsNod: 6, backNod: 9, headNod: 12, rx: 0.45, ry: -0.35, rz: 0.30, lx: 0.45, ly: -0.35, lz: 0.30, re: 10, le: 10, ...FEET_HOME, Rz: 0.09,
      Rp: 10, Lp: 14, Rx: 0.05, Lx: 0.05 }],
    [0.28, { hipsY: -0.34, hipsZ: -0.07, hipsNod: 24, backNod: 28, headNod: -14, rx: 0.35, ry: -0.70, rz: 0.42, lx: 0.35, ly: -0.70, lz: 0.42, Rp: 0, Lp: 0 }],
    [0.45, { hipsY: -0.30 }],
    [1, { ...HOME, ...ARMS_HOME, ...FEET_HOME, Rx: 0.02, Lx: 0.03 }],
  ]),
  swing: K([ // one hand: back over the shoulder, then across and down
    [0, { ...HOME, Rz: 0, Lz: 0, Ry: 0, Ly: 0, Rp: 0 }],
    [0.30, { backTurn: 44, hipsTurn: 20, backNod: -6, headTurn: -46, hipsY: -0.05, rx: 0.26, ry: 0.42, rz: -0.12, re: 60, rp: -62, rw: 20, ro: -10, rk: 1, Rz: -0.16,
      Lz: 0.16, Rw: 30, lx: 0.05, ly: -0.35, lz: 0.62, le: 20, hipsZ: -0.04 }],
    [0.46, { backTurn: -10, hipsTurn: -6, backNod: 16, headTurn: 4, rx: -0.08, ry: 0.10, rz: 0.84, re: 26, rp: 52, rw: -14, ro: 30, lx: 0.16, ly: -0.6, lz: 0.1,
      hipsZ: 0.06, Lz: 0.24, Rp: 24, hipsY: -0.09 }],
    [0.60, { backTurn: -44, hipsTurn: -18, backNod: 24, headTurn: 32, rx: -0.68, ry: -0.56, rz: 0.42, re: 8, rp: 118, rw: -50, ro: 56, lx: 0.28, ly: -0.72, lz: -0.3, hipsZ: 0.09, Rp: 36, Rt: 26 }],
    [0.70, { backTurn: -42, hipsTurn: -17, rx: -0.66, ry: -0.58 }],
    [1, { ...HOME, rx: 0.12, ry: -0.74, rz: 0.40, re: 6, rp: 52, rw: 4, ro: -8, lx: 0.15, ly: -0.965, lz: 0.06, le: 0, Rz: 0, Lz: -0.02, Rw: 9, Rp: 0, Rt: 0 }],
  ]),
  smash: K([ // two hands: up over the head, then down in front
    [0, { ...HOME, Rz: 0, Lz: 0, Rp: 0 }],
    [0.36, { backNod: -14, headNod: 4, backTurn: 14, hipsY: -0.02, rx: -0.10, ry: 0.62, rz: 0.10, re: 60, le: 46, rp: -78, rw: 0, ro: 0, rk: 1, both: 1, Rz: -0.18,
      Lz: 0.18, Rw: 26, Lp: 0, hipsZ: -0.05 }],
    [0.54, { backNod: 30, headNod: -14, backTurn: -4, hipsY: -0.15, rx: -0.24, ry: -0.30, rz: 0.80, re: 16, le: 16, rp: 94, hipsZ: 0.06, Lz: 0.28, Rp: 28, Rt: 20 }],
    [0.68, { backNod: 36, hipsY: -0.17, rx: -0.24, ry: -0.55, rz: 0.68, rp: 112 }],
    [1, { ...HOME, rx: 0.0, ry: -0.46, rz: 0.50, rp: 10, ro: -34, re: 20, le: 26, Rz: 0, Lz: -0.02, Rw: 9, Rp: 0, Rt: 0 }],
  ]),
  drive: K([ // a batter's stroke, from low behind to high in front
    [0, { rx: -0.28, ry: -0.74, rz: 0.42, rp: 176, rw: -8, ro: 0, backNod: 20, backTurn: 38, hipsTurn: 24, headTurn: -58, hipsY: -0.08, Lz: 0.17, Rz: -0.17, hipsZ: 0, Rp: 0, both: 1, rk: 1 }],
    [0.28, { rx: -0.02, ry: -0.36, rz: 0.10, re: 50, rp: 252, rw: 10, backTurn: 54, hipsTurn: 30, headTurn: -70, hipsZ: -0.04, Ly: 0.06, Lz: 0.24 }],
    [0.50, { rx: -0.40, ry: -0.68, rz: 0.46, re: 20, rp: 176, rw: -14, backTurn: 20, hipsTurn: 12, headTurn: -30, hipsZ: 0.11, Ly: 0, Lz: 0.40, hipsY: -0.16, Rp: 24, Rt: 18, backNod: 26 }],
    [0.72, { rx: -0.42, ry: 0.22, rz: 0.74, re: 40, le: 50, rp: 20, rw: -20, backTurn: -14, hipsTurn: -10, headTurn: 6, hipsY: -0.11, backNod: 4, Rp: 40, Rt: 30 }],
    [1, { rx: -0.46, ry: 0.42, rz: 0.46, rp: -30, rw: -24, backTurn: -22, hipsTurn: -14, headTurn: 12, hipsY: -0.09, backNod: 0 }],
  ]),
  throw: K([
    [0, { ...HOME, Rz: 0, Lz: 0, Ly: 0, Rp: 0 }],
    [0.34, { backTurn: 52, hipsTurn: 30, backNod: -12, backLean: 8, headTurn: -56, rx: 0.42, ry: 0.10, rz: -0.52, re: 40, rc: 40, lx: -0.05, ly: 0.05, lz: 0.86, le: 10,
      Rz: -0.20, Rw: 60, Lz: 0.16, Ly: 0.10, hipsZ: -0.10, hipsY: -0.06, rt: 30, rk: 0 }],
    [0.50, { backTurn: -8, hipsTurn: 2, backNod: 10, headTurn: 2, rx: 0.10, ry: 0.52, rz: 0.62, re: 30, rc: 30, lx: 0.12, ly: -0.5, lz: 0.2, Lz: 0.36, Ly: 0, hipsZ: 0.08, Rp: 30, Rt: 24, rt: -10 }],
    [0.57, { rc: 4, ru: 0 }],
    [0.70, { backTurn: -46, hipsTurn: -18, backNod: 34, headTurn: 30, headNod: -18, rx: -0.55, ry: -0.42, rz: 0.60, re: 6, lx: 0.24, ly: -0.7, lz: -0.35, Rz: -0.24,
      Rp: 48, hipsZ: 0.12, hipsY: -0.08 }],
    [1, { ...HOME, ...ARMS_HOME, rc: 24, ru: 12, backLean: 0, Rz: 0, Rw: 9, Lz: -0.02, Rp: 0, Rt: 0, rt: 0 }],
  ]),
  catch: K([
    [0, { ...HOME }],
    [0.32, { hipsY: -0.08, backNod: 6, headNod: -10, rx: -0.20, ry: 0.06, rz: 0.84, re: 26, rc: 8, ru: 0, rf: -42, rt: 26, lx: -0.20, ly: 0.06, lz: 0.84, le: 26, lc: 8, lu: 0, lf: -42, lt: 26 }],
    [0.46, { rc: 40, lc: 40, ru: 26, lu: 26 }],
    [0.66, { hipsY: -0.13, backNod: 18, headNod: 14, rx: -0.24, ry: -0.42, rz: 0.46, re: 22, rf: -6, lx: -0.24, ly: -0.42, lz: 0.46, le: 22, lf: -6 }],
    [1, { ...HOME, ...ARMS_HOME, rc: 24, lc: 24, ru: 12, lu: 12, rf: 6, lf: 6, rt: 0, lt: 0 }],
  ]),
  kick: K([
    [0, { ...HOME, ...ARMS_HOME, ...FEET_HOME }],
    [0.30, { hipsZ: 0.04, hipsY: -0.06, hipsTurn: 22, backTurn: -26, backNod: 8, headNod: 8, Rz: -0.42, Ry: 0.30, Rp: 62, Rt: 10, Lz: 0.10, rx: 0.10, ry: -0.70,
      rz: 0.52, lx: 0.55, ly: -0.55, lz: -0.30 }],
    [0.48, { hipsZ: 0.10, hipsY: -0.07, hipsTurn: -10, backTurn: 12, backNod: 14, Rz: 0.34, Ry: 0.07, Rp: 28, Rt: 0 }],
    [0.62, { hipsZ: 0.08, hipsY: -0.04, hipsTurn: -26, hipsNod: -14, backTurn: 28, backNod: 14, headNod: 4, Rz: 0.76, Ry: 0.50, Rp: -8, rx: 0.42, ry: -0.60, rz: -0.36,
      lx: 0.24, ly: -0.42, lz: 0.62, Lp: 14, Lt: 10 }],
    [1, { ...HOME, ...ARMS_HOME, ...FEET_HOME }],
  ]),
  hit: K([ // the chest is thrown back, the head whips after it, the arms fly out and a foot goes back to catch the weight
    [0, { ...HOME, ...ARMS_HOME, ...FEET_HOME, backLean: 0, headLean: 0, lids: 0, rc: 24, lc: 24 }],
    [0.13, { hipsZ: -0.13, hipsY: -0.05, hipsNod: -10, backNod: -24, backTurn: 30, backLean: 10, headNod: 34, headTurn: -14, lids: 36, rx: 0.62, ry: 0.10, rz: 0.34,
      re: 24, rc: 4, lx: 0.66, ly: 0.22, lz: 0.40, le: 26, lc: 4, Rz: 0.06, Rp: -14, Lz: -0.18, Ly: 0.14, Lp: 34 }],
    [0.30, { hipsZ: -0.22, hipsY: -0.09, hipsNod: -9, backNod: -26, backTurn: 24, headNod: -26, headTurn: 12, lids: 36, rx: 0.68, ry: 0.16, rz: 0.12, lx: 0.70, ly: 0.28,
      lz: 0.10, Rp: -16, Lz: -0.48, Ly: 0, Lp: 10 }],
    [0.42, { hipsZ: -0.24, hipsY: -0.13, hipsNod: -7, backNod: -22, headNod: -18, rx: 0.64, ry: 0.06, rz: 0.10, lx: 0.66, ly: 0.14, lz: 0.12, Rp: -6 }],
    [0.66, { hipsZ: -0.16, hipsY: -0.12, hipsNod: 6, backNod: 20, backTurn: 4, headNod: 10, headTurn: 0, lids: 6, rx: 0.30, ry: -0.66, rz: 0.36, lx: 0.30, ly: -0.62,
      lz: 0.40, Rp: 0, Lz: -0.42, Lp: 6 }],
    [0.84, { hipsZ: -0.05, hipsY: -0.05, Lz: -0.20, Ly: 0.06, Lp: 16 }],
    [1, { ...HOME, ...ARMS_HOME, backLean: 0, headLean: 0, lids: 0, rc: 24, lc: 24, Ly: 0, Lz: -0.02, Lp: 0, Rz: 0 }],
  ]),
  fall: K([ // knocked backwards; the last pose lies on the ground
    [0, { ...HOME, ...ARMS_HOME, ...FEET_HOME, tilt: 0, rise: 0 }],
    [0.18, { hipsZ: -0.10, hipsY: -0.10, hipsNod: -12, backNod: -16, headNod: 24, rx: 0.5, ry: -0.1, rz: 0.55, lx: 0.55, ly: -0.05, lz: 0.5, tilt: -6 }],
    [0.42, { hipsY: -0.32, hipsZ: -0.24, hipsNod: 6, backNod: 16, headNod: 26, tilt: -34, rx: 0.65, ry: 0.0, rz: 0.10, lx: 0.65, ly: -0.05, lz: 0.10, Rz: 0.12, Lz: 0.02,
      Rp: -18, Lp: -10, rise: 0.0 }],
    [0.62, { tilt: -78, hipsY: -0.20, hipsNod: 4, backNod: 10, headNod: 20, rise: 0.12, Rz: 0.24, Lz: 0.10, Ry: 0.04 }],
    [0.72, { tilt: -88, hipsY: -0.05, hipsZ: 0.0, hipsNod: 0, backNod: 0, headNod: 4, headTurn: 12, rise: 0.135, rx: 0.66, ry: -0.36, rz: -0.12, lx: 0.52, ly: 0.42,
      lz: -0.10, Rz: 0.22, Ry: 0.10, Lz: 0.02, Rp: -10, Lp: 24, Rw: 26, Lw: 34 }],
    [0.82, { rise: 0.15, headNod: -2 }],
    [1, { tilt: -90, rise: 0.135, headNod: 0, headTurn: 26, hipsY: -0.03, Rz: 0.14, Ry: 0.09, rc: 20, lc: 14, Rx: 0.10, Lx: 0.12, Rk: 26, Lk: 14 }],
  ]),
  reload: K([
    [0, { rp: 0, ro: 0, both: 1, lx: -0.1, ly: -0.4, lz: 0.5, headNod: 1 }],
    [0.14, { rx: -0.10, ry: -0.42, rz: 0.46, rp: -16, rw: -26, ro: 26, headNod: 20, headTurn: -8, both: 1 }],
    [0.24, { both: 0, lx: 0.02, ly: -0.86, lz: 0.26, lc: 40 }],
    [0.42, { lx: 0.06, ly: -0.93, lz: 0.10, lc: 60 }],
    [0.60, { lx: -0.24, ly: -0.60, lz: 0.50, both: 0.0, rp: -18, ro: 28 }],
    [0.70, { lx: -0.26, ly: -0.50, lz: 0.52, both: 0.25, rp: -22 }],
    [0.84, { both: 1, rp: -6, ro: 8, headNod: 8 }],
    [1, { rp: 0, ro: 0, rw: 0, both: 1, headNod: 1, headTurn: 0 }],
  ]),
  wave: K([
    [0, { ...ARMS_HOME, rf: 6, rc: 24 }], [0.18, { rx: 0.30, ry: 0.52, rz: 0.30, re: 60, rc: 4, ru: 0, rf: -8, rt: 60, headLean: -4 }],
    [0.32, { rx: 0.46 }], [0.45, { rx: 0.16 }], [0.58, { rx: 0.46 }], [0.71, { rx: 0.16 }], [0.82, { rx: 0.32, ry: 0.5 }],
    [1, { ...ARMS_HOME, rf: 6, rc: 24, ru: 12, rt: 0, headLean: 0 }],
  ]),
  cheer: K([
    [0, { ...HOME, ...ARMS_HOME, Rp: 0, Lp: 0 }],
    [0.16, { hipsY: -0.14, backNod: 18, rx: 0.1, ry: -0.6, rz: 0.4, lx: 0.1, ly: -0.6, lz: 0.4 }],
    [0.32, { hipsY: 0.06, backNod: -10, headNod: -14, rx: 0.32, ry: 0.88, rz: 0.12, lx: 0.32, ly: 0.88, lz: 0.12, re: 40, le: 40, rc: 70, lc: 70, ru: 45, lu: 45, Rp: 26,
      Lp: 26, Rt: 24, Lt: 24, Ry: 0.02, Ly: 0.02 }],
    [0.48, { hipsY: -0.06, Rp: 0, Lp: 0, Rt: 0, Lt: 0, ry: 0.70, ly: 0.70, Ry: 0, Ly: 0 }], [0.62, { hipsY: 0.04, ry: 0.90, ly: 0.90, Rp: 20, Lp: 20 }],
    [0.78, { hipsY: -0.05, ry: 0.72, ly: 0.72, Rp: 0, Lp: 0 }],
    [1, { ...HOME, ...ARMS_HOME, rc: 24, lc: 24, ru: 12, lu: 12 }],
  ]),
};
const CROUCH = set({ hipsY: -0.42, hipsZ: -0.08, hipsNod: 20, backNod: 22, headNod: -26, Rz: -0.24, Rp: 44, Rt: 40, Rx: 0.05, Lz: 0.20, Lx: 0.05, Rk: 10, Lk: 6 });
const CROUCH_ARMS = set({ rx: 0.02, ry: -0.62, rz: 0.56, re: 18, lx: -0.04, ly: -0.56, lz: 0.60, le: 18 });
const CREEP_ARMS = set({ rx: 0.02, ry: -0.52, rz: 0.50, re: 26, rf: -18, rc: 14, lx: 0.02, ly: -0.42, lz: 0.62, le: 26, lf: -24, lc: 10 });
const REACH_ARMS = set({ rx: 0.0, ry: -0.10, rz: 0.90, re: 10, rf: 34, rc: 22, ru: 12, lx: 0.04, ly: -0.34, lz: 0.78, le: 14, lf: 46, lc: 30, lu: 20 });
const SIT = set({ hipsY: -0.46, hipsZ: -0.10, hipsNod: -4, backNod: 6, headNod: -2, Rz: 0.40, Lz: 0.40, Rx: 0.03, Lx: 0.03, rx: 0.0, ry: -0.62, rz: 0.60, lx: 0.0,
  ly: -0.62, lz: 0.60, re: 10, le: 10, rf: 0, lf: 0, rc: 16, lc: 16 });

/**
 * Every movement: `long` in seconds, `once` when it ends rather than going round, `arms` when it leaves the legs to
 * whatever goes on below, `speed` in metres a second for legs 0.85 m long.
 */
export const PERSON_MOVES = {
  idle: { long: 10.13, play(c, rig, t, o) {
    stand(c, rig, o.aim); breathe(c, t, 1);
    // The weight goes from one leg to the other, and the head looks about; both rest in between.
    const free = 1 - o.aim; const w = clamp(sin(t * 0.62) * 1.9, -1, 1) * free; const look = clamp(sin(t * 0.47 + 0.9) * 2.4, -1, 1) * free;
    c[C.hipsX] += w * 0.022; c[C.hipsLean] += w * 3.2; c[C.backLean] -= w * 5; c[C.headLean] += w * 2.4; c[C.hipsY] -= (1 - w * w) * 0.004;
    c[C.headTurn] += look * 15; c[C.backTurn] += look * 4; c[C.eyesTurn] += look * 5; c[C.headNod] -= look * look * 3;
    c[C.rx] += w * 0.010; c[C.lx] += w * 0.010; c[C.rz] += sin(t * 0.8) * 0.012 * free; c[C.lz] += sin(t * 0.8 + 1.4) * 0.012 * free;
  } },
  walk: { speed: 1.4, rate: stepsAt(1), play(c, rig, t, o) { go(c, rig, o.phase, o.speed, o); } },
  run: { speed: 4.6, rate: stepsAt(1), play(c, rig, t, o) { go(c, rig, o.phase, o.speed, o); } },
  creep: { speed: 0.8, rate: stepsAt(STEALTH),
    play(c, rig, t, o) { go(c, rig, o.phase, o.speed, o, 0.10, 1); if (rig.holds.right === 'none' && rig.holds.left === 'none') lay(c, CREEP_ARMS, 1 - o.aim);
    c[C.backNod] += 20; c[C.headNod] -= 22; c[C.hipsNod] += 8; c[C.headTurn] += sin(t * 1.1) * 16; } },
  shamble: { speed: 0.62, rate: stepsAt(1), play(c, rig, t, o) { // the walk of the dead: one leg drags, the arms reach out, the head hangs
    go(c, rig, o.phase, o.speed, o); const a = o.phase * 2 * PI;
    if (rig.holds.right === 'none' && rig.holds.left === 'none') lay(c, REACH_ARMS, 1);
    c[C.hipsLean] += 4 + sin(a) * 5; c[C.backLean] += 7 - sin(a) * 9; c[C.headLean] += 15 + sin(a + 0.8) * 7; c[C.headNod] += 9; c[C.backNod] += 11; c[C.hipsY] -= 0.035; c[C.hipsX] += sin(a) * 0.022;
    c[C.Lw] += 24; c[C.ry] += sin(a + 0.6) * 0.05; c[C.ly] += sin(a + 2.2) * 0.07; c[C.backTurn] += sin(a) * 7;
  } },
  crouch: { long: 3.7, play(c, rig, t, o) { stand(c, rig, o.aim); lay(c, CROUCH, 1);
    if (rig.holds.right === 'none' && rig.holds.left === 'none') lay(c, CROUCH_ARMS, 1 - o.aim); breathe(c, t, 0.7); } },
  sit: { long: 10.13, play(c, rig, t, o) { stand(c, rig, o.aim); lay(c, SIT, 1); breathe(c, t, 0.6); c[C.hipsX] = 0; } },
  search: { long: 6.2, play(c, rig, t, o) {
    stand(c, rig, o.aim); breathe(c, t, 0.8);
    const a = (t / 6.2) * 2 * PI; const w = sin(a) + 0.32 * sin(a * 3);
    c[C.headTurn] += w * 48; c[C.backTurn] += sin(a - 0.35) * 24; c[C.hipsTurn] += sin(a - 0.6) * 9; c[C.eyesTurn] += cos(a) * 16; c[C.headNod] += 5 * cos(a * 2);
    c[C.backNod] += 5; c[C.hipsY] -= 0.03;
  } },
  aim: { long: 10.13, play(c, rig, t) { stand(c, rig, 1); breathe(c, t, 0.35); c[C.headTurn] -= (sin(t * 0.41) + sin(t * 0.97 + 1)) * 1.12; } },
  shoot: { long: 0.30, once: true, arms: true, play(c, rig, t) {
    stand(c, rig, 1);
    const k = t / 0.30; const kick = k < 0.12 ? k / 0.12 : (1 - (k - 0.12) / 0.88) ** 2;
    if (rig.holds.left === 'bow') { c[C.rz] -= 0.16 * kick; c[C.rx] += 0.12 * kick; c[C.rc] -= 55 * kick; return; }
    const strong = rig.holds.right === 'pistol' ? 1.5 : 1;
    c[C.rz] -= 0.075 * kick; c[C.ry] += 0.018 * kick * strong; c[C.rp] -= 6 * kick * strong; c[C.backNod] -= 3 * kick; c[C.headNod] -= 1.5 * kick;
  } },
  reload: { long: 1.9, once: true, arms: true, play(c, rig, t) { stand(c, rig, 1); playKeys(KEYS.reload, t / 1.9, c, soft(0, 0.12, t / 1.9) * soft(1, 0.9, t / 1.9)); } },
  swing: { long: 0.85, once: true, play(c, rig, t) { stand(c, rig, 0); const hold = rig.holds.right;
    const lines = hold === 'heavy' ? KEYS.smash : hold === 'bat' ? KEYS.drive : KEYS.swing; ends(c, lines, t / 0.85, hold === 'bat' ? 0 : 0.12); } },
  throw: { long: 0.95, once: true, play(c, rig, t) { stand(c, rig, 0); ends(c, KEYS.throw, t / 0.95, 0.12); } },
  catch: { long: 0.9, once: true, play(c, rig, t) { stand(c, rig, 0); ends(c, KEYS.catch, t / 0.9, 0.1); } },
  kick: { long: 0.85, once: true, play(c, rig, t) { stand(c, rig, 0); ends(c, KEYS.kick, t / 0.85, 0.1); } },
  // It ends with the front leg out for the ground and stays so until a landing is played; the game lifts the body itself.
  jump: {
    long: 0.8, once: true, stays: true, lifts: 0.2,
    play(c, rig, t) { stand(c, rig, 0); keepArms(c, rig, KEYS.jump, t / 0.8, 0); c[C.capeNod] = -30 * soft(0.2, 0.6, t / 0.8); c[C.tailNod] = 18 * soft(0.3, 0.7, t / 0.8); },
  },
  /** For a runner: play it with the speed of the run as the feet touch down, then `run`; the steps go on through both. */
  land_run: { long: LAND_RUN, once: true, speed: 4.6, rate: stepsAt(1), play: landRunning },
  /** For a high drop: deep in the knees, and it ends standing. */
  land: { long: 0.5, once: true, play(c, rig, t) { stand(c, rig, 0); keepArms(c, rig, KEYS.land, t / 0.5, 0); } },
  /** For a runner: it rises straight into the stride, whose steps go on below it; play `run` when it is done. */
  slide: { long: 0.8, once: true, speed: 4.6, rate: stepsAt(1), low: { from: 0.3, to: 0.75 }, play(c, rig, t, o) {
    const up = soft(0.74, 1, t / 0.8);
    stand(c, rig, 0); keepArms(c, rig, KEYS.slide, t / 0.8, 0); if (up <= 0) return;
    sliding.set(c); go(c, rig, o.phase, o.speed, o);
    for (let i = 0; i < CONTROLS; i++) c[i] = mix(sliding[i], c[i], up);
  } },
  hit: { long: 0.7, once: true, play(c, rig, t) { stand(c, rig, 0); keepArms(c, rig, KEYS.hit, t / 0.7, 0); } },
  stumble: { long: 0.95, once: true, speed: 4.6, rate: stepsAt(1), play: stumble },
  fall: { long: 1.25, once: true, stays: true,
    play(c, rig, t) { stand(c, rig, 0); playKeys(KEYS.fall, t / 1.25, c, soft(0, 0.08, t / 1.25)); c[C.lids] = 38 * soft(0.7, 0.9, t / 1.25); c[C.capeNod] = 0;
    const free = soft(0.05, 0.3, t / 1.25); c[C.rk] *= 1 - free; c[C.lk] *= 1 - free; c[C.both] *= 1 - free; } },
  wave: { long: 1.8, once: true, arms: true, play(c, rig, t) { stand(c, rig, 0); ends(c, KEYS.wave, t / 1.8, 0.06); } },
  cheer: { long: 1.6, once: true, play(c, rig, t) { stand(c, rig, 0); keepArms(c, rig, KEYS.cheer, t / 1.6, 0.06); } },
};
/** Plays keys, sliding out of standing at the start and back into it at the end. */
function ends(c, lines, t, soften) { playKeys(lines, t, c, soften ? soft(0, soften, t) * soft(1, 1 - soften, t) : 1); }
const kept = new Float64Array(CONTROLS); const sliding = new Float64Array(CONTROLS);
/** The same, but hands that carry something go on carrying it. */
function keepArms(c, rig, lines, t, soften) {
  kept.set(c);
  ends(c, lines, t, soften);
  for (let i = 0; i < 2; i++) if (rig.holds[i ? 'left' : 'right'] !== 'none' || (i && kept[C.both] > 0)) for (let k = i ? C.lx : C.rx, n = 0; n < HAND.length; n++) c[k + n] = kept[k + n];
}
