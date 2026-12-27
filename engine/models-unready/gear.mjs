// What people wear over their clothes and carry on their bodies: hats, glasses, masks, armour, belts and packs. None of
// it is ready, so it stays out of games until `openWardrobe` is called; see unready.mjs.
import { PI, cos, mix, sin } from '../core/maths.mjs';
import { along, hill, soft, unit } from '../core/models/space.mjs';
import { look, tone } from '../core/models/looks.mjs';
import { ball, blade, box, cushion, extrude, hoop, lathe, ribbon, rod, sheet, steps, tube } from '../core/models/shapes.mjs';
import { rigid, shared } from '../core/models/mesh.mjs';
import { J } from '../core/models/person/body.mjs';
import { PACKS, WARDROBE } from '../core/models/person/wear.mjs';

const deg = (d) => (d * PI) / 180;
const FRONT = PI / 2;

// ---- On the head. One unit is the height of the head; see head.mjs. ----

/** A dome over the head from the line `low(a)` up to the crown, with its lower edge turned in. */
function dome(mesh, head, l, low, out, { n = [22, 12, 7][mesh.detail], m = [5, 3, 2][mesh.detail], rim = 0.02, tall = 0, inside = tone(l, 0.4), crease = -2 } = {}) {
  const angles = Array.from({ length: n }, (_, j) => (j / n) * 2 * PI - PI / 2);
  const rows = steps(0, 1, m).slice(0, -1).map((t) => angles.map((a) => {
    const from = low(a);
    const v = mix(from, 1, t);
    const low3 = (1 - v) * (1 - v) * (1 - v);
    const p = head.skin(v - 0.215 * low3 * soft(0.95, -0.35, sin(a)) * 0.8, a, out(a, v, t));
    p[1] += tall * t;
    return mesh.point(p);
  }));
  mesh.using({ crease }, () => {
    mesh.rows(rows, l);
    mesh.cap(rows.at(-1), l, true, [0, (0.075 / m * 4 + tall / m) * head.body.headTall * 0.8, 0]);
  });
  if (mesh.detail < 2 && rim) {
    const inner = angles.map((a) => mesh.point(head.skin(Math.max(0, low(a) + 0.02), a, out(a, low(a), 0) - rim), undefined, 0.5));
    mesh.between(inner, mesh.again(rows[0]), inside);
  }
  return rows[0];
}
const line = (front, side, back) => (a) => { const n = sin(a); return n > 0 ? mix(side, front, n * n * (3 - 2 * n)) : mix(side, back, n * n); };

/** A flat brim that leaves the head at the line and reaches `far(a)` out. */
function brim(mesh, head, l, low, out, far, { from = 0, to = 360, drop = () => 0, thick = 0.014, n = [24, 12, 8][mesh.detail] } = {}) {
  const closed = to - from >= 360;
  const angles = steps(from, to, n).slice(0, closed ? -1 : undefined).map(deg);
  const ring = (t, y) => angles.map((a) => {
    const p = head.skin(low(a), a, out - 0.02);
    const d = far(a) * t;
    return mesh.point([p[0] + cos(a) * d, p[1] + y + drop(a) * t * t, p[2] + sin(a) * d]);
  });
  mesh.using({ crease: 0.5 }, () => {
    const top = [ring(1, 0), ring(0.5, 0.004), ring(0, 0.008)];
    mesh.rows(top, l, closed);
    const under = [ring(0, 0.008 - thick), ring(1, -thick)];
    mesh.rows(under, tone(l, 0.7), closed);
    mesh.between(under[1], top[0], tone(l, 0.9), closed);
  });
}

