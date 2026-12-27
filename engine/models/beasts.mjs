// Creatures on four legs or two: wolves, cats, horses, bears, raptors, dragons, birds. One maker with many forms. Lengths
// of a form are shares of the height of its shoulders; `size` in metres makes it large or small.
import { PI, RADIANS, clamp, cos, mix, sin } from '../src/maths.mjs';
import { add, along, hill, placed, root, size, soft, sub, through, turned, unit } from './space.mjs';
import { blend, look, rgb, shade, tone } from './looks.mjs';
import { ball, blade, lathe, steps, tube } from './shapes.mjs';
import { rigid, shared } from './mesh.mjs';
import { Rig } from './rig.mjs';
import { fleshing } from './flesh.mjs';
import { colour, flag, num, word } from './kit.mjs';

/**
 * head: long (nose to back), eye (where the eyes sit along it), skull, snout and tip (radii), jaw (depth), nod (degrees down),
 * wide. neck: [length, degrees up, radius at the chest, radius at the head]. knees: heights of [elbow, wrist, knee, hock].
 */
export const PAW = { foot: 'paw', knees: [0.52, 0.24, 0.50, 0.27] };
export const FORMS = {
  dog: { ...PAW, knees: [0.47, 0.21, 0.46, 0.25], long: 0.90, deep: 0.262, wide: 0.88, waist: 0.200, rump: 0.215, legs: 1.36, neck: [0.27, 66, 0.185, 0.170],
    head: { long: 0.48, eye: 0.58, skull: 0.440, snout: 0.300, tip: 0.250, jaw: 0.110, nod: 2, wide: 1.06, gaze: 0.088, mild: true }, ear: ['flop', 0.66, 0.36],
    paws: 1.22, tail: ['brush', 0.62, 0.050], perk: true },
};
const HORNS = ['none', 'small', 'bull', 'curled', 'antlers', 'back', 'one']; const EARS = ['none', 'up', 'round', 'flop', 'side']; const WINGS = ['none', 'feathers', 'leather'];
const TAILS = ['none', 'stub', 'thin', 'tuft', 'brush', 'hair', 'long', 'feathers']; const MANES = ['none', 'lion', 'horse', 'ridge'];
const PATTERNS = ['plain', 'belly', 'stripes', 'spots', 'patches', 'socks', 'saddle'];

const fieldsOf = (form, o) => ({
  size: num(o.size, 0.05, 6), colour: colour(o.colour), belly_colour: colour(o.belly), hair_colour: colour(o.hair ?? o.colour), horn_colour: colour(o.horn ?? '#d8c8a4'),
  eyes: colour(o.eyes ?? '#c98a28'), skin: word(o.skin ?? 'fur', ['fur', 'scales', 'skin', 'stone', 'metal', 'bone']),
  pattern: word(o.pattern ?? 'belly', PATTERNS), pattern_colour: colour(o.marks ?? '#2a2018'), bulk: num(1, 0.7, 1.5), head: num(1, 0.6, 1.8), neck: num(1, 0.6, 1.8),
  legs: num(1, 0.7, 1.4), tail: num(1, 0.3, 2),
  ears: word(form.ear[0], EARS), tail_kind: word(form.tail[0], TAILS), horns: word(form.horns ?? 'none', HORNS), mane: word(form.mane ?? 'none', MANES),
  wings: word(form.wings ?? 'none', WINGS), wing_colour: colour(o.wing ?? o.colour),
  spikes: flag(form.spikes ? 'yes' : 'no'), saddle: flag('no'), collar: { ...colour('none'), none: true }, glowing_eyes: flag('no'), wear: num(0.1, 0, 1),
});

/** What other animals need and the dog does not; beasts-more.mjs fills it when somebody asks. */
export const MORE = { horns: null, wings: null, spikes: null, saddle: null, tail: null, face: null, locks: null, crest: null, foot: null, hands: null };

// ---- Joints ----

