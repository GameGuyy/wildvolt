// Heads: the skull and face, eyes that can look about and blink, ears, lips, brows, hair and beards.
// Inside this file a head is one unit tall: y is 0 at the chin and 1 at the crown, and z = 0 is above the neck.
import { PI, cos, mix, sin } from '../../maths.mjs';
import { along, cross, curve, hill, root, soft, unit } from '../space.mjs';
import { blend, bright, look, recolour, rgb, shade, tone } from '../looks.mjs';
import { ball, blade } from '../shapes.mjs';
import { rigid } from '../mesh.mjs';
import { J } from './body.mjs';

/** By height: [half width, depth in front, depth behind]. */
const SKULL = [
  [0.00, [0.150, 0.285, 0.10]], [0.06, [0.205, 0.352, 0.13]], [0.13, [0.250, 0.366, 0.18]], [0.22, [0.284, 0.370, 0.27]], [0.33, [0.312, 0.374, 0.355]],
  [0.45, [0.334, 0.372, 0.425]], [0.57, [0.350, 0.388, 0.462]], [0.69, [0.350, 0.388, 0.462]], [0.80, [0.318, 0.345, 0.420]], [0.89, [0.248, 0.262, 0.330]],
  [0.955, [0.158, 0.165, 0.215]], [1.00, [0.0, 0.0, 0.0]],
];
/** The same for drawn people: full cheeks, a short jaw and a round chin. */
const TOON_SKULL = [
  [0.00, [0.180, 0.262, 0.10]], [0.05, [0.238, 0.336, 0.13]], [0.11, [0.281, 0.362, 0.17]], [0.20, [0.318, 0.376, 0.27]], [0.31, [0.341, 0.382, 0.36]],
  ...SKULL.slice(5).map(([y, [w, f, b]]) => [y, [w * 1.03, f, b]]),
];
const FACES = {
  oval: { jaw: 1, wide: 1, chin: 0, flat: 0.25 }, round: { jaw: 1.1, wide: 1.05, chin: -0.012, flat: 0.3 }, long: { jaw: 0.94, wide: 0.94, chin: 0.012, flat: 0.25 },
  square: { jaw: 1.17, wide: 1.01, chin: 0.008, flat: 0.45 }, heart: { jaw: 0.86, wide: 1.03, chin: 0.004, flat: 0.2 },
};
const NOSES = {
  small: { long: 0.066, wide: 0.050, bridge: 0.006, drop: 0.0 }, straight: { long: 0.092, wide: 0.054, bridge: 0.020, drop: 0.0 },
  wide: { long: 0.084, wide: 0.074, bridge: 0.008, drop: 0.0 }, long: { long: 0.112, wide: 0.055, bridge: 0.026, drop: -0.012 }, hooked: { long: 0.108, wide: 0.055, bridge: 0.050, drop: -0.016 },
};
/** brow: [height of the inner end, height of the outer end], lids: [upper edge, lower edge] in degrees, mouth: corners up or down, open. */
const MOODS = {
  calm: { brow: [0, 0], lids: [20, -24], smile: 0.10, open: 0 },
  smile: { brow: [0.010, 0.004], lids: [18, -17], smile: 0.95, open: 0 },
  stern: { brow: [-0.022, 0.012], lids: [12, -22], smile: -0.25, open: 0 },
  angry: { brow: [-0.036, 0.030], lids: [10, -18], smile: -0.55, open: 0.35 },
  afraid: { brow: [0.034, -0.012], lids: [34, -30], smile: -0.5, open: 0.45 },
  sad: { brow: [0.030, -0.018], lids: [12, -24], smile: -0.65, open: 0 },
};
const EYE = { x: 0.158, y: 0.452 };
const EDGE = 0.93; // of the radius of an eye: where the skin of drawn people meets it

