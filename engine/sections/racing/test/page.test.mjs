// The parts of the page that need no browser: quality control and saves.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { page } from '../../../dist/racing.page.mjs';
import { shortInShaders, WORDS } from '../../../core/build/shaders.mjs';
import { keyOf } from '../../../core/page/store.js';
import * as often from '../../../core/build/short.js';
import * as control from '../../../core/page/quality.js';
import { Racers } from '../page/racers.js';
import * as saves from '../page/save.js';
import { compile } from '../rules/lang.mjs';
import { files as oldFiles } from './old/old.mjs';
import { game as sample } from './sample.mjs';
import { createRace } from '../rules/sim.mjs';

const { LEVELS, Quality } = control;
const LAST = LEVELS.length - 1;
/** Feeds `seconds` of frames, each as long as `time` says for the quality of that moment. Lists the qualities on the way. */
function play(quality, seconds, time) {
  const seen = [];
  for (let gone = 0; gone < seconds * 1000;) {
    const ms = time(quality);
    gone += ms;
    if (quality.note(ms, 3)) seen.push(`${quality.scale.toFixed(2)}/${quality.level}`);
  }
  return seen;
}

test('what is left in the page of a game without rewards uses no name from the files that were cut out', async () => {
  const main = fileURLToPath(new URL('../page/main.js', import.meta.url));
  const { outputFiles } = await build({ entryPoints: [main], bundle: true, write: false, format: 'iife', target: 'es2022', legalComments: 'inline', dropLabels: ['KIT'] });
  const files = [];
  const left = outputFiles[0].text.replace(/\/\*! \[(coins:on) \*\/([^]*?)\/\*! \]\1 \*\//g, (_, way, code) => { files.push(code); return ''; })
    .replace(/"\[(coins:on)": 0,([^]*?)"\]\1": 0,?/g, '').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.ok(files.length >= 10, 'the marks were found');
  const names = files.flatMap((code) => [...code.matchAll(/^ {2}(?:var|let|const|function|async function|class) (\w+)/gm)].map(([, name]) => name));
  assert.ok(names.includes('Rewards') && names.includes('unpackPurse'));
  // Each use has to ask first, at most two lines before, for something that only a game with rewards has.
  const asks = /\.rewards( \?|\)| &&)|now\.extra \?|end\.pay( \?|\))|facts\.steps\)|progress\d*\.purse( \?|\) \{)/;
  const lines = left.split('\n').filter((line) => line.trim());
  const used = new RegExp(`(?<![.\\w$])(${names.join('|')})(?![\\w$:])`);
  const open = lines.filter((line, i) => used.test(line) && !asks.test(lines.slice(Math.max(0, i - 2), i + 1).join('\n')));
  assert.deepEqual(open.map((line) => line.trim().slice(0, 140)), []);
});

test('quality comes back to everything at full size when the phone is fast', () => {
  for (const [scale, level] of [[1, LAST], [1, 1], [0.5, LAST], [0.7, 0]]) {
    const quality = new Quality(scale);
    quality.level = level;
    play(quality, 40, () => 16.7);
    assert.deepEqual([quality.scale, quality.level], [1, 0], `from ${scale}/${level}`);
  }
});

test('a level that was too much is given up at once and not tried again for a while', () => {
  const quality = new Quality(1);
  quality.level = 3;
  const seen = play(quality, 24, (q) => (q.level < 2 ? 24 : 16.7));
  assert.deepEqual(seen, ['1.00/2', '1.00/1', '1.00/2'], 'the size stays');
  assert.deepEqual([quality.scale, quality.level], [1, 2]);
});

test('a size that was too much is not tried again for a while', () => {
  const quality = new Quality(0.7);
  const seen = play(quality, 24, (q) => (q.scale > 0.85 ? 20 : 16.7));
  assert.ok(seen.length <= 4, seen.join(' '));
  assert.ok(quality.scale < 0.85 && quality.level === 0, `${quality.scale}/${quality.level}`);
});

test('a slow phone still ends at a quality it can hold', () => {
  const quality = new Quality(0.9);
  play(quality, 30, (q) => 12 + q.scale * 10 + (LAST - q.level) * 2);
  assert.ok(12 + quality.scale * 10 + (LAST - quality.level) * 2 <= 18.4, `${quality.scale}/${quality.level}`);
});

test('a phone runs the game well from 50 frames a second, with few long frames', () => {
  assert.equal(control.runsWell(60, 17), true);
  assert.equal(control.runsWell(50, 34), true);
  assert.equal(control.runsWell(49, 20), false);
  assert.equal(control.runsWell(60, 35), false);
});

