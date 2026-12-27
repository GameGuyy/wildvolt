// The letters that games are built with: outlines of a few free fonts as plain numbers. The kit measures and draws text
// with them, and writes a font of only the signs that one game uses into its web file. Where they come from and their
// licences: engine/letters.
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';

/** Points to a letter's square in every font here. */
export const EM = 1000;
/** Height of a line of text, against its size: the same for all fonts, with capitals in the middle of it. */
export const LINE = 1.2;

// ---- Packing: numbers that are mostly small, in as few bytes as possible ----

const zigzag = (n) => (n < 0 ? -n * 2 - 1 : n * 2);
function numbersToBytes(list) {
  const out = [];
  for (const n of list) {
    let v = zigzag(n);
    while (v > 127) { out.push((v & 127) | 128); v >>>= 7; }
    out.push(v);
  }
  return Buffer.from(out);
}
function* bytesToNumbers(bytes) {
  for (let i = 0; i < bytes.length;) {
    let v = 0;
    for (let shift = 0; ; shift += 7) { const b = bytes[i++]; v |= (b & 127) << shift; if (b < 128) break; }
    yield v & 1 ? -((v + 1) >>> 1) : v >>> 1;
  }
}

const squeeze = (bytes, text = false) => brotliCompressSync(bytes, { params: {
  [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 22, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length,
  [constants.BROTLI_PARAM_MODE]: text ? constants.BROTLI_MODE_TEXT : constants.BROTLI_MODE_FONT,
} });

/** `font`: { cap, signs: Map(code -> { wide, lines: [[x, y, on], ...][] }) }, in units of 1000 to the square. */
export function packFont({ cap, signs }) {
  const list = [cap, signs.size];
  let before = 0;
  for (const [code, { wide, lines }] of [...signs].sort((a, b) => a[0] - b[0])) {
    list.push(code - before, wide, lines.length, ...lines.map((line) => line.length));
    before = code;
  }
  for (const pick of [0, 1]) {
    for (const [, { lines }] of [...signs].sort((a, b) => a[0] - b[0])) {
      let last = 0;
      for (const line of lines) for (const point of line) { list.push(pick ? point[1] - last : (point[0] - last) * 2 + point[2]); last = point[pick]; }
    }
  }
  return squeeze(numbersToBytes(list)).toString('base64');
}

export function unpackFont(text) {
  const numbers = bytesToNumbers(brotliDecompressSync(Buffer.from(text, 'base64')));
  const next = () => numbers.next().value;
  const font = { cap: next(), signs: new Map() };
  const count = next();
  let code = 0;
  for (let i = 0; i < count; i++) {
    code += next();
    const wide = next();
    const sizes = Array.from({ length: next() }, next);
    font.signs.set(code, { wide, lines: sizes.map((n) => Array.from({ length: n }, () => [0, 0, 0])) });
  }
  for (const pick of [0, 1]) {
    for (const { lines } of font.signs.values()) {
      let last = 0;
      for (const line of lines) {
        for (const point of line) {
          const v = next();
          if (pick) point[1] = last += v;
          else { point[2] = v & 1; point[0] = last += (v - (v & 1)) / 2; }
        }
      }
    }
  }
  return font;
}

/** The same letters leaning to the right, as for speed. */
export function leaning(font, much = 0.19) {
  const middle = (font.cap / 2) * much;
  const signs = new Map([...font.signs].map(([code, { wide, lines }]) => [code, {
    wide, lines: lines.map((line) => line.map(([x, y, on]) => [Math.round(x + y * much - middle), y, on])),
  }]));
  return { ...font, signs };
}

// ---- Measuring ----

/** How thick an upright line of a font is, in thousandths of its size: that of a small l, half way up. */
export function stemOf(font) {
  const half = font.cap / 2;
  const at = [];
  for (const line of font.signs.get(0x6c).lines) {
    line.forEach(([x, y], i) => {
      const [ex, ey] = line[(i + 1) % line.length];
      if (y > half !== ey > half) at.push(x + ((ex - x) * (half - y)) / (ey - y));
    });
  }
  return Math.max(...at) - Math.min(...at);
}
/** What is written over, under or into the letter before it, and takes no room of its own. */
export const JOINED = /[\p{M}\p{Cf}]/u;
/** How wide a text is in units of its size. A sign that is not in the font counts as `missing`. */
export function widthOf(font, text, missing = 0.6) {
  let sum = 0;
  for (const sign of text) if (!JOINED.test(sign)) sum += (font.signs.get(sign.codePointAt(0))?.wide ?? missing * EM) / EM;
  return sum;
}

/** The signs of a text that the font does not have. */
export const missingIn = (font, text) => [...new Set(text)].filter((sign) => sign > ' ' && !JOINED.test(sign) && !font.signs.has(sign.codePointAt(0)));

// ---- Writing a font file ----

const u16 = (...list) => { const b = Buffer.alloc(list.length * 2); list.forEach((v, i) => b.writeUInt16BE(v & 0xffff, i * 2)); return b; };
const u32 = (...list) => { const b = Buffer.alloc(list.length * 4); list.forEach((v, i) => b.writeUInt32BE(v >>> 0, i * 4)); return b; };
const even = (b) => (b.length % 2 ? Buffer.concat([b, Buffer.alloc(1)]) : b);

function boxOf(lines) {
  const [xs, ys] = [0, 1].map((k) => lines.flatMap((line) => line.map((point) => point[k])));
  return xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [0, 0, 0, 0];
}

/** One letter in the way of the `glyf` table. */
function glyph(lines) {
  if (!lines.length) return Buffer.alloc(0);
  const flags = [], xs = [], ys = [];
  let [x, y] = [0, 0];
  for (const [px, py, on] of lines.flat()) {
    let flag = on;
    for (const [d, list, short, same] of [[px - x, xs, 2, 16], [py - y, ys, 4, 32]]) {
      if (d === 0) flag |= same;
      else if (Math.abs(d) < 256) { flag |= short | (d > 0 ? same : 0); list.push(Buffer.from([Math.abs(d)])); } else list.push(u16(d));
    }
    [x, y] = [px, py];
    flags.push(flag);
  }
  const short = [];
  for (let i = 0; i < flags.length;) {
    let n = 1;
    while (n < 256 && flags[i + n] === flags[i]) n++;
    if (n > 2) short.push(flags[i] | 8, n - 1);
    else for (let k = 0; k < n; k++) short.push(flags[i]);
    i += n;
  }
  let end = -1;
  return even(Buffer.concat([u16(lines.length, ...boxOf(lines)), u16(...lines.map((line) => (end += line.length))), u16(0), Buffer.from(short), ...xs, ...ys]));
}

/** What stands for a sign that is not there. */
const NONE = { wide: 500, lines: [] };

/** The tables of a small TrueType font with these letters, sorted by name. */
function tablesOf(font, name, em) {
  const all = [NONE, ...font.signs.values()];
  const codes = [...font.signs.keys()];
  const shapes = all.map(({ lines }) => glyph(lines));
  const [up, down] = [Math.round((LINE * em + font.cap) / 2), Math.round((LINE * em - font.cap) / 2)];
  const boxes = all.map(({ lines }) => boxOf(lines));
  const box = [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...boxes.map((b) => b[k])));
  let at = 0;
  const loca = [0, ...shapes.map((shape) => (at += shape.length / 2))];
  // Runs of codes that follow each other, for the table from codes to letters.
  const runs = [];
  codes.forEach((code, i) => { const last = runs.at(-1); if (last && code === last.to + 1) last.to = code; else runs.push({ from: code, to: code, first: i + 1 }); });
  runs.push({ from: 0xffff, to: 0xffff, first: 0 });
  const n = runs.length;
  const power = Math.floor(Math.log2(n));
  const map = Buffer.concat([u16(n * 2, 2 ** (power + 1), power, n * 2 - 2 ** (power + 1)), u16(...runs.map((r) => r.to)), u16(0), u16(...runs.map((r) => r.from)), u16(...runs.map((r) => (r.first ? r.first - r.from : 1))), u16(...runs.map(() => 0))]);
  const cmap = Buffer.concat([u16(0, 1, 3, 1), u32(12), u16(4, map.length + 6, 0), map]);
  const names = [[1, name], [2, 'Regular'], [4, name], [6, name.replace(/ /g, '')]].map(([id, text]) => [id, Buffer.from(text, 'utf16le').swap16()]);
  let far = 0;
  const table = Buffer.concat([u16(0, names.length, 6 + names.length * 12), ...names.map(([id, text]) => { far += text.length; return u16(3, 1, 0x409, id, text.length, far - text.length); }), ...names.map(([, text]) => text)]);
  const widest = Math.max(...all.map(({ wide }) => wide));
  const mean = Math.round(all.reduce((sum, { wide }) => sum + wide, 0) / all.length);
  return {
    'OS/2': Buffer.concat([u16(4, mean, 400, 5, 0, 650, 700, 0, 140, 650, 700, 0, 480, 50, 250, 0), Buffer.alloc(10), u32(1, 0, 0, 0), Buffer.from('WVLT'),
      u16(0x40 | 0x80, codes[0] ?? 32, Math.min(0xffff, codes.at(-1) ?? 32), up, -down, 0, up, down), u32(1, 0), u16(500, font.cap, 0, 32, 2)]),
    cmap,
    glyf: Buffer.concat(shapes),
    head: Buffer.concat([u16(1, 0, 1, 0), u32(0), u32(0x5f0f3cf5), u16(0x803, em), Buffer.alloc(16), u16(...box, 0, 8, 2, 0, 0)]),
    hhea: u16(1, 0, up, -down, 0, widest, box[0], 0, box[2], 1, 0, 0, 0, 0, 0, 0, 0, all.length),
    hmtx: Buffer.concat(all.map(({ wide }, i) => u16(wide, boxes[i][0]))),
    loca: u16(...loca),
    maxp: Buffer.concat([u32(0x10000), u16(all.length, Math.max(...all.map(({ lines }) => lines.flat().length)), Math.max(...all.map(({ lines }) => lines.length)), 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)]),
    name: table,
    post: Buffer.concat([u32(0x30000, 0), u16(-100, 50), u32(0, 0, 0, 0, 0)]),
  };
}