const HATS = {
  cap(mesh, head, l, c) {
    const low = line(0.72, 0.62, 0.55);
    dome(mesh, head, l, low, (a, v, t) => 0.062 + 0.02 * hill(((t - 0.35) / 0.5) ** 2));
    brim(mesh, head, c.trim, low, 0.062, (a) => 0.30 * Math.sqrt(hill(((a - FRONT) / 1.35) ** 2)), { from: 22, to: 158, drop: (a) => -0.05 - 0.05 * cos(a) * cos(a), n: [12, 7, 4][mesh.detail] });
    if (!mesh.detail) { ball(mesh, [0, 1.075, -0.03], 0.022, c.trim, { sides: 6, tall: 0.6 }); }
  },
  beanie(mesh, head, l, c) {
    const low = line(0.70, 0.56, 0.42);
    dome(mesh, head, l, low, (a, v, t) => 0.066 + 0.03 * hill(((t - 0.5) / 0.6) ** 2), { tall: 0.05 });
    sheet(mesh, (a, v, o) => head.skin(low(a) + v, a, o), steps(0, 2 * PI, [22, 12, 7][mesh.detail]).slice(0, -1), [-0.01, 0.02, 0.10, 0.12],
      (a, v) => (v < 0 || v > 0.11 ? 0.075 : 0.092), c.trim, { closed: true, crease: -2 });
  },
  helmet(mesh, head, l, c) {
    const low = (a) => mix(line(0.69, 0.60, 0.36)(a), 0.34, hill((cos(a) ** 2 < 0.4 ? 1 : (sin(a) + 0.25) / 0.7) ** 2));
    dome(mesh, head, l, low, (a, v, t) => 0.105 + 0.012 * (1 - t));
    sheet(mesh, (a, v, o) => head.skin(low(a) + v, a, o), steps(0, 2 * PI, [22, 12, 7][mesh.detail]).slice(0, -1), [-0.012, 0.022], 0.128, tone(l, 0.72), { closed: true, thick: 0.02 });
    if (mesh.detail === 2) return;
    for (const s of [1, -1]) tube(mesh, [head.skin(0.42, s > 0 ? 0.1 : PI - 0.1, 0.05), head.skin(0.18, s > 0 ? 0.5 : PI - 0.5, 0.02),
      head.skin(0.02, FRONT - s * 0.15, 0.012)], 0.013, tone(l, 0.5), { sides: 4, steps: 2, flat: 0.5 });
    box(mesh, [0, 0.83, 0.475], [0.13, 0.09, 0.05], c.metal);
    for (const s of [1, -1]) box(mesh, [s * 0.475, 0.72, 0.02], [0.03, 0.05, 0.26], tone(l, 0.62));
  },
  hard_hat(mesh, head, l) {
    const low = line(0.72, 0.66, 0.60);
    dome(mesh, head, l, low, () => 0.095);
    brim(mesh, head, l, low, 0.10, (a) => 0.045 + 0.13 * soft(0.3, 0.95, sin(a)), { drop: () => -0.02 });
    if (mesh.detail < 2) for (const x of [-0.08, 0, 0.08]) tube(mesh,
      steps(12, 160, 7).map((g) => { const p = [0, 0.60 + sin(deg(g)) * 0.505, cos(deg(g)) * 0.50 - 0.02]; return [x, p[1] - Math.abs(x) * 0.1, p[2]]; }), 0.022, l, { sides: 5, steps: 1 });
  },
  knight(mesh, head, l, c) {
    const low = line(0.02, 0.06, 0.20);
    dome(mesh, head, l, low, (a, v) => 0.055 + 0.055 * hill(((v - 0.25) / 0.5) ** 2) * soft(0.2, 1, sin(a)), { m: [8, 4, 3][mesh.detail] });
    const dark = look([14, 14, 18], 'plain', { shine: 10 });
    const face = (a, v, o) => head.skin(v, a, o);
    sheet(mesh, face, steps(deg(28), deg(152), 10), [0.435, 0.485], 0.118, dark);
    sheet(mesh, face, steps(deg(20), deg(160), 12), [0.49, 0.54], 0.128, tone(l, 1.12), { thick: 0.03 });
    sheet(mesh, face, [deg(86), deg(90), deg(94)], [0.06, 0.25, 0.43], 0.150, tone(l, 1.12), { thick: 0.05 });
    if (!mesh.detail) for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const a = 90 + s * (12 + (i % 3) * 9); const v = 0.16 + Math.floor(i / 3) * 0.09;
      sheet(mesh, face, [deg(a - 1.6), deg(a + 1.6)], [v, v + 0.05], 0.122, dark); }
    const n = [8, 4, 2][mesh.detail];
    for (let i = 0; i < n; i++) { const g = deg(mix(35, 175, i / (n - 1))); const o = [0, sin(g), cos(g)]; const p = [0, 0.56 + sin(g) * 0.45, cos(g) * 0.46 - 0.03];
      blade(mesh, [p, along(p, o, 0.16), along(along(p, o, 0.27), [0, -0.1, -1], 0.12)], 0.20, 0.05, tone(c.trim, i % 2 ? 0.92 : 1), { hint: [1, 0, 0], root: 0.8, tip: 0.15, steps: 1 }); }
  },
  crown(mesh, head, l, c) {
    const n = [20, 10, 6][mesh.detail];
    const angles = steps(0, 2 * PI, n).slice(0, -1);
    const at = (a, y, o) => [cos(a) * (0.37 + o), 0.80 + y, sin(a) * (0.41 + o) - 0.035];
    const ring = (y, o, spike = 0) => angles.map((a, i) => mesh.point(at(a, y + (i % 2 ? 0 : spike), o)));
    mesh.using({ crease: 0.55 }, () => {
      const out = [ring(0, 0.012), ring(0.035, 0.024), ring(0.09, 0.014), ring(0.15, 0.03, 0.11)];
      mesh.rows(out, (i) => (i === 0 ? tone(l, 1.1) : l));
      mesh.between(out[3], ring(0.02, 0.0), tone(l, 0.7));
    });
    if (!mesh.detail) angles.forEach((a, i) => {
      if (i % 2 === 0) { ball(mesh, at(a, 0.27, 0.035), 0.022, c.trim, { sides: 6 }); } else ball(mesh, at(a, 0.075, 0.022), 0.018, c.trim, { sides: 6 }); });
  },
  wide_hat(mesh, head, l, c) {
    const low = line(0.72, 0.67, 0.62);
    dome(mesh, head, l, low, (a, v, t) => 0.065 + 0.03 * t - 0.05 * hill((cos(a) / 0.4) ** 2) * t, { tall: 0.16, crease: 0.2 });
    sheet(mesh, (a, v, o) => head.skin(low(a) + v, a, o), steps(0, 2 * PI, [22, 12, 7][mesh.detail]).slice(0, -1), [0.01, 0.075], 0.078, c.trim, { closed: true, thick: 0.02 });
    brim(mesh, head, l, low, 0.07, () => 0.33, { drop: (a) => 0.16 * cos(a) * cos(a) - 0.05 * sin(a) * sin(a), n: [28, 14, 8][mesh.detail] });
  },
  wizard(mesh, head, l, c) {
    const low = line(0.74, 0.68, 0.62);
    brim(mesh, head, l, low, 0.06, () => 0.32, { drop: (a) => -0.05 + 0.03 * sin(a * 3), n: [28, 14, 8][mesh.detail] });
    tube(mesh, [[0, 0.66, -0.03], [0, 0.86, -0.03], [0, 1.10, -0.05], [0.02, 1.36, -0.10], [0.05, 1.56, -0.22], [0.08, 1.62, -0.38]],
      [0.485, 0.43, 0.31, 0.19, 0.09, 0.015], l, { sides: 16, steps: 2 });
    tube(mesh, [[0, 0.745, -0.03], [0, 0.83, -0.03]], [0.480, 0.452], c.trim, { sides: 16, steps: 1, caps: false });
    if (!mesh.detail) box(mesh, [0, 0.79, 0.44], [0.13, 0.12, 0.03], c.metal);
  },
  hood(mesh, head, l) {
    // Open round the face, deep behind it, falling to the shoulders.
    const n = [16, 8, 5][mesh.detail]; const m = [7, 4, 3][mesh.detail];
    const rows = steps(0, 1, m).map((t) => steps(-1, 1, n).map((x) => { // t from the face to the back, x from one shoulder over the top to the other
      const g = x * PI * 0.80;
      const wide = mix(0.44, 0.40, t); const tall = mix(0.60, 0.50, t);
      const back = t * t * 0.62;
      const close = 1 - 0.85 * soft(0.72, 1, t);
      return mesh.point([sin(g) * wide * close,
        0.50 + cos(g) * tall * close + (t > 0.6 ? -0.06 * (t - 0.6) : 0) + (cos(g) < 0 ? cos(g) * 0.22 : 0.03 * hill((x / 0.5) ** 2) * (1 - t)),
        0.36 - back * 1.35 - 0.10 * Math.abs(x) * (1 - t)], cos(g) < -0.55 ? shared([J.head, 0.5, J.chest, 0.5]) : undefined);
    }));
    mesh.using({ crease: -2 }, () => {
      mesh.rows(rows, l, false);
      if (mesh.detail < 2) {
        const inner = rows.map((r) => r.map((id) => { const p = mesh.at(id); const m0 = head.body.at.head;
          return mesh.world([p[0] * 0.93, p[1] - 0.012 * head.body.s, p[2] + (p[2] < m0[2] ? 0.012 : -0.004) * head.body.s], mesh.binds[id]); }));
        mesh.rows(inner.map((r) => [...r].reverse()), tone(l, 0.45), false);
        tube(mesh, rows[0].filter((_, i) => i % 2 === 0).map((id) => { const p = mesh.at(id); const H = head.body.headTall;
          return [p[0] / H, (p[1] - head.body.chin) / H, (p[2] - head.body.at.head[2] - 0.006 * head.body.s) / H]; }), 0.024, tone(l, 0.92), { sides: 6, steps: 2 });
      }
    });
  },
  bandana(mesh, head, l) {
    const low = line(0.70, 0.58, 0.44);
    dome(mesh, head, l, low, (a, v) => 0.03 + 0.03 * soft(0.6, 0.9, v));
    if (mesh.detail === 2) return;
    for (const s of [1, -1]) blade(mesh, [head.skin(0.50, -FRONT, 0.03), [s * 0.10, 0.36, -0.56], [s * 0.13, 0.14, -0.60]], 0.11, 0.02, l, { hint: [0, 0, -1], tip: 0.5 });
    ball(mesh, head.skin(0.50, -FRONT, 0.04), 0.05, l, { sides: 7 });
  },
  headset(mesh, head, l, c) {
    tube(mesh, steps(-1, 1, 8).map((x) => [sin(x * 1.75) * 0.43, 0.60 + cos(x * 1.75) * 0.50, -0.03]), 0.028, l, { sides: 6, steps: 1, flat: 1.6, hint: [0, 0, 1] });
    for (const s of [1, -1]) mesh.inside([0, 1, 0, -s, 0, 0, 0, 0, 1, s * 0.33, 0.43, -0.03],
      () => { rod(mesh, [0, -0.115, 0], 0.105, 0.10, l, { round: 0.02, sides: 12 }); rod(mesh, [0, -0.135, 0], 0.06, 0.03, c.trim, { sides: 10 }); });
    if (mesh.detail < 2) { tube(mesh, [[0.43, 0.36, 0.02], [0.40, 0.22, 0.24], [0.20, 0.16, 0.44]], 0.011, l, { sides: 5, steps: 3 });
      ball(mesh, [0.19, 0.16, 0.45], 0.03, tone(l, 0.6), { sides: 7 }); }
  },
  grille(mesh, head, l, c) { // a batter's helmet with bars in front of the face
    const low = line(0.70, 0.36, 0.40);
    dome(mesh, head, l, low, () => 0.09);
    brim(mesh, head, l, low, 0.095, (a) => 0.21 * hill(((a - FRONT) / 1.3) ** 2), { from: 20, to: 160, drop: () => -0.05, n: [12, 7, 4][mesh.detail] });
    const bars = mesh.detail ? [0.10, 0.30] : [0.06, 0.19, 0.33];
    if (mesh.detail === 2) return;
    for (const y of bars) tube(mesh, steps(6, 174, 8).map((g) => [cos(deg(g)) * 0.45, y + 0.03 * sin(deg(g)), sin(deg(g)) * 0.60 - 0.02]), 0.013, c.metal, { sides: 4, steps: 1 });
    for (const g of [55, 90, 125]) tube(mesh,
      [[cos(deg(g)) * 0.45, bars[0], sin(deg(g)) * 0.60 - 0.01], [cos(deg(g)) * 0.45, bars.at(-1) + 0.03, sin(deg(g)) * 0.60 - 0.01]], 0.011, c.metal, { sides: 4, steps: 1 });
  },
  space(mesh, head, l, c) { // a round helmet with a dark window
    const n = [20, 12, 7][mesh.detail];
    ball(mesh, [0, 0.50, -0.02], 0.62, l, { sides: n, tall: 1.02 });
    const window = (a, v, o) => { const g = v * PI / 2; return [cos(a) * cos(g) * (0.62 + o), 0.50 + sin(g) * (0.63 + o), sin(a) * cos(g) * (0.62 + o) - 0.02]; };
    sheet(mesh, window, steps(deg(28), deg(152), 10), steps(-0.34, 0.42, 6), 0.016, c.glass, { thick: 0.03, edge: c.trim, crease: -2 });
    lathe(mesh, [0, -0.12, -0.02], [[0.40, 0], [0.46, 0.03], [0.46, 0.09], [0.40, 0.12]], c.trim, { sides: n });
  },
};
/** Hats that hide the whole head, face and all. */
const FULL_HATS = ['knight', 'space'];
/** Hair that stands too high for a hat lies flat under it. */
const UNDER_HAT = { short: 'shaved', spiky: 'shaved', curly: 'shaved', afro: 'shaved', mohawk: 'shaved', topknot: 'shaved', bun: 'shaved', side_part: 'shaved' };

