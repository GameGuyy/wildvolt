// Hairstyles, beards, horns and fangs that nobody has looked at closely yet. They stay out of games until `openHair` is
// called; see unready.mjs. As in head.mjs, a head is one unit tall.
import { PI, clamp, cos, mix, sin } from '../core/maths.mjs';
import { along, hill, root, soft, unit } from '../core/models/space.mjs';
import { blend, look, rgb, shade, tone } from '../core/models/looks.mjs';
import { ball, blade, tube } from '../core/models/shapes.mjs';
import { rigid } from '../core/models/mesh.mjs';
import { J } from '../core/models/person/body.mjs';
import { FACE_MORE, HAIR, HAIRLINE, aside, cap, deg, natural } from '../core/models/person/head.mjs';

const hang = (t) => (t < 0.05 ? rigid(J.head) : [J.head, 1 - Math.min(1, t * 1.5) * 0.8, J.tail, Math.min(1, t * 1.5) * 0.8]);
/** One flat lock lying along the head: each place is [degrees from the right towards the front, height, how far off the skin]. */
function lock(mesh, head, l, places, wide, thick, i = 0, start = 0.55) {
  const points = places.map(([a, v, out]) => head.skin(clamp(v, 0, 0.985), deg(a), out));
  const out = unit([points[1][0], points[1][1] - 0.55, points[1][2]]);
  blade(mesh, points, wide, thick, tone(l, [1, 0.93, 1.05, 0.97][i % 4]), { hint: out, root: start, steps: 1, under: false, tip: 0.04 });
}

function fringe(mesh, head, l, { rows, wide, thick, stand, over, sweep }) {
  for (let r = 0; r < rows; r++) {
    const n = [9, 8, 6][r] - (mesh.detail ? 2 : 0);
    for (let i = 0; i < n; i++) {
      const a = mix(28, 152, (i + (r % 2 ? 0.5 : 0)) / (n - (r % 2 ? 0 : 1)));
      const end = HAIRLINE(aside(deg(a))) - over + r * 0.055;
      const lean = sweep * (1 + r * 0.3);
      lock(mesh, head, l, [[a - lean, Math.min(0.94, end + 0.17), stand * 0.6], [a - lean * 0.6, Math.min(0.90, end + 0.11), stand + 0.020 + r * 0.006],
        [a, end + 0.045, stand + 0.018], [a + lean * 0.5, end, stand * 0.55]], wide, thick, i + r);
    }
  }
  sideLocks(mesh, head, l);
}

function sideLocks(mesh, head, l) {
  if (mesh.detail) return;
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) {
    const a = 90 - s * (62 + i * 24);
    const low = HAIRLINE(aside(deg(a)));
    lock(mesh, head, l, [[a + s * 8, low + 0.27, 0.03], [a + s * 3, low + 0.14, 0.034], [a - s * 4, low + 0.015, 0.014]], 0.17, 0.024, i);
  }
}

function pulledBack(mesh, head, l, from = 0) {
  if (mesh.detail) return;
  for (let i = 0; i < 12; i++) {
    const a = mix(-12, 192, i / 11);
    const low = Math.max(HAIRLINE(aside(deg(a))), from) + 0.01;
    const back = a < 90 ? mix(a, -90, 0.75) : mix(a, 270, 0.75);
    lock(mesh, head, l, [[a, low, 0.008], [mix(a, back, 0.35), mix(low, 0.93, 0.6), 0.04], [mix(a, back, 0.75), 0.90, 0.045], [back, 0.80, 0.045]], 0.15, 0.022, i, 0.9);
  }
}

function parted(mesh, head, l) {
  if (mesh.detail === 2) return;
  const n = mesh.detail ? 2 : 4;
  for (const s of [1, -1]) for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    lock(mesh, head, l, [[90 - s * 6, 0.955 - t * 0.03, 0.055], [90 - s * (30 + t * 16), 0.88 + t * 0.02, 0.085], [90 - s * (56 + t * 16), 0.70, 0.075],
      [90 - s * (74 + t * 14), 0.44, 0.06]], 0.17, 0.034, i, 0.7);
  }
}

