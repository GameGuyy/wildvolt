// Shapes that every base and the AI's own parts are made of. Each adds itself to a mesh, in the mesh's present frame.
import { PI, clamp, cos, mix, sin } from '../src/maths.mjs';
import { add, along, between, cross, dot, root, size, smoothPath, sub, times, unit } from './space.mjs';
import { recolour, shade } from './looks.mjs';

const EDGE = 0.55; // boxes are smooth across their rounded edges and sharp elsewhere
const tooSmall = (mesh, longest) => longest < mesh.least;

/** The look of a worn or lit edge. */
export const edgeOf = (l) => recolour(l, shade(l, 1.09 + (l[3] >> 4) / 15 * (l[5] ? 0.4 : 0.26)));

/**
 * A box with cut corners, centred on [x, y, z], from its full width, height and depth.
 * `taper` narrows the top: one number, or [across, along]. `lean` moves the top forward.
 */
export function box(mesh, at, [w, h, d], look, { round = Math.min(w, h, d) * 0.12, taper = 1, lean = 0, edge = edgeOf(look), top = look, front = look, bottom = true, bind } = {}) {
  if (tooSmall(mesh, Math.max(w, h, d))) return;
  const [tx, tz] = Array.isArray(taper) ? taper : [taper, taper];
  const half = [w / 2, h / 2, d / 2];
  const cut = mesh.detail ? 0 : Math.min(round, w * 0.45, h * 0.45, d * 0.45);
  const place = (x, y, z) => {
    const t = (y / h) + 0.5;
    return mesh.point([at[0] + x * mix(1, tx, t), at[1] + y, at[2] + z * mix(1, tz, t) + lean * t], bind);
  };
  // For each corner, one point on each of the three faces that meet there.
  const id = (sx, sy, sz, face) => {
    const s = [sx, sy, sz];
    return place(...half.map((v, k) => s[k] * (k === face ? v : v - cut)));
  };
  const corners = new Map();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    corners.set(`${sx}${sy}${sz}`, cut ? [0, 1, 2].map((f) => id(sx, sy, sz, f)) : null);
  }
  const plain = (sx, sy, sz, face) => (cut ? corners.get(`${sx}${sy}${sz}`)[face] : id(sx, sy, sz, face));
  mesh.using({ crease: cut ? EDGE : 0.9 }, () => {
    for (const [face, a, b] of [[0, 2, 1], [1, 0, 2], [2, 1, 0]]) {
      for (const s of [-1, 1]) {
        if (face === 1 && s < 0 && !bottom) continue;
        const corner = (p, q) => { const v = [0, 0, 0]; v[face] = s; v[a] = p; v[b] = q; return plain(...v, face); };
        const ring = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
        const l = face === 1 && s > 0 ? top : face === 2 && s > 0 ? front : look;
        // Seen from outside, the order turns round with the side.
        if (s > 0) mesh.quad(...ring, l); else mesh.quad(ring[0], ring[3], ring[2], ring[1], l);
      }
    }
    if (!cut) return;
    for (const [e, f, g] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) { // an edge runs along axis e, between faces f and g
      for (const s of [-1, 1]) for (const t of [-1, 1]) {
        const end = (q, face) => { const v = [0, 0, 0]; v[e] = q; v[f] = s; v[g] = t; return plain(...v, face); };
        const ring = [end(-1, f), end(1, f), end(1, g), end(-1, g)];
        if (s * t > 0) mesh.quad(...ring, edge); else mesh.quad(ring[0], ring[3], ring[2], ring[1], edge);
      }
    }
    for (const [key, [x, y, z]] of corners) {
      const minus = (key.match(/-/g) ?? []).length;
      if (minus % 2) mesh.tri(x, y, z, edge); else mesh.tri(x, z, y, edge);
    }
  });
}