function wearOnHead(mesh, head) {
  const { model, body } = head;
  const { wear } = model;
  const H = body.headTall;
  const c = { trim: look(model.trim, 'cloth', { wear }), metal: look('#b9c0c8', 'metal', { wear }), glass: look('#1a2430', 'glass') };
  const material = { knight: 'steel', helmet: 'plastic', hard_hat: 'painted', crown: 'steel', headset: 'plastic', grille: 'painted', space: 'painted', wide_hat: 'leather' }[model.hat] ?? 'cloth';
  const l = look(model.hat_colour, material, { wear });
  mesh.inside([H, 0, 0, 0, H, 0, 0, 0, H, 0, body.chin, body.at.head[2] + 0.006 * body.s], () => mesh.using({ bind: rigid(J.head), care: 5 }, () => {
    if (model.hat !== 'none') HATS[model.hat](mesh, head, l, c);
    if (FULL_HATS.includes(model.hat)) return;
    if (model.mask !== 'none') MASKS[model.mask](mesh, head, look(model.mask_colour, model.mask === 'gas' ? 'rubber' : model.mask === 'skull' ? 'bone' : 'cloth', { wear }), c);
    if (model.glasses !== 'none') glasses(mesh, head, c);
  }));
}

const face = (head) => (a, v, o) => head.skin(v, a, o);
const MASKS = {
  cloth(mesh, head, l) {
    sheet(mesh, face(head), steps(deg(4), deg(176), 14), [0.0, 0.05, 0.12, 0.20, 0.27, 0.345],
      (a, v) => 0.018 + 0.028 * hill(((v - 0.16) / 0.2) ** 2) * soft(0.5, 1, sin(a)), l, { thick: 0.016, crease: -2 });
  },
  bandit(mesh, head, l) {
    sheet(mesh, face(head), steps(deg(0), deg(180), 14), [0.0, 0.08, 0.16, 0.25, 0.33], (a, v) => 0.026 + 0.05 * soft(0.3, 0.05, v) * soft(0.5, 1, sin(a)), l, { thick: 0.02, crease: -2 });
    if (mesh.detail < 2) blade(mesh, [[0, 0.10, 0.42], [0, -0.06, 0.42], [0, -0.22, 0.34]], 0.40, 0.03, l, { hint: [0, 0, 1], root: 1, tip: 0.02, belly: 0.1 });
  },
  gas(mesh, head, l, c) {
    sheet(mesh, face(head), steps(deg(0), deg(180), 14), [0.0, 0.08, 0.18, 0.28, 0.40, 0.52, 0.60],
      (a, v) => 0.035 + 0.04 * hill(((v - 0.2) / 0.18) ** 2) * soft(0.7, 1, sin(a)), l, { thick: 0.03, crease: -2 });
    const tilt = (x, y, z, dx) => { const d = unit([dx, -0.15, 1]); return [d[2], 0, -d[0], d[0], d[1], d[2], 0, 1, 0, x, y, z]; };
    for (const s of [1, -1]) {
      mesh.inside(tilt(s * 0.155, 0.455, 0.36, s * 0.3), () => rod(mesh, [0, 0, 0], 0.105, 0.045, c.metal, { sides: 14, round: 0.012 }));
      mesh.inside(tilt(s * 0.155, 0.455, 0.378, s * 0.3), () => rod(mesh, [0, 0, 0], 0.082, 0.036, c.glass, { sides: 14, round: 0.012 }));
      mesh.inside(tilt(s * 0.16, 0.13, 0.32, s * 0.95), () => rod(mesh, [0, 0, 0], 0.085, 0.14, tone(l, 0.8), { sides: 12, round: 0.02 }));
    }
    mesh.inside(tilt(0, 0.16, 0.40, 0), () => rod(mesh, [0, 0, 0], 0.075, 0.09, c.metal, { sides: 12, round: 0.015 }));
  },
  skull(mesh, head, l) {
    sheet(mesh, face(head), steps(deg(8), deg(172), 14), [0.0, 0.07, 0.14, 0.20, 0.27, 0.36, 0.46, 0.56, 0.68, 0.76], 0.024, l, { thick: 0.024, crease: -2 });
    const dark = look([18, 14, 16], 'plain', { shine: 10 });
    for (const s of [1, -1]) { ball(mesh, [s * 0.155, 0.45, head.faceZ(0.155, 0.45) + 0.005], 0.092, dark, { sides: 12, tall: 0.9, wide: 0.45 });
      ball(mesh, [s * 0.155, 0.45, head.faceZ(0.155, 0.45) + 0.05], 0.022, look('#ff5a3a', 'glow'), { sides: 6 }); }
    blade(mesh, [[0, 0.33, head.faceZ(0, 0.33) + 0.02], [0, 0.24, head.faceZ(0, 0.25) + 0.028]], 0.10, 0.012, dark, { root: 0.3, belly: 0.9, tip: 1 });
    if (!mesh.detail) for (let i = -4; i <= 4; i++) box(mesh, [i * 0.032, 0.165, head.faceZ(i * 0.032, 0.165) + 0.026], [0.008, 0.075, 0.02], dark, { round: 0 });
  },
};

