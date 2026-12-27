// Board rules, textures and sounds for the glass-block puzzle.
// Returned pointers are valid until the next call of the same function,
// which reuses (or replaces) the buffer. Calls can grow wasm memory, so
// build views on memory.buffer after the call, not before.

// ---- Board rules ----

const SIDE = 8;
export const PIECES: i32 = 5;

// 0 square, 1 bar of 4, 2 bar of 3, 3 L of 4, 4 single. Bit = row * 4 + col.
const MASKS = memory.data<u16>([0x0033, 0x000f, 0x0007, 0x0311, 0x0001]);

// 64 cells, row by row: 0 empty, otherwise piece number + 1 (its colour).
const CELLS = memory.data(64);

export function reset(): void {
  memory.fill(CELLS, 0, SIDE * SIDE);
}

export function cellsPtr(): usize {
  return CELLS;
}

export function pieceMask(piece: i32): i32 {
  if (piece < 0 || piece >= PIECES) return 0;
  return load<u16>(MASKS + (<usize>piece << 1));
}

export function canPlace(piece: i32, row: i32, col: i32): i32 {
  const mask = pieceMask(piece);
  if (!mask) return 0;
  for (let bit = 0; bit < 16; bit++) {
    if (!(mask & (1 << bit))) continue;
    const r = row + (bit >> 2);
    const c = col + (bit & 3);
    if (r < 0 || r >= SIDE || c < 0 || c >= SIDE) return 0;
    if (load<u8>(CELLS + r * SIDE + c)) return 0;
  }
  return 1;
}

// Returns the number of rows and columns cleared, or -1 if the piece does not fit.
export function place(piece: i32, row: i32, col: i32): i32 {
  if (!canPlace(piece, row, col)) return -1;
  const mask = pieceMask(piece);
  for (let bit = 0; bit < 16; bit++) {
    if (mask & (1 << bit)) {
      store<u8>(CELLS + (row + (bit >> 2)) * SIDE + col + (bit & 3), <u8>(piece + 1));
    }
  }
  return clearLines();
}

// All full lines are found before any is emptied, so a row and a column
// that share a cell both count.
function clearLines(): i32 {
  let rows = 0;
  let cols = 0;
  for (let i = 0; i < SIDE; i++) {
    let rowFull = true;
    let colFull = true;
    for (let j = 0; j < SIDE; j++) {
      if (!load<u8>(CELLS + i * SIDE + j)) rowFull = false;
      if (!load<u8>(CELLS + j * SIDE + i)) colFull = false;
    }
    if (rowFull) rows |= 1 << i;
    if (colFull) cols |= 1 << i;
  }
  for (let i = 0; i < SIDE; i++) {
    for (let j = 0; j < SIDE; j++) {
      if (rows & (1 << i)) store<u8>(CELLS + i * SIDE + j, 0);
      if (cols & (1 << i)) store<u8>(CELLS + j * SIDE + i, 0);
    }
  }
  return popcnt(rows) + popcnt(cols);
}

// ---- Buffers ----

// One buffer per generator, replaced only when a larger one is needed.
class Buffer {
  ptr: usize = 0;
  size: usize = 0;

  reserve(size: usize): usize {
    if (size > this.size) {
      if (this.ptr) heap.free(this.ptr);
      this.ptr = heap.alloc(size);
      this.size = size;
    }
    return this.ptr;
  }
}

const textureBuffer = new Buffer();
const soundBuffer = new Buffer();
const musicBuffer = new Buffer();

// ---- Texture ----

function hash2(x: i32, y: i32, seed: i32): f32 {
  let h = <u32>x * 0x27d4eb2d ^ <u32>y * 0x165667b1 ^ <u32>seed * 0x9e3779b9;
  h = (h ^ (h >> 15)) * 0x85ebca6b;
  h = (h ^ (h >> 13)) * 0xc2b2ae35;
  h ^= h >> 16;
  return <f32>(h >> 8) / <f32>0x1000000;
}

// Value noise that repeats every `period` lattice steps, so the texture tiles.
function noise(x: f32, y: f32, period: i32, seed: i32): f32 {
  const xi = <i32>x;
  const yi = <i32>y;
  let fx = x - <f32>xi;
  let fy = y - <f32>yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const x0 = xi % period;
  const y0 = yi % period;
  const x1 = (xi + 1) % period;
  const y1 = (yi + 1) % period;
  const top = mix(hash2(x0, y0, seed), hash2(x1, y0, seed), fx);
  const bottom = mix(hash2(x0, y1, seed), hash2(x1, y1, seed), fx);
  return mix(top, bottom, fy);
}

@inline
function mix(a: f32, b: f32, t: f32): f32 {
  return a + (b - a) * t;
}

