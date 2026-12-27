// Words over the game while it is played. The section's screens.html holds #say, #big and #hint for them.

import { countDown, FLASH, flash, stay } from './motion.js';

export class Callouts {
  /** `motion` is how words come and go: that of the game's style, or none. */
  constructor(motion) {
    this.motion = motion;
    this.words = Object.fromEntries(['say', 'big', 'hint'].map((id) => [id, document.getElementById(id)]));
    this.clear();
  }

  /** Before a game: nothing is written yet, and no word from the last one is left. */
  clear() {
    this.was = {};
    this.said = 0;
    this.over = false;
    for (const name of Object.keys(this.words)) this.still(name);
  }

  /** Takes a word away at once. */
  still(name) { this.words[name]?.getAnimations?.().forEach((a) => a.cancel()); }

  /** Writes a word into its element. A section may set it on a plate. */
  put(el, text, colour) {
    el.textContent = text;
    if (colour) el.style.setProperty('--said', colour);
  }

  /** Writes a value only when it is not the one that stands there: the page is slow to change. */
  set(key, value, write) {
    if (this.was[key] === value) return;
    this.was[key] = value;
    write(value);
  }

  /** A short word about what just happened. A weaker one never covers a stronger one. */
  say(text, colour = '#fff', weight = 1) {
    const time = performance.now();
    if (this.over) return;
    if (weight < this.weight && time < this.said) return;
    this.weight = weight;
    this.said = time + 900;
    const { say } = this.words;
    this.still('say');
    this.put(say, text, colour);
    flash(say, this.motion);
    this.apart();
  }

  /** The help is not read while a word flashes up over it, and lies in its way. */
  apart() {
    const { hint } = this.words;
    hint.style.visibility = 'hidden';
    clearTimeout(this.together);
    this.together = setTimeout(() => { hint.style.visibility = ''; }, FLASH);
  }

  /** One big word in the middle, such as a number that counts down. */
  count(text) {
    const { big } = this.words;
    this.put(big, text);
    countDown(big, this.motion);
  }

  /** The big word that ends a game. From now on no other word lies on it. */
  last(text) {
    this.over = true;
    this.still('say');
    this.still('hint');
    this.count(text);
  }

  /** A line of help that stays for `ms`, or with Infinity until `still('hint')`. */
  hint(text, ms = 4200) {
    const { hint } = this.words;
    hint.textContent = text;
    stay(hint, ms);
  }
}
