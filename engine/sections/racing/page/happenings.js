// What is seen, heard and felt for each event of a race. An event that has no line here passes in silence.

import { cloud } from './racers.js';

const TRICKS = { flat: 'spin', roll: 'roll', flip: 'flip' };
const TIMES = ['', '', 'double', 'triple'];
const SMOKE = [0.72, 0.72, 0.74];

/** How loud something is that happens to this car: the player's own is all there, others grow silent with distance. */
const loudOf = (mine, view) => (mine ? 1 : Math.max(0, 1 - view.far / 60) * 0.6);

/**
 * By the kind of event: a function of the `Run`, the event, whether it is the player's, and the view of its car. What only
 * some races or vehicles tell stands between marks, `[rule:out` or `[move:jump`: see uses.mjs.
 */
export const HAPPEN = {
  count(run, { n }) { run.hud.count(String(n)); run.sound.play('count'); run.buzz(20); },
  go(run) { run.hud.count(run.game.words.go); run.sound.play('go'); run.buzz(60); run.shake(0.25); },
  nitro(run, { power }, mine) { if (mine) { run.sound.play('nitro', 0.8, power > 0.5 ? 1.15 : 1); run.buzz(25); run.shake(0.3); } },
  perfect(run, _, mine) { if (mine) { run.sound.play('perfect'); run.hud.say(run.game.words.perfect, '#ffd23f', 3); run.buzz([20, 30, 50]); run.shake(0.55); } },
  boost(run, _, mine) { if (mine) { run.sound.play('boost', 0.8); run.buzz(18); run.shake(0.25); } },
  jump(run, { power }, mine) { if (mine) { run.sound.play('jump', 0.8); if (power > 0.42) run.slowly(0.5); } },
  land(run, { power }, mine, view) {
    const loud = loudOf(mine, view);
    if (loud > 0.1) run.sound.play('land', loud);
    if (view.far < 80) cloud(run.stage.effects, view, 9, run.effectState.dust?.tone ?? SMOKE, 0.8);
    if (mine) { run.shake(0.45 + power * 0.35); run.buzz(45); }
  },
  trick(run, { n }, mine) {
    if (!mine) return;
    const text = `${[TIMES[Math.min(n, 3)], TRICKS[run.race.cars[0].trick] ?? 'trick'].filter(Boolean).map((key) => run.game.words[key]).join(' ')}!`;
    run.hud.say(text[0].toUpperCase() + text.slice(1), '#7dff8a', 2);
    run.sound.play('trick');
  },
  near(run, _, mine) { if (mine) { run.hud.say(run.game.words.near_miss, '#fff', 1); run.sound.play('near', 0.9, 1.1); } },
  hit(run, { power, other }, mine, view) {
    const loud = loudOf(mine, view);
    if (loud > 0.05) run.sound.play('hit', loud * (0.4 + power * 0.6), 0.9 + power * 0.2);
    if (view.far < 70) run.sparks(view, 1, 8, 0.8);
    if (mine || other === 0) { run.shake(0.25 + power * 0.45); run.buzz(30); }
  },
  wall(run, { power, n }, mine, view) {
    if (view.far < 70) run.sparks(view, n, 7, 0.5 + power);
    if (mine) { run.wallSide = n; run.sound.play('wall', 0.35 + power * 0.65); run.shake(0.15 + power * 0.5); run.buzz(20); }
  },
  crash(run, _, mine, view) {
    const loud = loudOf(mine, view);
    if (loud > 0.05) run.sound.play('crash', loud);
    if (view.far < 110) { cloud(run.stage.effects, view, 14, SMOKE, 1.2); run.sparks(view, 1, 14, 1.4); run.sparks(view, -1, 14, 1.4); }
    if (mine) { run.shake(1); run.buzz(140); run.slowly(0.35); run.hud.say(run.game.words.crash, '#ff6b5e', 3); }
  },
  back(run, _, mine, view) { view.flash = 1; if (mine) run.sound.play('up', 0.8); },
  knockout(run, _, mine) {
    if (mine) { run.hud.say(run.game.words.knockout, '#ff8a3d', 4); run.sound.play('knockout'); run.shake(0.7); run.buzz([40, 30, 80]); run.slowly(0.55); }
  },
  knocked(run, _, mine) { if (mine) { run.hud.say(run.game.words.knocked_out, '#ff6b5e', 4); run.sound.play('knockout', 0.8, 0.85); } },
  lap(run, _, mine) { if (mine) run.sound.play('lap'); },
  last_lap(run, _, mine) { if (mine) { run.last = true; run.hud.say(run.game.words.last_lap, '#ffd23f', 3); } },
  place(run, { power }, mine) { if (mine && run.race.time > 2) run.sound.play(power ? 'up' : 'down', 0.45); },
  '[rule:out': 0,
  /** One less in the race: everybody hears it, wherever that was. */
  out(run, _, mine) {
    if (mine) { run.hud.say(run.game.words.knocked_out, '#ff6b5e', 4); run.shake(0.7); run.buzz([60, 40, 120]); }
    run.sound.play('knockout', mine ? 1 : 0.4, 0.7);
  },
  life(run, _, mine) { if (mine) { run.hud.say('\u22121', '#ff6b5e', 3); run.sound.play('down', 0.8); run.shake(0.4); run.buzz(60); } },
  ']rule:out': 0,
  '[rule:score': 0,
  /** The word for the deed itself is the stronger one. */
  points(run, { n }, mine) { if (mine) { run.hud.say(`+${Math.round(n)}`, '#ffd23f', 0); run.sound.play('pick', 0.6, 1.2); run.buzz(12); } },
  ']rule:score': 0,
  /** However the race ended, and once in each. */
  over(run) { run.finish(); },
};