const LEG = ['upper', 'lower', 'cannon', 'foot'];
/** Places of joints for a form, in metres, and the measures that movement needs. */
function skeleton(m, form) {
  const k = m.size; const high = form.high ?? 1;
  const joints = []; const j = {};
  const put = (name, parent, at) => { j[name] = joints.length; joints.push({ name, parent: parent === null ? -1 : j[parent], at: at.map((v) => v * k) }); return at; };
  const { deep, rump, long } = form; const bulk = m.bulk;
  const zc = long / 2 - 0.08; const zh = -long / 2 + 0.05;
  // Legs may be longer or shorter; the body moves up and down with them.
  const chestY = high - deep; const hipY = high - rump * 1.02;
  const lift = (m.legs - 1) * chestY * 0.9;
  const Y = (y) => y + lift;
  const L = (h) => h * (1 + lift / (chestY || 1)); // a height on a leg
  const hips = put('hips', null, [0, Y(hipY + 0.02), zh + 0.06]);
  put('belly', 'hips', [0, Y((hipY + chestY) / 2 + 0.03), (zc + zh) / 2]);
  const chest = put('chest', 'belly', [0, Y(chestY + 0.02), zc - 0.12]);
  const [nl, na] = form.neck; let [, , n0, n1] = form.neck; const neckLong = nl * m.neck;
  const d = [0, sin(na * RADIANS), cos(na * RADIANS)];
  const base = [0, Y(chestY + deep * 0.38), zc + deep * 0.42];
  put('neck', 'chest', base);
  const mid = add(along(base, d, neckLong * 0.5), [0, neckLong * -0.03, 0]);
  put('neck_top', 'neck', mid);
  const headAt = put('head', 'neck_top', along(base, d, neckLong));
  const hl = form.head.long * m.head * (form.foot === 'hoof' ? 1.04 : form.head.beak ? 1 : 1.16);
  const headFrame = placed(headAt, [form.head.nod, 0, 0]);
  const inHead = (x, y, z) => through(headFrame, [x * hl, y * hl, z * hl]);
  put('jaw', 'head', inHead(0, -0.06, 0.26));
  if (form.head.mild) put('tongue', 'jaw', inHead(0, -0.12, 0.70));
  const w = deep * form.wide * bulk;
  for (const [s, side] of [[1, 'right'], [-1, 'left']]) put(`ear_${side}`, 'head', inHead(s * 0.12 * form.head.wide, 0.16, 0.16));
  const tailLong = form.tail[1] * m.tail; const tails = form.tail[0] === 'long' ? 5 : 3;
  const tailAt = [0, Y(hipY + rump * 0.45), zh - rump * 0.62];
  const droop = { long: 0.02, brush: 0.42, thin: 0.30, tuft: 0.86, hair: 0.86, stub: 0.3, feathers: 0.12 }[m.tail_kind] ?? 0.4;
  const tailDir = unit([0, form.perk ? 0.84 : -droop, -1]);
  // A happy tail rises and curls forward over the back.
  const tailPoint = (t) => { const p = along(tailAt, tailDir, tailLong * t); const b = form.perk ? tailLong * t * t : 0; return [p[0], p[1] + b * 0.20, p[2] + b * 0.34]; };
  for (let i = 0; i < tails; i++) put(`tail_${i + 1}`, i ? `tail_${i}` : 'hips', tailPoint(i / tails));
  const legs = [];
  const stand = { hoof: 0.045, paw: 0.042, pad: 0.05, claw: 0.045, bird: 0.02 }[form.foot];
  const leg = (kind, s, side, from, places, parent) => {
    places.forEach((p, i) => put(`${kind}_${LEG[i]}_${side}`, i ? `${kind}_${LEG[i - 1]}_${side}` : parent, p));
    legs.push({ kind, side: s, joints: places.map((_, i) => j[`${kind}_${LEG[i]}_${side}`]), places: places.map((p) => p.map((v) => v * k)), from });
  };
  const [elbow, wrist, knee, hock] = form.knees.map(L);
  const gap = Math.max(0.05, w * 0.62);
  for (const [s, side] of [[1, 'right'], [-1, 'left']]) {
    const hw = Math.max(0.045, form.rump * form.wide * bulk * 0.60);
    const at = form.two ? mix(zh, zc, form.foot === 'bird' ? 0.45 : 0.30) : zh;
    leg('hind', s, side, 'hips', form.foot === 'pad'
      ? [[s * hw, Y(hipY - 0.02), at + 0.03], [s * hw * 1.1, knee, at + 0.13], [s * hw * 1.05, hock, at - 0.06], [s * hw * 1.05, stand, at + 0.08]]
      : [[s * hw, Y(hipY - 0.01), at + 0.05], [s * hw * 1.12, knee, at + 0.17], [s * hw * 1.02, hock, at - 0.10],
        [s * hw * 1.02, stand, at - (form.foot === 'hoof' ? 0.045 : 0.02) + (form.two ? 0.07 : 0)]], 'hips');
    if (!form.two) leg('front', s, side, 'chest',
      [[s * gap, Y(chestY - 0.01), zc + 0.05], [s * gap * 1.06, elbow, zc - 0.075], [s * gap * 1.0, wrist, zc + 0.005], [s * gap * 1.0, stand, zc + (form.foot === 'hoof' ? 0.02 : 0.04)]], 'chest');
    if (form.arms) { put(`arm_upper_${side}`, 'chest', [s * gap * 0.9, Y(chestY - deep * 0.35), zc + 0.04]);
      put(`arm_lower_${side}`, `arm_upper_${side}`, [s * gap * 1.0, Y(chestY - deep * 0.95), zc - 0.05]);
      put(`arm_hand_${side}`, `arm_lower_${side}`, [s * gap * 0.95, Y(chestY - deep * 1.05), zc + 0.11]); }
    if (m.wings !== 'none') { // folded out to the sides at rest
      const span = m.wings === 'feathers' ? 1.0 : form.two ? 1.25 : 1.35; const y = Y(chestY + deep * 0.62); const z = zc - 0.02;
      put(`wing_1_${side}`, 'chest', [s * w * 0.45, y, z]); put(`wing_2_${side}`, `wing_1_${side}`, [s * (w * 0.45 + span * 0.30), y + 0.10, z - 0.02]);
      put(`wing_3_${side}`, `wing_2_${side}`, [s * (w * 0.45 + span * 0.62), y + 0.06, z + 0.04]);
    }
  }
  n0 *= 0.95; n1 *= form.head.beak || form.wings ? 0.94 : 0.80;
  return { k, joints, j, legs, hips, chest, base, d, neckLong, headAt, headFrame, hl, inHead, w, zc, zh, chestY: Y(chestY), hipY: Y(hipY), tailAt, tailDir, tailPoint,
    tailLong, tails, stand, L, Y, high: Y(high), n0, n1 };
}

// ---- The skin ----