function glasses(mesh, head, c) {
  const { model, eyeY } = head;
  const kind = model.glasses;
  const frame = look(model.trim, 'plastic');
  const z = head.faceZ(0, eyeY + 0.01) + 0.035;
  if (kind === 'visor') {
    sheet(mesh, face(head), steps(deg(2), deg(178), 14), [eyeY - 0.06, eyeY + 0.02, eyeY + 0.09], 0.062, look(model.trim, 'glow', { glow: 150 }),
      { thick: 0.03, edge: look('#20242c', 'plastic'), crease: -2 });
    return;
  }
  if (kind === 'goggles') {
    sheet(mesh, face(head), steps(0, 2 * PI, 20).slice(0, -1), [eyeY - 0.01, eyeY + 0.06], 0.05, frame, { thick: 0.02, closed: true });
    sheet(mesh, face(head), steps(deg(32), deg(148), 10), [eyeY - 0.09, eyeY - 0.03, eyeY + 0.06, eyeY + 0.12], 0.088, look('#30353c', 'rubber'), { thick: 0.07, crease: -2 });
    sheet(mesh, face(head), steps(deg(38), deg(142), 10), [eyeY - 0.065, eyeY + 0.015, eyeY + 0.095], 0.096, look('#e08a30', 'glass'), { thick: 0.012, crease: -2 });
    return;
  }
  if (mesh.detail === 2 && kind !== 'shades') return;
  for (const s of [1, -1]) {
    const x = s * 0.155;
    const place = [1, 0, -s * 0.22, 0, 1, 0, s * 0.22, 0, 1, x, eyeY - 0.005, z - 0.02];
    mesh.inside(place, () => {
      if (kind === 'round') hoop(mesh, [0, 0, 0], 0.108, 0.010, frame, { sides: 18, round: 5 });
      if (kind === 'square') { for (const [px, py, w, h] of [[0, 0.075, 0.25, 0.022], [0, -0.075, 0.25, 0.016], [0.118, 0, 0.018, 0.16],
        [-0.118, 0, 0.018, 0.16]]) box(mesh, [px, py, 0], [w, h, 0.02], frame, { round: 0.004 }); }
      if (kind === 'shades') extrude(mesh, [[-0.128, 0.068], [-0.130, 0.0], [-0.094, -0.078], [0.0, -0.092], [0.094, -0.078], [0.130, 0.0], [0.128, 0.068]], 0.022,
        look('#14161c', 'glass'), { bevel: 0.006 });
    });
    tube(mesh, [[s * 0.268, eyeY + 0.04, z - 0.055], [s * 0.352, eyeY + 0.035, 0.14], [s * 0.352, eyeY + 0.02, 0.0]], 0.010, frame, { sides: 4, steps: 2 });
  }
  tube(mesh, [[0.05, eyeY + 0.03, z], [0, eyeY + 0.042, z + 0.012], [-0.05, eyeY + 0.03, z]], 0.010, frame, { sides: 4, steps: 2 });
}

