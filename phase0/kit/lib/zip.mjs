// Just enough of the zip format for a project file: store and deflate, no zip64, no encryption.
import { deflateRawSync, inflateRawSync } from 'node:zlib';

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const UTF8_NAMES = 0x0800;
const ENCRYPTED = 0x0001;
const STORE = 0;
const DEFLATE = 8;
// 1 January 1980, so the same content gives the same bytes.
const DOS_DATE = 0x21;

export const MAX_ENTRIES = 500;
export const MAX_BYTES = 20 * 1024 * 1024;

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(data) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** @param {{ name: string, data: Buffer }[]} entries */
export function writeZip(entries) {
  const files = [];
  const directory = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const deflated = deflateRawSync(data);
    const method = deflated.length < data.length ? DEFLATE : STORE;
    const body = method === DEFLATE ? deflated : data;

    // The 26 bytes that the local header and the central directory share.
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0); // version needed
    shared.writeUInt16LE(UTF8_NAMES, 2);
    shared.writeUInt16LE(method, 4);
    shared.writeUInt16LE(DOS_DATE, 8);
    shared.writeUInt32LE(crc32(data), 10);
    shared.writeUInt32LE(body.length, 14);
    shared.writeUInt32LE(data.length, 18);
    shared.writeUInt16LE(nameBytes.length, 22);

    const local = Buffer.alloc(4);
    local.writeUInt32LE(LOCAL, 0);
    files.push(local, shared, nameBytes, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(CENTRAL, 0);
    central.writeUInt16LE(20, 4); // version made by
    shared.copy(central, 6);
    central.writeUInt32LE(offset, 42);
    directory.push(central, nameBytes);

    offset += 30 + nameBytes.length + body.length;
  }
  const central = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, central, end]);
}

const damaged = () => new Error('the zip is damaged or cut short');
const tooBig = () => new Error('it unpacks to more than 20 MB');

function findEnd(buf) {
  // The end record is last, followed only by a comment of up to 65535 bytes.
  for (let at = buf.length - 22; at >= 0 && at >= buf.length - 22 - 0xffff; at--) {
    if (buf.readUInt32LE(at) === END && at + 22 + buf.readUInt16LE(at + 20) === buf.length) return at;
  }
  throw new Error('it is not a zip, or it is cut short');
}

/**
 * Sizes and checksums come from the central directory, so entries written with a data descriptor
 * read the same as any other.
 * @param {Buffer} buf
 * @returns {Map<string, Buffer>} in the order of the central directory, folder entries included
 */
export function readZip(buf) {
  const end = findEnd(buf);
  const count = buf.readUInt16LE(end + 10);
  if (count > MAX_ENTRIES) throw new Error(`it holds more than ${MAX_ENTRIES} entries`);
  let at = buf.readUInt32LE(end + 16);
  if (at + buf.readUInt32LE(end + 12) !== end) throw damaged();

  const entries = new Map();
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > end || buf.readUInt32LE(at) !== CENTRAL) throw damaged();
    const flags = buf.readUInt16LE(at + 8);
    const method = buf.readUInt16LE(at + 10);
    const crc = buf.readUInt32LE(at + 16);
    const packedSize = buf.readUInt32LE(at + 20);
    const size = buf.readUInt32LE(at + 24);
    const nameLength = buf.readUInt16LE(at + 28);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);

    if (flags & ENCRYPTED) throw new Error('it is locked with a password');
    if (method !== STORE && method !== DEFLATE) throw new Error('it is packed in a way this kit cannot read');
    if (entries.has(name)) throw new Error('it holds the same name twice');
    if (local + 30 > buf.length || buf.readUInt32LE(local) !== LOCAL) throw damaged();
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    if (start + packedSize > buf.length) throw damaged();

    const packed = buf.subarray(start, start + packedSize);
    let data;
    if (method === STORE) {
      if (total + packed.length > MAX_BYTES) throw tooBig();
      data = Buffer.from(packed);
    } else {
      try {
        // The limit holds while unpacking, whatever size the zip claims.
        data = inflateRawSync(packed, { maxOutputLength: Math.max(1, MAX_BYTES - total) });
      } catch (error) {
        throw error.code === 'ERR_BUFFER_TOO_LARGE' ? tooBig() : damaged();
      }
    }
    total += data.length;
    if (total > MAX_BYTES) throw tooBig();
    if (data.length !== size || crc32(data) !== crc) throw damaged();
    entries.set(name, data);
  }
  if (at !== end) throw damaged();
  return entries;
}
