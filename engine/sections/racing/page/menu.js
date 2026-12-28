// The garage, where a car and a race are chosen, and the screen after a race.

import { Menus } from '../../../core/page/menus.js';
import { written } from '../../../core/ui/texts.mjs';
import { BUILD, isPlaced } from '../ui/finish.mjs';
import { finishScreen, menuFacts, menuScreen, placeText, resultText } from '../ui/screens.mjs';
import { allStars, bestOf, starsOf } from './save.js';

const $ = (id) => document.getElementById(id);

export class Menu extends Menus {
  /** `app` also has game, showCar, showRace, startRace and nextRace. */
  constructor(app) {
    super(app, app.game.words.garage);
    this.car = app.progress.car;
    this.race = 0;
    this.round = 1; // the second one is only in games with rewards
    this.track = null;
    const wrap = (n, all) => ((n % all) + all) % all;
    const turn = (key, by) => () => {
      app.sound.play('pick');
      if (key === 'car') this.chooseCar(wrap(this.car + by, app.game.cars.length));
      else this.chooseRace(...(app.rewards?.turn(this.race, this.round, by) ?? [wrap(this.race + by, app.game.races.length)]));
    };
    this.press = {
      carBack: turn('car', -1), carNext: turn('car', 1), raceBack: turn('race', -1), raceNext: turn('race', 1),
      openSettings: () => { app.sound.play('click'); this.settings(); },
      go: () => { app.sound.play('go2'); if (!this.locked()) app.startRace(this.race, this.car, this.round); },
      ...app.rewards?.press,
    };
    addEventListener('keydown', (e) => {
      if ($('menu').hidden || app.cards.isOpen || e.repeat) return;
      const id = { ArrowLeft: 'carBack', ArrowRight: 'carNext', ArrowUp: 'raceBack', ArrowDown: 'raceNext' }[e.key];
      if (id) { e.preventDefault(); this.press[id](); }
    });
  }

  /** How many more stars the chosen car needs. */
  locked(car = this.car) { return Math.max(0, this.app.game.cars[car].stars - allStars(this.app.progress, this.app.game)); }

  tunes() {
    const { texts } = this;
    return { keys: ['size', 'see', 'left', 'steer', 'turn', 'distance', 'shake', 'accent'], steers: { buttons: texts.by_buttons, drag: texts.by_drag, tilt: texts.by_tilt } };
  }

  tuning(on) { this.app.tuning(on); }
  turned(key) { if (key === 'shake') this.app.jolt(); }

  show() { $('menu').hidden = false; this.write(false); }
  hide() { $('menu').hidden = true; this.words = ''; this.app.rewards?.quiet(); }

  chooseCar(index) {
    this.car = index;
    if (!this.locked()) { this.app.progress.car = index; this.app.save(); }
    this.write();
    this.app.showCar(index);
  }

  chooseRace(index, round = 1) {
    this.race = index;
    this.round = round;
    this.write();
    this.app.showRace(index);
  }

  /** The first race without all its stars. */
  suggest() {
    const { game, progress, rewards } = this.app;
    if (rewards) { const { index, round } = rewards.next(); this.round = round; return index; }
    const open = game.races.findIndex((race) => starsOf(progress, race) === 0);
    const more = game.races.findIndex((race) => starsOf(progress, race) < 3);
    return open >= 0 ? open : Math.max(0, more);
  }

  /** `quiet`: it is seen already, so nothing comes in. */
  write(quiet = true) {
    const { game, progress, screens, rewards } = this.app;
    if ($('menu').hidden) return;
    const race = game.races[this.race];
    const facts = {
      ...menuFacts(game, this.car, this.race, { stars: allStars(progress, game), won: starsOf(progress, race, this.round), best: bestOf(progress, race, this.round) }), ...rewards?.facts(this),
      track: this.track?.name === race.track ? this.track.road : null, notice: this.words || this.unkept(),
    };
    screens.draw('menu', (about) => menuScreen(about, facts, game.screens?.menu.places), { press: this.press, quiet });
  }

  /** The built track of the chosen race, for its outline. */
  outline(name, road) { this.track = { name, road }; this.write(); }

  // ---- After a race ----

  /** `result` is that of the referee. */
  finish(result, { better, unlocked, race, hasNext, podium, pay }) {
    const { app, texts } = this;
    const { place, value, stars } = result;
    const came = resultText(texts, race, value);
    let label = written(texts.came, { place: placeText(texts, place) });
    /*! [rule:unranked */
    if (!isPlaced(result)) label = race.name;
    /*! ]rule:unranked */
    const news = [...(better ? [came.news] : []), ...unlocked.map((car) => written(texts.new_car, { car: car.name }))];
    const press = {
      home: () => { app.sound.play('back'); app.toMenu(); },
      again: () => { app.sound.play('go2'); app.again(); },
      next: () => { app.sound.play('go2'); app.nextRace(); },
    };
    app.cards.open((about) => finishScreen(about, { ...result, result: came, race: race.name, news, hasNext, podium, pay }, app.game.screens.finish.places),
      { name: 'finish', label, press: app.rewards?.settled({ ...press, ...app.rewards.press }) ?? press });
    if (pay) app.rewards.count();
    for (let i = 0; i < stars; i++) setTimeout(() => app.sound.play('star', 0.8, 1 + i * 0.12), (BUILD.star + i * BUILD.each) * 1000 + 60);
  }
}