// size x size RGBA, grey and opaque: five layers of noise, tiling on all sides.
export function makeTexture(size: i32, seed: i32): usize {
  const out = textureBuffer.reserve(<usize>size * size * 4);
  const scale = <f32>1 / <f32>size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let value: f32 = 0;
      let weight: f32 = 0.5;
      let period = 4;
      for (let layer = 0; layer < 5; layer++) {
        const step = scale * <f32>period;
        value += weight * noise(<f32>x * step, <f32>y * step, period, seed + layer);
        weight *= 0.5;
        period <<= 1;
      }
      // Stretch the middle of the range, where summed noise gathers.
      const contrast = (value - 0.48) * 1.5 + 0.5;
      const grey = <u32>(min<f32>(max<f32>(contrast, 0), 1) * 255);
      store<u32>(out + (<usize>(y * size + x) << 2), grey * 0x010101 | 0xff000000);
    }
  }
  return out;
}

// ---- Sound ----

let length: i32 = 0;

// Number of samples written by the last makeSound or makeMusic call.
export function soundLength(): i32 {
  return length;
}

// Sine wave at `hz`, `t` seconds in. f64 keeps the pitch steady late in a track.
@inline
function wave(hz: f64, t: f64): f32 {
  const turns = hz * t;
  return Mathf.sin(<f32>(turns - Math.floor(turns)) * <f32>(2 * Math.PI));
}

// Fades in over `attack` and out to silence at `duration`, so nothing clicks.
@inline
function envelope(t: f32, attack: f32, duration: f32): f32 {
  if (t < 0 || t >= duration) return 0;
  if (t < attack) return t / attack;
  const left = (duration - t) / (duration - attack);
  return left * left;
}

// Mono 32-bit float samples. Kinds: 0 pick, 1 place, 2 clear, 3 wrong.
// Any other kind gives no samples.
export function makeSound(kind: i32, rate: i32): usize {
  let seconds: f32 = 0;
  if (kind == 0) seconds = 0.09;
  else if (kind == 1) seconds = 0.18;
  else if (kind == 2) seconds = 0.6;
  else if (kind == 3) seconds = 0.25;
  length = <i32>(seconds * <f32>rate);
  const out = soundBuffer.reserve(<usize>length << 2);
  for (let i = 0; i < length; i++) {
    const time = <f64>i / <f64>rate;
    const t = <f32>time;
    let s: f32 = 0;
    if (kind == 0) {
      // A short high tick.
      s = 0.6 * wave(880, time) * envelope(t, 0.005, seconds);
    } else if (kind == 1) {
      // A low knock with a glassy overtone.
      s = (0.6 * wave(220, time) + 0.2 * wave(1320, time)) * envelope(t, 0.004, seconds);
    } else if (kind == 2) {
      // Four rising bell notes: C E G C.
      s = 0.35 * wave(523.25, time) * envelope(t, 0.005, 0.3)
        + 0.35 * wave(659.25, time) * envelope(t - 0.08, 0.005, 0.3)
        + 0.35 * wave(783.99, time) * envelope(t - 0.16, 0.005, 0.3)
        + 0.35 * wave(1046.5, time) * envelope(t - 0.24, 0.005, 0.36);
    } else {
      // A low rough buzz.
      s = (0.45 * wave(140, time) + 0.25 * wave(147, time)) * envelope(t, 0.01, seconds);
    }
    store<f32>(out + (<usize>i << 2), s);
  }
  return out;
}

// ---- Music ----

// Four chords (C, G, Am, F), three notes each, in Hz.
const CHORDS = memory.data<f32>([
  261.63, 329.63, 392.00,
  196.00, 246.94, 293.66,
  220.00, 261.63, 329.63,
  174.61, 220.00, 261.63,
]);
const CHORD_SECONDS: f64 = 2.5;
const NOTE_SECONDS: f64 = 0.3125; // eight arpeggio notes to a chord

@inline
function chordNote(chord: i32, note: i32): f64 {
  return load<f32>(CHORDS + (<usize>(chord * 3 + note) << 2));
}

// Mono 32-bit float samples: a soft pad, a bass note and an arpeggio per chord.
// The loudest possible sum of the voices stays below 1.
export function makeMusic(seconds: i32, rate: i32): usize {
  length = seconds * rate;
  const out = musicBuffer.reserve(<usize>length << 2);
  for (let i = 0; i < length; i++) {
    const time = <f64>i / <f64>rate;
    const chord = <i32>(time / CHORD_SECONDS) % 4;
    const inChord = time % CHORD_SECONDS;
    const inNote = time % NOTE_SECONDS;
    const note = <i32>(inChord / NOTE_SECONDS) % 3;
    const root = chordNote(chord, 0);

    // The pad swells and fades with each chord, so changes are smooth.
    const swell = <f32>Math.min(1, Math.min(inChord, CHORD_SECONDS - inChord) / 0.4);
    const pad = 0.1 * swell
      * (wave(root, time) + wave(chordNote(chord, 1), time) + wave(chordNote(chord, 2), time));
    const bass = 0.2 * wave(root * 0.5, inChord) * envelope(<f32>inChord, 0.02, <f32>CHORD_SECONDS);
    const pluck = 0.3 * wave(chordNote(chord, note) * 2, inNote)
      * envelope(<f32>inNote, 0.01, <f32>NOTE_SECONDS);

    store<f32>(out + (<usize>i << 2), <f32>(pad + bass + pluck));
  }
  return out;
}
