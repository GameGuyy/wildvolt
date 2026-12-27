// Clothes for the body in body.mjs: sleeves, trousers, skirts, hands and shoes. Each is a skin a little outside the
// body, joined without a seam where a limb meets the trunk.
import { PI, clamp, cos, mix, sin } from '../../maths.mjs';
import { along, curve, soft } from '../space.mjs';
import { box } from '../shapes.mjs';
import { recolour, shade, tone } from '../looks.mjs';
import { rigid, shared } from '../mesh.mjs';
import { J } from './body.mjs';

const TAU = 2 * PI;
// Columns round the trunk, how far the hole for an arm reaches to each side of the arm, and the heights of its rows.
const TRUNK_PLAN = [{ n: 20, h: 2, hole: [1.325, 1.375, 1.425, 1.462] }, { n: 12, h: 1, hole: [1.325, 1.405, 1.462] }, { n: 8, h: 1, hole: [1.325, 1.462] }];
const SLEEVE = [[0.045, 0.085, 0.14, 0.20, 0.25, 0.285, 0.32, 0.37, 0.43, 0.49, 0.55], [0.06, 0.13, 0.24, 0.285, 0.33, 0.42, 0.54], [0.09, 0.28, 0.54]];
const LEGS = [[0.80, 0.73, 0.64, 0.56, 0.52, 0.487, 0.455, 0.41, 0.34, 0.26, 0.18, 0.12, 0.085, 0.06], [0.79, 0.66, 0.53, 0.485, 0.44, 0.33, 0.20, 0.09], [0.76, 0.485, 0.09]];
const up = (list, from, to) => list.filter((v) => v > from + 0.012 && v < to - 0.012);

/** Turns the edge of a cloth inwards, so that it has thickness and a dark inside. */
function hem(mesh, ring, move, look, closed = true, upwards = true, light = 0.35) {
  if (mesh.detail) return;
  const outer = mesh.again(ring);
  const inner = ring.map((id) => { const inner1 = mesh.world(move(mesh.at(id)), mesh.binds[id]); mesh.tones[inner1] = light; return inner1; });
  if (upwards) mesh.between(inner, outer, look, closed); else mesh.between(outer, inner, look, closed);
}

/**
 * The top half of an outfit. `out(v, a)` is how far it stands off the body and `look(v, a, part)` its look.
 * low, high: heights where it starts and ends. sleeve: how far down the arms, in metres, or 0 for none.
 * open(v): half the angle left open in front, for jackets. cuff: how wide the end of a sleeve is at least.
 */
