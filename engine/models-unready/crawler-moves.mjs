// How creatures with many legs, with none, and without any shape move.
import { PI, RADIANS, clamp, cos, mix, sin } from '../core/maths.mjs';
import { fromAngles, makeKeys, multiply, playKeys, rotate } from '../core/models/rig.mjs';
import { soft } from '../core/models/space.mjs';

const m = (play, long, more = {}) => ({ play, long, once: false, stays: false, arms: false, speed: 0, ...more });
const names = (list) => Object.fromEntries(list.map((n, i) => [n, i]));
const v = new Float64Array(9);
const q = new Float64Array(12);
const wrap = (x) => x - Math.floor(x);

// ---- Many legs ----

const BUG = ['x', 'y', 'z', 'nod', 'turn', 'lean', 'headNod', 'headTurn', 'rearNod', 'arms', 'armsOut', 'pinch', 'tail', 'roll', 'rise', 'curl',
  ...Array.from({ length: 8 }, (_, i) => [`x${i}`, `y${i}`, `z${i}`]).flat()];
const A = names(BUG);
export function solveBug(pose, c) {
  const { turns: Q, places: P, rig } = pose; const { rest, bug: b } = rig; const { j } = b; const deg = RADIANS; const L = b.leg;
  fromAngles(q, 0, 0, 0, c[A.roll] * deg);
  rotate(P, 0, q, 0, rest[0] + c[A.x] * L, rest[1] + c[A.y] * L, rest[2] + c[A.z] * L); P[1] += c[A.rise] * L;
  fromAngles(q, 4, c[A.nod] * deg, c[A.turn] * deg, c[A.lean] * deg); multiply(Q, 0, q, 0, q, 4);
  pose.turn(j.head, c[A.headNod] * deg, c[A.headTurn] * deg, 0);
  if (j.rear !== undefined) pose.turn(j.rear, c[A.rearNod] * deg, 0, 0);
  for (let i = 0; i < b.legs.length; i++) {
    const { side, joints: [upper, lower, tip] } = b.legs[i]; const o = A.x0 + i * 3; const f = tip * 3; const curl = c[A.curl];
    pose.follow(upper);
    // A curled leg folds in over the belly.
    const x = mix(rest[f] + side * c[o] * L, side * 0.10 * L, curl); const y = mix(rest[f + 1] + c[o + 1] * L, -0.10 * L, curl); const z = mix(rest[f + 2] + c[o + 2] * L, rest[f + 2] * 0.35, curl);
    rotate(v, 0, q, 0, x, y, z); v[1] += c[A.rise] * L;
    const dx = rest[lower * 3] - rest[upper * 3]; const dz = rest[lower * 3 + 2] - rest[upper * 3 + 2];
    rotate(v, 3, Q, 0, dx * 0.25, L * mix(1, -0.2, curl) + (curl > 0.5 ? 0 : 0), dz * 0.25);
    if (curl > 0) { v[3] += dx * 3 * curl; }
    pose.reach(upper, lower, tip, v[0], v[1], v[2], v[3], v[4], v[5], 0, 1, 0);
    pose.follow(tip); for (let k = 0; k < 4; k++) Q[tip * 4 + k] = Q[lower * 4 + k];
  }
  for (let i = 0; i < b.arms.length; i++) { const s = i ? -1 : 1; const [arm, claw, pincer] = b.arms[i]; pose.turn(arm, -c[A.arms] * deg, s * c[A.armsOut] * deg, 0);
    pose.turn(claw, -c[A.arms] * 0.4 * deg, -s * c[A.armsOut] * 1.3 * deg, 0); pose.turn(pincer, 0, s * c[A.pinch] * deg, 0); }
  for (let i = 0; i < b.tail.length; i++) pose.turn(b.tail[i], c[A.tail] * deg * (i ? 1 : 0.6), 0, 0);
  pose.write();
}
function bugStand(c, t, k = 1) { c.fill(0); c[A.y] = sin(t * 2.1) * 0.012 * k; c[A.headTurn] = sin(t * 0.8) * 6 * k; c[A.pinch] = 6 + sin(t * 1.9) * 6 * k;
  c[A.arms] = sin(t * 1.2) * 4 * k; c[A.tail] = sin(t * 1.4) * 2.5 * k; c[A.rearNod] = sin(t * 2.1) * 1.5 * k; }