/** Everything of one creature. `parts` draws what the AI added. */
function* buildBeast(mesh, m, form, joints, parts) {
  const S = skeleton(m, form);
  const { k, j } = S; const B = m.bulk;
  const bars = [];
  const M = (p) => p.map((v) => v * k);
  const bar = (a, b, ra, rb, joint, o = {}) => bars.push({ a: M(a), b: M(b), ra: ra * k, rb: rb * k, joint: j[joint], ...o, melt: (o.melt ?? 0.05) * k });
  const { deep, waist, rump, wide } = form; const { zc, zh, chestY, hipY } = S;
  // Trunk: ribs, belly, rump.
  bar([0, chestY + 0.01, zc], [0, chestY, zc - 0.20], deep * B, deep * 0.98 * B, 'chest', { wide, melt: 0.10 });
  bar([0, chestY, zc - 0.20], [0, mix(chestY, hipY, 0.5) + (deep - waist) * 0.35, (zc + zh) / 2 - 0.02], deep * 0.96 * B, waist * B, 'belly', { wide, melt: 0.10 });
  bar([0, mix(chestY, hipY, 0.5) + (deep - waist) * 0.35, (zc + zh) / 2 - 0.02], [0, hipY, zh], waist * B, rump * B, 'hips', { wide, melt: 0.10 });
  if (form.hump) bar([0, S.high - 0.06, zc - 0.02], [0, S.high - 0.08, zc - 0.20], form.hump + 0.06, form.hump + 0.02, 'chest', { melt: 0.12 });
  const neckMid = S.joints[j.neck_top].at.map((v) => v / k);
  bar([0, S.base[1] - deep * 0.30, S.base[2] - deep * 0.42], S.base, S.n0 * 1.02 * B, S.n0 * B, 'chest', { wide: 0.86, melt: 0.09 });
  bar(S.base, neckMid, S.n0 * 0.98 * B, mix(S.n0, S.n1, 0.55) * B, 'neck', { wide: 0.82, melt: 0.08 });
  bar(neckMid, add(S.headAt, turned(S.headFrame, [0, 0, 0.12 * S.hl])), mix(S.n0, S.n1, 0.55) * B, S.n1 * B, 'neck_top', { wide: 0.84, melt: 0.07 });
  if (!form.two) for (const s of [1, -1]) bar([s * S.w * 0.52, S.high - 0.10, zc - 0.10], [s * S.w * 0.80, chestY - 0.02, zc + 0.035], 0.070 * B, 0.082 * B,
    s > 0 ? 'front_upper_right' : 'front_upper_left', { side: s, wide: 0.8, melt: 0.045 }); // shoulder blades
  // Head.
  const h = form.head; const hl = S.hl; const H = S.inHead; const e = h.eye;
  const hb = (a, b, ra, rb, o = {}) => bar(a, b, ra * hl, rb * hl, 'head', { melt: 0.085 * hl, ...o });
  if (h.mild) { // a round skull with a short, deep muzzle set into it: the step between them makes a friendly face
    hb(H(0, 0.09, 0.22), H(0, 0.10, 0.31), 0.41, 0.42, { wide: h.wide });
    hb(H(0, -0.055, 0.50), H(0, -0.085, 0.84), 0.235, 0.185, { wide: 1.18, melt: 0.09 * hl });
    for (const s of [1, -1]) {
      hb(H(s * 0.20, -0.09, 0.30), H(s * 0.17, -0.10, 0.50), 0.23, 0.18, { side: s });
      hb(H(s * 0.085, -0.125, 0.70), H(s * 0.085, -0.130, 0.88), 0.150, 0.135, { side: s, melt: 0.04 * hl }); // the lips
      hb(H(s * 0.17, 0.33, 0.52), H(s * 0.10, 0.31, 0.58), 0.085, 0.060, { side: s }); // the brow
    }
  } else hb(H(0, 0.03, 0.20), H(0, 0.05, Math.max(0.26, e - 0.08)), h.skull, h.skull * 0.92, { wide: h.wide });
  if (!h.beak && !h.mild) {
    hb(H(0, 0.075, e - 0.03), H(0, 0.02, e + 0.12), h.skull * 0.66, h.snout * 0.98, { wide: h.wide });
    hb(H(0, 0.0, e + 0.10), H(0, -0.035, 1 - h.tip), h.snout, h.tip, { wide: h.disc ? 1 : 0.92 });
    for (const s of [1, -1]) {
      hb(H(s * h.skull * 0.52 * h.wide, -0.055, e * 0.62), H(s * h.skull * 0.40, -0.06, e * 0.95), h.cheek ?? h.skull * 0.52, h.snout * 0.62, { side: s });
      hb(H(s * (h.skull * 0.36), h.skull * 0.52 + 0.02, e - 0.06), H(s * (h.skull * 0.30), h.skull * 0.36, e + 0.05), 0.050, 0.036, { side: s, melt: 0.06 * hl }); // the brow
      if (m.whiskers || form.whiskers || m.mane === 'lion') hb(H(s * h.tip * 0.52, -0.055, 0.93 - h.tip * 0.3), H(s * h.tip * 0.6, -0.06, 0.88 - h.tip * 0.3), h.tip * 0.66, h.tip * 0.6, { side: s });
    }
  }
  if (form.ruff) for (const s of [1, -1]) for (const [y, x, l] of [[-0.02, 0.92, 0.20], [-0.13, 0.78, 0.18]]) hb(H(s * h.skull * x * h.wide * 0.8, y, 0.26),
    H(s * h.skull * (x + 0.42), y - 0.10, 0.26 - l), 0.082, 0.012, { side: s, melt: 0.05 * hl });
  // Legs.
  const T = form.legs * (0.5 + 0.5 * B); const Z = form.paws ?? 1; const hoof = form.foot === 'hoof';
  for (const leg of S.legs) {
    const [a, b, c, f] = leg.places.map((p) => p.map((v) => v / k)); const s = leg.side; const n = (i) => S.joints[leg.joints[i]].name;
    const hind = leg.kind === 'hind'; const o = { side: s };
    if (hind) {
      const big = form.two ? 0.120 : 0.128;
      bar(add(a, [-s * 0.012, 0.035, -0.01]), mixed(a, b, 0.62), big * root(T) * mix(1, rump / 0.19, 0.6), 0.086 * T, n(0), { ...o, wide: 0.72, melt: 0.08 });
      bar(mixed(a, b, 0.55), b, 0.090 * T, 0.060 * T, n(0), { ...o, wide: 0.85, melt: 0.06 });
      bar(b, mixed(b, c, 0.45), 0.060 * T, 0.052 * T, n(1), { ...o, wide: 0.9 }); bar(mixed(b, c, 0.4), c, 0.050 * T, 0.030 * T, n(1), o);
      bar(c, add(c, [0, 0.004, -0.018]), 0.030 * T, 0.024 * T, n(2), o);
    } else {
      bar(add(a, [-s * 0.02, 0.06, -0.03]), mixed(a, b, 0.7), 0.100 * root(T) * mix(1, deep / 0.235, 0.6), 0.072 * T, n(0), { ...o, wide: 0.70, melt: 0.08 });
      bar(mixed(a, b, 0.6), b, 0.074 * T, 0.052 * T, n(0), { ...o, wide: 0.86, melt: 0.05 });
      bar(b, mixed(b, c, 0.5), 0.054 * T, 0.043 * T, n(1), o); bar(mixed(b, c, 0.45), c, 0.044 * T, hoof ? 0.036 * T : 0.034 * T, n(1), o);
    }
    if (form.foot === 'bird') { bar(c, f, 0.026 * T, 0.024 * T, n(2), { ...o, melt: 0.01 }); continue; }
    const low = hoof ? 0.030 : 0.034;
    if (form.foot === 'pad') {
      bar(c, mixed(c, f, 0.9), 0.052 * T, 0.048 * T, n(2), o);
      bar(add(f, [0, 0.0, -0.05]), add(f, [0, -0.006, 0.05]), 0.050 * mix(root(T), T, 0.6), 0.044 * mix(root(T), T, 0.6), n(3), { ...o, wide: 1.2, melt: 0.04 });
    } else if (hoof) { bar(c, add(f, [0, 0.045, -0.012]), low * T, 0.026 * T, n(2), o); bar(add(f, [0, 0.05, -0.012]), add(f, [0, 0.02, 0.004]), 0.034 * T, 0.030 * T, n(2), o); } else {
      bar(c, add(f, [0, 0.022, -0.012]), low * T, 0.033 * T, n(2), o);
      const wideFoot = form.foot === 'claw' ? 1.25 : 1.12;
      bar(add(f, [0, 0.004 * Z, -0.014]), add(f, [0, -0.008 + 0.010 * (Z - 1), 0.030 * Z]), 0.038 * T * Z, 0.036 * T * Z, n(3), { ...o, wide: wideFoot, melt: 0.03 });
      for (const x of form.two ? [-1, 0, 1] : [-1.05, -0.36, 0.36, 1.05]) bar(add(f, [x * 0.020 * T * Z, -0.012, 0.030 * Z]),
        add(f, [x * (form.foot === 'claw' ? 0.044 : 0.027) * T * Z, -0.018, (form.foot === 'claw' ? 0.095 : 0.062) * Z - Math.abs(x) * 0.012]), 0.021 * T * Z,
        0.0185 * T * Z, n(3), { ...o, melt: 0.014 });
    }
  }
  if (form.arms) for (const [s, side] of [[1, 'right'], [-1, 'left']]) {
    const [a, b, c] = ['upper', 'lower', 'hand'].map((n) => S.joints[j[`arm_${n}_${side}`]].at.map((v) => v / k));
    bar(a, b, 0.055 * T, 0.036 * T, `arm_upper_${side}`, { side: s }); bar(b, c, 0.034 * T, 0.024 * T, `arm_lower_${side}`, { side: s });
    bar(c, add(c, [0, -0.012, 0.03]), 0.026 * T, 0.020 * T, `arm_hand_${side}`, { side: s });
  }
  // A tail that is part of the body.
  const { tailPoint } = S;
  const kind = m.tail_kind;
  if (kind === 'long' || kind === 'brush' || kind === 'stub') {
    const r = form.tail[2]; const n = S.tails * 2;
    const thick = { long: (t) => mix(r, 0.016, root(t)), brush: (t) => r * (0.55 + 0.75 * hill(((t - 0.55) / 0.62) ** 2)), thin: (t) => mix(r, r * 0.45, t),
      tuft: (t) => mix(r, r * 0.55, t), stub: (t) => r * (1 - 0.5 * t) }[kind];
    for (let i = 0; i < n; i++) bar(i ? tailPoint(i / n) : along(S.tailAt, S.tailDir, -0.06), tailPoint((i + 1) / n), thick(i / n), thick((i + 1) / n),
      `tail_${Math.min(S.tails, Math.floor(i / 2) + 1)}`, { melt: i ? 0.02 : 0.06 });
  }

  // ---- Paint ----
  const wear = m.wear; const coat = rgb(m.colour); const pale = rgb(m.belly_colour); const mark = rgb(m.pattern_colour);
  const material = m.skin; const paint = (c) => look(c, material, { wear: wear * 0.5 });
  const looks = new Map(); const P = (key, c) => { if (!looks.has(key)) looks.set(key, paint(c)); return looks.get(key); };
  const legJoints = new Set(S.legs.flatMap((l) => l.joints)); const headJoints = new Set([j.head, j.jaw]); const pattern = m.pattern;
  S.whiteFrom = tailPoint(0.66)[1]; // the tip of a tail that stands up
  const inverse = (p) => { const f = S.headFrame; const q = sub(p.map((v) => v / k), S.headAt);
    return [q[0] * f[0] + q[1] * f[1] + q[2] * f[2], q[0] * f[3] + q[1] * f[4] + q[2] * f[5], q[0] * f[6] + q[1] * f[7] + q[2] * f[8]].map((v) => v / hl); };
  const coatAt = (p, joint) => {
    const [x, y, z] = p.map((v) => v / k);
    let light = 0;
    if (headJoints.has(joint)) { const q = inverse(p);
      light = h.mild ? Math.max(soft(0.60, 0.70, q[2]) * soft(0.20, 0.13, q[1]), soft(-0.13, -0.20, q[1]),
      soft(0.075, 0.045, Math.abs(q[0])) * soft(0.40, 0.55, q[2])) : Math.max(soft(0.02, -0.06, q[1] - 0.02) * soft(e - 0.05, e + 0.1, q[2]), soft(-0.05, -0.12, q[1]));
      } else if (legJoints.has(joint)) light = pattern === 'socks' ? soft(S.L(0.30), S.L(0.24), y) : 0.75 * soft(0.55, 0.25, Math.abs(x) / Math.max(S.w * 0.62, 0.05)) * soft(0.1, 0.4, y);
    else { const mid = z > zc ? mix(chestY, S.headAt[1], clamp((z - zc) / Math.max(0.05, S.headAt[2] - zc), 0, 1)) - 0.03 : mix(hipY, chestY,
      clamp((z - zh) / (zc - zh), 0, 1)); light = soft(-0.16, -0.62, (y - mid) / deep);
      if (z < zh - rump * 0.7) light = kind === 'brush' && (form.perk ? y > S.whiteFrom : z < S.tailAt[2] - S.tailLong * 0.62) ? 1 : 0; }
    if (pattern === 'plain') light *= 0.35;
    if (pattern === 'stripes' && light < 0.5) { const legsToo = legJoints.has(joint); const q = legsToo ? y * 30 : z * 23 + sin(y * 9) * 1.4;
      if (sin(q + sin(z * 7) * 0.8) > 0.46 && !(headJoints.has(joint) && inverse(p)[2] > e + 0.12)) return P('mark', mark); }
    if (pattern === 'spots' && light < 0.6) { const q = 11; const c = [Math.floor(z * q), Math.floor((y + (Math.floor(z * q) % 2) * 0.045) * q)];
      const [u, v] = [z * q - c[0] - 0.5, (y + (c[0] % 2) * 0.045) * q - c[1] - 0.5]; if (u * u + v * v < 0.10) return P('mark', mark); }
    if (pattern === 'patches') { const q = sin(z * 6.3 + 1.1) + sin(y * 7.7 + z * 3.1) + sin(x * 9.0 + 0.6); if (q > 0.75) return P('mark', mark); }
    if (pattern === 'saddle' && !legJoints.has(joint) && !headJoints.has(joint) && y > mix(hipY, chestY, 0.5) + deep * 0.22) return P('mark', mark);
    const level = Math.round(light * 4) / 4;
    const dark = 1 - 0.14 * Math.round(3 * soft(chestY + deep * 0.2, chestY + deep * 0.9, y)) / 3;
    return P(`${level}|${dark}`, shade(blend(coat, pale, level), dark));
  };
  const depth = S.depth = yield* fleshing(mesh, bars, coatAt, { cells: mesh.detail ? 62 : 46 });
  /** From a place inside the head, in lengths of the head, outwards to the skin. */
  S.onto = (p, d) => { let t = 0; for (let i = 0; i < 24; i++) { const away = depth(M(H(...along(p, d, t)))); if (away > -0.0005 * k) break; t -= away / (hl * k); } return along(p, d, t); };
  drawHead(mesh, m, form, S, { bars, coatAt, paint, coat, pale, bar });
  yield;
  drawFeet(mesh, m, form, S);
  MORE.tail?.(mesh, m, form, S, tailPoint);
  if (form.arms) MORE.hands(mesh, m, S);
  if (m.wings !== 'none') MORE.wings(mesh, m, form, S);
  if (m.spikes) MORE.spikes(mesh, m, form, S, tailPoint);
  if (m.saddle) MORE.saddle(mesh, m, form, S);
  yield;
  if (m.collar && m.collar !== 'none') collar(mesh, m, form, S);
  for (const { name, parent, at } of S.joints) if (name === 'hips') joints.list[0] = { name, parent, at }; else joints.list.push({ name, parent, at });
  const point = (name, joint, at, frame = [1, 0, 0, 0, 1, 0, 0, 0, 1]) => [name, { joint: j[joint], frame: [...frame, ...M(at)] }];
  const points = Object.fromEntries([
    point('head', 'head', H(0, 0.05, 0.3), S.headFrame.slice(0, 9)), point('crown', 'head', H(0, h.skull * 1.0 + 0.04, 0.22), S.headFrame.slice(0, 9)),
    point('eyes', 'head', H(0, 0.09, e + 0.1), S.headFrame.slice(0, 9)), point('mouth', 'head', H(0, -0.10, 0.92), S.headFrame.slice(0, 9)),
    point('back', 'belly', [0, mix(chestY, hipY, 0.4) + waist * 1.15, (zc + zh) / 2]), point('chest', 'chest', [0, chestY, zc + deep]), point('hips', 'hips', S.hips),
    point('tail', `tail_${S.tails}`, tailPoint(1), [1, 0, 0, 0, 1, 0, 0, 0, 1]),
    ...(form.arms ? [point('hand_right', 'arm_hand_right', S.joints[j.arm_hand_right].at.map((v) => v / k)), point('hand_left', 'arm_hand_left', S.joints[j.arm_hand_left].at.map((v) => v / k))] : []),
  ]);
  const extra = parts(mesh, m, joints, Object.fromEntries(Object.entries(points).map(([n, p]) => [n, p.frame])), (name) => points[name]?.joint);
  for (const [name, f] of Object.entries(extra)) points[name] = { joint: f.joint ?? 0, frame: f.slice(0, 12) };
  const rig = new Rig('beast', joints.list, points);
  rig.moves = joints.moves; rig.own = S.joints.length;
  const far = (a, b) => size(sub(a, b));
  rig.beast = { mild: Boolean(form.head.mild),
    j, legs: S.legs.map((l) => ({ kind: l.kind, side: l.side, joints: l.joints, places: l.places, bones: far(l.places[0], l.places[1]) + far(l.places[1], l.places[2]),
      cannon: sub(l.places[2], l.places[3]) })),
    tail: Array.from({ length: S.tails }, (_, i) => j[`tail_${i + 1}`]), arm: ['right', 'left'].map((n) => ['upper', 'lower', 'hand'].map((p) => j[`arm_${p}_${n}`])),
    wing: ['right', 'left'].map((n) => [1, 2, 3].map((i) => j[`wing_${i}_${n}`])),
    wingFold: m.wings === 'feathers' ? [...turnTo([0.16, -0.94, -0.30], [1, 0.16, 0.10]), 14, 22, 0.62] : [...turnTo([0.45, 0.62, -0.64], [0.55, 0.45, 0.70]), -100, 128,
      0], half: S.w / (form.two ? hipOf(S) : S.chestY) * 0.9,
    size: k, leg: (form.two ? hipY : chestY) * k, two: Boolean(form.two), hoof, wings: m.wings !== 'none', flies: Boolean(form.two && m.wings !== 'none'),
    arms: Boolean(form.arms), long: (zc - zh) * k, tails: S.tails, tailKind: kind, bear: form.foot === 'pad', cat: form.head.eye > 0.55 || m.mane === 'lion',
  };
  return rig;
}
/** The turn, as four numbers, that lays x along `x` and y as near `y` as it can. */
function turnTo(x, y) {
  const X = unit(x); const Y = unit(along(y, X, -(X[0] * y[0] + X[1] * y[1] + X[2] * y[2]))); const Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
  const q = [Y[2] - Z[1], Z[0] - X[2], X[1] - Y[0], 1 + X[0] + Y[1] + Z[2]]; const l = root(q[0] ** 2 + q[1] ** 2 + q[2] ** 2 + q[3] ** 2); return q.map((v) => v / l);
}
const hipOf = (S) => S.hipY;
export const mixed = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// ---- Heads ----