export function headOf(model, body) {
  const toon = body.style === 'toon' ? 1 : 0;
  const young = Math.max({ child: 1, teen: 0.4, adult: 0, old: 0 }[model.age], toon * (model.age === 'old' ? 0.3 : 0.55));
  const face = FACES[model.face]; const nose = NOSES[model.nose]; const mood = MOODS[model.expression];
  const old = model.age === 'old' ? 1 : 0;
  const line = curve(toon ? TOON_SKULL : SKULL);
  const low = toon * 0.026; // eyes, nose and mouth of drawn people sit lower, which shortens the jaw
  const jaw = face.jaw * body.jaw * mix(1, 0.96, young);
  const ball0 = mix(0.094, 0.108, young) * (body.jaw < 0.95 ? 1.05 : 1) * mix(1, 1.24, toon);
  const eyeY = EYE.y - young * 0.045 - low;
  const long = nose.long * mix(1, 0.6, young);
  const tip = 0.292 - young * 0.012 + nose.drop - low * 0.9;
  const noseLine = curve([[tip - 0.052, 0], [tip - 0.028, long * 0.52], [tip, long], [tip + 0.05, long * 0.80 + nose.bridge * 0.2],
    [mix(tip, eyeY, 0.6), long * 0.44 + nose.bridge * 0.6], [eyeY + 0.03, 0.022 + nose.bridge * 0.4], [0.58, 0.004], [0.64, 0]]);
  const noseWide = curve([[tip - 0.05, nose.wide * 1.35], [tip - 0.015, nose.wide * 1.45], [tip + 0.04, nose.wide * 1.05], [eyeY, nose.wide * 0.72], [0.6, nose.wide * 1.3]]);
  const widths = (y) => {
    const [w, f, b] = line(y);
    return [w * mix(face.wide, jaw, soft(0.42, 0.12, y)), f, b];
  };

  /** How far forward the face is at a place on it, before the eyes are let in. */
  function bareZ(x, y) {
    const [w, f] = widths(y);
    const c = Math.min(Math.abs(x) / (w || 1), 1);
    const m = Math.abs(x);
    let z = f * mix(root(Math.max(0, 1 - c * c)), root(root(Math.max(0, 1 - c * c * c * c))), face.flat);
    z -= mix(0.040, 0.022, toon) * hill(((m - EYE.x) / 0.135) ** 2 + ((y - eyeY) / 0.095) ** 2); // the sockets
    z -= 0.016 * hill((m / 0.06) ** 2 + ((y - eyeY) / 0.07) ** 2);
    z += (0.016 - young * 0.012 + (body.jaw - 0.95) * 0.05) * hill(((m - 0.13) / 0.17) ** 2 + ((y - eyeY - 0.105) / 0.055) ** 2); // the brow
    z += (1 - toon) * (0.020 + young * 0.006) * hill(((m - 0.215) / 0.13) ** 2 + ((y - 0.345 + young * 0.05) / 0.10) ** 2); // cheeks; those of drawn people are round enough without
    z -= old * 0.018 * hill(((m - 0.2) / 0.09) ** 2 + ((y - 0.235) / 0.09) ** 2);
    z += 0.024 * hill((m / 0.16) ** 2 + ((y - 0.185 + low) / 0.085) ** 2); // the mouth
    z -= mix(0.014, 0.006, toon) * hill((m / 0.12) ** 2 + ((y - 0.108 + low) / 0.035) ** 2);
    z += (mix(0.026, 0.012, toon) + face.chin) * hill((m / (0.115 * jaw)) ** 2 + ((y - 0.045) / 0.065) ** 2); // the chin
    const across = m / noseWide(y);
    z += noseLine(y) * hill(across * across * 0.8);
    z += long * 0.30 * hill(((m - nose.wide * 0.86) / (nose.wide * 0.62)) ** 2 + ((y - tip + 0.012) / 0.034) ** 2); // nostrils
    return z;
  }
  const eyeZ = bareZ(EYE.x, eyeY) + mix(0.036, 0.024, toon) - ball0;
  /** The face with room for the eyes: skin never comes through the front of an eyeball. */
  function faceZ(x, y) {
    const z = bareZ(x, y);
    const u = Math.abs(x) - EYE.x; const w = y - eyeY; const far = (u * u + w * w) / (ball0 * ball0);
    if (toon && w > 0 && u < 0 && far < 1.5) { // the bridge of the nose stays behind the end of the upper lid too
      const lid = eyeZ + ball0 * 1.05 * root(Math.max(0, 1 - far / 1.103)) - 0.008;
      const front = far < 1.05 ? Math.min(z, mix(eyeZ + ball0 * root(Math.max(0, 1 - far)) - 0.032, z, soft(0.80, 1.05, far))) : z;
      return Math.min(front, mix(z, lid, soft(1.5, 1.0, far) * soft(0, 0.12, w / ball0) * soft(0.85, 0.5, w / ball0)));
    }
    if (far >= 1.05) return z;
    const front = eyeZ + ball0 * root(Math.max(0, 1 - far)) - mix(0.012, 0.032, toon);
    return front < z ? mix(front, z, soft(0.80, 1.05, far)) : z;
  }

  /** Draws a point close to the edge of an eye onto it, so that the skin meets the eye in a round line. */
  function toEdge(x, y) {
    const u = Math.abs(x) - EYE.x; const w = y - eyeY; const r = Math.sqrt(u * u + w * w); const edge = ball0 * EDGE;
    return !toon || w > ball0 * 0.45 || Math.abs(r - edge) > ball0 * 0.24 ? null : [Math.sign(x) * (EYE.x + (u * edge) / r), eyeY + (w * edge) / r];
  }
  /** A point of the head: `v` from 0 below the chin to 1 at the crown, `a` an angle from the right towards the front. */
  function skin(v, a, out = 0) {
    const c = cos(a); const n = sin(a);
    // The edge of the jaw climbs from the chin to the ears and the neck.
    const y = v + 0.215 * (1 - v) * (1 - v) * (1 - v) * soft(0.95, -0.35, n);
    const [w, , b] = widths(y);
    let p;
    if (n >= 0) { const [x, h] = toEdge(w * c, y) ?? [w * c, y]; p = [x, h, faceZ(x, h)]; }
    else { const r = mix(1, 1 / root(root(c * c * c * c + n * n * n * n)), 0.12); p = [w * c * r, y, b * n * r]; }
    if (!out) return p;
    const from = unit([p[0] * 1.05, (p[1] - 0.6) * 0.8, p[2]]);
    return along(p, from, out);
  }
  // Joints sit where the eyes are; the lids turn about the line through both.
  const place = ([x, y, z]) => [x * body.headTall, body.chin + y * body.headTall, z * body.headTall + body.at.head[2] + 0.006 * body.s];
  body.at.eye_right = place([EYE.x, eyeY, eyeZ]); body.at.eye_left = place([-EYE.x, eyeY, eyeZ]); body.at.lids = place([0, eyeY, eyeZ]);
  body.at.tail = place(skin(0.72, -PI / 2, 0.03));
  return { model, body, face, nose, mood, toon, young, old, low, faceZ, skin, widths, eyeY, eyeZ, ball: ball0, tip, jaw, place };
}

