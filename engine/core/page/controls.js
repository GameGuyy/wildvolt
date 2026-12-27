// Fingers, keys and tilting. A section extends this and says in `read` what they mean in its game.

import { clamp } from './gl.js';

const DEGREES = 180 / Math.PI;
const TILT = 24; // degrees that count as all the way
const STILL = 0.07; // the part of it that counts as held straight
const SILENT = 1000; // ms without a reading: this phone cannot feel tilting

export class Controls {
  /** `areas` are the parts of the screen that feel fingers, by name. A finger stays with its area wherever it slides. */
  constructor(areas) {
    /** The fingers that are down, by number: { area, from: [x, y], at: [x, y], since }, in px and ms. */
    this.touches = new Map();
    this.keys = new Set(); // the keys that are down, as KeyboardEvent.code names them
    this.tilt = 0; // from -1, all to the left, to 1
    this.tilting = false;
    for (const [area, el] of Object.entries(areas)) {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { el.setPointerCapture(e.pointerId); } catch { /* a pointer made by a script */ }
        const touch = { area, from: [e.clientX, e.clientY], at: [e.clientX, e.clientY], since: e.timeStamp };
        this.touches.set(e.pointerId, touch);
        this.down(touch);
        this.read();
      });
      el.addEventListener('pointermove', (e) => {
        const touch = this.touches.get(e.pointerId);
        if (!touch) return;
        const [x, y] = touch.at;
        touch.at[0] = e.clientX; touch.at[1] = e.clientY;
        this.move(touch, e.clientX - x, e.clientY - y);
        this.read();
      });
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        el.addEventListener(end, (e) => {
          const touch = this.touches.get(e.pointerId);
          if (!touch) return;
          this.touches.delete(e.pointerId);
          if (end === 'pointerup') this.up(touch, e.timeStamp - touch.since);
          this.read();
        });
      }
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    addEventListener('keydown', (e) => { if (!e.repeat) { this.keys.add(e.code); this.read(); } });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); this.read(); });
    addEventListener('blur', () => this.clear());
    // A finger that is down began at a place of the old layout.
    const { orientation } = screen;
    (orientation ?? window).addEventListener(orientation ? 'change' : 'orientationchange', () => { this.touches.clear(); this.read(); });
    this.onTilt = (e) => {
      if (typeof e.beta !== 'number' || typeof e.gamma !== 'number') return;
      this.felt = true;
      // How far the right side of the picture leans down. The angles as reported jump where the phone passes upright.
      const turned = screen.orientation?.angle ?? window.orientation ?? 0;
      const [beta, gamma] = [e.beta / DEGREES, e.gamma / DEGREES];
      const down = Math.asin(turned % 180 ? Math.sin(beta) : Math.cos(beta) * Math.sin(gamma)) * DEGREES;
      const part = clamp((turned === 0 || turned === 90 ? down : -down) / TILT, -1, 1);
      this.tilt = Math.abs(part) < STILL ? 0 : part;
      this.read();
    };
  }

  // ---- For the section ----

  /** A finger came down, slid by some px, or was lifted after some ms. One that the phone took away is not lifted. */
  down() {}
  move() {}
  up() {}

  /** Something changed: look at `touches`, `keys` and `tilt`. */
  read() {}

  /** The phone gives no readings, so that tilting would do nothing. */
  onNoTilt() {}

  // ---- For the page ----

  /** Lets go of everything, as on pause. */
  clear() { this.touches.clear(); this.keys.clear(); this.read(); }

  /** Turns tilting on or off. Some phones ask the person first, and only when this is called from a touch. */
  feelTilt(on) {
    removeEventListener('deviceorientation', this.onTilt);
    clearTimeout(this.waiting);
    this.tilt = 0;
    this.tilting = on;
    if (!on) { this.read(); return; }
    addEventListener('deviceorientation', this.onTilt);
    this.felt = false;
    // Where it has to be allowed, the wait starts after the answer.
    Promise.resolve(window.DeviceOrientationEvent?.requestPermission?.()).catch(() => {}).then(() => { if (this.tilting) this.wait(); });
  }

  /** Without a reading for a while, `onNoTilt` is told. */
  wait() {
    clearTimeout(this.waiting);
    this.waiting = setTimeout(() => {
      if (this.felt || !this.tilting) return;
      if (document.hidden) this.wait();
      else this.onNoTilt();
    }, SILENT);
  }
}
