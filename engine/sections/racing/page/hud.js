// What the player reads while racing. Nothing here is written unless it changed.

import { KMH, NITRO_MIN, PERFECT_FROM, PERFECT_TO } from '../rules/sim.mjs';

const $ = (id) => document.getElementById(id);
const MAP = 176;
const BURST_SHOWN = 1.35; // seconds that one turn of the ring stands for

export const clockText = (seconds) => {
  const all = Math.max(0, Math.round(seconds * 100));
  const part = all % 6000;
  return `${Math.floor(all / 6000)}:${String(Math.floor(part / 100)).padStart(2, '0')}.${String(part % 100).padStart(2, '0')}`;
};
export const placeText = (n) => `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n] ?? 'th'}`;

/** Draws the outline of a track into a square or oblong canvas. */
export function drawOutline(canvas, track, { line = 'rgba(255,255,255,.92)', under = 'rgba(6,8,14,.55)', wide = 5 } = {}) {
  const g = canvas.getContext('2d');
  const { width, height } = canvas;
  let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < track.count; i++) {
    x0 = Math.min(x0, track.pos[i * 3]); x1 = Math.max(x1, track.pos[i * 3]);
    z0 = Math.min(z0, track.pos[i * 3 + 2]); z1 = Math.max(z1, track.pos[i * 3 + 2]);
  }
  // A long way is laid along the long side.
  const turned = (x1 - x0 > z1 - z0) !== (width > height) && width !== height;
  const [w, h] = turned ? [z1 - z0, x1 - x0] : [x1 - x0, z1 - z0];
  const edge = wide * 2 + 2;
  const scale = Math.min((width - edge * 2) / w, (height - edge * 2) / h);
  const at = (x, z) => {
    const [a, b] = turned ? [z - (z0 + z1) / 2, -(x - (x0 + x1) / 2)] : [x - (x0 + x1) / 2, z - (z0 + z1) / 2];
    return [width / 2 + a * scale, height / 2 + b * scale];
  };
  g.clearRect(0, 0, width, height);
  g.lineJoin = g.lineCap = 'round';
  const path = (road) => {
    g.beginPath();
    for (let i = 0; i < road.count; i += 3) g.lineTo(...at(road.pos[i * 3], road.pos[i * 3 + 2]));
    if (road.loop) g.closePath();
    g.stroke();
  };
  for (const [style, w2] of [[under, wide * 2.1], [line, wide]]) {
    g.strokeStyle = style; g.lineWidth = w2;
    for (const fork of track.forks) { g.lineWidth = w2 * 0.6; path(fork.path); }
    g.lineWidth = w2;
    path(track);
  }
  const i = Math.min(track.count - 1, Math.round((track.loop ? 0 : track.finish) / track.step));
  const [fx, fy] = at(track.pos[i * 3], track.pos[i * 3 + 2]);
  g.fillStyle = '#ffd23f';
  g.fillRect(fx - wide * 0.9, fy - wide * 0.9, wide * 1.8, wide * 1.8);
  return at;
}

export class Hud {
  constructor() {
    this.el = Object.fromEntries(['place', 'lap', 'clock', 'map', 'speed', 'bar', 'say', 'hint', 'big', 'nitro'].map((id) => [id, $(id)]));
    this.placeNo = this.el.place.firstElementChild;
    this.placeAll = this.el.place.lastElementChild;
    this.speedNo = this.el.speed.firstElementChild;
    this.fill = this.el.bar.firstElementChild;
    this.run = this.el.nitro.querySelector('.run');
    const mark = this.el.nitro.querySelector('.mark');
    const [a, b] = [PERFECT_FROM, PERFECT_TO].map((t) => (t / BURST_SHOWN) * 100);
    mark.setAttribute('stroke-dasharray', `0 ${a} ${b - a} 100`);
    this.map = this.el.map.getContext('2d');
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = MAP;
    this.said = 0;
  }

