// Lines and outlines. A line is a flat list of marks as in SVG: 'M', x, y, 'L', x, y, 'Q', cx, cy, x, y, 'Z'.

export const poly = (points, open = false) => [...points.flatMap(([x, y], i) => [i ? 'L' : 'M', x, y]), ...(open ? [] : ['Z'])];
/** A part of a circle, from one angle to another, as marks after a first point. */
function arc(cx, cy, r, from, to, start = 'L') {
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / (Math.PI / 4)));
  const step = (to - from) / n;
  const far = r / Math.cos(step / 2);
  const out = [start, cx + r * Math.cos(from), cy + r * Math.sin(from)];
  for (let i = 0; i < n; i++) {
    const [middle, end] = [from + step * (i + 0.5), from + step * (i + 1)];
    out.push('Q', cx + far * Math.cos(middle), cy + far * Math.sin(middle), cx + r * Math.cos(end), cy + r * Math.sin(end));
  }
  return out;
}
export const circle = (cx, cy, r) => [...arc(cx, cy, r, 0, Math.PI * 2, 'M'), 'Z'];
export const bow = (cx, cy, r, from, to) => arc(cx, cy, r, from, to, 'M');
/** `r`: the radius of the corners, or one for each: [top left, top right, bottom right, bottom left]. */
export function rounded(x, y, w, h, r) {
  const q = Math.PI / 2;
  const [a, b, c, d] = Array.isArray(r) ? r : [r, r, r, r];
  if (Math.max(a, b, c, d) < 0.5) return poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  return [...arc(x + a, y + a, a, q * 2, q * 3, 'M'), ...arc(x + w - b, y + b, b, q * 3, q * 4), ...arc(x + w - c, y + h - c, c, 0, q), ...arc(x + d, y + h - d, d, q, q * 2), 'Z'];
}
/** Every point moved by `move(x, y)`. */
export function moved(d, move) {
  const out = [];
  for (let i = 0; i < d.length;) {
    if (typeof d[i] === 'string') { out.push(d[i++]); continue; }
    out.push(...move(d[i], d[i + 1]));
    i += 2;
  }
  return out;
}
/** Leaning to the right by `much` points, inside the same width. */
export const slanted = (d, w, h, much) => moved(d, (x, y) => [(x * (w - much)) / w + (1 - y / h) * much, y]);

export function chance(seed) {
  let s = (Math.imul(seed + 11, 2654435761) >>> 0) || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export const corners4 = (x, y, w, h, c) => [[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]];
export const ring = (cx, cy, rx, ry, n = 14) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i / n) * 6.2832), cy + ry * Math.sin((i / n) * 6.2832)]);

/** A closed line as points that start at the middle of its top and go round to the right. */
export function roundFrom(d) {
  const points = [];
  for (let i = 0, x = 0, y = 0; i < d.length;) {
    const kind = d[i];
    if (kind === 'Z') { i++; continue; }
    if (kind === 'Q') {
      const [cx, cy, ex, ey] = d.slice(i + 1, i + 5);
      for (const t of [0.25, 0.5, 0.75, 1]) points.push([(1 - t) ** 2 * x + 2 * t * (1 - t) * cx + t * t * ex, (1 - t) ** 2 * y + 2 * t * (1 - t) * cy + t * t * ey]);
      i += 5;
    } else { points.push([d[i + 1], d[i + 2]]); i += 3; }
    [x, y] = points.at(-1);
  }
  const xs = points.map(([x]) => x);
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
  let top = null;
  points.forEach(([x, y], i) => {
    const [ex, ey] = points[(i + 1) % points.length];
    if (x > middle === ex > middle) return;
    const at = y + ((ey - y) * (middle - x)) / (ex - x);
    if (!top || at < top.y) top = { i, y: at };
  });
  const from = [middle, top.y];
  return [from, ...points.slice(top.i + 1), ...points.slice(0, top.i + 1), from];
}
/** The first part, from 0 to 1, of an open line of points. */
export function partOf(points, part) {
  const long = points.map(([x, y], i) => (i ? Math.hypot(x - points[i - 1][0], y - points[i - 1][1]) : 0));
  let left = long.reduce((sum, v) => sum + v, 0) * part;
  const out = [points[0]];
  for (let i = 1; i < points.length && left > 0; i++) {
    const t = Math.min(1, left / (long[i] || 1));
    out.push([0, 1].map((k) => points[i - 1][k] + (points[i][k] - points[i - 1][k]) * t));
    left -= long[i];
  }
  return out;
}

/** Marks as the text of an SVG path. */
export const marks = (d) => d.map((v) => (typeof v === 'string' ? v : Math.round(v * 10) / 10)).join(' ');