/** Angles round the head, closer together over the face. Degrees from straight ahead, for one side. */
const COLUMNS = [
  [0, 5, 10.5, 17, 24, 32, 42, 54, 70, 90, 115, 145],
  [0, 12, 27, 46, 72, 108, 144],
  [0, 40, 90, 135],
];
const ROWS = [
  [0.0, 0.035, 0.075, 0.125, 0.18, 0.255, 0.335, 0.385, 0.44, 0.495, 0.55, 0.61, 0.70, 0.80, 0.89, 0.95],
  [0.0, 0.10, 0.20, 0.255, 0.30, 0.42, 0.54, 0.68, 0.84, 0.94],
  [0.0, 0.25, 0.5, 0.78],
];

export function buildHead(mesh, head, { covered = 2 } = {}) {
  const { model, body } = head;
  const d = mesh.detail;
  const H = body.headTall;
  const paint = look(model.skin, model.skin_material ?? 'skin', { wear: model.wear * 0.3 });
  mesh.inside([H, 0, 0, 0, H, 0, 0, 0, H, 0, body.chin, body.at.head[2] + 0.006 * body.s], () => mesh.using({ bind: rigid(J.head), care: 14 }, () => {
    const half = COLUMNS[d];
    const angles = [-90, ...half.flatMap((x) => (x ? [90 - x, 90 + x] : [90]))].map((x) => ((x + 90) % 360 - 90) * PI / 180).sort((x, y) => x - y);
    const rows = [];
    const inner = angles.map((a) => { const p = head.skin(0, a); return mesh.point([p[0] * 0.45, p[1] + 0.045, p[2] * 0.42 - 0.02]); });
    rows.push(inner);
    const heights = d ? ROWS[d] : [...ROWS[0], head.tip - 0.056, head.tip - 0.032, head.tip - 0.006, head.tip + 0.036, ...(covered > 1 ? [0.982] : [])].sort((x, y) => x - y);
    for (const v of heights) { if (v > covered + (d ? 0.02 : 0)) break;
      rows.push(angles.map((a) => mesh.point(head.skin(v, a, covered < 2 && v > HAIRLINE(aside(a)) + (d ? 0.0 : 0.05) ? (d ? -0.16 : -0.055) : 0)))); } // the scalp stays well under the hair
    const flush = shade(blend(rgb(model.skin), [196, 62, 52], 0.13), 1);
    const shadow = look(shade(flush, 0.62), 'skin', { shine: 10 });
    const colour = (id) => { // a little more blood in the cheeks, the nose and the ears
      const p = [(mesh.points[id * 3]) / H, (mesh.points[id * 3 + 1] - body.chin) / H, mesh.points[id * 3 + 2]];
      const k = p[2] < 0 ? 0 : Math.max(hill(((Math.abs(p[0]) - 0.19) / 0.14) ** 2 + ((p[1] - 0.31) / 0.11) ** 2), hill((p[0] / 0.08) ** 2 + ((p[1] - head.tip) / 0.06) ** 2) * 0.9);
      if (p[2] > 0 && p[1] < head.tip - 0.024 && p[1] > head.tip - 0.05 && Math.abs(p[0]) < head.nose.wide * 1.1) return shadow;
      const at = Math.round(k * 4) / 4;
      return at ? [...blend(rgb(model.skin), flush, at).map(Math.round), ...paint.slice(3)] : paint;
    };
    const paints = new Map();
    const of = (id) => { if (!paints.has(id)) paints.set(id, d < 2 ? colour(id) : paint); return paints.get(id); };
    for (let i = 0; i < rows.length - 1; i++) {
      const [a, b] = [rows[i], rows[i + 1]];
      for (let j = 0; j < a.length; j++) { const k = (j + 1) % a.length; mesh.quad(a[j], a[k], b[k], b[j], of(a[j]), of(a[k]), of(b[k]), of(b[j])); }
    }
    mesh.cap(inner, tone(paint, 0.8), false, [0, 0.10 * H, 0]); // closed below, so that nothing shows through when the head tips
    if (covered > 1) mesh.cap(rows.at(-1), paint, true, [0, (d ? 0.045 : 0.018) * H, 0]);
    if (d < 2) {
      eyes(mesh, head);
      mouth(mesh, head);
      ears(mesh, head, paint);
    } else farFace(mesh, head);
  }));
}

