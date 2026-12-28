import test from 'node:test';
import assert from 'node:assert/strict';
import { saysOf } from '../rules/cast.mjs';
import { compile } from '../rules/lang.mjs';
import { files, game, problems } from './sample.mjs';

const SMALL = `game "Small" { kind: racing, start_car: "Comet" }
look noon { time: day }
car "Comet" { body: wedge, speed: 300 }
track "Ring" {
  look: noon, width: 14, loop: yes
  straight 220
  turn right 180 radius 90
  straight 220
  turn right 120 radius 90
}
race "One" { track: "Ring", laps: 2, rivals: 3, level: 0.3 }`;

const compileOne = (text) => compile([{ name: 'game.wv', text }]);
const errorsOf = (text) => compileOne(text).problems.filter((p) => p.level === 'error');

/** Swaps one part of the small game and gives the one mistake that follows. */
function mistake(from, to) {
  assert.ok(SMALL.includes(from), `the small game holds ${from}`);
  const errors = errorsOf(SMALL.replace(from, to));
  assert.equal(compileOne(SMALL.replace(from, to)).game, null);
  assert.equal(errors.length, 1, JSON.stringify(errors));
  return errors[0];
}

test('the sample game compiles without a remark', () => {
  assert.deepEqual(problems, []);
  assert.equal(game.title, 'Monsoon Rush');
  assert.equal(game.startCar, 'Comet');
  assert.deepEqual([Object.keys(game.looks).length, game.cars.length, game.tracks.length, game.races.length], [4, 5, 4, 8]);
  assert.deepEqual(JSON.parse(JSON.stringify(game)), game, 'the game is plain data');
});

test('the small game gets every usual value', () => {
  const { game: small, problems: none } = compileOne(SMALL);
  assert.deepEqual(none, []);
  assert.deepEqual(small.cars[0], {
    name: 'Comet', body: 'wedge', paint: '#d8342c', trim: '#15161c', spoiler: 'none', stripe: 'none', height: 'normal',
    speed: 300, pull: 0.5, grip: 0.5, drift: 0.5, nitro: 0.5, stars: 0,
  });
  assert.deepEqual(small.music, { mood: 'driving', tempo: 124, key: 'd_minor', volume: 1 });
  assert.deepEqual(small.tracks[0].pieces[1], {
    kind: 'turn', length: 282.74, side: 'right', degrees: 180, radius: 90, climb: 0, bank: 0, height: 0, spin: 'none',
    width: 14, boosts: [], scenery: 'none',
  });
  assert.equal(small.looks.noon.weather, 'clear');
});

test('scenery carries on, but a tunnel ends with its piece', () => {
  const text = SMALL.replace('straight 220\n', 'straight 160 { scenery: palms }\n  straight 60 { scenery: tunnel, boost at 30 }\n');
  assert.deepEqual(compileOne(text).game.tracks[0].pieces.map((p) => p.scenery), ['palms', 'tunnel', 'palms', 'palms', 'palms']);
});

