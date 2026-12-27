// Words over the game while it is played. The section's screens.html holds #say, #big and #hint for them.

export class Callouts {
  constructor() {
    this.words = Object.fromEntries(['say', 'big', 'hint'].map((id) => [id, document.getElementById(id)]));
    this.clear();
  }

  /** Before a game: nothing is written yet, and no word from the last one is left. */
  clear() {
    this.was = {};
    this.said = 0;
    for (const el of Object.values(this.words)) el.getAnimations?.().forEach((a) => a.cancel());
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
    say.animate([{ opacity: 0, transform: 'scale(1.7) skewX(-8deg)' }, { opacity: 1, transform: 'none', offset: 0.14 }, { opacity: 1, transform: 'none', offset: 0.75 }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 1250, easing: 'ease-out' });
  }

  /** One big word in the middle, such as a number that counts down. */
  count(text) {
    const { big } = this.words;
    big.textContent = text;
    big.animate([{ opacity: 0, transform: 'scale(2.1)' }, { opacity: 1, transform: 'scale(1)', offset: 0.22 }, { opacity: 1, transform: 'scale(.96)', offset: 0.7 }, { opacity: 0, transform: 'scale(.8)' }], { duration: 900, easing: 'ease-out' });
  }

  /** A line of help that stays for `ms`. */
  hint(text, ms = 4200) {
    const { hint } = this.words;
    hint.textContent = text;
    hint.animate([{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 1, offset: 0.92 }, { opacity: 0 }], { duration: ms });
  }
}
