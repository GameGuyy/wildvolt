// Fills shapes and letters with smooth edges in plain JavaScript, for pictures of a game's screens.
import { EM, JOINED, LINE } from './letters.mjs';

const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Marks as in skin.mjs, bends made of short lines: a list of lines of points, each with whether it closes. */
function linesOf(d) {
  const lines = [];
  let line = null;
  for (let i = 0; i < d.length;) {
    const mark = d[i++];
    if (mark === 'M') { line = { points: [[d[i], d[i + 1]]], closed: false }; lines.push(line); i += 2; } else if (mark === 'L') { line.points.push([d[i], d[i + 1]]); i += 2; } else if (mark === 'Q') {
      const [x0, y0] = line.points.at(-1);
      const [cx, cy, x, y] = d.slice(i, i + 4);
      i += 4;
      const n = Math.min(16, Math.max(2, Math.ceil(Math.sqrt(Math.hypot(x0 - 2 * cx + x, y0 - 2 * cy + y)) * 1.1)));
      for (let k = 1; k <= n; k++) { const t = k / n; const s = 1 - t; line.points.push([s * s * x0 + 2 * s * t * cx + t * t * x, s * s * y0 + 2 * s * t * cy + t * t * y]); }
    } else line.closed = true;
  }
  return lines;
}

/** A letter's outline as marks: points off the line bend it, and between two of them lies one on it. */
export function letterMarks(lines, at) {
  const d = [];
  for (const line of lines) {
    const start = line.findIndex((point) => point[2]);
    const all = start < 0 ? line : [...line.slice(start), ...line.slice(0, start)];
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const first = start < 0 ? mid(all.at(-1), all[0]) : all[0];
    d.push('M', ...at(...first));
    for (let i = start < 0 ? 0 : 1; i < all.length; i++) {
      if (all[i][2]) { d.push('L', ...at(...all[i])); continue; }
      const next = all[i + 1] ?? first;
      d.push('Q', ...at(...all[i]), ...at(...(next[2] || !all[i + 1] ? next : mid(all[i], next))));
      if (next[2] && all[i + 1]) i++;
    }
    d.push('Z');
  }
  return d;
}

/** A picture of `width` x `height` points in three bytes each. `scale`: how many of them make one point of the screen. */
export class Painting {
  constructor(width, height, scale = 1, pixels = null) {
    this.scale = scale;
    this.width = Math.round(width * scale);
    this.height = Math.round(height * scale);
    this.pixels = pixels ?? Buffer.alloc(this.width * this.height * 3);
    this.cover = new Float32Array((this.width + 2) * (this.height + 1));
    this.turns = [];
    this.clip = null;
    /** How much of each point may be painted, when not all of it. */
    this.mask = null;
  }

  /** Until `back`, everything is moved, and turned by `angle` round the middle of `box`. */
  turn(angle, [x, y, w, h]) {
    const [cx, cy, c, s] = [x + w / 2, y + h / 2, Math.cos(angle), Math.sin(angle)];
    this.turns.push((px, py) => [cx + (px - cx) * c - (py - cy) * s, cy + (px - cx) * s + (py - cy) * c]);
  }

  back() { this.turns.pop(); }

  at(x, y) {
    for (let i = this.turns.length - 1; i >= 0; i--) [x, y] = this.turns[i](x, y);
    return [x * this.scale, y * this.scale];
  }

