// The garage, where a car and a race are chosen, and the settings.

import { closeCard, copyText, h, openCard, starRow, writeStars } from '../../../core/page/cards.js';
import { clockText, drawOutline, placeText } from './hud.js';
import { STEERING, allStars, bestOf, fromLine, starsOf, toLine } from './save.js';

const $ = (id) => document.getElementById(id);
const WEATHER = { clear: '', rain: ', rain', dust: ', dust', snow: ', snow' };
const TIME = { day: 'Day', dusk: 'Dusk', night: 'Night' };

export class Menu {
  /** `app` has game, progress, sound, and what each choice does. */
  constructor(app) {
    this.app = app;
    this.car = app.progress.car;
    this.race = 0;
    const wrap = (n, all) => ((n % all) + all) % all;
    const tap = (id, sound, act) => $(id).addEventListener('click', () => { app.sound.play(sound); act(); });
    tap('carBack', 'pick', () => this.chooseCar(wrap(this.car - 1, app.game.cars.length)));
    tap('carNext', 'pick', () => this.chooseCar(wrap(this.car + 1, app.game.cars.length)));
    tap('raceBack', 'pick', () => this.chooseRace(wrap(this.race - 1, app.game.races.length)));
    tap('raceNext', 'pick', () => this.chooseRace(wrap(this.race + 1, app.game.races.length)));
    tap('openSettings', 'click', () => this.settings());
    tap('go', 'go2', () => { if (!this.locked()) app.startRace(this.race, this.car); });
    addEventListener('keydown', (e) => {
      if ($('menu').hidden || !$('cards').hidden || e.repeat) return;
      const id = { ArrowLeft: 'carBack', ArrowRight: 'carNext', ArrowUp: 'raceBack', ArrowDown: 'raceNext' }[e.key];
      if (id) { e.preventDefault(); $(id).click(); }
    });
  }

  /** How many more stars the chosen car needs. */
  locked(car = this.car) { return Math.max(0, this.app.game.cars[car].stars - allStars(this.app.progress, this.app.game)); }

  /** Says something that matters until the next race, in the garage and in open settings. */
  say(words) {
    this.words = words;
    this.write();
    if (this.note?.isConnected) {
      this.note.textContent = words;
      for (const b of this.pick.children) b.setAttribute('aria-checked', String(b.dataset.way === this.app.progress.settings.steering));
    }
  }

  show() { $('menu').hidden = false; this.write(); }
  hide() { $('menu').hidden = true; this.words = ''; }

  chooseCar(index) {
    this.car = index;
    if (!this.locked()) { this.app.progress.car = index; this.app.save(); }
    this.write();
    this.app.showCar(index);
  }

  chooseRace(index) {
    this.race = index;
    this.write();
    this.app.showRace(index);
  }

  /** The first race without all its stars. */
  suggest() {
    const { game, progress } = this.app;
    const open = game.races.findIndex((race) => starsOf(progress, race) === 0);
    const more = game.races.findIndex((race) => starsOf(progress, race) < 3);
    return open >= 0 ? open : Math.max(0, more);
  }

  write() {
    const { game, progress } = this.app;
    const car = game.cars[this.car];
    const race = game.races[this.race];
    $('name').textContent = game.title;
    $('notice').textContent = this.words || this.unkept();
    $('notice').hidden = !$('notice').textContent;
    $('total').replaceChildren(h('b', { textContent: `★ ${allStars(progress, game)}` }), ` / ${game.races.length * 3}`);
    $('carName').textContent = car.name;
    const need = this.locked();
    $('carNote').textContent = need ? `Win ${need} more star${need > 1 ? 's' : ''} to drive it` : `Car ${this.car + 1} of ${game.cars.length}`;
    $('carNote').classList.toggle('locked', need > 0);
    const speeds = game.cars.map((c) => c.speed);
    const [slow, fast] = [Math.min(...speeds, 250), Math.max(...speeds, 360)];
    const bars = document.querySelectorAll('#bars i');
    [0.3 + 0.7 * ((car.speed - slow) / (fast - slow)), 0.15 + 0.85 * car.grip, 0.15 + 0.85 * car.nitro].forEach((v, i) => {
      bars[i].style.transform = `scaleX(${Math.max(0.06, Math.min(1, v))})`;
    });
    $('raceName').textContent = race.name;
    const track = game.tracks.find((t) => t.name === race.track);
    const look = game.looks[track.look];
    $('raceNote').textContent = `${race.track} · ${track.loop && race.laps > 1 ? `${race.laps} laps` : track.loop ? '1 lap' : 'sprint'} · ${TIME[look.time] ?? ''}${WEATHER[look.weather] ?? ''}`;
    writeStars($('raceStars'), starsOf(progress, race), 3);
    const best = bestOf(progress, race);
    $('raceBest').textContent = best ? `Best ${clockText(best)}` : `${race.rivals} rivals`;
    $('go').disabled = need > 0;
    $('go').textContent = need ? 'Car is locked' : 'Race';
  }

