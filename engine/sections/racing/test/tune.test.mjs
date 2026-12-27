// The blocks `controls` and `feel`, and what a player changes on the Tune card.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import section from '../../../dist/racing.section.mjs';
import { compile } from '../rules/lang.mjs';
import { drive } from '../rules/drivers.mjs';
import { createRace, fingerprint, stepRace } from '../rules/sim.mjs';
import { placeScreen } from '../../../core/kit/screens.mjs';
import { walk } from '../../../core/ui/layout.mjs';
import { inkOf, shapesOf } from '../../../core/ui/paint.mjs';
import { ACCENTS, cleanTune, feelOf, packTune, tuned, unpackTune } from '../../../core/ui/tune.mjs';
import { buildersOf } from '../kit/screens.mjs';
import { STYLES } from '../ui/styles.mjs';
import { files, game as sample } from './sample.mjs';

const withLines = (text) => [...files, { name: 'mine.wv', text }];
const made = (text) => compile(withLines(text));
const said = (text) => made(text).problems.map((one) => `${one.level} ${one.line} ${one.text}`);
const SIZES = [[800, 360], [667, 320], [360, 800], [360, 640]];
const playing = (game, size, settings) => placeScreen(game, 'playing', buildersOf(game, false).playing, size, undefined, settings);
const boxOf = (screen, name) => screen.placed.parts.find((part) => part.name === name).box.map(Math.round);
const padOf = (screen, id) => screen.placed.parts.flatMap(({ node }) => [...walk(node)]).find(([node]) => node.id === id);

test('both blocks may be left out, and in the middle everything is as it was', () => {
  assert.deepEqual(sample.controls, { steer: 'buttons', buttons: 'M', buttons_see: 0.5, left_handed: false });
  assert.deepEqual(new Set(Object.values(sample.feel)), new Set([0.5]));
  const { feel } = tuned(sample);
  assert.deepEqual(feel, { shake: 1, slow_motion: 1, buzz: 1, sparks: 1, speed_lines: 1, far: 1, quick: 1 });
  const { game } = made('controls { }\nfeel { shake: 0.5 }');
  for (const size of SIZES) assert.deepEqual(playing(game, size).placed.parts.map(({ box }) => box), playing(sample, size).placed.parts.map(({ box }) => box));
});

test('numbers are brought within 0 and 1 with a note, and unknown words name the nearest', () => {
  assert.match(said('feel { shake: 4 }')[0], /^note 1 .*shake/);
  assert.equal(made('feel { shake: 4 }').game.feel.shake, 1);
  assert.match(said('controls { lefthanded: yes }')[0], /Did you mean left_handed\?/);
  assert.match(said('feel { shaek: 0 }')[0], /Did you mean shake\?/);
  assert.match(said('controls { buttons: huge }')[0], /S, M, L/);
  assert.equal(made('controls { buttons: big }').game.controls.buttons, 'L');
});

test('left-handed swaps the sides in every style, upright and sideways, and turns drift and nitro round', () => {
  for (const base of Object.keys(STYLES)) {
    const [right, left] = ['no', 'yes'].map((yes) => made(`style { base: ${base} }\ncontrols { left_handed: ${yes} }`).game);
    for (const size of SIZES) {
      const [a, b] = [playing(right, size), playing(left, size)];
      const mirrored = ([x, y, w, h]) => [size[0] - x - w, y, w, h];
      for (const name of ['steering', 'buttons']) {
        boxOf(b, name).forEach((v, i) => assert.ok(Math.abs(v - mirrored(boxOf(a, name))[i]) <= 1, `${base} ${size} ${name}: ${boxOf(b, name)}`));
      }
      const x = (screen, id) => padOf(screen, id)[0].box[0];
      assert.ok(x(b, 'left') < x(b, 'right'), 'an arrow still points its own way');
      assert.equal(x(b, 'nitro') < x(b, 'drift'), x(a, 'nitro') > x(a, 'drift'), 'the nitro stays under the thumb');
      assert.deepEqual(b.placed.clashes, []);
    }
  }
});

test('what the author placed stays there, but the player has the last word', () => {
  const { game } = made('screen playing { buttons: bottom_left S, steering: bottom_right }\ncontrols { left_handed: yes, buttons: L }');
  const size = [800, 360];
  assert.ok(boxOf(playing(game, size), 'buttons')[0] < 100);
  assert.equal(playing(game, size).placed.parts.find(({ name }) => name === 'buttons').size, 'S');
  const other = playing(game, size, { tune: { left: false, size: 'L' } });
  assert.ok(boxOf(other, 'buttons')[0] > 400);
  assert.equal(other.placed.parts.find(({ name }) => name === 'buttons').size, 'L');
});

