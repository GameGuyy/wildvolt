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
import { ACCENTS, choiceOf, cleanTune, feelOf, packTune, tuned, turnTune, unpackTune } from '../../../core/ui/tune.mjs';
import { Sound } from '../../../core/page/sound.js';
import { sealLine } from '../../../core/page/store.js';
import { buildersOf } from '../kit/screens.mjs';
import { Chase } from '../page/chase.js';
import { clean, emptyProgress, fromLine, toLine } from '../page/save.js';
import { STYLES } from '../ui/styles.mjs';
import { saidAt } from '../ui/playing.mjs';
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
  const { confetti, ...others } = sample.feel;
  assert.deepEqual([confetti, ...new Set(Object.values(others))], [0, 0.5]);
  const { feel } = tuned(sample);
  assert.deepEqual(feel, { shake: 1, slow_motion: 1, buzz: 1, sparks: 1, speed_lines: 1, confetti: 0, opens: 1, far: 1, quick: 1 });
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

test('words on faint buttons are told of with the line that makes them clearer, and do not hold a game up', () => {
  const all = withLines('style { base: paper }\ncontrols { buttons: S, buttons_see: 0.15 }');
  const { findings, notes } = section.screens(compile(all).game, all);
  assert.deepEqual(findings, []);
  assert.match(notes.map(({ text }) => text).join('\n'), /thin on a button so faint\. For clearer words set buttons_see to 0\.5.*"mine\.wv" line 2/);
});

test('a word that flashes up covers nothing, also where large buttons send the speed up', () => {
  for (const base of Object.keys(STYLES)) for (const size of [[667, 320], [800, 360], [360, 640], [360, 800]]) for (const how of ['', 'buttons: L', 'buttons: L, left_handed: yes']) {
    const screen = playing(made(`style { base: ${base} }\ncontrols { ${how || 'buttons: M'} }`).game, size);
    const boxes = screen.placed.parts.filter(({ name }) => name !== 'hint').map(({ box }) => box);
    for (const w of [120, 190]) {
      const [x, y, h] = [(size[0] - w) / 2, saidAt(boxes, w, 46, { w: size[0], h: size[1], tall: size[1] > size[0] }), 46];
      const hit = boxes.filter(([bx, by, bw, bh]) => x < bx + bw && bx < x + w && y < by + bh && by < y + h);
      assert.deepEqual(hit, [], `${base} ${size} ${how} ${w} at ${y}`);
    }
  }
});

test('the card asks how far one sees through the buttons, and a fuller bar shows more of the game', () => {
  const at = (see) => choiceOf('see', sample, { tune: see === undefined ? {} : { see } }, []);
  assert.deepEqual([at().at, at(4).at, at(0).at], [2, 0, 4]);
  assert.ok(tuned(sample, { tune: turnTune('see', 1, sample, { tune: {} }, []) }).see < 0.5);
});

test('steering sensitivity is the player\'s: the middle is the usual game, and no driver of a test has it', () => {
  const sharp = (turn) => tuned(sample, { tune: { turn } }).sharp;
  assert.equal(tuned(sample).sharp, 1);
  assert.ok(sharp(0) < 0.5 && sharp(2) === 1 && sharp(4) > 2);
  // After a tenth of a second of an arrow; and with 1 the race is the very same.
  const race = (input, steps) => { const one = createRace(sample, 0, { seed: 5, car: 0 }); while (one.phase === 'countdown') stepRace(one, {}); for (let k = 0; k < steps; k++) stepRace(one, input(one)); return one; };
  const [slow, usual, fast] = [sharp(0), 1, sharp(4)].map((quick) => race(() => ({ steer: 1, quick }), 6).cars[0].steer);
  assert.ok(slow < usual * 0.7 && fast > usual * 1.2 && fast <= 1, `${slow} ${usual} ${fast}`);
  assert.equal(fingerprint(race(() => ({ steer: 0.4, quick: 1 }), 600)), fingerprint(race(() => ({ steer: 0.4 }), 600)));
  assert.equal(drive(createRace(sample, 0, { seed: 5, car: 0 }), 0, 'average').quick, undefined);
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
  // What stands under the car or in the corners stays there.
  for (const base of Object.keys(STYLES)) for (const size of SIZES) {
    const [usual, close, far] = [0.5, 0, 1].map((v) => playing(made(`style { base: ${base} }\nfeel { camera_distance: ${v} }`).game, size).placed.parts);
    for (const other of [close, far]) usual.forEach(({ name, box }, i) => assert.ok(Math.abs(box[1] - other[i].box[1]) < 30, `${base} ${size} ${name}`));
  }
});