  /** Adds the edge from one point to another: how much of each point of the picture lies to its right. */
  edge([x0, y0], [x1, y1]) {
    if (y0 === y1) return;
    const { cover, width, height } = this;
    const dir = y0 < y1 ? 1 : -1;
    if (dir < 0) [x0, y0, x1, y1] = [x1, y1, x0, y0];
    if (y1 <= 0 || y0 >= height) return;
    const slope = (x1 - x0) / (y1 - y0);
    if (y0 < 0) { x0 -= y0 * slope; y0 = 0; }
    if (y1 > height) y1 = height;
    const wide = width + 2;
    const inside = (v) => (v < 0 ? 0 : v > width ? width : v);
    for (let y = Math.floor(y0), x = x0; y < y1; y++) {
      const dy = Math.min(y + 1, y1) - Math.max(y, y0);
      const next = x + slope * dy;
      const [a, b] = x < next ? [inside(x), inside(next)] : [inside(next), inside(x)];
      const row = y * wide;
      const d = dy * dir;
      const [ia, ib] = [Math.floor(a), Math.ceil(b)];
      if (ib <= ia + 1) {
        const middle = (a + b) / 2 - ia;
        cover[row + ia] += d * (1 - middle);
        cover[row + ia + 1] += d * middle;
      } else {
        const s = 1 / (b - a);
        const f = a - ia;
        const first = 0.5 * s * (1 - f) * (1 - f);
        const g = b - ib + 1;
        const last = 0.5 * s * g * g;
        cover[row + ia] += d * first;
        if (ib === ia + 2) cover[row + ia + 1] += d * (1 - first - last);
        else {
          const second = s * (1.5 - f);
          cover[row + ia + 1] += d * (second - first);
          for (let i = ia + 2; i < ib - 1; i++) cover[row + i] += d * s;
          cover[row + ib - 1] += d * (1 - (second + (ib - ia - 3) * s) - last);
        }
        cover[row + ib] += d * last;
      }
      x = next;
    }
    this.low = Math.min(this.low, Math.floor(y0));
    this.high = Math.max(this.high, Math.ceil(y1));
  }

  polygon(points) {
    for (let i = 0; i < points.length; i++) this.edge(points[i], points[(i + 1) % points.length]);
  }

  /** Paints what the edges enclose, and forgets them. */
  finish(fill, alpha) {
    const { cover, width, pixels, scale } = this;
    const wide = width + 2;
    const flat = typeof fill === 'string' ? rgbOf(fill) : null;
    const stops = flat ? null : fill.stops.map(([t, colour, see = 1]) => [t, [...rgbOf(colour), see]]);
    const [x0, y0] = flat ? [0, 0] : this.at(...fill.from);
    const [x1, y1] = flat ? [0, 0] : this.at(...fill.to);
    const long = (x1 - x0) ** 2 + (y1 - y0) ** 2 || 1;
    const tone = [0, 0, 0, 1];
    const clip = this.clip?.map((v) => v * scale);
    for (let y = Math.max(0, this.low); y < Math.min(this.height, this.high); y++) {
      let sum = 0;
      for (let x = 0; x < wide; x++) {
        const i = y * wide + x;
        sum += cover[i];
        cover[i] = 0;
        if (x >= width) continue;
        let a = Math.min(1, Math.abs(sum)) * alpha;
        if (a < 0.003) continue;
        if (this.mask) a *= this.mask[y * width + x];
        if (clip && (x < clip[0] || y < clip[1] || x >= clip[2] || y >= clip[3])) continue;
        let colour = flat;
        if (!flat) {
          const t = Math.min(1, Math.max(0, ((x + 0.5 - x0) * (x1 - x0) + (y + 0.5 - y0) * (y1 - y0)) / long));
          let k = 1;
          while (k < stops.length - 1 && t > stops[k][0]) k++;
          const [[ta, ca], [tb, cb]] = [stops[k - 1], stops[k]];
          const f = Math.min(1, Math.max(0, (t - ta) / (tb - ta || 1)));
          for (let c = 0; c < 4; c++) tone[c] = ca[c] + (cb[c] - ca[c]) * f;
          colour = tone;
          a *= tone[3];
        }
        const o = (y * width + x) * 3;
        for (let c = 0; c < 3; c++) pixels[o + c] += (colour[c] - pixels[o + c]) * a;
      }
    }
  }

  begin() { this.low = Infinity; this.high = -Infinity; }

