// The shape of a person under the clothes: measures, joints, and functions that give a point on the skin of the
// trunk, an arm or a leg. Clothes ask for the same points a little further out, so they always fit.
import { PI, clamp, cos, mix, sin } from '../../maths.mjs';
import { add, along, curve, hill, root, soft } from '../space.mjs';
import { shared } from '../mesh.mjs';

/** Shoulders, waist, hips, chest depth, belly, arms, legs: 1 is an average grown-up. */
const BUILDS = {
  slim: { shoulders: 0.94, waist: 0.88, hips: 0.93, chest: 0.9, belly: -0.006, arms: 0.84, legs: 0.88, neck: 0.9 },
  average: { shoulders: 1, waist: 1, hips: 1, chest: 1, belly: 0.004, arms: 1, legs: 1, neck: 1 },
  athletic: { shoulders: 1.07, waist: 0.95, hips: 0.98, chest: 1.08, belly: -0.004, arms: 1.12, legs: 1.08, neck: 1.08 },
  brawny: { shoulders: 1.22, waist: 1.12, hips: 1.05, chest: 1.26, belly: 0.004, arms: 1.42, legs: 1.24, neck: 1.35 },
  heavy: { shoulders: 1.08, waist: 1.42, hips: 1.2, chest: 1.18, belly: 0.085, arms: 1.24, legs: 1.24, neck: 1.22 },
};
const FIGURES = {
  neutral: { shoulders: 0.97, waist: 0.96, hips: 1.02, bust: 0.008, arms: 0.95, neck: 0.95, jaw: 0.96 },
  masculine: { shoulders: 1.04, waist: 1.02, hips: 0.98, bust: 0, arms: 1.05, neck: 1.08, jaw: 1.05 },
  feminine: { shoulders: 0.88, waist: 0.84, hips: 1.08, bust: 0.034, arms: 0.84, neck: 0.82, jaw: 0.9 },
};
const AGES = {
  child: { head: 0.266, limbs: 0.9, thick: 1.12, shoulders: 0.88, bust: 0, stoop: 0 },
  teen: { head: 0.258, limbs: 0.99, thick: 0.95, shoulders: 0.94, bust: 0.7, stoop: 0 },
  adult: { head: 0.274, limbs: 1, thick: 1, shoulders: 1, bust: 1, stoop: 0 },
  old: { head: 0.274, limbs: 0.98, thick: 0.95, shoulders: 0.95, bust: 0.8, stoop: 1 },
};

/**
 * How a person is drawn. `toon` is for games seen on a small screen: a large head, hands and feet that can be read from
 * behind at eight metres, and a short body. `natural` has the measures of real people.
 */
const STYLES = {
  toon: { head: 1.64, hands: 1.52, feet: 1.34, limbs: 0.90, neck: 1.2, shoulders: 0.97, across: 1.05 },
  natural: { head: 1, hands: 1, feet: 1, limbs: 1, neck: 1, shoulders: 1, across: 1 },
};
export const STYLE_WORDS = Object.keys(STYLES);

const NAMES = ['hips', 'belly', 'chest', 'neck', 'head', 'lids', 'eye_right', 'eye_left'];
const ARM = ['collar', 'shoulder', 'arm', 'elbow', 'forearm', 'hand', 'fingers', 'tips', 'thumb'];
const LEG = ['hip', 'thigh', 'knee', 'shin', 'foot', 'toes'];
const EXTRA = ['tail', 'cape']; // long hair, and what hangs from the back
export const JOINTS = [...NAMES, ...ARM.map((n) => `${n}_right`), ...ARM.map((n) => `${n}_left`), ...LEG.map((n) => `${n}_right`), ...LEG.map((n) => `${n}_left`), ...EXTRA];
export const J = Object.fromEntries(JOINTS.map((n, i) => [n, i]));
/** `shoulder`, `elbow`, `hip` and `knee` turn half as far as the joint beside them, which keeps bends round. */
const PARENTS = {
  hips: null, belly: 'hips', chest: 'belly', neck: 'chest', head: 'neck', lids: 'head', eye: 'head',
  collar: 'chest', shoulder: 'collar', arm: 'collar', elbow: 'arm', forearm: 'arm', hand: 'forearm', fingers: 'hand', tips: 'fingers', thumb: 'hand',
  hip: 'hips', thigh: 'hips', knee: 'thigh', shin: 'thigh', foot: 'shin', toes: 'foot', tail: 'head', cape: 'chest',
};