/** A soft box: cushions, pillows, pebbles, bread. `puff` swells the faces; 1 is nearly a ball. */
export function cushion(mesh, at, [w, h, d], look, { round = Math.min(w, h, d) * 0.35, puff = 0.15, steps = 2, bind } = {}) {
  if (tooSmall(mesh, Math.max(w, h, d))) return;
  const n = mesh.detail === 2 ? 1 : mesh.detail === 1 ? 2 : steps + 2;
  const half = [w / 2, h / 2, d / 2];
  const r = Math.min(round, ...half);
  const ids = new Map();
  const place = (u, v, face, s) => {
    const raw = [0, 0, 0];
    const [a, b] = [(face + 1) % 3, (face + 2) % 3];
    raw[face] = s; raw[a] = u; raw[b] = v;
    const key = raw.map((x) => Math.round(x * 64)).join();
    if (ids.has(key)) return ids.get(key);
    const p = raw.map((x, k) => x * half[k]);
    const inner = p.map((x, k) => clamp(x, r - half[k], half[k] - r));
    const out = sub(p, inner);
    const q = size(out) ? along(inner, unit(out), r) : p;
    const swell = 1 + puff * (1 - Math.max(u * u, v * v)) * 0.8;
    q[face] *= swell;
    const id = mesh.point(add(at, q), bind);
    ids.set(key, id);
    return id;
  };
  // More steps near the edges, where it bends.
  const lines = Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * 2 - 1; return n > 2 ? t * (1.35 - 0.35 * t * t) : t; });
  mesh.using({ crease: -2 }, () => {
    for (const face of [0, 1, 2]) for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const ring = [place(lines[i], lines[j], face, s), place(lines[i + 1], lines[j], face, s), place(lines[i + 1], lines[j + 1], face, s), place(lines[i], lines[j + 1], face, s)];
        if (s < 0) mesh.quad(...ring, look); else mesh.quad(ring[0], ring[3], ring[2], ring[1], look);
      }
    }
  });
}

/** How many sides a round thing needs, from its size and how far away it is. */
export const sidesFor = (mesh, near) => (mesh.detail === 0 ? near : mesh.detail === 1 ? Math.max(5, Math.round(near * 0.55)) : Math.max(4, Math.round(near * 0.36)));

