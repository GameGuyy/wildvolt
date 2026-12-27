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

/** How wide a text is in units of its size. A sign that is not in the font counts as `missing`. */
export function widthOf(font, text, missing = 0.6) {
  let sum = 0;
  for (const sign of text) sum += (font.signs.get(sign.codePointAt(0))?.wide ?? missing * EM) / EM;
  return sum;
}

/** The signs of a text that the font does not have. */
export const missingIn = (font, text) => [...new Set(text)].filter((sign) => sign > ' ' && !font.signs.has(sign.codePointAt(0)));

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

/** The tables of a small TrueType font with these letters, sorted by name. */
function tablesOf(font, name) {
  const all = [{ wide: 500, lines: [] }, ...font.signs.values()];
  const codes = [...font.signs.keys()];
  const shapes = all.map(({ lines }) => glyph(lines));
  const [up, down] = [Math.round((LINE * EM + font.cap) / 2), Math.round((LINE * EM - font.cap) / 2)];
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
    head: Buffer.concat([u16(1, 0, 1, 0), u32(0), u32(0x5f0f3cf5), u16(3, EM), Buffer.alloc(16), u16(...box, 0, 8, 2, 0, 0)]),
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

/** A web font (WOFF2) with only the signs of `text` that the font has. */
export function writeFont(font, text, name) {
  const wanted = new Set([...text].map((sign) => sign.codePointAt(0)).filter((code) => code < 0xffff));
  const signs = new Map([...font.signs].filter(([code]) => wanted.has(code) || code === 32).sort((a, b) => a[0] - b[0]));
  const tables = Object.entries(tablesOf({ ...font, signs }, name));
  const sum = (bytes) => { let s = 0; const b = Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]); for (let i = 0; i < b.length; i += 4) s = (s + b.readUInt32BE(i)) >>> 0; return s; };
  // The check sum of the whole font, as it would be when written out plainly.
  const n = tables.length;
  const power = Math.floor(Math.log2(n));
  let at = 12 + n * 16;
  const list = tables.map(([tag, bytes]) => { const entry = Buffer.concat([Buffer.from(tag), u32(sum(bytes), at, bytes.length)]); at += (bytes.length + 3) & ~3; return entry; });
  const all = sum(Buffer.concat([u32(0x10000), u16(n, 2 ** power * 16, power, (n - 2 ** power) * 16), ...list, ...tables.flatMap(([, b]) => [b, Buffer.alloc((4 - (b.length % 4)) % 4)])]));
  tables.find(([tag]) => tag === 'head')[1].writeUInt32BE((0xb1b0afba - all) >>> 0, 8);
  // Letters and their places as they are: version 3 of the change that this format otherwise makes to them.
  const plain = Buffer.concat(tables.map(([tag, bytes]) => Buffer.concat([Buffer.from([KNOWN[tag] | (tag === 'glyf' || tag === 'loca' ? 0xc0 : 0)]), base128(bytes.length)])));
  const packed = squeeze(Buffer.concat(tables.map(([, bytes]) => bytes)));
  const total = 48 + plain.length + packed.length;
  const pad = (4 - (total % 4)) % 4;
  return Buffer.concat([Buffer.from('wOF2'), u32(0x10000, total + pad), u16(n, 0), u32(at, packed.length), u16(1, 0), u32(0, 0, 0, 0, 0), plain, packed, Buffer.alloc(pad)]);
}