// ---- On the body, in metres. ----

const trunkOf = (body) => (a, v, o) => body.trunk(v, a, o);
const follow = (body) => (a, v, p) => body.trunkBind(p);
const armOf = (body, side) => (a, l, o) => body.arm(side, l, a, o);
const legOf = (body, side) => (a, v, o) => body.leg(side, v, a, o);
const round = (mesh) => steps(0, 2 * PI, [20, 12, 8][mesh.detail]).slice(0, -1);

/** A plate on an arm: from one length to another, over the top from the front to the back. */
function armPlate(mesh, body, side, from, to, reach, out, l, o = {}) {
  const bind = o.bind ?? ((a, len) => body.armBind(side, len));
  sheet(mesh, armOf(body, side), steps(-reach, reach, 6), steps(from, to, 3), out, l, { thick: 0.012 * body.s, bind, flip: side > 0, ...o });
}
function legPlate(mesh, body, side, from, to, reach, out, l, o = {}) {
  sheet(mesh, legOf(body, side), steps(FRONT - reach, FRONT + reach, 6), steps(from, to, 4), out, l, { thick: 0.012 * body.s, bind: (a, v) => body.legBind(side, v), ...o });
}
function pauldron(mesh, body, side, l, big = 1) {
  const s = body.s; const name = side > 0 ? 'right' : 'left';
  const bind = shared([J[`shoulder_${name}`], 0.6, J[`collar_${name}`], 0.4]);
  const plate = (from, to, stand, paint) => sheet(mesh, armOf(body, side), steps(-1.75, 1.75, 8), steps(from, to, 4),
    (a, len) => (stand + 0.018 * big * hill(((len - from) / (to - from) - 0.35) ** 2)) * s, paint, { thick: 0.014 * s, bind, flip: side > 0, crease: 0.1 });
  plate(0.055, 0.17 + 0.02 * big, 0.028, tone(l, 0.85));
  plate(-0.045, 0.115 + 0.02 * big, 0.036 * big, l);
}

