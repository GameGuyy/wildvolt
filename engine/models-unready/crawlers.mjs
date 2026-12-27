// Creatures with many legs or none: spiders, scorpions, beetles, ants, crabs, snakes, fish, slimes and ghosts.
import { PI, clamp, cos, mix, sin } from '../core/maths.mjs';
import { add, along, hill, root, size, soft, sub, unit } from '../core/models/space.mjs';
import { look, rgb, shade, tone } from '../core/models/looks.mjs';
import { ball, blade, lathe, steps, tube } from '../core/models/shapes.mjs';
import { rigid, shared } from '../core/models/mesh.mjs';
import { Rig } from '../core/models/rig.mjs';
import { flesh } from '../core/models/flesh.mjs';
import { colour, flag, num, whole, word } from '../core/models/offer.mjs';

const mixed = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const SKINS = ['shell', 'fur', 'scales', 'skin', 'stone', 'metal', 'bone'];
const skinOf = (m) => (m.skin === 'shell' ? 'plastic' : m.skin);

/** An eye with a pupil and a spark, looking along `ahead`. The mesh's frame is in use. */
export function beadEye(mesh, at, ahead, r, iris, { glowing = false, slit = false, plain = false } = {}) {
  const z = unit(ahead); const y = unit(along([0, 1, 0], z, -z[1])); const x = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
  const c = rgb(iris); const n = mesh.detail ? 6 : 14; const l = (k) => look(shade(c, k), glowing ? 'glow' : 'eye'); const black = look([10, 8, 10], 'eye');
  mesh.inside([...x, ...y, ...z, ...at], () => mesh.using({ crease: -2, care: 90 }, () => {
    const ring = (g, f = 1) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * PI; return mesh.point([sin(g) * cos(a) * r * f, sin(g) * sin(a) * r, cos(g) * r], undefined, 1); });
    const rows = glowing || plain ? [[0.7, l(glowing ? 1.4 : 1.1)], [1.7, l(1)]] : [[0.45, black], [0.85, l(1.1)], [1.05, l(0.5)], [1.75, look([240, 236, 226], 'eye')]];
    let before = null;
    rows.forEach(([g, paint], i) => { const now = ring(g, slit && !i ? 0.3 : 1); if (before) mesh.between(before, now, paint); else mesh.cap(now, paint, false, [0, 0, r * 0.08]); before = now; });
    if (!mesh.detail && !glowing) mesh.cap(Array.from({ length: 5 }, (_, i) => mesh.point([-0.32 * r + cos((i / 5) * 2 * PI) * r * 0.16, 0.38 * r + sin((i / 5) * 2 * PI) * r * 0.16, r * 0.91], undefined, 1)), look([255, 255, 255], 'glow', { glow: 200 }), false, [0, 0, r * 0.05]);
  }));
}

// ---- Many legs. Lengths are shares of the size, which is how long the body is. ----

const BUGS = {
  spider: { legs: 4, stand: 0.42, thorax: [0, 0.10, 0.20, 0.17], tail: [0, 0.16, -0.30, 0.34, 0.27], head: [0, 0.10, 0.36, 0.115], hip: 0.12, knee: [0.46, 0.40], foot: 0.86, spread: [58, 22, -18, -56], thick: 0.036, eyes: 'many', fangs: true, hairy: true },
  scorpion: { legs: 4, stand: 0.20, thorax: [0, 0.02, 0.20, 0.17], tail: [0, 0.02, -0.18, 0.20, 0.13], head: [0, 0.02, 0.36, 0.14], hip: 0.13, knee: [0.30, 0.20], foot: 0.52, spread: [38, 8, -24, -54], thick: 0.026, eyes: 'pair', claws: 1, sting: true, plates: 6 },
  crab: { legs: 4, stand: 0.30, thorax: [0, 0.04, 0.0, 0.33], wide: 1.5, flat: 0.52, head: [0, 0.10, 0.26, 0.10], hip: 0.40, knee: [0.34, 0.24], foot: 0.86, spread: [34, 8, -18, -44], thick: 0.036, eyes: 'stalks', claws: 1.35 },
  beetle: { legs: 3, stand: 0.20, thorax: [0, 0.08, 0.22, 0.20], tail: [0, 0.11, -0.12, 0.34, 0.26], head: [0, 0.05, 0.42, 0.12], hip: 0.15, knee: [0.26, 0.16], foot: 0.48, spread: [46, -4, -46], thick: 0.032, eyes: 'pair', horn: true, wingcase: true },
  ant: { legs: 3, stand: 0.26, thorax: [0, 0.06, 0.08, 0.11], tail: [0, 0.08, -0.30, 0.22, 0.17], head: [0, 0.10, 0.36, 0.155], hip: 0.08, knee: [0.30, 0.30], foot: 0.52, spread: [42, -4, -48], thick: 0.020, eyes: 'pair', fangs: true, feelers: true },
};
const bugFields = (o) => ({
  size: num(o.size, 0.02, 6), colour: colour(o.colour), second_colour: colour(o.second), eyes: colour(o.eyes), skin: word(o.skin, SKINS), legs: num(1, 0.6, 1.6), bulk: num(1, 0.6, 1.6), claws: num(1, 0.5, 2), pattern: word(o.marks ?? 'plain', ['plain', 'stripes', 'spots']), glowing_eyes: flag('no'), wear: num(0.1, 0, 1),
});

