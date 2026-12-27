import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const bytes = await readFile(new URL('../dist/board.wasm', import.meta.url));
const module = await WebAssembly.compile(bytes);
const env = { abort() { throw new Error('wasm abort'); } };
const { exports: w } = await WebAssembly.instantiate(module, { env });

// Views are built after each call because memory can grow during it.
const cells = () => new Uint8Array(w.memory.buffer, w.cellsPtr(), 64).slice();
const texture = (size, seed) => {
  const ptr = w.makeTexture(size, seed);
  return new Uint8Array(w.memory.buffer, ptr, size * size * 4).slice();
};
const floats = (ptr) => new Float32Array(w.memory.buffer, ptr, w.soundLength()).slice();
const sound = (kind, rate) => floats(w.makeSound(kind, rate));
const music = (seconds, rate) => floats(w.makeMusic(seconds, rate));
const hash = (data) => createHash('sha256').update(data).digest('hex');
const peak = (samples) => samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0);

test('the module needs nothing but abort', () => {
  for (const i of WebAssembly.Module.imports(module)) assert.equal(`${i.module}.${i.name}`, 'env.abort');
});

test('a placed piece fills its cells and cannot overlap', () => {
  w.reset();
  assert.equal(w.place(0, 0, 0), 0);
  assert.equal(w.canPlace(0, 0, 0), 0);
  assert.equal(w.place(0, 0, 0), -1);
});

test('each piece has its shape and stores its own colour', () => {
  assert.equal(w.PIECES.value, 5);
  assert.deepEqual([0, 1, 2, 3, 4].map((p) => w.pieceMask(p)), [0x33, 0x0f, 0x07, 0x311, 0x01]);
  for (let piece = 0; piece < 5; piece++) {
    w.reset();
    w.place(piece, 2, 3);
    const expected = new Uint8Array(64);
    for (let bit = 0; bit < 16; bit++) {
      if (w.pieceMask(piece) & (1 << bit)) expected[(2 + (bit >> 2)) * 8 + 3 + (bit & 3)] = piece + 1;
    }
    assert.deepEqual(cells(), expected);
  }
});

test('reset empties the board', () => {
  w.place(4, 0, 0);
  w.reset();
  assert.deepEqual(cells(), new Uint8Array(64));
});

test('a full row clears and counts once', () => {
  w.reset();
  // piece 1 is a flat bar of 4
  assert.equal(w.place(1, 7, 0), 0);
  assert.equal(w.place(1, 7, 4), 1);
  assert.deepEqual([...cells().slice(56)], [0, 0, 0, 0, 0, 0, 0, 0]);
});

test('a row and a column cleared by one move count as 2', () => {
  w.reset();
  assert.equal(w.place(1, 0, 1), 0);
  assert.equal(w.place(2, 0, 5), 0);
  for (let row = 1; row < 8; row++) assert.equal(w.place(4, row, 0), 0);
  assert.equal(w.place(4, 0, 0), 2);
  assert.deepEqual(cells(), new Uint8Array(64));
});

test('pieces cannot hang off the board', () => {
  w.reset();
  assert.equal(w.canPlace(1, 0, 5), 0);
  assert.equal(w.canPlace(3, 6, 0), 0);
  assert.equal(w.canPlace(4, -1, 0), 0);
  assert.equal(w.canPlace(4, 0, -1), 0);
  assert.equal(w.canPlace(4, 7, 7), 1);
});

test('a piece number that does not exist never fits', () => {
  w.reset();
  for (const piece of [-1, 5]) {
    assert.equal(w.pieceMask(piece), 0);
    assert.equal(w.canPlace(piece, 0, 0), 0);
    assert.equal(w.place(piece, 0, 0), -1);
  }
});

test('the same seed makes the same texture', () =>
  assert.equal(hash(texture(256, 7)), hash(texture(256, 7))));

test('different seeds make different textures', () =>
  assert.notEqual(hash(texture(256, 7)), hash(texture(256, 8))));

test('a texture is opaque and has visible detail', () => {
  const data = texture(256, 7);
  let low = 255, high = 0;
  for (let i = 0; i < data.length; i += 4) {
    low = Math.min(low, data[i]);
    high = Math.max(high, data[i]);
    assert.equal(data[i + 3], 255);
  }
  assert.ok(high - low > 60);
});

test('every sound is audible and never clips', () => {
  for (const kind of [0, 1, 2, 3]) {
    const loudest = peak(sound(kind, 44100));
    assert.ok(loudest > 0.2 && loudest <= 1, `kind ${kind} peak ${loudest}`);
  }
});

test('music is audible, never clips and has the right length', () => {
  const samples = music(60, 44100);
  assert.equal(samples.length, 60 * 44100);
  for (let second = 0; second < 60; second++) {
    const loudest = peak(samples.subarray(second * 44100, (second + 1) * 44100));
    assert.ok(loudest > 0.2 && loudest <= 1, `second ${second} peak ${loudest}`);
  }
});

test('making everything again does not grow memory', () => {
  const makeAll = () => {
    for (let seed = 1; seed <= 4; seed++) w.makeTexture(1024, seed);
    for (let kind = 0; kind < 4; kind++) w.makeSound(kind, 44100);
    w.makeMusic(60, 44100);
  };
  makeAll();
  const size = w.memory.buffer.byteLength;
  makeAll();
  makeAll();
  assert.equal(w.memory.buffer.byteLength, size);
});