/** Races by the keys that a save has for them. `named`: { name: its result }. */
const kept = (named) => Object.fromEntries(Object.entries(named).map(([name, result]) => [keyOf(name), result]));

test('progress from another phone never takes away a better result', () => {
  const mine = { opens: 9, car: 0, races: kept({ a: { stars: 3, best: 60 }, b: { stars: 1, best: 80 }, c: { stars: 2, best: 0 }, e: { stars: 1, best: 900 } }), settings: { sound: true } };
  const found = { opens: 4, car: 2, races: kept({ a: { stars: 1, best: 70 }, b: { stars: 2, best: 75 }, c: { stars: 0, best: 90 }, d: { stars: 1, best: 50 }, e: { stars: 0, best: 4000 } }), settings: { sound: false } };
  const races = ['a', 'b', 'c', 'd', 'e'].map((name) => (name === 'e' ? { name, measure: { of: 'score', better: 'more' } } : { name }));
  const both = saves.better(mine, found, { races });
  assert.deepEqual(both.races, kept({ a: { stars: 3, best: 60 }, b: { stars: 2, best: 75 }, c: { stars: 2, best: 90 }, d: { stars: 1, best: 50 }, e: { stars: 1, best: 4000 } }));
  assert.equal(both.opens, 9);
  assert.equal(both.car, 2);
});

test('a race is kept by its result, in what it is measured in', () => {
  const game = { ...sample, races: sample.races.map((race, i) => (i === 1 ? { ...race, measure: { of: 'score', better: 'more' } } : race)) };
  const [timed, scored] = game.races;
  const progress = saves.emptyProgress(game);
  const note = (race, stars, value, round) => saves.noteRace(progress, race, { stars, value }, round);
  assert.deepEqual([note(timed, 3, 60), note(timed, 2, 70), note(timed, 2, 50)], [false, false, true], 'the first is no new best');
  assert.deepEqual([note(scored, 1, 900), note(scored, 1, 300), note(scored, 2, 48250)], [false, false, true]);
  assert.deepEqual([saves.bestOf(progress, timed), saves.bestOf(progress, scored)], [50, 48250]);
  assert.equal(saves.starsOf(progress, timed), 3);
  // A loss has no time: it counts as a miss, ends the wins in a row and takes nothing away.
  const { purse } = progress;
  assert.equal(note(game.races[2], 3, 40), false);
  assert.equal(purse.wins, 1);
  assert.equal(note(timed, 0, null, 2), false);
  assert.equal(note(timed, 0, null, 2), false);
  assert.deepEqual([purse.wins, saves.missesOf(progress, timed, 2), saves.bestOf(progress, timed, 2)], [0, 2, 0]);
  assert.equal(note(timed, 0, null), false);
  assert.deepEqual([saves.starsOf(progress, timed), saves.bestOf(progress, timed)], [3, 50]);
  // The next start and another phone know it too.
  assert.deepEqual(saves.clean(JSON.parse(JSON.stringify(progress)), game).races, progress.races);
  assert.deepEqual(saves.fromLine(saves.toLine(progress, 'id'), 'id', game).races, progress.races);
});

test('no rain falls in a tunnel, on the main road or on a shortcut', () => {
  const { game, problems } = compile([{ name: 'game.wv', text: `game "Dry" { kind: racing }
look grey { weather: rain }
car "Mole" {}
track "Under" {
  look: grey, loop: no
  straight 300 { scenery: tunnel }
  fork left 300 { scenery: tunnel }
  straight 300
}
race "One" { track: "Under", rivals: 1 }
` }]);
  assert.ok(game, JSON.stringify(problems));
  const race = createRace(game, 0, { seed: 1, car: 0 });
  const [me] = race.cars;
  const [fork] = race.track.forks;
  const racers = new Racers(2);
  racers.enter(race, game);
  const roof = (place) => {
    Object.assign(me, { fork: -1, along: 0 }, place);
    racers.blend(race, 1, 1 / 60, [0, 0, 0], 24, 0);
    return racers.shown[0].roof;
  };
  const middle = (fork.split + fork.join) / 2;
  assert.equal(roof({ s: 150 }), true);
  assert.equal(roof({ s: middle }), false, 'the main road beside the shortcut');
  assert.equal(roof({ s: middle, fork: 0, along: fork.path.length / 2 }), true, 'the shortcut');
  assert.equal(roof({ s: fork.to + 100 }), false);
});