function eyes(mesh, head) {
  const { model, body, mood, eyeY } = head;
  const R = head.ball;
  const d = mesh.detail;
  const skin = rgb(model.skin);
  const lid = look(shade(blend(skin, [150, 60, 60], 0.10), head.toon ? 0.97 : 0.86), 'skin');
  const lash = look(blend([24, 16, 14], rgb(model.hair_colour), 0.25), 'plain', { shine: 20 });
  const glows = model.eye_glow; const white = look(glows ? [26, 20, 24] : [238, 234, 228], 'eye');
  const iris = rgb(model.eyes);
  const shine = glows ? 'glow' : 'eye'; const ring = look(shade(iris, glows ? 0.7 : 0.42), shine); const deep = look(shade(iris, glows ? 1 : 0.8), shine);
  const light = look(shade(iris, 1.22), shine); const pupil = look(glows ? shade(iris, 1.5) : [10, 8, 10], shine);
  const lift = body.headTall;
  mesh.using({ care: d ? 90 : 600 }, () => [1, -1].forEach((side) => {
    const x = side * EYE.x;
    const z = head.eyeZ;
    const n = d ? 7 : 20;
    const eyeBind = rigid(side > 0 ? J.eye_right : J.eye_left);
    // Rings round the line of sight, which turns out a little.
    const out = side * 4 * PI / 180;
    const disc = (angle, r) => Array.from({ length: n }, (_, j) => {
      const t = (j / n) * 2 * PI; const g = (angle * PI) / 180;
      const q = [sin(g) * cos(t) * r, sin(g) * sin(t) * r, cos(g) * r];
      return mesh.point([x + q[0] * cos(out) + q[2] * sin(out), eyeY + q[1], z + q[2] * cos(out) - q[0] * sin(out)], eyeBind, 1);
    });
    mesh.using({ crease: -2 }, () => {
      const steps = d ? [[14, pupil], [33, deep], [78, white]] : [[13, pupil], [23, light], [32, deep], [36, ring], [54, white], [76, white]];
      let before = null;
      for (const [angle, l] of steps) {
        const now = disc(angle, R);
        if (before) mesh.between(before, now, l); else mesh.cap(now, l, false, [0, 0, 0.006 * lift]);
        before = now;
      }
      // Lids: skin that slides over the ball, thicker at its edge, with lashes.
      const shell = (from, to, r, l, bind, steps2 = 3, light = 1) => {
        const m = d ? 5 : 8;
        const rows = Array.from({ length: steps2 + 1 }, (_, i) => {
          const g = (mix(from, to, i / steps2) * PI) / 180;
          return Array.from({ length: m + 1 }, (__, j) => {
            const b = (j / m - 0.5) * PI * (head.toon && bind ? 0.86 : 0.96);
            const slant = side * sin(b) * 0.05; // the outer corner sits a little higher
            const q = r + (i === 0 ? -0.004 : 0);
            return mesh.point([x + sin(b) * q, eyeY + cos(b) * sin(g) * q + slant * q, z + cos(b) * cos(g) * q], bind, light);
          });
        });
        // x grows to the viewer's left, so columns are read backwards.
        const read = rows.map((row) => [...row].reverse());
        if (to < from) read.reverse();
        mesh.rows(read, l, false);
      };
      const [high, low] = head.toon ? [mood.lids[0] * 1.2 + 8, mood.lids[1] * 0.6 - 34] : mood.lids;
      const lids = rigid(J.lids);
      shell(high, 105, R * 1.075, lid, lids, d ? 2 : 3);
      shell(high - 1, high + (d ? 9 : 7.5), R * 1.105, lash, lids, 1);
      if (!head.toon) shell(low, -100, R * 1.06, lid, undefined, d ? 1 : 2);
      if (!d) {
        // Two sparks that always face the light, so that eyes look alive.
        const spark = look([255, 255, 255], 'glow', { glow: 200 });
        for (const [a, b, r] of [[-15, 13, 0.016], [12, -12, 0.008]]) {
          const g = (b * PI) / 180; const h = (a * PI) / 180;
          const c = [x + sin(h) * R * 1.03, eyeY + sin(g) * R * 1.03, z + cos(g) * cos(h) * R * 1.035];
          const dot = Array.from({ length: 6 }, (_, j) => mesh.point([c[0] + cos((j / 6) * 2 * PI) * r, c[1] + sin((j / 6) * 2 * PI) * r, c[2]], undefined, 1));
          mesh.cap(dot, spark, false, [0, 0, 0.002 * lift]);
        }
      }
    });
    brow(mesh, head, side);
  }));
}

