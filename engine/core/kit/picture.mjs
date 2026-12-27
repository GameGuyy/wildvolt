// Plain-code pictures: a PNG writer, the code picture for `look` and the contact sheet for `play`.
import { randomInt } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { crc32 } from './zip.mjs';

// Drawn at twice the size and averaged down, so edges are smooth.
export const SCALE = 2;

// Capitals, digits and marks 5 blocks wide and 7 high, one number per row, the left block being the highest bit.
const FONT = {
  0: [14, 17, 19, 21, 25, 17, 14],
  1: [4, 12, 4, 4, 4, 4, 14],
  2: [14, 17, 1, 2, 4, 8, 31],
  3: [30, 1, 1, 14, 1, 1, 30],
  4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 30, 1, 1, 17, 14],
  6: [6, 8, 16, 30, 17, 17, 14],
  7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 2, 12],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  ' ': [0, 0, 0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 12, 4, 8],
  ':': [0, 12, 12, 0, 12, 12, 0],
  '-': [0, 0, 0, 31, 0, 0, 0],
  '_': [0, 0, 0, 0, 0, 0, 31],
  '=': [0, 0, 31, 0, 31, 0, 0],
  '+': [0, 4, 4, 31, 4, 4, 0],
  '/': [1, 1, 2, 4, 8, 16, 16],
  '(': [2, 4, 8, 8, 8, 4, 2],
  ')': [8, 4, 2, 2, 2, 4, 8],
  '%': [25, 25, 2, 4, 8, 19, 19],
  '&': [12, 18, 20, 8, 21, 18, 13],
  '!': [4, 4, 4, 4, 4, 0, 4],
  '?': [14, 17, 1, 2, 4, 0, 4],
  "'": [4, 4, 8, 0, 0, 0, 0],
  '#': [10, 10, 31, 10, 31, 10, 10],
};

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** An 8-bit RGB PNG of `rgb`, which holds three bytes for each pixel, row by row. */
export function png(width, height, rgb) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const row = width * 3;
  const lines = Buffer.alloc((row + 1) * height); // each line starts with filter 0, "none"
  for (let y = 0; y < height; y++) rgb.copy(lines, y * (row + 1) + 1, y * row, (y + 1) * row);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(lines)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Shown for a letter that is not in the list, such as one of another alphabet. */
const UNKNOWN = [31, 17, 17, 17, 17, 17, 31];