function eyeBall(mesh, at, ahead, r, iris, glowing, slit) {
  const f = facing(at, ahead);
  const kind = glowing ? 'glow' : 'eye';
  const c = rgb(iris);
  mesh.inside(f, () => mesh.using({ crease: -2, care: 160 }, () => {
    const n = mesh.detail ? 7 : 12;
    const ring = (deg, flat = 1) => Array.from({ length: n },
      (_, i) => { const a = (i / n) * 2 * PI; const g = deg * RADIANS; return mesh.point([sin(g) * cos(a) * r * flat, sin(g) * sin(a) * r, cos(g) * r], undefined, 1); });
    const l = (k) => look(shade(c, k), kind); const black = look([10, 8, 10], 'eye');
    const rows = glowing ? [[40, l(1.4)], [95, l(1)]] : [[30, black], [54, l(1.05)], [64, l(0.5)], [100, look([26, 18, 16], 'eye')]];
    let before = null;
    rows.forEach(([deg, paint], i) => { const now = ring(deg, slit && i === 0 ? 0.34 : 1); if (before) mesh.between(before, now, paint);
      else mesh.cap(now, paint, false, [0, 0, r * 0.08]); before = now; });
    if (!mesh.detail && !glowing) mesh.cap(Array.from({ length: 5 },
      (_, i) => mesh.point([-0.30 * r + cos((i / 5) * 2 * PI) * r * 0.17, 0.36 * r + sin((i / 5) * 2 * PI) * r * 0.17, r * 0.93], undefined, 1)),
      look([255, 255, 255], 'glow', { glow: 200 }), false, [0, 0, r * 0.04]);
  }));
}
export function facing(at, ahead, up = [0, 1, 0]) { const z = unit(ahead); const y = unit(along(up, z, -(up[0] * z[0] + up[1] * z[1] + up[2] * z[2])));
  return [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0], ...y, ...z, ...at]; }