const bugStride = (b, speed) => Math.min(0.42 + (Math.abs(speed) / b.leg) * 0.10, 0.75) * b.leg;
const bugRate = ({ bug: b }, speed) => speed / bugStride(b, speed);
function bugGo(c, { bug: b }, t, { speed, phase: p }) {
  bugStand(c, t, 0.6); const rows = b.legs.length / 2; const down = 0.58; const stride = bugStride(b, speed); const S = (stride * down) / b.leg / 2;
  for (let i = 0; i < b.legs.length; i++) {
    const { row, side } = b.legs[i]; const u = wrap(p + ((row + (side > 0 ? 0 : 1)) % 2) * 0.5 + (row / rows) * 0.12); const o = A.x0 + i * 3;
    if (u < down) c[o + 2] = mix(S, -S, u / down);
    else { const w = (u - down) / (1 - down); const back = -(S * 2 / down) * (1 - down); const w2 = w * w; const w3 = w2 * w;
      c[o + 2] = (2 * w3 - 3 * w2 + 1) * -S + (w3 - 2 * w2 + w) * back + (3 * w2 - 2 * w3) * S + (w3 - w2) * back; c[o + 1] = 0.17 * sin(w * PI); }
  }
  c[A.y] += sin(p * 4 * PI) * 0.018; c[A.lean] = sin(p * 2 * PI) * 1.6; c[A.turn] = cos(p * 2 * PI) * 2;
}
const BITE = makeKeys(A, [[0, { z: 0, y: 0, nod: 0, y0: 0, y1: 0, z0: 0, z1: 0, arms: 0, armsOut: 0, pinch: 6, tail: 0, headNod: 0 }],
  [0.32, { z: -0.16, y: 0.10, nod: -24, y0: 0.55, y1: 0.55, z0: 0.12, z1: 0.12, arms: 34, armsOut: 26, pinch: 34, tail: -9, headNod: -8 }],
  [0.50, { z: 0.28, y: -0.06, nod: 9, y0: 0.05, y1: 0.05, z0: 0.36, z1: 0.36, arms: -6, armsOut: -10, pinch: 0, tail: 16, headNod: 12 }],
  [0.62, { z: 0.26, pinch: 0, tail: 15 }], [1, { z: 0, y: 0, nod: 0, y0: 0, y1: 0, z0: 0, z1: 0, arms: 0, armsOut: 0, pinch: 6, tail: 0, headNod: 0 }]]);
const LEAP = makeKeys(A, [[0, { rise: 0, y: 0, nod: 0 }], [0.25, { rise: 0, y: -0.22, nod: 4 }], [0.55, { rise: 0.75, y: 0.05, nod: -8 }],
  [0.82, { rise: 0, y: -0.20, nod: 6 }], [1, { rise: 0, y: 0, nod: 0 }]]);