/** Hair of the face is duller than a dyed head. */
export const natural = (hex) => { const c = rgb(hex); const dull = Math.max(...c) - Math.min(...c) > 110; return dull ? blend(c, [92, 62, 40], 0.5) : c; };

function brow(mesh, head, side) {
  const { model, mood, eyeY } = head;
  if (model.brows === 'none') return;
  const thick = { thin: 0.016, normal: 0.025, thick: 0.036 }[model.brows] * (head.toon ? 0.76 : 1);
  const colour = look(shade(natural(model.hair_colour), bright(rgb(model.hair_colour)) > 0.6 ? 0.62 : 0.8), head.toon ? 'plain' : 'hair', { shine: 20 });
  const n = mesh.detail ? 2 : 5;
  const rows = [[], [], []];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = side * mix(0.050, 0.262, t);
    const y = eyeY + (head.toon ? 0.166 : 0.092) + 0.022 * hill(((t - 0.6) / 0.75) ** 2) + mix(mood.brow[0], mood.brow[1], t) - 0.012 * t;
    const w = thick * [0.35, 0.95, 1, 0.8, 0.5, 0.12][mesh.detail ? [1, 2, 5][i] : i];
    for (const [k, [up, out]] of [[-0.5, 0.0], [0.15, 0.017], [0.6, 0.0]].entries()) rows[k].push(mesh.point([x, y + up * w * 2, head.faceZ(x, y + up * w * 2) + out + (k === 1 ? 0 : -0.002)]));
  }
  mesh.using({ crease: -2 }, () => mesh.rows(side > 0 ? rows.map((r) => r.reverse()) : rows, colour, false));
}