function buildBug(mesh, m, F, joints, parts) {
  const k = m.size; const list = []; const j = {}; const M = (p) => p.map((v) => v * k);
  const put = (name, parent, at) => { j[name] = list.length; list.push({ name, parent: parent === null ? -1 : j[parent], at: M(at) }); return at; };
  const B = m.bulk; const s0 = F.stand * mix(1, m.legs, 0.7); const Y = (y) => y + s0;
  const [, ty, tz, tr] = F.thorax; put('body', null, [0, Y(ty), tz]);
  const [, hy, hz, hr] = F.head; put('head', 'body', [0, Y(hy), hz - hr * 0.6]);
  if (F.tail) put('rear', 'body', [0, Y(mix(ty, F.tail[1], 0.5)), tz - tr * 0.8]);
  const l = look(m.colour, skinOf(m), { wear: m.wear * 0.5 }); const second = look(m.second_colour, skinOf(m), { wear: m.wear * 0.5 }); const dark = tone(l, 0.55);
  // Legs.
  const legs = [];
  for (let i = 0; i < F.legs; i++) for (const [s, side] of [[1, 'right'], [-1, 'left']]) {
    const a = (F.spread[i] * PI) / 180; const d = [s * cos(a), 0, sin(a)]; const wide = F.wide ?? 1;
    const hip = [d[0] * F.hip, Y(ty - tr * 0.10), tz + d[2] * F.hip * (F.wide ? 0.72 : 1)]; const reach = m.legs; const even = i === 0 || i === F.legs - 1 ? 1.12 : 1; void wide;
    const knee = add(hip, [d[0] * F.knee[0] * 0.62 * reach * even, F.knee[1] * 0.85 * reach, d[2] * F.knee[0] * 0.62 * reach * even]);
    const foot = [hip[0] + d[0] * (F.foot - F.hip) * reach * even, 0.0, hip[2] + d[2] * (F.foot - F.hip) * reach * even];
    const mid = mixed(knee, foot, 0.52); mid[1] += 0.045; mid[0] += d[0] * 0.05; mid[2] += d[2] * 0.05;
    put(`leg_${i + 1}_${side}`, 'body', hip); put(`shin_${i + 1}_${side}`, `leg_${i + 1}_${side}`, knee); put(`tip_${i + 1}_${side}`, `shin_${i + 1}_${side}`, foot);
    legs.push({ side: s, row: i, joints: [`leg_${i + 1}_${side}`, `shin_${i + 1}_${side}`, `tip_${i + 1}_${side}`].map((n) => j[n]) });
    const T = F.thick * root(B); const up = rigid(j[`leg_${i + 1}_${side}`]); const down = rigid(j[`shin_${i + 1}_${side}`]); const hint = [0, 0, 1];
    const band = m.pattern === 'plain' ? l : second;
    tube(mesh, [along(hip, d, -0.05), mixed(hip, knee, 0.35), mixed(hip, knee, 0.8), knee].map(M), [T * 0.95, T * 1.25, T * 1.0, T * 0.82].map((v) => v * k), (t) => (t > 0.72 ? band : l), { sides: 8, steps: 2, bind: up, hint });
    ball(mesh, M(knee), T * 0.98 * k, dark, { sides: 8, bind: down });
    tube(mesh, [knee, mixed(knee, mid, 0.5), mid, mixed(mid, foot, 0.5), foot].map(M), [T * 0.82, T * 1.0, T * 0.66, T * 0.50, T * 0.10].map((v) => v * k), (t) => (t > 0.38 && t < 0.62 ? band : t > 0.9 ? dark : l), { sides: 7, steps: 2, bind: down, hint });
    if (F.hairy && m.skin === 'fur' && !mesh.detail) for (let h = 0; h < 5; h++) { const p = mixed(knee, mid, 0.1 + h * 0.19); const o = unit([d[0] * 0.8, 0.6 - (h % 2) * 0.9, d[2] * 0.8 + (h % 2 ? 0.4 : -0.4)]); mesh.using({ bind: down }, () => lathe(mesh, M(p), [[0.006 * k, 0], [0, 0]], l, { sides: 3 })); blade(mesh, [M(p), M(along(p, o, 0.05)), M(add(along(p, o, 0.085), [0, -0.02, 0]))], 0.012 * k, 0.005 * k, dark, { bind: down, hint: [0, 0, 1], steps: 1 }); }
  }
  // Body.
  const paintAt = (p) => {
    const [x, y, z] = p.map((v) => v / k); const low = y < Y(ty) - tr * 0.45;
    if (low) return tone(second, 0.85);
    if (F.tail && z < tz - tr) { const u = (z - F.tail[2]) / F.tail[3]; if (m.pattern === 'stripes' && sin(u * 11) > 0.35) return second; if (m.pattern === 'spots' && Math.abs(Math.abs(x) - 0.09) < 0.05 && sin(u * 9 + 1) > 0.2) return second; }
    if (F.wide && m.pattern === 'spots' && sin(x * 21) * sin(z * 23 + 1) > 0.55) return second;
    return l;
  };
  const bars = []; const bar = (a, b, ra, rb, joint, o = {}) => bars.push({ a: M(a), b: M(b), ra: ra * k * B, rb: rb * k * B, joint: j[joint], ...o, melt: (o.melt ?? 0.03) * k });
  if (F.wide) { const c = lathe; mesh.using({ bind: rigid(j.body) }, () => mesh.inside([k * F.wide, 0, 0, 0, k, 0, 0, 0, k, 0, Y(ty) * k, tz * k], () => { const r = tr * B; const q = F.flat; c(mesh, [0, 0, 0], [[r * 0.35, -r * q * 0.72], [r * 0.80, -r * q * 0.62], [r * 0.97, -r * q * 0.18], [r * 1.04, r * q * 0.02], [r * 0.98, r * q * 0.22], [r * 0.80, r * q * 0.64], [r * 0.46, r * q * 0.90], [0.001, r * q]], (i) => (i < 2 ? tone(second, 0.9) : l), { sides: 26, crease: -2 }); if (!mesh.detail) for (const [x, z, s] of [[0.10, 0.05, 1], [-0.10, 0.05, 1], [0, -0.08, 1.2], [0.17, -0.10, 0.7], [-0.17, -0.10, 0.7], [0, 0.17, 0.7]]) ball(mesh, [x, r * q * (0.96 - (x * x + z * z) * 6), z], 0.030 * s, tone(l, 1.08), { sides: 8, tall: 0.6 }); for (const s of [1, -1]) for (const z of mesh.detail ? [] : [0.10, 0.20, 0.27]) lathe(mesh, [s * r * (1.02 - z * 0.55), 0, z], [[0.022, 0], [0, 0.0]], l, { sides: 4 }); })); } else {
    bar([0, Y(ty), tz + tr * 0.35], [0, Y(ty), tz - tr * 0.35], tr * 0.92, tr * 0.88, 'body', { wide: 1.12 });
    bar([0, Y(hy), hz - hr * 0.15], [0, Y(hy - 0.01), hz + hr * 0.25], hr, hr * 0.88, 'head', { wide: 1.12, melt: 0.02 });
    bar([0, Y(ty), tz], [0, Y(hy), hz - hr], tr * 0.45, hr * 0.5, 'body');
    if (F.tail) { const [, y, z, long, r] = F.tail; bar([0, Y(ty), tz - tr * 0.6], [0, Y(y), z + long * 0.75], tr * 0.30, tr * 0.26, 'rear', { melt: 0.02 }); if (F.plates) bar([0, Y(y), z + long * 0.9], [0, Y(y), z - long * 0.9], r * 1.05, r * 0.8, 'rear', { wide: 1.25 }); else { bar([0, Y(y), z + long * 0.42], [0, Y(y + 0.01), z - long * 0.35], r * 0.92, r * 0.86, 'rear', { wide: 1.04 }); bar([0, Y(y), z - long * 0.35], [0, Y(y - 0.05), z - long * 0.95], r * 0.7, r * 0.12, 'rear', { melt: 0.08 }); } }
    flesh(mesh, bars, paintAt, { cells: 40 });
  }
  mesh.using({ care: 5 }, () => {
    if (F.plates && F.tail) for (let i = 0; i < F.plates; i++) { const z = mix(tz + 0.02, F.tail[2] - F.tail[3] * 0.85, i / (F.plates - 1)); const r = mix(tr * 1.02, F.tail[4] * 0.92, i / (F.plates - 1)) * B; mesh.inside([k * 1.24, 0, 0, 0, 0, k, 0, -k, 0, 0, Y(0.035) * k, z * k], () => lathe(mesh, [0, 0, 0], [[r * 0.96, -0.055], [r * 1.06, -0.05], [r * 1.02, 0.03], [r * 0.9, 0.05]], i % 2 && m.pattern !== 'plain' ? second : tone(l, i % 2 ? 0.9 : 1.05), { sides: 14, caps: false, bind: rigid(i < 2 ? j.body : j.rear) })); }
    if (F.wingcase) { const [, y, z, long, r] = F.tail; for (const s of [1, -1]) mesh.inside([s * k, 0, 0, 0, k, 0, 0, 0, k, 0, Y(y) * k, z * k], () => mesh.using({ bind: rigid(j.rear), crease: -2 }, () => {
      const us = steps(0, PI * 0.60, mesh.detail ? 5 : 9); const vs = steps(0, 1, mesh.detail ? 5 : 10);
      const grid = vs.map((v) => us.map((u) => { const zz = mix(-long * 1.02, long * 0.80, v); const q = root(Math.max(0, 1 - ((v - 0.52) / 0.53) ** 2)); const R = r * B * 1.13 * (0.25 + 0.75 * q) * (q > 0 ? 1 : 0.6); return mesh.point([0.006 + sin(u) * R * 1.06, cos(u) * R + 0.004 * (u < 0.2 ? -1 : 1), zz]); }));
      mesh.rows(grid, (i) => (m.pattern === 'spots' && (i % 4 === 1) ? second : m.pattern === 'stripes' && i % 3 === 1 ? second : l), false);
    })); }
    const H = (x, y, z) => [x * hr * B, Y(hy) + y * hr * B, hz + z * hr * B]; const head = rigid(j.head);
    mesh.inside([k, 0, 0, 0, k, 0, 0, 0, k, 0, 0, 0], () => mesh.using({ bind: head }, () => {
      const glowing = m.glowing_eyes; const o = { glowing, plain: true };
      if (F.eyes === 'many') for (const s of [1, -1]) for (const [x, y, z, r] of [[0.34, 0.42, 0.98, 0.24], [0.80, 0.46, 0.72, 0.17], [0.42, 0.84, 0.60, 0.14], [0.84, 0.80, 0.28, 0.11]]) beadEye(mesh, H(s * x, y, z), [s * x * 0.8, y * 0.5, z], r * hr, m.eyes, o);
      if (F.eyes === 'pair') for (const s of [1, -1]) beadEye(mesh, H(s * 0.82, 0.36, 0.62), [s * 0.9, 0.4, 0.8], hr * 0.27, m.eyes, o);
      if (F.eyes === 'stalks') for (const s of [1, -1]) { const p = [s * 0.12, Y(hy + 0.15), hz + 0.05]; tube(mesh, [[s * 0.10, Y(hy - 0.04), hz - 0.02], p], 0.020, l, { sides: 7 }); beadEye(mesh, add(p, [0, 0.03, 0.005]), [s * 0.25, 0.1, 1], 0.047, m.eyes, { glowing }); }
      if (F.fangs) for (const s of [1, -1]) { tube(mesh, [H(s * 0.36, -0.15, 0.85), H(s * 0.42, -0.50, 1.18), H(s * 0.34, -0.95, 1.10)], [hr * 0.30, hr * 0.27, hr * 0.17], l, { sides: 7, steps: 2 }); tube(mesh, [H(s * 0.34, -0.90, 1.12), H(s * 0.28, -1.25, 1.18), H(s * 0.12, -1.5, 1.0)], [hr * 0.13, hr * 0.09, 0.001], look('#1c1412', 'bone', { shine: 160 }), { sides: 6, steps: 2 }); }
      if (F.eyes === 'many') for (const s of [1, -1]) tube(mesh, [H(s * 0.75, -0.2, 0.7), H(s * 1.2, 0.1, 1.5), H(s * 1.0, -0.8, 2.2)], [hr * 0.17, hr * 0.17, hr * 0.10], l, { sides: 6, steps: 3 });
      if (F.feelers) for (const s of [1, -1]) tube(mesh, [H(s * 0.4, 0.3, 0.9), H(s * 0.8, 1.2, 1.4), H(s * 0.9, 0.9, 2.4)], [0.013, 0.011, 0.006], dark, { sides: 5, steps: 3 });
      if (F.horn) { tube(mesh, [H(0, 0.3, 0.7), H(0, 0.9, 1.7), H(0, 2.4, 2.1), H(0, 3.2, 1.7)], [hr * 0.40, hr * 0.32, hr * 0.22, 0.004], dark, { sides: 9, steps: 3 }); for (const s of [1, -1]) tube(mesh, [H(s * 0.5, -0.3, 0.9), H(s * 0.7, -0.4, 1.4), H(s * 0.2, -0.45, 1.8)], [hr * 0.16, hr * 0.12, 0.002], dark, { sides: 6, steps: 2 }); }
    }));
  });
  // Claws and a sting.
  const arms = [];
  if (F.claws) for (const [s, side] of [[1, 'right'], [-1, 'left']]) {
    const c = F.claws * m.claws; const w = F.wide ? 0.38 : 0.13;
    const a = [s * w, Y(ty), tz + (F.wide ? 0.16 : 0.10)]; const b = add(a, [s * 0.17 * c, 0.06, 0.14 * c]); const h = add(b, [-s * 0.03 * c, 0.01, 0.17 * c]);
    put(`arm_${side}`, 'body', a); put(`claw_${side}`, `arm_${side}`, b); put(`pincer_${side}`, `claw_${side}`, add(h, [s * 0.035 * c, 0, 0.10 * c]));
    arms.push([j[`arm_${side}`], j[`claw_${side}`], j[`pincer_${side}`]]);
    const T = 0.040 * c;
    tube(mesh, [along(a, [s, 0, 0], -0.04), mixed(a, b, 0.5), b].map(M), [T * 0.8, T, T * 0.9].map((v) => v * k), l, { sides: 8, steps: 2, bind: rigid(j[`arm_${side}`]) });
    mesh.using({ bind: rigid(j[`claw_${side}`]) }, () => { tube(mesh, [b, mixed(b, h, 0.45), h].map(M), [T * 0.8, T * 0.85, T * 0.8].map((v) => v * k), l, { sides: 8, steps: 2 }); tube(mesh, [add(h, [0, 0, -0.03 * c]), add(h, [s * 0.01 * c, 0, 0.05 * c]), add(h, [0.0, 0, 0.12 * c]), add(h, [-s * 0.035 * c, 0, 0.19 * c]), add(h, [s * 0.02 * c, 0, 0.27 * c])].map(M), [T * 0.8, T * 1.75, T * 1.35, T * 0.7, 0.002].map((v) => v * k), (t) => (t > 0.86 ? dark : l), { sides: 10, steps: 3, flat: 0.72, hint: [0, 1, 0] }); });
    const p = add(h, [s * 0.035 * c, 0, 0.10 * c]);
    tube(mesh, [add(p, [0, 0, -0.03 * c]), add(p, [s * 0.05 * c, 0, 0.05 * c]), add(p, [s * 0.045 * c, 0, 0.12 * c]), add(p, [0.0, 0, 0.18 * c])].map(M), [T * 0.6, T * 0.62, T * 0.45, 0.002].map((v) => v * k), (t) => (t > 0.8 ? dark : l), { sides: 7, steps: 3, flat: 0.8, hint: [0, 1, 0], bind: rigid(j[`pincer_${side}`]) });
  }
  const tail = [];
  if (F.sting) {
    const P = [[0, 0.05, -0.36], [0, 0.10, -0.52], [0, 0.22, -0.66], [0, 0.38, -0.71], [0, 0.54, -0.66], [0, 0.66, -0.53]].map(([x, y, z]) => [x, Y(y), z]);
    P.forEach((p, i) => { put(`tail_${i + 1}`, i ? `tail_${i}` : 'rear', p); tail.push(j[`tail_${i + 1}`]); });
    for (let i = 0; i < 5; i++) { const r = mix(0.082, 0.056, i / 4) * B; const bind = rigid(tail[i]); tube(mesh, [mixed(P[i], P[i + 1], -0.06), mixed(P[i], P[i + 1], 0.25), mixed(P[i], P[i + 1], 0.75), mixed(P[i], P[i + 1], 1.0)].map(M), [r * 0.72, r, r * 1.05, r * 0.74].map((v) => v * k), i % 2 && m.pattern !== 'plain' ? second : tone(l, i % 2 ? 0.92 : 1.04), { sides: 9, steps: 2, bind, tip: 0.3, hint: [1, 0, 0] }); }
    const e = P[5]; tube(mesh, [add(e, [0, -0.01, -0.03]), add(e, [0, 0.03, 0.06]), add(e, [0, 0.01, 0.14]), add(e, [0, -0.06, 0.20]), add(e, [0, -0.14, 0.20])].map(M), [0.04, 0.072, 0.052, 0.018, 0.001].map((v) => v * k), (t) => (t > 0.6 ? look('#1c1412', 'bone', { shine: 170 }) : l), { sides: 9, steps: 3, bind: rigid(tail[5]), hint: [1, 0, 0] });
  }
  const points = { head: { joint: j.head, frame: [1, 0, 0, 0, 1, 0, 0, 0, 1, ...M([0, Y(hy), hz])] }, eyes: { joint: j.head, frame: [1, 0, 0, 0, 1, 0, 0, 0, 1, ...M([0, Y(hy) + hr * 0.4, hz + hr])] }, mouth: { joint: j.head, frame: [1, 0, 0, 0, 1, 0, 0, 0, 1, ...M([0, Y(hy) - hr * 0.6, hz + hr * 1.2])] }, back: { joint: j.body, frame: [1, 0, 0, 0, 1, 0, 0, 0, 1, ...M([0, Y(ty) + tr * (F.flat ?? 1) * B, tz])] }, ...(F.tail ? { rear: { joint: j.rear, frame: [1, 0, 0, 0, 1, 0, 0, 0, 1, ...M([0, Y(F.tail[1]) + F.tail[4] * B, F.tail[2]])] } } : {}) };
  const rig = finish(mesh, m, 'crawler', list, points, joints, parts);
  rig.bug = { j, legs, arms, tail, size: k, leg: (F.foot - F.hip) * m.legs * k, stand: Y(ty) * k };
  return rig;
}

