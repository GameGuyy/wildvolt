// The block `words`: every word that a player reads can be the game's own, and none is ever cut off.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import section from '../../../dist/racing.section.mjs';
import { compile } from '../rules/lang.mjs';
import { castOf } from '../rules/plan.mjs';
import { placeScreen } from '../../../core/kit/screens.mjs';
import { walk } from '../../../core/ui/layout.mjs';
import { TEXTS, written } from '../../../core/ui/texts.mjs';
import { fontsFor } from '../../../core/kit/fonts.mjs';
import { widthOf } from '../../../core/kit/letters.mjs';
import { titleIn } from '../../../core/lang.mjs';
import { fallingShapes } from '../../../core/ui/confetti.mjs';
import { tuned } from '../../../core/ui/tune.mjs';
import { buildersOf, judgeScreens, wordScreens } from '../kit/screens.mjs';
import { makeFinder } from '../kit/source.mjs';
import { STYLES } from '../ui/styles.mjs';
import { OURS, WORDS } from '../ui/words.mjs';
import { CAST_WORDS, REWARD_WORDS } from '../ui/reward-words.mjs';
import { gainOf } from '../rules/next.mjs';
import { gainText, goodText, nextText } from '../ui/reward-texts.mjs';
import { goalSays } from '../rules/watch.mjs';
import { saysOf } from '../rules/cast.mjs';
import { files as plain } from './old/old.mjs';
import { files, game as sample } from './sample.mjs';

const withLines = (text) => [...files, { name: 'mine.wv', text }];
const made = (text) => compile(withLines(text));
const said = (text) => made(text).problems.map((one) => `${one.level} ${one.line} ${one.text}`);
const ALL = { ...TEXTS, ...OURS.texts };
const textsOf = (screen) => screen.placed.parts.flatMap((part) => [...walk(part.node)].filter(([node, above]) => node.text !== undefined && !node.hide && !above.some((box) => box.hide)).map(([node]) => node));
const everything = (game, longest) => [...Object.entries(buildersOf(game, longest)), ...wordScreens(game)];

test('racing says one word of the core in its own way, and each has room for its usual one', () => {
  assert.deepEqual(Object.keys(TEXTS).filter((key) => Object.hasOwn(WORDS, key)), ['testing']);
  for (const [key, [usual, most, how]] of Object.entries(ALL)) for (const one of how ? usual.split(' / ') : [usual]) assert.ok(one.replace(/\{\w+(:small)?\}/g, '000').length <= most, key);
});

test('a game says its own words, on every screen and in other words that name them', () => {
  const { game, problems } = made('words { race: "Go!", garage: "My cars", nitro: "BOOST", drift: Slide, lap: "Round" }');
  assert.deepEqual(problems, []);
  assert.equal(game.words.race, 'Go!');
  assert.equal(game.words.hint_drift, 'Hold Slide while you steer. It fills your BOOST.');
  assert.equal(game.words.perfect, 'Perfect BOOST!');
  assert.equal(sample.words.perfect, 'Perfect nitro!');
  const all = everything(game, false).flatMap(([name, build]) => textsOf(placeScreen(game, name, build, [800, 360]))).map(({ text }) => text);
  for (const text of ['Go!', 'My cars', 'BOOST', 'Slide']) assert.ok(all.includes(text), text);
  for (const text of ['Race', 'Garage', 'Nitro', 'Drift']) assert.ok(!all.includes(text), text);
});

