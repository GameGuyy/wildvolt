// Words over the game while it is played. The section's screens.html holds #say, #big and #hint for them.

import { countDown, flash, stay } from './motion.js';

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
    for (const el of Object.values(this.words)) el?.getAnimations?.().forEach((a) => a.cancel());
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
    if (weight < this.weight && time < this.said) return;
    this.weight = weight;
    this.said = time + 900;
    const { say } = this.words;
    say.textContent = text;
    say.style.setProperty('--said', colour);
    flash(say, this.motion);
  }

  /** One big word in the middle, such as a number that counts down. */
  count(text) {
    const { big } = this.words;
    big.textContent = text;
    countDown(big, this.motion);
  }

  /** A line of help that stays for `ms`. */
  hint(text, ms = 4200) {
    const { hint } = this.words;
    hint.textContent = text;
    stay(hint, ms);
  }
}