/** Hands over the joints, lets the added parts be drawn and makes the rig. */
function finish(mesh, m, kind, list, points, joints, parts) {
  joints.list.length = 0; joints.list.push(...list);
  const extra = parts(mesh, m, joints, Object.fromEntries(Object.entries(points).map(([n, p]) => [n, p.frame])), (name) => points[name]?.joint);
  for (const [name, f] of Object.entries(extra)) points[name] = { joint: f.joint ?? 0, frame: f.slice(0, 12) };
  const rig = new Rig(kind, joints.list, points);
  rig.moves = joints.moves; rig.own = list.length;
  return rig;
}

// ---- Creatures without legs: a chain of joints from the head to the tail ----

const LINKS = 9;
const CHAINS = {
  snake: { r: [0.030, 0.026, 0.036, 0.042, 0.042, 0.040, 0.034, 0.026, 0.016, 0.006], low: true, head: 0.075 },
  worm: { r: [0.050, 0.070, 0.076, 0.072, 0.074, 0.072, 0.070, 0.066, 0.056, 0.024], low: true, maw: true },
  fish: { r: [0.055, 0.125, 0.175, 0.185, 0.165, 0.130, 0.090, 0.055, 0.035, 0.025], wide: 0.46, fins: 'fish' },
  shark: { r: [0.030, 0.075, 0.108, 0.125, 0.122, 0.102, 0.074, 0.046, 0.026, 0.018], wide: 0.86, fins: 'shark' },
};
const chainFields = (o) => ({ size: num(o.size, 0.03, 20), colour: colour(o.colour), belly_colour: colour(o.belly), second_colour: colour(o.second), eyes: colour(o.eyes), skin: word(o.skin, SKINS), pattern: word(o.marks, ['plain', 'stripes', 'spots']), bulk: num(1, 0.5, 2), glowing_eyes: flag('no'), wear: num(0, 0, 1) });
function buildChain(mesh, m, F, joints, parts, name) {
  const k = m.size; const list = []; const swims = !F.low; const wide = F.wide ?? 1.1; const B = m.bulk;
  const at = (t) => 0.5 - t; const R = (t) => { const q = clamp(t, 0, 1) * (F.r.length - 1); const i = Math.min(F.r.length - 2, Math.floor(q)); const f = q - i; const p = (n) => F.r[clamp(n, 0, F.r.length - 1)]; return Math.max(0.004, 0.5 * (2 * p(i) + (p(i + 1) - p(i - 1)) * f + (2 * p(i - 1) - 5 * p(i) + 4 * p(i + 1) - p(i + 2)) * f * f + (3 * p(i) - p(i - 1) - 3 * p(i + 1) + p(i + 2)) * f * f * f)) * B; };
  const mid = swims ? 0.5 : 0; const Y = (t) => (swims ? 0 : R(t) * 0.92);
  // The chain starts in the middle for swimmers and at the head for crawlers on the ground.
  for (let i = 0; i <= LINKS; i++) list.push({ name: i ? `link_${i}` : 'head', parent: i - 1, at: [0, Y(i / LINKS) * k, at(i / LINKS) * k] });
  void mid; const jaw = list.length; list.push({ name: 'jaw', parent: 0, at: [0, Y(0.03) * k, at(0.075) * k] });
  const l = look(m.colour, skinOf(m), { wear: m.wear * 0.5, shine: swims ? 170 : null }); const pale = look(m.belly_colour, skinOf(m), { wear: m.wear * 0.5, shine: swims ? 150 : null }); const mark = look(m.second_colour, skinOf(m), { wear: m.wear * 0.5, shine: swims ? 170 : null });
  const bindAt = (t) => { const q = clamp(t, 0, 1) * LINKS; const i = Math.floor(q); return i >= LINKS ? rigid(LINKS) : shared([i, 1 - (q - i), i + 1, q - i]); };
  const n = mesh.detail === 2 ? 6 : mesh.detail ? 9 : 16; const rows = mesh.detail === 2 ? 12 : mesh.detail ? 24 : 56; const start = F.head ? 0.055 : 0;
  mesh.using({ crease: -2, care: 1 }, () => {
    const grid = Array.from({ length: rows + 1 }, (_, i) => { const u = i / rows; const t = mix(start, 1, swims ? u ** 2 * 0.35 + u * 0.65 : u); return [t, Array.from({ length: n }, (__, c) => { const a = (c / n) * 2 * PI; const r = R(t); const flat = !swims && sin(a) < 0 ? 0.86 : 1; return mesh.point([cos(a) * r * wide * k, (Y(t) + sin(a) * r * flat) * k, at(t) * k], bindAt(t)); })]; });
    const paint = (t, a) => { const s = sin(a); if (s < -0.35) return pale; if (m.pattern === 'stripes') return sin(t * (swims ? 30 : 75)) > 0.25 && s > (swims ? -0.2 : -0.1) ? mark : l; if (m.pattern === 'spots') return sin(t * 95) > 0.1 && Math.abs(cos(a)) < 0.75 && s > 0.1 ? mark : l; if (m.pattern === 'plain' && F.maw) return sin(t * 95) > 0.7 ? mark : l; return l; };
    mesh.rows(grid.map(([, row]) => row), (i, c) => paint(grid[i][0], ((c + 0.5) / n) * 2 * PI));
    mesh.cap(grid[0][1], l, false, [0, 0, R(start) * 0.5 * k]); mesh.cap(grid[rows][1], l, true, [0, 0, -0.01 * k]);
  });
  const head = rigid(0); const dark = look([18, 14, 16], 'plain', { shine: 150 }); const bone = look('#f4ecd8', 'bone');
  const K = (p) => p.map((v) => v * k);
  if (F.head) { // a flat head, broad at the jaws
    const h = F.head * root(B); const y = Y(0.03) + 0.004;
    mesh.using({ bind: head, care: 6 }, () => {
      flesh(mesh, [{ a: K([0, y + 0.004, 0.44]), b: K([0, y + 0.006, 0.47]), ra: h * 0.44 * k, rb: h * 0.46 * k, wide: 1.3, joint: 0, melt: 0.02 * k }, { a: K([0, y + 0.004, 0.48]), b: K([0, y, 0.545]), ra: h * 0.40 * k, rb: h * 0.24 * k, wide: 1.25, joint: 0, melt: 0.02 * k }, ...[1, -1].map((s) => ({ a: K([s * h * 0.36, y, 0.462]), b: K([s * h * 0.30, y, 0.485]), ra: h * 0.30 * k, rb: h * 0.24 * k, joint: 0, melt: 0.02 * k }))], (p) => (p[1] < (y - h * 0.12) * k ? pale : l), { cells: 18, care: 5 });
      for (const s of [1, -1]) { beadEye(mesh, K([s * h * 0.42, y + h * 0.26, 0.508]), [s, 0.35, 0.6], h * 0.13 * k, m.eyes, { glowing: m.glowing_eyes, slit: true }); if (!mesh.detail) ball(mesh, K([s * h * 0.14, y + h * 0.10, 0.561]), h * 0.03 * k, dark, { sides: 5 }); }
      tube(mesh, [[0, y - h * 0.2, 0.55], [0, y - h * 0.22, 0.585], [0, y - h * 0.2, 0.60]].map(K), h * 0.028 * k, look('#a02030', 'skin'), { sides: 4, steps: 1 }); for (const s of [1, -1]) tube(mesh, [[0, y - h * 0.2, 0.60], [s * 0.008, y - h * 0.2, 0.618]].map(K), h * 0.02 * k, look('#a02030', 'skin'), { sides: 4, steps: 1 });
    });
    mesh.using({ bind: rigid(jaw), care: 6 }, () => { tube(mesh, [[0, y - h * 0.24, 0.45], [0, y - h * 0.27, 0.50], [0, y - h * 0.20, 0.548]].map(K), [h * 0.36, h * 0.34, h * 0.16].map((v) => v * k), pale, { sides: 9, steps: 2, flat: 0.42, hint: [0, 1, 0], tip: 0.4 }); for (const s of [1, -1]) if (!mesh.detail) lathe(mesh, K([s * h * 0.16, y - h * 0.18, 0.535]), [[h * 0.05 * k, 0], [0, h * 0.22 * k]], bone, { sides: 5 }); });
  }
  if (F.maw) mesh.using({ bind: head, care: 5 }, () => { // a round mouth full of teeth
    mesh.inside([k, 0, 0, 0, 0, k, 0, -k, 0, 0, Y(0) * k, 0.5 * k], () => { const r = R(0); lathe(mesh, [0, 0, 0], [[r * 1.02, -0.02], [r * 1.16, 0.008], [r * 1.05, 0.026], [r * 0.80, 0.012], [r * 0.45, -0.03], [0.001, -0.05]], (i) => (i < 2 ? l : i < 3 ? look('#b05a5a', 'skin', { shine: 140 }) : look('#3a1418', 'skin', { shine: 140 })), { sides: 14 }); const t = mesh.detail ? 5 : 10; for (let i = 0; i < t; i++) { const a = (i / t) * 2 * PI; tube(mesh, [[cos(a) * r * 0.92, 0.008, sin(a) * r * 0.92], [cos(a) * r * 0.74, 0.034, sin(a) * r * 0.74], [cos(a) * r * 0.46, 0.040, sin(a) * r * 0.46]], [r * 0.12, r * 0.09, 0.0008], bone, { sides: 5, steps: 1 }); } });
  });
  if (F.fins) {
    const shark = F.fins === 'shark'; const fin = look(m.second_colour, 'skin', { shine: 120 }); const own = shark ? l : fin; const plate = (pts, thick, bind, paint = own) => { const mid = pts.reduce((s, p) => add(s, p), [0, 0, 0]).map((v) => v / pts.length); const before = mesh.triangles; mesh.using({ bind, crease: -2, care: 4 }, () => { const ring = pts.map((p) => mesh.point(K(p))); mesh.cap(ring, paint, true, K(thick)); const other = pts.map((p) => mesh.point(K(p))); mesh.cap(other, paint, false, K(thick.map((v) => -v))); }); void before; void mid; };
    const E = R(0.08);
    // Outlines run anticlockwise as seen from the fish's right.
    const side = (line, th, bind) => plate(line.map(([z, y]) => [0, y, z]).reverse(), [th, 0, 0], bind);
    if (shark) {
      side([[0.10, R(0.4) * 0.9], [0.03, R(0.4) + 0.06], [-0.055, R(0.5) + 0.125], [-0.045, R(0.5) + 0.05], [-0.05, R(0.55) * 0.9]], 0.011, bindAt(0.48));
      side([[-0.40, 0.012], [-0.47, 0.075], [-0.565, 0.185], [-0.525, 0.07], [-0.505, 0.0], [-0.525, -0.045], [-0.55, -0.105], [-0.47, -0.05], [-0.40, -0.012]], 0.010, rigid(LINKS));
      for (const s of [1, -1]) { const p = [[s * 0.075, -0.045, 0.14], [s * 0.17, -0.085, 0.06], [s * 0.255, -0.12, -0.03], [s * 0.16, -0.085, 0.005], [s * 0.075, -0.05, 0.03]]; plate(s > 0 ? p : [...p].reverse(), [0, 0.010, 0], bindAt(0.36)); if (!mesh.detail) for (let g = 0; g < 4; g++) { const t = 0.255 + g * 0.018; tube(mesh, steps(-0.55, 0.45, 3).map((a) => K([s * cos(a) * R(t) * wide * 1.005, sin(a) * R(t) * 1.005, at(t) - 0.010 * a])), 0.0028 * k, dark, { sides: 4, steps: 1, bind: bindAt(t) }); } }
    } else {
      side([[0.16, R(0.34) * 0.93], [0.07, R(0.42) + 0.10], [-0.06, R(0.5) + 0.085], [-0.18, R(0.65) + 0.045], [-0.20, R(0.7) * 0.85]], 0.008, bindAt(0.5));
      side([[-0.43, 0.02], [-0.52, 0.10], [-0.64, 0.17], [-0.60, 0.06], [-0.575, 0], [-0.60, -0.06], [-0.64, -0.17], [-0.52, -0.10], [-0.43, -0.02]], 0.010, rigid(LINKS));
      side([[-0.10, -R(0.62) * 0.9], [-0.20, -R(0.7) * 0.8], [-0.25, -R(0.75) - 0.07], [-0.16, -R(0.65) - 0.07]], 0.007, bindAt(0.68));
      for (const s of [1, -1]) { const p = [[s * R(0.3) * wide * 0.96, -0.03, 0.18], [s * (R(0.3) * wide + 0.05), -0.06, 0.09], [s * (R(0.3) * wide + 0.055), -0.115, 0.05], [s * R(0.3) * wide * 0.94, -0.075, 0.155]]; plate(s > 0 ? p : [...p].reverse(), [s * 0.006, 0, 0], bindAt(0.32)); }
    }
    mesh.using({ bind: bindAt(0.12) }, () => { for (const s of [1, -1]) beadEye(mesh, K([s * R(0.13) * wide * (shark ? 0.93 : 0.94), R(0.13) * (shark ? 0.18 : 0.30), at(0.13)]), [s, 0.05, 0.25], (shark ? 0.013 : 0.036) * k, m.eyes, { glowing: m.glowing_eyes }); });
    if (!mesh.detail) { // the mouth
      const t0 = shark ? 0.13 : 0.02; const y0 = shark ? -0.55 : -0.25; void E;
      if (shark) { for (let i = 0; i < 11; i++) { const a = mix(-1.15, 1.15, i / 10); const t = 0.115 + 0.075 * (1 - cos(a)); const r = R(t); const x = sin(a) * r * wide * 0.80; const y = -root(Math.max(0, 1 - (x / (r * wide)) ** 2)) * r; mesh.using({ bind: bindAt(t) }, () => lathe(mesh, K([x, y - 0.010, at(t)]), [[0, 0], [0.0072 * k, 0.014 * k]], bone, { sides: 4 })); } tube(mesh, steps(-1.25, 1.25, 8).map((a) => { const t = 0.115 + 0.075 * (1 - cos(a)); const r = R(t); const x = sin(a) * r * wide * 0.82; return K([x, -root(Math.max(0, 1 - (x / (r * wide)) ** 2)) * r - 0.001, at(t)]); }), 0.0065 * k, look('#5a1c22', 'skin'), { sides: 5, steps: 1, bind: head }); } else tube(mesh, steps(-1.2, 1.2, 6).map((a) => { const t = t0 + 0.05 * (1 - cos(a)); const r = R(t); return K([sin(a) * r * wide * 1.0, r * y0, at(t) + 0.018 * cos(a)]); }), 0.0075 * k, tone(l, 0.6), { sides: 5, steps: 1, bind: head });
    }
  }
  const F0 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const rig = finish(mesh, m, 'chain', list, { head: { joint: 0, frame: [...F0, ...K([0, Y(0.03), 0.47])] }, eyes: { joint: 0, frame: [...F0, ...K([0, Y(0.03) + 0.02, 0.5])] }, mouth: { joint: 0, frame: [...F0, ...K([0, Y(0.03), 0.54])] }, back: { joint: 4, frame: [...F0, ...K([0, Y(0.45) + R(0.45), 0.05])] }, tail: { joint: LINKS, frame: [...F0, ...K([0, Y(1), -0.5])] } }, joints, parts);
  rig.chain = { size: k, swims, jaw, links: LINKS + 1, name, gap: (1 / LINKS) * k, lift: Boolean(F.head) };
  return rig;
}

