// The other animals, and horns, manes, wings, tails and saddles. Nobody has looked at them closely yet, so they stay out
// of games until `openZoo` is called; see unready.mjs. Lengths are as in beasts.mjs.
import { PI, clamp, cos, mix, sin } from '../core/maths.mjs';
import { add, along, hill, root, soft, sub, unit } from '../core/models/space.mjs';
import { blend, look, rgb, shade, tone } from '../core/models/looks.mjs';
import { ball, blade, lathe, sheet, steps, tube } from '../core/models/shapes.mjs';
import { rigid, shared } from '../core/models/mesh.mjs';
import { fieldsOf } from '../core/models/beasts/fields.mjs';
import { FORMS, MORE, PAW, make as makeBeast, mixed } from '../core/models/beasts/shape.mjs';

const HOOF = { foot: 'hoof', knees: [0.62, 0.35, 0.62, 0.42] };
const MORE_FORMS = {
  wolf: { ...PAW, long: 0.98, deep: 0.235, wide: 0.80, waist: 0.165, rump: 0.185, legs: 1, neck: [0.32, 38, 0.185, 0.145],
    head: { long: 0.42, eye: 0.44, skull: 0.215, snout: 0.125, tip: 0.082, jaw: 0.062, nod: 14, wide: 1 }, ear: ['up', 0.30, 0.17], tail: ['brush', 0.62, 0.085], ruff: 1 },
  fox: { ...PAW, long: 1.02, deep: 0.205, wide: 0.78, waist: 0.150, rump: 0.165, legs: 0.86, neck: [0.28, 40, 0.150, 0.120],
    head: { long: 0.42, eye: 0.42, skull: 0.205, snout: 0.110, tip: 0.055, jaw: 0.045, nod: 12, wide: 1.08 }, ear: ['up', 0.42, 0.22], tail: ['brush', 0.92, 0.135], ruff: 0.8 },
  cat: { ...PAW, knees: [0.50, 0.20, 0.48, 0.24], long: 1.06, deep: 0.205, wide: 0.80, waist: 0.185, rump: 0.195, legs: 0.92, neck: [0.24, 42, 0.150, 0.130],
    head: { long: 0.36, eye: 0.62, skull: 0.310, snout: 0.150, tip: 0.115, jaw: 0.055, nod: 8, wide: 1.08 }, ear: ['up', 0.38, 0.30], tail: ['thin', 0.98, 0.042], whiskers: true },
  lion: { ...PAW, knees: [0.50, 0.20, 0.48, 0.23], long: 1.14, deep: 0.235, wide: 0.84, waist: 0.185, rump: 0.200, legs: 1.22, neck: [0.28, 30, 0.190, 0.160],
    head: { long: 0.40, eye: 0.56, skull: 0.265, snout: 0.185, tip: 0.150, jaw: 0.085, nod: 10, wide: 1.06 }, ear: ['round', 0.20, 0.20], tail: ['tuft', 0.92, 0.038], mane: 'lion' },
  bear: { ...PAW, foot: 'pad', knees: [0.46, 0.15, 0.42, 0.15], long: 1.02, deep: 0.310, wide: 0.92, waist: 0.300, rump: 0.300, legs: 1.75,
    neck: [0.27, 14, 0.250, 0.200], head: { long: 0.44, eye: 0.48, skull: 0.265, snout: 0.150, tip: 0.105, jaw: 0.070, nod: 14, wide: 1.05 }, ear: ['round', 0.19, 0.20],
    tail: ['stub', 0.10, 0.07], hump: 0.07 },
  horse: { ...HOOF, long: 0.92, deep: 0.215, wide: 0.78, waist: 0.200, rump: 0.215, legs: 0.86, neck: [0.50, 52, 0.185, 0.110],
    head: { long: 0.42, eye: 0.34, skull: 0.185, snout: 0.150, tip: 0.108, jaw: 0.060, nod: 48, wide: 0.86, cheek: 0.16 }, ear: ['up', 0.22, 0.09], tail: ['hair', 0.58, 0.07], mane: 'horse' },
  deer: { ...HOOF, long: 0.86, deep: 0.190, wide: 0.76, waist: 0.165, rump: 0.190, legs: 0.68, neck: [0.44, 62, 0.135, 0.085],
    head: { long: 0.33, eye: 0.42, skull: 0.205, snout: 0.135, tip: 0.080, jaw: 0.045, nod: 26, wide: 0.95 }, ear: ['side', 0.42, 0.18], tail: ['stub', 0.14, 0.05], horns: 'antlers' },
  bull: { ...HOOF, knees: [0.52, 0.27, 0.54, 0.34], long: 1.08, deep: 0.300, wide: 0.86, waist: 0.265, rump: 0.250, legs: 1.25, neck: [0.24, 14, 0.260, 0.195],
    head: { long: 0.40, eye: 0.40, skull: 0.235, snout: 0.190, tip: 0.165, jaw: 0.080, nod: 38, wide: 1.02 }, ear: ['side', 0.24, 0.13], tail: ['tuft', 0.72, 0.030], horns: 'bull', hump: 0.09 },
  goat: { ...HOOF, knees: [0.54, 0.29, 0.56, 0.36], long: 0.92, deep: 0.235, wide: 0.82, waist: 0.235, rump: 0.215, legs: 0.88, neck: [0.34, 50, 0.150, 0.115],
    head: { long: 0.40, eye: 0.38, skull: 0.195, snout: 0.150, tip: 0.105, jaw: 0.055, nod: 30, wide: 0.92 }, ear: ['side', 0.30, 0.12], tail: ['stub', 0.14, 0.05], horns: 'curled', beard: true },
  boar: { ...HOOF, knees: [0.44, 0.21, 0.44, 0.27], long: 1.12, deep: 0.320, wide: 0.78, waist: 0.275, rump: 0.260, legs: 1.05, neck: [0.17, 4, 0.280, 0.230],
    head: { long: 0.54, eye: 0.42, skull: 0.215, snout: 0.150, tip: 0.090, jaw: 0.060, nod: 22, wide: 0.92 }, ear: ['up', 0.20, 0.13], tail: ['thin', 0.26, 0.022],
    tusks: true, mane: 'ridge', disc: true },
  raptor: { two: true, foot: 'claw', knees: [0, 0, 0.62, 0.36], long: 0.62, deep: 0.185, wide: 0.72, waist: 0.150, rump: 0.175, legs: 1.05,
    neck: [0.40, 52, 0.130, 0.095], head: { long: 0.42, eye: 0.38, skull: 0.165, snout: 0.120, tip: 0.075, jaw: 0.058, nod: 6, wide: 0.86 }, ear: ['none', 0, 0],
    tail: ['long', 1.35, 0.115], arms: true, spikes: 0.5, high: 0.84 },
  dragon: { ...PAW, foot: 'claw', knees: [0.48, 0.18, 0.46, 0.25], long: 1.12, deep: 0.250, wide: 0.86, waist: 0.200, rump: 0.215, legs: 1.25,
    neck: [0.62, 50, 0.180, 0.105], head: { long: 0.50, eye: 0.36, skull: 0.170, snout: 0.130, tip: 0.092, jaw: 0.062, nod: 16, wide: 1.0 }, ear: ['none', 0, 0],
    tail: ['long', 1.7, 0.140], horns: 'back', spikes: 1, wings: 'leather' },
  bird: { two: true, foot: 'bird', knees: [0, 0, 0.46, 0.27], long: 0.44, deep: 0.215, wide: 0.88, waist: 0.190, rump: 0.150, legs: 0.42, neck: [0.18, 62, 0.170, 0.135],
    head: { long: 0.30, eye: 0.42, skull: 0.340, snout: 0.10, tip: 0.05, jaw: 0.03, nod: 8, wide: 0.95, beak: true }, ear: ['none', 0, 0],
    tail: ['feathers', 0.50, 0.05], wings: 'feathers', high: 0.70 },
  bat: { two: true, foot: 'bird', knees: [0, 0, 0.40, 0.22], long: 0.34, deep: 0.225, wide: 0.90, waist: 0.185, rump: 0.140, legs: 0.40, neck: [0.12, 50, 0.190, 0.170],
    head: { long: 0.34, eye: 0.52, skull: 0.320, snout: 0.150, tip: 0.095, jaw: 0.050, nod: 4, wide: 1.05 }, ear: ['up', 0.62, 0.34], tail: ['stub', 0.06, 0.03], wings: 'leather', high: 0.66 },
};

