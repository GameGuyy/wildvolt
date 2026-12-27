// The cards that every game has: settings, moving progress, pause, and the phone test. A section extends this with
// its own menu, where the person chooses what to play, and with its own card for the end.

import { closeCard, copyText, h, openCard } from './cards.js';

export class Menus {
  /**
   * `app`: progress, store, sound, and what each choice does (save, settingsChanged, resume, again, toMenu, testPhone,
   * line, takeLine). `home` is what the game calls its menu.
   */
  constructor(app, home) {
    this.app = app;
    this.home = home;
  }

  /** For a section: writes the menu again. `this.words` is what matters until the next game. */
  write() {}

  /** For a section: its own rows for the settings card. */
  ownSettings() { return []; }

  /** Says something that matters until the next game, in the menu and in open settings. */
  say(words) {
    this.words = words;
    this.write();
    if (this.note?.isConnected) this.note.textContent = words;
  }

  unkept() { return this.app.store.state === 'blocked' ? "Progress won't be kept in this browser." : ''; }

  settings() {
    const { app } = this;
    const { settings } = app.progress;
    const close = () => { app.sound.play('back'); closeCard(); this.write(); };
    const toggle = (key, text) => {
      const button = h('button', { class: 'switch', type: 'button', role: 'switch', 'aria-label': text, 'aria-checked': String(settings[key]), onclick: () => {
        settings[key] = !settings[key];
        button.setAttribute('aria-checked', String(settings[key]));
        app.settingsChanged();
        app.sound.play('click');
      } });
      return h('div', { class: 'row' }, text, button);
    };
    this.note = h('p', { class: 'note', role: 'status', textContent: this.unkept() });
    openCard([
      h('h2', { textContent: 'Settings' }),
      h('div', { class: 'rows' }, toggle('sound', 'Sound'), toggle('music', 'Music'), toggle('vibration', 'Vibration'), toggle('calm', 'Less movement')),
      ...this.ownSettings(),
      this.note,
      h('div', { class: 'do' },
        h('button', { type: 'button', textContent: 'Move progress', onclick: () => this.moveProgress() }),
        h('button', { type: 'button', textContent: 'Test my phone', onclick: () => { closeCard(); app.testPhone(); } })),
      h('div', { class: 'do' }, h('button', { type: 'button', class: 'main', textContent: 'Done', onclick: close })),
    ], { back: close, label: 'Settings', wide: true });
  }

  /** A row of the settings card where one of several is chosen. `names` is { value: what the person reads }. */
  choice(key, text, names) {
    const { app } = this;
    const { settings } = app.progress;
    const pick = h('div', { class: 'pick', role: 'radiogroup', 'aria-label': text }, ...Object.entries(names).map(([value, name]) => h('button', {
      type: 'button', role: 'radio', 'data-way': value, 'aria-checked': String(settings[key] === value), textContent: name, onclick: (e) => {
        settings[key] = value;
        for (const b of pick.children) b.setAttribute('aria-checked', String(b === e.currentTarget));
        app.settingsChanged();
        app.sound.play('click');
      } })));
    return { row: h('div', { class: 'row' }, text, pick), pick };
  }

  moveProgress() {
    const { app } = this;
    const note = h('p', { class: 'note', role: 'status', textContent: 'Copy this line, and paste it into the game on another phone.' });
    const mine = h('textarea', { class: 'line', readOnly: true, value: app.line(), 'aria-label': 'Your progress' });
    const theirs = h('textarea', { class: 'line', placeholder: 'Paste a line here', 'aria-label': 'Paste a line here', autocomplete: 'off', spellcheck: false });
    const back = () => { app.sound.play('back'); this.settings(); };
    openCard([
      h('h2', { textContent: 'Move progress' }), note, mine,
      h('div', { class: 'do' }, h('button', { type: 'button', textContent: 'Copy', onclick: async () => {
        note.textContent = (await copyText(mine.value, mine)) ? 'Copied.' : 'Hold the line and choose Copy.';
      } })),
      h('p', {}), theirs,
      h('div', { class: 'do' },
        h('button', { type: 'button', textContent: 'Use this line', onclick: () => {
          if (!app.takeLine(theirs.value)) { note.textContent = "That line isn't right. Copy all of it and try again."; app.sound.play('down'); return; }
          mine.value = app.line();
          theirs.value = '';
          note.textContent = 'Progress moved to this phone. Better results that were here stay.';
          app.sound.play('star');
          this.write();
        } }),
        h('button', { type: 'button', class: 'main', textContent: 'Back', onclick: back })),
    ], { back, label: 'Move progress' });
  }

  pause() {
    const { app } = this;
    openCard([
      h('h2', { textContent: 'Paused' }),
      h('div', { class: 'do' }, h('button', { type: 'button', class: 'main', textContent: 'Go on', onclick: () => app.resume() })),
      h('div', { class: 'do' },
        h('button', { type: 'button', textContent: 'Start again', onclick: () => { app.sound.play('go2'); app.again(); } }),
        h('button', { type: 'button', textContent: this.home, onclick: () => { app.sound.play('back'); app.toMenu(); } })),
    ], { back: () => app.resume(), label: 'Paused' });
  }

  stopped() {
    const { app } = this;
    const leave = () => { app.sound.play('back'); app.toMenu(); };
    openCard([
      h('h2', { textContent: 'Test stopped' }),
      h('p', { class: 'note', textContent: 'Leave the game open and untouched until the result comes.' }),
      h('div', { class: 'do' },
        h('button', { type: 'button', textContent: 'Test again', onclick: () => { closeCard(); app.testPhone(); } }),
        h('button', { type: 'button', class: 'main', textContent: this.home, onclick: leave })),
    ], { back: leave, label: 'Test stopped' });
  }

  tested(good, line) {
    const { app } = this;
    const field = h('textarea', { class: 'line', readOnly: true, value: line, 'aria-label': 'Result' });
    const copy = h('button', { type: 'button', textContent: 'Copy', onclick: async () => { copy.textContent = (await copyText(line, field)) ? 'Copied' : 'Hold the line to copy'; } });
    openCard([
      h('h2', { textContent: good ? 'Your phone runs this well' : 'Your phone had some trouble' }),
      h('p', { class: 'note', textContent: 'Send this line back to the chat:' }), field,
      h('div', { class: 'do' }, copy, h('button', { type: 'button', class: 'main', textContent: 'Close', onclick: () => app.toMenu() })),
    ], { back: () => app.toMenu(), label: 'Phone test' });
  }
}