/** Turns a line of [radius, height] round the y axis. `look` may be a function of the stretch. Ends are closed unless `open`, which rings and tyres need. */
export function lathe(mesh, at, line, look, { sides = 14, crease = 0.6, wide = 1, bind, from = 0, open = false } = {}) {
  const most = Math.max(...line.map(([r]) => r)) * 2;
  if (tooSmall(mesh, Math.max(most, Math.abs(line.at(-1)[1] - line[0][1])))) return;
  const n = sidesFor(mesh, sides);
  const kept = mesh.detail === 0 ? line : thinned(line, mesh.detail);
  mesh.using({ crease }, () => {
    const rows = kept.map(([r, y]) => Array.from({ length: n }, (_, j) => {
      const a = ((j + from) / n) * 2 * PI;
      return r > 1e-6 ? mesh.point([at[0] + cos(a) * r, at[1] + y, at[2] + sin(a) * r * wide], bind) : null;
    }));
    kept.forEach(([r, y], i) => { if (r <= 1e-6) rows[i].fill(mesh.point([at[0], at[1] + y, at[2]], bind)); });
    const pick = (i) => (typeof look === 'function' ? look(line.indexOf(kept[i + 1]) - 1) : look);
    for (let i = 0; i < rows.length - 1; i++) mesh.between(rows[i], rows[i + 1], pick(i));
    if (!open && kept[0][0] > 1e-6) mesh.cap(rows[0], pick(0), false);
    if (!open && kept.at(-1)[0] > 1e-6) mesh.cap(rows.at(-1), pick(rows.length - 2), true);
  });
}
/** Drops the points of a line that hardly change its shape. */
function thinned(line, detail) {
  const reach = Math.max(...line.map(([r]) => r), Math.abs(line.at(-1)[1] - line[0][1])) * (detail === 1 ? 0.035 : 0.12);
  const out = [line[0]];
  const walk = (a, b) => {
    let worst = reach; let at = -1;
    const [p, q] = [line[a], line[b]];
    const l = root((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2) || 1;
    for (let i = a + 1; i < b; i++) {
      const off = Math.abs((q[0] - p[0]) * (p[1] - line[i][1]) - (p[0] - line[i][0]) * (q[1] - p[1])) / l;
      if (off > worst) { worst = off; at = i; }
    }
    if (at > 0) { walk(a, at); walk(at, b); } else out.push(line[b]);
  };
  walk(0, line.length - 1);
  return out;
}

export const ball = (mesh, at, radius, look, { sides = 14, tall = 1, wide = 1, bind } = {}) => {
  const rows = mesh.detail === 0 ? Math.max(5, Math.round(sides * 0.6)) : 4;
  lathe(mesh, at, Array.from({ length: rows + 1 }, (_, i) => [i % rows ? sin((i / rows) * PI) * radius : 0, -cos((i / rows) * PI) * radius * tall]), look, { sides, crease: -2, wide, bind });
};
/** A round bar standing on `at`, with its ends cut by `round`. */
export const rod = (mesh, at, radius, tall, look, { round = radius * 0.2, top = radius, sides = 12, bind, crease = 0.6, edge = edgeOf(look) } = {}) => lathe(mesh, at, mesh.detail
  ? [[radius, 0], [top, tall]] : [[radius - round, 0], [radius, round], [top, tall - round], [top - round, tall]], (i) => (mesh.detail === 0 && i !== 1 ? edge : look), { sides, bind, crease });

/** Frames along a path that turn as little as they can: { p, x, z, d } where d points along the path. */
export function framesAlong(path, hint = [0, 0, 1]) {
  const dirs = path.map((_, i) => unit(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])));
  let z = along(hint, dirs[0], -dot(hint, dirs[0]));
  if (size(z) < 0.05) { const other = Math.abs(dirs[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; z = along(other, dirs[0], -dot(other, dirs[0])); }
  return path.map((p, i) => {
    z = unit(along(z, dirs[i], -dot(z, dirs[i])));
    return { p, d: dirs[i], z, x: cross(dirs[i], z) };
  });
}

/**
 * A round or flat bar swept along points. `radius` is a number, a list with one for each point given, or a function of
 * the share of the way. `flat` squashes it along its z side. `bind` may be a function of the share.
 */
export function tube(mesh, points, radius, look, { sides = 8, steps = 3, flat = 1, hint, caps = true, tip = 0, bind, crease = -2, twist = 0 } = {}) {
  let long = 0;
  for (let i = 1; i < points.length; i++) long += size(sub(points[i], points[i - 1]));
  if (tooSmall(mesh, long)) return null;
  const fine = mesh.detail === 0 ? steps : mesh.detail === 1 ? Math.min(steps, 2) : 1;
  let path = smoothPath(points, fine);
  const last = path.length - 1;
  const radii = path.map((_, i) => {
    const t = i / last;
    if (typeof radius === 'function') return radius(t);
    if (!Array.isArray(radius)) return radius;
    const at = t * (radius.length - 1);
    const k = Math.min(Math.floor(at), radius.length - 2);
    return mix(radius[k], radius[k + 1], at - k);
  });
  let kept = path.map((_, i) => i);
  if (mesh.detail === 2 && path.length > 3) kept = [0, Math.round(last / 2), last];
  const n = sidesFor(mesh, sides);
  const frames = framesAlong(path, hint);
  let rows;
  mesh.using({ crease }, () => {
    rows = kept.map((i) => {
      const { p, x, z } = frames[i];
      const own = typeof bind === 'function' ? bind(i / last) : bind;
      const turn = twist * (i / last);
      return Array.from({ length: n }, (_, j) => {
        const a = -(j / n) * 2 * PI + turn;
        return mesh.point(along(along(p, x, cos(a) * radii[i]), z, -sin(a) * radii[i] * flat), own);
      });
    });
    mesh.rows(rows, typeof look === 'function' ? (i) => look(kept[i] / last) : look);
    if (caps) {
      const [a, b] = [look, look].map((l, i) => (typeof l === 'function' ? l(i) : l));
      mesh.cap(rows[0], a, false, times(frames[0].d, -tip * radii[0]));
      mesh.cap(rows.at(-1), b, true, times(frames[last].d, tip * radii[last]));
    }
  });
  return rows;
}

const area = (line) => line.reduce((sum, [x, y], i) => { const [u, v] = line[(i + 1) % line.length]; return sum + x * v - u * y; }, 0) / 2;

/** Cuts a flat outline, given anticlockwise, into triangles of its corners' numbers. */
export function triangles(line) {
  const left = line.map((_, i) => i);
  const out = [];
  const turn = (a, b, c) => (line[b][0] - line[a][0]) * (line[c][1] - line[a][1]) - (line[b][1] - line[a][1]) * (line[c][0] - line[a][0]);
  while (left.length > 3) {
    let best = -1; let most = -Infinity;
    for (let i = 0; i < left.length; i++) {
      const [a, b, c] = [left[(i + left.length - 1) % left.length], left[i], left[(i + 1) % left.length]];
      const wide = turn(a, b, c);
      if (wide <= 1e-12) continue;
      if (left.some((p) => p !== a && p !== b && p !== c && turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0)) continue;
      const long = (line[c][0] - line[a][0]) ** 2 + (line[c][1] - line[a][1]) ** 2;
      if (-long > most) { most = -long; best = i; }
    }
    if (best < 0) best = 0; // an outline that crosses itself: give up on beauty, never on finishing
    out.push([left[(best + left.length - 1) % left.length], left[best], left[(best + 1) % left.length]]);
    left.splice(best, 1);
  }
  out.push(left);
  return out;
}

/**
 * A flat outline of [x, y] points given thickness along z, centred on z = 0, with cut edges.
 * `bevel` is how far the edges are cut, `thin` how thick it still is at its edge as a share (0 makes a blade).
 */
export function extrude(mesh, outline, thick, look, { bevel = thick * 0.18, edge = edgeOf(look), side = look, bind, crease = 0.5, inset = bevel } = {}) {
  const xs = outline.map(([x]) => x); const ys = outline.map(([, y]) => y);
  if (tooSmall(mesh, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), thick))) return;
  const line = area(outline) < 0 ? [...outline].reverse() : outline;
  const n = line.length;
  const cut = mesh.detail ? 0 : bevel;
  const inner = cut ? line.map((p, i) => {
    const [a, c] = [line[(i + n - 1) % n], line[(i + 1) % n]];
    const e = unit([p[0] - a[0], p[1] - a[1], 0]); const f = unit([c[0] - p[0], c[1] - p[1], 0]);
    let m = [-(e[1] + f[1]), e[0] + f[0]];
    const l = root(m[0] ** 2 + m[1] ** 2) || 1;
    m = [m[0] / l, m[1] / l];
    const slant = Math.max(0.5, m[0] * -e[1] + m[1] * e[0]);
    return [p[0] + (m[0] * inset) / slant, p[1] + (m[1] * inset) / slant];
  }) : line;
  const flat = triangles(line);
  mesh.using({ crease: cut ? crease : 0.8 }, () => {
    const sheet = (points, z) => points.map(([x, y]) => mesh.point([x, y, z], bind));
    const front = sheet(inner, thick / 2);
    const back = sheet(inner, -thick / 2);
    // From the front, x runs to the viewer's left, so the order turns round.
    for (const [a, b, c] of flat) { mesh.tri(front[a], front[c], front[b], look); mesh.tri(back[a], back[b], back[c], look); }
    if (cut) {
      const outFront = sheet(line, thick / 2 - cut);
      const outBack = sheet(line, -thick / 2 + cut);
      mesh.between(front, outFront, edge);
      mesh.between(outBack, back, edge);
      mesh.between(outFront, outBack, thick - 2 * cut > 1e-6 ? side : edge);
    } else mesh.between(mesh.again(front), mesh.again(back), side);
  });
}

