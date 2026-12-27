// Plays everything: engines that change gear, tyres, wind, nitro, hits, the
// crowd, and music whose extra part joins on nitro and the last lap.

import { clamp, mix } from './gl.js';
import { LOOPS, NOISES, RATE } from '../../sections/racing/page/noises.js';
import { record } from './music.js';

const GEARS = [0, 0.17, 0.33, 0.5, 0.67, 0.84, 1.02, 1.5];
const SMOOTH = 0.05;

const glide = (now, param, value, time = SMOOTH) => param.setTargetAtTime(value, now, time);

export class Sound {
  constructor(game, settings) {
    this.game = game;
    this.settings = settings;
    this.audio = null;
    this.noises = {}; // name: plain numbers until there is something to play them on
    this.buffers = {};
    this.engines = {};
    this.gear = 1;
    this.shifting = 0;
    this.mode = 'menu';
    this.hidden = false;
    this.recent = {};
    this.song = null;
  }

  /** Makes sounds one by one. `step` is awaited between them. */
  async prepare(step) {
    for (const name of Object.keys(NOISES)) { this.noises[name] = NOISES[name](); await step(); }
    for (const name of ['hiss', 'squeal']) { this.noises[name] = LOOPS[name](); await step(); }
    const bodies = new Set(this.game.cars.map((car) => car.body));
    for (const body of bodies) {
      this.engines[body] = { low: LOOPS.low(body) };
      await step();
      this.engines[body].high = LOOPS.high(body);
      await step();
    }
    if (this.audio) this.connect();
    try {
      this.song = await record(this.game.music, this.game.title);
      if (this.audio) this.startSong();
    } catch { this.song = null; } // a phone that cannot record plays without music
  }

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
      this.effects.gain.value = this.settings.sound ? 1 : 0;
      this.effects.connect(last);
      this.tunes = audio.createGain();
      this.tunes.gain.value = 0;
      this.tunes.connect(last);
      if (this.noises.squeal) this.connect();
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

  /** The loops that are always running. */
  connect() {
    if (this.wind) return;
    const { audio } = this;
    const loop = (name, data, type, frequency, q = 0.7) => {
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
    };
    this.wind = loop('hiss', this.noises.hiss, 'bandpass', 500, 0.5);
    this.flame = loop('hiss', this.noises.hiss, 'lowpass', 700, 1.5);
    this.tyres = loop('squeal', this.noises.squeal, 'bandpass', 1000, 0.8);
    this.scrape = loop('hiss', this.noises.hiss, 'bandpass', 2400, 1.4);
    this.loop = loop;
    if (this.wanted) this.setCar(this.wanted);
  }