  begin(race, laps) {
    this.at = drawOutline(this.base, race.track);
    this.laps = laps;
    this.total = race.cars.length;
    this.was = {};
    this.tick = 0;
    this.said = 0;
    for (const id of ['say', 'hint', 'big']) this.el[id].getAnimations?.().forEach((a) => a.cancel());
    this.placeAll.textContent = `/${this.total}`;
    this.update(race, 1);
  }

  set(key, value, write) {
    if (this.was[key] === value) return;
    this.was[key] = value;
    write(value);
  }

  update(race, dt) {
    const car = race.cars[0];
    this.set('fill', Math.round(car.nitro * 100), this.writeFill ??= (v) => { this.fill.style.transform = `scaleX(${v / 100})`; });
    const timing = car.burst === 1 && car.burstTime < BURST_SHOWN;
    const now = timing && car.burstTime >= PERFECT_FROM && car.burstTime <= PERFECT_TO;
    this.set('timing', timing, this.writeTiming ??= (v) => { this.el.nitro.classList.toggle('timing', v); });
    this.set('now', now, this.writeNow ??= (v) => { this.el.nitro.classList.toggle('now', v); });
    this.set('ring', Math.round(timing ? (car.burstTime / BURST_SHOWN) * 100 : car.nitro * 100), this.writeRing ??= (v) => { this.run.style.strokeDasharray = `${v} 200`; });
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = 0.09;
    this.set('low', car.nitro < NITRO_MIN && !car.burst, this.writeLow ??= (v) => { this.el.bar.classList.toggle('low', v); this.el.nitro.classList.toggle('empty', v); });
    this.set('speed', Math.round(car.speed * KMH), this.writeSpeed ??= (v) => { this.speedNo.textContent = v; });
    this.set('place', car.place, this.writePlace ??= (v) => { this.placeNo.textContent = v; });
    this.set('lap', Math.min(car.lap, this.laps), this.writeLap ??= (v) => { this.el.lap.textContent = this.laps > 1 ? `Lap ${v}/${this.laps}` : 'Sprint'; });
    this.set('clock', Math.floor((car.finishedAt || race.time) * 10), this.writeClock ??= (v) => { this.el.clock.textContent = clockText(v / 10).slice(0, -1); });
    this.drawMap(race);
  }

  drawMap(race) {
    const g = this.map;
    g.clearRect(0, 0, MAP, MAP);
    g.drawImage(this.base, 0, 0);
    for (let i = race.cars.length - 1; i >= 0; i--) {
      const { pos } = race.cars[i];
      const [x, y] = this.at(pos[0], pos[2]);
      g.beginPath();
      g.arc(x, y, i ? 6 : 9, 0, 7);
      g.fillStyle = i ? '#ff5a4d' : this.glow;
      g.fill();
      if (!i) { g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }
    }
  }

  /** A short word about what just happened. A weaker one never covers a stronger one. */
  say(text, colour = '#fff', weight = 1) {
    const time = performance.now();
    if (weight < this.weight && time < this.said) return;
    this.weight = weight;
    this.said = time + 900;
    const { say } = this.el;
    say.textContent = text;
    say.style.setProperty('--said', colour);
    say.animate([{ opacity: 0, transform: 'scale(1.7) skewX(-8deg)' }, { opacity: 1, transform: 'none', offset: 0.14 }, { opacity: 1, transform: 'none', offset: 0.75 }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 1250, easing: 'ease-out' });
  }

  count(text) {
    const { big } = this.el;
    big.textContent = text;
    big.animate([{ opacity: 0, transform: 'scale(2.1)' }, { opacity: 1, transform: 'scale(1)', offset: 0.22 }, { opacity: 1, transform: 'scale(.96)', offset: 0.7 }, { opacity: 0, transform: 'scale(.8)' }], { duration: 900, easing: 'ease-out' });
  }

  hint(text, ms = 4200) {
    this.el.hint.textContent = text;
    this.el.hint.animate([{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 1, offset: 0.92 }, { opacity: 0 }], { duration: ms });
  }
}
