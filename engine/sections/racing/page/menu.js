// The garage, where a car and a race are chosen, and the card after a race.

import { h, openCard, starRow, writeStars } from '../../../core/page/cards.js';
import { Menus } from '../../../core/page/menus.js';
import { clockText, drawOutline, placeText } from './hud.js';
import { allStars, bestOf, starsOf } from './save.js';

const $ = (id) => document.getElementById(id);
const WEATHER = { clear: '', rain: ', rain', dust: ', dust', snow: ', snow' };
const TIME = { day: 'Day', dusk: 'Dusk', night: 'Night' };

export class Menu extends Menus {
  /** `app` also has game, showCar, showRace, startRace and nextRace. */
  constructor(app) {
    super(app, 'Garage');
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

  /** With a word from the game about steering, the choice in open settings changes too. */
  say(words) {
    super.say(words);
    if (!this.pick?.isConnected) return;
    for (const b of this.pick.children) b.setAttribute('aria-checked', String(b.dataset.way === this.app.progress.settings.steering));
  }

  ownSettings() {
    const { row, pick } = this.choice('steering', 'Steering', { buttons: 'Buttons', drag: 'Drag', tilt: 'Tilt' });
    this.pick = pick;
    return [row];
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

  outline(track) { drawOutline($('shape'), track, { wide: 4 }); }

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
}
