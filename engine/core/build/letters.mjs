// Reads the fonts named in engine/letters/letters.json from their packages and writes them, as plain outlines of the
// signs that games use, into dist/letters.mjs, which the kit imports. Also gathers their licences.
import { inflateSync } from 'node:zlib';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { EM, packFont } from '../kit/letters.mjs';
import { simpler } from './outlines.mjs';
import { DIST, ENGINE, read } from './page.mjs';

const FOLDER = new URL('letters/', ENGINE);
const PACKAGES = new URL('node_modules/@fontsource/', ENGINE);
/** The signs that are kept: the letters of western Europe, numbers and common marks. */
const KEPT = [[0x20, 0x7e], [0xa1, 0xac], [0xae, 0xff], [0x152, 0x153], [0x178, 0x178], [0x2013, 0x2014], [0x2018, 0x201a], [0x201c, 0x201e], [0x2022, 0x2022], [0x2026, 0x2026], [0x20ac, 0x20ac]];

/** The tables of a WOFF file. */
function tablesOf(woff) {
  if (woff.toString('latin1', 0, 4) !== 'wOFF') throw new Error('not a WOFF file');
  const tables = {};
  for (let i = 0; i < woff.readUInt16BE(12); i++) {
    const at = 44 + i * 20;
    const [from, packed, size] = [4, 8, 12].map((d) => woff.readUInt32BE(at + d));
    const bytes = woff.subarray(from, from + packed);
    tables[woff.toString('latin1', at, at + 4)] = packed < size ? inflateSync(bytes) : bytes;
  }
  return tables;
}

/** From the code of a sign to its number in the font. */
function readMap(cmap) {
  const found = new Map();
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const at = cmap.readUInt32BE(4 + i * 8 + 4);
    if (cmap.readUInt16BE(at) !== 4) continue;
    const n = cmap.readUInt16BE(at + 6) / 2;
    for (let k = 0; k < n; k++) {
      const [to, from, delta, range] = [14, 16 + n * 2, 16 + n * 4, 16 + n * 6].map((d) => cmap.readUInt16BE(at + d + k * 2));
      for (let code = from; code <= to && code < 0xffff; code++) {
        const place = at + 16 + n * 6 + k * 2 + range + (code - from) * 2;
        const glyph = range ? cmap.readUInt16BE(place) && (cmap.readUInt16BE(place) + delta) & 0xffff : (code + delta) & 0xffff;
        if (glyph) found.set(code, glyph);
      }
    }
  }
  return found;
}

/** The closed lines of points of one letter; one made of others is put together. */
function linesOf(tables, number) {
  const { glyf, loca, head } = tables;
  const long = head.readUInt16BE(50);
  const place = (i) => (long ? loca.readUInt32BE(i * 4) : loca.readUInt16BE(i * 2) * 2);
  let at = place(number);
  if (place(number + 1) === at) return [];
  const count = glyf.readInt16BE(at);
  at += 10;
  if (count < 0) {
    const all = [];
    for (let more = true; more;) {
      const flags = glyf.readUInt16BE(at);
      const part = glyf.readUInt16BE(at + 2);
      at += 4;
      const [dx, dy] = flags & 1 ? [glyf.readInt16BE(at), glyf.readInt16BE(at + 2)] : [glyf.readInt8(at), glyf.readInt8(at + 1)];
      at += flags & 1 ? 4 : 2;
      let [a, b, c, d] = [1, 0, 0, 1];
      const part14 = () => { at += 2; return glyf.readInt16BE(at - 2) / 16384; };
      if (flags & 8) a = d = part14();
      else if (flags & 64) { a = part14(); d = part14(); } else if (flags & 128) { a = part14(); b = part14(); c = part14(); d = part14(); }
      all.push(...linesOf(tables, part).map((line) => line.map(([x, y, on]) => [x * a + y * c + dx, x * b + y * d + dy, on])));
      more = Boolean(flags & 32);
    }
    return all;
  }
  const ends = Array.from({ length: count }, (_, i) => glyf.readUInt16BE(at + i * 2));
  at += count * 2;
  at += 2 + glyf.readUInt16BE(at);
  const flags = [];
  while (flags.length <= ends.at(-1)) {
    const flag = glyf[at++];
    flags.push(flag);
    if (flag & 8) for (let n = glyf[at++]; n > 0; n--) flags.push(flag);
  }
  const points = flags.map((flag) => [0, 0, flag & 1]);
  for (const [k, short, same] of [[0, 2, 16], [1, 4, 32]]) {
    let v = 0;
    flags.forEach((flag, i) => {
      if (flag & short) v += flag & same ? glyf[at++] : -glyf[at++];
      else if (!(flag & same)) { v += glyf.readInt16BE(at); at += 2; }
      points[i][k] = v;
    });
  }
  return ends.map((end, i) => points.slice(i ? ends[i - 1] + 1 : 0, end + 1));
}