  /** One shape of a skin, with its corner at `x`, `y`. */
  shape({ d, fill, stroke, width = 1, alpha = 1 }, x = 0, y = 0) {
    const to = (px, py) => this.at(px + x, py + y);
    const shift = (paint) => (typeof paint === 'string' ? paint : { ...paint, from: [paint.from[0] + x, paint.from[1] + y], to: [paint.to[0] + x, paint.to[1] + y] });
    const lines = linesOf(d);
    this.begin();
    if (fill) { for (const { points } of lines) this.polygon(points.map((point) => to(...point))); this.finish(shift(fill), alpha); }
    if (!stroke) return;
    this.begin();
    const half = (width * this.scale) / 2;
    for (const { points, closed } of lines) this.stroke(points.map((point) => to(...point)), closed, half);
    this.finish(shift(stroke), alpha);
  }

  /** A line with round joints. Every piece runs the same way round, so that they add up. */
  stroke(points, closed, half) {
    const all = closed ? [...points, points[0]] : points;
    // Pieces that lie on each other must not count twice at the edge: one outline along both sides.
    const [left, right] = [[], []];
    const clean = all.filter(([x, y], i) => !i || Math.hypot(x - all[i - 1][0], y - all[i - 1][1]) > 0.02);
    const n = clean.length;
    if (n < 2) return;
    const way = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    for (let i = 0; i < n; i++) {
      const before = i ? way(clean[i - 1], clean[i]) : closed ? way(clean[n - 2], clean[n - 1]) : way(clean[0], clean[1]);
      const after = i < n - 1 ? way(clean[i], clean[i + 1]) : closed ? way(clean[0], clean[1]) : before;
      const [mx, my] = [before[0] + after[0], before[1] + after[1]];
      const m = Math.hypot(mx, my) || 1;
      const nx = -my / m, ny = mx / m;
      const far = half / Math.max(0.5, nx * -before[1] + ny * before[0]);
      left.push([clean[i][0] + nx * far, clean[i][1] + ny * far]);
      right.push([clean[i][0] - nx * far, clean[i][1] - ny * far]);
    }
    if (closed) { this.polygon(left.slice(0, -1)); this.polygon(right.slice(0, -1).reverse()); return; }
    // Round ends.
    const cap = ([x, y], [dx, dy]) => Array.from({ length: 5 }, (_, i) => { const a = Math.atan2(dy, dx) + Math.PI / 2 - ((i + 1) * Math.PI) / 6; return [x + Math.cos(a) * half, y + Math.sin(a) * half]; });
    this.polygon([...left, ...cap(clean[n - 1], way(clean[n - 2], clean[n - 1])), ...right.reverse(), ...cap(clean[0], way(clean[1], clean[0]))]);
  }

  /** A line of text from its left edge, in the middle of a line of `high` points from `y`. */
  text(font, text, x, y, high, px, track, fill, { alpha = 1, halo } = {}) {
    const base = y + high / 2 + (font.cap / EM) * px * 0.5;
    const k = px / EM;
    const d = [];
    let at = x;
    for (const sign of text) {
      if (JOINED.test(sign)) continue;
      const letter = font.signs.get(sign.codePointAt(0));
      if (letter) d.push(...letterMarks(letter.lines, (gx, gy) => [at + gx * k, base - gy * k]));
      else if (sign > ' ') d.push('M', at + px * 0.08, base, 'L', at + px * 0.08, base - px * 0.7, 'L', at + px * 0.52, base - px * 0.7, 'L', at + px * 0.52, base, 'Z');
      at += ((letter?.wide ?? 600) / EM + track) * px;
    }
    if (!d.length) return;
    if (halo) this.shape({ d, stroke: halo.colour, width: halo.width * 2, alpha: halo.alpha ?? 1 });
    this.shape({ d, fill, alpha });
  }

  box(x, y, w, h, fill, alpha = 1) { this.shape({ d: ['M', x, y, 'L', x + w, y, 'L', x + w, y + h, 'L', x, y + h, 'Z'], fill, alpha }); }
}
export { LINE };
