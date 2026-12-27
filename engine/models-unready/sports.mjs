// Things for games and sport: balls, bats, rackets, wickets, goals, hoops and boards. The hand closes at the origin;
// bats and sticks stand along y. Balls lie round the origin.
import { PI, cos, mix, sin } from '../core/maths.mjs';
import { add, along, cross, dot, root, sub, unit } from '../core/models/space.mjs';
import { tone } from '../core/models/looks.mjs';
import { arc, ball, box, extrude, hoop, lathe, rod, steps, tube } from '../core/models/shapes.mjs';
import { around, forward, handAt, paints, soft, spot } from '../core/models/kit.mjs';
import { colour, num, word } from '../core/models/offer.mjs';

const HANDLE = handAt([0, 0, 0], [0, 1, 0], [0, 0, 1]);
const common = { colour: colour('#d8c49a'), second_colour: colour('#c23a2e'), grip_colour: colour('#22252c'), length: num(1, 0.4, 2), wear: num(0.15, 0, 1) };

// ---- Balls ----

const PHI = (1 + root(5)) / 2;
const ICO = [[0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI], [1, PHI, 0], [-1, PHI, 0], [1, -PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, 1], [-PHI, 0, -1]].map(unit);
const near = (a, b) => dot(a, b) > 0.4 && dot(a, b) < 0.5;
/** The twelve five-sided and twenty six-sided panels of a football, as points on a ball of radius 1. */
function panels() {
  const third = (a, b) => unit(along(a, sub(b, a), 1 / 3));
  const out = ICO.map((v) => {
    const x = unit(cross(v, Math.abs(v[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])); const y = cross(v, x);
    return { five: true, ring: ICO.filter((n) => near(v, n)).map((n) => ({ n, a: [dot(n, x), dot(n, y)] })).sort((p, q) => turnOf(p.a) - turnOf(q.a)).map(({ n }) => third(v, n)) };
  });
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    const [a, b, c] = [ICO[i], ICO[j], ICO[k]];
    if (near(a, b) && near(b, c) && near(a, c)) out.push({ five: false, ring: [third(a, b), third(b, a), third(b, c), third(c, b), third(c, a), third(a, c)] });
  }
  for (const p of out) { const [a, b, c] = p.ring; if (dot(cross(sub(c, a), sub(b, a)), a) < 0) p.ring.reverse(); }
  return out;
}
const turnOf = ([x, y]) => (y >= 0 ? 1 - x : 3 + x); // grows with the angle, for points on one circle
const PANELS = panels();
function football(mesh, r, light, dark, seam) {
  if (mesh.detail === 2) { // far away: a round ball with the dark panels as spots of colour
    const n = 12; const spots = PANELS.filter((p) => p.five).map((p) => unit(p.ring.reduce(add)));
    const rows = Array.from({ length: 7 }, (_, i) => Array.from({ length: n }, (__, j) => { const a = ((i + 0.5) / 7 - 0.5) * PI; const b = -(j / n) * 2 * PI; return mesh.point([cos(a) * cos(b) * r, sin(a) * r, cos(a) * sin(b) * r]); }));
    const paint = (i, j) => { const a = ((i + 1) / 7 - 0.5) * PI; const b = -((j + 0.5) / n) * 2 * PI; const m = [cos(a) * cos(b), sin(a), cos(a) * sin(b)]; return spots.some((q) => dot(q, m) > 0.93) ? dark : light; };
    mesh.rows(rows, paint); mesh.cap(rows[0], light, false, [0, -r * 0.03, 0]); mesh.cap(rows[6], light, true, [0, r * 0.03, 0]); return;
  }
  const cut = mesh.detail ? 1 : 3; const shares = mesh.detail ? [0.93, 1] : [0.55, 0.92, 1];
  mesh.using({ crease: 0.86, care: 3 }, () => { for (const { five, ring } of PANELS) {
    const n = ring.length; const m = unit(ring.reduce(add)); const l = five ? dark : light;
    const edge = ring.flatMap((p, i) => Array.from({ length: cut }, (_, k) => along(p, sub(ring[(i + 1) % n], p), k / cut)));
    const rows = shares.map((s) => edge.map((p) => { const q = unit(along(m, sub(p, m), s)); return mesh.point(q.map((v) => v * r * (s === 1 ? 0.975 : 1))); }));
    const middle = mesh.point(m.map((v) => v * r)); rows[0].forEach((p, i) => mesh.tri(p, rows[0][(i + 1) % rows[0].length], middle, l));
    for (let i = 0; i < rows.length - 1; i++) mesh.between(rows[i + 1], rows[i], i === rows.length - 2 ? seam : l);
  } });
}
/** A curve that winds round a ball twice, as the seam of a tennis ball does. */
const seamOf = (r) => steps(0, 2 * PI, 28).map((t) => { const p = unit([cos(t) + 0.42 * cos(3 * t), sin(t) - 0.42 * sin(3 * t), 1.30 * sin(2 * t)]); return p.map((v) => v * r); });
const BALLS = { football: 0.11, cricket: 0.0365, basketball: 0.12, tennis: 0.034, baseball: 0.037, volleyball: 0.105, rugby: 0.145, golf: 0.0215, bowling: 0.108, plain: 0.10, beach: 0.17 };
const ballGear = {
  fields: { kind: word('football', Object.keys(BALLS)), colour: colour('#f2f0ea'), second_colour: colour('#20242c'), size: num(1, 0.3, 6), wear: num(0.08, 0, 1) }, carry: 'ball',
  build(mesh, m) {
    const p = paints(m); const r = BALLS[m.kind] * m.size; const line = p(m.second_colour, 'rubber');
    const c = (x, usual) => (m.colour === '#f2f0ea' ? usual : x);
    const O = [0, 0, 0];
    if (m.kind === 'football') football(mesh, r, p(m.colour, 'plastic'), p(m.second_colour, 'plastic'), p('#8a8a86', 'rubber', 0.8));
    else if (m.kind === 'cricket') {
      const l = p(c(m.colour, '#8e1f1c'), 'leather'); ball(mesh, O, r, l, { sides: 24 });
      if (mesh.detail < 2) { const s = p('#f0e6d0', 'cloth'); for (const y of [-0.09, 0, 0.09]) hoop(mesh, [0, y * r, 0], r * root(1 - y * y) * 1.0, r * 0.026, y ? s : tone(l, 0.7), { sides: 30, round: 4, axis: 'y' }); if (!mesh.detail) around(mesh, 46, () => box(mesh, [0, 0, r * 1.002], [r * 0.03, r * 0.24, r * 0.035], s, { round: 0 })); }
    } else if (m.kind === 'basketball' || m.kind === 'volleyball') {
      const hoops = m.kind === 'basketball'; ball(mesh, O, r, p(c(m.colour, hoops ? '#c4622a' : '#e8dcb0'), hoops ? 'rubber' : 'leather'), { sides: 26 }); if (mesh.detail === 2) return { grip: HANDLE };
      const b = r * 0.016; for (const axis of ['x', 'y', 'z']) hoop(mesh, O, r * 1.0, b, line, { sides: 30, round: 4, axis });
      if (hoops) for (const s of [1, -1]) tube(mesh, steps(-PI / 2, PI / 2, 10).map((a) => { const q = unit([s * (0.92 - 0.35 * cos(a)), sin(a) * 0.86, cos(a) * 1.0]); return q.map((v) => v * r); }), b, line, { sides: 4, steps: 2 });
    } else if (m.kind === 'tennis' || m.kind === 'baseball') {
      const t = m.kind === 'tennis'; ball(mesh, O, r, p(c(m.colour, t ? '#cfe04a' : '#f2eee2'), t ? 'cloth' : 'leather'), { sides: 24 });
      if (mesh.detail < 2) tube(mesh, seamOf(r * 1.0), r * (t ? 0.035 : 0.028), t ? p('#f4f4ec', 'rubber') : p('#b8302a', 'cloth'), { sides: 4, steps: 2, caps: false });
    } else if (m.kind === 'rugby') {
      const l = p(c(m.colour, '#a4552c'), 'leather'); forward(mesh, O, () => { ball(mesh, O, r * 0.64, l, { sides: 20, tall: 1.56 }); if (mesh.detail < 2) for (const s of [1, -1]) { const y = s * r * 0.55; rod(mesh, [0, y - r * 0.035, 0], r * 0.64 * root(1 - (0.55 / 1.0) ** 2) * 1.02, r * 0.07, p('#f0ece0', 'leather'), { sides: 20, round: 0.001 }); } });
      if (!mesh.detail) for (let i = 0; i < 7; i++) { const z = (i - 3) * r * 0.11; box(mesh, [0, r * 0.64 * root(1 - (z / r) ** 2) * 1.01, z], [r * 0.20, r * 0.03, r * 0.035], p('#f0ece0', 'cloth'), { round: 0.001 }); }
    } else if (m.kind === 'bowling') { ball(mesh, O, r, p(c(m.colour, '#24367a'), 'painted', 1, { shine: 235 }), { sides: 26 }); if (mesh.detail < 2) for (const [x, z] of [[-0.12, 0.10], [0.12, 0.10], [0, -0.16]]) { const y = unit([x, 0.95, z]); const e = unit(cross(y, [0, 0, 1])); mesh.inside([...e, ...y, ...cross(e, y), ...y.map((v) => v * r * 0.990)], () => rod(mesh, [0, 0, 0], r * 0.085, r * 0.009, p('#08090c', 'rubber'), { sides: 14, round: 0 })); }; } else if (m.kind === 'beach') {
      const cs = [p(m.colour, 'plastic'), p(m.second_colour === '#20242c' ? '#d8433a' : m.second_colour, 'plastic'), p(m.colour, 'plastic'), p('#3a78c8', 'plastic'), p(m.colour, 'plastic'), p('#f0b030', 'plastic')]; const n = mesh.detail ? 12 : 24; const rows = mesh.detail ? 6 : 14;
      const grid = steps(-0.98, 0.98, rows).map((v) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * PI; const f = v * PI / 2; return mesh.point([cos(a) * cos(f) * r, sin(f) * r, sin(a) * cos(f) * r]); })); mesh.rows(grid, (_, j) => cs[Math.floor((j / n) * 6)]); mesh.cap(grid[0], cs[0], false, [0, -r * 0.002, 0]); mesh.cap(grid[rows], cs[0], true, [0, r * 0.002, 0]);
    } else ball(mesh, O, r, p(m.colour, 'plastic', 1, m.kind === 'golf' ? {} : { shine: 190 }), { sides: m.kind === 'golf' ? 16 : 26 });
    return { grip: handAt([0, 0, 0], [0, 1, 0], [0, 0, 1]), top: spot([0, r, 0]) };
  },
};