/** Beaks, and the jaws, teeth and noses of longer faces. */
function face(mesh, m, form, S, { paint, coat, pale, dark, d }) {
  const h = form.head; const e = h.eye; const { j } = S;
    if (h.beak) {
      const beak = look(m.horn_colour, 'bone', { shine: 130 });
      tube(mesh, [[0, -0.02, 0.44], [0, 0.0, 0.70], [0, -0.05, 0.93], [0, -0.16, 1.02]], [0.155, 0.115, 0.065, 0.008], beak, { sides: 8, steps: 3, flat: 1.12, hint: [0, 1, 0] });
      mesh.using({ bind: rigid(j.jaw) }, () => tube(mesh, [[0, -0.10, 0.42], [0, -0.105, 0.68], [0, -0.115, 0.86]], [0.10, 0.075, 0.012], tone(beak, 0.8),
        { sides: 7, steps: 2, flat: 0.6, hint: [0, 1, 0] }));
    } else {
      // The lower jaw is a body of its own, so that it can open.
      mesh.using({ bind: rigid(j.jaw), care: 4 }, () => {
        const jawLook = tone(paint(blend(coat, pale, m.pattern === 'plain' ? 0.25 : 0.85)), 0.95); const J1 = h.jaw;
        tube(mesh, [[0, -0.10, 0.24], [0, -0.125, 0.40], [0, -0.115 - J1 * 0.25, mix(0.40, 0.93 - h.tip * 0.55, 0.52)], [0, -0.095 - h.tip * 0.35, 0.93 - h.tip * 0.55]],
          [h.snout * 0.72 + J1 * 0.4, h.snout * 0.78 + J1 * 0.2, mix(h.snout, h.tip, 0.55) * 0.88, h.tip * 0.62], jawLook, { sides: 10, steps: 3, flat: 0.62, hint: [0, 1, 0], tip: 0.5 });
        if (d) return;
        tube(mesh, [[0, -0.080, e + 0.02], [0, -0.078 - h.tip * 0.18, 0.86 - h.tip * 0.4]], [h.snout * 0.55, h.tip * 0.42], look([168, 66, 74], 'skin', { shine: 150 }),
          { sides: 7, steps: 1, flat: 0.35, hint: [0, 1, 0] });
        if (!form.foot.includes('hoof')) for (const s of [1, -1]) for (const [z, t] of [[0.90 - h.tip * 0.75, 1.0], [0.82 - h.tip * 0.7, 0.5],
          [0.74 - h.tip * 0.5, 0.5]]) lathe(mesh, [s * mix(h.tip * 0.52, h.snout * 0.62, (0.9 - z) * 2), -0.105, z], [[0.015, 0], [0.012, 0.035 * t], [0, 0.080 * t]],
          look('#f2ead6', 'bone'), { sides: 5 });
      });
      if (!d && !form.foot.includes('hoof')) for (const s of [1, -1]) for (const [z, t] of [[0.93 - h.tip * 0.75, 1], [0.84 - h.tip * 0.7, 0.45],
        [0.76 - h.tip * 0.5, 0.45]]) mesh.inside([1, 0, 0, 0, -1, 0, 0, 0, 1, 0, 0, 0],
        () => lathe(mesh, [s * mix(h.tip * 0.66, h.snout * 0.74, (0.93 - z) * 2), 0.050, z], [[0.017, 0], [0.013, 0.04 * t], [0, 0.092 * t]], look('#f2ead6', 'bone'), { sides: 5 }));
      const nz = 1 - h.tip * 0.18; // the nose
      if (h.disc) { mesh.inside([1, 0, 0, 0, 0.2, 1, 0, -1, 0.2, 0, -0.03, 0.965],
        () => lathe(mesh, [0, 0, 0], [[h.tip * 1.02, 0], [h.tip * 1.12, 0.02], [h.tip * 0.98, 0.05]], look(blend(coat, [205, 140, 130], 0.6), 'skin'),
        { sides: 12, wide: 0.86 })); for (const s of [1, -1]) ball(mesh, [s * 0.034, -0.02, 1.022], 0.018, dark, { sides: 6, tall: 1.4 }); }
      else if (form.foot === 'hoof') { for (const s of [1, -1]) ball(mesh, S.onto([0, 0, 0.90], unit([s * 0.62, 0.35, 0.7])), 0.024, dark, { sides: 6, tall: 1.3 });
        } else if (m.skin === 'scales') { for (const s of [1, -1]) ball(mesh, S.onto([0, 0, 0.90], unit([s * 0.6, 0.8, 0.4])), 0.017, dark, { sides: 6 });
        } else ball(mesh, [0, h.tip * 0.38 - 0.03, nz - 0.006], h.tip * 0.48, dark, { sides: 9, tall: 0.78, wide: 0.8 });
    }
}