test('two rivals never have the same name: the line that repeats one is told, also in a file by itself', () => {
  const VEX = 'rival "Vex" { }\n';
  const other = files.map((file) => ({ ...file, text: file.text.replace(/^rival .*$/gm, '') }));
  const wrong = (text) => compile([...other, { name: 'mine.wv', text }]).problems.filter(({ level }) => level === 'error').map(({ file, line, text: told }) => `${file} ${line} ${told}`);
  assert.deepEqual(wrong(`${VEX}words { rival_2: "Vex" }`), ['mine.wv 2 rival_2 is "Vex", but so is the name of the rival in mine.wv on line 1. Give each rival a name of its own.']);
  assert.match(wrong('words { rival_2: "vEX" }')[0], /^mine\.wv 1 rival_2 is "vEX", but so is the usual name of rival_1/);
  const bobs = wrong('rival "Bob" { }\nwords {\n  rival_1: "Bob"\n  rival_2: "BOB"\n}').join('\n');
  assert.match(bobs, /^mine\.wv 4 rival_2 is "BOB", but so is the name of the rival in mine\.wv on line 1\.[^\n]*$/);
  // A place that a written rival takes is read by nobody, and neither is any name in a game without a cast.
  assert.deepEqual(wrong(`${VEX}words { rival_1: "Vex" }`), []);
  assert.deepEqual(wrong('rival "Ada" { }\nrival "Bea" { }\nwords { rival_1: "Rex", rival_2: "Rex", rival_3: "Juno Ray" }'), []);
  assert.deepEqual(compile([...plain, { name: 'mine.wv', text: 'words { rival_1: "Rex", rival_2: "Rex" }' }]).problems.map(({ level }) => level), ['note']);
  assert.match(wrong('rival "Juno Ray" { }\nwords { rival_1: "Kit" , rival_3: "Kit" }')[0], /^mine\.wv 2 rival_3 is "Kit", but so is rival_1/, 'the first steps in for the second, whose name is taken');
  assert.match(wrong('words {\n  rival_1: "Bob"\n  rival_2: "BOB"\n}').join('\n'), /^mine\.wv 3 rival_2 is "BOB", but so is rival_1 on line 2\.[^\n]*$/);
  assert.match(wrong('words { rival_1: "Juno Ray" }')[0], /usual name of rival_2/);
  assert.deepEqual(wrong('words { rival_1: "Juno Ray", rival_2: "Vex" }'), []);
  assert.deepEqual(wrong(VEX), [], 'a rival of the kit may be named');
  assert.match(section.mistakes({ name: 'style.wv', text: '\nwords { rival_2: "Vex" }' })[0].text, /rival_1/);
  // Whatever the names are, there is a cast of eight.
  const { cars } = sample;
  const names = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ALL[`rival_${n}`][0]);
  const all = Object.fromEntries(Object.entries(CAST_WORDS).map(([key, [usual]]) => [key, usual]));
  for (let n = 0; n <= 8; n++) {
    for (const own of [names.slice(0, n), names.slice(8 - n), names.map((name) => name.toUpperCase()).slice(0, n)]) {
      const cast = castOf({ cars }, own.map((name) => ({ name }))).rivals.map(({ name }) => name.toLowerCase());
      assert.equal(new Set(cast).size, 8, `${n}`);
    }
    const same = { ...all, ...Object.fromEntries(names.map((_, i) => [`rival_${i + 1}`, 'Vex'])) };
    assert.equal(castOf({ cars }, names.slice(0, n).map(() => ({ name: 'Vex' })), same).rivals.length, 8);
  }
});

test('words that this game never shows are told in a note', () => {
  const notes = (text, from = plain) => compile([...from, { name: 'mine.wv', text }]).problems.filter(({ level }) => level === 'note').map(({ line, text: told }) => `${line} ${told}`);
  assert.deepEqual(notes('words { race: "Go!", coins: "Gold", shop: "Shed", rival_1: "Rex" }'), ['1 coins, shop and rival_1 are not shown: this game has no rewards and no rivals.']);
  assert.deepEqual(notes('rival "Ada" { }\nwords {\n rival_1: "Rex"\n rival_2: "Zed"\n}'), ['3 rival_1 is not shown: a rival of your own has that place.']);
  assert.deepEqual(notes('words { coins: "Gold", rival_2: "Zed" }', files.map((file) => ({ ...file, text: file.text.replace(/^rival .*$/gm, '') }))), []);
});

test('no screen writes a word of its own', () => {
  const strange = { ...sample, words: Object.fromEntries(Object.keys(ALL).map((key) => [key, `§${key}`])) };
  const names = new Set([sample.title, ...sample.cars.map(({ name }) => name), ...sample.races.map(({ name }) => name), ...sample.tracks.map(({ name }) => name), ...sample.paints.map(({ name }) => name),
    ...[...sample.rivals, ...Object.values(sample.lines)].flatMap((one) => Object.values(one).flat()), 'S', 'M', 'L']);
  for (const base of Object.keys(STYLES)) {
    const { game } = made(`style { base: ${base} }`);
    for (const longest of [false, true]) {
      for (const [name, build] of everything({ ...strange, style: game.style, screens: game.screens }, longest)) {
        for (const { text } of textsOf(placeScreen({ ...strange, style: game.style, screens: game.screens }, name, build, [800, 360]))) {
          const left = String(text).split(/\u00a0| /).filter((one) => /\p{L}{2}/u.test(one) && !one.includes('§')).join(' ');
          assert.ok(!left || names.has(String(text)) || String(text).startsWith('§') || names.has(left.replace(/:$/, '')), `${base} ${name}: ${text}`);
        }
      }
    }
  }
});