export const BUG_MOVES = {
  idle: m((c, r, t) => bugStand(c, t), 6), walk: m(bugGo, 1, { speed: 0.7, rate: bugRate }), run: m(bugGo, 1, { speed: 2.2, rate: bugRate }),
  creep: m((c, r, t, o) => { bugGo(c, r, t, o); c[A.y] -= 0.10; }, 1, { speed: 0.35, rate: bugRate }),
  search: m((c, r, t) => { bugStand(c, t, 1.5); c[A.turn] += sin(t * 0.9) * 9; c[A.nod] += 5; c[A.y0] = 0.16 * Math.max(0, sin(t * 2.7)); c[A.y1] = 0.16 * Math.max(0, sin(t * 2.7 + 2)); }, 7),
  attack: m((c, r, t) => { bugStand(c, t, 0.2); playKeys(BITE, t / 0.7, c); }, 0.7, { once: true }), jump: m((c, r, t) => { bugStand(c, t, 0.2); playKeys(LEAP, t / 0.8, c); }, 0.8, { once: true }),
  hit: m((c, r, t) => { bugStand(c, t, 0.2); const k = clamp(t / 0.4, 0, 1); const e = k < 0.2 ? k / 0.2 : (1 - (k - 0.2) / 0.8) ** 2; c[A.z] -= 0.18 * e;
    c[A.y] -= 0.16 * e; c[A.turn] += 14 * e; c[A.nod] -= 8 * e; }, 0.4, { once: true }),
  fall: m((c, { bug: b }, t) => { bugStand(c, t, 0); const k = clamp(t / 1.1, 0, 1); const over = soft(0.1, 0.75, k); c[A.roll] = 180 * over;
    c[A.rise] = (b.stand * 0.62 / b.leg) * (1 - cos(over * PI)) * 0.5 + sin(over * PI) * 0.55; c[A.curl] = soft(0.6, 1, k); c[A.y] = -over * 0; c[A.tail] = -6 * over; },
    1.1, { once: true, stays: true }),
};
export { BUG as BUG_NAMES };

// ---- Chains: on the ground a snake follows its own track; in the water the tail does the work ----

const CHAIN = ['wave', 'at', 'width', 'lift', 'headNod', 'headTurn', 'jaw', 'coil', 'roll', 'rise', 'pitch', 'surge', 'arch', 'squeeze'];
const N = names(CHAIN);
export function solveChain(pose, c) {
  const { turns: Q, places: P, rig } = pose; const { rest, chain: b } = rig; const L = b.size; const deg = RADIANS; const n = b.links;
  const place = (i, t) => { // where a link lies, before the head is raised
    const s = t * c[N.wave] * 2 * PI + c[N.at]; const calm = b.swims ? 0.12 + t * t * 1.05 : 0.35 + 0.65 * soft(0, 0.3, t) * soft(1.15, 0.85, t);
    let x = sin(s) * c[N.width] * calm; let z = (0.5 - t) * (b.swims ? 1 : 1 - c[N.width] * c[N.width] * 10 - c[N.squeeze] * 0.18) + c[N.squeeze] * 0.05 * sin(t * 4 * PI); let y = 0;
    y += c[N.arch] * Math.max(0, sin(t * 3 * PI - c[N.at])) * soft(0, 0.15, t) * soft(1, 0.85, t);
    if (c[N.coil] > 0) { const r = mix(0.07, 0.15, t); const a = -t * 11; const f = c[N.coil]; x = mix(x, cos(a) * r, f); z = mix(z, sin(a) * r, f); y += (1 - t) * 0.075 * f; }
    const up = c[N.lift] * soft(0.34, 0, t); y += up; z -= up * 0.22 * soft(0.3, 0, t) - 0; z += c[N.surge] * soft(0.5, 0, t);
    P[i * 3] = x * L; P[i * 3 + 1] = rest[i * 3 + 1] + y * L; P[i * 3 + 2] = z * L;
  };
  for (let i = 0; i < n; i++) place(i, i / (n - 1));
  // Every link looks along the line from the one behind to the one before it.
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 3; const e = Math.min(n - 1, i + 1) * 3;
    const x = P[a] - P[e]; const y = P[a + 1] - rest[a + 1] - P[e + 1] + rest[e + 1]; const z = P[a + 2] - P[e + 2]; const flat = Math.sqrt(x * x + z * z) || 1e-9;
    const l = Math.sqrt(flat * flat + y * y) || 1e-9;
    turnTowards(Q, i * 4, x / flat, z / flat, y / l, flat / l);
  }
  fromAngles(q, 0, c[N.headNod] * deg + (c[N.lift] > 0 ? Math.min(1, c[N.lift] * 6) * 0.9 : 0), c[N.headTurn] * deg, 0); multiply(Q, 0, Q, 0, q, 0);
  fromAngles(q, 4, c[N.pitch] * deg, 0, c[N.roll] * deg);
  for (let i = 0; i < n; i++) { rotate(v, 0, q, 4, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); P[i * 3] = v[0]; P[i * 3 + 1] = v[1] + c[N.rise] * L; P[i * 3 + 2] = v[2];
    multiply(Q, i * 4, q, 4, Q, i * 4); }
  pose.turn(b.jaw, c[N.jaw] * deg, 0, 0);
  pose.write();
}
/** The turn that looks along a heading (its sine and cosine) and upwards by an angle (its sine and cosine). */
function turnTowards(Q, o, sx, cz, sy, cy) {
  const hy = Math.sqrt(Math.max(0, (1 + cz) / 2)); const gy = (sx < 0 ? -1 : 1) * Math.sqrt(Math.max(0, (1 - cz) / 2)); const hx = Math.sqrt(Math.max(0, (1 + cy) / 2));
  const gx = -(sy < 0 ? -1 : 1) * Math.sqrt(Math.max(0, (1 - cy) / 2));
  Q[o] = hy * gx; Q[o + 1] = gy * hx; Q[o + 2] = -gy * gx; Q[o + 3] = hy * hx;
}
const chainStand = (c, { chain: b }, t) => { c.fill(0);
  if (b.swims) { c[N.wave] = 0.7; c[N.width] = 0.055; c[N.at] = -t * 3; c[N.rise] = 0.35 + sin(t * 1.2) * 0.02; } else if (b.lift) { c[N.wave] = 1.6; c[N.width] = 0.085;
  c[N.at] = 0.6 + sin(t * 0.7) * 0.10; c[N.lift] = 0.075 + sin(t * 1.3) * 0.006; c[N.headTurn] = sin(t * 0.8) * 16; } else { c[N.wave] = 1.1; c[N.width] = 0.05;
  c[N.at] = sin(t * 0.5) * 0.4; c[N.lift] = 0.05 + sin(t * 0.9) * 0.02; c[N.headTurn] = sin(t * 0.7) * 14; } };