// ---- Soft things ----

const softFields = (o) => ({ size: num(o.size, 0.05, 6), colour: colour(o.colour), second_colour: colour(o.second), eyes: colour(o.eyes), face: word(o.face, ['none', 'happy', 'angry', 'hollow']), glowing_eyes: flag(o.glow ?? 'no'), spikes: whole(0, 0, 24), wear: num(0, 0, 1) });
function buildSoft(mesh, m, F, joints, parts) {
  const k = m.size; const ghost = F.ghost; const high = ghost ? 1 : 0.72; const list = [{ name: 'body', parent: -1, at: [0, (ghost ? 0.42 : 0.20) * k, 0] }, { name: 'top', parent: 0, at: [0, high * 0.72 * k, 0] }];
  const ringOf = 6; for (let i = 0; i < ringOf; i++) { const a = (i / ringOf) * 2 * PI; list.push({ name: `side_${i + 1}`, parent: 0, at: [cos(a) * 0.34 * k, 0.12 * k, sin(a) * 0.34 * k] }); }
  const l = look(m.colour, ghost ? 'cloth' : 'plastic', ghost ? { shine: 40 } : { shine: 225 }); const n = mesh.detail === 2 ? 8 : mesh.detail ? 14 : 30; const rows = mesh.detail === 2 ? 6 : mesh.detail ? 10 : 22;
  const line = ghost ? (v) => [0.27 * root(Math.max(0.002, 1 - (clamp((v - 0.70) / 0.30, 0, 1)) ** 2)) * mix(1.32, 1, soft(0, 0.5, v)), 0.10 + v * 0.90] : (v) => { const a = mix(-0.42, PI / 2, v); return [0.47 * cos(a) * (1 + 0.10 * hill(((v - 0.12) / 0.3) ** 2)), 0.72 * (sin(a) + 0.408) / 1.408]; };
  const at = (v, a) => { const [r, y] = line(v); const fold = ghost ? 1 + (1 - v) ** 2 * 0.10 * sin(a * 7) + (1 - v) * 0.03 * sin(a * 3 + 1) : 1 + 0.02 * sin(a * 3 + v * 4); const edge = ghost ? (1 - v) ** 4 * 0.07 * sin(a * 7 + 0.8) : 0; return [cos(a) * r * fold, y - edge, sin(a) * r * fold * (ghost ? 0.92 : 1)]; };
  const bindAt = (v, a) => { const up = soft(0.25, 0.9, v); const q = (a / (2 * PI)) * ringOf; const i = Math.floor(q) % ringOf; const f = q - Math.floor(q); const out = (1 - up) * (ghost ? 0.8 * (1 - soft(0, 0.6, v)) : 0.75); return shared([1, up, 0, 1 - up - out, 2 + i, out * (1 - f), 2 + ((i + 1) % ringOf), out * f]); };
  mesh.using({ crease: -2 }, () => { const grid = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: n }, (__, c) => { const u = i / rows; const v = (ghost ? mix(u, 1 - (1 - u) ** 2, u) : u) * 0.99; const a = (c / n) * 2 * PI; return mesh.point(at(v, a).map((x) => x * k), bindAt(v, a)); })); mesh.rows(grid, (i) => tone(l, mix(0.82, 1.06, i / rows))); mesh.cap(grid[rows], tone(l, 1.06), true, [0, 0.002 * k, 0]); if (ghost) { const inner = grid[0].map((id) => { const p = mesh.at(id); return mesh.point([p[0] * 0.92, p[1] + 0.05 * k, p[2] * 0.92], mesh.binds[id]); }); mesh.between(inner, mesh.again(grid[0]), tone(l, 0.4)); mesh.cap(inner, tone(l, 0.25), false); } else mesh.cap(grid[0], tone(l, 0.7), false); });
  const front = (x, v) => { const r = line(v); return [x, r[1], root(Math.max(0.0001, r[0] ** 2 - x * x)) * (ghost ? 0.92 : 1)]; };
  const K = (p) => p.map((v) => v * k); const top = bindAt(ghost ? 0.76 : 0.52, PI / 2); const low = bindAt(ghost ? 0.60 : 0.27, PI / 2); const black = look([16, 12, 18], 'plain', { shine: 120 });
  mesh.using({ bind: top, care: 8 }, () => {
    if (m.face !== 'none') {
      const v = ghost ? 0.76 : 0.52; const x = ghost ? 0.085 : 0.13; const r = ghost ? 0.046 : 0.082;
      for (const s of [1, -1]) { const p = front(s * x, v); const d = unit([s * 0.35, ghost ? 0.05 : 0.25, 1]);
        if (m.face === 'hollow') { mesh.inside([...unit([1, 0, -s * 0.35]).map((q) => q * k), 0, 1.5 * k, 0, 0.3 * s * 0.4 * k, 0, 0.4 * k, ...K(p)], () => ball(mesh, [0, 0, 0], r, black, { sides: 12 })); if (m.glowing_eyes) beadEye(mesh, K(along(p, d, 0.012)), d, r * 0.34 * k, m.eyes, { glowing: true }); } else { beadEye(mesh, K(along(p, d, -r * 0.55)), d, r * k, m.eyes, { glowing: m.glowing_eyes }); if (m.face === 'angry') tube(mesh, [along(add(p, [s * r * 1.1, r * 1.05, 0]), d, 0.03), along(add(p, [-s * r * 0.9, r * 0.45, 0]), d, 0.06)].map(K), [r * 0.22 * k, r * 0.30 * k], tone(l, 0.5), { sides: 6 }); } }
      const y = ghost ? 0.60 : 0.27; const w = ghost ? 0.05 : 0.13; if (m.face === 'hollow') mesh.inside([k, 0, 0, 0, 1.7 * k, 0, 0, 0, 0.4 * k, ...K(front(0, y))], () => ball(mesh, [0, 0, 0], w, black, { sides: 12 }));
      else tube(mesh, steps(-1, 1, 8).map((u) => { const p = front(u * w, y + (m.face === 'happy' ? 0.10 : -0.08) * u * u); return K([p[0], p[1], p[2] + 0.004]); }), 0.013 * k, black, { sides: 6, steps: 1, bind: low });
    }
    if (ghost) for (const s of [1, -1]) tube(mesh, [[s * 0.20, 0.62, 0.05], [s * 0.36, 0.60, 0.16], [s * 0.40, 0.56, 0.30], [s * 0.37, 0.52, 0.38]].map(K), [0.085, 0.075, 0.062, 0.018].map((q) => q * k), l, { sides: 10, steps: 3, bind: shared([1, 0.6, 0, 0.4]) });
    else if (!mesh.detail) for (const [x, y, z, r] of [[-0.16, 0.62, 0.22, 0.035], [0.27, 0.45, 0.20, 0.022], [-0.36, 0.30, 0.14, 0.026]]) ball(mesh, K([x, y * 0.95, z]), r * k, tone(l, 1.3), { sides: 8 });
    const second = look(m.second_colour, 'bone'); for (let i = 0; i < m.spikes; i++) { const v = mix(0.35, 0.95, ((i * 0.618) % 1)); const a = -PI / 2 + ((i * 2.4) % (PI * 1.3)) - PI * 0.65; const p = at(v, a); const o = unit([p[0], (p[1] - 0.25) * 1.2, p[2]]); tube(mesh, [along(p, o, -0.03), along(p, o, 0.12)].map(K), [0.05 * k, 0.001], second, { sides: 7, bind: bindAt(v, a < 0 ? a + 2 * PI : a) }); }
  });
  const F0 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const rig = finish(mesh, m, 'soft', list, { eyes: { joint: 1, frame: [...F0, ...K(front(0, ghost ? 0.76 : 0.52))] }, crown: { joint: 1, frame: [...F0, 0, high * k, 0] }, mouth: { joint: 1, frame: [...F0, ...K(front(0, ghost ? 0.6 : 0.27))] }, ...(ghost ? { hand_right: { joint: 1, frame: [...F0, ...K([0.37, 0.52, 0.38])] }, hand_left: { joint: 1, frame: [...F0, ...K([-0.37, 0.52, 0.38])] } } : {}) }, joints, parts);
  rig.soft = { size: k, ghost: Boolean(ghost), ring: ringOf, high: high * k };
  return rig;
}