/** A round outline, or part of one: points at `radius` from one angle to another, in degrees anticlockwise. */
export const arc = (x, y, radius, from, to, steps, tall = 1) => Array.from({ length: steps + 1 }, (_, i) => {
  const a = (mix(from, to, i / steps) * PI) / 180;
  return [x + cos(a) * radius, y + sin(a) * radius * tall];
});

/** A tapering leaf or lock along points: `wide` across, with a raised middle. Closed all round. */
export function blade(mesh, points, wide, thick, look, { steps = 2, hint = [0, 0, 1], bind, root: start = 0.6, edge = look, tip = 0, belly = 0.45, under = true } = {}) {
  const path = smoothPath(points, mesh.detail === 0 ? steps : 1);
  const last = path.length - 1;
  const frames = framesAlong(path, hint);
  mesh.using({ crease: 0.1 }, () => {
    const rows = path.map((_, i) => {
      const t = i / last;
      const grown = t < belly ? mix(start, 1, 1 - (1 - t / belly) ** 2) : mix(1, tip, ((t - belly) / (1 - belly)) ** 1);
      const w = (wide / 2) * Math.max(grown, 0.02);
      const h = thick * Math.max(root(Math.max(grown, 0)), 0.05);
      const { p, x, z } = frames[i];
      const own = typeof bind === 'function' ? bind(t) : bind;
      return [along(p, x, w), along(p, z, h), along(p, x, -w), along(p, z, -h * 0.35)].map((q) => mesh.point(q, own));
    });
    mesh.rows(rows, (_, j) => (j < 2 ? look : under ? edge : null));
    if (under) mesh.cap(rows[0], edge, false);
  });
}