function mouth(mesh, head) {
  const { model, mood, young } = head;
  const n = mesh.detail ? 4 : 10;
  const half = mix(0.108, 0.088, young) * (mood.smile > 0.5 ? 1.18 : 1) * mix(1, 1.18, head.toon);
  const skin = rgb(model.skin);
  const full = model.figure === 'feminine' ? 1.25 : 0.95;
  const red = blend(skin, [176, 58, 62], model.figure === 'feminine' ? 0.42 : 0.24);
  const [upper, lower, line] = [look(shade(red, 0.80), 'skin', { shine: 90 }), look(shade(red, 0.97), 'skin', { shine: 120 }),
    look(shade(blend(skin, [90, 20, 24], 0.6), 0.42), 'skin', { shine: 10 })];
  const gap = 0.055 * mood.open;
  const middle = 0.183 - head.low;
  const rows = [[], [], [], [], [], []];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 - 1;
    const x = -t * half; // from the viewer's left
    const thin = root(Math.max(0, 1 - t * t * 0.985));
    const y = middle + mood.smile * mix(0.030, 0.042, head.toon) * t * t - mood.smile * 0.006;
    const cupid = 1 - 0.28 * hill((t / 0.22) ** 2);
    const o = gap * thin;
    const put = (k, h, out) => rows[k].push(mesh.point([x, h, head.faceZ(x, h) + out]));
    put(0, y - o - 0.030 * full * thin, -0.003); put(1, y - o - 0.014 * full * thin, 0.017 * thin * full); put(2, y - o - 0.002, 0.004); put(3, y + o * 0.35 + 0.003, 0.004);
    put(4, y + o * 0.35 + 0.012 * full * thin, 0.014 * thin * full); put(5, y + o * 0.35 + 0.024 * full * thin * cupid, -0.003);
  }
  mesh.using({ crease: -2 }, () => {
    mesh.rows(rows.slice(0, 3), lower, false);
    mesh.rows([mesh.again(rows[2]), mesh.again(rows[3])], line, false);
    mesh.rows(rows.slice(3), upper, false);
    if (mood.open && !mesh.detail) { // teeth just inside
      const teeth = look([232, 226, 214], 'bone');
      const row = (h, o) => Array.from({ length: 7 }, (_, i) => { const x = half * 0.62 * (1 - i / 3); return mesh.point([x, h, head.faceZ(x, middle) + o]); });
      mesh.rows([row(middle + gap * 0.05, 0.004), row(middle + gap * 0.36, 0.005)], teeth, false);
    }
  });
}

function ears(mesh, head, paint) {
  const kind = head.model.ears ?? 'round';
  if (kind === 'none') return;
  if (kind === 'cat') { // on top, turned a little outwards
    const own = look(shade(natural(head.model.hair_colour), 1), 'hair'); const pink = tone(paint, 0.85);
    for (const s of [1, -1]) {
      const at = [s * 0.21, 0.88, 0.02]; const tip = [s * 0.32, 1.20, 0.0];
      blade(mesh, [at, [s * 0.275, 1.05, 0.02], tip], 0.27, 0.05, own, { root: 1, tip: 0.05, belly: 0.05 });
      blade(mesh, [[s * 0.225, 0.93, 0.045], [s * 0.272, 1.04, 0.052], [s * 0.305, 1.135, 0.03]], 0.16, 0.022, pink, { root: 1, tip: 0.05, belly: 0.05 });
    }
    return;
  }
  if (kind === 'pointed') {
    const inner = tone(paint, 0.74);
    for (const s of [1, -1]) {
      const [w] = head.widths(0.43); const p = [s * w * 0.93, 0.40, -0.02];
      blade(mesh, [p, [s * (w + 0.05), 0.47, -0.05], [s * (w + 0.13), 0.60, -0.12], [s * (w + 0.19), 0.76, -0.19]], 0.17, 0.035, paint,
        { hint: [s * 0.55, 0, 0.84], root: 0.75, tip: 0.04, belly: 0.3 });
      if (!mesh.detail) blade(mesh, [[s * (w + 0.015), 0.43, 0.005], [s * (w + 0.073), 0.50, -0.02], [s * (w + 0.135), 0.61, -0.09]], 0.085, 0.022, inner,
        { hint: [s * 0.55, 0, 0.84], root: 0.7, tip: 0.04, belly: 0.3 });
    }
    return;
  }
  if (['long', 'bob', 'afro'].includes(head.model.hair) && !head.model.earsShown) return;
  const n = mesh.detail ? 6 : 10; const [big, proud] = head.toon ? [0.90, 0.85] : [1, 1];
  const inner = tone(paint, 0.78);
  for (const side of [1, -1]) {
    const [w] = head.widths(0.43);
    // A curled leaf: root, rim, inside of the rim, and the hollow.
    const ring = (kx, out, back) => Array.from({ length: n }, (_, j) => {
      const a = (j / n) * 2 * PI;
      const low = sin(a) < 0 ? 0.80 : 1;
      const y = 0.425 - head.low * 1.5 + sin(a) * 0.098 * kx * big;
      const z = -0.045 + (cos(a) * 0.056 * kx * low - (sin(a) * 0.022)) * big - back;
      return mesh.point([side * (w * (head.toon ? 0.985 : 0.955) + out * proud * (0.72 - 0.5 * cos(a))), y, z]);
    });
    const rows = [ring(0.74, -0.01, 0), ring(1.0, 0.062, 0.016), ring(0.94, 0.082, 0.014), ring(0.70, 0.058, 0.006)];
    const read = side < 0 ? rows : rows.map((r) => [...r].reverse());
    // Seen from the side the ring runs with the hands of a clock or against them, by side.
    mesh.using({ crease: -2 }, () => {
      const turn = read.map((r) => [...r].reverse());
      mesh.rows(turn, (i) => (i < 2 ? paint : inner));
      mesh.cap(turn.at(-1), inner, true, [side * -0.012 * head.body.headTall, 0, 0]);
    });
  }
}