function bangs(mesh, head, l) {
  if (mesh.detail === 2) return;
  const n = mesh.detail ? 5 : 9;
  for (let i = 0; i < n; i++) {
    const a = mix(38, 142, i / (n - 1));
    lock(mesh, head, l, [[mix(a, 90, 0.4), 0.95, 0.06], [mix(a, 90, 0.15), 0.85, 0.085], [a, 0.73, 0.062],
      [a, 0.60 - 0.05 * hill(((i / (n - 1) - 0.5) / 0.7) ** 2) + 0.02, 0.045]], 0.16, 0.03, i, 0.7);
  }
}

/** Hair that hangs round the back and sides in one sheet cut into locks. */
function curtain(mesh, head, l, { end, flare, curl }) {
  const n = [15, 8, 5][mesh.detail];
  for (let i = 0; i < n; i++) {
    const a = mix(20, -200, i / (n - 1)); // from the right temple round the back to the left one
    const s = Math.abs(a + 90) / 110; // 0 at the back, 1 at the temples
    const start = head.skin(0.80, deg(a), 0.035); const low = head.skin(0.42, deg(a), 0.055);
    const c = cos(deg(a)); const z = sin(deg(a));
    const bottom = end + s * s * 0.10 + (i % 2) * 0.03;
    const r = 0.36 + flare;
    const middle = mix(low[1], bottom, 0.5);
    const deep = z < 0 ? 0.44 + flare * 0.8 : 0.34;
    const front = end < -0.2 ? s * s * 0.16 : 0;
    const points = [start, low, [c * r, middle, z * deep + front], [c * (r + curl), bottom, z * deep + front + 0.02]];
    const wide = mesh.detail === 2 ? 0.42 : mesh.detail ? 0.27 : 0.185;
    blade(mesh, points, wide * (end < -0.2 ? 1.05 : 1), 0.055, tone(l, [1, 0.9, 1.08][i % 3]), {
      hint: unit([c, 0.1, z]), root: 0.7, edge: tone(l, 0.72), tip: 0.25, belly: 0.62, bind: (t) => (end < -0.2 ? hang(Math.max(0, (t - 0.45) * 1.4)) : rigid(J.head)),
    });
  }
}

/** Curls: the cap pushed out and in, finely enough to look like many of them. */
function curls(mesh, head, l, thick, deep) {
  if (mesh.detail) { cap(mesh, head, l, thick); return; }
  cap(mesh, head, l, thick, {
    n: 34, m: 11,
    lump: (a, v, i) => deep * (((i + Math.round((a * 34) / (2 * PI) + 40)) % 2 ? 0.75 : -0.65) + 0.55 * sin(a * 7 + i * 2.1) + 0.35 * sin(a * 11 - i * 1.3)),
  });
}
const band = (mesh, head, at, r, bind) => ball(mesh, at, r * 1.2, look(head.model.trim, 'cloth'), { sides: 8, tall: 0.55, bind });

function tail(mesh, head, l, points, radii) {
  const strands = mesh.detail ? [[0, 0, 1]] : [[0, 0.02, 0.86], [0.035, -0.01, 0.72], [-0.035, -0.01, 0.72]];
  strands.forEach(([x, z, k], i) => tube(mesh, points.map((p, j) => [p[0] + x * (j > 0 ? 1.3 : 0.3), p[1] - (i ? 0.05 * j : 0), p[2] + z * j * 0.5]),
    radii.map((r) => r * k), tone(l, [1, 0.88, 1.1][i]), { sides: 8, steps: 3, hint: [1, 0, 0], bind: hang }));
}