/**
 * Round bodies melted into one skin. Each is [x, y, z, radius] or [x, y, z, radius, tall, deep]. `melt` is how far they reach for
 * each other in metres. `look` may be a function of the place, which also gets the nearest body's number.
 */
export function blob(mesh, balls, look, { melt = 0.05, cells = 20, bind, squash = 1 } = {}) {
  const low = [Infinity, Infinity, Infinity]; const high = [-Infinity, -Infinity, -Infinity];
  const all = balls.map(([x, y, z, r, tall = 1, deep = 1]) => ({ c: [x, y, z], r, s: [1, tall, deep] }));
  for (const { c, r, s } of all) for (let k = 0; k < 3; k++) { low[k] = Math.min(low[k], c[k] - r * s[k]); high[k] = Math.max(high[k], c[k] + r * s[k]); }
  const longest = Math.max(...high.map((v, k) => v - low[k]));
  if (tooSmall(mesh, longest)) return;
  const cell = longest / Math.max(4, Math.round(cells * [1, 0.5, 0.27][mesh.detail]));
  const reach = Math.max(melt, 1e-4);
  const flat = new Float64Array(all.flatMap(({ c, r, s }) => [...c, r, ...s, Math.min(s[1], s[2], 1)]));
  const depth = (px, py, pz) => { // below zero inside
    let d = Infinity;
    for (let o = 0; o < flat.length; o += 8) {
      const x = (px - flat[o]) / flat[o + 4]; const y = (py - flat[o + 1]) / flat[o + 5]; const z = (pz - flat[o + 2]) / flat[o + 6];
      const own = (root(x * x + y * y + z * z) - flat[o + 3]) * flat[o + 7];
      if (d === Infinity) { d = own; continue; }
      const h = Math.max(reach - Math.abs(d - own), 0) / reach;
      d = Math.min(d, own) - h * h * reach * 0.25;
    }
    return d;
  };
  const from = low.map((v) => v - cell * 1.6);
  const n = high.map((v, k) => Math.ceil((v - from[k]) / cell) + 3);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const field = new Float64Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) field[at(i, j, k)] = depth(from[0] + i * cell, from[1] + j * cell, from[2] + k * cell);
  const points = new Int32Array(field.length).fill(-1);
  /** Whether the skin passes between the corners of a cell. */
  const crosses = (o) => {
    const inside = field[o] < 0; const up = n[0]; const on = n[0] * n[1];
    return inside !== field[o + 1] < 0 || inside !== field[o + up] < 0 || inside !== field[o + up + 1] < 0
      || inside !== field[o + on] < 0 || inside !== field[o + on + 1] < 0 || inside !== field[o + on + up] < 0 || inside !== field[o + on + up + 1] < 0;
  };
  mesh.using({ crease: -2 }, () => {
    for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
      // One point for each cell that the skin passes through, at the middle of where it crosses the edges.
      if (!crosses(at(i, j, k))) continue;
      let crossed = 0; const p = [0, 0, 0];
      for (let axis = 0; axis < 3; axis++) for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) {
        const a = [i, j, k]; a[(axis + 1) % 3] += u; a[(axis + 2) % 3] += v;
        const b = [...a]; b[axis]++;
        const [f, g] = [field[at(...a)], field[at(...b)]];
        if ((f < 0) === (g < 0)) continue;
        const t = f / (f - g);
        for (let m = 0; m < 3; m++) p[m] += a[m] + (b[m] - a[m]) * t;
        crossed++;
      }
      if (!crossed) continue;
      const q = p.map((v, m) => from[m] + (v / crossed) * cell);
      q[1] *= squash;
      points[at(i, j, k)] = mesh.point(q, typeof bind === 'function' ? bind(q) : bind);
    }
    const paint = (id) => (typeof look === 'function' ? look(mesh.at(id)) : look);
    for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
      const o = at(i, j, k); const inside = field[o] < 0;
      for (let axis = 0; axis < 3; axis++) {
        if (inside === field[o + (axis === 0 ? 1 : axis === 1 ? n[0] : n[0] * n[1])] < 0) continue;
        const [e, f] = [[0, 0, 0], [0, 0, 0]]; e[(axis + 1) % 3] = 1; f[(axis + 2) % 3] = 1;
        const c = (u, v) => points[at(i - e[0] * u - f[0] * v, j - e[1] * u - f[1] * v, k - e[2] * u - f[2] * v)];
        const ring = [c(1, 1), c(0, 1), c(0, 0), c(1, 0)];
        if (ring.includes(-1)) continue;
        const l = paint(ring[2]);
        if (inside) mesh.quad(ring[0], ring[3], ring[2], ring[1], l); else mesh.quad(...ring, l);
      }
    }
  });
}