test('the line to another phone carries the Tune card, and old lines and saves still count', () => {
  const progress = emptyProgress(sample);
  const back = (tune) => fromLine(toLine({ ...progress, settings: { ...progress.settings, tune } }, 'g'), 'g', sample).settings;
  for (const tune of [{}, { steer: 'buttons' }, { steer: 'tilt', size: 'S' }, { see: 4, distance: 4, shake: 4, accent: ACCENTS.length, size: 'L', left: true, steer: 'drag', turn: 4 }]) assert.deepEqual(back(tune).tune, tune);
  const most = { ...progress.settings, calm: true, chosen: { sound: true, music: true }, tune: back({ accent: ACCENTS.length, turn: 4, shake: 4, distance: 4, see: 4, left: true, size: 'L', steer: 'tilt' }).tune };
  assert.deepEqual(fromLine(toLine({ ...progress, settings: most }, 'g'), 'g', sample).settings, most, 'five signs are enough');
  // What was chosen before there was a card: 7 + 16 is dragging with sound, music and vibration.
  assert.deepEqual(fromLine(sealLine(['1', '0', (23).toString(36), '0'], 'g'), 'g', sample).settings.tune, { steer: 'drag' });
  assert.deepEqual(clean({ settings: { steering: 'tilt' } }, sample).settings.tune, { steer: 'tilt' });
  assert.deepEqual(clean({ settings: { steering: 'buttons' } }, sample).settings.tune, {}, 'the usual way was never chosen');
});

/** The sample with its music and its sounds this loud. */
const loud = (music, sound) => compile([...files.map(({ name, text }) => ({ name, text: text.replace('music { ', `music { volume: ${music}, `) })), { name: 'mine.wv', text: `sound { volume: ${sound} }` }]).game;

for (const key of ['music', 'sound']) {
  test(`a game may start without ${key}, until the player turns it on, and a new file with another volume counts`, () => {
    const silent = key === 'music' ? loud(0, 1) : loud(1, 0);
    const fresh = (game) => emptyProgress(game).settings;
    assert.deepEqual([fresh(sample)[key], fresh(silent)[key], fresh(silent)[key === 'music' ? 'sound' : 'music']], [true, false, true]);
    const chose = (game, on) => ({ ...fresh(game), [key]: on, chosen: { [key]: on } });
    for (const again of [
      (settings, game) => clean(JSON.parse(JSON.stringify({ settings })), game).settings[key],
      // The line to another phone, where the game may be a later version of the file.
      (settings, game) => fromLine(toLine({ ...emptyProgress(sample), settings }, 'g'), 'g', game).settings[key],
    ]) {
      assert.deepEqual([again(fresh(sample), silent), again(fresh(silent), sample)], [false, true], 'nothing was chosen');
      assert.deepEqual([again(chose(silent, true), silent), again(chose(sample, false), sample), again(chose(silent, false), sample)], [true, false, false]);
    }
    // What is chosen goes on to a third phone.
    const once = fromLine(toLine({ ...emptyProgress(silent), settings: chose(silent, true) }, 'g'), 'g', silent);
    assert.equal(fromLine(toLine(once, 'g'), 'g', silent).settings[key], true);
    // Kept, or sent, before the page remembered who chose.
    assert.deepEqual([clean({ settings: { [key]: true } }, silent).settings[key], clean({ settings: { [key]: false } }, sample).settings[key]], [false, false]);
    assert.equal(fromLine(sealLine(['1', '0', (7 - (key === 'music' ? 2 : 1)).toString(36), '0'], 'g'), 'g', sample).settings[key], false);
  });
}

test('music and sounds are as loud as the game says, and as usual for a player who turns them on', () => {
  const both = (game) => { const { loud: music, heard } = new Sound(game, {}); return [music, heard]; };
  assert.deepEqual([both(sample), both(loud(0, 0)), both(loud(0.4, 0.3))], [[1, 1], [1, 1], [0.4, 0.3]]);
  const sound = new Sound(loud(1, 0.3), { sound: true });
  const set = [];
  sound.audio = { currentTime: 0 };
  sound.effects = { gain: { setTargetAtTime: (value) => set.push(value) } };
  sound.apply();
  sound.settings.sound = false;
  sound.apply();
  assert.deepEqual(set, [0.3, 0]);
});