function drawHead(mesh, m, form, S, { coatAt, paint, coat, pale }) {
  const h = form.head; const e = h.eye; const { k, j } = S; const u = S.hl * k; // one unit is the length of the head
  const d = mesh.detail;
  const frame = [...S.headFrame.slice(0, 9).map((v) => v * u), ...S.headFrame.slice(9).map((v) => v * k)];
  const dark = look(shade(blend(coat, [30, 22, 22], 0.85), 0.9), 'plain', { shine: 150 }); const horn = look(m.horn_colour, 'bone', { wear: m.wear });
  const inner = look(blend(pale, [150, 96, 90], 0.62), 'skin'); const own = paint(coat); const hairy = look(m.hair_colour, m.skin === 'fur' ? 'hair' : m.skin, { wear: m.wear * 0.5 });
  const g = h.wide;
  mesh.inside(frame, () => mesh.using({ bind: rigid(j.head), care: 8 }, () => {
    if (h.mild) muzzle(mesh, S, { coat: paint(pale), dark, d });
    else MORE.face(mesh, m, form, S, { paint, coat, pale, dark, d });
    // Eyes sit at the side of a grazer's head and at the front of a hunter's.
    const aside = h.mild ? 0.30 : { hoof: 1.6, paw: 0.55, pad: 0.6, claw: 0.95, bird: 1.1 }[form.foot] * (e > 0.55 ? 0.6 : 1);
    const ex = h.beak ? h.skull * 0.72 * g : h.skull * 0.60 * g; const ey = h.beak ? 0.09 : h.mild ? 0.20 : h.skull * 0.32 + 0.03;
    const r = h.gaze ?? (h.beak ? 0.085 : e > 0.55 ? 0.078 : 0.060) * (form.foot === 'hoof' ? 0.95 : 1);
    for (const s of [1, -1]) {
      const look2 = unit([s * aside, 0.10, 1]);
      const at = along(S.onto([s * ex * (h.mild ? 0.30 : 0.45), ey, e + (h.mild ? -0.25 : h.beak ? 0.0 : e > 0.55 ? 0.05 : 0.02)],
        unit(h.mild ? [s * 0.42, 0.0, 0.9] : [s * (0.5 + aside), 0.06, h.beak ? 0.3 : 0.62])), look2, -r * (h.mild ? 0.50 : 0.42));
      eyeBall(mesh, at, [s * aside, 0.10, 1], r, m.eyes, m.glowing_eyes, m.skin === 'scales' || (e > 0.55 && !h.mild));
      if (d < 2 && h.mild) mesh.inside(facing(at, look2), () => mesh.using({ crease: -2, care: 40 }, () => { // the upper lid
        const row = (deg, rr) => steps(1.35, -1.35,
          d ? 4 : 8).map((t) => mesh.point([sin(t) * rr * r, (cos(t) * sin(deg * RADIANS) - (s * t > 0 ? 0.10 * sin(t) * s : 0)) * rr * r, cos(t) * cos(deg * RADIANS) * rr * r]));
        mesh.rows([row(42, 1.03), row(45, 1.12), row(74, 1.13), row(105, 1.04)], tone(own, 0.90), false);
      }));
      // A heavy brow over it gives the look its character.
      if (d < 2 && !h.mild) mesh.inside(facing(at, [s * aside, 0.10, 1]),
        () => { const lid = tone(own, 0.84); mesh.using({ crease: -2 },
        () => { const row = (deg, rr) => steps(-1.25, 1.25,
        d ? 4 : 7).map((t) => mesh.point([sin(t) * rr * r, (cos(t) * sin(deg * RADIANS) + (s * t < 0 ? -0.10 : 0.02)) * rr * r, cos(t) * cos(deg * RADIANS) * rr * r]));
        const a = [row(100, 1.05), row(70, 1.16), row(44, 1.17), row(36, 1.10)].map((q) => [...q].reverse()); mesh.rows(a.reverse(), lid, false);
        const low = [row(-34, 1.08), row(-62, 1.13), row(-95, 1.02)].map((q) => [...q].reverse()); mesh.rows(low.reverse(), lid, false); }); });
    }
    // Ears.
    const [, tall, wideEar] = form.ear; const T = tall || 0.28; const W = wideEar || 0.16;
    if (m.ears !== 'none') for (const [s, side] of [[1, 'right'], [-1, 'left']]) mesh.using({ bind: rigid(j[`ear_${side}`]) }, () => {
      const base = h.mild ? [s * 0.31, 0.37, 0.24] : [s * h.skull * 0.60 * g, h.skull * 0.70 + 0.01, e * 0.36 + 0.02];
      const shape = { up: [[0, 0, 0], [s * 0.10 * T, 0.55 * T, -0.02], [s * 0.18 * T, T, -0.03]],
        round: [[0, -0.02, 0], [s * 0.4 * T, 0.5 * T, -0.02], [s * 0.6 * T, 0.95 * T, -0.02]],
        flop: [[0, 0.05 * T, 0], [s * 0.20 * T, -0.06 * T, 0.0], [s * 0.35 * T, -0.44 * T, 0.04], [s * 0.29 * T, -0.96 * T, 0.12]],
        side: [[0, 0, 0], [s * 0.55 * T, 0.18 * T, -0.02], [s * T, 0.12 * T, -0.04]] }[m.ears].map((p) => add(base, p));
      const o = { up: { root: 0.75, belly: 0.25, tip: 0.02 }, round: { root: 0.8, belly: 0.55, tip: 0.62 }, flop: { root: 0.62, belly: 0.62, tip: 0.24 },
        side: { root: 0.45, belly: 0.45, tip: 0.05 } }[m.ears];
      const hint = m.ears === 'flop' ? [s * 0.8, 0.6, 0.25] : m.ears === 'side' ? [0, 0.35, 1] : [s * 0.45, 0, 1];
      const ear = h.mild ? tone(paint(blend(coat, [58, 30, 20], 0.42)), 1) : own;
      blade(mesh, shape, W * 1.25, h.mild ? 0.036 : 0.020, ear, { hint, steps: 3, edge: ear, ...o });
      if (!d && m.ears !== 'flop') blade(mesh, shape.map((p, i) => add(mixed(shape[0], p, 0.86), [hint[0] * 0.014, hint[1] * 0.014 + (i ? 0 : 0.02), hint[2] * 0.014])),
        W * 0.86, 0.013, inner, { hint, steps: 3, edge: inner, ...o });
    });
    if (m.horns !== 'none') MORE.horns(mesh, m, h, horn, g);
    MORE.locks?.(mesh, m, form, S, { hairy, horn, d });
  }));
  MORE.crest?.(mesh, m, form, S, { hairy, frame, d });
}