/** Rounds a second: of the tail in the water, of a snake along its own track, of a crawler's hump. */
const chainRate = ({ chain: b }, speed) => { const f = speed / b.size; return b.swims ? (4 + f * 5) / (2 * PI) : b.lift ? f / SNAKE_ROUND : f / 0.34; };
const SNAKE_WAVES = 1.6; const SNAKE_ROUND = (1 - 0.0902) / SNAKE_WAVES;
function chainGo(c, rig, t, { speed, phase }) {
  const b = rig.chain; chainStand(c, rig, t); const f = speed / b.size;
  if (b.swims) { c[N.width] = 0.075 + Math.min(0.05, f * 0.015); c[N.at] = -phase * 2 * PI; c[N.headTurn] = -sin(c[N.at]) * 3; return; }
  if (b.lift) { c[N.lift] = 0.035; c[N.width] = 0.095; c[N.at] = -phase * 2 * PI; c[N.headTurn] = -cos(c[N.at]) * 24; return; }
  const p = phase; c[N.lift] = 0.0; c[N.width] = 0.025; c[N.arch] = 0.055; c[N.at] = -p * 2 * PI; c[N.squeeze] = 0.35 + 0.35 * sin(p * 2 * PI);
}
const STRIKE = makeKeys(N, [[0, { lift: 0.075, surge: 0, jaw: 0, headNod: 0 }], [0.36, { lift: 0.19, surge: -0.10, jaw: 8, headNod: 6 }],
  [0.50, { lift: 0.10, surge: 0.25, jaw: 58, headNod: -12 }], [0.60, { jaw: 4, surge: 0.24 }], [1, { lift: 0.075, surge: 0, jaw: 0, headNod: 0 }]]);