test('a word that is too long, empty, unknown or without quotes is told, and the game keeps the usual one', () => {
  assert.deepEqual(said('words {\n  race: "Start the very next race now"\n}'), ['warn 2 race has room for 8 letters and "Start the very next race now" has 28, so the game says "Race". Write a shorter one.']);
  assert.equal(made('words { race: "Start the very next race now" }').game.words.race, 'Race');
  assert.match(said('words { garege: "Cars" }')[0], /^error 1 "garege" is not known in words\. Did you mean garage\?/);
  assert.match(said('words { garage: My cars }')[0], /^error 1 Put quotes round the words, as in garage: "My cars"\./);
  assert.match(said('words { garage: 7 }')[0], /garage must be words in quotes, as in garage: "Garage", not 7/);
  assert.match(said('words { garage: " " }')[0], /garage has no letters/);
  assert.match(said('words { car_of: "{n} out of {many}" }')[0], /car_of cannot hold \{many\}\. It can hold \{n\} and \{all\}/);
  assert.match(said('words { race: Go }\nwords { race: Go }')[0], /There is already a words block/);
});

test('numbers and names stand where the word wants them', () => {
  assert.equal(written('Car {n} of {all}', { n: 2, all: 5 }), 'Car 2 of 5');
  assert.equal(written('{all}: {n}{n}', { n: 2, all: 5 }), '5: 22');
  assert.equal(written('Nothing', { n: 2 }), 'Nothing');
});

/** Letters of common width, with a space here and there where the usual word has one. */
function longest(key, [usual, most]) {
  const holes = (usual.match(/\{\w+(:small)?\}/g) ?? []).map((hole) => hole.replace(':small', ''));
  const from = usual.includes(' ') ? 'Seven routes and mended signs under a tall bridge near the northern harbour, and one more road' : `${key.slice(0, 5)}wegsnachhause`;
  let text = from.slice(0, most - holes.length * 4);
  if (text.endsWith(' ')) text = `${text.slice(0, -1)}s`;
  return [...holes, text].join(' ').trim();
}

test('with every word at its longest nothing is cut off, in any style, also on small phones', () => {
  const words = Object.entries(ALL).map(([key, of]) => `  ${key}: "${longest(key, of).replace(/.$/, (last) => (/^rival_\d$/.test(key) ? key[6] : last))}"`).join('\n');
  const cut = new Set();
  for (const base of Object.keys(STYLES)) {
    const { game, problems } = made(`style { base: ${base} }\nwords {\n${words}\n}`);
    assert.deepEqual(problems.map(({ text }) => text), ['rival_1 and rival_1_tag are not shown: a rival of your own has that place.']);
    for (const all of [false, true]) {
      for (const size of [[667, 320], [360, 640]]) {
        for (const [name, build] of everything(game, all)) {
          for (const node of textsOf(placeScreen(game, name, build, size))) {
            const key = Object.keys(ALL).find((one) => game.words[one] === node.text) ?? node.text;
            if (node.cut && !node.short) cut.add(`${key} on ${name} of ${base} ${size.join('x')}: ${node.said.join(' / ')}`);
          }
        }
      }
    }
  }
  assert.deepEqual([...cut], []);
});

test('what the rules say is in the words of the game too: rivals, goals, paints and the next step', () => {
  const { game, problems } = made(`words {
    nitro: "Turbo", second_round: "Runde zwei", goal_one_perfect_nitro: "Ein {nitro} genau", paint_lime: "Limette", paint_of: "Lack {name}"
    rival_8: "Rex", rival_8_tag: "bremst nie", proud_says: "Ich zuerst. / Schau zu.", rival_paint: "Farben von {rival}"
    then_buy: "Kaufe {what}: {n}", then_next: "Dann: {name}", then_goal: "Ziel bringt {name}", engine: "Motor", step_of: "{what} Stufe {n}"
  }`);
  assert.deepEqual(problems, []);
  assert.deepEqual([game.rivals[7].name, game.rivals[7].tag], ['Rex', 'bremst nie']);
  assert.deepEqual(['says', 'says'].map((moment, met) => saysOf(game, { mood: 'proud' }, moment, { met })), ['Ich zuerst.', 'Schau zu.']);
  assert.equal(goalSays({ kind: 'perfect_nitro', size: 1 }, game.words), 'Ein Turbo genau');
  assert.ok(game.paints.some(({ name }) => name === 'Limette'));
  assert.equal(nextText(game.words, { do: 'buy', line: 'engine', price: 250 }, game), 'Kaufe Motor: 250');
  assert.equal(nextText(game.words, { do: 'race', index: 0, round: 1, why: 'next' }, game), `Dann: ${game.races[0].name}`);
  assert.equal(nextText(game.words, { do: 'race', index: 0, round: 2, why: 'again' }, game), `Runde zwei: ${game.races[0].name}`);
  assert.equal(nextText(game.words, { do: 'race', index: 0, round: 1, why: 'goal', paint: 'Limette' }, game), 'Ziel bringt Limette');
  assert.equal(nextText(sample.words, { do: 'race', index: 0, round: 1, why: 'car', car: 'Drumlin', stars: 1 }, sample), '1 more star opens Drumlin');
  assert.deepEqual([goodText(game.words, { kind: 'flame' }), goodText(game.words, { kind: 'rival', name: 'Rex' })], ['Turbo flame', 'Farben von Rex']);
  // A rival whom the author wrote keeps the author's words.
  assert.equal(made('words { rival_1: "Rex" }').game.rivals[0].name, 'Vex');
});