// ---- Bats, rackets and sticks ----

const wrap = (mesh, from, to, r, l) => { rod(mesh, [0, from, 0], r, to - from, l, { sides: 12, round: 0.002 }); if (!mesh.detail) for (let i = 0; i < 9; i++) rod(mesh, [0, mix(from, to, (i + 0.35) / 9), 0], r * 1.06, (to - from) * 0.05, tone(l, 0.8), { sides: 10, round: 0.001 }); };
const cricket_bat = {
  fields: common, carry: 'bat',
  build(mesh, m) {
    const p = paints(m); const k = m.length; const wood = p(m.colour, 'wood'); const paint = p(m.second_colour, 'painted');
    wrap(mesh, -0.21, 0.11, 0.0165, p(m.grip_colour, 'rubber')); rod(mesh, [0, -0.222, 0], 0.0185, 0.014, p(m.grip_colour, 'rubber', 0.8), { sides: 12 });
    // The blade: flat in front, a ridge behind; rows go up the bat.
    const rows = [[0.10, 0.017, 0.013, 0.015], [0.135, 0.032, 0.013, 0.021], [0.165, 0.052, 0.014, 0.026], [0.25, 0.054, 0.015, 0.031], [0.45, 0.054, 0.016, 0.042], [0.56, 0.054, 0.016, 0.044], [0.64, 0.053, 0.015, 0.032], [0.665, 0.047, 0.012, 0.020], [0.672, 0.036, 0.007, 0.011]];
    const at = (y) => (y < 0.12 ? y : 0.12 + (y - 0.12) * k);
    mesh.using({ crease: 0.45 }, () => { const grid = rows.map(([y, w, f, b]) => [[w, -0.004], [w, f * 0.7], [w * 0.86, f], [0, f * 1.12], [-w * 0.86, f], [-w, f * 0.7], [-w, -0.004], [-w * 0.45, -b * 0.62], [0, -b], [w * 0.45, -b * 0.62]].map(([x, z]) => mesh.point([x, at(y), z]))); mesh.rows(grid, (i, j) => (i === 7 ? tone(wood, 0.85) : wood)); mesh.cap(grid[0], wood, false); mesh.cap(grid.at(-1), tone(wood, 0.85), true); });
    if (mesh.detail < 2) { box(mesh, [0, at(0.33), 0.0172], [0.074, 0.17 * k, 0.003], paint, { round: 0.001 }); box(mesh, [0, at(0.33), 0.0178], [0.022, 0.17 * k, 0.003], p('#f4f2ea', 'painted'), { round: 0.001 }); for (const s of [1, -1]) box(mesh, [s * 0.027, at(0.33), -0.0225], [0.030, 0.13 * k, 0.003], paint, { round: 0.001 }); }
    return { grip: handAt([0, 0.03, 0], [0, 1, 0], [0, 0, 1]), support: handAt([0, -0.10, 0], [0, 1, 0], [0, 0, 1]), sweet: spot([0, at(0.5), 0.016]) };
  },
};
const club_bat = {
  fields: { ...common, nails: word('no', ['no', 'yes']) }, carry: 'heavy',
  build(mesh, m) {
    const p = paints(m); const k = m.length; const wood = p(m.colour, 'wood'); const L = 0.62 * k;
    lathe(mesh, [0, 0, 0], [[0.021, -0.155], [0.026, -0.150], [0.024, -0.140], [0.0135, -0.128], [0.0135, 0.06], [0.018, 0.2 * k], [0.028, 0.36 * k], [0.034, 0.5 * k], [0.034, L - 0.02], [0.026, L - 0.004], [0, L]], (i) => (i > 5 && i < 7 ? p(m.second_colour, 'painted') : wood), { sides: 16 }); wrap(mesh, -0.12, 0.08, 0.0152, p(m.grip_colour, 'leather'));
    if (m.nails === 'yes' && mesh.detail < 2) for (let i = 0; i < 12; i++) { const a = i * 2.4; const y = mix(0.36, 0.56, (i * 0.618) % 1) * k; tube(mesh, [[cos(a) * 0.028, y, sin(a) * 0.028], [cos(a) * 0.066, y + 0.004, sin(a) * 0.066]], [0.0028, 0.0012], p('#8c9096', 'steel'), { sides: 5 }); }
    return { grip: HANDLE, support: handAt([0, -0.095, 0], [0, 1, 0], [0, 0, 1]), sweet: spot([0, 0.5 * k, 0.034]) };
  },
};
const racket = {
  fields: { ...common, kind: word('tennis', ['tennis', 'badminton', 'table']), colour: colour('#c23a2e'), second_colour: colour('#f0eee4') }, carry: 'racket',
  build(mesh, m) {
    const p = paints(m); const k = m.length; const l = p(m.colour, m.kind === 'table' ? 'rubber' : 'painted'); const second = p(m.second_colour, 'painted');
    if (m.kind === 'table') { rod(mesh, [0, -0.055, 0], 0.013, 0.10, p('#b88a54', 'wood'), { sides: 10 }); const o = [[-0.012, 0.03], [0.012, 0.03], [0.04, 0.055], ...arc(0, 0.135, 0.078, -45, 225, 18), [-0.04, 0.055]].map(([x, y]) => [x * k, y * k]); extrude(mesh, o, 0.007, p('#c89a62', 'wood')); mesh.inside([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0.005], () => extrude(mesh, arc(0, 0.135 * k, 0.076 * k, 0, 345, 23), 0.004, l)); mesh.inside([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -0.005], () => extrude(mesh, arc(0, 0.135 * k, 0.076 * k, 0, 345, 23), 0.004, p('#1c1e24', 'rubber'))); return { grip: HANDLE, sweet: spot([0, 0.135 * k, 0.007]) }; }
    const b = m.kind === 'badminton'; const [w, h, y, r] = (b ? [0.092, 0.118, 0.42, 0.0048] : [0.118, 0.155, 0.38, 0.0095]).map((v) => v * k);
    wrap(mesh, -0.10, 0.09, b ? 0.0125 : 0.0165, p(m.grip_colour, 'leather')); rod(mesh, [0, -0.108, 0], b ? 0.0145 : 0.0195, 0.012, p(m.grip_colour, 'rubber', 0.7), { sides: 10 });
    if (b) tube(mesh, [[0, 0.08, 0], [0, y - h, 0]], 0.0042, p('#c8ccd2', 'steel'), { sides: 7 });
    else { for (const s of [1, -1]) tube(mesh, [[s * 0.006, 0.07, 0], [s * 0.016 * k, 0.15 * k, 0], [s * 0.052 * k, y - h * 0.90, 0]], 0.0095, l, { sides: 7, steps: 2, flat: 1.3 }); }
    const ring = steps(-PI / 2, PI * 1.5, 26).map((a) => [cos(a) * w, y + sin(a) * h, 0]);
    tube(mesh, ring, r, (t) => (t > 0.36 && t < 0.64 ? second : l), { sides: 7, steps: 1, flat: b ? 1 : 1.35, caps: false });
    if (mesh.detail < 2) { const string = p('#f0eee0', 'plastic'); const n = mesh.detail ? 5 : 11; for (let i = 1; i < n; i++) { const u = (i / n) * 2 - 1; const q = root(1 - u * u); tube(mesh, [[u * w, y - q * h, 0], [u * w, y + q * h, 0]], 0.0009 * (mesh.detail ? 2 : 1), string, { sides: 3 }); tube(mesh, [[-q * w, y + u * h, 0], [q * w, y + u * h, 0]], 0.0009 * (mesh.detail ? 2 : 1), string, { sides: 3 }); } }
    return { grip: HANDLE, sweet: spot([0, y, 0.004]) };
  },
};
const hockey_stick = {
  fields: { ...common, kind: word('ice', ['ice', 'field', 'golf']) }, carry: 'bat',
  build(mesh, m) {
    const p = paints(m); const k = m.length; const wood = p(m.colour, m.kind === 'golf' ? 'steel' : 'wood'); wrap(mesh, -0.20, 0.10, 0.015, p(m.grip_colour, 'rubber'));
    if (m.kind === 'ice') { box(mesh, [0, 0.10 + 0.50 * k, 0], [0.020, 1.02 * k, 0.030], wood, { round: 0.004 }); mesh.inside([0, 0, 1, 0, 1, 0, -1, 0, 0, 0, 1.09 * k, 0], () => extrude(mesh, [[-0.017, -0.06], [0.017, -0.06], [0.034, 0.012], [0.075, 0.040], [0.30, 0.048], [0.325, 0.058], [0.330, 0.095], [0.310, 0.118], [0.035, 0.118], [0.0, 0.095], [-0.013, 0.05]], 0.014, p(m.second_colour, 'rubber'))); } else if (m.kind === 'field') tube(mesh, [[0, 0.05, 0], [0, 0.5 * k, 0], [0, 0.72 * k, 0], [0, 0.80 * k, 0.03], [0, 0.79 * k, 0.085], [0, 0.735 * k, 0.10]], [0.013, 0.015, 0.018, 0.021, 0.019, 0.014], (t) => (t > 0.45 && t < 0.62 ? p(m.second_colour, 'painted') : wood), { sides: 9, steps: 3, flat: 0.75, hint: [1, 0, 0] });
    else { tube(mesh, [[0, 0.05, 0], [0, 0.88 * k, 0]], [0.0068, 0.0048], p('#c8ccd2', 'steel'), { sides: 8 }); mesh.inside([0, 0, 1, 0, 1, 0, -1, 0, 0, 0, 0.89 * k, 0], () => extrude(mesh, [[-0.012, -0.03], [0.012, -0.03], [0.03, -0.005], [0.085, -0.028], [0.095, 0.0], [0.08, 0.024], [0, 0.026], [-0.014, 0.01]], 0.022, p('#b8bec6', 'steel'))); }
    return { grip: handAt([0, 0.03, 0], [0, 1, 0], [0, 0, 1]), support: handAt([0, -0.10, 0], [0, 1, 0], [0, 0, 1]) };
  },
};

