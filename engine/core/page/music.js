// Writes the game's own music from its mood, tempo and key, and records it
// once as loops that stay in step: the beat, the tune, and a part for nitro
// and the last lap.

import { hashText, random } from './gl.js';

const RATE = 22050;
const NOTES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

// chords are steps of the scale, a bar each. Drums are sixteenths: kick, snare, hat.
const MOODS = {
  driving: { chords: [0, 5, 2, 6], kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', more: 'x.xxx.xxx.xxx.xx', bass: 'x.xxx.xxx.xxx.xx', wave: 'sawtooth', dark: 900, arp: 'x.x.x.x.x.x.x.x.', pump: 0.75 },
  bright: { chords: [0, 4, 5, 3], kick: 'x...x...x...x..x', snare: '....x.......x..x', hat: '..x...x...x...x.', more: 'x.x.x.x.x.x.x.xx', bass: 'x..x..x.x..x..x.', wave: 'square', dark: 1300, arp: 'x..x..x.x..x..x.', pump: 0.55 },
  dark: { chords: [0, 0, 5, 4], kick: 'x.....x...x.....', snare: '........x.......', hat: 'x.x.x.x.x.x.x.xx', more: 'xxxxxxxxxxxxxxxx', bass: 'x..x..x...x.x...', wave: 'sawtooth', dark: 480, arp: '..x...x...x.x...', pump: 0.4 },
  dreamy: { chords: [0, 2, 5, 3], kick: 'x.......x.x.....', snare: '....x.......x...', hat: '..x...x...x...x.', more: 'x.x.x.x.x.x.x.x.', bass: 'x.....x.x.......', wave: 'triangle', dark: 1500, arp: 'x.x.xx.x.x.xx.x.', pump: 0.35 },
  fierce: { chords: [0, 0, 1, 6], kick: 'x.x.......x..x..', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.', more: 'xxxxxxxxxxxxxxxx', bass: 'xx.xx.xxxx.xx.x.', wave: 'sawtooth', dark: 700, arp: 'x..x..x..x..x.x.', pump: 0.6 },
};

/** The notes of the piece, as plain numbers: also for tests, without sound. */
export function compose(music, title) {
  const mood = MOODS[music.mood] ?? MOODS.driving;
  const [, letter, bend, scale] = /^([a-g])_?(sharp|flat)?_?(major|minor)?$/.exec(music.key) ?? [null, 'd', undefined, 'minor'];
  const root = 36 + ((NOTES[letter] + (bend === 'sharp' ? 1 : bend === 'flat' ? 11 : 0)) % 12); // from C2
  const steps = scale === 'major' ? MAJOR : MINOR;
  const note = (step, up = 0) => root + steps[((step % 7) + 7) % 7] + 12 * (Math.floor(step / 7) + up);
  const rnd = random(hashText(`${title}|${music.key}|${music.mood}`));

  // A tune of two bars, played, played again with another end, then answered.
  const motif = [];
  let at = 0;
  let step = [0, 2, 4][Math.floor(rnd() * 3)];
  while (at < 32) {
    const long = [2, 2, 3, 3, 4, 6][Math.floor(rnd() * 6)];
    const strong = at % 8 === 0;
    if (strong) step = [0, 2, 4, 7][Math.floor(rnd() * 4)];
    else step += [-2, -1, -1, 1, 1, 2][Math.floor(rnd() * 6)];
    step = Math.max(-1, Math.min(8, step));
    if (rnd() > 0.16 || strong) motif.push([at, Math.min(long, 32 - at), step]);
    at += long;
  }
  const lead = [];
  const bass = [];
  const arp = [];
  const chords = [];
  for (let bar = 0; bar < 8; bar++) {
    const chord = mood.chords[bar % 4];
    chords.push([0, 2, 4].map((k) => note(chord + k, chord > 3 ? 1 : 2)));
    for (let i = 0; i < 16; i++) {
      if (mood.bass[i] === 'x') {
        const last = bar % 4 === 3 && i > 11;
        bass.push([bar * 16 + i, 1, note(last ? chord + 2 : chord, chord > 4 ? -1 : 0) + (i % 8 === 6 && !last ? 12 : 0)]);
      }
      if (mood.arp[i] === 'x') arp.push([bar * 16 + i, 1, note(chord + [0, 2, 4, 7, 4, 2][(bar * 16 + i) % 6], 3)]);
    }
  }
  for (let part = 0; part < 4; part++) {
    for (const [start, long, s] of motif) {
      if (part === 3 && start >= 16) continue;
      const chord = mood.chords[(part * 2 + (start >= 16 ? 1 : 0)) % 4];
      // The tune leans towards the chord under it.
      const lean = start % 8 === 0 ? ((s - chord) % 2 ? 1 : 0) : 0;
      lead.push([part * 32 + start, long, note(s + lean + (part === 2 ? 2 : 0), 2)]);
    }
  }
  lead.push([112, 6, note(4, 2)], [118, 4, note(6, 2)], [122, 6, note(7, 2)]);
  return { mood, bass, arp, lead, chords, step: 60 / Math.max(60, Math.min(200, music.tempo || 120)) / 4, bars: 8 };
}

const pitch = (n) => 440 * 2 ** ((n - 69) / 12);

function drum(kind) {
  const seconds = { kick: 0.3, snare: 0.22, hat: 0.06, open: 0.2, crash: 1.2 }[kind];
  const out = new Float32Array(Math.round(seconds * RATE));
  const rnd = random(kind.length);
  let last = 0;
  let turn = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const n = rnd() * 2 - 1;
    const thin = n - last; // only the high part of the noise
    last = n;
    if (kind === 'kick') { turn += (2 * Math.PI * (46 + 150 * Math.exp(-t * 34))) / RATE; out[i] = Math.tanh(Math.sin(turn) * 1.5) * Math.exp(-t * 11) + n * 0.12 * Math.exp(-t * 240); }
    else if (kind === 'snare') out[i] = n * 0.62 * Math.exp(-t * 20) + Math.sin(2 * Math.PI * 190 * t) * 0.5 * Math.exp(-t * 26);
    else out[i] = thin * (kind === 'crash' ? 0.35 * Math.exp(-t * 3.2) : 0.32 * Math.exp(-t * (kind === 'hat' ? 75 : 16)));
  }
  return out;
}

/**
 * Records the piece. Gives a sound with four tracks: beat, tune left, tune
 * right, and the extra part. Runs beside the game, not in its way.
 */
export async function record(music, title) {
  const piece = compose(music, title);
  const { mood, step } = piece;
  const length = piece.bars * 16 * step;
  const tail = 1.2;
  const size = Math.round(length * RATE);
  const Offline = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
  const audio = new Offline(4, size + Math.round(tail * RATE), RATE);
  const all = audio.createChannelMerger(4);
  all.connect(audio.destination);
  const gain = (level, to, track) => { const g = audio.createGain(); g.gain.value = level; if (track === undefined) g.connect(to); else g.connect(to, 0, track); return g; };
  const beat = gain(0.8, all, 0);
  const left = gain(0.8, all, 1);
  const right = gain(0.8, all, 2);
  const extra = gain(0.8, all, 3);

  // Everything held steps back a little on every kick.
  const pump = gain(1, left);
  pump.connect(right);
  for (let i = 0; i < piece.bars * 16; i++) {
    if (mood.kick[i % 16] !== 'x') continue;
    pump.gain.setValueAtTime(1 - mood.pump, i * step);
    pump.gain.linearRampToValueAtTime(1, i * step + Math.min(step * 3, 0.26));
  }

  const drums = Object.fromEntries(['kick', 'snare', 'hat', 'open', 'crash'].map((kind) => {
    const data = drum(kind);
    const buffer = audio.createBuffer(1, data.length, RATE);
    buffer.getChannelData(0).set(data);
    return [kind, buffer];
  }));
  const hit = (kind, i, level, to) => {
    const source = audio.createBufferSource();
    source.buffer = drums[kind];
    source.connect(gain(level, to));
    source.start(i * step);
  };
  for (let i = 0; i < piece.bars * 16; i++) {
    const fill = i >= piece.bars * 16 - 4;
    if (mood.kick[i % 16] === 'x' && !fill) hit('kick', i, 0.95, beat);
    if (mood.snare[i % 16] === 'x' || fill) hit('snare', i, fill ? 0.35 + (i % 4) * 0.12 : 0.55, beat);
    if (mood.hat[i % 16] === 'x') hit('open', i, 0.4, beat);
    if (mood.more[i % 16] === 'x') hit('hat', i, i % 4 === 2 ? 0.8 : 0.5, extra);
  }
  hit('crash', 0, 0.6, extra);

  /** One instrument that plays one note at a time. */
  const play = (notes, { wave, spread = [0], level, dark, open = 0, fallTo = 0.5, short = 0.85, glide = 0 }, ...to) => {
    const volume = gain(0, to[0]);
    for (const other of to.slice(1)) volume.connect(other);
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = dark;
    filter.Q.value = 2;
    filter.connect(volume);
    const waves = spread.map((cents) => {
      const o = audio.createOscillator();
      o.type = wave;
      o.detune.value = cents;
      o.connect(filter);
      o.start();
      return o;
    });
    for (const [start, long, n] of notes) {
      const t = start * step;
      const end = t + long * step * short;
      for (const o of waves) {
        if (glide) o.frequency.setTargetAtTime(pitch(n), t, glide);
        else o.frequency.setValueAtTime(pitch(n), t);
      }
      volume.gain.setTargetAtTime(level, t, 0.004);
      volume.gain.setTargetAtTime(level * fallTo, t + 0.03, 0.09);
      volume.gain.setTargetAtTime(0, end, 0.02);
      if (open) {
        filter.frequency.setValueAtTime(dark + open, t);
        filter.frequency.exponentialRampToValueAtTime(dark, t + Math.min(0.18, long * step));
      }
    }
  };
  play(piece.bass, { wave: mood.wave, spread: [-6, 6], level: 0.3, dark: 260, open: mood.dark }, beat);
  play(piece.bass, { wave: 'sine', level: 0.34, dark: 300 }, beat);
  // Chords, wide and soft.
  for (let k = 0; k < 3; k++) {
    const held = piece.chords.map((c, bar) => [bar * 16, 16, c[k]]);
    play(held, { wave: 'sawtooth', spread: [-9 + k * 2, 8 - k], level: 0.052, dark: mood.dark * 0.9 + 300, fallTo: 0.85, short: 0.97 }, pump);
  }
  // The tune, with an echo to the other side.
  const tune = gain(1, left);
  tune.connect(gain(0.75, right));
  const echo = audio.createDelay(1);
  echo.delayTime.value = step * 3;
  tune.connect(echo);
  echo.connect(gain(0.34, right));
  const again = audio.createDelay(1);
  again.delayTime.value = step * 3;
  echo.connect(again);
  again.connect(gain(0.18, left));
  play(piece.lead, { wave: mood === MOODS.dreamy ? 'triangle' : 'square', spread: [-5, 5], level: 0.085, dark: mood.dark * 1.6 + 500, open: 900, fallTo: 0.6, glide: 0.008 }, tune);
  play(piece.arp, { wave: 'triangle', level: 0.07, dark: 2600, fallTo: 0.2, short: 0.6 }, right, pump);
  // The extra part: the tune an octave up and a busy run of notes.
  play(piece.lead.map(([a, b, n]) => [a, b, n + 12]), { wave: 'sawtooth', spread: [-10, 10], level: 0.06, dark: 3200, fallTo: 0.6, glide: 0.01 }, extra);
  play(Array.from({ length: piece.bars * 16 }, (_, i) => [i, 1, piece.chords[i >> 4][[0, 1, 2, 1][i % 4]] + 12]), { wave: 'square', level: 0.036, dark: 2200, open: 1200, fallTo: 0.2, short: 0.5 }, extra);

  const long = await new Promise((done, fail) => {
    audio.oncomplete = (event) => done(event.renderedBuffer);
    audio.startRendering()?.then?.(done, fail);
  });
  // What rings on after the end belongs at the start of the loop.
  const tracks = [0, 1, 2, 3].map((c) => {
    const data = long.getChannelData(c);
    for (let i = size; i < data.length; i++) data[i - size] += data[i];
    return data.subarray(0, size);
  });
  return { tracks, size, rate: RATE };
}
