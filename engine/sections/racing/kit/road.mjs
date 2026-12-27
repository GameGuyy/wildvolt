// Which piece of the source each metre of a built road came from.
import { roadOf } from './playtest.mjs';

/** Metres that a bend needs to run in and out, as `track.mjs` adds them. */
const BEND_EASE = 24;
const SAMPLES = 64;

const known = new WeakMap();

/** The pieces of the road of a race. */
export function piecesOf(game, race) {
  const { def, track } = roadOf(game, race);
  if (!known.has(def)) known.set(def, new Pieces(def, track));
  return known.get(def);
}

class Pieces {
  constructor(def, track) {
    this.def = def;
    this.track = track;
    /** Where each piece starts. Ramps and shortcuts are known exactly; bends between them may be off by a few metres. */
    this.starts = [];
    let [s, ramps, forks] = [0, 0, 0];
    for (const piece of def.pieces) {
      const exact = piece.kind === 'ramp' ? track.ramps[ramps++] : piece.kind === 'fork' ? track.forks[forks++] : null;
      this.starts.push(exact ? exact.from : s);
      if (exact) s = exact.to;
      else s += piece.kind === 'turn' ? piece.length + Math.min(BEND_EASE, piece.length * 0.6) : piece.length;
    }
    /** Where the last piece ends. After it comes the stretch that closes the loop. */
    this.end = Math.min(s, track.length);
  }

  /** The piece at `s` metres: its number, or the last one's with `closing` set after it. */
  at(s) {
    let index = 0;
    while (index < this.starts.length - 1 && this.starts[index + 1] <= s) index++;
    return { index, closing: s > this.end };
  }

  /** A piece as it is written: "turn left 110 radius 60". */
  name(index) {
    const piece = this.def.pieces[index];
    const side = piece.side ? ` ${piece.side}` : '';
    if (piece.kind === 'turn') return `turn${side} ${piece.degrees} radius ${piece.radius}`;
    return `${piece.kind}${side} ${piece.length}${piece.kind === 'ramp' ? ` height ${piece.height}` : ''}`;
  }

  /** The longest way without a bend, ramp or shortcut, and the piece that it starts in. */
  dullest() {
    const { track } = this;
    const lively = (s) => Math.abs(track.curve[Math.floor(s / track.step) % track.count]) > 1 / 400
      || [...track.ramps, ...track.forks].some(({ from, to }) => s >= from && s <= to);
    const goal = track.loop ? track.length : track.finish;
    // A loop is measured from its first bend, once round, so that road on both sides of the start line counts as one.
    let first = 0;
    while (track.loop && first < goal && !lively(first)) first += 5;
    let best = { long: 0, from: first };
    let from = first;
    for (let s = first; s <= first + goal; s += 5) { // `first` is 0 on a sprint
      if (lively(s % track.length)) from = s;
      else if (s - from > best.long) best = { long: s - from, from };
    }
    return { long: best.long, index: this.at((best.from + 5) % track.length).index };
  }

  /** The bends of the whole road at the same number of places, however long it is. */
  shape() {
    const { track } = this;
    return Array.from({ length: SAMPLES }, (_, i) => {
      const part = track.count / SAMPLES;
      let sum = 0;
      for (let k = Math.floor(i * part); k < Math.floor((i + 1) * part); k++) sum += track.curve[k];
      return sum * track.step;
    });
  }

  /** How much two roads differ: 0 for the same, about 1 for two that have nothing in common. */
  unlike(other) {
    const [a, b] = [this.shape(), other.shape()];
    const size = (list) => list.reduce((sum, value) => sum + Math.abs(value), 0);
    const bends = size(a.map((value, i) => value - b[i])) / Math.max(0.1, size(a) + size(b));
    return bends + Math.abs(this.track.length - other.track.length) / Math.max(this.track.length, other.track.length);
  }
}