function locks(mesh, m, form, S, { hairy, horn, d }) {
  const h = form.head; const { j } = S;
    if (m.mane === 'lion') { // a ring of long locks round the face and down the neck
      const rings = d === 2 ? [[7, 0.18, 0.62]] : d ? [[10, 0.20, 0.6], [10, 0.0, 0.72]] : [[15, 0.26, 0.52], [16, 0.12, 0.66], [16, -0.06, 0.78], [15, -0.26, 0.84]];
      rings.forEach(([n, z, long], row) => { for (let i = 0; i < n; i++) { const a = ((i + row * 0.5) / n) * 2 * PI; const r0 = h.skull * (0.92 + row * 0.10);
        const o = [cos(a), sin(a) - 0.05, 0]; const p = [o[0] * r0 * 0.98, o[1] * r0 + 0.02 - row * 0.05, z];
        blade(mesh, [p, add(p, [o[0] * 0.20, o[1] * 0.18, -0.10]), add(p, [o[0] * long * 0.42, o[1] * long * 0.30 - long * 0.30, -0.26 - row * 0.03])], 0.21, 0.05,
        tone(hairy, 0.78 + 0.13 * ((i * 7 + row * 3) % 4)), { hint: [o[0] * 0.4, o[1] * 0.4, 1], root: 0.7, bind: row > 2 ? shared([j.head, 0.4, j.neck_top, 0.6]) : undefined }); } });
    }
    if (form.whiskers && !d) for (const s of [1, -1]) for (const y of [-0.05, -0.075, -0.10]) tube(mesh,
      [[s * 0.08, y, 0.90], [s * 0.26, y - 0.005 + (y + 0.075) * 1.3, 0.86], [s * 0.40, y - 0.05 + (y + 0.075) * 2, 0.78]], 0.0035, look('#f4f0e6', 'plain'), { sides: 3, steps: 2 });
    if (form.beard) for (const x of d ? [0] : [-0.03, 0.03, 0]) blade(mesh, [[x, -0.14, 0.66], [x * 1.4, -0.30, 0.68], [x * 0.5, -0.46, 0.63]], 0.10, 0.04, hairy,
      { bind: rigid(j.jaw), hint: [0, 0, 1], root: 0.8 });
    if (form.tusks) for (const s of [1, -1]) tube(mesh, [[s * 0.075, -0.09, 0.78], [s * 0.145, -0.06, 0.84], [s * 0.165, 0.06, 0.85]], [0.026, 0.021, 0.003], horn,
      { sides: 6, steps: 3, bind: rigid(j.jaw) });
}