/** Far away a face is two dark dots and a line of brow. */
function farFace(mesh, head) {
  const dark = head.model.eye_glow ? look(head.model.eyes, 'glow') : look([34, 26, 26], 'plain');
  mesh.using({ care: 200 }, () => [1, -1].forEach((s) => {
    const x = s * 0.15; const y = head.eyeY;
    const z = (h) => head.faceZ(x, h) + 0.05;
    const ring = [[x + 0.05, y - 0.03], [x - 0.05, y - 0.03], [x - 0.05, y + 0.05], [x + 0.05, y + 0.05]].map(([a, b]) => mesh.point([a, b, z(b)]));
    mesh.quad(...ring, dark);
  }));
}

// ---- Hair ----

export const HAIRLINE = curve([[0, 0.800], [22, 0.795], [40, 0.745], [55, 0.63], [66, 0.50], [78, 0.415], [90, 0.455], [100, 0.44], [118, 0.33], [145, 0.24], [180, 0.215]]);
export const aside = (a) => { const x = Math.abs(((a * 180) / PI - 90 + 540) % 360 - 180); return x; }; // degrees from straight ahead

/** A close cap of hair. `thick(a, v)` is how far it stands off the head. */
export function cap(mesh, head, l, thick, { n = [26, 12, 7][mesh.detail], m = [6, 3, 2][mesh.detail], line = HAIRLINE, lump = null } = {}) {
  const rows = [];
  mesh.using({ crease: -2 }, () => {
    const angles = Array.from({ length: n }, (_, j) => (j / n) * 2 * PI - PI / 2);
    for (let i = 0; i < m; i++) {
      const t = i / m;
      rows.push(angles.map((a) => {
        const low = line(aside(a));
        const v = mix(low, 1, i === 1 && m > 3 ? 0.07 : t);
        // The drawing of `skin` lifts low rows at the back; take that away first.
        const p = head.skin(v - 0.215 * (1 - v) * (1 - v) * (1 - v) * soft(0.95, -0.35, sin(a)) * 0.8, a, i === 0 ? -0.004 : thick(a, v) + (lump && i > 1 ? lump(a, v, i) : 0));
        return mesh.point(p, undefined, i === 0 ? 0.6 : 1);
      }));
    }
    mesh.rows(rows, l);
    mesh.cap(rows.at(-1), l, true, [0, (1 + thick(PI / 2, 1) - 0.955) * head.body.headTall * 0.55, 0]);
  });
}

/** Hair, horns and beards that are ready. hair.mjs adds the rest when somebody asks for it. */
export const HAIR = {
  none() {},
  spiky(mesh, head, l) {
    cap(mesh, head, l, (a, v) => mix(0.020, 0.055, soft(0.55, 0.9, v)));
    if (mesh.detail === 2) { crown(mesh, head, l, 0.16); return; }
    // [degrees from the right towards the front, height of the root, length, width, turned up, turned forward].
    const big = [
      [132, 0.80, 0.38, 0.36, 0.28, 0.60], [98, 0.82, 0.44, 0.40, 0.42, 0.75], [58, 0.80, 0.42, 0.38, 0.36, 0.65],
      [158, 0.84, 0.42, 0.40, 0.66, -0.05], [22, 0.84, 0.44, 0.40, 0.72, -0.10], [80, 0.93, 0.46, 0.45, 1.05, 0.05],
      [-50, 0.86, 0.46, 0.44, 0.55, -0.45], [230, 0.86, 0.46, 0.44, 0.55, -0.45], [-90, 0.74, 0.44, 0.46, 0.05, -0.45],
    ];
    const small = [[-32, 0.60, 0.34, 0.40, -0.25, -0.5], [212, 0.60, 0.34, 0.40, -0.25, -0.5], [-90, 0.54, 0.34, 0.42, -0.55, -0.4],
      [-58, 0.38, 0.27, 0.36, -0.95, -0.2], [238, 0.38, 0.27, 0.36, -0.95, -0.2], [-90, 0.36, 0.27, 0.34, -1.0, -0.2]];
    for (const [a, v, long, wide, rise, sweep] of mesh.detail ? big : [...big, ...small]) {
      const from = head.skin(v, deg(a), -0.10);
      const away = unit([from[0], (from[1] - 0.52) * 0.9, from[2]]);
      const go = unit([away[0] * 0.85, away[1] * 0.45 + rise, away[2] * 0.8 + sweep * 0.5]);
      const end = unit([go[0], go[1] - 0.22, go[2] + sweep * 0.5]);
      const middle = along(from, go, long * 0.5);
      spike(mesh, [from, middle, along(middle, end, long * 0.55)], wide, 0.62, l, [sin(deg(a)), 0, -cos(deg(a))]);
    }
  },
};
export const FACE_MORE = { sharp: null, beard: null };