test('each kind of mistake names its line and the way out', () => {
  const cases = [
    ['body: wedge', 'body: wegde', 3, /body cannot be "wegde"\. Did you mean wedge\?/],
    ['body: wedge', 'body: spaceship', 3, /Use one of: wedge, coupe, muscle/],
    ['speed: 300', 'sped: 300', 3, /"sped" is not known in car "Comet"\. Did you mean speed\?/],
    ['speed: 300', 'speed: 900', 3, /speed is 900 but must be from 180 to 450/],
    ['speed: 300', 'speed: fast', 3, /speed must be a number from 180 to 450, not "fast"/],
    ['speed: 300', 'speed: 300kmh', 3, /Write numbers without units: 300, not "300kmh"/],
    ['speed: 300', 'speed 300', 3, /Put a : after speed/],
    ['speed: 300', 'speed:', 3, /speed has no value/],
    ['speed: 300', 'speed: 300, speed: 310', 3, /speed is given twice/],
    ['speed: 300', 'paint: #ff3', 3, /"#ff3" is not a colour/],
    ['speed: 300', 'paint: red', 3, /paint must be a colour such as #ff8a4c, not "red"/],
    ['speed: 300', 'speed: 300;', 3, /";" is not part of the language/],
    ['time: day', 'time: dsuk', 2, /Did you mean dusk\?/],
    ['look: noon', 'look: moon', 5, /no look called "moon"\. Did you mean noon\?/],
    ['  look: noon, width: 14, loop: yes', '  width: 14', 4, /track "Ring" needs a line "look: \.\.\."/],
    ['loop: yes', 'loop: true', 5, /loop cannot be "true"\. Use one of: yes, no/],
    ['loop: yes', 'loop: no', 11, /not a loop, so the race can have only 1 lap/],
    ['straight 220', 'strait 220', 6, /"strait" is not known in track "Ring"\. Did you mean straight\?/],
    ['straight 220', 'straight', 6, /straight needs its length in metres, as in: straight 220/],
    ['straight 220', 'straight 220 clim 4', 6, /"clim" is not known after straight\. Did you mean climb\?/],
    ['straight 220', 'straight 220 width 9', 6, /Put it in a block: straight \.\.\. \{ width: \.\.\. \}/],
    ['straight 220', 'straight 220 { boost 40 }', 6, /boost at 40/],
    ['straight 220', 'straight 220 { boost at 300 }', 6, /boost at 300 is past the end of this straight, which is 220 long/],
    ['straight 220', 'straight 220 { scenery: plams }', 6, /Did you mean palms\?/],
    ['turn right 180', 'turn 180 right', 7, /turn needs left or right first, as in: turn right 70 radius 90/],
    ['track: "Ring"', 'track: "Rign"', 11, /no track called "Rign"\. Did you mean Ring\?/],
    ['laps: 2', 'laps: 2.5', 11, /laps must be a whole number/],
    ['start_car: "Comet"', 'start_car: "Comit"', 1, /no car called "Comit"\. Did you mean Comet\?/],
    ['kind: racing', 'kind: chess', 1, /kind cannot be "chess"/],
  ];
  for (const [from, to, line, text] of cases) {
    const found = mistake(from, to);
    assert.match(found.text, text);
    assert.equal(found.line, line, found.text);
    assert.equal(found.file, 'game.wv');
  }
});

test('one mistake can bring others, and the cause is still named', () => {
  const cases = [
    ['race "One"', 'rase "One"', 11, /"rase" does not start a block\. Did you mean race\?/],
    ['car "Comet" {', 'car {', 3, /Give the car a name/],
    ['"Small"', '"Small', 1, /has no closing "/],
  ];
  for (const [from, to, line, text] of cases) {
    const errors = errorsOf(SMALL.replace(from, to));
    assert.ok(errors.some((e) => e.line === line && text.test(e.text)), JSON.stringify(errors));
  }
});

test('a missing brace is named where it opened', () => {
  const [found] = errorsOf(SMALL.replace('speed: 300 }', 'speed: 300'));
  assert.equal(found.line, 3);
  assert.match(found.text, /The \{ of car "Comet" is never closed\. Add a \} before line 4/);
});

test('a road too tight for its width is refused', () => {
  const [found] = errorsOf(SMALL.replace('180 radius 90', '180 radius 16').replace('width: 14', 'width: 24'));
  assert.equal(found.line, 7);
  assert.match(found.text, /radius 16 is too tight for a road 24 wide\. Use a radius of 20 or more/);
});

test('the tight turn rule looks at the width of the piece itself', () => {
  const [found] = errorsOf(SMALL.replace('180 radius 90', '180 radius 15 { width: 30 }'));
  assert.equal(found?.line, 7);
  assert.match(found.text, /radius 15 is too tight for a road 30 wide\. Use a radius of 23 or more/);
  const narrow = errorsOf(SMALL.replace('180 radius 90', '180 radius 16 { width: 8 }').replace('width: 14', 'width: 24'));
  assert.deepEqual(narrow.filter((p) => /too tight/.test(p.text)), []);
});

test('a name without a letter is refused', () => {
  for (const [from, line, text] of [
    ['game "Small"', 1, /Give the game a name/], ['car "Comet"', 3, /Give the car a name/], ['race "One"', 11, /Give the race a name/],
  ]) {
    for (const empty of ['""', '"  "']) {
      const errors = errorsOf(SMALL.replace(from, `${from.split(' ')[0]} ${empty}`));
      assert.ok(errors.some((e) => e.line === line && text.test(e.text)), `${from} ${JSON.stringify(errors)}`);
    }
  }
});

test('mistakes in several files name the right file', () => {
  const broken = files.map((f) => (f.name === 'cars.wv' ? { ...f, text: f.text.replace('body: rally', 'body: raly') } : f));
  const found = compile(broken);
  assert.equal(found.game, null);
  assert.deepEqual(found.problems.map((p) => p.file), ['cars.wv']);
  assert.match(found.problems[0].text, /Did you mean rally\?/);
});

test('names used twice and things never used are told', () => {
  assert.match(errorsOf(`${SMALL}\ncar "comet" { speed: 310 }`)[0].text, /already used by the car in game\.wv on line 3/);
  const { game: fine, problems: remarks } = compileOne(`${SMALL}\nlook spare { time: night }`);
  assert.ok(fine);
  assert.deepEqual(remarks.map((p) => [p.level, p.line]), [['warn', 12]]);
  assert.match(remarks[0].text, /look "spare" is never used/);
});

test('cars that cannot be earned and locked start cars are refused', () => {
  assert.match(errorsOf(SMALL.replace('speed: 300', 'stars: 2'))[0].text, /start car "Comet" needs 2 stars/);
  assert.match(errorsOf(`${SMALL}\ncar "Far" { stars: 50 }`)[0].text, /needs 50 stars but 1 races give at most 3/);
});

test('hostile text is refused quickly', () => {
  const hostile = {
    'a huge file': 'straight 200\n'.repeat(400_000),
    'deep nesting': `${SMALL}\ntrack "Deep" ${'{ '.repeat(60_000)}`,
    'closing marks': '}'.repeat(150_000),
    'ten thousand pieces': SMALL.replace('straight 220\n', 'straight 220\n'.repeat(10_000)),
    'one long word': 'a'.repeat(190_000),
    'odd marks': '§'.repeat(150_000),
    'open text': '"'.repeat(150_001),
    'a name of the machine': `${SMALL}\nlook __proto__ { time: day }`,
    'a name of an object': SMALL.replaceAll('"Comet"', '"constructor"'),
    'a key of the machine': SMALL.replace('body: wedge', '__proto__: wedge'),
    'an unseen letter': SMALL.replaceAll('Ring', 'Ri\u202eng'),
    'a long name': SMALL.replaceAll('Ring', 'R'.repeat(5000)),
    'nothing at all': '',
  };
  for (const [what, text] of Object.entries(hostile)) {
    const start = performance.now();
    const { game: made, problems: found } = compileOne(text);
    const ms = performance.now() - start;
    assert.equal(made, null, what);
    assert.ok(found.some((p) => p.level === 'error') && found.length <= 41, what);
    assert.ok(found.every((p) => p.text.length < 700 && p.line >= 1), what);
    assert.ok(ms < 1000, `${what} took ${ms} ms`);
  }
  assert.equal({}.wedge, undefined);
  assert.equal(compile([{ name: 'x.wv' }]).game, null);
  assert.equal(compile([]).game, null);
  assert.equal(compile(Array.from({ length: 500 }, () => ({ name: 'x.wv', text: SMALL }))).game, null);
});

test('no mistake repeats a long piece of the source or a long file name', () => {
  const long = 190_000;
  const cases = {
    digits: SMALL.replace('300', `${'1'.repeat(long)}km`),
    colour: SMALL.replace('speed: 300', `speed: #${'a'.repeat(long)}`),
    'near name': SMALL.replace('car "Comet"', `car "${'Comet'.repeat(long / 5)}"`),
    'many long names': SMALL.replace('look: noon', 'look: zzz') + `\nlook "${'n'.repeat(3000)}" { time: day }`.repeat(12),
    'two games': `${SMALL}\ngame "Two" { kind: racing }`,
    'one name twice': `${SMALL}\ncar "comet" { speed: 310 }`,
  };
  for (const [what, text] of Object.entries(cases)) {
    const { game: made, problems: found } = compile([{ name: `${'n'.repeat(long)}.wv`, text }]);
    assert.equal(made, null, what);
    for (const { text: said, file } of found) {
      assert.ok(said.length <= 500, `${what}: ${said.length} letters`);
      assert.ok(file.length <= 80 && file.endsWith('.wv'), `${what}: a file name of ${file.length}`);
    }
  }
});

test('input that is not a list of files is a problem, not a crash', () => {
  for (const files of [[null], [undefined], [7], ['x'], [{}], [{ name: 7, text: 7 }], [null, { name: 'game.wv', text: SMALL }], null, undefined, 'x', {}]) {
    const { game: made, problems: found } = compile(files);
    assert.equal(made, null);
    assert.ok(found.length > 0 && found.every((p) => typeof p.file === 'string' && typeof p.text === 'string' && p.line >= 1));
  }
  const { problems: found } = compile([{ name: 'game.wv', text: SMALL }, null]);
  assert.deepEqual(found, [{ file: 'file 2', line: 1, level: 'error', text: 'This file has no text.', scope: 'file' }]);
});

test('windows line ends and a byte mark change nothing', () => {
  const { game: same, problems: found } = compileOne(`\uFEFF${SMALL.replaceAll('\n', '\r\n')}`);
  assert.deepEqual(found, []);
  assert.deepEqual(same, compileOne(SMALL).game);
});

test('a loop that needs a better way back is marked by a code, and seen in its own file too', () => {
  const track = 'track "Open" { look: "Far away"\n straight 200\n straight 300 }';
  const [found] = compile([{ name: 'tracks.wv', text: track }], { alone: true }).problems;
  assert.deepEqual([found.code, found.line, found.scope], ['loop', 3, 'file']);
  const [other] = compile([{ name: 'tracks.wv', text: 'track "T" { look: L\n loop: no\n straight 20 }' }], { alone: true }).problems;
  assert.deepEqual([other.code, other.level], [undefined, 'error']);
});

// ---- Rewards, rivals, goals and paint ----

const RICH = `${SMALL}\nrewards { on: yes, coins: normal }`;
const last = RICH.split('\n').length;

test('rewards bring prices, goals, paint and rivals into the game, and nothing without them', () => {
  const { game: rich, problems: none } = compileOne(RICH);
  assert.deepEqual(none, []);
  assert.deepEqual(Object.keys(rich).filter((key) => !Object.hasOwn(compileOne(SMALL).game, key)).sort(), ['lines', 'paints', 'rewards', 'rivals']);
  assert.deepEqual([rich.rewards.pay, rich.rewards.prices], [[500, 375, 300, 250], [250, 600, 1200]]);
  assert.equal(rich.races[0].goals.length, 2);
  assert.deepEqual([rich.races[0].goal, rich.races[0].paint], [undefined, undefined], 'only the answers are in the game');
  assert.equal(rich.rivals.length, 8);
  for (const off of ['rewards { on: no }', 'rewards { on: no, coins: many }']) {
    assert.deepEqual(compileOne(`${SMALL}\n${off}`), compileOne(SMALL), off);
  }
  assert.deepEqual(compileOne(`${SMALL}\nrewards { }`).game, rich, 'normal is usual');
});

test('money that cannot be set gets the reason and the word to write', () => {
  const cases = [
    ['coins: 5000', /coins cannot be a number\..*all is bought after one race.*Write coins: many, normal or few/],
    ['coins: lots', /coins cannot be "lots"\. Write coins: many/], ['coins: "a lot"', /Write coins: many/], ['coins: little', /Write coins: few/],
    ['coins: none', /rewards \{ on: no \}/], ['coins: maney', /Did you mean many\?/],
    ['pay: 900', /"pay" cannot be set in rewards\..*Write coins: many for more/], ['prices: 10', /"prices" cannot be set/],
    ['cheap: yes', /"cheap" cannot be set/],
  ];
  for (const [text, said] of cases) {
    const errors = errorsOf(`${SMALL}\nrewards { ${text} }`);
    assert.equal(errors.length, 1, `${text}: ${JSON.stringify(errors)}`);
    assert.match(errors[0].text, said);
    assert.equal(errors[0].line, last);
  }
});

test('a rival has a car, a colour, a mood and words, and the words are cut and not refused', () => {
  const rival = (body) => compileOne(`${RICH}\nrival "Rex" { ${body} }`);
  const { game: rich, problems: none } = rival('car: "Comet", colour: #112233, mood: angry, says: "You are too slow."');
  assert.deepEqual(none, []);
  assert.deepEqual([rich.rivals[0].name, rich.rivals[0].colour, rich.rivals[0].mood, rich.rivals[0].says, rich.rivals[0].main], ['Rex', '#112233', 'angry', ['You are too slow.'], true]);
  const long = rival('says: "I will race you to the very end of the world and back again."');
  assert.ok(long.game);
  assert.ok(long.game.rivals[0].says[0] === 'I will race you to the very end of the');
  assert.deepEqual(long.problems.map(({ level, line }) => [level, line]), [['warn', last + 1]]);
  assert.match(long.problems[0].text, /says has 60 letters and the screen has room for 40/);
  assert.deepEqual(rival('says: "One. / Two / Three!"').game.rivals[0].says, ['One.', 'Two', 'Three!'], 'several, in turn');
  const [smile] = rival(`says: "${'a'.repeat(39)}\u{1F600}\u{1F600}"`).game.rivals[0].says;
  assert.equal(smile, 'a'.repeat(39), 'no half of a smile');
  assert.equal(rival('tag: "the fastest postman of the whole valley"').game.rivals[0].tag, 'the fastest postman of');
  for (const [body, text] of [
    ['mood: mad', /mood cannot be "mad"\. Write mood: angry/], ['mood: nice', /Write mood: friendly/], ['mood: angri', /Did you mean angry\?/],
    ['car: "Bike"', /no bikes yet.*body: buggy/i], ['car: "Comit"', /no car called "Comit"/], ['says: 7', /must be words in quotes/],
    ['says: "You\u202elose"', /says holds letters that cannot be seen/], ['tag: "a\u200bb"', /cannot be seen/],
  ]) {
    const errors = rival(body).problems.filter(({ level }) => level === 'error');
    assert.equal(errors.length, 1, `${body}: ${JSON.stringify(errors)}`);
    assert.match(errors[0].text, text);
  }
});

test('rivals work in a game without rewards, and two main ones are refused', () => {
  const { game: plain, problems: none } = compileOne(`${SMALL}\nrival "Rex" { mood: sly }`);
  assert.deepEqual(none, []);
  assert.deepEqual([plain.rivals[0].name, plain.rewards, plain.races[0].pace], ['Rex', undefined, undefined]);
  const [found, ...more] = errorsOf(`${SMALL}\nrival "Rex" { main: yes }\nrival "Ada" { main: yes }`);
  assert.deepEqual([more.length, found.line], [0, 13]);
  assert.match(found.text, /Only one rival can be the main one, and that is "Rex" already/);
  const second = compileOne(`${SMALL}\nrival "Rex" { mood: sly }\nrival "Ada" { main: yes }`).game.rivals;
  assert.deepEqual(second.filter(({ main }) => main).map(({ name }) => name), ['Ada']);
});

test('there are no bikes and trucks, and the way out is named', () => {
  for (const [body, text] of [['bike', /no bikes yet, only cars\. The nearest is body: buggy/], ['motorcycle', /no bikes/], ['truck', /height: high/],
    ['"sports bike"', /no bikes/], ['dirt_bike', /no bikes/], ['monster_truck', /no trucks/], ['"big van"', /no trucks/]]) {
    assert.match(mistake('body: wedge', `body: ${body}`).text, text);
  }
});

test('a race alone is refused with the reason, for nobody could lose it', () => {
  assert.match(mistake('rivals: 3', 'rivals: 0').text, /^rivals cannot be 0: alone nobody can lose.*write rivals: 1\.$/);
});

test('there is no chase yet, and the nearest thing is named', () => {
  for (const [from, to] of [
    ['kind: racing', 'kind: racing, mode: chase'], ['kind: racing', 'kind: racing, police: yes'], ['level: 0.3', 'level: 0.3, mode: "police chase"'], ['level: 0.3', 'level: 0.3, cops: 3'],
  ]) assert.match(mistake(from, to).text, /no chase and no police yet, only races\. The nearest is .*rival "Officer" \{ mood: angry/, to);
  assert.match(mistake('level: 0.3', 'level: 0.3, mode: drift').text, /"mode" is not known/);
});

test('a word for the mood of a rival is no advice for the mood of the music', () => {
  const [found] = errorsOf(`${SMALL}\nmusic { mood: angry }`);
  assert.match(found.text, /^mood cannot be "angry"\. Use one of: driving, bright, dark, dreamy, fierce\.$/);
});

test('rewards written as a line get the block to write', () => {
  for (const [text, wanted] of [['rewards: yes', 'rewards { on: yes }'], ['coins: many', 'rewards { on: yes, coins: many }'], ['help: no', 'rewards { on: yes, help: no }'],
    ['coins', 'rewards { on: yes, coins: many }'], ['help', 'rewards { on: yes, help: no }'], ['shop: no', 'rewards { on: yes, shop: no }'], ['flames: #112233', 'rewards { on: yes, flames: #4dff88 #ff4fd8 #ffc93d }'],
    ['coins: 900', 'rewards { on: yes, coins: many }']]) {
    const [found, ...more] = errorsOf(`${SMALL}\n${text}`);
    assert.deepEqual([more.length, found.line], [0, last]);
    assert.ok(found.text.endsWith(`Write ${wanted}`), found.text);
    assert.deepEqual(errorsOf(`${SMALL}\n${wanted}`), [], 'and that can be read');
  }
});

test('goals and paint of a race are those of the author, and what does not fit is told', () => {
  const race = (text, rest = 'rewards { on: yes }') => compileOne(`${SMALL.replace('level: 0.3', `level: 0.3, ${text}`)}\n${rest}`);
  assert.equal(race('goal: time').game.races[0].goals[0].kind, 'time');
  assert.deepEqual(race('paint: gold').game.paints[0], { name: 'Gold', colour: '#d9a520', race: 0, round: 1 });
  assert.equal(race('paint: #123456').game.paints[0].colour, '#123456');
  const two = `${SMALL.replace('level: 0.3', 'level: 0.3, paint: gold')}\nrace "Two" { track: "Ring", laps: 1, paint: #D9A520 }\nrewards { on: yes }`;
  assert.match(errorsOf(two)[0]?.text ?? '', /paint #d9a520 is already won in race "One"/i, 'the same colour under two names');
  assert.match(race('paint: golt').problems[0].text, /Did you mean gold\?.*#d9a520/);
  const wide = race('goal: no_walls', 'rewards { on: yes }');
  assert.equal(wide.game.races[0].goals[0].kind, 'no_walls');
  assert.match(race('goal: shortcuts').problems[0].text, /track "Ring" has none\. Add a piece such as fork left 200/);
  assert.equal(race('goal: beat_rival').game.races[0].goals[0].kind, 'beat_rival');
  const [alone] = race('goal: time', '').problems;
  assert.equal(alone.level, 'warn');
  assert.match(alone.text, /goal does nothing in a game without rewards\. Add this line to a file: rewards \{ on: yes, coins: normal \}/);
  assert.deepEqual(race('goal: time', 'rewards { on: no }').problems, []);
});

test('a file with rewards and rivals can be checked before the others are there', () => {
  const alone = (text) => compile([{ name: 'races.wv', text }], { alone: true }).problems;
  const race = 'race "One" { track: "Ring", goal: time, paint: gold }';
  for (const text of ['rewards { on: yes }', `${race}\nrewards { on: yes }\nrival "Rex" { car: "Comet" }`, `car "A" { stars: 0 }\n${race}\nrewards { on: yes }`,
    `${SMALL}\nrewards { on: yes }\nrival "Rex" { car: "Other" }`]) assert.deepEqual(alone(text), [], text);
  assert.equal(alone('rewards { pay: 7 }').length, 1);
});

test('the wish for a bike game with an angry rival and lots of coins can be written as the guide says', () => {
  const { game: made, problems: none } = compileOne(`${SMALL.replace('body: wedge', 'body: buggy').replace('level: 0.3', 'level: 0.3, paint: gold')}
rewards { on: yes, coins: many }
rival "Rex" { mood: angry }`);
  assert.deepEqual(none, []);
  assert.deepEqual([made.rewards.coins, made.rivals[0].mood, made.paints[0].name], ['many', 'angry', 'Gold']);
  assert.match(saysOf(made, made.rivals[0], 'says'), /!$/, 'hard words of its own');
});

test('what the referee knows and no screen or driver does yet cannot be written', () => {
  const fields = ['rules', 'clock', 'score', 'lives', 'out', 'end', 'rank', 'par', 'roles', 'sides', 'start', 'things', 'like'];
  for (const field of fields) {
    const { game, problems } = compileOne(SMALL.replace(/^(race "[^"]*" \{)/m, `$1 ${field}: 3,`));
    assert.equal(game, null, field);
    assert.ok(problems.some(({ level, text }) => level === 'error' && text.includes(`"${field}"`)), `${field}: ${problems.map(({ text }) => text)}`);
  }
});