const KNOWN = { cmap: 0, head: 1, hhea: 2, hmtx: 3, maxp: 4, name: 5, 'OS/2': 6, post: 7, glyf: 10, loca: 11 };
const base128 = (n) => { const out = [n & 127]; while ((n >>>= 7)) out.unshift((n & 127) | 128); return Buffer.from(out); };

// ---- The compact form of letters in WOFF2, chapter 5 of https://www.w3.org/TR/WOFF2 ----

const count = (n) => (n < 253 ? [n] : n < 506 ? [255, n - 253] : n < 762 ? [254, n - 506] : [253, n >> 8, n & 255]);
/** One step from point to point: [flag, ...one to four bytes]. */
function stepOf(dx, dy, on) {
  const [x, y] = [Math.abs(dx), Math.abs(dy)];
  const [right, up] = [dx < 0 ? 0 : 1, dy < 0 ? 0 : 1];
  const [off, both] = [on ? 0 : 128, right + 2 * up];
  if (dx === 0 && y < 1280) return [off + ((y & 0xf00) >> 7) + up, y & 255];
  if (dy === 0 && x < 1280) return [off + 10 + ((x & 0xf00) >> 7) + right, x & 255];
  if (x < 65 && y < 65) return [off + 20 + ((x - 1) & 0x30) + (((y - 1) & 0x30) >> 2) + both, (((x - 1) & 15) << 4) | ((y - 1) & 15)];
  if (x < 769 && y < 769) return [off + 84 + 12 * (((x - 1) & 0x300) >> 8) + (((y - 1) & 0x300) >> 6) + both, (x - 1) & 255, (y - 1) & 255];
  if (x < 4096 && y < 4096) return [off + 120 + both, x >> 4, ((x & 15) << 4) | (y >> 8), y & 255];
  return [off + 124 + both, x >> 8, x & 255, y >> 8, y & 255];
}
function compactLetters(all) {
  const [lines, points, flags, steps] = [[], [], [], []];
  for (const letter of all) {
    lines.push(u16(letter.lines.length));
    let [x, y] = [0, 0];
    for (const line of letter.lines) {
      points.push(...count(line.length));
      for (const [px, py, on] of line) { const [flag, ...rest] = stepOf(px - x, py - y, on); flags.push(flag); steps.push(...rest); [x, y] = [px, py]; }
    }
    if (letter.lines.length) steps.push(0); // no instructions
  }
  const streams = [Buffer.concat(lines), Buffer.from(points), Buffer.from(flags), Buffer.from(steps), Buffer.alloc(0), Buffer.alloc(4 * ((all.length + 31) >> 5)), Buffer.alloc(0)];
  return Buffer.concat([u16(0, 0, all.length, 0), u32(...streams.map(({ length }) => length)), ...streams]);
}