function crest(mesh, m, form, S, { hairy, frame, d }) {
  const h = form.head; const { k, j } = S;
  if (m.mane === 'horse' || m.mane === 'ridge') { // along the back of the neck
    const n = d === 2 ? 4 : d ? 8 : 18; const short = m.mane === 'ridge';
    const crest = (t) => { // from between the ears back to the shoulders
      const a = S.inHead(0, h.skull * 0.95, 0.20); const b = add(mixed(S.headAt, S.base, 0.5), [0, S.n1 * 1.05, -0.05]);
      const c = [0, S.high + (form.hump ?? 0) * 0.4 - 0.005, S.zc - 0.02]; const z = [0, S.high - 0.02, (S.zc + S.zh) / 2];
      const list = short ? [a, b, c, z] : [a, b, c]; const q = t * (list.length - 1); const i = Math.min(Math.floor(q), list.length - 2);
      const s = q - i; const at = (x) => list[clamp(x, 0, list.length - 1)]; const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      return p1.map((_, x) => 0.5 * (2 * p1[x] + (p2[x] - p0[x]) * s + (2 * p0[x] - 5 * p1[x] + 4 * p2[x] - p3[x]) * s * s + (3 * p1[x] - p0[x] - 3 * p2[x] + p3[x]) * s * s * s));
    };
    mesh.using({ care: 5 }, () => { for (let i = 0; i < n; i++) {
      const t = i / (n - 1); const p = crest(t); const joint = t < 0.15 ? j.head : t < 0.45 ? j.neck_top : t < 0.8 ? j.neck : j.chest; const fall = short ? 0.10 : 0.21; const s = short ? 0 : 1;
      const pts = short ? [p, add(p, [0, 0.055, -0.03]), add(p, [(i % 3 - 1) * 0.012, fall, -0.085])] : [add(p, [0, 0.012, 0]), add(p, [s * 0.075, -0.015, -0.01]),
        add(p, [s * (0.100 + 0.012 * (i % 3)), -fall * (0.85 + 0.12 * (i % 2)), -0.03])];
      blade(mesh, pts.map((q) => q.map((v) => v * k)), 0.075 * k, 0.020 * k, tone(hairy, 0.85 + 0.12 * (i % 3)), { hint: short ? [1, 0, 0] : [0.5, 1, 0], root: 0.9, bind: rigid(joint) });
    } });
    if (!short) mesh.inside(frame, () => blade(mesh, [[0, h.skull, 0.20], [0.02, h.skull * 0.98, 0.34], [0.03, h.skull * 0.45, 0.50]], 0.13, 0.03, hairy,
      { bind: rigid(j.head), hint: [0, 1, 0.4], root: 0.8 }));
  }
}

function horns(mesh, m, h, l, g) {
  const kind = m.horns; if (kind === 'none') return;
  const top = h.skull; const z = h.eye * 0.55;
  const o = { sides: 8, steps: 3 };
  if (kind === 'one') { tube(mesh, [[0, top * 0.75, h.eye - 0.04], [0, top + 0.34, h.eye + 0.18], [0, top + 0.62, h.eye + 0.36]], [0.045, 0.030, 0.003], l, { ...o, steps: 2 }); return; }
  for (const s of [1, -1]) {
    const x = s * top * 0.45 * g;
    if (kind === 'small') tube(mesh, [[x, top * 0.75, z], [x + s * 0.03, top + 0.13, z - 0.01], [x + s * 0.03, top + 0.26, z + 0.03]], [0.040, 0.028, 0.003], l, o);
    if (kind === 'bull') tube(mesh, [[s * top * 0.6, top * 0.62, z], [s * (top + 0.20), top * 0.78, z + 0.02], [s * (top + 0.34), top + 0.12, z + 0.09],
      [s * (top + 0.30), top + 0.36, z + 0.16]], [0.066, 0.056, 0.037, 0.003], (t) => (t > 0.72 ? tone(l, 0.45) : l), { ...o, sides: 9 });
    if (kind === 'back') { tube(mesh, [[x, top * 0.75, z + 0.02], [x + s * 0.06, top + 0.10, z - 0.20], [x + s * 0.12, top + 0.13, z - 0.46],
      [x + s * 0.10, top + 0.24, z - 0.68]], [0.052, 0.042, 0.027, 0.003], l, o);
      if (!mesh.detail) tube(mesh, [[s * top * 0.8, 0.02, z], [s * (top + 0.08), 0.02, z - 0.16], [s * (top + 0.10), 0.05, z - 0.32]], [0.032, 0.022, 0.003], l, o); }
    if (kind === 'curled') tube(mesh, [[x, top * 0.8, z], [x + s * 0.06, top + 0.22, z - 0.12], [x + s * 0.13, top + 0.14, z - 0.40],
      [x + s * 0.20, top - 0.16, z - 0.42], [x + s * 0.27, top - 0.22, z - 0.18]], [0.066, 0.058, 0.046, 0.030, 0.004], l, { ...o, sides: 7 });
    if (kind === 'antlers') {
      const main = [[x, top * 0.8, z], [x + s * 0.10, top + 0.30, z - 0.16], [x + s * 0.34, top + 0.62, z - 0.22], [x + s * 0.40, top + 1.02, z - 0.02]];
      tube(mesh, main, [0.034, 0.028, 0.022, 0.004], l, { ...o, sides: 6 }); if (mesh.detail === 2) continue;
      for (const [p, q] of [[main[1], [s * 0.03, 0.22, 0.26]], [main[2], [-s * 0.02, 0.28, 0.20]], [main[2], [s * 0.22, 0.24, -0.10]]]) tube(mesh,
        [p, add(p, [q[0] * 0.5, q[1] * 0.35, q[2] * 0.6]), add(p, q)], [0.022, 0.017, 0.003], l, { ...o, sides: 5, steps: 2 });
    }
  }
}