const bug = (name, o) => ({ fields: bugFields(o), creature: (mesh, m, joints, parts) => buildBug(mesh, m, BUGS[name], joints, parts) });
const chain = (name, o) => ({ fields: chainFields(o), creature: (mesh, m, joints, parts) => buildChain(mesh, m, CHAINS[name], joints, parts, name) });
export const CRAWLERS = {
  spider: bug('spider', { size: 0.6, colour: '#3c2c28', second: '#8a4030', eyes: '#c02018', skin: 'fur', marks: 'stripes' }),
  scorpion: bug('scorpion', { size: 0.7, colour: '#8a5c30', second: '#4a3020', eyes: '#141010', skin: 'shell' }),
  crab: bug('crab', { size: 0.5, colour: '#b8482c', second: '#e8c8a0', eyes: '#201818', skin: 'shell' }),
  beetle: bug('beetle', { size: 0.5, colour: '#2e5a48', second: '#c09030', eyes: '#181414', skin: 'shell' }),
  ant: bug('ant', { size: 0.5, colour: '#5a2a1e', second: '#3a1a14', eyes: '#141010', skin: 'shell' }),
  snake: chain('snake', { size: 2.2, colour: '#5c7038', belly: '#d8cc98', second: '#33401f', eyes: '#e0a020', skin: 'scales', marks: 'stripes' }),
  worm: chain('worm', { size: 3, colour: '#a87a6a', belly: '#c8a08c', second: '#7a4e44', eyes: '#000000', skin: 'skin', marks: 'plain' }),
  fish: chain('fish', { size: 0.4, colour: '#d87a30', belly: '#f0dcb8', second: '#f0ece0', eyes: '#d8a030', skin: 'skin', marks: 'stripes' }),
  shark: chain('shark', { size: 3.2, colour: '#5e6e7c', belly: '#dce2e4', second: '#5e6e7c', eyes: '#14161a', skin: 'skin', marks: 'plain' }),
  slime: { fields: softFields({ size: 0.8, colour: '#58a848', second: '#e8e0c8', eyes: '#3a2c20', face: 'happy' }), creature: (mesh, m, joints, parts) => buildSoft(mesh, m, {}, joints, parts) },
  ghost: { fields: softFields({ size: 1.8, colour: '#d4dce4', second: '#e8e0c8', eyes: '#ff5030', face: 'hollow' }), creature: (mesh, m, joints, parts) => buildSoft(mesh, m, { ghost: true }, joints, parts) },
};
void size; void sub;