const SNAP = makeKeys(N, [[0, { surge: 0, jaw: 0, pitch: 0 }], [0.3, { surge: -0.06, jaw: 20, pitch: -8 }], [0.5, { surge: 0.16, jaw: 30, pitch: 6 }], [0.6, { jaw: 0 }],
  [1, { surge: 0, jaw: 0, pitch: 0 }]]);
export const CHAIN_MOVES = {
  idle: m(chainStand, 9), walk: m(chainGo, 1, { speed: 0.4, rate: chainRate }), run: m(chainGo, 1, { speed: 1.4, rate: chainRate }), creep: m(chainGo, 1, { speed: 0.2, rate: chainRate }),
  rest: m((c, r, t) => { chainStand(c, r, t); if (!r.chain.swims) { c[N.coil] = 1; c[N.lift] = r.chain.lift ? 0.11 : 0.05; } }, 9),
  search: m((c, r, t) => { chainStand(c, r, t); c[N.headTurn] *= 2; c[N.lift] *= 1.5; }, 9),
  attack: m((c, r, t) => { chainStand(c, r, t); playKeys(r.chain.swims ? SNAP : STRIKE, t / 0.7, c); }, 0.7, { once: true }),
  hit: m((c, r, t) => { chainStand(c, r, t); const k = clamp(t / 0.4, 0, 1); const e = k < 0.2 ? k / 0.2 : (1 - (k - 0.2) / 0.8) ** 2; c[N.surge] -= 0.08 * e;
    c[N.headTurn] += 30 * e; c[N.width] += 0.03 * e; }, 0.4, { once: true }),
  fall: m((c, r, t) => { chainStand(c, r, 0); const k = soft(0, 1, t / 1.2); c[N.roll] = 172 * k; c[N.lift] *= 1 - k; c[N.headTurn] = 0; c[N.jaw] = 18 * k;
    if (r.chain.swims) c[N.rise] += 0.10 * k; else c[N.rise] = 0.076 * k + 0.05 * sin(k * PI); }, 1.2, { once: true, stays: true }),
};
export { CHAIN as CHAIN_NAMES };

// ---- Soft things: a top, a middle and a ring of sides that are pulled about ----

const SOFT = ['x', 'y', 'z', 'top', 'topX', 'topZ', 'sides', 'wave', 'at', 'nod', 'turn', 'lean', 'flat'];
const G = names(SOFT);
export function solveSoft(pose, c) {
  const { turns: Q, places: P, rig } = pose; const { rest, soft: b } = rig; const L = b.size; const deg = RADIANS;
  fromAngles(Q, 0, c[G.nod] * deg, c[G.turn] * deg, c[G.lean] * deg); const down = 1 - c[G.flat];
  P[0] = c[G.x] * L; P[1] = rest[1] * down + c[G.y] * L; P[2] = c[G.z] * L;
  pose.turn(1, c[G.nod] * 0.6 * deg, 0, c[G.lean] * 0.6 * deg); P[3] += c[G.topX] * L; P[4] += c[G.top] * L - rest[4] * c[G.flat] * 0.9; P[5] += c[G.topZ] * L;
  for (let i = 0; i < b.ring; i++) {
    const j = i + 2; pose.turn(j, 0, 0, 0); const s = 1 + c[G.sides] + c[G.wave] * sin(c[G.at] + i * 2.1);
    P[j * 3] = P[0] + (P[j * 3] - P[0]) * s; P[j * 3 + 2] = P[2] + (P[j * 3 + 2] - P[2]) * s + (b.ghost ? c[G.topZ] * -1.2 * L : 0);
    P[j * 3 + 1] = rest[j * 3 + 1] * (b.ghost ? 1 : down) + c[G.y] * L + (b.ghost ? c[G.wave] * 0.4 * cos(c[G.at] + i * 2.1) * L : 0);
  }
  pose.write();
}
const softStand = (c, { soft: b }, t) => { c.fill(0);
  if (b.ghost) { c[G.y] = 0.10 + sin(t * 1.5) * 0.03; c[G.wave] = 0.08; c[G.at] = t * 2.4; c[G.lean] = sin(t * 0.9) * 3; c[G.turn] = sin(t * 0.6) * 5;
  } else { const s = sin(t * 2.6); c[G.top] = s * 0.025; c[G.sides] = -s * 0.045; c[G.wave] = 0.015; c[G.at] = t * 2; c[G.turn] = sin(t * 0.7) * 5; } };
