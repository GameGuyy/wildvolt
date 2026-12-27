// As much of a page's 2D canvas as our own drawings use, for pictures without a browser. Letters are left out.
import { poly } from '../ui/lines.mjs';
import { Painting } from './draw.mjs';

const longHex = (colour) => (colour.length === 4 ? `#${[...colour.slice(1)].map((c) => c + c).join('')}` : colour);

export class PlainCanvas {
  constructor(width, height) {
    this.painting = new Painting(width, height);
    this.now = { matrix: [1, 0, 0, 1, 0, 0], mask: null, fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1 };
    this.before = [];
    this.beginPath();
  }

  save() { this.before.push({ ...this.now }); }

  restore() { this.now = this.before.pop(); this.painting.mask = this.now.mask; }

  set fillStyle(colour) { this.now.fillStyle = longHex(colour); }

  set strokeStyle(colour) { this.now.strokeStyle = longHex(colour); }

  set lineWidth(wide) { this.now.lineWidth = wide; }

  transform(a, b, c, d, e, f) {
    const [A, B, C, D, E, F] = this.now.matrix;
    this.now.matrix = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  }

  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }

  scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }

  beginPath() { this.lines = []; this.closed = false; }

  closePath() { this.closed = true; }

  moveTo(x, y) { this.spot = [x, y]; this.lines.push([this.at(x, y)]); }

  lineTo(x, y) { if (this.lines.length) this.lines.at(-1).push(this.at(x, y)); else this.moveTo(x, y); }

  at(x, y) { const [a, b, c, d, e, f] = this.now.matrix; return [a * x + c * y + e, b * x + d * y + f]; }

  rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closed = true; }

  arc(x, y, r, from, to) {
    const turn = Math.min(to - from, Math.PI * 2);
    for (let i = 0; i < 24; i++) this.lineTo(x + r * Math.cos(from + (turn * i) / 24), y + r * Math.sin(from + (turn * i) / 24));
    this.closed = true;
  }

  /** Only for the corners of a box: from the last point round `x`, `y` towards `x2`, `y2`. */
  arcTo(x, y, x2, y2, r) {
    const [mx, my] = [this.spot?.[0] ?? x, this.spot?.[1] ?? y];
    const to = (px, py) => { const long = Math.hypot(px - x, py - y) || 1; return [x + ((px - x) / long) * r, y + ((py - y) / long) * r]; };
    const [a, b] = [to(mx, my), to(x2, y2)];
    for (let i = 0; i <= 4; i++) { const t = i / 4; const s = 1 - t; this.lineTo(...[0, 1].map((k) => s * s * a[k] + 2 * s * t * [x, y][k] + t * t * b[k])); }
    this.spot = [x, y];
  }

  fill() { this.painting.shape({ d: this.lines.flatMap((points) => poly(points)), fill: this.now.fillStyle }); }

  stroke() {
    const [a, b, c, d] = this.now.matrix;
    const width = this.now.lineWidth * Math.sqrt(Math.abs(a * d - b * c));
    this.painting.shape({ d: this.lines.flatMap((points) => poly(points, !this.closed)), stroke: this.now.strokeStyle, width });
  }

  fillRect(x, y, w, h) { const { lines, closed } = this; this.beginPath(); this.rect(x, y, w, h); this.fill(); Object.assign(this, { lines, closed }); }

  /** From now to `restore`, only what lies inside the path is painted. */
  clip() {
    const { width, height, mask } = this.painting;
    const one = new Painting(width, height);
    one.mask = mask;
    one.shape({ d: this.lines.flatMap((points) => poly(points)), fill: '#ffffff' });
    this.now.mask = this.painting.mask = Float32Array.from({ length: width * height }, (_, i) => one.pixels[i * 3] / 255);
  }

  fillText() {}
}