/** A flat ring standing on its edge, such as a coin, a wheel rim or a link: radius to the middle of the bar. */
export function hoop(mesh, at, radius, bar, look, { sides = 16, round = 6, axis = 'z', bind, squash = 1 } = {}) {
  if (tooSmall(mesh, radius * 2)) return;
  const [n, m] = [sidesFor(mesh, sides), sidesFor(mesh, round)];
  mesh.using({ crease: -2 }, () => {
    const rows = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 2 * PI;
      return Array.from({ length: m }, (__, j) => {
        const b = (j / m) * 2 * PI;
        const r = radius + cos(b) * bar;
        const [u, v, w] = [cos(a) * r, sin(a) * r * squash, sin(b) * bar];
        return mesh.point(add(at, axis === 'z' ? [u, v, w] : axis === 'y' ? [v, w, u] : [w, u, v]), bind);
      });
    });
    rows.push(rows[0]);
    mesh.rows(rows, look);
  });
}

/**
 * A sheet over a curved surface. `surface(u, v, out)` gives a place, `us` run to the right and `vs` upwards as seen from
 * outside. With `thick` it is a plate whose edges come back to the surface.
 */
export function sheet(mesh, surface, us, vs, out, look, { thick = 0, bind, edge = edgeOf(look), closed = false, flip = false, crease = 0.45 } = {}) {
  const stand = typeof out === 'function' ? out : () => out;
  const few = (list) => (mesh.detail === 0 ? list : mesh.detail === 1 && list.length > 3 ? list.filter((_, i) => i % 2 === 0 || i === list.length - 1) : [list[0],
    ...(list.length > 4 ? [list[list.length >> 1]] : []), list.at(-1)]);
  const [cols, lines] = [few(us), few(vs)];
  const put = (u, v, o) => { const p = surface(u, v, o); return mesh.point(p, typeof bind === 'function' ? bind(u, v, p) : bind); };
  const read = (row) => (flip ? [...row].reverse() : row);
  mesh.using({ crease }, () => {
    const rows = lines.map((v) => cols.map((u) => put(u, v, stand(u, v))));
    mesh.rows(rows.map(read), look, closed);
    if (!thick || mesh.detail === 2) return;
    const last = cols.length - 1;
    const rim = closed ? null : [...rows[0], ...rows.slice(1).map((r) => r[last]), ...[...rows.at(-1)].reverse().slice(1), ...[...rows].reverse().slice(1, -1).map((r) => r[0])];
    const under = (u, v) => put(u, v, stand(u, v) - thick);
    if (closed) {
      mesh.between(read(cols.map((u) => under(u, lines[0]))), read(rows[0]), edge, true);
      mesh.between(read(rows.at(-1)), read(cols.map((u) => under(u, lines.at(-1)))), edge, true);
      return;
    }
    const low = [...cols.map((u) => under(u, lines[0])), ...lines.slice(1).map((v) => under(cols[last], v)),
      ...[...cols].reverse().slice(1).map((u) => under(u, lines.at(-1))), ...[...lines].reverse().slice(1, -1).map((v) => under(cols[0], v))];
    mesh.between(read(low), read(rim), edge, true);
  });
}
/** Numbers from one to another in even steps. */
export const steps = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => mix(from, to, i / n));

