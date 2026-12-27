// The cards that every game has: settings, moving progress, pause, and the phone test. A section extends this with
// its own menu, where the person chooses what to play, and with its own card for the end.

import { moveCard, testedCard, testStoppedCard, tuneCard } from '../ui/cards.mjs';
import { pauseScreen, settingsScreen } from '../ui/parts.mjs';
import { choiceOf, turnTune } from '../ui/tune.mjs';
import { copyText } from './cards.js';

const $ = (id) => document.getElementById(id);

export class Menus {
  /**
   * `app`: progress, store, sound, screens, cards, and what each choice does (save, settingsChanged, resume, again,
   * toMenu, testPhone, line, takeLine). `takeLine` gives nothing for a wrong line; `lost` says what in a good one could not be
   * read. `home` is what the game calls its menu.
   */
  constructor(app, home) {
    this.app = app;
    this.texts = app.game.words;
    this.home = home;
  }

  /** For a section: writes the menu again. `this.words` is what matters until the next game. */
  write() {}

  /**
   * For a section: the rows of the Tune card that its game obeys, of size, see, left, steer, turn, distance, shake and accent;
   * and `steers`, { way: its name }, the usual one first.
   */
  tunes() { return { keys: ['distance', 'shake', 'accent'], steers: {} }; }

  /** For a section: the Tune card is open or not. What it changes should be seen behind it. */
  tuning() {}

  /** For a section: `key` of the Tune card was changed. */
  turned() {}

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
    app.cards.open((about) => settingsScreen(about, {
      unkept: this.words || this.unkept(), rows: Object.entries(switches).map(([key, text]) => ({ key, text, on: settings[key] })),
    }), { name: 'settings', label: texts.settings, back: close, press: {
      close, move: () => this.moveProgress(), test: () => { app.cards.close(); app.testPhone(); },
      turn: (key) => { settings[key] = !settings[key]; settings.chosen[key] = settings[key]; changed(); },
      tune: () => { app.sound.play('click'); this.tune(); },
    } });
  }

  /** The card that makes a game yours: what it changes counts at once, for the game behind it too. `from`: the card to go back to. */
  tune(from = () => this.settings()) {
    const { app, texts } = this;
    const { settings } = app.progress;
    const { keys, steers } = this.tunes();
    const ways = Object.keys(steers);
    const names = { size: texts.button_size, see: texts.button_see_through, left: texts.left_handed, steer: texts.steering, turn: texts.sensitivity, distance: texts.camera_distance, shake: texts.shaking, accent: texts.colour };
    const back = () => { app.sound.play('back'); this.tuning(false); from(); };
    const set = (tune, key) => { this.words = ''; settings.tune = tune; app.settingsChanged(); app.sound.play('click'); this.turned(key); app.cards.again(); };
    this.words = '';
    this.tuning(true);
    app.cards.open((about) => tuneCard(about, { notice: this.words, rows: keys.map((key) => {
      const one = choiceOf(key, app.game, settings, ways);
      return { key, text: names[key], ...one, name: key === 'steer' ? steers[ways[one.at]] : undefined };
    }) }), { name: 'tune', label: texts.tune, back, press: {
      close: back, normal: () => set({}),
      turn: (key, by) => set(turnTune(key, Number(by), app.game, settings, ways), key),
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
        const took = app.takeLine($('theirs').value);
        if (!took) { app.sound.play('down'); tell(texts.wrong_line); return; }
        line = app.line();
        $('theirs').value = '';
        app.sound.play('star');
        this.write();
        tell(took.lost ?? texts.moved);
      },
    } });
  }

  pause() {
    const { app } = this;
    app.cards.open((about) => pauseScreen(about, { home: this.home }), { name: 'pause', label: this.texts.paused, back: () => app.resume(), press: {
      resume: () => app.resume(),
      again: () => { app.sound.play('go2'); app.again(); },
      home: () => { app.sound.play('back'); app.toMenu(); },
      tune: () => { app.sound.play('click'); this.tune(() => this.pause()); },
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