export class Canvas {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.pixels = Buffer.alloc(width * height * SCALE * SCALE * 3);
  }

  /** Paints the points of a box for which `inside` holds. `colour` may depend on the point. */
  paint([x0, y0, x1, y1], inside, colour, alpha = 1) {
    const wide = this.width * SCALE;
    const right = Math.min(wide, Math.ceil(x1 * SCALE));
    const bottom = Math.min(this.height * SCALE, Math.ceil(y1 * SCALE));
    for (let py = Math.max(0, Math.floor(y0 * SCALE)); py < bottom; py++) {
      for (let px = Math.max(0, Math.floor(x0 * SCALE)); px < right; px++) {
        const x = (px + 0.5) / SCALE, y = (py + 0.5) / SCALE;
        if (!inside(x, y)) continue;
        const rgb = typeof colour === 'function' ? colour(x, y) : colour;
        const a = typeof alpha === 'function' ? alpha(x, y) : alpha;
        const at = (py * wide + px) * 3;
        for (let i = 0; i < 3; i++) this.pixels[at + i] = this.pixels[at + i] * (1 - a) + rgb[i] * a;
      }
    }
  }

  rect(x, y, w, h, colour, alpha) {
    this.paint([x, y, x + w, y + h], (px, py) => px >= x && px < x + w && py >= y && py < y + h, colour, alpha);
  }

  /** A rounded box. With `line`, only its outline of that width. */
  round(x, y, w, h, radius, colour, alpha, line) {
    const edge = (px, py) => {
      const dx = Math.abs(px - x - w / 2) - w / 2 + radius;
      const dy = Math.abs(py - y - h / 2) - h / 2 + radius;
      return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius;
    };
    const inside = (px, py) => {
      const d = edge(px, py);
      return d <= 0 && (!line || d >= -line);
    };
    this.paint([x, y, x + w, y + h], inside, colour, alpha);
  }

  circle(cx, cy, radius, colour, alpha) {
    const inside = (x, y) => Math.hypot(x - cx, y - cy) <= radius;
    this.paint([cx - radius, cy - radius, cx + radius, cy + radius], inside, colour, alpha);
  }

  /** A soft round light, fading to nothing at `radius`. */
  glow(cx, cy, radius, colour, strength) {
    const fade = (x, y) => strength * Math.max(0, 1 - Math.hypot(x - cx, y - cy) / radius) ** 2;
    this.paint([cx - radius, cy - radius, cx + radius, cy + radius], () => true, colour, fade);
  }

  polygon(points, colour, alpha) {
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    const inside = (x, y) => {
      let odd = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [ax, ay] = points[i], [bx, by] = points[j];
        if ((ay > y) !== (by > y) && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) odd = !odd;
      }
      return odd;
    };
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    this.paint(box, inside, colour, alpha);
  }

  /** Block letters centred on a point, turned by `angle` radians. Capitals only. */
  text(text, cx, cy, block, colour, angle = 0) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const width = (text.length * 6 - 1) * block;
    const turn = (x, y) => [cx + x * cos - y * sin, cy + x * sin + y * cos];
    [...text].forEach((letter, i) => (FONT[letter] ?? UNKNOWN).forEach((bits, row) => {
      for (let column = 0; column < 5; column++) {
        if (!(bits & (16 >> column))) continue;
        const x = (i * 6 + column) * block - width / 2, y = (row - 3.5) * block;
        // A hair larger than a block, so no gaps show between neighbours.
        const size = block + 0.6;
        this.polygon([turn(x, y), turn(x + size, y), turn(x + size, y + size), turn(x, y + size)], colour);
      }
    }));
  }

  png() {
    const { width, height, pixels } = this;
    const out = Buffer.alloc(width * height * 3);
    const wide = width * SCALE * 3;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        for (let i = 0; i < 3; i++) {
          let sum = 0;
          for (let dy = 0; dy < SCALE; dy++) {
            for (let dx = 0; dx < SCALE; dx++) sum += pixels[(y * SCALE + dy) * wide + (x * SCALE + dx) * 3 + i];
          }
          out[(y * width + x) * 3 + i] = Math.round(sum / (SCALE * SCALE));
        }
      }
    }
    return png(width, height, out);
  }
}

const INKS = [[150, 24, 32], [20, 60, 140], [16, 100, 52], [96, 32, 120], [40, 40, 48]];
const SHAPE_COLOURS = [[214, 48, 49], [38, 110, 220], [30, 150, 80], [232, 134, 20], [128, 70, 190]];

const pickSome = (list, count) => {
  const left = [...list];
  return Array.from({ length: count }, () => left.splice(randomInt(left.length), 1)[0]);
};

/** The picture for `look`: the four digits of `code` above three coloured shapes. */
export function codePicture(code) {
  const canvas = new Canvas(560, 320);
  canvas.rect(0, 0, 560, 320, [248, 244, 234]);
  [...code].forEach((digit, i) => {
    const angle = (randomInt(-12, 13) * Math.PI) / 180;
    canvas.text(digit, 100 + i * 120, 105 + randomInt(-8, 9), 14, INKS[randomInt(INKS.length)], angle);
  });
  const shapes = [
    (x, y, colour) => canvas.circle(x, y, 36, colour),
    (x, y, colour) => canvas.rect(x - 33, y - 33, 66, 66, colour),
    (x, y, colour) => canvas.polygon([[x, y - 40], [x + 40, y + 34], [x - 40, y + 34]], colour),
  ];
  const colours = pickSome(SHAPE_COLOURS, 3);
  pickSome(shapes, 3).forEach((shape, i) => shape(160 + i * 120, 244, colours[i]));
  return canvas.png();
}

const BLOCKS = { r: [240, 98, 120], a: [255, 178, 62], t: [64, 205, 190], v: [162, 128, 244], w: [255, 255, 255] };