const HORNS = {
  small: [[0.15, 0.86, 0.10], [0.19, 0.99, 0.13], [0.20, 1.09, 0.17]],
  curved: [[0.19, 0.84, 0.05], [0.33, 0.95, 0.05], [0.40, 1.12, 0.09], [0.34, 1.30, 0.16]],
  ram: [[0.20, 0.84, 0.0], [0.38, 0.94, -0.10], [0.50, 0.80, -0.20], [0.50, 0.58, -0.12], [0.45, 0.48, 0.06], [0.47, 0.56, 0.18]],
  long: [[0.17, 0.86, 0.06], [0.23, 1.10, -0.02], [0.28, 1.36, -0.16], [0.30, 1.60, -0.36]],
};


const MORE_HAIR = {
  shaved(mesh, head, l) { cap(mesh, head, tone(l, 1.12), () => 0.007); },
  short(mesh, head, l) {
    cap(mesh, head, l, (a, v) => mix(0.018, 0.058, soft(0.6, 0.9, v)));
    if (mesh.detail === 2) return;
    // Locks from the crown, combed forward and to the side.
    fringe(mesh, head, l, { rows: mesh.detail ? 1 : 3, wide: 0.17, thick: 0.034, stand: 0.050, over: 0.030, sweep: 16 });
  },
  side_part(mesh, head, l) {
    cap(mesh, head, l, (a, v) => mix(0.016, 0.075, soft(0.62, 0.95, v)) + 0.03 * soft(0.75, 0.95, v) * soft(-0.5, 0.6, cos(a)));
    if (mesh.detail === 2) return;
    const n = mesh.detail ? 5 : 11;
    for (let i = 0; i < n; i++) { // swept over from a parting on the left
      const t = i / (n - 1);
      const start = mix(118, 215, t); const end = mix(66, -40, t);
      lock(mesh, head, l, [[start, 0.86, 0.045], [mix(start, end, 0.33), 0.97, 0.115 - t * 0.03], [mix(start, end, 0.7), 0.90, 0.10 - t * 0.03], [end, mix(0.75, 0.55, t), 0.045]], 0.17, 0.032, i);
    }
    sideLocks(mesh, head, l);
  },
  curly(mesh, head, l) {
    curls(mesh, head, l, (a, v) => mix(0.030, 0.105, soft(0.5, 0.85, v)), 0.036);

  },
  afro(mesh, head, l) {
    curls(mesh, head, l, (a, v) => mix(0.12, 0.235, soft(0.3, 0.8, v)) * mix(0.55, 1, soft(0, 60, aside(a))), 0.030);
  },
  bob(mesh, head, l) { cap(mesh, head, l, (a, v) => mix(0.03, 0.07, soft(0.6, 0.95, v))); curtain(mesh, head, l, { end: 0.05, flare: 0.075, curl: -0.03 }); bangs(mesh, head, l); },
  long(mesh, head, l) { cap(mesh, head, l, (a, v) => mix(0.03, 0.07, soft(0.6, 0.95, v))); curtain(mesh, head, l, { end: -0.62, flare: 0.10, curl: 0.03 }); parted(mesh, head, l); },
  ponytail(mesh, head, l) {
    cap(mesh, head, l, (a, v) => mix(0.022, 0.045, soft(0.6, 0.95, v)));
    pulledBack(mesh, head, l);
    const root0 = head.skin(0.80, -PI / 2, 0.06);
    band(mesh, head, root0, 0.055);
    tail(mesh, head, l, [root0, [0, root0[1] + 0.045, root0[2] - 0.14], [0, root0[1] - 0.22, root0[2] - 0.20], [0, root0[1] - 0.52, root0[2] - 0.13],
      [0, root0[1] - 0.78, root0[2] - 0.15]], [0.055, 0.098, 0.105, 0.08, 0.008]);
  },
  bun(mesh, head, l) {
    cap(mesh, head, l, (a, v) => mix(0.022, 0.045, soft(0.6, 0.95, v)));
    pulledBack(mesh, head, l);
    const p = head.skin(0.86, -PI / 2, 0.10);
    ball(mesh, p, 0.135, l, { sides: 12, tall: 0.9 });
    if (!mesh.detail) for (let i = 0; i < 3; i++) tube(mesh,
      Array.from({ length: 6 }, (_, k) => { const a = (k / 5) * PI * 1.5 + i * 2.1; return [p[0] + cos(a) * 0.105, p[1] + sin(a) * 0.1, p[2] - 0.05 - i * 0.02]; }),
      [0.02, 0.045, 0.04, 0.01], l, { sides: 5, steps: 2, hint: [0, 0, 1] });
  },
  braids(mesh, head, l) {
    cap(mesh, head, l, (a, v) => mix(0.022, 0.05, soft(0.6, 0.95, v)));
    parted(mesh, head, l);
    for (const s of [1, -1]) {
      const p = head.skin(0.36, s > 0 ? -0.35 : PI + 0.35, 0.02);
      const n = mesh.detail ? 3 : 7;
      const q = (t) => [p[0] + s * (0.05 * sin(t * PI) + 0.02), p[1] - t * 0.85, p[2] + 0.12 * t + 0.10 * sin(t * PI * 0.8)];
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const c = q(t + 0.5 / n);
        for (const k of mesh.detail ? [0] : [-1, 1]) ball(mesh, [c[0] + k * 0.020, c[1] + k * (0.25 / n), c[2]], mix(0.062, 0.04, t), l, { sides: 7, tall: 1.35, bind: hang(t) });
      }
      band(mesh, head, q(1), 0.034, hang(1));
    }
  },
  mohawk(mesh, head, l) {
    cap(mesh, head, tone(l, 0.8), () => 0.007);
    const n = [9, 5, 3][mesh.detail];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const g = mix(28, 205, t) * PI / 180; // over the top from front to back
      const at = [0, 0.56 + sin(g) * 0.40, cos(g) * 0.40 - 0.02];
      const out = [0, sin(g), cos(g)];
      blade(mesh, [along(at, out, -0.05), along(at, out, 0.12), along(along(at, out, 0.27 - 0.08 * t), [0, 0, -1], 0.05)], 0.19, 0.045, l, { hint: [1, 0, 0], start: 0.8, root: 0.9, tip: 0.1 });
    }
  },
  topknot(mesh, head, l) {
    cap(mesh, head, tone(l, 0.9), (a, v) => (v > 0.70 ? 0.035 : 0.008));
    pulledBack(mesh, head, l, 0.72);
    const p = [0, 1.05, -0.12];
    band(mesh, head, [0, 1.0, -0.11], 0.045);
    ball(mesh, p, 0.095, l, { sides: 10, tall: 0.85 });
  },
};