/** The jaw, the inside of the mouth, the tongue and the nose of a short, soft muzzle. */
function muzzle(mesh, S, { coat, dark, d }) {
  const { j } = S; const red = look('#8a2f3a', 'skin', { shine: 60 }); const o = { sides: d ? 6 : 10, hint: [0, 1, 0] };
  mesh.using({ bind: rigid(j.jaw), care: 12 }, () => {
    tube(mesh, [[0, -0.17, 0.30], [0, -0.205, 0.50], [0, -0.225, 0.72], [0, -0.215, 0.90]], [0.20, 0.200, 0.170, 0.105], tone(coat, 0.94), { ...o, steps: d ? 1 : 3, flat: 0.55, tip: 0.55 });
    if (d < 2) tube(mesh, [[0, -0.150, 0.45], [0, -0.165, 0.70], [0, -0.165, 0.88]], [0.165, 0.150, 0.080], red, { ...o, steps: d ? 1 : 2, flat: 0.42, tip: 0.5 });
  });
  if (d < 2) {
    tube(mesh, [[0, -0.17, 0.42], [0, -0.19, 0.66], [0, -0.19, 0.88]], [0.17, 0.165, 0.110], tone(red, 0.8), { ...o, steps: d ? 1 : 2, flat: 0.55, tip: 0.6 });
    mesh.using({ bind: rigid(j.tongue), care: 20 },
      () => tube(mesh, [[0, -0.135, 0.50], [0, -0.115, 0.68], [0, -0.120, 0.82], [0, -0.150, 0.92]], [0.075, 0.100, 0.100, 0.060],
      look('#f0808c', 'skin', { shine: 130 }), { ...o, steps: d ? 1 : 2, flat: 0.30, tip: 0.6 }));
  }
  ball(mesh, [0, 0.045, 1.0], 0.108, dark, { sides: d ? 7 : 11, tall: 0.74, wide: 0.72 });
}