test('at the finish no rival stands between the eye and the car of the player', () => {
  const { game } = compile([{ name: 'game.wv', text: `game "Way" { kind: racing }
look plain {}
car "Mole" {}
track "Flat" { look: plain, loop: no
  straight 900
}
race "One" { track: "Flat", rivals: 3 }
` }]);
  const race = createRace(game, 0, { seed: 1, car: 0 });
  const racers = new Racers(4);
  racers.enter(race, game);
  const { pos } = race.cars[0];
  const eye = [pos[0], pos[1] + 2, pos[2] + 8];
  // Right before the eye, beside the player, and behind the player.
  [[0.5, 5], [6, 0], [0, -9]].forEach(([x, z], i) => { race.cars[i + 1].pos = [pos[0] + x, pos[1], pos[2] + z]; });
  racers.note(race);
  racers.note(race);
  const seen = () => { racers.blend(race, 1, 1 / 60, eye, 24, 0); return racers.shown.map(({ shown }) => shown); };
  assert.deepEqual(seen(), [true, true, true, true]);
  racers.makeWay(eye);
  assert.deepEqual(seen(), [true, false, true, true], 'gone, and it stays away');
  racers.enter(race, game);
  assert.deepEqual(seen(), [true, true, true, true], 'there again in the next race');
});

test('what only an author reads about a road stays in the kit, and is not in the game', () => {
  const text = readFileSync(new URL('../rules/track.mjs', import.meta.url), 'utf8');
  const said = ['The road runs into itself', 'Leave a straight of', 'The loop cannot be closed', 'which is too steep', 'Start with a straight'];
  for (const some of said) { assert.ok(text.includes(some), some); assert.ok(!page.includes(some), some); }
});

test('names that only the page uses are short in the game, and none of them is one that anything else reads', () => {
  const from = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const short = from('../page/short.txt').trim().split(/\s+/);
  assert.equal(new Set(short).size, short.length);
  // What a game file and a save hold, what the words of the game are called, and what the tests of the page ask for.
  const others = [JSON.stringify([sample, compile(oldFiles).game]), ...['../rules/lang.mjs', '../rules/words/vehicles.mjs', '../rules/words/roads.mjs', '../rules/words/races.mjs', '../rules/ride.mjs', '../page/save.js', '../rules/purse.mjs', '../../../core/page/store.js', '../ui/steers.mjs', './browser-tools.mjs',
    './browser.mjs', './rewards.browser.mjs', '../../../core/test/phone.mjs', '../../../core/test/browser.mjs'].map(from)].join('\n');
  const words = new Set(others.match(/[A-Za-z_]\w*/g));
  assert.deepEqual(short.filter((name) => words.has(name)), []);
  const script = page.slice(page.lastIndexOf('<script>'));
  assert.deepEqual(short.filter((name) => new RegExp(`[."'\`]${name}\\b`).test(script)), []);
});

test('names inside shaders are short, and those that the page asks for by name stay', () => {
  for (const name of ['outColor', 'vHaze', 'vWorld', 'glint']) assert.ok(!page.includes(name), name);
  const script = 'const a=`#version 300 es\nuniform vec3 uSun;in vec3 vHere;void main(){vec3 long=vHere.xyz*uSun;gl_Position=vec4(long,${b},1.);}`,c=d.uSun';
  assert.match(shortInShaders(script), /uniform _3 uSun;in _3 (\w{1,2});void main\(\)\{_3 (\w{1,2})=\1\.xyz\*uSun;gl_Position=_4\(\2,\$\{b\},1\.\);\}/);
  assert.match(shortInShaders(`${script},e='vHere'`), /in _3 vHere;/);
});

test('long words of the languages that the page is written in stand there once', () => {
  assert.ok(page.split('Math.').length < 30, `Math. ${page.split('Math.').length} times`);
  // Each is what it stands for, and no code has such a name of its own, which would be taken for it.
  for (const [name, is] of Object.entries(often)) { const [of, one] = name.split('_'); assert.equal(is, globalThis[of][one], name); }
  for (const folder of ['core/page', 'core/ui', 'sections/racing/page', 'sections/racing/rules', 'sections/racing/ui'].map((path) => new URL(`../../../${path}/`, import.meta.url))) {
    for (const file of readdirSync(folder).filter((one) => /\.m?js$/.test(one))) assert.doesNotMatch(readFileSync(new URL(file, folder), 'utf8'), /\b(Math|Object|Array)_\w/, file);
  }
  for (const [long, short] of Object.entries(WORDS)) assert.ok(page.includes(`${short} ${long}`), `every shader is told what ${short} is`);
  for (const word of ['smoothstep(', 'normalize(', 'vec3(', 'Object.entries(']) assert.ok(page.split(word).length < 3, word);
});