export function trunkCloth(mesh, body, { low, high = 1.515, sleeve = 0.55, out, look, open = null, sleeveOut = null, cuff = 0, armLook = look, loose = 0, hemLook = null, arms = true, puff = null }) {
  const { n, h, hole } = TRUNK_PLAN[mesh.detail];
  const between = [[0.90, 0.97, 1.03, 1.09, 1.16, 1.245], [0.95, 1.07, 1.2], [1.08]][mesh.detail];
  const heights = [low, ...up(between, low, hole[0]), ...hole, ...up([1.485, 1.50], hole.at(-1), high), high].filter((v, i, all) => v <= high && v >= low && all.indexOf(v) === i);
  const holeFrom = heights.indexOf(hole[0]);
  const quarter = n / 4;
  const count = open ? n + 1 : n;
  const angle = (v, j) => {
    let a = (j / n) * TAU;
    if (open) { // the front edges draw apart; the sides and back stay where they are
      const e = open(v); const start = ((quarter - h) / n) * TAU;
      if (a < start) a = mix(e, start, a / start); else if (a > TAU - start) a = TAU - mix(e, start, (TAU - a) / start);
    }
    return a + PI / 2;
  };
  const rows = heights.map((v) => Array.from({ length: count }, (_, j) => {
    const a = angle(v, j);
    const p = body.trunk(v, a, out(v, a));
    return mesh.point(p, body.trunkBind(p));
  }));
  const inHole = (i, j) => {
    if (!arms || i < holeFrom || i >= holeFrom + hole.length - 1) return false;
    return (j >= quarter - h && j < quarter + h) || (j >= 3 * quarter - h && j < 3 * quarter + h);
  };
  mesh.rows(rows, (i, j) => (inHole(i, j) ? null : look((heights[i] + heights[i + 1]) / 2, angle(heights[i], j + 0.5), 'trunk')), !open);
  const dark = hemLook ?? tone(look(low, 0, 'trunk'), 0.6);
  const inwards = (k, lift) => (p) => [p[0] * k, p[1] + lift, p[2] * k];
  hem(mesh, rows[0], inwards(0.90, 0.02 * body.s), dark, !open, true);
  if (high < 1.52) hem(mesh, rows.at(-1), (p) => [p[0] * 0.86, p[1] - 0.012 * body.s, (p[2] + 0.02 * body.s) * 0.84 - 0.02 * body.s], dark, !open, false);
  if (open) for (const [edge, flip] of [[0, true], [count - 1, false]]) {
    const line = rows.map((row) => row[edge]);
    const inner = line.map((id) => { const p = mesh.at(id); return mesh.point([p[0] * 0.94, p[1], p[2] - 0.022 * body.s], mesh.binds[id], 0.5); });
    const outer = mesh.again(line);
    if (flip) mesh.between(outer, inner, dark, false); else mesh.between(inner, outer, dark, false);
  }
  const ends = {};
  if (!arms) return { rows, ends };
  for (const side of [1, -1]) {
    const mid = side > 0 ? 3 * quarter : quarter;
    // Round the hole from the top, over the front, underneath and up the back.
    const step = side > 0 ? 1 : -1;
    const topRow = holeFrom + hole.length - 1;
    const loop = [];
    const col = (k) => (mid + step * k + (open ? 0 : n)) % (open ? count : n);
    for (let k = 0; k <= h; k++) loop.push(rows[topRow][col(k)]);
    for (let i = topRow - 1; i > holeFrom; i--) loop.push(rows[i][col(h)]);
    for (let k = h; k >= -h; k--) loop.push(rows[holeFrom][col(k)]);
    for (let i = holeFrom + 1; i < topRow; i++) loop.push(rows[i][col(-h)]);
    for (let k = -h; k < 0; k++) loop.push(rows[topRow][col(k)]);
    if (!sleeve) { hem(mesh, side > 0 ? [...loop].reverse() : loop, (p) => [p[0] - side * 0.03 * body.s, p[1], p[2] * 0.96], dark, true, true); continue; }
    ends[side] = limbSleeve(mesh, body, side, { loop, to: sleeve, out: sleeveOut ?? ((l) => out(1.35, 0)), look: armLook, cuff, loose, puff });
  }
  return { rows, ends };
}

