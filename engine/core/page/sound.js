// Plays the short sounds, the loops and the music, whose extra part joins when the game is at its fastest.
// A section adds its own sounds, and in a class of its own the loops that always run.

import { clamp } from './gl.js';
import { NOISES, RATE } from './noises.js';
import { record } from './music.js';
import { TAPS } from './taps.js';

/** Lets a loop's pitch, loudness or filter change without a step. */
export const glide = (now, param, value, time = 0.05) => param.setTargetAtTime(value, now, time);

export class Sound {
  /** `noises`: the section's own short sounds, as in noises.js. */
  constructor(game, settings, noises = {}) {
    this.game = game;
    this.settings = settings;
    // At 0 it starts turned off, and a player who turns it on hears it as usual.
    this.loud = game.music?.volume || 1;
    this.heard = game.sound?.volume || 1;
    this.make = { ...NOISES, ...TAPS[game.style?.taps], ...noises };
    this.audio = null;
    this.noises = {}; // name: plain numbers until there is something to play them on
    this.buffers = {};
    this.mode = 'menu';
    this.hidden = false;
    this.recent = {};
    this.song = null;
  }

  /** Makes sounds one by one. `step` is awaited between them. */
  async prepare(step) {
    for (const [name, make] of Object.entries(this.make)) { this.noises[name] = make(); await step(); }
    await this.prepareLoops(step);
    this.looped = true;
    if (this.audio) this.connect();
    try {
      this.song = await record(this.game.music, this.game.title);
      if (this.audio) this.startSong();
    } catch { this.song = null; } // a phone that cannot record plays without music
  }

  /** For a section: makes what `connect` needs, in steps. */
  async prepareLoops() {}

  /** For a section: starts the loops that are always running. */
  connect() {}

  get state() { return this.audio?.state ?? 'none'; }

  /** Only from a touch or a key: browsers allow sound no earlier. */
  wake() {
    if (!this.audio) {
      const Audio = window.AudioContext ?? window.webkitAudioContext;
      if (!Audio) return;
      try { this.audio = new Audio({ latencyHint: 'interactive' }); } catch { return; }
      const { audio } = this;
      const last = audio.createDynamicsCompressor();
      last.threshold.value = -14;
      last.ratio.value = 5;
      last.connect(audio.destination);
      this.effects = audio.createGain();
      this.effects.gain.value = this.settings.sound ? this.heard : 0;
      this.effects.connect(last);
      this.tunes = audio.createGain();
      this.tunes.gain.value = 0;
      this.tunes.connect(last);
      if (this.looped) this.connect();
      if (this.song) this.startSong();
    }
    if (!this.hidden && this.audio.state !== 'running') this.audio.resume().catch(() => {});
  }

  hide(hidden) {
    this.hidden = hidden;
    if (!this.audio) return;
    if (hidden) this.audio.suspend().catch(() => {});
    else this.audio.resume().catch(() => {});
  }

  buffer(name, data) {
    if (this.buffers[name]) return this.buffers[name];
    const buffer = this.audio.createBuffer(1, data.length, RATE);
    buffer.getChannelData(0).set(data);
    this.buffers[name] = buffer;
    return buffer;
  }

  /** A sound that runs all the time, silent at first: { source, filter, volume } to change as the game goes. */
  loop(name, data, type, frequency, q = 0.7) {
    const { audio } = this;
    const source = audio.createBufferSource();
    source.buffer = this.buffer(name, data);
    source.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const volume = audio.createGain();
    volume.gain.value = 0;
    source.connect(filter);
    filter.connect(volume);
    volume.connect(this.effects);
    source.start();
    return { source, filter, volume };
  }

  /** One short sound. The same one never starts twice within a moment. */
  play(name, volume = 1, rate = 1, pan = 0) {
    const { audio } = this;
    if (!audio || !this.noises[name] || !this.settings.sound || this.hidden) return;
    const now = audio.currentTime;
    if (now - (this.recent[name] ?? -1) < 0.05) return;
    this.recent[name] = now;
    const source = audio.createBufferSource();
    source.buffer = this.buffer(name, this.noises[name]);
    source.playbackRate.value = rate;
    const gain = audio.createGain();
    gain.gain.value = volume;
    source.connect(gain);
    let end = gain;
    if (pan && audio.createStereoPanner) {
      end = audio.createStereoPanner();
      end.pan.value = clamp(pan, -1, 1);
      gain.connect(end);
    }
    end.connect(this.effects);
    source.start();
  }

  // ---- Music ----

  startSong() {
    if (this.parts || !this.audio) return;
    const { audio, song } = this;
    const buffer = audio.createBuffer(4, song.size, song.rate);
    song.tracks.forEach((data, i) => buffer.getChannelData(i).set(data));
    this.song = { size: song.size, rate: song.rate, tracks: song.tracks };
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.channelInterpretation = 'discrete';
    const split = audio.createChannelSplitter(4);
    source.connect(split);
    const muffle = audio.createBiquadFilter(); // the menu hears it from the next room
    muffle.type = 'lowpass';
    muffle.frequency.value = 700;
    const merge = audio.createChannelMerger(2);
    const part = (track, sides) => {
      const g = audio.createGain();
      g.gain.value = 0;
      split.connect(g, track);
      for (const s of sides) g.connect(merge, 0, s);
      return g;
    };
    this.parts = { beat: part(0, [0, 1]), left: part(1, [0]), right: part(2, [1]), extra: part(3, [0, 1]), muffle };
    merge.connect(muffle);
    muffle.connect(this.tunes);
    source.start();
    this.setMusic(this.mode);
  }

  /** 'menu', 'play', 'fast' (the best moments), 'end' or 'off'. */
  setMusic(mode) {
    this.mode = mode;
    if (!this.parts || !this.audio) return;
    const now = this.audio.currentTime;
    const to = (param, value, time = 0.12) => param.setTargetAtTime(value, now, time);
    const { beat, left, right, extra, muffle } = this.parts;
    const playing = mode === 'play' || mode === 'fast';
    to(beat.gain, mode === 'menu' ? 0.45 : mode === 'end' ? 0.5 : 0.9);
    for (const g of [left, right]) to(g.gain, 0.95);
    to(extra.gain, mode === 'fast' ? 0.9 : 0, mode === 'fast' ? 0.05 : 0.4);
    to(muffle.frequency, playing ? 10000 : mode === 'end' ? 3000 : 1500, 0.3);
    to(this.tunes.gain, !this.settings.music || mode === 'off' ? 0 : (playing ? 0.46 : 0.42) * this.loud, 0.2);
  }

  /** After the player changed a setting. */
  apply() {
    if (!this.audio) return;
    this.effects.gain.setTargetAtTime(this.settings.sound ? this.heard : 0, this.audio.currentTime, 0.03);
    this.setMusic(this.mode);
  }
}
