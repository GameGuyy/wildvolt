// Turns a pose into matrices for the joints. All turns are quaternions [x, y, z, w] kept in long arrays, so that
// working out a pose makes no new objects.
import { clamp, cos, sin } from '../src/maths.mjs';

const { sqrt, abs } = Math;
const V = new Float64Array(3);

/** The most joints one model may have; the shader sets aside room for them. */
export const MOST_JOINTS = 64;

/** Writes the turn a, then seen from there b: out = a * b. The three may share an array. */
export function multiply(out, o, a, i, b, j) {
  const ax = a[i]; const ay = a[i + 1]; const az = a[i + 2]; const aw = a[i + 3];
  const bx = b[j]; const by = b[j + 1]; const bz = b[j + 2]; const bw = b[j + 3];
  out[o] = aw * bx + ax * bw + ay * bz - az * by;
  out[o + 1] = aw * by + ay * bw + az * bx - ax * bz;
  out[o + 2] = aw * bz + az * bw + ax * by - ay * bx;
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** Turns the direction x, y, z and writes it to `out` at `o`. */
export function rotate(out, o, q, i, x, y, z) {
  const qx = q[i]; const qy = q[i + 1]; const qz = q[i + 2]; const w = q[i + 3];
  const tx = 2 * (qy * z - qz * y); const ty = 2 * (qz * x - qx * z); const tz = 2 * (qx * y - qy * x);
  out[o] = x + w * tx + qy * tz - qz * ty;
  out[o + 1] = y + w * ty + qz * tx - qx * tz;
  out[o + 2] = z + w * tz + qx * ty - qy * tx;
}
/** Turns about y, then x, then z, by angles in radians: nod down, turn right, lean left. */
export function fromAngles(out, o, x, y, z) {
  const sx = sin(x / 2); const cx = cos(x / 2); const sy = sin(y / 2); const cy = cos(y / 2); const sz = sin(z / 2); const cz = cos(z / 2);
  out[o] = cy * sx * cz + sy * cx * sz;
  out[o + 1] = sy * cx * cz - cy * sx * sz;
  out[o + 2] = cy * cx * sz - sy * sx * cz;
  out[o + 3] = cy * cx * cz + sy * sx * sz;
}
export function fromAxis(out, o, x, y, z, angle) {
  const s = sin(angle / 2);
  out[o] = x * s; out[o + 1] = y * s; out[o + 2] = z * s; out[o + 3] = cos(angle / 2);
}
/** Part of the way from a to b, by the shorter way round. */
export function between(out, o, a, i, b, j, t) {
  const same = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -t : t;
  const u = 1 - t;
  const x = a[i] * u + b[j] * same; const y = a[i + 1] * u + b[j + 1] * same; const z = a[i + 2] * u + b[j + 2] * same; const w = a[i + 3] * u + b[j + 3] * same;
  const l = sqrt(x * x + y * y + z * z + w * w) || 1;
  out[o] = x / l; out[o + 1] = y / l; out[o + 2] = z / l; out[o + 3] = w / l;
}

const Q = new Float64Array(12);
/** The turn that takes direction d to e, and, seen along it, side m to n. All four are places in `v`; m is square to d. */
function align(out, o, v, d, m, e, n) {
  const s = v[d] * v[e] + v[d + 1] * v[e + 1] + v[d + 2] * v[e + 2];
  let x; let y; let z; let w;
  if (s > -0.99999) {
    x = v[d + 1] * v[e + 2] - v[d + 2] * v[e + 1]; y = v[d + 2] * v[e] - v[d] * v[e + 2]; z = v[d] * v[e + 1] - v[d + 1] * v[e]; w = 1 + s;
  } else { x = v[m]; y = v[m + 1]; z = v[m + 2]; w = 0; }
  let l = sqrt(x * x + y * y + z * z + w * w);
  Q[0] = x / l; Q[1] = y / l; Q[2] = z / l; Q[3] = w / l;
  rotate(V, 0, Q, 0, v[m], v[m + 1], v[m + 2]);
  const c = V[0] * v[n] + V[1] * v[n + 1] + V[2] * v[n + 2];
  if (c > -0.99999) {
    x = V[1] * v[n + 2] - V[2] * v[n + 1]; y = V[2] * v[n] - V[0] * v[n + 2]; z = V[0] * v[n + 1] - V[1] * v[n]; w = 1 + c;
  } else { x = v[e]; y = v[e + 1]; z = v[e + 2]; w = 0; }
  l = sqrt(x * x + y * y + z * z + w * w);
  Q[4] = x / l; Q[5] = y / l; Q[6] = z / l; Q[7] = w / l;
  multiply(out, o, Q, 4, Q, 0);
}

const S = new Float64Array(36);
const norm = (i) => { const l = sqrt(S[i] * S[i] + S[i + 1] * S[i + 1] + S[i + 2] * S[i + 2]) || 1; S[i] /= l; S[i + 1] /= l; S[i + 2] /= l; return l; };
const crossTo = (o, a, b) => { const x = S[a + 1] * S[b + 2] - S[a + 2] * S[b + 1]; const y = S[a + 2] * S[b] - S[a] * S[b + 2];
  const z = S[a] * S[b + 1] - S[a + 1] * S[b]; S[o] = x; S[o + 1] = y; S[o + 2] = z; };

export class Rig {
  /** `joints` is [{ name, parent, at }], parents before children; `points` names places that ride on a joint. */
  constructor(kind, joints, points = {}) {
    this.kind = kind;
    this.names = joints.map((j) => j.name);
    this.count = joints.length;
    this.parents = Int16Array.from(joints, (j) => j.parent);
    this.rest = Float32Array.from(joints.flatMap((j) => j.at));
    this.points = points;
  }

  index(name) { return this.names.indexOf(name); }
}

/** A pose of one rig: where every joint is and how it is turned, and the matrices that bend the mesh. */
export class Pose {
  constructor(rig) {
    this.rig = rig;
    this.turns = new Float64Array(rig.count * 4);
    this.places = new Float64Array(rig.count * 3);
    /** Three rows of four numbers for each joint, as the shader wants them. */
    this.joints = new Float32Array(rig.count * 12);
    for (let j = 0; j < rig.count; j++) { this.turns[j * 4 + 3] = 1; for (let k = 0; k < 3; k++) this.places[j * 3 + k] = rig.rest[j * 3 + k]; }
    this.write();
  }

  /** Puts a joint where its parent carries it. */
  follow(j) {
    const { rest, parents } = this.rig;
    const p = parents[j];
    rotate(this.places, j * 3, this.turns, p * 4, rest[j * 3] - rest[p * 3], rest[j * 3 + 1] - rest[p * 3 + 1], rest[j * 3 + 2] - rest[p * 3 + 2]);
    for (let k = 0; k < 3; k++) this.places[j * 3 + k] += this.places[p * 3 + k];
  }

  /** Follows its parent and turns against it, by angles in radians. */
  turn(j, x, y, z) {
    this.follow(j);
    fromAngles(Q, 8, x, y, z);
    multiply(this.turns, j * 4, this.turns, this.rig.parents[j] * 4, Q, 8);
  }

  turnAbout(j, x, y, z, angle) {
    this.follow(j);
    fromAxis(Q, 8, x, y, z, angle);
    multiply(this.turns, j * 4, this.turns, this.rig.parents[j] * 4, Q, 8);
  }

  /** Turns the first joint, which has no parent, where it stands. */
  turnRoot(x, y, z) { fromAngles(this.turns, 0, x, y, z); }

  /** Moves a joint along its parent's directions. */
  shift(j, x, y, z) { rotate(V, 0, this.turns, this.rig.parents[j] * 4, x, y, z); for (let k = 0; k < 3; k++) this.places[j * 3 + k] += V[k]; }

  /** Halfway between two joints, at the place of the second. */
  halfway(j, a, b, t = 0.5) {
    between(this.turns, j * 4, this.turns, a * 4, this.turns, b * 4, t);
    for (let k = 0; k < 3; k++) this.places[j * 3 + k] = this.places[b * 3 + k];
  }

  /**
   * Bends two bones so that `end` reaches x, y, z. The middle joint always points towards px, py, pz, so it can only
   * bend one way. `ax, ay, az` is where it points at rest. Gives how much too far the goal was, as a share.
   */
  reach(upper, lower, end, x, y, z, px, py, pz, ax, ay, az) {
    const { rest } = this.rig;
    const P = this.places;
    for (let k = 0; k < 3; k++) {
      S[k] = rest[lower * 3 + k] - rest[upper * 3 + k]; // 0: upper bone at rest
      S[3 + k] = rest[end * 3 + k] - rest[lower * 3 + k]; // 3: lower bone at rest
    }
    const a = norm(0); const b = norm(3);
    S[6] = x - P[upper * 3]; S[7] = y - P[upper * 3 + 1]; S[8] = z - P[upper * 3 + 2]; // 6: towards the goal
    const wanted = norm(6);
    const most = (a + b) * 0.9995; const least = abs(a - b) + (a + b) * 0.06;
    const far = clamp(wanted, least, most);
    // 9: the part of the pole that is square to the way there
    const along = S[6] * px + S[7] * py + S[8] * pz;
    S[9] = px - S[6] * along; S[10] = py - S[7] * along; S[11] = pz - S[8] * along;
    if (norm(9) < 1e-6) { S[9] = S[7]; S[10] = -S[6]; S[11] = 0; if (norm(9) < 1e-6) S[9] = 1; }
    const onto = clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1);
    const off = sqrt(1 - onto * onto);
    for (let k = 0; k < 3; k++) S[12 + k] = S[6 + k] * onto + S[9 + k] * off; // 12: the upper bone now
    for (let k = 0; k < 3; k++) S[15 + k] = S[6 + k] * far - S[12 + k] * a; // 15: the lower bone now
    norm(15);
    crossTo(18, 6, 9); norm(18); // 18: the hinge now
    S[21] = ax; S[22] = ay; S[23] = az;
    crossTo(24, 0, 21); norm(24); crossTo(27, 3, 21); norm(27); // the hinge at rest, for each bone
    align(this.turns, upper * 4, S, 0, 24, 12, 18);
    align(this.turns, lower * 4, S, 3, 27, 15, 18);
    this.follow(lower);
    return wanted / most;
  }

  /** Fills `joints` from the turns and places, from joint `first` on. */
  write(first = 0) {
    const { turns: q, places: p, joints: m, rig: { rest, count } } = this;
    for (let j = first; j < count; j++) {
      const i = j * 4; const o = j * 12; const r = j * 3;
      const x = q[i]; const y = q[i + 1]; const z = q[i + 2]; const w = q[i + 3];
      m[o] = 1 - 2 * (y * y + z * z); m[o + 1] = 2 * (x * y - z * w); m[o + 2] = 2 * (x * z + y * w);
      m[o + 4] = 2 * (x * y + z * w); m[o + 5] = 1 - 2 * (x * x + z * z); m[o + 6] = 2 * (y * z - x * w);
      m[o + 8] = 2 * (x * z - y * w); m[o + 9] = 2 * (y * z + x * w); m[o + 10] = 1 - 2 * (x * x + y * y);
      for (let k = 0; k < 3; k++) m[o + k * 4 + 3] = p[r + k] - (m[o + k * 4] * rest[r] + m[o + k * 4 + 1] * rest[r + 1] + m[o + k * 4 + 2] * rest[r + 2]);
    }
  }

  /**
   * Where a named point is now. Writes twelve numbers: its x, y and z directions, then its place, in the model's own
   * space. Gives false for a name that this model does not have.
   */
  point(name, out) {
    if (!Object.hasOwn(this.rig.points, name)) return false;
    const point = this.rig.points[name];
    const { joints: m } = this;
    const o = point.joint * 12; const f = point.frame;
    for (let c = 0; c < 4; c++) for (let k = 0; k < 3; k++) {
      out[c * 3 + k] = m[o + k * 4] * f[c * 3] + m[o + k * 4 + 1] * f[c * 3 + 1] + m[o + k * 4 + 2] * f[c * 3 + 2] + (c === 3 ? m[o + k * 4 + 3] : 0);
    }
    return true;
  }
}