/** A sleeve, or a bare arm, from a loop of points at the shoulder or from its own first ring. */
export function limbSleeve(mesh, body, side, { loop = null, from = 0, to, out, look, cuff = 0, loose = 0, bare = false, puff = null, close = false }) {
  const list = SLEEVE[mesh.detail];
  const n = loop ? loop.length : [14, 8, 6][mesh.detail];
  const lengths = [...(loop ? [] : [from]), ...list.filter((l) => l > from + 0.012 && l < to - 0.012), to];
  const angles = loop ? loop.map((id) => { const p = mesh.at(id); const m = body.at[side > 0 ? 'arm_right' : 'arm_left'];
    let a = angleOf(p[1] - m[1] + 0.02 * body.s, p[2] - m[2]); return a; }) : null;
  const rows = loop ? [loop] : [];
  lengths.forEach((l, k) => {
    rows.push(Array.from({ length: n }, (_, m) => {
      const even = (m / n) * TAU;
      let a = even;
      if (angles) { let own = angles[m]; if (own < even - PI) own += TAU; if (own > even + PI) own -= TAU; a = mix(own, even, clamp((k + 1) / 3, 0, 1)); }
      // The arm leaves the trunk at a slant: its underside starts further along than its top.
      const under = (1 - cos(a)) / 2;
      const far = l + (loop ? under * 0.085 * soft(0.2, 0.03, l) : 0);
      // Sleeves hang a little and crease at the elbow.
      const crease = loose * 0.006 * (sin(far * 95 + sin(a) * 1.5) * soft(0.10, 0.22, far) * soft(0.44, 0.34, far) + 0.8 * soft(0.38, 0.47, far) * sin(far * 130));
      const blouse = puff ? puff(far) : 0;
      return mesh.point(body.arm(side, far, a, (out(far) + crease + blouse) * 1, cuff ? cuff * soft(0.25, 0.5, far) : 0), body.armBind(side, far));
    }));
  });
  const read = side > 0 ? [...rows].reverse() : rows;
  mesh.rows(read, (i, j) => {
    const k = side > 0 ? rows.length - 2 - i : i;
    const l = loop ? (k === 0 ? 0 : lengths[k - 1]) : lengths[k];
    return look(l, (j / n) * TAU, 'arm', lengths[loop ? k : k + 1]);
  });
  const end = rows.at(-1);
  if (bare) return end;
  if (close) mesh.cap(end, look(to, 0, 'arm', to), side < 0);
  else if (!mesh.detail) {
    // The cuff is closed a little way in, so that nothing shows through it when the hand bends away.
    const { d } = body.armFrame(side);
    // It looks down, where little light comes: in the cloth's own colour it is a shaded edge, darker it was a black gap.
    mesh.cap(end, tone(look(to, 0, 'arm', to), 1.15), side < 0, d.map((v) => v * -0.004 * body.s));
  }
  return end;
}
function angleOf(x, y) { // a quarter turn is the front; only used to start a sleeve, so a rough answer will do
  const r = Math.abs(x) + Math.abs(y);
  if (!r) return 0;
  const t = y / r;
  const a = x >= 0 ? t : 2 - t;
  return ((a < 0 ? a + 4 : a) * PI) / 2;
}

/** The bottom half: trousers or shorts to height `to`, starting at the waist. */
export function legCloth(mesh, body, { high = 1.05, to = 0.075, out, look, wide = 0, drawn = 0, loose = 0, tuck = 0, dark }) {
  const { n } = TRUNK_PLAN[mesh.detail];
  const heights = [0.905, ...up([[0.94, 0.98, 1.02], [0.97], []][mesh.detail], 0.905, high), high];
  const angle = (j) => (j / n) * TAU + PI / 2;
  const rows = heights.map((v) => Array.from({ length: n }, (_, j) => { const p = body.trunk(v, angle(j), out(v)); return mesh.point(p, body.trunkBind(p)); }));
  mesh.rows(rows, (i, j) => look(heights[i], angle(j + 0.5), 'trunk'));
  if (high < 1.3) hem(mesh, rows.at(-1), (p) => [p[0] * 0.9, p[1] - 0.012, p[2] * 0.9], dark ?? tone(look(high, 0, 'trunk'), 0.6), true, false);
  const half = n / 2;
  const front = mesh.at(rows[0][0]); const back = mesh.at(rows[0][half]);
  const inner = [3, 1, 1][mesh.detail];
  // Under the middle, from the front to the back.
  const under = Array.from({ length: inner }, (_, i) => {
    const t = (i + 1) / (inner + 1);
    return mesh.point([0, body.lift(0.905) - sin(t * PI) * 0.062 * body.s - out(0.9) * 0.6, mix(front[2], back[2], mix(t, t * t * (3 - 2 * t), 0.3))], rigid(J.hips));
  });
  const ends = {};
  for (const side of [1, -1]) {
    const s = side > 0 ? 1 : -1;
    const loop = [];
    for (let k = 0; k <= n / 4; k++) loop.push(rows[0][((side > 0 ? 3 * n / 4 : n / 4) + s * k + n) % n]);
    loop.push(...under);
    for (let k = -n / 4; k < 0; k++) loop.push(rows[0][((side > 0 ? 3 * n / 4 : n / 4) + s * k + n) % n]);
    ends[side] = legSleeve(mesh, body, side, { loop, to, out, look, wide, drawn, loose, tuck, dark });
  }
  return { rows, ends };
}