/** Heights for a person of 1.8 m: [half width, depth in front, depth behind, how far forward the middle is]. */
const TRUNK = [
  [0.80, [0.150, 0.090, 0.100, 0.000]],
  [0.87, [0.166, 0.100, 0.122, 0.000]],
  [0.94, [0.170, 0.104, 0.130, -0.002]],
  [1.01, [0.158, 0.104, 0.112, 0.002]],
  [1.08, [0.143, 0.100, 0.096, 0.006]],
  [1.15, [0.146, 0.104, 0.098, 0.006]],
  [1.23, [0.160, 0.116, 0.110, 0.000]],
  [1.31, [0.174, 0.126, 0.122, -0.006]],
  [1.38, [0.178, 0.122, 0.128, -0.012]],
  [1.43, [0.172, 0.100, 0.120, -0.018]],
  [1.465, [0.140, 0.076, 0.100, -0.022]],
  [1.495, [0.092, 0.060, 0.076, -0.022]],
  [1.52, [0.062, 0.054, 0.060, -0.018]],
  [1.56, [0.053, 0.053, 0.055, -0.010]],
  [1.62, [0.054, 0.054, 0.056, 0.000]],
];
/** Along the arm from the shoulder: [radius up and down, radius front and back, how far back the middle is]. */
const ARM_LINE = [
  [0.00, [0.054, 0.062, 0]], [0.05, [0.058, 0.061, 0]], [0.10, [0.058, 0.058, 0]], [0.17, [0.049, 0.053, -0.002]], [0.24, [0.042, 0.046, -0.002]],
  [0.29, [0.040, 0.041, 0]], [0.34, [0.044, 0.044, 0.002]], [0.40, [0.040, 0.038, 0.002]], [0.47, [0.031, 0.028, 0]], [0.535, [0.028, 0.022, 0]], [0.56, [0.029, 0.021, 0]],
];
/** Down the leg by height: [half width, depth in front, depth behind]. */
const LEG_LINE = [
  [0.06, [0.037, 0.040, 0.042]], [0.10, [0.036, 0.039, 0.042]], [0.16, [0.040, 0.040, 0.046]], [0.24, [0.049, 0.043, 0.058]], [0.32, [0.056, 0.046, 0.068]], [0.39, [0.055, 0.047, 0.064]],
  [0.45, [0.053, 0.052, 0.052]], [0.50, [0.055, 0.058, 0.050]], [0.56, [0.061, 0.062, 0.056]], [0.64, [0.071, 0.074, 0.068]], [0.73, [0.082, 0.086, 0.082]],
  [0.80, [0.090, 0.092, 0.096]], [0.88, [0.094, 0.094, 0.108]],
];