// Eight moments of the demo board, six rows of six. `w` is a line that is clearing.
const STAGES = [
  ['......', '......', '......', '......', '......', 'rr..tt'],
  ['......', '......', '......', 'v.....', 'v...a.', 'rr.att'],
  ['......', '......', '..t...', 'v.tt..', 'v...a.', 'rraatt'],
  ['......', '......', '..t...', 'v.tt..', 'v...a.', 'wwwwww'],
  ['......', '......', '......', '..t...', 'v.tt..', 'v.r.a.'],
  ['......', '......', 'aa....', '..t.vv', 'v.ttvv', 'v.rra.'],
  ['......', '......', '......', '..t.vv', 'wwwwww', 'v.rra.'],
  ['......', '......', '......', '......', '..t.vv', 'v.rra.'],
];

function glassBlock(canvas, x, y, size, colour) {
  const shade = (px, py) => mix(mix(colour, [255, 255, 255], 0.35), mix(colour, [0, 0, 0], 0.3), (py - y) / size);
  canvas.round(x + 1, y + 1, size - 2, size - 2, size / 4, shade);
  canvas.round(x + 1, y + 1, size - 2, size - 2, size / 4, [255, 255, 255], 0.45, 1.5);
  canvas.round(x + size * 0.18, y + size * 0.12, size * 0.64, size * 0.26, size * 0.13, [255, 255, 255], 0.4);
}

function star(canvas, cx, cy, radius) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 ? radius * 0.45 : radius;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  });
  canvas.polygon(points, [255, 214, 90]);
}

function stage(canvas, x, y, number) {
  const rows = STAGES[number - 1];
  const won = number === STAGES.length;
  const light = [255, 222, 140];
  const sky = (px, py) => mix([44, 60, 108], [16, 22, 48], (py - y) / 448);
  canvas.round(x, y, 240, 448, 18, sky);
  canvas.round(x, y, 240, 448, 18, [190, 215, 255], 0.35, 1.5);
  canvas.text(String(number), x + 24, y + 28, 3, [225, 235, 255]);

  // The lighthouse, whose lamp grows brighter as the level goes on.
  const lit = won ? 1 : number / 12;
  canvas.glow(x + 120, y + 52, 90, light, lit);
  canvas.polygon([[x + 108, y + 62], [x + 132, y + 62], [x + 142, y + 120], [x + 98, y + 120]], [214, 224, 244]);
  canvas.rect(x + 103, y + 86, 34, 10, BLOCKS.r);
  canvas.circle(x + 120, y + 52, 12, mix([90, 100, 130], light, Math.min(1, lit + 0.25)));
  if (won) for (const dx of [-70, 0, 70]) star(canvas, x + 120 + dx * 0.9, y + 148 - (dx ? 0 : 8), 15);

  // The glass board.
  canvas.round(x + 12, y + 170, 216, 216, 14, [255, 255, 255], 0.08);
  canvas.round(x + 12, y + 170, 216, 216, 14, [190, 215, 255], 0.3, 1.5);
  rows.forEach((row, r) => [...row].forEach((cell, c) => {
    const bx = x + 18 + c * 34, by = y + 176 + r * 34;
    canvas.round(bx + 2, by + 2, 30, 30, 7, [0, 0, 0], 0.25);
    if (cell === '.') return;
    if (cell === 'w') canvas.glow(bx + 17, by + 17, 34, light, 0.7);
    glassBlock(canvas, bx, by, 34, BLOCKS[cell]);
  }));

  // Three pieces waiting in the tray.
  const colours = ['r', 'a', 't', 'v'].map((key) => BLOCKS[key]);
  for (let slot = 0; slot < 3; slot++) {
    const tx = x + 30 + slot * 70, ty = y + 404;
    canvas.round(tx - 8, ty - 8, 56, 36, 9, [255, 255, 255], 0.08);
    const colour = colours[(number + slot) % colours.length];
    for (let i = 0; i < 1 + ((number + slot) % 2); i++) glassBlock(canvas, tx + 2 + i * 20, ty, 20, colour);
  }
}

/** The contact sheet for `play`: eight stages of the demo board, marked as simulated. 1024 by 1024. */
export function contactSheet() {
  const canvas = new Canvas(1024, 1024);
  canvas.rect(0, 0, 1024, 1024, [8, 11, 26]);
  canvas.text('SIMULATED PLAY', 512, 40, 6, [255, 214, 90]);
  for (let i = 0; i < STAGES.length; i++) stage(canvas, 8 + (i % 4) * 256, 88 + Math.floor(i / 4) * 468, i + 1);
  return canvas.png();
}
