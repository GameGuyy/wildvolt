// Plain-code pictures: a PNG writer, a canvas with letters, the code picture for `look`, and what a sheet of `play` is
// put together with.
import { randomInt } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { crc32 } from './zip.mjs';

// Drawn at twice the size and averaged down, so edges are smooth.
const SCALE = 2;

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

  circle(cx, cy, radius, colour, alpha) {
    const inside = (x, y) => Math.hypot(x - cx, y - cy) <= radius;
    this.paint([cx - radius, cy - radius, cx + radius, cy + radius], inside, colour, alpha);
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

// ---- Sheets of pictures ----

const letters = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
/** Text from its left edge. */
export const write = (canvas, text, x, y, block, colour) => canvas.text(letters(text), x + ((text.length * 6 - 1) * block) / 2, y, block, colour);

/** Puts a picture on a sheet. One of `scale` 1 has a single point where the sheet has SCALE x SCALE. */
export function paste(canvas, { bytes, scale }, x, y, width, height) {
  const row = width * SCALE * 3;
  const repeat = SCALE / scale;
  const wide = Buffer.alloc(row);
  for (let line = 0; line < height * SCALE; line++) {
    const from = Math.floor(line / repeat) * width * scale * 3;
    for (let i = 0; i < width * SCALE; i++) bytes.copy(wide, i * 3, from + Math.floor(i / repeat) * 3, from + Math.floor(i / repeat) * 3 + 3);
    wide.copy(canvas.pixels, ((y * SCALE + line) * canvas.width + x) * SCALE * 3);
  }
}

/**
 * Draws as many of `draws` as there is time for, and at least the first: ({ bytes, scale } | undefined)[]. Each takes a
 * scale: SCALE gives smooth edges, 1 is about four times quicker. A quick one comes first, to see what this machine can do.
 */
export function drawInTime(draws, until) {
  const start = Date.now();
  const done = [];
  let quick = 0;
  draws.forEach((draw, i) => {
    const now = Date.now();
    if (i && now + quick > until) return;
    if (!i) {
      done[i] = { bytes: draw(1), scale: 1 };
      quick = Date.now() - start;
    }
    // Smooth only if the rest can still be drawn quickly after it.
    if (Date.now() + quick * (SCALE * SCALE * 1.2 + draws.length - i - 1) < until) done[i] = { bytes: draw(SCALE), scale: SCALE };
    else done[i] ??= { bytes: draw(1), scale: 1 };
  });
  return done;
}