export function bodyOf(model) {
  const build = BUILDS[model.build]; const figure = FIGURES[model.figure]; const age = AGES[model.age]; const style = STYLES[model.style ?? 'toon'];
  const s = model.height / 1.8; // everything along the body
  const t = s * age.thick * style.across; // everything across it
  const wide = {
    shoulders: build.shoulders * figure.shoulders * age.shoulders * style.shoulders, waist: build.waist * figure.waist, hips: build.hips * figure.hips,
    chest: build.chest, arms: build.arms * figure.arms * Math.sqrt(age.shoulders), legs: build.legs * mix(1, figure.hips, 0.6), neck: build.neck * figure.neck * style.neck,
  };
  const headTall = age.head * mix(1, s, 0.55) * (model.head ?? 1) * (model.age === 'child' ? mix(1, style.head, 0.6) : style.head);
  const limb = age.limbs * style.limbs;
  // A child's legs are short for its height, and its trunk is long.
  const legs = s * limb;
  const chin = model.height - headTall;
  const trunkStretch = (chin + headTall * 0.13 - 0.92 * legs) / (0.665 * s);
  /** A height of the tables, which are for 1.8 m, as this person's own. */
  const lift = (v) => (v <= 0.92 ? v * legs : 0.92 * legs + (v - 0.92) * s * trunkStretch);
  const shoulderX = 0.158 * t * wide.shoulders;
  const line = curve(TRUNK);
  const armLine = curve(ARM_LINE);
  const legLine = curve(LEG_LINE);
  const bust = figure.bust * age.bust * t;
  const armLong = s * limb;

  const names = JOINTS;
  const at = {};
  const y = lift;
  at.hips = [0, y(0.95), 0.0]; at.belly = [0, y(1.06), 0.0]; at.chest = [0, y(1.2), -0.004 * s]; at.neck = [0, y(1.5), -0.02 * s]; at.head = [0, y(1.585), -0.006 * s];
  at.tail = [0, 0, 0]; at.cape = [0, y(1.42), -0.13 * t * wide.chest];
  const down = root(0.5);
  for (const [side, name] of [[1, 'right'], [-1, 'left']]) {
    const d = [side * down, -down, 0];
    const shoulder = [side * shoulderX, y(1.425), -0.014 * s];
    at[`collar_${name}`] = [side * 0.03 * s, y(1.44), 0.0];
    at[`shoulder_${name}`] = shoulder; at[`arm_${name}`] = shoulder;
    at[`elbow_${name}`] = along(shoulder, d, 0.285 * armLong); at[`forearm_${name}`] = at[`elbow_${name}`];
    const wrist = along(shoulder, d, 0.54 * armLong);
    at[`hand_${name}`] = wrist;
    at[`fingers_${name}`] = along(wrist, d, 0.092 * armLong * style.hands);
    at[`tips_${name}`] = along(wrist, d, 0.132 * armLong * style.hands);
    at[`thumb_${name}`] = add(along(wrist, d, 0.03 * armLong * style.hands), [0, 0, 0.03 * armLong * style.hands]);
    const hip = [side * 0.088 * t * wide.hips, y(0.9), 0];
    at[`hip_${name}`] = hip; at[`thigh_${name}`] = hip;
    const knee = [side * (0.088 * t * wide.hips + 0.008 * s), y(0.49), 0.008 * s];
    at[`knee_${name}`] = knee; at[`shin_${name}`] = knee;
    at[`foot_${name}`] = [knee[0] + side * 0.006 * s, y(0.085), -0.022 * s];
    at[`toes_${name}`] = [knee[0] + side * 0.014 * s, 0.022 * legs, 0.10 * legs * style.feet];
  }
  const parents = names.map((n) => { const [base, side] = n.split('_'); const p = PARENTS[base]; return p === null ? -1 : J[p] ?? J[`${p}_${side}`]; });

  /** Back to the heights of the table, which is where the profile of the trunk is written down. */
  const table = (h) => { const low = 0.92 * legs; return h <= low ? h / legs : 0.92 + (h - low) / (s * trunkStretch); };

  /** A point on the trunk: `v` is a height of the table, `a` an angle from the right side towards the front. */
  function trunk(v, a, out = 0) {
    const [w, front, behind, middle] = line(v);
    const c = cos(a); const n = sin(a);
    const chest = soft(1.12, 1.34, v) * soft(1.5, 1.4, v);
    const hips = soft(1.08, 0.94, v);
    const waist = clamp(1 - chest - hips, 0, 1) * soft(1.5, 1.4, v);
    const neck = soft(1.44, 1.52, v);
    const across = chest * wide.shoulders + hips * wide.hips + waist * wide.waist + (1 - Math.min(1, chest + hips + waist)) * mix(1, wide.neck, 0.5);
    const deep = chest * wide.chest + hips * mix(1, wide.hips, 0.7) + waist * mix(1, wide.waist, 0.75) + (1 - Math.min(1, chest + hips + waist)) * mix(1, wide.neck, 0.5);
    const k = mix(1, wide.neck, neck) / mix(1, mix(1, wide.neck, 0.5), neck);
    const square = mix(0.42, 0.05, neck);
    const box = 1 / root(root(c * c * c * c + n * n * n * n));
    const r = mix(1, box, square);
    let x = c * r * (w * t * across * k + out);
    let z = middle * s + n * r * ((n > 0 ? front : behind) * t * deep * k + out);
    if (n > 0) {
      const sideways = x / t;
      // Belly, chest and collarbones.
      z += build.belly * t * hill(((v - 1.04) / 0.2) ** 2) * hill((sideways / 0.24) ** 2);
      const m = Math.abs(sideways);
      z += bust * hill(((v - 1.285) / 0.095) ** 2 + ((m - 0.07) / 0.105) ** 2);
      z += (0.012 * wide.chest * (1 - bust * 20)) * t * hill(((v - 1.33) / 0.085) ** 2 + ((m - 0.075) / 0.09) ** 2);
      z -= 0.007 * t * hill((sideways / 0.03) ** 2) * hill(((v - 1.33) / 0.12) ** 2);
    } else {
      const m = Math.abs(x / t);
      z += 0.012 * t * hill((x / t / 0.035) ** 2) * hill(((v - 1.2) / 0.24) ** 2); // the line of the back
      z -= 0.014 * t * wide.hips * hill(((v - 0.9) / 0.1) ** 2 + ((m - 0.075) / 0.1) ** 2);
      z -= 0.008 * t * hill(((v - 1.35) / 0.12) ** 2 + ((m - 0.09) / 0.09) ** 2);
    }
    // The slope from the neck to the shoulder.
    return [x, lift(v), z];
  }

  /** How the trunk follows its joints. */
  function trunkBind(p) {
    const v = table(p[1]);
    const side = p[0] > 0 ? 'right' : 'left';
    const x = Math.abs(p[0]) / t;
    const hips = soft(1.07, 0.93, v); const chest = soft(1.1, 1.24, v);
    const neck = soft(1.485, 1.535, v); const head = soft(1.555, 1.6, v);
    const collar = soft(0.05, 0.13, x) * soft(1.3, 1.42, v) * (1 - neck) * 0.85;
    const thigh = soft(0.95, 0.8, v) * soft(0.0, 0.05, x);
    const trunkShare = (1 - neck) * (1 - collar);
    return shared([
      J.hips, hips * (1 - thigh * 0.75), J[`hip_${side}`], hips * thigh * 0.75, J.belly, Math.max(0, 1 - hips - chest) * trunkShare,
      J.chest, chest * trunkShare, J[`collar_${side}`], chest * collar, J.neck, neck * (1 - head), J.head, neck * head,
    ]);
  }

  const armFrame = (side) => ({ from: at[side > 0 ? 'arm_right' : 'arm_left'], d: [side * down, -down, 0], up: [side * down, down, 0] });
  /** A point on an arm, `l` metres of a grown-up's arm from the shoulder. Angle 0 is the top, a quarter turn the front. */
  function arm(side, l, a, out = 0, least = 0) {
    const [high, deep, backwards] = armLine(l);
    const { from, d, up } = armFrame(side);
    const k = t * wide.arms;
    const slim = mix(k, mix(k, t, 0.55), Math.max(soft(0.42, 0.52, l), soft(0.10, 0.02, l) * 0.9)); // wrists and the tops of shoulders vary less than arms do
    const ru = Math.max(high * slim, least) + out; const rz = Math.max(deep * slim, least) + out;
    const c = cos(a); const n = sin(a);
    const muscle = c > 0 ? 1 : 1 + 0.10 * hill(((l - 0.17) / 0.1) ** 2) * wide.arms;
    const p = along(along(from, d, l * armLong), up, c * ru * muscle);
    p[2] += n * rz + backwards * t;
    return p;
  }
  function armBind(side, l) {
    const n = side > 0 ? 'right' : 'left';
    const start = soft(-0.02, 0.05, l); const free = soft(0.03, 0.13, l);
    const a = soft(0.235, 0.285, l); const b = soft(0.285, 0.335, l);
    const hand = soft(0.505, 0.55, l);
    return shared([
      J[`collar_${n}`], 1 - start, J[`shoulder_${n}`], start * (1 - free), J[`arm_${n}`], free * (1 - a),
      J[`elbow_${n}`], free * a * (1 - b), J[`forearm_${n}`], b * (1 - hand), J[`hand_${n}`], b * hand,
    ]);
  }

  /** A point on a leg at height `v` of the table. Angle 0 is the right side, a quarter turn the front. */
  function leg(side, v, a, out = 0, least = 0) {
    const [w, front, behind] = legLine(v);
    const k = t * mix(wide.legs, mix(1, wide.legs, 0.55), soft(0.2, 0.08, v));
    const hip = at[side > 0 ? 'thigh_right' : 'thigh_left']; const knee = at[side > 0 ? 'shin_right' : 'shin_left']; const foot = at[side > 0 ? 'foot_right' : 'foot_left'];
    const h = v * legs;
    const u = h > knee[1] ? (h - knee[1]) / (hip[1] - knee[1]) : (h - knee[1]) / (knee[1] - foot[1]);
    const middle = u > 0 ? [mix(knee[0], hip[0], u), mix(knee[2], hip[2], u)] : [mix(knee[0], foot[0], -u), mix(knee[2], foot[2], -u)];
    const c = cos(a); const n = sin(a);
    const deep = n > 0 ? front : behind;
    return [middle[0] + c * (Math.max(w * k, least) + out), h, middle[1] + n * (Math.max(deep * k, least) + out)];
  }
  function legBind(side, v) {
    const n = side > 0 ? 'right' : 'left';
    const free = soft(0.92, 0.70, v);
    const a = soft(0.55, 0.49, v); const b = soft(0.49, 0.43, v);
    const foot = soft(0.13, 0.075, v);
    return shared([
      J.hips, Math.max(0, 1 - free * 2), J[`hip_${n}`], 1 - Math.abs(free * 2 - 1), J[`thigh_${n}`], Math.max(0, free * 2 - 1) * (1 - a),
      J[`knee_${n}`], a * (1 - b), J[`shin_${n}`], b * (1 - foot), J[`foot_${n}`], b * foot,
    ]);
  }

  return {
    s, t, wide, at, style: model.style ?? 'toon', hands: style.hands, feet: style.feet, parents, names, legs, armLong, headTall, chin, stoop: age.stoop,
    jaw: figure.jaw * mix(1, build.neck, 0.35), bust,
    trunk, trunkBind, arm, armBind, armFrame, leg, legBind, lift, table,
  };
}

export const FRONT = PI / 2;
export const BUILD_WORDS = Object.keys(BUILDS);
export const FIGURE_WORDS = Object.keys(FIGURES);
export const AGE_WORDS = Object.keys(AGES);