const softRate = ({ soft: b }, speed) => 0.9 + (speed / b.size) * 0.35;
function softGo(c, rig, t, { speed, phase: p }) {
  const b = rig.soft; softStand(c, rig, t); const f = speed / b.size;
  if (b.ghost) { c[G.nod] = clamp(f * 9, 0, 22); c[G.topZ] = clamp(f * 0.05, 0, 0.12); c[G.wave] = 0.10; c[G.at] = t * 5; return; }
  // It hops: gathers, leaps, spreads as it lands
  const air = p > 0.3 && p < 0.75 ? sin(((p - 0.3) / 0.45) * PI) : 0; const squash = p < 0.3 ? sin((p / 0.3) * PI) : p > 0.75 ? sin(((p - 0.75) / 0.25) * PI) * 1.1 : 0;
  c[G.y] = air * 0.24; c[G.top] = air * 0.10 - squash * 0.15; c[G.sides] = squash * 0.20 - air * 0.13; c[G.topZ] = air * 0.05; c[G.wave] = 0;
}
const LUNGE = makeKeys(G, [[0, { z: 0, top: 0, sides: 0, topZ: 0, y: 0 }], [0.35, { z: -0.10, top: -0.17, sides: 0.20, topZ: -0.08, y: 0 }],
  [0.55, { z: 0.35, top: 0.14, sides: -0.13, topZ: 0.16, y: 0.13 }], [0.75, { z: 0.26, top: -0.08, sides: 0.12, topZ: 0.03, y: 0 }], [1, { z: 0, top: 0, sides: 0, topZ: 0, y: 0 }]]);
export const SOFT_MOVES = {
  idle: m(softStand, 9), walk: m(softGo, 1, { speed: 0.8, rate: softRate }), run: m(softGo, 1, { speed: 2.2, rate: softRate }),
  creep: m(softGo, 1, { speed: 0.4, rate: softRate }), search: m((c, r, t) => { softStand(c, r, t); c[G.turn] = sin(t * 1.1) * 40; }, 6),
  attack: m((c, r, t) => { softStand(c, r, t); const y = c[G.y]; playKeys(LUNGE, t / 0.8, c); c[G.y] += y; }, 0.8, { once: true }),
  jump: m((c, r, t) => { c.fill(0); const p = clamp(t / 0.9, 0, 1); const air = p > 0.25 && p < 0.8 ? sin(((p - 0.25) / 0.55) * PI) : 0;
    const s = p < 0.25 ? sin(p * 4 * PI) : p > 0.8 ? sin((p - 0.8) * 5 * PI) : 0; c[G.y] = air * 0.9 + (r.soft.ghost ? 0.1 : 0); c[G.top] = air * 0.06 - s * 0.16;
    c[G.sides] = s * 0.2 - air * 0.12; }, 0.9, { once: true }),
  hit: m((c, r, t) => { softStand(c, r, t); const k = clamp(t / 0.5, 0, 1); const e = sin(k * 4 * PI) * (1 - k); c[G.top] -= 0.10 * e; c[G.sides] += 0.13 * e;
    c[G.z] -= 0.10 * sin(k * PI); }, 0.5, { once: true }),
  fall: m((c, r, t) => { softStand(c, r, 0); const k = soft(0, 1, t / 1);
    if (r.soft.ghost) { c[G.y] = 0.1 - 0.12 * k; c[G.flat] = 0.72 * k; c[G.sides] = 0.35 * k; } else { c[G.flat] = 0.80 * k; c[G.sides] = 0.55 * k; } }, 1, { once: true, stays: true }),
};
export { SOFT as SOFT_NAMES };