function drawTail(mesh, m, form, S, tailPoint) {
  const { k, j } = S; const d = mesh.detail; const kind = m.tail_kind; const l = look(m.hair_colour, m.skin === 'fur' ? 'hair' : m.skin, { wear: m.wear * 0.5 });
  const M = (p) => p.map((v) => v * k); const last = rigid(j[`tail_${S.tails}`]);
  if (kind === 'thin' || kind === 'tuft') {
    const r = form.tail[2]; const marks = m.pattern === 'stripes' ? look(m.pattern_colour, m.skin, { wear: m.wear * 0.5 }) : null;
    const own = look(m.colour, m.skin, { wear: m.wear * 0.5 }); const n = S.tails;
    tube(mesh, [along(S.tailAt, S.tailDir, -0.10), ...steps(0, 1, n * 2).map(tailPoint)].map(M),
      [r * 1.5, r * 1.25, r, r * 0.92, r * 0.85, r * 0.78, r * 0.7, r * 0.6].slice(0, n * 2 + 2).map((v) => v * k),
      marks ? (t) => (Math.floor(t * 13) % 2 ? marks : own) : own,
      { sides: 8, steps: 2, tip: 0.8, bind: (t) => { const q = clamp((t * (S.tailLong + 0.1) - 0.1) / S.tailLong, 0, 0.999) * n; const i = Math.floor(q);
      const f = q - i; return i && f < 0.35 ? shared([j[`tail_${i}`], 0.5 - f / 0.7, j[`tail_${i + 1}`], 0.5 + f / 0.7]) : rigid(j[`tail_${i + 1}`]); } });
  }
  if (kind === 'tuft') { const p = tailPoint(1);
    for (const [x, z] of d ? [[0, 0]] : [[0, 0], [0.02, 0.012], [-0.02, 0.01], [0, -0.022]]) blade(mesh,
    [M(add(p, [x * 0.3, 0.03, z * 0.3])), M(add(p, [x * 1.4, -0.05, z * 1.4 - 0.02])), M(add(p, [x, -0.16, z - 0.05]))], 0.075 * k, 0.03 * k, l, { bind: last, hint: [0, 0, 1] }); }
  if (kind === 'hair') { const n = d === 2 ? 2 : d ? 4 : 9;
    for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI; const o = [cos(a) * 0.035, 0, sin(a) * 0.03];
    const pts = [add(S.tailAt, [o[0] * 0.4, 0, 0.03]), add(S.tailAt, [o[0], 0.01, -0.07 + o[2]]), add(S.tailAt, [o[0] * 1.6, -S.tailLong * 0.5, -0.12 + o[2] * 1.5]),
    add(S.tailAt, [o[0] * 0.9, -S.tailLong * (0.94 + 0.08 * (i % 3)), -0.09 + o[2]])];
    blade(mesh, pts.map(M), 0.085 * k, 0.032 * k, tone(l, 0.84 + 0.10 * (i % 3)),
    { hint: [o[0], 0, o[2] - 0.02], steps: 3, root: 0.6, belly: 0.6, bind: (t) => (t < 0.25 ? rigid(j.tail_1) : t < 0.6 ? rigid(j.tail_2) : last) }); } }
  if (kind === 'feathers') { const n = d ? 3 : 7; const wing = look(m.wing_colour, 'plain', { shine: 30, wear: m.wear });
    for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * 2;
    blade(mesh, [M(add(S.tailAt, [x * 0.02, -0.01, 0.06])), M(add(S.tailAt, [x * 0.07, -0.035 - Math.abs(x) * 0.01, -S.tailLong * 0.5])),
    M(add(S.tailAt, [x * 0.15, -0.07 - Math.abs(x) * 0.02, -S.tailLong * (1 - 0.12 * x * x)]))], 0.085 * k, 0.008 * k, tone(wing, 0.82 + 0.12 * (i % 2)),
    { hint: [0, 1, 0], root: 0.5, belly: 0.7, tip: 0.45, bind: rigid(j.tail_1) }); } }
}