// ---- On the field ----

const field = { colour: colour('#f0eee8'), second_colour: colour('#d8a02c'), size: num(1, 0.3, 3), wear: num(0.12, 0, 1) };
const stumps = {
  fields: { ...field, colour: colour('#d8b070') },
  build(mesh, m, joints) {
    const p = paints(m); const k = m.size; const l = p(m.colour, 'wood'); const band = p(m.second_colour, 'painted');
    const each = [-0.095, 0, 0.095].map((x, i) => { const j = joints.add(`stump_${i + 1}`, [x * k, 0, 0], { by: 'open', axis: 'x', amount: [-24, 12, -46][i] }); lathe(mesh, [x * k, 0, 0], [[0.006, -0.02], [0.018, 0.02], [0.019, 0.50], [0.019, 0.53], [0.019, 0.56], [0.019, 0.59], [0.019, 0.69], [0.015, 0.705], [0.0, 0.70]].map(([r, y]) => [r * k, y * k]), (q) => (q === 2 || q === 4 ? band : l), { sides: 12, bind: [j, 1] }); return j; });
    for (const s of [1, -1]) { const j = joints.add(`bail_${s > 0 ? 'right' : 'left'}`, [s * 0.047 * k, 0.713 * k, 0], { by: 'open', axis: 'y', amount: s * 0.35, slide: true }); mesh.inside([0, -1, 0, 1, 0, 0, 0, 0, 1, s * 0.047 * k, 0.713 * k, 0], () => lathe(mesh, [0, 0, 0], [[0.004, -0.053], [0.0055, -0.040], [0.0055, -0.030], [0.0095, -0.022], [0.0095, 0.022], [0.0055, 0.030], [0.0055, 0.040], [0.004, 0.053]].map(([r, y]) => [r * k, y * k]), l, { sides: 8, bind: [j, 1] })); } void each;
    return { top: spot([0, 0.72 * k, 0]) };
  },
};
function net(mesh, corners, across, down, l, sag = 0) { // corners: lower left, lower right, upper right, upper left
  if (mesh.detail === 2) return;
  const at = (u, v) => { const a = along(corners[0], sub(corners[1], corners[0]), u); const b = along(corners[3], sub(corners[2], corners[3]), u); const p = along(a, sub(b, a), v); return [p[0], p[1], p[2] - sag * 4 * u * (1 - u) * v * (1 - v) * 4]; };
  const n = mesh.detail ? Math.ceil(across / 2) : across; const m = mesh.detail ? Math.ceil(down / 2) : down; const fine = sag ? 4 : 1; const r = mesh.detail ? 0.006 : 0.0035;
  for (let i = 0; i <= n; i++) tube(mesh, steps(0, 1, fine).map((v) => at(i / n, v)), r, l, { sides: 3, steps: 1, caps: false });
  for (let i = 0; i <= m; i++) tube(mesh, steps(0, 1, fine).map((u) => at(u, i / m)), r, l, { sides: 3, steps: 1, caps: false });
}
const goal = {
  fields: { ...field, width: num(3.66, 1, 8), height: num(2.1, 0.8, 3) },
  build(mesh, m) {
    const p = paints(m); const l = p(m.colour, 'painted'); const [w, h, r] = [m.width / 2, m.height, 0.05]; const d = m.height * 0.55; const top = m.height * 0.32; const thin = p('#c0c4ca', 'metal');
    tube(mesh, [[-w, 0, 0], [-w, h - 0.0001, 0]], r, l, { sides: 12 }); tube(mesh, [[w, 0, 0], [w, h, 0]], r, l, { sides: 12 }); tube(mesh, [[-w - r * 0.9, h, 0], [w + r * 0.9, h, 0]], r, l, { sides: 12 });
    for (const s of [1, -1]) tube(mesh, [[s * w, h, -r], [s * w, h, -top], [s * w, 0.03, -d], [s * w, 0.03, 0]], 0.022, thin, { sides: 7, steps: 1 }); tube(mesh, [[-w, 0.03, -d], [w, 0.03, -d]], 0.022, thin, { sides: 7 });
    const n = p('#f4f4f0', 'cloth'); const wide = Math.round(m.width * 4.5);
    net(mesh, [[w, 0.03, -d], [-w, 0.03, -d], [-w, h, -top], [w, h, -top]], wide, 9, n, 0.10); net(mesh, [[-w, h, 0], [w, h, 0], [w, h, -top], [-w, h, -top]], wide, 3, n, 0); for (const s of [1, -1]) net(mesh, [[s * w, 0.03, 0], [s * w, 0.03, -d], [s * w, h, -top], [s * w, h, 0]], 5, 9, n, 0);
    return { mouth: spot([0, h / 2, 0]) };
  },
};
const basket = {
  fields: { ...field, second_colour: colour('#d8522c'), height: num(3.05, 1, 4), board: word('glass', ['glass', 'wood']) },
  build(mesh, m) {
    const p = paints(m); const h = m.height; const post = p('#3a4250', 'painted'); const rim = p(m.second_colour, 'painted'); const white = p(m.colour, 'painted');
    box(mesh, [0, 0.10, -1.5], [0.9, 0.20, 1.1], p('#2a2e38', 'plastic'), { round: 0.05 }); tube(mesh, [[0, 0.15, -1.45], [0, h * 0.62, -1.4], [0, h + 0.1, -1.0], [0, h + 0.28, -0.44]], [0.085, 0.08, 0.065, 0.055], post, { sides: 10, steps: 4 }); tube(mesh, [[0, h * 0.72, -1.36], [0, h + 0.05, -0.44]], 0.035, post, { sides: 8 });
    box(mesh, [0, h + 0.38, -0.40], [1.80, 1.05, 0.045], m.board === 'glass' ? p('#c4d6e2', 'glass') : white, { round: 0.012 });
    const frame = (w, ht, y, t, l) => { for (const s of [1, -1]) { box(mesh, [s * w / 2, y, -0.375], [t, ht + t, 0.014], l, { round: 0.002 }); box(mesh, [0, y + s * ht / 2, -0.375], [w, t, 0.014], l, { round: 0.002 }); } }; frame(1.76, 1.01, h + 0.38, 0.05, white); frame(0.60, 0.45, h + 0.28, 0.045, rim);
    hoop(mesh, [0, h, -0.10], 0.232, 0.0125, rim, { sides: 28, round: 7, axis: 'y' }); box(mesh, [0, h - 0.02, -0.355], [0.16, 0.10, 0.05], rim);
    if (mesh.detail < 2) { const l = p('#f4f2ea', 'cloth'); const n = mesh.detail ? 6 : 12; const row = [[0.230, 0], [0.200, -0.13], [0.165, -0.26], [0.150, -0.40]]; for (const s of [1, -1]) for (let i = 0; i < n; i++) tube(mesh, row.map(([r, y], q) => { const a = ((i + s * q * 0.5) / n) * 2 * PI; return [cos(a) * r, h + y, -0.10 + sin(a) * r]; }), 0.0055, l, { sides: 4, steps: 1, caps: false }); }
    return { rim: spot([0, h, -0.10]) };
  },
};
const skateboard = {
  fields: { ...field, colour: colour('#2c2f36'), second_colour: colour('#e0543a') },
  build(mesh, m, joints) {
    const p = paints(m); const k = m.size; const wood = p('#c8955a', 'wood'); const grip = p(m.colour, 'stone', 1, { shine: 10 }); const w = 0.10;
    const line = [[-0.402, 0.057], [-0.396, 0.053], [-0.38, 0.042], [-0.29, 0.004], [-0.24, 0], [0.24, 0], [0.29, 0.004], [0.38, 0.042], [0.396, 0.053], [0.402, 0.057]]; const wide = (z) => w * root(Math.max(0.05, 1 - (Math.max(0, Math.abs(z) - 0.29) / 0.115) ** 2));
    mesh.using({ crease: 0.5 }, () => { const top = line.map(([z, y]) => [-1, -0.5, 0.5, 1].map((u) => mesh.point([u * wide(z) * k, (y + 0.108 + (Math.abs(u) === 1 ? 0.006 : 0)) * k, z * k]))); const low = line.map(([z, y]) => [-1, -0.5, 0.5, 1].map((u) => mesh.point([u * wide(z) * k, (y + 0.096 + (Math.abs(u) === 1 ? 0.006 : 0)) * k, z * k]))); mesh.rows(top, grip, false); mesh.rows([...low].reverse(), p(m.second_colour, 'painted'), false); const rim = (rows) => [...rows.map((r) => r[3]), ...rows.at(-1).slice(1, 3).reverse(), ...[...rows].reverse().map((r) => r[0]), ...rows[0].slice(1, 3)]; mesh.between(rim(low), rim(top), wood); });
    for (const [z, name] of [[0.235, 'front'], [-0.235, 'back']]) { box(mesh, [0, 0.080 * k, z * k], [0.055 * k, 0.034 * k, 0.08 * k], p('#9aa0a8', 'metal'), { taper: 1.3 }); const y = 0.030; tube(mesh, [[-0.088 * k, y * k, z * k], [0.088 * k, y * k, z * k]], 0.009 * k, p('#8a9098', 'steel'), { sides: 7 }); box(mesh, [0, 0.045 * k, z * k], [0.09 * k, 0.03 * k, 0.028 * k], p('#9aa0a8', 'metal')); const j = joints.add(`wheels_${name}`, [0, y * k, z * k], { by: 'roll', axis: 'x', amount: 0.03 * k }); for (const s of [1, -1]) mesh.inside([0, s, 0, s, 0, 0, 0, 0, -1, s * 0.070 * k, y * k, z * k], () => lathe(mesh, [0, 0, 0], [[0.014, 0], [0.026, 0.002], [0.030, 0.008], [0.030, 0.026], [0.026, 0.034], [0.012, 0.034]].map(([r, yy]) => [r * k, yy * k]), p('#f0e8d0', 'rubber', 1, { shine: 90 }), { sides: 16, bind: [j, 1] })); }
    return { deck: spot([0, 0.108 * k, 0]), grip: handAt([0, 0.10 * k, 0], [0, 0, 1], [1, 0, 0]) };
  },
};
const trophy = {
  fields: { ...field, colour: colour('#e0a838'), second_colour: colour('#3a2620') }, carry: 'ball',
  build(mesh, m) {
    const p = paints(m); const k = m.size; const l = p(m.colour, 'metal', 1, { shine: 225 });
    box(mesh, [0, 0.045 * k, 0], [0.17 * k, 0.09 * k, 0.17 * k], p(m.second_colour, 'wood', 1, { shine: 170 }), { round: 0.012 * k, taper: 0.9 }); if (mesh.detail < 2) box(mesh, [0, 0.045 * k, 0.082 * k], [0.09 * k, 0.04 * k, 0.006 * k], l);
    lathe(mesh, [0, 0.09 * k, 0], [[0.060, 0], [0.062, 0.010], ...soft(mesh, [[0.030, 0.024], [0.014, 0.045], [0.020, 0.062], [0.013, 0.078], [0.022, 0.095], [0.062, 0.125], [0.088, 0.175], [0.094, 0.235], [0.101, 0.262]], 3), [0.096, 0.264], [0.082, 0.225], [0.05, 0.16], [0, 0.15]].map(([r, y]) => [r * k, y * k]), l, { sides: 26, crease: 0.6 });
    for (const s of [1, -1]) tube(mesh, [[0.092, 0.315], [0.142, 0.325], [0.150, 0.265], [0.110, 0.225], [0.072, 0.222]].map(([x, y]) => [s * x * k, y * k, 0]), 0.0085 * k, l, { sides: 8, steps: 4 });
    return { grip: handAt([0, 0.15 * k, 0], [0, 1, 0], [0, 0, 1]), top: spot([0, 0.35 * k, 0]) };
  },
};
const dumbbell = {
  fields: { ...field, colour: colour('#30343c'), second_colour: colour('#b8bec8'), kind: word('dumbbell', ['dumbbell', 'barbell', 'kettlebell']) }, carry: 'ball',
  build(mesh, m) {
    const p = paints(m); const k = m.size; const l = p(m.colour, 'rubber', 1, { shine: 90 }); const s1 = p(m.second_colour, 'steel');
    if (m.kind === 'kettlebell') { ball(mesh, [0, 0.10 * k, 0], 0.10 * k, l, { sides: 22 }); tube(mesh, [[-0.055, 0.17, 0], [-0.075, 0.25, 0], [-0.04, 0.285, 0], [0.04, 0.285, 0], [0.075, 0.25, 0], [0.055, 0.17, 0]].map((q) => q.map((v) => v * k)), 0.016 * k, l, { sides: 9, steps: 3 }); return { grip: handAt([0, 0.285 * k, 0], [1, 0, 0], [0, -1, 0.2]) }; }
    const long = m.kind === 'barbell' ? 1.0 : 0.10; const plates = m.kind === 'barbell' ? [[0.70, 0.21, 0.045], [0.755, 0.17, 0.035], [0.795, 0.13, 0.03]] : [[0.075, 0.072, 0.035], [0.112, 0.060, 0.030]]; const y = plates[0][1] * k;
    mesh.inside([0, 1, 0, 1, 0, 0, 0, 0, -1, 0, y, 0], () => { rod(mesh, [0, -(long + (m.kind === 'barbell' ? 0 : 0.03)) * k, 0], 0.0145 * k, 2 * (long + (m.kind === 'barbell' ? 0 : 0.03)) * k, s1, { sides: 12 }); for (const s of [1, -1]) for (const [x, r, w] of plates) lathe(mesh, [0, s * x * k, 0], [[r * 0.35, -w / 2], [r * 0.9, -w / 2], [r, -w * 0.3], [r, w * 0.3], [r * 0.9, w / 2], [r * 0.35, w / 2]].map(([a, b]) => [a * k, b * k]), l, { sides: 22 }); });
    return { grip: handAt([0, y, 0], [1, 0, 0], [0, 0, 1]) };
  },
};
export const SPORTS = { ball: ballGear, cricket_bat, club_bat, racket, hockey_stick, stumps, goal, basket, skateboard, trophy, dumbbell };