/** Horns, fangs and tusks. */
function sharp(mesh, head) {
  const { model } = head; const bone = look(model.horn_colour ?? '#d8c8a4', 'bone');
  const line = HORNS[model.horns];
  if (line) for (const s of [1, -1]) {
    const path = line.map(([x, y, z]) => [s * x, y, z]); const wide = model.horns === 'small' ? 0.055 : model.horns === 'ram' ? 0.10 : 0.075;
    tube(mesh, path, (t) => wide * mix(1, 0.10, t) * (mesh.detail ? 1 : 1 + 0.06 * sin(t * 44)), (t) => tone(bone, mix(0.62, 1.05, t)), { sides: 10, steps: mesh.detail ? 2 : 6 });
  }
  if (mesh.detail > 1 || (model.teeth ?? 'plain') === 'plain') return;
  const up = model.teeth === 'tusks';
  for (const s of [1, -1]) {
    const x = s * (up ? 0.078 : 0.042); const y = up ? 0.158 : 0.186; const z = head.faceZ(x, y) + 0.008;
    tube(mesh, up ? [[x, y - 0.01, z - 0.01], [x * 1.15, y + 0.04, z + 0.028], [x * 1.18, y + 0.105, z + 0.03]] : [[x, y, z], [x * 0.98, y - 0.035, z + 0.006],
      [x * 0.95, y - 0.06, z]], (t) => (up ? 0.017 : 0.011) * mix(1, 0.12, t), look([236, 228, 206], 'bone'), { sides: 7, steps: 2 });
  }
}