test('larger buttons are larger where there is room, and never lie on the car', () => {
  for (const base of Object.keys(STYLES)) {
    const [small, usual, large] = ['S', 'M', 'L'].map((size) => boxOf(playing(made(`style { base: ${base} }\ncontrols { buttons: ${size} }`).game, [800, 360]), 'buttons')[2]);
    assert.ok(small < usual && usual < large, `${base} ${small} ${usual} ${large}`);
    const [mine, more] = ['M', 'L'].map((size) => ['left', 'drift', 'nitro'].map((id) => padOf(playing(made(`style { base: ${base} }\ncontrols { buttons: ${size} }`).game, [360, 800]), id)[0].box));
    mine.forEach((box, i) => assert.ok(more[i][2] * more[i][3] > box[2] * box[3] * 1.15, `${base} upright ${i}`));
    for (const size of ['S', 'M', 'L']) for (const left of ['yes', 'no']) {
      const text = `style { base: ${base} }\ncontrols { buttons: ${size}, left_handed: ${left} }`;
      assert.deepEqual(section.screens(made(text).game, withLines(text)).findings, [], text);
    }
  }
});

test('faint buttons fade behind words that can still be read, and strong ones get solid', () => {
  for (const base of Object.keys(STYLES)) {
    const plate = (see) => {
      const screen = playing(made(`style { base: ${base} }\ncontrols { buttons_see: ${see} }`).game, [800, 360]);
      const [node, above] = padOf(screen, 'drift');
      const text = node.kids.find((kid) => kid.text);
      return { alphas: shapesOf(node, screen.about).back.map(({ alpha = 1 }) => alpha), ink: inkOf(text, [...above.filter(({ skin }) => skin), node], screen.about) };
    };
    const [none, faint, usual, strong] = [0, 0.25, 0.5, 1].map(plate);
    usual.alphas.forEach((alpha, i) => {
      assert.ok(none.alphas[i] > 0.03 && none.alphas[i] < faint.alphas[i] && faint.alphas[i] < alpha && strong.alphas[i] >= alpha, `${base} ${i}`);
    });
    for (const see of [0, 0.25, 0.35, 0.45, 1]) {
      const text = `style { base: ${base} }\ncontrols { buttons_see: ${see} }`;
      assert.deepEqual(section.screens(made(text).game, withLines(text)).findings, [], text);
    }
    assert.ok(faint.ink.halo && !usual.ink.halo, 'a dark edge round the word');
  }
});

test('less movement wins over everything', () => {
  const wild = { shake: 1, slow_motion: 1, buzz: 1, sparks: 1, speed_lines: 1, camera_distance: 0, camera_lag: 1 };
  for (const [key, value] of Object.entries(feelOf(wild, true))) assert.ok(key === 'far' ? value >= 1 : value <= 1, key);
  assert.equal(feelOf(wild, true).quick, 1);
  assert.deepEqual(feelOf({ ...wild, shake: 0 }, true).shake, 0);
  const { feel } = tuned(sample, { calm: true, tune: { shake: 4, distance: 0 } });
  assert.ok(feel.shake <= 1 && feel.far >= 1);
});

test('no setting of feel or controls changes a race', () => {
  const prints = (game) => game.races.map((_, i) => {
    const race = createRace(game, i, { seed: 5, car: 0 });
    for (let k = 0; k < 2500; k++) stepRace(race, drive(race, 0, 'average'));
    return fingerprint(race);
  });
  const usual = prints(sample);
  for (const v of [0, 0.3, 1]) {
    const { game } = made(`feel { ${Object.keys(sample.feel).map((key) => `${key}: ${v}`).join(', ')} }\ncontrols { steer: tilt, buttons: L, buttons_see: ${v}, left_handed: yes }\nwords { race: Go }`);
    assert.deepEqual(prints(game), usual, String(v));
    const { feel, controls, words, ...rest } = game;
    const { feel: f, controls: c, words: w, ...same } = sample;
    assert.deepEqual(rest, same, 'nothing else of the game is another');
  }
});

test('a closer camera shows a larger car, and the buttons keep off it', () => {
  const keep = (v) => playing(made(`feel { camera_distance: ${v} }`).game, [800, 360]).keep.box;
  assert.ok(keep(0)[2] > keep(0.5)[2] && keep(0.5)[2] > keep(1)[2]);
  assert.deepEqual(keep(0.5), playing(sample, [800, 360]).keep.box);
});

test('what a player tuned is kept, moved to another phone, and cleaned of what makes no sense', () => {
  const steers = ['buttons', 'drag', 'tilt'];
  const tune = { size: 'L', see: 0, left: true, steer: 'buttons', distance: 4, shake: 1, accent: ACCENTS.length };
  assert.deepEqual(cleanTune(tune, steers), tune);
  assert.deepEqual(cleanTune({ size: 'XL', see: 9, left: 'yes', steer: 'fly', distance: -1, shake: 1.5, accent: 99, more: 1 }, steers), {});
  assert.deepEqual(cleanTune(null, steers), {});
  assert.deepEqual(unpackTune(packTune(tune)), (({ steer, ...rest }) => rest)(tune));
  for (const one of [{}, { left: false }, { see: 2, accent: 1 }]) assert.deepEqual(unpackTune(packTune(one)), one);
});