const ARMOUR = {
  tactical(mesh, body, l, c) {
    const s = body.s; const t = trunkOf(body); const bind = follow(body);
    const f = [deg(42), deg(56), deg(72), deg(90), deg(108), deg(124), deg(138)];
    sheet(mesh, t, f, [1.10, 1.17, 1.25, 1.33, 1.40, 1.435], (a, v) => (0.040 + 0.006 * hill(((v - 1.25) / 0.2) ** 2)) * s, l, { thick: 0.03 * s, bind });
    sheet(mesh, t, f.map((a) => a - PI), [1.08, 1.17, 1.27, 1.37, 1.44], 0.040 * s, l, { thick: 0.03 * s, bind });
    sheet(mesh, t, round(mesh), [1.10, 1.21], 0.026 * s, tone(l, 0.85), { closed: true, thick: 0.01 * s, bind });
    for (const x of [1, -1]) ribbon(mesh, t, [[FRONT - x * 0.52, 1.42], [FRONT - x * 0.62, 1.462], [x > 0 ? 0.0 : PI, 1.462], [-FRONT + x * 0.60, 1.44]], 0.045 * s, 0.030 * s, tone(l, 0.8), { bind });
    if (mesh.detail === 2) return;
    // Pouches in a row, a radio and a patch.
    const pouch = (a, v, w, h, d, paint) => { const p = t(a, v, 0.044 * s); const n = unit([p[0], 0, p[2]]);
      mesh.inside([n[2], 0, -n[0], 0, 1, 0, n[0], 0, n[2], ...p],
      () => { box(mesh, [0, 0, d / 2], [w, h, d], paint, { round: 0.006 * s, taper: [0.96, 0.9], bind: rigid(J.belly) });
      box(mesh, [0, h * 0.36, d / 2 + 0.003 * s], [w * 1.04, h * 0.34, d], tone(paint, 0.88), { round: 0.004 * s, bind: rigid(J.belly) }); }); };
    for (const x of [-1, 0, 1]) pouch(FRONT + x * 0.42, 1.145, 0.062 * s, 0.10 * s, 0.03 * s, tone(l, 0.92));
    pouch(FRONT + 0.52, 1.34, 0.045 * s, 0.095 * s, 0.03 * s, look('#23262b', 'plastic'));
    if (!mesh.detail) { const p = t(FRONT + 0.52, 1.39, 0.06 * s); tube(mesh, [p, along(p, [0, 1, 0], 0.12 * s)], 0.004 * s, look('#15171a', 'rubber'), { sides: 4, steps: 1, bind: rigid(J.chest) }); }
    sheet(mesh, t, [FRONT - 0.44, FRONT - 0.30, FRONT - 0.18], [1.33, 1.37], 0.049 * s, c.trim, { thick: 0.006 * s, bind });
    for (const side of [1, -1]) legPlate(mesh, body, side, 0.43, 0.55, 0.85, (a, v) => (0.026 + 0.012 * hill(((v - 0.49) / 0.07) ** 2)) * s, look('#2b2e33', 'plastic'),
      { bind: rigid(J[side > 0 ? 'knee_right' : 'knee_left']), crease: -2 });
  },
  knight(mesh, body, l, c) {
    const s = body.s; const t = trunkOf(body); const bind = follow(body);
    sheet(mesh, t, round(mesh), [1.055, 1.10, 1.17, 1.26, 1.35, 1.42, 1.47, 1.50],
      (a, v) => (0.030 + 0.012 * hill(((v - 1.27) / 0.2) ** 2) * Math.max(0, sin(a)) - 0.01 * soft(1.4, 1.5, v)) * s, l, { closed: true, bind, crease: -2 });
    sheet(mesh, t, [FRONT - 0.05, FRONT, FRONT + 0.05], [1.07, 1.2, 1.33, 1.43], (a) => (a === FRONT ? 0.060 : 0.040) * s, tone(l, 1.1), { bind, crease: 0.2 });
    // Hoops of steel over the hips.
    [[0.985, 1.065, 0.036], [0.915, 1.0, 0.044],
      [0.85, 0.935, 0.054]].forEach(([a, b, o], i) => sheet(mesh, t, round(mesh), [a, b], (x, v) => (o + (b - v) * 0.12) * s, tone(l, i % 2 ? 0.92 : 1),
      { closed: true, thick: 0.012 * s, bind: i === 2 ? (x, v, p) => shared([J.hips, 0.7, J[p[0] > 0 ? 'hip_right' : 'hip_left'], 0.3]) : bind }));
    for (const side of [1, -1]) {
      pauldron(mesh, body, side, l, 1.15);
      armPlate(mesh, body, side, 0.245, 0.33, 2.2, 0.028 * s, tone(l, 0.9), { bind: rigid(J[side > 0 ? 'elbow_right' : 'elbow_left']), crease: -2 });
      sheet(mesh, armOf(body, side), round(mesh), [0.34, 0.42, 0.52], (a, v) => (0.014 + (v > 0.5 ? 0.012 : 0)) * s, l,
        { closed: true, thick: 0.01 * s, flip: side > 0, bind: (a, v) => body.armBind(side, v) });
      legPlate(mesh, body, side, 0.56, 0.76, 1.3, 0.024 * s, l);
      legPlate(mesh, body, side, 0.43, 0.56, 1.35, (a, v) => (0.024 + 0.018 * hill(((v - 0.495) / 0.08) ** 2)) * s, tone(l, 1.05),
        { bind: rigid(J[side > 0 ? 'knee_right' : 'knee_left']), crease: -2 });
      sheet(mesh, legOf(body, side), round(mesh), [0.09, 0.20, 0.32, 0.43], (a, v) => (v < 0.1 ? 0.022 : 0.014) * s, l, { closed: true, bind: (a, v) => body.legBind(side, v), crease: -2 });
    }
    c.done = true;
  },
  plates(mesh, body, l, c) { // hard shells with a light strip, for the future
    const s = body.s; const t = trunkOf(body); const bind = follow(body);
    const glow = look(c.model.trim, 'glow');
    for (const x of [1, -1]) {
      const us = [0.10, 0.35, 0.62, 0.92, 1.15].map((u) => FRONT - x * u).sort((a, b) => a - b);
      sheet(mesh, t, us, [1.225, 1.27, 1.34, 1.40, 1.44], (a, v) => (0.032 + 0.018 * hill(((v - 1.33) / 0.13) ** 2)) * s, l, { thick: 0.024 * s, bind });
      const back = [0.08, 0.4, 0.75, 1.1].map((u) => -FRONT + x * u).sort((a, b) => a - b);
      sheet(mesh, t, back, [1.20, 1.30, 1.40, 1.45], 0.034 * s, l, { thick: 0.024 * s, bind });
      const low = [0.08, 0.3, 0.55].map((u) => FRONT - x * u).sort((a, b) => a - b);
      sheet(mesh, t, low, [1.09, 1.14, 1.195], 0.024 * s, tone(l, 0.8), { thick: 0.016 * s, bind });
      pauldron(mesh, body, x, l, 1.0);
      armPlate(mesh, body, x, 0.33, 0.50, 1.5, 0.026 * s, l);
      armPlate(mesh, body, x, 0.36, 0.47, 0.10, 0.034 * s, glow);
      legPlate(mesh, body, x, 0.57, 0.77, 1.1, 0.024 * s, l);
      legPlate(mesh, body, x, 0.43, 0.555, 1.1, (a, v) => (0.022 + 0.018 * hill(((v - 0.495) / 0.08) ** 2)) * s, tone(l, 0.85), { bind: rigid(J[x > 0 ? 'knee_right' : 'knee_left']), crease: -2 });
      legPlate(mesh, body, x, 0.13, 0.41, 1.2, 0.022 * s, l);
      legPlate(mesh, body, x, 0.20, 0.36, 0.09, 0.030 * s, glow);
    }
    sheet(mesh, t, [FRONT - 0.16, FRONT, FRONT + 0.16], [1.28, 1.31, 1.34], 0.058 * s, glow, { thick: 0.02 * s, bind, edge: tone(l, 0.5) });
  },
  leg_pads(mesh, body, l, c) { // for batters and keepers
    const s = body.s;
    for (const side of [1, -1]) {
      const n = J[side > 0 ? 'shin_right' : 'shin_left'];
      legPlate(mesh, body, side, 0.09, 0.44, 1.35, (a) => (0.030 + 0.018 * (1 + cos((a - FRONT) * 9)) * 0.5) * s, l, { thick: 0.026 * s, bind: rigid(n), crease: -2 });
      legPlate(mesh, body, side, 0.44, 0.535, 1.45, (a, v) => (0.040 + 0.022 * hill(((v - 0.49) / 0.06) ** 2)) * s, l,
        { thick: 0.03 * s, bind: rigid(J[side > 0 ? 'knee_right' : 'knee_left']), crease: -2 });
      legPlate(mesh, body, side, 0.535, 0.65, 1.15, 0.034 * s, l, { thick: 0.024 * s, bind: rigid(J[side > 0 ? 'thigh_right' : 'thigh_left']) });
      for (const v of [0.17, 0.37]) sheet(mesh, legOf(body, side), round(mesh), [v, v + 0.028], 0.022 * s, c.trim, { closed: true, thick: 0.006 * s, bind: rigid(n) });
    }
  },
};
function wearArmour(mesh, body, model) {
  if (model.armour === 'none') return;
  const material = { tactical: 'cloth', knight: 'steel', plates: 'painted', leg_pads: 'cloth' }[model.armour];
  ARMOUR[model.armour](mesh, body, look(model.armour_colour, material, { wear: model.wear }), { trim: look(model.trim, 'cloth', { wear: model.wear }), model });
}