/** A ribbon along [u, v] places of a curved surface, `wide` in metres. */
export function ribbon(mesh, surface, places, wide, out, look, { thick = 0.006, bind, fine = 3, edge = edgeOf(look) } = {}) {
  const path = smoothPath(places, mesh.detail === 0 ? fine : 1);
  const spots = path.map(([u, v]) => surface(u, v, out));
  const rows = path.map(([u, v], i) => {
    const d = unit(sub(spots[Math.min(i + 1, spots.length - 1)], spots[Math.max(i - 1, 0)]));
    // Square to the surface there, on the side away from the middle.
    const ahead = sub(surface(u, v, out + 0.02), spots[i]);
    let n = cross(sub(surface(u, v + 0.02, out), surface(u, v - 0.02, out)), sub(surface(u + 0.06, v, out), surface(u - 0.06, v, out)));
    n = dot(n, n) < 1e-16 ? unit(ahead) : unit(n);
    if (dot(n, ahead) < 0) n = times(n, -1);
    const side = unit(cross(n, d));
    const own = typeof bind === 'function' ? bind(u, v, spots[i]) : bind;
    const w = wide / 2;
    return [along(along(spots[i], side, w), n, -thick), along(spots[i], side, w), along(spots[i], side, -w), along(along(spots[i], side, -w), n, -thick)].map((p) => mesh.point(p, own));
  });
  mesh.using({ crease: 0.4 }, () => mesh.rows(rows.map((r) => r.reverse()), (_, j) => (j === 1 ? look : edge), false));
}

export { between };