test('a line of a rival has room for 40 letters each, and a game holds only the words that it can show', () => {
  assert.deepEqual(said('words { calm_says: "Short. / Here is one that goes on and on until nobody listens." }').map((text) => text.slice(0, 59)), ['warn 1 calm_says has room for 40 letters and "Here is one t']);
  assert.deepEqual(Object.keys(CAST_WORDS).filter((key) => Object.hasOwn(sample.words, key)), []);
  assert.deepEqual(Object.keys(REWARD_WORDS).filter((key) => !Object.hasOwn(sample.words, key)), []);
  const { words } = compile(plain).game;
  assert.deepEqual(Object.keys(words).sort(), Object.keys(ALL).filter((key) => !Object.hasOwn(CAST_WORDS, key) && !Object.hasOwn(REWARD_WORDS, key)).sort());
});

test('names and words in Hindi, Persian and with joined emoji are taken, counted as people count, and drawn', () => {
  const family = '\u{1F468}\u200d\u{1F469}\u200d\u{1F467}';
  const text = `words { race: "दौड़ो", win: "आप जीते!", go: "چلو", garage: "می\u200cروم", drift: "क्\u200dया", nitro: "${family}${family}${family}" }`;
  const { game, problems } = made(text);
  assert.deepEqual(problems, []);
  assert.deepEqual([game.words.garage, game.words.drift, game.words.nitro], ['می\u200cروم', 'क्\u200dया', family.repeat(3)]);
  const named = compile(files.map((file) => ({ ...file, text: file.text.replace('"Monsoon Rush"', '"राजा की रफ़्तार ❤\ufe0f\u200d🔥"') })));
  assert.equal(named.game.title, 'राजा की रफ़्तार ❤\ufe0f\u200d🔥');
  assert.deepEqual(section.screens(named.game, files).findings, []);
  assert.equal(titleIn('می\u200cروم \u202eabc\u200b', ''), 'می\u200cروم abc');
  const england = '\u{1f3f4}\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f}';
  assert.deepEqual(said(`words { made_by: "${england} Raj" }`).filter((line) => /cannot be seen/.test(line)), []);
  assert.match(said('words { made_by: "" }')[0], /made_by has no letters\. Write at least one, or take the line out to show nothing\.$/);
  assert.match(said(`words { made_by: "${'x'.repeat(60)}" }`)[0], /so the game shows nothing there\. Write a shorter one\.$/);
  for (const bad of ['a\u{e0067}b', 'a\u202eb', '\u200dab', 'a\u200bb', 'a\u200d\u202e']) assert.match(said(`words { race: "${bad}" }`)[0], /cannot be seen/, JSON.stringify(bad));
  // A sign over or under another takes no room of its own.
  const { text: font } = fontsFor(game.style);
  assert.equal(widthOf(font, 'कि'), widthOf(font, 'क'));
});