/** `out` is how far the clothes stand off the body at the back. */
const MORE_PACKS = {
  satchel(mesh, body, l, c, out) {
    const s = body.s; const t = trunkOf(body); const bind = rigid(J.hips);
    ribbon(mesh, t, [[FRONT + 0.55, 1.455], [FRONT + 0.2, 1.33], [FRONT - 0.4, 1.17], [0.35, 1.03]], 0.034 * s, out + 0.012 * s, c.trim, { bind: follow(body), fine: 4 });
    ribbon(mesh, t, [[PI + 1.05, 1.455], [PI + 1.45, 1.33], [-1.1, 1.17], [-0.35, 1.03]].map(([a, v]) => [a > PI ? a - 2 * PI : a, v]), 0.034 * s, out + 0.012 * s,
      c.trim, { bind: follow(body), fine: 4 });
    const p = t(0, 0.93, out + 0.045 * s);
    cushion(mesh, p, [0.09 * s, 0.22 * s, 0.27 * s], l, { round: 0.03 * s, steps: 1, bind });
    box(mesh, [p[0] + 0.012 * s, p[1] + 0.045 * s, p[2]], [0.09 * s, 0.15 * s, 0.28 * s], tone(l, 0.9), { round: 0.012 * s, bind });
    box(mesh, [p[0] + 0.06 * s, p[1] - 0.02 * s, p[2]], [0.012 * s, 0.03 * s, 0.03 * s], c.metal, { bind });
  },
  quiver(mesh, body, l, c, out) {
    const s = body.s; const t = trunkOf(body); const bind = rigid(J.chest);
    const p = t(-FRONT, 1.12, out + 0.06 * s);
    const up = unit([0.42, 1, -0.05]); const side = unit([1, -0.42, 0]);
    mesh.inside([...side, ...up, side[1] * up[2] - side[2] * up[1], side[2] * up[0] - side[0] * up[2], side[0] * up[1] - side[1] * up[0], p[0] - 0.09 * s, p[1], p[2]], () => {
      lathe(mesh, [0, 0, 0], [[0.036 * s, 0], [0.048 * s, 0.02 * s], [0.052 * s, 0.36 * s], [0.058 * s, 0.37 * s], [0.058 * s, 0.40 * s], [0.048 * s, 0.40 * s],
        [0.044 * s, 0.34 * s]], (i) => (i > 1 && i < 5 ? c.trim : i >= 5 ? tone(l, 0.4) : l), { sides: 12, bind });
      const shafts = mesh.detail ? 3 : 6;
      for (let i = 0; i < shafts; i++) {
        const [x, z] = [cos(i * 2.4) * 0.026 * s, sin(i * 2.4) * 0.026 * s]; const h = (0.50 + 0.03 * sin(i * 5)) * s;
        rod(mesh, [x, 0.1 * s, z], 0.0045 * s, h - 0.1 * s, look('#c9a26a', 'wood'), { sides: 5, round: 0, bind });
        for (const g of [0, 1, 2]) { const a = g * 2.1 + i;
          mesh.inside([cos(a), 0, sin(a), 0, 1, 0, -sin(a), 0, cos(a), x, h - 0.075 * s, z], () => box(mesh, [0.012 * s, 0.03 * s, 0], [0.02 * s, 0.07 * s, 0.002 * s], c.trim, { round: 0, bind })); }
      }
    });
    ribbon(mesh, t, [[FRONT - 0.62, 1.455], [FRONT - 0.1, 1.33], [FRONT + 0.6, 1.17], [PI - 0.1, 1.06]], 0.032 * s, out + 0.012 * s, c.trim, { bind: follow(body), fine: 4 });
  },
  cape(mesh, body, l, c, out) {
    const s = body.s;
    const n = [14, 8, 4][mesh.detail]; const m = [8, 5, 3][mesh.detail];
    const rows = steps(0, 1, m).map((t) => steps(-1, 1, n).map((x) => {
      const v = mix(1.475, 0.16, t);
      const wide = mix(1.35, 0.98, soft(0, 0.3, t));
      const p = body.trunk(Math.max(v, 1.28), -FRONT + x * wide, out + 0.022 * s);
      const fold = (0.020 * cos(x * 14) + 0.012 * sin(x * 9 + 1)) * t * s;
      const q = [p[0] * (1 + t * 0.55), body.lift(v), Math.min(p[2], mix(p[2], body.trunk(1.28, -FRONT, out)[2] - 0.05 * s, soft(0.1, 0.5, t))) - t * 0.13 * s + fold + 0.10 * s * t * x * x];
      const sway = soft(0.12, 0.9, t);
      return mesh.point(q, shared([J.chest, 1 - sway, J.cape, sway]));
    }));
    mesh.using({ crease: -2 }, () => {
      const read = [...rows].reverse();
      const from = mesh.triangles;
      mesh.rows(read, l, false);
      if (mesh.detail < 2) mesh.bothSides(from); else mesh.bothSides(from);
    });
    if (mesh.detail < 2) { // a collar of cloth that holds it
      tube(mesh, steps(-1, 1, 8).map((x) => body.trunk(1.475 - 0.055 * hill((x / 1) ** 2 > 1 ? 1 : (Math.abs(x) - 1) ** 2), -FRONT + x * 2.6, out + 0.018 * s)),
        (t) => 0.026 * s * (0.65 + 0.5 * sin(t * PI)), l, { sides: 7, steps: 2, bind: rigid(J.chest) });
      for (const x of [1, -1]) ball(mesh, body.trunk(1.425, FRONT + x * 0.50, out + 0.02 * s), 0.020 * s, c.metal, { sides: 8, bind: rigid(J.chest) });
    }
  },
  tank(mesh, body, l, c, out) {
    const s = body.s; const t = trunkOf(body); const bind = rigid(J.chest);
    const z = t(-FRONT, 1.25, out)[2] - 0.075 * s; const y = body.lift(1.08);
    for (const x of mesh.detail === 2 ? [0] : [1, -1]) lathe(mesh, [x * 0.075 * s, y, z],
      [[0, -0.01 * s], [0.05 * s, 0.01 * s], [0.066 * s, 0.05 * s], [0.066 * s, 0.30 * s], [0.05 * s, 0.35 * s], [0.02 * s, 0.37 * s], [0.02 * s, 0.40 * s],
      [0, 0.40 * s]], (i) => (i > 4 ? c.metal : l), { sides: 14, bind });
    box(mesh, [0, y + 0.20 * s, z + 0.055 * s], [0.24 * s, 0.05 * s, 0.05 * s], c.metal, { bind }); box(mesh, [0, y + 0.08 * s, z + 0.055 * s], [0.24 * s, 0.05 * s, 0.05 * s], c.metal, { bind });
    for (const x of [1, -1]) ribbon(mesh, t,
      [[x > 0 ? 0.5 - FRONT : 1.5 * PI - 0.5, 1.42], [x > 0 ? -0.1 : PI + 0.1, 1.462], [FRONT - x * 0.62, 1.42], [FRONT - x * 0.78, 1.30], [FRONT - x * 1.15, 1.16]],
      0.036 * s, out + 0.012 * s, c.trim, { bind: follow(body) });
    if (mesh.detail < 2) tube(mesh, [[0.075 * s, y + 0.39 * s, z], [0.16 * s, y + 0.40 * s, z + 0.03 * s], t(-0.15, 1.40, out + 0.05 * s),
      t(FRONT - 0.5, 1.36, out + 0.04 * s)], 0.011 * s, look('#1c1e22', 'rubber'), { sides: 6, steps: 3, bind });
  },
};
function belt(mesh, body, l, out, { buckle = null, at = 1.035, pouches = 0 } = {}) {
  const s = body.s; const t = trunkOf(body);
  sheet(mesh, t, round(mesh), [at - 0.022, at + 0.022], out + 0.007 * s, l, { closed: true, thick: 0.008 * s, bind: follow(body) });
  if (mesh.detail === 2) return;
  const p = t(FRONT, at, out + 0.010 * s);
  if (buckle) box(mesh, p, [0.058 * s, 0.05 * s, 0.012 * s], buckle, { round: 0.004 * s, bind: rigid(J.hips) });
  for (let i = 0; i < pouches; i++) {
    const a = [0.25, PI - 0.25, -0.35, PI + 0.35][i];
    const q = t(a, at - 0.03, out + 0.03 * s); const n = unit([q[0], 0, q[2]]);
    mesh.inside([n[2], 0, -n[0], 0, 1, 0, n[0], 0, n[2], ...q],
      () => { cushion(mesh, [0, 0, 0], [0.075 * s, 0.09 * s, 0.045 * s], tone(l, 1.05), { round: 0.015 * s, steps: 1, bind: rigid(J.hips) });
      box(mesh, [0, 0.025 * s, 0.004 * s], [0.079 * s, 0.045 * s, 0.048 * s], tone(l, 0.85), { round: 0.005 * s, bind: rigid(J.hips) }); });
  }
}

/** Lets the maker of people use all of this; see wear.mjs. */
export function openWardrobe() {
  Object.assign(PACKS, MORE_PACKS);
  Object.assign(WARDROBE, { onHead: wearOnHead, armour: wearArmour, belt, full: FULL_HATS, under: UNDER_HAT });
}