/** Hair on the face follows the skin, a little way out. */
function beard(mesh, head, l) {
  const { model } = head;
  const kind = model.beard;
  const d = mesh.detail;
  if (d === 2 && (kind === 'stubble' || kind === 'moustache')) return;
  const n = [18, 8, 4][d];
  if (kind === 'full' || kind === 'long' || kind === 'short' || kind === 'stubble' || kind === 'goatee') {
    const narrow = kind === 'goatee';
    const out = { stubble: 0.006, short: 0.018, goatee: 0.032, full: 0.050, long: 0.060 }[kind];
    const reach = narrow ? 24 : 82;
    const paint = kind === 'stubble' ? look(blend(rgb(model.skin), shade(natural(model.hair_colour), 0.6), 0.34), 'skin', { shine: 20 }) : l;
    const rows = [];
    const steps = [[-0.02, 0.2], [0.0, 0.9], [0.05, 1], [0.10, 0.9], [0.14, 0.7]];
    // The upper edge runs along the cheek and drops below the mouth.
    const edge = (x) => (narrow ? 0.135 : mix(0.118, 0.44, soft(20, 78, x)));
    mesh.using({ crease: -2 }, () => {
      for (const [k, thick] of steps) {
        rows.push(Array.from({ length: n + 1 }, (_, j) => {
          const x = (j / n) * 2 - 1;
          const a = 90 + x * reach;
          const v = mix(-0.0, edge(Math.abs(x) * reach) - 0.05 * soft(30, 70, Math.abs(x) * reach) - (Math.abs(x) * reach > 55 ? 0.05 : 0), (k + 0.02) / 0.16);
          const p = head.skin(Math.max(0, v), deg(a), out * thick);
          if (k < 0) { p[1] -= 0.01; p[2] *= 0.8; }
          return mesh.point(p, undefined, k < 0 ? 0.6 : 1);
        }));
      }
      const top = rows[0].map((_, j) => { const p = head.skin(Math.max(0, mix(0, edge(Math.abs((j / n) * 2 - 1) * reach), 1)), deg(90 + ((j / n) * 2 - 1) * reach), -0.004); return mesh.point(p); });
      rows.push(top);
      mesh.rows(rows, paint, false);
    });
    if ((kind === 'full' || kind === 'long') && d < 2) {
      const m = d ? 5 : 11;
      const far = kind === 'long' ? 0.36 : 0.10;
      for (let i = 0; i < m; i++) {
        const x = (i / (m - 1)) * 2 - 1;
        const p = head.skin(0.10 + 0.10 * x * x, deg(90 + x * 62), 0.045); const q = head.skin(0.0, deg(90 + x * 52), 0.055);
        const end = [q[0] * mix(0.75, 0.3, far * 2), -far * (1 - x * x * 0.55), q[2] * 0.92 + 0.03];
        blade(mesh, [p, q, end], 0.13, 0.036, tone(l, [1, 0.88, 1.1][i % 3]), { hint: [0, 0.2, 1], root: 0.8, tip: 0.1, edge: tone(l, 0.8), belly: 0.5 });
      }
    }
  }
  if (kind !== 'stubble' && kind !== 'none') {
    for (const s of [1, -1]) {
      const along2 = [[0.0, 0.232], [0.055, 0.228], [0.105, 0.200], [0.135, 0.150]].map(([x, y]) => [s * x, y, head.faceZ(s * x, y) + 0.018]);
      blade(mesh, along2, 0.052, 0.024, l, { hint: [0, 0, 1], root: 0.7, tip: 0.1, steps: 2 });
    }
  }
}

export function openHair() { Object.assign(HAIR, MORE_HAIR); Object.assign(FACE_MORE, { sharp, beard }); }
