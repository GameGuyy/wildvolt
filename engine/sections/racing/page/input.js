// Thumbs, keys and tilting, turned into { steer, brake, nitro }.

import { clamp } from '../../../core/page/gl.js';

const $ = (id) => document.getElementById(id);
const DRAG = 62; // px of drag for full steering
const TILT = 24; // degrees for full steering
const SILENT = 1000; // ms without a reading: this phone cannot feel tilting

export class Input {
  constructor() {
    this.now = { steer: 0, brake: false, nitro: false };
    this.touches = new Map(); // pointer number: what it holds
    this.keys = new Set();
    this.mode = 'buttons';
    this.tilt = 0;
    this.shown = '';
    this.parts = { left: $('left'), right: $('right'), drift: $('drift'), nitro: $('nitro'), knob: $('slide').firstElementChild };
    for (const zone of ['steer', 'act']) {
      const el = $(zone);
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { el.setPointerCapture(e.pointerId); } catch { /* a pointer made by a script */ }
        this.touches.set(e.pointerId, { zone, from: e.clientX, x: e.clientX, holds: '' });
        this.place(e);
      });
      el.addEventListener('pointermove', (e) => { if (this.touches.has(e.pointerId)) this.place(e); });
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        el.addEventListener(end, (e) => { if (this.touches.delete(e.pointerId)) this.read(); });
      }
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    addEventListener('keydown', (e) => { if (!e.repeat) { this.keys.add(e.code); this.read(); } });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); this.read(); });
    addEventListener('blur', () => this.clear());
    this.onTilt = (e) => {
      const turned = screen.orientation?.angle ?? window.orientation ?? 0;
      const lean = turned === 90 ? e.beta : turned === 270 || turned === -90 ? -e.beta : e.gamma;
      if (lean === null || lean === undefined) return;
      this.felt = true;
      const part = clamp(lean / TILT, -1, 1);
      this.tilt = Math.abs(part) < 0.07 ? 0 : part;
      this.read();
    };
  }

  /** Without any reading, tilting would leave the car without steering: `onNoTilt` is told. */
  listen() {
    this.waiting = setTimeout(() => {
      if (this.felt || this.mode !== 'tilt') return;
      if (document.hidden) this.listen();
      else this.onNoTilt?.();
    }, SILENT);
  }

  /** Chooses a way to steer. Tilting may have to be allowed, from a touch. */
  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    document.body.classList.toggle('drag', mode === 'drag');
    document.body.classList.toggle('tilt', mode === 'tilt');
    removeEventListener('deviceorientation', this.onTilt);
    clearTimeout(this.waiting);
    this.tilt = 0;
    if (mode === 'tilt') {
      addEventListener('deviceorientation', this.onTilt);
      this.felt = false;
      // Where it has to be allowed, the wait starts after the answer.
      Promise.resolve(window.DeviceOrientationEvent?.requestPermission?.()).catch(() => {}).then(() => { if (this.mode === 'tilt') this.listen(); });
    }
    this.clear();
  }

  /** Where the buttons are now. Measured when shown or resized, not on every touch. */
  measure() {
    const middle = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width]; };
    this.spots = { left: middle(this.parts.left), right: middle(this.parts.right), drift: middle(this.parts.drift), nitro: middle(this.parts.nitro) };
  }

  place(e) {
    const touch = this.touches.get(e.pointerId);
    touch.x = e.clientX;
    if (!this.spots) this.measure();
    if (touch.zone === 'act') {
      const [dx, dy] = this.spots.drift;
      const [nx, ny] = this.spots.nitro;
      const holds = Math.hypot(e.clientX - nx, e.clientY - ny) * 0.86 <= Math.hypot(e.clientX - dx, e.clientY - dy) ? 'nitro' : 'drift';
      touch.holds = holds;
    } else if (this.mode === 'buttons') {
      touch.holds = e.clientX < (this.spots.left[0] + this.spots.right[0]) / 2 ? 'left' : 'right';
    } else touch.holds = this.mode === 'tilt' ? 'drift' : 'drag';
    this.read();
  }

  clear() { this.touches.clear(); this.keys.clear(); this.read(); }

  read() {
    let steer = 0;
    let brake = false;
    let nitro = false;
    for (const touch of this.touches.values()) {
      if (touch.holds === 'left') steer -= 1;
      else if (touch.holds === 'right') steer += 1;
      else if (touch.holds === 'drag') steer += clamp((touch.x - touch.from) / DRAG, -1, 1);
      else if (touch.holds === 'drift') brake = true;
      else if (touch.holds === 'nitro') nitro = true;
    }
    const { keys, now } = this;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) steer -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) steer += 1;
    if (keys.has('ArrowDown') || keys.has('KeyS') || keys.has('ShiftLeft') || keys.has('ShiftRight')) brake = true;
    if (keys.has('Space') || keys.has('ArrowUp') || keys.has('KeyW')) nitro = true;
    now.steer = clamp(steer + this.tilt, -1, 1);
    now.brake = brake;
    now.nitro = nitro;
    this.show();
  }

  show() {
    const { steer, brake, nitro } = this.now;
    const { left, right, drift, nitro: burst, knob } = this.parts;
    const key = `${steer < 0}${steer > 0}${brake}${nitro}`;
    if (key !== this.shown) {
      this.shown = key;
      left.classList.toggle('on', steer < 0);
      right.classList.toggle('on', steer > 0);
      drift.classList.toggle('on', brake);
      burst.classList.toggle('on', nitro);
    }
    if (this.mode === 'drag') knob.style.transform = `translateX(${steer * 62}px)`;
  }
}