test('each row of the card steps through what there is', () => {
  const steers = ['buttons', 'drag', 'tilt'];
  const settings = { calm: false, tune: {} };
  assert.deepEqual(choiceOf('size', sample, settings, steers), { at: 1, all: 3, less: true, more: true });
  assert.deepEqual(turnTune('size', 1, sample, settings, steers), { size: 'L' });
  assert.equal(choiceOf('size', sample, { calm: false, tune: { size: 'L' } }, steers).more, false);
  assert.deepEqual(turnTune('steer', -1, sample, settings, steers), { steer: 'tilt' });
  assert.deepEqual(turnTune('accent', -1, sample, settings, steers), { accent: ACCENTS.length });
  assert.deepEqual(turnTune('accent', 1, sample, { calm: false, tune: { accent: ACCENTS.length } }, steers), {}, "round to the game's own colour");
  const calm = { calm: true, tune: { shake: 4 } };
  assert.deepEqual(choiceOf('shake', sample, calm, steers), { at: 0, all: 5, less: false, more: false }, 'less movement: nothing shakes');
  assert.equal(choiceOf('distance', sample, calm, steers).less, false);
});

test('the camera obeys: further, slower, and still when it should be', () => {
  const after = (feel, calm = false) => {
    const camera = new Chase();
    Object.assign(camera.feel, feelOf(feel, calm));
    const road = { forward: [0, 0, 1], up: [0, 1, 0], right: [-1, 0, 0] };
    camera.jump({ pos: [0, 0, 0], travel: [0, 0, 1], road });
    camera.jolt(1);
    const turned = { pos: [0, 0, 0], travel: [1, 0, 0], road };
    for (let i = 0; i < 12; i++) camera.follow(turned, { speed: 0.7, nitro: 0, slide: 0, sweep: 0 }, 1 / 60, false, calm);
    return camera;
  };
  assert.ok(after({ camera_distance: 1 }).back > after({}).back && after({}).back > after({ camera_distance: 0 }).back);
  assert.ok(after({ camera_lag: 0 }).way[0] > after({}).way[0] && after({}).way[0] > after({ camera_lag: 1 }).way[0]);
  assert.notDeepEqual(after({ shake: 1 }).eye, after({ shake: 0 }).eye);
  assert.deepEqual(after({ shake: 1 }, true).eye, after({ shake: 0 }, true).eye);
});

test('at the start line the closest camera shows the car above the speed number, and drives on without a jump', () => {
  const road = { forward: [0, 0, 1], up: [0, 1, 0], right: [-1, 0, 0] };
  const view = { pos: [0, 0, 0], travel: [0, 0, 1], road };
  /** How far down the screen the lower edge of the car is, from 0 to 1. */
  const lower = ({ eye, forward, up, wide }) => {
    const to = [0, 0.25, -2.3].map((v, i) => v - eye[i]);
    const along = (way) => to.reduce((sum, v, i) => sum + v * way[i], 0);
    return 0.5 - (0.5 * along(up)) / along(forward) / wide;
  };
  const run = (feel) => {
    const camera = new Chase();
    Object.assign(camera.feel, feelOf(feel, false), { shake: 0 });
    camera.jump(view);
    const seen = [];
    for (let i = 0; i < 400; i++) { camera.follow(view, { speed: Math.max(0, (i - 100) / 300), nitro: 0, slide: 0, sweep: 0, standing: i < 100 }, 1 / 60, false, false); seen.push(lower(camera)); }
    return seen;
  };
  const seen = run({ camera_distance: 0, camera_lag: 0 });
  const top = 1 - (12 + 50 * 1.35 + 5) / 360; // of the number, at 800 x 360
  assert.ok(Math.max(...seen.slice(60)) <= top + 0.005, `${Math.max(...seen.slice(60))} ${top}`);
  assert.ok(seen.slice(61).every((v, i) => Math.abs(v - seen[60 + i]) < 0.02), 'no jump');
});

test('what a player tuned is kept, moved to another phone, and cleaned of what makes no sense', () => {
  const steers = ['buttons', 'drag', 'tilt'];
  const tune = { size: 'L', see: 0, left: true, steer: 'buttons', turn: 3, distance: 4, shake: 1, accent: ACCENTS.length };
  assert.deepEqual(cleanTune(tune, steers), tune);
  assert.deepEqual(cleanTune({ size: 'XL', see: 9, left: 'yes', steer: 'fly', distance: -1, shake: 1.5, accent: 99, more: 1 }, steers), {});
  assert.deepEqual(cleanTune(null, steers), {});
  assert.deepEqual(unpackTune(packTune(tune)), (({ steer, ...rest }) => rest)(tune));
  for (const one of [{}, { left: false }, { see: 2, accent: 1 }]) assert.deepEqual(unpackTune(packTune(one)), one);
});