export function legSleeve(mesh, body, side, { loop = null, from = 0.9, to, out, look, wide = 0, drawn = 0, loose = 0, tuck = 0, dark }) {
  const list = LEGS[mesh.detail];
  const n = loop ? loop.length : [14, 8, 6][mesh.detail];
  const lengths = [...(loop ? [] : [from]), ...list.filter((v) => v < from - 0.012 && v > to + 0.012), to];
  const outer = loop ? Math.floor(TRUNK_PLAN[mesh.detail].n / 4) : 0; // points from the outside to the front
  const rows = loop ? [loop] : [];
  lengths.forEach((v, k) => {
    rows.push(Array.from({ length: n }, (_, m) => {
      const even = (m / n) * TAU;
      let a = even;
      if (loop) { // the outside of the leg starts with as many points as the trunk had there
        const inside = n - 2 * outer;
        const own = m <= outer ? (m / outer) * (PI / 2) : m < outer + inside ? PI / 2 + ((m - outer) / inside) * PI : 1.5 * PI + ((m - outer - inside) / outer) * (PI / 2);
        a = mix(own, even, clamp((k + 1) / 4, 0, 1));
      }
      if (side < 0) a = PI - a;
      // Cloth gathers above the shoe and behind the knee.
      const crease = loose * 0.006 * (sin(v * 90 + sin(a) * 1.3) * soft(0.62, 0.54, v) * soft(0.36, 0.44, v) + 1.3 * sin(v * 110 + cos(a)) * soft(0.26, 0.14, v));
      const free = tuck ? soft(tuck - 0.01, tuck + 0.07, v) : 1; // narrow where it goes into a boot
      return mesh.point(body.leg(side, v, a, mix(Math.min(out(v), 0.004 * body.s), out(v) + crease, free),
        wide * soft(0.75, 0.3, v) * free * (drawn ? mix(0.70, 1, soft(drawn + 0.005, drawn + 0.10, v)) : 1)), body.legBind(side, v));
    }));
  });
  const read = side > 0 ? [...rows].reverse() : rows;
  mesh.rows(read, (i, j) => { const k = side > 0 ? rows.length - 2 - i : i; return look(loop && k === 0 ? 0.86 : lengths[loop ? k - 1 : k], (j / n) * TAU, 'leg', lengths[loop ? k : k + 1]); });
  const end = rows.at(-1);
  if (dark === null) return end;
  const m = body.leg(side, to, 0, 0); const o = body.leg(side, to, PI, 0);
  const middle = [(m[0] + o[0]) / 2, m[1], m[2]];
  hem(mesh, end, (p) => [middle[0] + (p[0] - middle[0]) * 0.45, p[1] + 0.03 * body.s, middle[2] + (p[2] - middle[2]) * 0.45], dark ?? tone(look(to, 0, 'leg', to), 0.6), true, side > 0);
  return end;
}

/** A skirt or the tail of a coat: rings from the waist down to `to`, shared between the hips and both thighs. */
export function skirtCloth(mesh, body, { high = 1.03, to, out, flare, look, open = null, pleats = 0, dark, split = 0 }) {
  const n = [28, 14, 8][mesh.detail];
  const m = [7, 4, 2][mesh.detail];
  const count = open ? n + 1 : n;
  const hipX = Math.abs(body.at.thigh_right[0]);
  const rows = Array.from({ length: m + 1 }, (_, i) => {
    const v = mix(high, to, i / m);
    return Array.from({ length: count }, (__, j) => {
      const e = open ? open(v) : 0;
      const a = PI / 2 + (open ? mix(e, TAU - e, j / n) : (j / n) * TAU);
      const low = Math.max(v, 0.90);
      const base = body.trunk(low, a, out);
      const t = clamp((0.98 - v) / 0.9, 0, 1);
      const wave = pleats * (cos(j * TAU / 4 * (n === 28 ? 1 : 2)) * 0.012 * t * body.s + 0.012 * sin(a * 5) * t * body.s);
      const grow = flare * t * body.s + wave;
      const p = [base[0] + cos(a) * grow + base[0] * 0.12 * t, body.lift(v), base[2] + sin(a) * grow * 0.85];
      const side = clamp(p[0] / (hipX * 1.1), -1, 1);
      const follow = soft(0.98, 0.72, v) * 0.72;
      const knee = split * soft(0.5, 0.2, v);
      const bind = v > 0.97 ? body.trunkBind(p) : shared([J.hips, 1 - follow, J.thigh_right, follow * (0.5 + side / 2) * (1 - knee), J.thigh_left,
        follow * (0.5 - side / 2) * (1 - knee), J.shin_right, follow * (0.5 + side / 2) * knee, J.shin_left, follow * (0.5 - side / 2) * knee]);
      return mesh.point(p, bind);
    });
  });
  rows.reverse();
  const inside = dark ?? tone(look(to, 0), 0.5);
  mesh.rows(rows, (i, j) => look(mix(to, high, (i + 0.5) / m), PI / 2 + ((j + 0.5) / n) * TAU), !open);
  // The inside can be seen from below and through the front.
  const inner = rows.map((row) => row.map((id) => { const p = mesh.at(id); return mesh.point([p[0] * 0.965, p[1], p[2] * 0.965], mesh.binds[id], 0.55); }));
  if (mesh.detail < 2) { mesh.rows(inner.map((r) => [...r].reverse()), inside, !open); mesh.between(inner[0], mesh.again(rows[0]), inside, !open); }
  if (open) for (const [edge, flip] of [[0, true], [count - 1, false]]) {
    const a = mesh.again(rows.map((row) => row[edge])); const b = mesh.again(inner.map((row) => row[edge]));
    if (flip) mesh.between(a, b, inside, false); else mesh.between(b, a, inside, false);
  }
}