function drawWings(mesh, m, form, S) {
  const { k, j } = S; const d = mesh.detail; const l = look(m.wing_colour, m.wings === 'feathers' ? 'plain' : 'skin', { wear: m.wear, shine: m.wings === 'feathers' ? 30 : 60 });
  for (const [s, side] of [[1, 'right'], [-1, 'left']]) {
    const [a, b, c] = [1, 2, 3].map((i) => S.joints[j[`wing_${i}_${side}`]].at); const J3 = [1, 2, 3].map((i) => j[`wing_${i}_${side}`]);
    const span = Math.abs(c[0] - a[0]);
    const tip = add(c, [s * span * 0.62, -0.10 * span, -0.10 * span]);
    const arm = [a, b, c, tip]; const at = (t) => { const q = clamp(t, 0, 0.9999) * 3; const i = Math.floor(q); return mixed(arm[i], arm[i + 1], q - i); };
    const bindAt = (t) => { const q = t * 3;
      return q < 0.8 ? rigid(J3[0]) : q < 1.2 ? shared([J3[0], (1.2 - q) / 0.4, J3[1], (q - 0.8) / 0.4]) : q < 1.8 ? rigid(J3[1]) : q < 2.2 ? shared([J3[1],
      (2.2 - q) / 0.4, J3[2], (q - 1.8) / 0.4]) : rigid(J3[2]); };
    if (m.wings === 'feathers') {
      const pale = look(blend(rgb(m.wing_colour), rgb(m.belly_colour), 0.35), 'plain', { shine: 30, wear: m.wear });
      tube(mesh, [add(a, [-s * 0.05 * k, 0, 0]), a, b, c, tip], [0.05 * k, 0.045 * k, 0.034 * k, 0.026 * k, 0.010 * k], tone(l, 1.05),
        { sides: 7, steps: 2, flat: 0.8, bind: (t) => bindAt(clamp((t - 0.25) / 0.75, 0, 1)) });
      const rows = d === 2 ? [[4, 0.42, 0, l]] : d ? [[8, 0.42, 0, l], [6, 0.22, 0.010, pale]] : [[19, 0.44, 0, l], [16, 0.27, 0.012, pale], [13, 0.15, 0.022, tone(l, 1.08)]];
      for (const [n, long, up, paint] of rows) for (let i = 0; i < n; i++) {
        const t = 0.04 + 0.95 * (i / (n - 1)); const p = at(t); const out = soft(0.55, 1, t); const reach = long * k * mix(0.80, 1.12, soft(0.1, 0.9, t)) * (m.size ? 1 : 1);
        const dir = unit([s * mix(0.05, 1.25, out * out), -0.05, -1]);
        blade(mesh, [add(p, [0, up * k, 0.012 * k]), add(along(p, dir, reach * 0.5), [0, (up + 0.012) * k, 0]), add(along(p, dir, reach), [0, up * k * 0.3, 0])],
          (d ? 0.17 : 0.088) * k * (long > 0.4 ? 1 : 0.85), 0.006 * k, tone(paint, (i % 2 ? 0.90 : 1.02) * (long > 0.4 && t > 0.55 ? 0.72 : 1)),
          { hint: [0, 1, 0], steps: 2, root: 0.55, belly: 0.72, tip: 0.35, bind: bindAt(t) });
      }
    } else {
      const bone = look(shade(rgb(m.wing_colour), 0.72), m.skin === 'fur' ? 'skin' : m.skin, { wear: m.wear }); const r = 0.026 * k * (form.two ? 0.8 : 1.25);
      tube(mesh, [add(a, [-s * 0.05 * k, -0.01 * k, 0]), a, b, c], [r * 2, r * 1.7, r * 1.15, r * 0.8], bone, { sides: 7, steps: 2, bind: (t) => bindAt(clamp((t - 0.2) / 0.8, 0, 1) * 0.667) });
      // Fingers spread from the wrist, with skin between them and back to the body.
      const deep = span * (form.two ? 0.95 : 0.92);
      const ends = [tip, add(c, [s * span * 0.42, -0.10 * span, -deep * 0.62]), add(c, [s * span * 0.06, -0.10 * span, -deep * 0.92]), add(c, [-s * span * 0.38, -0.09 * span, -deep * 0.88])];
      ends.forEach((q) => tube(mesh, [c, add(mixed(c, q, 0.5), [0, 0.05 * span, 0]), q], [r * 0.8, r * 0.55, r * 0.12], bone, { sides: 5, steps: 3, bind: rigid(J3[2]) }));
      const root = [s * S.w * 0.35 * k, a[1] - 0.06 * k, (S.zh + 0.10) * k];
      const spokes = [[c, ends[0]], [c, ends[1]], [c, ends[2]], [c, ends[3]], [mixed(a, b, 0.4), root]];
      const m2 = d === 2 ? 2 : d ? 3 : 6;
      const before = mesh.triangles;
      mesh.using({ crease: -2 }, () => { for (let i = 0; i < 4; i++) {
        const [p, q] = [spokes[i], spokes[i + 1]]; const last = i === 3; const cols = d ? 2 : 4;
        const grid = Array.from({ length: cols + 1 }, (_, u) => Array.from({ length: m2 + 1 }, (__, v) => {
          const x = u / cols; const y = v / m2; const from = last ? at(mix(2, 0.4, x) / 3) : mixed(p[0], q[0], x); const to = mixed(p[1], q[1], x);
          const pt = mixed(from, to, y * (1 - 0.20 * sin(x * PI) * y));
          pt[1] += (0.20 * span * y * (1 - y) * (1 - (last ? 0 : 0)) - 0.05 * span * sin(x * PI) * y);
          return mesh.point(pt, last ? (x < 0.2 ? rigid(J3[2]) : x > 0.95 ? shared([J3[0], 1 - y * 0.7, j.chest, y * 0.7]) : shared([J3[2], Math.max(0, 1 - x * 1.8),
            J3[1], 1 - Math.abs(x * 2 - 1) * 0.9, J3[0], Math.max(0, x * 1.8 - 0.8)])) : rigid(J3[2]));
        }));
        const read = s > 0 ? grid : grid.map((row) => [...row].reverse());
        mesh.rows(read, tone(l, i % 2 ? 0.94 : 1.02), false);
      } });
      mesh.bothSides(before);
      if (!d) tube(mesh, [c, add(c, [s * 0.02 * k, 0.05 * k, 0.05 * k]), add(c, [s * 0.02 * k, 0.03 * k, 0.10 * k])], [r, r * 0.7, 0.001], look(m.horn_colour, 'bone'),
        { sides: 5, steps: 2, bind: rigid(J3[2]) });
    }
  }
}