test('a speed is in the unit that the game writes beside it, on every screen and for every upgrade', () => {
  const texts = (text, name) => { const { game } = made(text); return textsOf(placeScreen(game, 'playing', buildersOf(game).playing, [800, 360], '#35e0ff')).find(({ id }) => id === 'speedNo').text; };
  const kmh = texts('');
  assert.equal(texts('words { speed_unit: "mph" }'), Math.round(kmh * 0.621371));
  assert.equal(texts('words { speed_unit: "MPH" }\nstyle { base: chrome }'), Math.round(kmh * 0.621371));
  assert.equal(texts('words { speed_unit: "KMH" }'), kmh);
  // The needle of the dial stands where it stood.
  const needle = (text) => {
    const { game } = made(`style { base: chrome }\n${text}`);
    const { parts } = placeScreen(game, 'playing', buildersOf(game).playing, [800, 360], '#35e0ff').placed;
    return parts.flatMap(({ node }) => [...walk(node)]).find(([{ id }]) => id === 'needle')[0].value;
  };
  assert.equal(needle('words { speed_unit: "mph" }'), needle(''));
  const { words } = made('words { speed_unit: "mph" }').game;
  const { now, then } = gainOf(sample, sample.cars[0], { engine: 0, tyres: 0, nitro: 0 }, 'engine');
  const [top, to] = now.map((one, i) => gainText(words, one, then[i]));
  assert.deepEqual([top.now, top.faster], [Math.round(now[0].value * 0.621371), `${Math.round(then[0].value * 0.621371) - top.now} mph faster`]);
  assert.deepEqual([to.name, to.now, to.faster], [`0 to ${Math.round(now[1].to * 0.621371)}`, now[1].value, null]);
  // Every step of every car is a whole number of km/h or mph, the same as what is seen to change.
  for (const one of [words, sample.words]) for (const car of sample.cars) for (const line of ['engine', 'tyres', 'nitro']) for (const n of [0, 1, 2]) {
    const gain = gainOf(sample, car, { engine: 0, tyres: 0, nitro: 0, [line]: n }, line);
    const { now: before, then: after, faster } = gainText(one, gain.now[0], gain.then[0]);
    assert.equal(parseInt(faster, 10), after - before);
    assert.match(faster, /^[1-9]\d* (km\/h|mph) faster$/);
  }
});

test('larger text in the menus, and none of it is cut off or lies on another', () => {
  for (const base of ['street', 'paper', 'chrome']) {
    const [usual, large] = ['M', 'L'].map((text) => made(`style { base: ${base}, text: ${text} }`).game);
    const sizes = (game, name) => textsOf(placeScreen(game, name, buildersOf(game)[name], [800, 360], '#35e0ff')).map(({ px }) => px);
    const more = (name) => { const [a, b] = [usual, large].map((game) => sizes(game, name)); return b.filter((px, i) => px > a[i] * 1.1).length / a.length; };
    assert.ok(more('settings') > 0.6 && more('menu') > 0.4, `${base} ${more('settings')} ${more('menu')}`);
    assert.deepEqual(sizes(usual, 'playing'), sizes(large, 'playing'));
    const { findings } = judgeScreens(large, makeFinder([...files, { name: 'style.wv', text: `style { base: ${base}, text: L }` }]));
    assert.deepEqual(findings, []);
  }
});

test('who made it stands on the start, in every style, and nothing does without a word for it', () => {
  for (const base of ['street', 'paper', 'chrome']) for (const size of [[800, 360], [360, 800]]) {
    const start = (more) => { const { game } = made(`style { base: ${base} } ${more}`); return placeScreen(game, 'start', buildersOf(game).start, size, '#35e0ff'); };
    assert.ok(!start('').placed.parts.some(({ name }) => name === 'by'));
    const screen = start('words { made_by: "Made by Raj" }');
    assert.ok(textsOf(screen).some(({ text }) => text === 'Made by Raj'));
    assert.deepEqual(screen.placed.clashes, []);
  }
});

test('confetti falls only where the game asks for it, and never with less movement', () => {
  assert.equal(tuned(sample).feel.confetti, 0);
  const { game } = made('feel { confetti: 1 }');
  assert.deepEqual([tuned(game).feel.confetti, tuned(game, { calm: true }).feel.confetti], [1, 0]);
  assert.ok(fallingShapes(1, ['#ff0000'], 800, 360).length > 60);
  assert.equal(fallingShapes(0, ['#ff0000'], 800, 360).length, 0);
});

test('words that leave out what the game puts in are told of', () => {
  assert.deepEqual(said('words { car_of: "Auto {n}", later: "{n}.", hint_nitro: "Hit it!" }'), ['note 1 car_of leaves out {all}, so the player does not read that. The usual words are "Car {n} of {all}".']);
});

test('a word that is still too wide is found with its line', () => {
  const text = 'words {\n  day: "Sun"\n  garage: "WWWWWWWWWWWWWW"\n}\nstyle { letters: wide }';
  const { findings } = section.screens(made(text).game, withLines(text));
  assert.ok(findings.every((one) => /cut off/.test(one.text)));
  for (const { text: found } of findings) assert.match(found, /-> "mine\.wv" line 3$/);
});