// ---- Hands ----

const FINGERS = [[0.029, 0.066, 0.0098], [0.0095, 0.076, 0.0100], [-0.0095, 0.070, 0.0096], [-0.027, 0.054, 0.0086]]; // place across, length, thickness

/** An open, slightly curled hand. `out` thickens it for gloves. */
export function hand(mesh, body, side, look, { out = 0, dark = tone(look, 0.86), nails = null, cuff = null } = {}) {
  const name = side > 0 ? 'right' : 'left';
  const k = body.armLong * mix(1, body.wide.arms, 0.35) * 1.06 * body.hands;
  const { d, up: top } = body.armFrame(side);
  const wrist = body.at[`hand_${name}`];
  // Inside: x across towards the thumb, y along the fingers, z out of the back of the hand.
  const frame = [0, 0, k, d[0] * k, d[1] * k, 0, top[0] * k, top[1] * k, 0, ...wrist];
  const [palm, fingers, tips, thumb] = ['hand', 'fingers', 'tips', 'thumb'].map((n) => J[`${n}_${name}`]);
  mesh.inside(frame, () => mesh.using({ crease: -2, care: 6 }, () => {
    const n = [10, 6, 4][mesh.detail];
    const ring = (y, across, thick, middle, bend, bind) => Array.from({ length: n }, (_, j) => {
      const a = (j / n) * TAU;
      const c = cos(a); const s = sin(a);
      const flat = 1 / Math.sqrt(Math.sqrt(c * c * c * c + s * s * s * s));
      const r = mix(1, flat, 0.45);
      return mesh.point([middle + c * r * (across + out), y, bend + s * r * (thick + out)], bind);
    });
    const P = rigid(palm);
    // The first ring is the end of the bare arm, so no step shows at the wrist.
    const wristRing = (count) => Array.from({ length: count }, (_, j) => { const p = body.arm(side, 0.528, PI / 2 - (j / count) * TAU, out * k); return mesh.world(p, body.armBind(side, 0.528)); });
    const wristBind = shared([J[`forearm_${name}`], 0.35, palm, 0.65]);
    if (mesh.detail === 2) {
      const rows = [ring(-0.01, 0.026, 0.02, 0, 0, wristBind), ring(0.06, 0.042, 0.018, 0, 0, P), ring(0.15, 0.030, 0.014, 0, -0.012, rigid(fingers))];
      mesh.rows(rows, look); mesh.cap(rows[2], look, true);
      return;
    }
    const rows = [
      wristRing(n), ring(0.012, 0.030, 0.0175, 0.001, 0, P), ring(0.045, 0.041, 0.0165, 0.003, 0.001, P),
      ring(0.082, 0.0425, 0.0145, 0.001, 0.002, P), ring(0.098, 0.040, 0.0105, 0.001, 0.0, shared([palm, 0.6, fingers, 0.4])),
    ];
    mesh.rows(rows, look);
    mesh.cap(rows.at(-1), look, true, [0, 0, 0]);
    // The ball of the thumb.
    const finger = (points, radii, binds, l) => {
      const sides = mesh.detail ? 4 : 5;
      const made = points.map((p, i) => Array.from({ length: sides }, (_, j) => {
        const a = (j / sides) * TAU + PI / sides;
        const next = points[Math.min(i + 1, points.length - 1)]; const last = points[Math.max(i - 1, 0)];
        const lean = (next[2] - last[2]) / (Math.abs(next[1] - last[1]) + 1e-4); const slant = (next[0] - last[0]) / (Math.abs(next[1] - last[1]) + 1e-4);
        const c = cos(a) * (radii[i] + out); const s = sin(a) * (radii[i] + out);
        return mesh.point([p[0] + c, p[1] - s * lean * 0.7 - c * slant * 0.7, p[2] + s], binds[i]);
      }));
      mesh.rows(made, l);
      mesh.cap(made.at(-1), l, true, [0, radii.at(-1) * 0.7 * k * d[1], 0]);
    };
    if (mesh.detail) {
      finger([[0.001, 0.085, 0], [0, 0.13, -0.006], [-0.001, 0.165, -0.022]], [0.030, 0.027, 0.018], [P, rigid(fingers), rigid(tips)], look);
    } else for (const [i, [x, long, r]] of FINGERS.entries()) {
      const spread = x * 0.12;
      const base = 0.088 - Math.abs(x - 0.006) * 0.18;
      const q = (t, drop) => [x + spread * t * 1.4, base + long * t, -drop];
      finger([q(0, -0.001), q(0.20, -0.001), q(0.54, 0.004), q(0.94, 0.019)], [r * 1.04, r * 1.02, r * 0.97, r * 0.80],
        [P, shared([palm, 0.3, fingers, 0.7]), shared([fingers, 0.5, tips, 0.5]), rigid(tips)], i % 2 ? dark : look);
      if (nails) { const [x0, y0] = q(0.84, 0);
        mesh.quad(...[[-1, 0], [1, 0], [0.7, 1], [-0.7, 1]].map(([u, v]) => mesh.point([x0 + u * r * 0.62, y0 + v * r * 1.5, -0.0165 - v * 0.004 + r * 0.92], rigid(tips))), nails); }
    }
    const r = 0.0118;
    finger([[0.020, 0.012, -0.002], [0.036, 0.034, -0.005], [0.051, 0.064, -0.011], [0.056, 0.092, -0.018]], [r * 1.5, r * 1.25, r * 1.02, r * 0.74],
      [P, shared([palm, 0.5, thumb, 0.5]), rigid(thumb), rigid(thumb)], look);
    if (cuff) {
      const a = ring(-0.045, 0.036, 0.031, 0, 0, rigid(J[`forearm_${name}`])); const b = ring(0.004, 0.0335, 0.026, 0, 0, wristBind);
      mesh.rows([a, b], cuff); hem(mesh, a, (p) => between3(p, wrist, 0.2), tone(cuff, 0.6), true, true);
    }
  }));
}
const between3 = (p, q, t) => [mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)];