/** A band round the neck with a disc hanging from it. */
function collar(mesh, m, form, S) {
  const { k, j } = S; const at = mixed(S.joints[j.neck].at, S.joints[j.neck_top].at, 0.9); const y = unit(add(S.d, [0, 0, 0.35])); const z = [0, -y[2], y[1]];
  const band = look(m.collar, 'leather', { wear: m.wear }); const metal = look('#e2b84a', 'metal'); const w = 0.040 * k;
  mesh.inside([1, 0, 0, ...y, ...z, ...at], () => mesh.using({ bind: shared([j.neck, 0.4, j.neck_top, 0.6]), care: 12 }, () => {
    // It lies on the coat all the way round, however thick the neck is.
    const n = [18, 10, 7][mesh.detail];
    const skinAt = (a, h) => { let r = 0.05 * k;
      for (let i = 0; i < 40; i++) { const p = [sin(a) * r, h, cos(a) * r];
      const away = S.depth([at[0] + p[0], at[1] + y[1] * p[1] + z[1] * p[2], at[2] + y[2] * p[1] + z[2] * p[2]]); if (away > -0.0004 * k) break; r += Math.max(-away, 0.002 * k); } return r; };
    const ring = (h, out) => Array.from({ length: n }, (_, i) => { const a = (-i / n) * 2 * PI; const r = skinAt(a, h) + out * k; return mesh.point([sin(a) * r, h, cos(a) * r]); });
    mesh.rows([ring(-w, -0.010), ring(-w * 0.85, 0.014), ring(w * 0.85, 0.014), ring(w, -0.010)], band);
    const r = skinAt(0, -w) + 0.018 * k;
    if (mesh.detail < 2) mesh.inside([1, 0, 0, 0, 0, 1, 0, -1, 0, 0, -w * 1.7, r],
      () => lathe(mesh, [0, 0, 0], [[0, -0.010 * k], [0.040 * k, -0.010 * k], [0.044 * k, 0], [0.040 * k, 0.010 * k], [0, 0.010 * k]], metal, { sides: 12 }));
  }));
}