  /** Chooses whose engines are heard: the player's, and a rival's nearby. */
  setCar(body) {
    this.wanted = body;
    if (!this.audio || !this.wind || !this.engines[body]?.high || this.body === body) return;
    this.body = body;
    for (const part of [this.low, this.high, this.other]) part?.source.stop();
    const { low, high } = this.engines[body];
    this.low = this.loop(`low ${body}`, low, 'lowpass', 1200, 1);
    this.high = this.loop(`high ${body}`, high, 'lowpass', 2400, 1);
    this.other = this.loop(`high ${body}`, high, 'lowpass', 1500, 1);
    this.pan = this.audio.createStereoPanner?.() ?? null;
    if (this.pan) { this.other.volume.disconnect(); this.other.volume.connect(this.pan); this.pan.connect(this.effects); }
    this.gear = 1;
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

  /**
   * Follows the player's car, a few times a second. `rival` is how near the
   * nearest one is (0 to 1), and which side it is on.
   */
  drive(car, quiet, rival, side) {
    if (!this.audio || !this.low || this.hidden) return;
    const now = this.audio.currentTime;
    const share = clamp(car.speed / car.top, 0, 1.35);
    const top = GEARS.length - 1;
    let gear = this.gear;
    if (share > GEARS[gear] && gear < top) gear++;
    else if (gear > 1 && share < GEARS[gear - 1] - 0.05) gear--;
    if (gear !== this.gear) {
      if (gear > this.gear && !quiet) this.play('shift', 0.35);
      this.shifting = gear > this.gear ? now + 0.11 : 0;
      this.gear = gear;
    }
    const inside = clamp((share - GEARS[gear - 1]) / (GEARS[gear] - GEARS[gear - 1]), 0, 1.1);
    let turns = car.speed < 2 ? 0.34 : mix(gear === 1 ? 0.36 : 0.62, 1.12, inside);
    if (car.air) turns = Math.max(turns, 1.2);
    if (car.burst) turns += 0.05 * car.burst;
    turns *= 1.9;
    const load = car.braking || car.crashed > 0 ? 0.4 : now < this.shifting ? 0.35 : 1;
    const loud = quiet ? 0 : 1;
    glide(now, this.low.source.playbackRate, turns);
    glide(now, this.high.source.playbackRate, turns);
    const high = clamp(turns / 1.9 - 0.35, 0, 1);
    glide(now, this.low.volume.gain, loud * (0.34 - high * 0.2) * (0.55 + load * 0.45));
    glide(now, this.high.volume.gain, loud * (0.05 + high * 0.24) * load);
    glide(now, this.high.filter.frequency, 700 + 3600 * high * load);
    glide(now, this.low.filter.frequency, 500 + 1100 * load);
    glide(now, this.wind.volume.gain, loud * share * share * 0.16 * (car.air ? 1.8 : 1));
    glide(now, this.wind.filter.frequency, 350 + share * 900);
    glide(now, this.flame.volume.gain, loud * (car.burst ? 0.16 + car.burst * 0.07 : car.pad > 0 ? 0.1 : 0), 0.08);
    glide(now, this.flame.filter.frequency, 500 + car.burst * 420, 0.1);
    const slip = car.air || car.crashed > 0 ? 0 : car.drift ? 0.75 : car.braking && car.speed > 12 ? 0.4 : clamp(Math.abs(car.steer) - 0.75, 0, 0.25) * 0.7 * share;
    glide(now, this.tyres.volume.gain, loud * slip * 0.15, 0.07);
    glide(now, this.tyres.source.playbackRate, 0.8 + share * 0.3 + Math.abs(car.slide) * 0.18);
    glide(now, this.scrape.volume.gain, loud * (car.wallRest > 0 ? 0.13 : 0), 0.04);
    glide(now, this.other.volume.gain, loud * rival * rival * 0.15);
    glide(now, this.other.source.playbackRate, turns * 0.93 + 0.06);
    if (this.pan) glide(now, this.pan.pan, side);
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

  /** 'menu', 'race', 'fast' (nitro or the last lap), 'end' or 'off'. */
  setMusic(mode) {
    this.mode = mode;
    if (!this.parts || !this.audio) return;
    const now = this.audio.currentTime;
    const to = (param, value, time = 0.12) => param.setTargetAtTime(value, now, time);
    const { beat, left, right, extra, muffle } = this.parts;
    const racing = mode === 'race' || mode === 'fast';
    to(beat.gain, mode === 'menu' ? 0.45 : mode === 'end' ? 0.5 : 0.9);
    for (const g of [left, right]) to(g.gain, 0.95);
    to(extra.gain, mode === 'fast' ? 0.9 : 0, mode === 'fast' ? 0.05 : 0.4);
    to(muffle.frequency, racing ? 10000 : mode === 'end' ? 3000 : 1500, 0.3);
    to(this.tunes.gain, !this.settings.music || mode === 'off' ? 0 : racing ? 0.46 : 0.42, 0.2);
  }

  /** After the player changed a setting. */
  apply() {
    if (!this.audio) return;
    this.effects.gain.setTargetAtTime(this.settings.sound ? 1 : 0, this.audio.currentTime, 0.03);
    this.setMusic(this.mode);
  }
}