// ---- Shoes and feet ----

/** Along the foot from the heel: [half width, height of the top, how far to the inside its middle lies]. */
const FOOT = curve([[0, [0.012, 0.050, 0]], [0.03, [0.030, 0.076, 0]], [0.09, [0.036, 0.098, 0]], [0.16, [0.038, 0.098, 0]], [0.28, [0.038, 0.090, 0.001]],
  [0.42, [0.040, 0.074, 0.003]], [0.58, [0.046, 0.060, 0.006]], [0.74, [0.050, 0.050, 0.007]], [0.88, [0.043, 0.042, 0.007]], [0.96, [0.028, 0.034, 0.006]], [1, [0.010, 0.022, 0.005]]]);
const ALONG = [[0, 0.04, 0.12, 0.24, 0.36, 0.48, 0.60, 0.72, 0.84, 0.94, 1], [0, 0.08, 0.25, 0.5, 0.75, 0.95, 1], [0, 0.3, 0.7, 1]];

export function foot(mesh, body, side, { look, sole = null, thick = 0.022, heel = 0, toe = null, out = 0.004, laces = null, stripe = null, bare = false, long = 0.275 }) {
  const name = side > 0 ? 'right' : 'left';
  const k = body.legs * mix(1, body.wide.legs, 0.3) * body.feet;
  const ankle = body.at[`foot_${name}`];
  const turn = side * 0.13;
  const [c, s] = [cos(turn), sin(turn)];
  // x to the outside, y up from the ground, z towards the toes.
  mesh.inside([side * c * k, 0, side * -s * k * 1, 0, k, 0, s * k, 0, c * k, ankle[0], 0, ankle[2]], () => mesh.using({ crease: -2, care: 5 }, () => {
    const joints = [J[`foot_${name}`], J[`toes_${name}`]];
    const bend = (t) => { const b = soft(0.60, 0.74, t); return shared([joints[0], 1 - b, joints[1], b]); };
    const zOf = (t) => (t - 0.24) * long;
    const base = bare ? 0 : thick;
    const n = [8, 6, 4][mesh.detail];
    const list = ALONG[mesh.detail];
    const rows = list.map((t) => {
      const [w, high, inside] = FOOT(t);
      return Array.from({ length: n + 1 }, (_, j) => {
        const a = (j / n) * PI;
        const e = root4(sin(a));
        const top = Math.max(high + out, base + 0.012) + heel * soft(0.5, 0.1, t);
        return mesh.point([-inside + cos(a) * (w + out) * (j === 0 || j === n ? 0.92 : 1), base * 0.8 + (top - base * 0.8) * mix(sin(a), e, 0.35),
          zOf(t) - (sole ? 0.011 * soft(0.8, 1, t) : 0)], bend(t));
      });
    });
    // From the outside over the top to the inside, heel to toe.
    const paint = (i, j) => {
      const t = (list[i] + list[i + 1]) / 2;
      if (toe && t > 0.8) return toe;
      if (stripe && t > 0.34 && t < 0.56 && (j <= 2 || j >= n - 3) && j > 0 && j < n - 1) return stripe;
      return look;
    };
    const turned = rows.map((r) => [...r].reverse());
    mesh.rows(turned, (i, j) => paint(i, n - 1 - j), false);
    mesh.cap(turned.at(-1), toe ?? look, true); // the tip of the toes
    if (!sole) { // bare feet close underneath and have toes
      mesh.rows(rows.map((r) => [r[0], r.at(-1)]), look, false);
      return;
    }
    const m = list.length;
    const outline = [...list.map((t) => [1, t]), ...[...list].reverse().slice(1, -1).map((t) => [-1, t])];
    const layer = (y, more) => outline.map(([sx, t]) => { const [w, , inside] = FOOT(t);
      return mesh.point([-inside + sx * (w + out + more), y + (y > 0 ? heel * soft(0.5, 0.1, t) : 0), zOf(t) + (t === 0 ? -more : t === 1 ? more : 0)], bend(t)); });
    mesh.using({ crease: 0.4 }, () => {
      const low = layer(0, mesh.detail ? 0.002 : 0); const mid = layer(thick * 0.25, 0.0045); const high = layer(thick * 0.98, 0.0035); const lip = layer(thick * 1.08, -0.004);
      const all = mesh.detail ? [low, high] : [low, mid, high, lip];
      // The outline runs from the heel along the outside to the toe and back.
      const read = all.map((r) => [...r].reverse());
      mesh.rows(read.map((r) => [...r].reverse()), (i) => (i === 2 ? tone(sole, 0.7) : sole));
      // Seen from behind, a runner shows the underside at every step.
      mesh.cap(mesh.again(read[0]), tone(sole, 0.82), true);
    });
    if (laces && !mesh.detail) for (let i = 0; i < 4; i++) {
      const t = 0.33 + i * 0.065;
      const [w, high] = FOOT(t);
      box(mesh, [0, high + out + heel, zOf(t)], [w * 1.05, 0.007, 0.007], laces, { round: 0, taper: 0.8, bind: rigid(joints[0]) });
    }
    return m;
  }));
}
const root4 = (x) => Math.sqrt(Math.max(0, x));

export { hem, recolour, shade };
