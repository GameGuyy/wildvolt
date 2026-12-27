// The cards that every game has: settings, moving progress, pause, and the phone test. A section extends this with
// its own menu, where the person chooses what to play, and with its own card for the end.

import { moveCard, testedCard, testStoppedCard } from '../ui/cards.mjs';
import { pauseScreen, settingsScreen } from '../ui/parts.mjs';
import { copyText } from './cards.js';

const $ = (id) => document.getElementById(id);

export class Menus {
  /**
   * `app`: progress, store, sound, screens, cards, and what each choice does (save, settingsChanged, resume, again,
   * toMenu, testPhone, line, takeLine). `home` is what the game calls its menu.
   */
  constructor(app, home) {
    this.app = app;
    this.texts = app.game.words;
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

  unkept() { return this.app.store.state === 'blocked' ? this.texts.not_kept : ''; }

  settings() {
    const { app, texts } = this;
    const { settings } = app.progress;
    this.words = '';
    const close = () => { app.sound.play('back'); app.cards.close(); this.write(); };
    const changed = () => { app.settingsChanged(); app.sound.play('click'); app.cards.again(); };
    const switches = { sound: texts.sound, music: texts.music, vibration: texts.vibration, calm: texts.less_movement };
    app.cards.open((about) => settingsScreen(about, { unkept: this.words || this.unkept(), rows: [
      ...Object.entries(switches).map(([key, text]) => ({ key, text, on: settings[key] })),
      ...this.ownSettings().map((row) => ({ ...row, value: settings[row.key] })),
    ] }), { name: 'settings', label: texts.settings, back: close, press: {
      close, move: () => this.moveProgress(), test: () => { app.cards.close(); app.testPhone(); },
      turn: (key) => { settings[key] = !settings[key]; changed(); },
      choose: (key, value) => { settings[key] = value; changed(); },
    } });
  }

  moveProgress() {
    const { app, texts } = this;
    let told = texts.move_how;
    let line = app.line();
    const tell = (text) => { told = text; app.cards.again(); };
    const back = () => { app.sound.play('back'); this.settings(); };
    app.cards.open((about) => moveCard(about, { told, line }), { label: texts.move_progress, back, press: {
      back,
      copy: async () => tell((await copyText(line, $('mine'))) ? texts.copied : texts.copy_by_hand),
      use: () => {
        if (!app.takeLine($('theirs').value)) { app.sound.play('down'); tell(texts.wrong_line); return; }
        line = app.line();
        $('theirs').value = '';
        app.sound.play('star');
        this.write();
        tell(texts.moved);
      },
    } });
  }

  pause() {
    const { app } = this;
    app.cards.open((about) => pauseScreen(about, { home: this.home }), { name: 'pause', label: this.texts.paused, back: () => app.resume(), press: {
      resume: () => app.resume(),
      again: () => { app.sound.play('go2'); app.again(); },
      home: () => { app.sound.play('back'); app.toMenu(); },
    } });
  }

  stopped() {
    const { app } = this;
    const leave = () => { app.sound.play('back'); app.toMenu(); };
    app.cards.open((about) => testStoppedCard(about, { home: this.home }), { label: this.texts.test_stopped, back: leave, press: { leave, test: () => { app.cards.close(); app.testPhone(); } } });
  }

  tested(good, line) {
    const { app, texts } = this;
    let told;
    app.cards.open((about) => testedCard(about, { good, line, told }), { label: texts.result, back: () => app.toMenu(), press: {
      leave: () => app.toMenu(),
      copy: async () => { told = (await copyText(line, $('result'))) ? texts.copied : texts.copy_by_hand; app.cards.again(); },
    } });
  }
}