/** `off`: how far an outline may move to have fewer points, in thousandths of the size of the letters. Without it they stay as they are. */
function readFont(woff, { off = 0 }) {
  const tables = tablesOf(woff);
  const { head, hhea, hmtx } = tables;
  const scale = EM / head.readUInt16BE(18);
  const wides = hhea.readUInt16BE(34);
  const map = readMap(tables.cmap);
  const signs = new Map();
  const fit = (v) => Math.round(v * scale);
  for (const [from, to] of KEPT) {
    for (let code = from; code <= to; code++) {
      const number = map.get(code);
      if (!number) continue;
      const lines = linesOf(tables, number).map((line) => line.map(([x, y, on]) => [fit(x), fit(y), on])
        .filter((point, i, all) => { const before = all[(i + all.length - 1) % all.length]; return all.length < 3 || point[0] !== before[0] || point[1] !== before[1]; }))
        .filter((line) => line.length > 2).map((line) => (off ? simpler(line, off) : line));
      signs.set(code, { wide: Math.round(hmtx.readUInt16BE(Math.min(number, wides - 1) * 4) * scale), lines });
    }
  }
  // Numbers are all as wide as a 0, so that a clock or a speed never trembles.
  const { wide } = signs.get(0x30);
  for (let code = 0x31; code <= 0x39; code++) {
    const sign = signs.get(code);
    const aside = Math.round((wide - sign.wide) / 2);
    signs.set(code, { wide, lines: sign.lines.map((line) => line.map(([x, y, on]) => [x + aside, y, on])) });
  }
  const cap = Math.max(...signs.get(0x48).lines.flat().map(([, y]) => y));
  return { cap, signs };
}

/** Writes dist/letters.mjs and letters/LICENSES.txt. Gives the size of the letters in bytes. */
export async function buildLetters() {
  const list = JSON.parse(await read(new URL('letters.json', FOLDER)));
  const fonts = {};
  const texts = new Map();
  const sources = {};
  for (const [name, { font, weight, ...how }] of Object.entries(list)) {
    const folder = new URL(`${font}/`, PACKAGES);
    fonts[name] = packFont(readFont(await readFile(new URL(`files/${font}-latin-${weight}-normal.woff`, folder)), how));
    const [notice] = (await read(new URL('LICENSE', folder))).match(/Copyright(?: \(c\))?[^\n(]*/i);
    sources[name] = `${font.replace(/(^|-)(.)/g, (_, dash, first) => (dash && ' ') + first.toUpperCase())}, ${notice.trim()}`;
    texts.set(font, [...texts.get(font) ?? [], name]);
  }
  await mkdir(DIST, { recursive: true });
  const module = `// Made by build.mjs from the fonts in engine/letters.\nexport const packed = ${JSON.stringify(fonts)};\n/** The font that each comes from, and who made it. */\nexport const sources = ${JSON.stringify(sources)};\n`;
  await writeFile(new URL('letters.mjs', DIST), module);
  const licences = await Promise.all([...texts].map(async ([font, names]) => `==== ${font}, used for ${names.join(' and ')} ====\n\n${(await read(new URL(`${font}/LICENSE`, PACKAGES))).trim()}\n`));
  const text = `The letters that Wildvolt builds into games come from these fonts. All are under the SIL Open Font License 1.1.\nEach is changed: only some signs are kept, and they may lean. In a game they carry names of our own.\n\n${licences.join('\n\n')}`;
  // It is kept in Git: a build that changes nothing leaves it as it is, also with other ends of lines.
  const kept = new URL('LICENSES.txt', FOLDER);
  if (await read(kept).catch(() => '') !== text) await writeFile(kept, text);
  return module.length;
}