export const deg = (d) => (d * PI) / 180;

/** A round, pointed lock: `flat` is its thickness against its width, `across` the way it is wide. Dark at the root, lighter at the tip. */
function spike(mesh, points, wide, flat, l, across) {
  const n = mesh.detail ? 4 : 7; const m = mesh.detail ? 2 : 4;
  const line = curve(points.map((p, i) => [i / (points.length - 1), p]));
  const tip = blend(rgbOf(l), [150, 88, 46], 0.42);
  const looks = Array.from({ length: m + 1 }, (_, i) => recolour(l, blend(rgbOf(l), tip, i / m)));
  const rows = [];
  for (let i = 0; i < m; i++) {
    const t = i / m;
    const next = line(Math.min(1, t + 0.05)); const last = line(Math.max(0, t - 0.05));
    const go = unit([next[0] - last[0], next[1] - last[1], next[2] - last[2]]);
    const up = unit(cross(across, go)); const side = cross(go, up);
    const r = (wide / 2) * (1 - t) * (1 + 0.55 * t); // nearly straight sides, a little full
    rows.push(Array.from({ length: n }, (_, j) => { const a = (j / n) * 2 * PI; return mesh.point(along(along(line(t), side, cos(a) * r), up, sin(a) * r * flat)); }));
  }
  mesh.using({ crease: -2 }, () => {
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n;
      mesh.quad(rows[i][j], rows[i][k], rows[i + 1][k], rows[i + 1][j], looks[i], looks[i], looks[i + 1], looks[i + 1]); }
    const end = mesh.point(points.at(-1));
    for (let j = 0; j < n; j++) mesh.tri(rows.at(-1)[j], rows.at(-1)[(j + 1) % n], end, looks[m - 1], looks[m - 1], looks[m]);
  });
}
const rgbOf = (l) => l.slice(0, 3);

const crown = (mesh, head, l, out) => ball(mesh, [0, 0.86, -0.03], 0.30 + out * 0.4, l, { sides: 9, tall: 0.7 });
export const HORN_WORDS = ['none', 'small', 'curved', 'ram', 'long'];
export const EAR_WORDS = ['round', 'pointed', 'cat', 'none'];
export const TEETH_WORDS = ['plain', 'fangs', 'tusks'];
export function buildHair(mesh, head) {
  const { model, body } = head;
  const style = head.style ?? model.hair;
  const H = body.headTall;
  const l = head.toon ? look(model.hair_colour, 'plain', { shine: 48 }) : look(model.hair_colour, 'hair'); // drawn hair has no strands
  mesh.inside([H, 0, 0, 0, H, 0, 0, 0, H, 0, body.chin, body.at.head[2] + 0.006 * body.s], () => mesh.using({ bind: rigid(J.head), care: 5 }, () => {
    HAIR[style](mesh, head, l); FACE_MORE.sharp?.(mesh, head);
    if (model.beard !== 'none') FACE_MORE.beard?.(mesh, head, l);
  }));
}

export const HAIR_STYLES = ['none', 'shaved', 'short', 'side_part', 'spiky', 'curly', 'afro', 'bob', 'long', 'ponytail', 'bun', 'braids', 'mohawk', 'topknot'];
export const FACE_WORDS = Object.keys(FACES);
export const NOSE_WORDS = Object.keys(NOSES);
export const EXPRESSION_WORDS = Object.keys(MOODS);
export const BROW_WORDS = ['none', 'thin', 'normal', 'thick'];
export const BEARD_WORDS = ['none', 'stubble', 'short', 'goatee', 'moustache', 'full', 'long'];
