// The cards that every game has: settings, moving progress, pause, and the phone test. A section extends this with
// its own menu, where the person chooses what to play, and with its own card for the end.

import { button, cardScreen, field, note, pair, pauseScreen, settingsScreen } from '../ui/parts.mjs';
import { copyText } from './cards.js';

const $ = (id) => document.getElementById(id);

export class Menus {
  /**
   * `app`: progress, store, sound, screens, cards, and what each choice does (save, settingsChanged, resume, again,
   * toMenu, testPhone, line, takeLine). `home` is what the game calls its menu.
   */
  constructor(app, home) {
    this.app = app;
    this.home = home;
  }

  /** For a section: writes the menu again. `this.words` is what matters until the next game. */
  write() {}

  /** For a section: its own rows for the settings card, where one of several is chosen: { key, text, names }. */
  ownSettings() { return []; }

  /** Says something that matters until the next game, in the menu and in open settings. */
  say(words) {
    this.words = words;
    this.write();
    this.app.cards.again();
  }

  unkept() { return this.app.store.state === 'blocked' ? "Progress won't be kept in this browser." : ''; }

  settings() {
    const { app } = this;
    const { settings } = app.progress;
    this.words = '';
    const close = () => { app.sound.play('back'); app.cards.close(); this.write(); };
    const changed = () => { app.settingsChanged(); app.sound.play('click'); app.cards.again(); };
    const switches = { sound: 'Sound', music: 'Music', vibration: 'Vibration', calm: 'Less movement' };
    app.cards.open((about) => settingsScreen(about, { unkept: this.words || this.unkept(), rows: [
      ...Object.entries(switches).map(([key, text]) => ({ key, text, on: settings[key] })),
      ...this.ownSettings().map((row) => ({ ...row, value: settings[row.key] })),
    ] }), { name: 'settings', label: 'Settings', back: close, press: {
      close, move: () => this.moveProgress(), test: () => { app.cards.close(); app.testPhone(); },
      turn: (key) => { settings[key] = !settings[key]; changed(); },
      choose: (key, value) => { settings[key] = value; changed(); },
    } });
  }

  moveProgress() {
    const { app } = this;
    let words = 'Copy this line, and paste it into the game on another phone.';
    let mine = app.line();
    const tell = (text) => { words = text; app.cards.again(); };
    const back = () => { app.sound.play('back'); this.settings(); };
    app.cards.open((about) => cardScreen(about, { head: 'Move progress', wide: true, body: [
      note(words, { lines: 2 }), field({ id: 'mine', value: mine, fixed: true, attr: { 'aria-label': 'Your progress' } }), button('copy', 'Copy'),
      field({ id: 'theirs', value: '', empty: 'Paste a line here', attr: { 'aria-label': 'Paste a line here', autocomplete: 'off' } }),
    ], buttons: [pair(button('use', 'Use this line'), button('back', 'Back', { skin: 'main', h: 48 }))] }), { label: 'Move progress', back, press: {
      back,
      copy: async () => tell((await copyText(mine, $('mine'))) ? 'Copied.' : 'Hold the line and choose Copy.'),
      use: () => {
        if (!app.takeLine($('theirs').value)) { app.sound.play('down'); tell("That line isn't right. Copy all of it and try again."); return; }
        mine = app.line();
        $('theirs').value = '';
        app.sound.play('star');
        this.write();
        tell('Progress moved to this phone. Better results that were here stay.');
      },
    } });
  }

  pause() {
    const { app } = this;
    app.cards.open((about) => pauseScreen(about, { home: this.home }), { name: 'pause', label: 'Paused', back: () => app.resume(), press: {
      resume: () => app.resume(),
      again: () => { app.sound.play('go2'); app.again(); },
      home: () => { app.sound.play('back'); app.toMenu(); },
    } });
  }

  stopped() {
    const { app } = this;
    const leave = () => { app.sound.play('back'); app.toMenu(); };
    app.cards.open((about) => cardScreen(about, { head: 'Test stopped', body: [note('Leave the game open and untouched until the result comes.')],
      buttons: [pair(button('test', 'Test again'), button('leave', this.home, { skin: 'main', h: 48 }))] }),
    { label: 'Test stopped', back: leave, press: { leave, test: () => { app.cards.close(); app.testPhone(); } } });
  }

  tested(good, line) {
    const { app } = this;
    let copied = 'Copy';
    app.cards.open((about) => cardScreen(about, { head: good ? 'Your phone runs this well' : 'Your phone had some trouble', body: [
      note('Send this line back to the chat:'), field({ id: 'result', value: line, fixed: true, attr: { 'aria-label': 'Result' } }),
    ], buttons: [pair(button('copy', copied), button('leave', 'Close', { skin: 'main', h: 48 }))] }), { label: 'Phone test', back: () => app.toMenu(), press: {
      leave: () => app.toMenu(),
      copy: async () => { copied = (await copyText(line, $('result'))) ? 'Copied' : 'Hold the line to copy'; app.cards.again(); },
    } });
  }
}