/** A web font (WOFF2) with only the signs of `text` that the font has, its points on a grid of `em` to the square. */
export function writeFont(font, text, name, em = EM) {
  const fit = (v) => Math.round((v * em) / EM);
  const wanted = new Set([...text].map((sign) => sign.codePointAt(0)).filter((code) => code < 0xffff));
  const signs = new Map([...font.signs].filter(([code]) => wanted.has(code) || code === 32).sort((a, b) => a[0] - b[0])
    .map(([code, { wide, lines }]) => [code, { wide: fit(wide), lines: lines.map((line) => line.map(([x, y, on]) => [fit(x), fit(y), on])) }]));
  const { loca, ...others } = tablesOf({ cap: fit(font.cap), signs }, name, em);
  const all = [NONE, ...signs.values()];
  // The places of letters follow from the letters, and what is left of them from their outlines.
  const compact = { glyf: compactLetters(all), loca: Buffer.alloc(0), hmtx: Buffer.concat([Buffer.from([3]), u16(...all.map(({ wide }) => wide))]) };
  const tables = Object.entries(others).flatMap(([tag, bytes]) => (tag === 'glyf' ? [[tag, bytes], ['loca', loca]] : [[tag, bytes]]));
  const plain = Buffer.concat(tables.map(([tag, bytes]) => Buffer.concat([Buffer.from([KNOWN[tag] | (tag === 'hmtx' ? 0x40 : 0)]), base128(bytes.length), compact[tag] ? base128(compact[tag].length) : Buffer.alloc(0)])));
  const packed = squeeze(Buffer.concat(tables.map(([tag, bytes]) => compact[tag] ?? bytes)));
  const whole = tables.reduce((sum, [, bytes]) => sum + ((bytes.length + 3) & ~3), 12 + tables.length * 16);
  const total = 48 + plain.length + packed.length;
  const pad = (4 - (total % 4)) % 4;
  return Buffer.concat([Buffer.from('wOF2'), u32(0x10000, total + pad), u16(tables.length, 0), u32(whole, packed.length), u16(1, 0), u32(0, 0, 0, 0, 0), plain, packed, Buffer.alloc(pad)]);
}