function spikes(mesh, m, form, S, tailPoint) { // a crest from the head to the end of the tail
  const { k, j } = S; const n = mesh.detail === 2 ? 6 : mesh.detail ? 12 : 24; const l = look(m.hair_colour === m.colour ? m.horn_colour : m.hair_colour, 'bone', { wear: m.wear });
  const line = [[S.inHead(0, form.head.skull * 0.9, 0.15), j.head],
    [add(mixed(S.base, S.headAt, 0.55), [0, mix(S.n0, S.n1, 0.55) * 0.75, -mix(S.n0, S.n1, 0.55) * 0.75]), j.neck_top],
    [add(S.base, [0, S.n0 * 0.72, -S.n0 * 0.75]), j.neck], [[0, S.high - 0.02, S.zc - 0.08], j.chest],
    [[0, mix(S.chestY, S.hipY, 0.5) + form.waist * m.bulk + 0.015, (S.zc + S.zh) / 2], j.belly], [[0, S.hipY + form.rump * m.bulk * 0.93, S.zh], j.hips],
    ...Array.from({ length: S.tails }, (_, i) => { const t = (i + 0.6) / S.tails; return [add(tailPoint(t), [0, mix(form.tail[2], 0.016, root(t)) * 0.9, 0]), j[`tail_${i + 1}`]]; })];
  mesh.using({ care: 4 }, () => { for (let i = 0; i < n; i++) {
    const q = (i / (n - 1)) * (line.length - 1.001); const a = Math.floor(q); const p = mixed(line[a][0], line[a + 1][0], q - a);
    const along2 = unit(sub(line[a + 1][0], line[a][0])); const up = unit([0, -along2[2], along2[1]]);
    const tall = 0.125 * (form.spikes || 0.8) * (0.45 + 0.75 * hill(((i / n - 0.38) / 0.62) ** 2));
    const o = up[1] < 0 ? up.map((v) => -v) : up;
    blade(mesh, [along(p, o, -0.02), add(along(p, o, tall * 0.55), along2.map((v) => v * tall * 0.25)),
      add(along(p, o, tall), along2.map((v) => v * tall * 0.85))].map((v) => v.map((x) => x * k)), tall * 0.72 * k, 0.012 * k, l,
      { hint: [1, 0, 0], root: 1, belly: 0.05, bind: rigid(line[q - a < 0.5 ? a : a + 1][1]), steps: 1 });
  } });
}

function saddle(mesh, m, form, S) {
  const { k, j } = S; const leather = look('#6a3d22', 'leather', { wear: 0.3 }); const cloth = look(m.pattern_colour, 'cloth', { wear: 0.2 });
  const z0 = mix(S.zh, S.zc, 0.58); const r = mix(form.waist, form.deep, 0.6) * m.bulk; const y0 = mix(S.hipY, S.chestY, 0.58);
  const over = (a, z, o) => [cos(a) * (r + o) * form.wide * k, (y0 + sin(a) * (r + o)) * k, (z0 + z) * k];
  mesh.using({ bind: rigid(j.belly), care: 3 }, () => {
    sheet(mesh, over, steps(-0.15, PI + 0.15, 12), [-0.17, 0, 0.17], 0.020, cloth, { thick: 0.012 * k, flip: true, crease: -2 });
    sheet(mesh, over, steps(0.55, PI - 0.55, 8), [-0.14, -0.10, 0, 0.09, 0.13],
      (a, z) => 0.045 + (z < -0.09 ? 0.055 : z > 0.08 ? 0.06 : 0) * hill(((a - PI / 2) / 0.9) ** 2), leather, { thick: 0.03 * k, flip: true, crease: -2 });
    for (const s of [1, -1]) { const p = over(s > 0 ? 0.35 : PI - 0.35, 0.03, 0.03);
      tube(mesh, [p, over(s > 0 ? -0.35 : PI + 0.35, 0.03, 0.035), add(over(s > 0 ? -0.5 : PI + 0.5, 0.03, 0.05), [s * 0.02 * k, -0.06 * k, 0])], 0.008 * k, leather, { sides: 5, steps: 2 }); }
    tube(mesh, steps(-PI * 0.95, -0.05, 7).map((a) => over(a, 0.06, 0.012)), 0.014 * k, leather, { sides: 5, steps: 1, flat: 0.5 });
  });
}