// ---- Movements written as a few poses with smooth lines between them ----

/**
 * Turns keys [[time from 0 to 1, { channel: value }]] into lines for `playKeys`. `channels` gives each name its place
 * among the controls. A name left out of a key glides past it.
 */
export function makeKeys(channels, keys) {
  const names = [...new Set(keys.flatMap(([, pose]) => Object.keys(pose)))];
  return names.map((name) => {
    if (!(name in channels)) throw new Error(`No control is called ${name}.`);
    const mine = keys.filter(([, pose]) => name in pose).map(([t, pose]) => [t, pose[name]]);
    const times = Float64Array.from(mine, ([t]) => t); const values = Float64Array.from(mine, ([, v]) => v);
    const slopes = Float64Array.from(mine, (_, i) => {
      if (i === 0 || i === mine.length - 1) return 0;
      const a = (values[i] - values[i - 1]) / (times[i] - times[i - 1]); const b = (values[i + 1] - values[i]) / (times[i + 1] - times[i]);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    });
    return { at: channels[name], times, values, slopes };
  });
}

/** Writes every line's value at time `t` into the controls, mixed in by `share`. */
export function playKeys(lines, t, controls, share = 1) {
  for (let n = 0; n < lines.length; n++) {
    const { at, times, values, slopes } = lines[n];
    const last = times.length - 1;
    let value;
    if (t <= times[0]) value = values[0];
    else if (t >= times[last]) value = values[last];
    else {
      let i = 0;
      while (t > times[i + 1]) i++;
      const w = times[i + 1] - times[i]; const u = (t - times[i]) / w;
      const u2 = u * u; const u3 = u2 * u;
      value = (2 * u3 - 3 * u2 + 1) * values[i] + (u3 - 2 * u2 + u) * w * slopes[i] + (3 * u2 - 2 * u3) * values[i + 1] + (u3 - u2) * w * slopes[i + 1];
    }
    controls[at] += (value - controls[at]) * share;
  }
}