// ---- Feet, tails, wings, saddles ----

function drawFeet(mesh, m, form, S) {
  const { k } = S; const T = form.legs * (0.5 + 0.5 * m.bulk); const d = mesh.detail;
  const horn = look(m.horn_colour, 'bone', { wear: m.wear }); const dark = look('#2c2622', 'bone', { wear: m.wear, shine: 90 });
  for (const leg of S.legs) {
    const f = leg.places[3].map((v) => v / k); const bind = rigid(leg.joints[3]);
    mesh.inside([k, 0, 0, 0, k, 0, 0, 0, k, ...f.map((v) => v * k)], () => mesh.using({ bind, care: 3 }, () => {
      if (MORE.foot?.(mesh, form, S, { horn, dark, T, d })) return;
      if (d === 0) {
        const claw = form.foot === 'claw' ? 1.7 : form.foot === 'pad' ? 1.4 : 0.62; const xs = form.two ? [-1, 0, 1] : [-1.05, -0.36, 0.36, 1.05];
        const wide = form.foot === 'claw' ? 0.044 : form.foot === 'pad' ? 0.036 : 0.027;
        const z = form.foot === 'claw' ? 0.094 : form.foot === 'pad' ? 0.068 * mix(1, root(T), 0.8) : 0.056 + 0.014 * T;
        for (const x of xs) tube(mesh, [[x * wide * T, -0.012, z - Math.abs(x) * 0.012], [x * wide * T * 1.04, -0.010, z + 0.016 * claw - Math.abs(x) * 0.012],
          [x * wide * T * 1.06, -0.034, z + 0.028 * claw - Math.abs(x) * 0.012]], [0.0105 * root(claw), 0.008 * root(claw), 0.001], form.foot === 'paw' ? dark : horn, { sides: 5, steps: 2 });
      }
    }));
  }
}

export const make = (name, usual) => { const form = FORMS[name];
  return { fields: fieldsOf(form, usual), creature: (mesh, m, joints, parts) => buildBeast(mesh, m, form, joints, parts), carry: 'ball', form: name }; };
export const BEASTS = {
  dog: make('dog', { size: 0.55, colour: '#a47c54', belly: '#ead9bc', eyes: '#4a2f1c' }),
};