  unkept() { return this.app.store.state === 'blocked' ? "Progress won't be kept in this browser." : ''; }

  outline(track) { drawOutline($('shape'), track, { wide: 4 }); }

  // ---- Settings ----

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
    const names = { buttons: 'Buttons', drag: 'Drag', tilt: 'Tilt' };
    const pick = h('div', { class: 'pick', role: 'radiogroup', 'aria-label': 'Steering' }, ...STEERING.map((way) => h('button', {
      type: 'button', role: 'radio', 'data-way': way, 'aria-checked': String(settings.steering === way), textContent: names[way], onclick: (e) => {
        settings.steering = way;
        for (const b of pick.children) b.setAttribute('aria-checked', String(b === e.currentTarget));
        app.settingsChanged();
        app.sound.play('click');
      } })));
    this.pick = pick;
    this.note = h('p', { class: 'note', role: 'status', textContent: this.unkept() });
    openCard([
      h('h2', { textContent: 'Settings' }),
      h('div', { class: 'rows' }, toggle('sound', 'Sound'), toggle('music', 'Music'), toggle('vibration', 'Vibration'), toggle('calm', 'Less movement')),
      h('div', { class: 'row' }, 'Steering', pick),
      this.note,
      h('div', { class: 'do' },
        h('button', { type: 'button', textContent: 'Move progress', onclick: () => this.moveProgress() }),
        h('button', { type: 'button', textContent: 'Test my phone', onclick: () => { closeCard(); app.testPhone(); } })),
      h('div', { class: 'do' }, h('button', { type: 'button', class: 'main', textContent: 'Done', onclick: close })),
    ], { back: close, label: 'Settings', wide: true });
  }

  moveProgress() {
    const { app } = this;
    const note = h('p', { class: 'note', role: 'status', textContent: 'Copy this line, and paste it into the game on another phone.' });
    const mine = h('textarea', { class: 'line', readOnly: true, value: toLine(app.progress, app.gameId), 'aria-label': 'Your progress' });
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
          const found = fromLine(theirs.value, app.gameId, app.game);
          if (!found) { note.textContent = "That line isn't right. Copy all of it and try again."; app.sound.play('down'); return; }
          app.takeProgress(found);
          this.car = found.car;
          mine.value = toLine(app.progress, app.gameId);
          theirs.value = '';
          note.textContent = 'Progress moved to this phone. Better results that were here stay.';
          app.sound.play('star');
          this.write();
        } }),
        h('button', { type: 'button', class: 'main', textContent: 'Back', onclick: back })),
    ], { back, label: 'Move progress' });
  }

  // ---- After a race ----

  finish({ place, seconds, stars, better, unlocked, race, hasNext }) {
    const { app } = this;
    openCard([
      h('div', { class: 'end' },
        h('div', { class: 'spot', textContent: placeText(place) }),
        starRow(stars),
        h('p', { class: 'times' }, `${race.name}  ${clockText(seconds)}`),
        better.faster && h('p', { class: 'news', textContent: 'New best time!' }),
        ...unlocked.map((car) => h('p', { class: 'news', textContent: `New car: ${car.name}` })),
        stars === 0 && h('p', { class: 'note', textContent: 'Finish in the first three to win stars.' })),
      h('div', { class: 'do' },
        h('button', { type: 'button', textContent: 'Garage', onclick: () => { app.sound.play('back'); app.toMenu(); } }),
        h('button', { type: 'button', textContent: 'Again', onclick: () => { app.sound.play('go2'); app.again(); } })),
      h('div', { class: 'do' }, h('button', { type: 'button', class: 'main', textContent: hasNext ? 'Next race' : 'First race', onclick: () => { app.sound.play('go2'); app.nextRace(); } })),
    ], { side: true, label: `You came ${placeText(place)}` });
    for (let i = 0; i < stars; i++) setTimeout(() => app.sound.play('star', 0.8, 1 + i * 0.12), 380 + i * 280);
  }

  pause() {
    const { app } = this;
    openCard([
      h('h2', { textContent: 'Paused' }),
      h('div', { class: 'do' }, h('button', { type: 'button', class: 'main', textContent: 'Go on', onclick: () => app.resume() })),
      h('div', { class: 'do' },
        h('button', { type: 'button', textContent: 'Start again', onclick: () => { app.sound.play('go2'); app.again(); } }),
        h('button', { type: 'button', textContent: 'Garage', onclick: () => { app.sound.play('back'); app.toMenu(); } })),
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
        h('button', { type: 'button', class: 'main', textContent: 'Garage', onclick: leave })),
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