/** Hooves and the feet of birds; gives true where it drew one. */
function foot(mesh, form, S, { horn, dark, T, d }) {
      if (form.foot === 'hoof') lathe(mesh, [0, -S.stand, 0.006], [[0.046 * T, 0], [0.046 * T, 0.008], [0.036 * T, 0.052], [0.026 * T, 0.062]], dark, { sides: 10, wide: 1.15 });
      else if (form.foot === 'bird') {
        for (const [a, long] of d === 2 ? [[0, 0.12]] : [[0, 0.13], [0.55, 0.11], [-0.55, 0.11], [PI, 0.075]]) { const o = [sin(a), 0, cos(a)];
          tube(mesh, [[0, 0.004, 0], [o[0] * long * 0.55, 0.004, o[2] * long * 0.55], [o[0] * long, -S.stand + 0.006, o[2] * long]], [0.014, 0.0125, 0.010], horn,
          { sides: 6, steps: 2 }); if (!d) tube(mesh,
          [[o[0] * long, -0.012, o[2] * long], [o[0] * (long + 0.022), -0.012, o[2] * (long + 0.022)], [o[0] * (long + 0.034), -S.stand, o[2] * (long + 0.034)]],
          [0.009, 0.007, 0.001], dark, { sides: 5, steps: 2 }); }
      } else return false;
  return true;
}

function hands(mesh, m, S) {
  if (mesh.detail) return;
  const { k } = S; const horn = look(m.horn_colour, 'bone', { wear: m.wear });
  for (const side of ['right', 'left']) { const c = S.joints[S.j[`arm_hand_${side}`]].at;
    for (const x of [-1, 0, 1]) tube(mesh, [[c[0] + x * 0.012 * k, c[1] - 0.012 * k, c[2] + 0.03 * k], [c[0] + x * 0.022 * k, c[1] - 0.026 * k, c[2] + 0.075 * k],
    [c[0] + x * 0.024 * k, c[1] - 0.065 * k, c[2] + 0.090 * k]], [0.012 * k, 0.009 * k, 0.001], horn, { sides: 5, steps: 2, bind: rigid(S.j[`arm_hand_${side}`]) });}
}

const make = (name, usual) => ({ ...makeBeast(name), fields: fieldsOf(FORMS[name], usual) });
const zoo = () => ({
  wolf: make('wolf', { size: 0.8, colour: '#6d7078', belly: '#cfcac0', eyes: '#e0a62a', pattern: 'belly' }),
  fox: make('fox', { size: 0.4, colour: '#c0693a', belly: '#f4ece0', eyes: '#c98a28', pattern: 'socks' }),
  cat: make('cat', { size: 0.28, colour: '#8a8178', belly: '#e6dfd4', eyes: '#7fb84a', pattern: 'stripes', marks: '#4a443e' }),
  lion: make('lion', { size: 1.1, colour: '#c09a66', belly: '#e4d2ae', hair: '#6a4028', eyes: '#d8a030' }),
  tiger: { ...make('lion', { size: 1.0, colour: '#d8792a', belly: '#f4ead8', eyes: '#d8b040', pattern: 'stripes', marks: '#1e1814' }) },
  bear: make('bear', { size: 1.15, colour: '#5e4433', belly: '#7a5e4a', eyes: '#2a1a12', horn: '#2c2622' }),
  horse: make('horse', { size: 1.55, colour: '#6e4630', belly: '#80583e', hair: '#1f1612', eyes: '#2a1a12', pattern: 'socks' }),
  deer: make('deer', { size: 1.05, colour: '#9c7452', belly: '#ecdcc0', eyes: '#1e1410', horn: '#c2a67c' }),
  bull: make('bull', { size: 1.4, colour: '#4a352b', belly: '#6a4a38', eyes: '#1e1410', horn: '#e2d6bc' }),
  goat: make('goat', { size: 0.75, colour: '#d8d0c2', belly: '#f0eadc', hair: '#efe8da', eyes: '#c8a040', horn: '#8a7658' }),
  boar: make('boar', { size: 0.8, colour: '#5a463a', belly: '#7a6454', hair: '#2e2420', eyes: '#2a1610', horn: '#ece0c4' }),
  raptor: make('raptor', { size: 1.5, colour: '#6a7a4c', belly: '#d8cf9a', eyes: '#e8b020', skin: 'scales', pattern: 'stripes', marks: '#34461f', horn: '#2e2a24', hair: '#a84a24' }),
  dragon: make('dragon', { size: 1.9, colour: '#8e3a34', belly: '#e0b466', eyes: '#ffc428', skin: 'scales', horn: '#e6d6b0', wing: '#c85a34' }),
  bird: make('bird', { size: 0.6, colour: '#5a4030', belly: '#e8dcc4', eyes: '#e8b020', wing: '#4a3426', horn: '#e0a030' }),
  bat: make('bat', { size: 0.35, colour: '#4a3a44', belly: '#7a6470', eyes: '#d84030', wing: '#5e3a4a', pattern: 'plain' }),
});
/** Adds all of this to the maker of beasts, and gives the other animals. */
export function openZoo() {
  Object.assign(FORMS, MORE_FORMS);
  Object.assign(MORE, { horns, wings: drawWings, spikes, saddle, tail: drawTail, face, locks, crest, foot, hands });
  const beasts = zoo();
  const { fields } = beasts.tiger;
  beasts.tiger.fields = { ...fields, mane: { ...fields.mane, usual: 'none' }, tail_kind: { ...fields.tail_kind, usual: 'thin' } };
  return beasts;
}
