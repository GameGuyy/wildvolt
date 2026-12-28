// The words `style` and `screen`, the three complete styles, and what `play screens` finds in them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import section from '../../../dist/racing.section.mjs';
import { compile } from '../rules/lang.mjs';
import { placeScreen } from '../../../core/kit/screens.mjs';
import { buildersOf, judgeScreens } from '../kit/screens.mjs';
import { makeFinder } from '../kit/source.mjs';
import { carPicture } from '../kit/scene.mjs';
import { SCREENS, STYLES } from '../ui/styles.mjs';
import { finishScreen } from '../ui/finish.mjs';
import { lapText, playingScreen, secondsOn } from '../ui/playing.mjs';
import { resultText } from '../ui/text.mjs';
import { contrast, paletteOf } from '../../../core/ui/style.mjs';
import { inkOn } from '../../../core/ui/skin.mjs';
import { walk } from '../../../core/ui/layout.mjs';
import { files } from './sample.mjs';
import { files as plain } from './old/old.mjs';

const withLines = (text) => [...files, { name: 'style.wv', text }];
const made = (text) => compile(withLines(text));
const said = (text) => made(text).problems.map((one) => `${one.level} ${one.line} ${one.text}`);

test('a green car is green from the front and from behind in the pictures of the kit, whatever its body', () => {
  const [wide, high] = [320, 180];
  const { cars: [car] } = compile(files).game;
  for (const body of ['wedge', 'coupe', 'muscle', 'rally', 'hyper', 'buggy']) {
    for (const turn of [0, 0.75, Math.PI]) {
      const pixels = carPicture(wide, high, { ...car, body, paint: '#1fae4a', stripe: 'none', trim: '#15161c', spoiler: 'none' }, turn);
      let [green, red, white] = [0, 0, 0];
      for (let i = 0; i < pixels.length; i += 3) {
        const [r, g, b] = pixels.subarray(i, i + 3);
        const row = Math.floor(i / 3 / wide);
        if (g > r + 25 && g > b + 25) green++;
        else if (r > g + 50 && r > b + 50) red++;
        else if (row > high * 0.45 && Math.min(r, g, b) > 215) white++;
      }
      assert.ok(green > 1500 && red < green * 0.12 && white < green * 0.12, `${body} from ${turn}: ${green} green, ${red} red, ${white} white`);
    }
  }
});

test('no panel colour of paper leaves words that are hard to read, whatever the lines are drawn with', () => {
  const steps = ['00', '66', 'aa', 'ff'];
  for (const r of steps) for (const g of steps) for (const b of steps) for (const second of ['#2f7fc4', '#000000', '#ffffff', '#ffd23f', '#e02020']) {
    const style = { ...STYLES.paper.usual, base: 'paper', surface: 'paper', panel: `#${r}${g}${b}`, second };
    const p = paletteOf(style);
    const worst = Math.min(...inkOn(style, p, 'panel')[1].map((ground) => contrast(p.ink, ground)));
    assert.ok(worst >= 4.5, `${style.panel} with ${second}: ${worst}`);
  }
});

test('the pictures show the way to steer that the game has', () => {
  const shown = (steer) => {
    const screen = placeScreen(made(`controls { steer: ${steer} }`).game, 'playing', buildersOf(made(`controls { steer: ${steer} }`).game).playing, [800, 360], '#35e0ff');
    const box = screen.placed.parts.find(({ name }) => name === 'steering').node;
    return box.kids.filter(({ other }) => !other).map(({ id }) => id);
  };
  assert.deepEqual([shown('buttons'), shown('drag'), shown('tilt')], [['left', 'right'], ['slide'], []]);
});

test('what is cut off is blamed on what the author can change', () => {
  const told = (text) => { const files = [...plain, { name: 'style.wv', text }]; return section.screens(compile(files).game, files).findings.map((one) => one.text).join('\n'); };
  assert.match(told('style { base: chrome }\nscreen menu { race: L }'), /is cut off when .*Give race the size M -> "style.wv" line 2/);
});

test('a game without these words has the first style, all filled in', () => {
  const { game, problems } = compile(files);
  assert.deepEqual(problems, []);
  assert.equal(game.style.base, 'street');
  assert.ok(Object.entries(game.style).every(([key, value]) => value !== undefined && (value !== null || key === 'accent' || key === 'stars')));
  assert.deepEqual(Object.keys(game.screens), ['start', 'menu', 'playing', 'pause', 'finish']);
});

test('single lines change a complete style, and nothing else of the game', () => {
  const { game, problems } = made('style { base: paper, accent: #0055aa, corners: pill }\nscreen playing { speed: bottom L, map: under speed, clock: off }\nscreen finish { arrange: podium }');
  assert.deepEqual(problems, []);
  assert.equal(game.style.surface, 'paper');
  assert.equal(game.style.accent, '#0055aa');
  assert.equal(game.style.corners, 'pill');
  assert.equal(game.style.letters, STYLES.paper.usual.letters);
  assert.deepEqual(game.screens.playing.places, { speed: { place: 'bottom', size: 'L' }, map: { place: { under: 'speed' }, size: null }, clock: { place: 'off', size: null } });
  assert.equal(game.screens.finish.arrange, 'podium');
  assert.equal(game.screens.menu.arrange, 'stack');
  const plain = compile(files).game;
  for (const key of ['cars', 'tracks', 'races', 'looks', 'music']) assert.deepEqual(game[key], plain[key], key);
});

test('a number that is too large is taken as the largest, and a part that is needed stays, each with a note', () => {
  const { game, problems } = made('style {\n  border: 40\n}\nscreen playing {\n  steering: off\n}');
  assert.equal(game.style.border, 6);
  assert.equal(game.screens.playing.places.steering, undefined);
  assert.deepEqual(problems.map(({ level, line }) => [level, line]), [['note', 2], ['note', 5]]);
});

test('a wrong word is told with the right ones', () => {
  assert.deepEqual(said('style { letters: bubbly }'), ['error 1 letters cannot be "bubbly". Use one of: narrow, wide, round, thin, stencil, hand.']);
  assert.match(said('screen plying { }')[0], /There is no screen "plying"\. Did you mean playing\?/);
  assert.match(said('screen playing { sped: top }')[0], /Did you mean speed\?/);
  assert.match(said('style { }\nstyle { base: paper }')[0], /^error 2/);
});

test('`place` is another word for `look`', () => {
  const swapped = files.map(({ name, text }) => ({ name, text: text.replace(/^look /gm, 'place ').replace(/\blook:/g, 'place:') }));
  assert.notDeepEqual(swapped, files);
  assert.deepEqual(compile(swapped), compile(files));
});

test('the complete styles differ in more than colour', () => {
  const all = Object.values(STYLES);
  for (const [name, of] of Object.entries({
    surface: (s) => s.surface, letters: (s) => s.usual.letters, corners: (s) => s.usual.corners, motion: (s) => s.usual.motion, taps: (s) => s.usual.taps,
    start: (s) => s.screens.start.arrange, menu: (s) => s.screens.menu.arrange, pause: (s) => s.screens.pause.arrange, finish: (s) => s.screens.finish.arrange,
    playing: (s) => JSON.stringify(s.screens.playing),
  })) assert.equal(new Set(all.map(of)).size, all.length, name);
});

test('no complete style has a finding, with the sample and with the starter', () => {
  for (const base of Object.keys(STYLES)) {
    const style = { name: 'style.wv', text: `style { base: ${base} }` };
    for (const all of [withLines(style.text), [...section.starter('A Rather Long Name for a Game').filter(({ name }) => name !== 'style.wv'), style]]) {
      const { game } = compile(all);
      assert.deepEqual(section.screens(game, all).findings, [], base);
    }
  }
});

test('any part may be off while any other has a place or a size, in every style and both ways', () => {
  for (const base of Object.keys(STYLES)) {
    const { game } = made(`style { base: ${base} }`);
    for (const name of ['menu', 'playing']) {
      const parts = Object.entries(SCREENS[name].parts);
      for (const [off] of parts.filter(([, stays]) => !stays)) {
        for (const [other] of parts.filter(([part]) => part !== off)) {
          for (const own of [{ size: 'L' }, { size: 'S' }, { place: 'left' }, { place: { under: off } }, { place: { beside: off }, size: 'L' }]) {
            game.screens[name].places = { [off]: { place: 'off', size: null }, [other]: { place: null, size: null, ...own } };
            for (const size of [[800, 360], [360, 800]]) {
              const { placed } = placeScreen(game, name, buildersOf(game, false)[name], size);
              const what = `${base} ${name} { ${off}: off, ${other}: ${JSON.stringify(own)} } ${size}`;
              assert.ok(placed.parts.every(({ box }) => box?.every(Number.isFinite)), what);
              assert.ok(!placed.parts.some((part) => part.name === off), what);
            }
          }
        }
      }
    }
  }
});

test('the names a game has given are found at their own line, and a colour once', () => {
  const files2 = files.map(({ name, text }) => ({ name, text: text.replace(/^(car )"Comet"/m, '$1"Comet ★"').replace(/"Comet"/g, '"Comet ★"') }));
  const { game, problems } = compile(files2);
  assert.deepEqual(problems.filter(({ level }) => level === 'error'), []);
  const { findings, notes } = section.screens(game, files2);
  assert.deepEqual(findings, []);
  assert.equal(notes.length, 1);
  const { name, text } = files2.find((file) => /^car "Comet ★"/m.test(file.text));
  const line = text.split('\n').findIndex((one) => one.startsWith('car "Comet ★"')) + 1;
  assert.ok(notes[0].text.endsWith(`-> ${JSON.stringify(name)} line ${line}`), notes[0].text);
});

test('any colours give a game without a finding: the kit takes the ink that can be read', () => {
  for (const base of Object.keys(STYLES)) for (const panel of ['#7a4fb0', '#808080', '#ff66cc', '#d04040']) {
    const { game } = made(`style { base: ${base}, panel: ${panel}, accent: ${panel} }`);
    assert.deepEqual(section.screens(game, files).findings, [], `${base} ${panel}`);
  }
});

test('words over the open game are strong enough in every style with all letters', () => {
  for (const base of Object.keys(STYLES)) for (const letters of ['narrow', 'wide', 'round', 'thin', 'stencil', 'hand']) {
    const { game } = made(`style { base: ${base}, letters: ${letters} }`);
    assert.deepEqual(section.screens(game, files).findings, [], `${base} ${letters}`);
  }
});

test('the large button of every screen has the heavier letters', () => {
  for (const base of Object.keys(STYLES)) {
    const { game } = made(`style { base: ${base}, letters: thin }`);
    for (const [name, build] of Object.entries(buildersOf(game, false))) {
      for (const part of placeScreen(game, name, build, [800, 360]).placed.parts) {
        for (const [node, above] of walk(part.node)) {
          if (node.text !== undefined && above.some((box) => box.skin === 'main' && box.press !== 'steering')) assert.equal(node.look.face, 'text', `${base} ${name} ${node.text}`);
        }
      }
    }
  }
});

test('large buttons never lie on the car: there they get smaller, and the author is told', () => {
  for (const base of Object.keys(STYLES)) {
    const text = `style { base: ${base} }\nscreen playing {\n  buttons: L\n}`;
    const { findings, notes } = section.screens(made(text).game, withLines(text));
    assert.deepEqual(findings, [], base);
    assert.match(notes.map((one) => one.text).join('\n'), /buttons is L but there is only room for [MS] when a small phone is held upright -> "style\.wv" line 3/, base);
  }
});

test('after a race without stars the large button is Again, and the player stands on the podium at any place', () => {
  const { game } = made('style { base: chrome }');
  const finish = (base, end) => {
    game.style = { ...game.style, base };
    game.screens.finish = { ...game.screens.finish, arrange: STYLES[base].screens.finish.arrange };
    const { placed } = placeScreen(game, 'finish', (about) => finishScreen(about, { result: resultText(game.words, {}, 80), race: 'First', news: [], hasNext: true, ...end }), [800, 360]);
    return placed.parts.flatMap((part) => [...walk(part.node)].map(([node]) => node));
  };
  const three = [1, 2, 3].map((place) => ({ place, name: `Rival ${place}` }));
  for (const base of Object.keys(STYLES)) {
    const large = (end) => finish(base, end).filter((node) => node.skin === 'main').map((node) => node.press);
    assert.deepEqual(large({ place: 4, stars: 0, podium: [...three, { place: 4, me: true }] }), ['again'], base);
    assert.deepEqual(large({ place: 2, stars: 2, podium: [three[0], { place: 2, me: true }, three[2]] }), ['next'], base);
  }
  for (const place of [1, 2, 3, 4, 6]) {
    const podium = [...three.map((one) => (one.place === place ? { place, me: true } : one)), ...(place > 3 ? [{ place, me: true }] : [])];
    const texts = finish('chrome', { place, stars: 1, podium }).map((node) => node.text);
    assert.ok(texts.includes(`You ${place}`) || (texts.includes('You') && texts.includes(String(place))), `${place}: ${texts}`);
  }
});

test('a race shows what is true for it: no place alone, laps without an end, and the seconds that are left', () => {
  const { game } = made('');
  const race = (more) => ({ time: 5.4, clock: 2.57, cars: [{ finishedAt: 0 }], rules: { end: [{ when: 'done' }] }, ...more });
  assert.deepEqual([race(), race({ cars: [{ finishedAt: 4 }] }), race({ rules: { clock: { from: 8 }, end: [] } }), race({ rules: { end: [{ when: 'out' }, { when: 'time', at: 60 }] } }), race({ time: 61, rules: { end: [{ when: 'time', at: 60 }] } })].map(secondsOn), [5.4, 4, 2.57, 54.6, 0]);
  assert.deepEqual([[1, 1], [2, 3], [4, Infinity]].map(([lap, laps]) => lapText(game.words, lap, laps)), ['Sprint', 'Lap 2/3', 'Lap 4']);
  const now = { place: 1, lap: 'Lap 1/3', clock: '0:41.7', speed: 200, nitro: 0.5, track: null, dots: () => {} };
  for (const base of Object.keys(STYLES)) for (const size of [[800, 360], [667, 320], [360, 800], [360, 640]]) {
    const { game: own } = made(`style { base: ${base} }`);
    const partsWith = (cars, places = own.screens.playing.places) => {
      const { placed } = placeScreen(own, 'playing', (about) => playingScreen(about, { ...now, cars }, places), size);
      assert.deepEqual(placed.clashes, [], `${base} ${size} ${cars}`);
      return placed.parts.map(({ name }) => name);
    };
    assert.ok(partsWith(2).includes('place'));
    for (const places of [undefined, { place: { place: 'top' } }]) {
      const alone = partsWith(1, places);
      assert.ok(!alone.includes('place') && alone.includes('lap') && alone.includes('map'), `${base} ${size}: ${alone}`);
    }
  }
});

test('a bad place is found with its file and line', () => {
  const text = 'screen playing {\n  buttons: bottom_left\n  map: bottom L\n  speed: bottom L\n  place: bottom L\n}';
  const found = section.screens(made(text).game, withLines(text)).findings.map((one) => one.text);
  assert.ok(found.some((one) => /same thumb.*-> "style\.wv" line 2$/.test(one)), found.join('\n'));
  assert.ok(found.some((one) => /cover.* the player's car.*-> "style\.wv" line [3-5]$/.test(one)), found.join('\n'));
});

test('the screens are drawn fast, and the same each time', () => {
  const { game } = made('style { base: chrome }');
  const start = process.cpuUsage(); // other tests run at the same time, so not the clock
  const pictures = section.screens(game, files).pictures.map(({ draw }) => draw(Date.now() + 60000));
  const { user } = process.cpuUsage(start);
  assert.ok(user < 10_000_000, `${user / 1e6} s`);
  assert.deepEqual(pictures.map(({ whole }) => whole), [true, true]);
  const again = section.screens(game, files).pictures[0].draw(Date.now() + 60000);
  assert.ok(again.png.equals(pictures[0].png));
  const late = section.screens(game, files).pictures.map(({ draw }) => draw(Date.now() - 1));
  assert.deepEqual(late.map(({ whole }) => whole), [false, false]);
  assert.match(late[0].about, /^start with the phone held sideways.*no time for more$/);
});

// Bytes of a finished game. Raise this only for something the player gets.
const MOST = { 'without rewards': 306_000, 'with rewards': 328_000 };
test('a game is one file and stays light, with any style', () => {
  for (const base of Object.keys(STYLES)) {
    for (const [what, all] of [['without rewards', plain], ['with rewards', files]]) {
      const { game } = compile([...all, { name: 'style.wv', text: `style { base: ${base} }` }]);
      assert.equal(Boolean(game.rewards), what === 'with rewards');
      const size = Buffer.byteLength(section.page(game, { gameId: 'sample', version: 1 }));
      if (process.env.TELL) console.log(`${base} ${what}: ${size}`);
      assert.ok(size < MOST[what], `${base} ${what}: ${size} bytes`);
    }
  }
  assert.ok(readFileSync(new URL('../../../dist/racing.html', import.meta.url)).length < MOST['with rewards']);
});

test('what is wrong with the title names the line of the game block', () => {
  const title = 'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW ★';
  const long = files.map(({ name, text }) => ({ name, text: text.replace(/^game "[^"]*"/m, `game "${title}"`) }));
  const { game } = compile(long);
  assert.equal(game.title, title);
  const { findings, notes } = section.screens(game, long);
  const at = long.findIndex(({ text }) => text.includes(title));
  const line = long[at].text.split('\n').findIndex((one) => one.includes(title)) + 1;
  const about = [...findings, ...notes].filter(({ text }) => text.includes('WWW'));
  assert.ok(findings.some(({ text }) => /WWW.*cut off/.test(text)) && notes.some(({ text }) => text.includes('★')), 'both kinds are found');
  for (const { text } of about) assert.ok(text.endsWith(`-> "${long[at].name}" line ${line}`), text);
});

test('the driving buttons keep their corners whatever the author puts there, and the author is told', () => {
  for (const base of Object.keys(STYLES)) {
    for (const part of ['speed', 'map', 'place', 'lap']) {
      for (const [corner, pads] of [['bottom_right', 'buttons'], ['bottom_left', 'steering']]) {
        const text = `style { base: ${base} }\nscreen playing {\n  ${part}: ${corner} L\n}`;
        const { game } = made(text);
        for (const size of [[800, 360], [667, 320], [360, 800], [360, 640]]) {
          const boxOf = (of) => placeScreen(of, 'playing', buildersOf(of, false).playing, size).placed.parts.find(({ name }) => name === pads).box;
          const [now, usual] = [boxOf(game), boxOf(made(`style { base: ${base} }`).game)];
          assert.equal(Math.round(now[1] + now[3]), Math.round(usual[1] + usual[3]), `${base} ${part} ${corner} ${size}`);
        }
        const { notes } = section.screens(game, withLines(text));
        assert.ok(notes.some((one) => new RegExp(`${part} makes way for ${pads}.*style\\.wv" line 3`).test(one.text)), `${base} ${part}: ${notes.map((one) => one.text)}`);
      }
    }
  }
});

test('where a number has no room beside large buttons, the buttons get smaller', () => {
  for (const base of Object.keys(STYLES)) {
    for (const buttons of ['S', 'M', 'L']) {
      const { game } = compile(withLines(`style { base: ${base} }\ncontrols { buttons: ${buttons} }`));
      for (const size of [[653, 280], [700, 280], [568, 320]]) assert.deepEqual(placeScreen(game, 'playing', buildersOf(game).playing, size).placed.clashes, [], `${base} ${buttons} ${size}`);
    }
  }
});

test('the buttons after a race stay in their corner for every place', () => {
  const { game } = made('style { base: chrome }');
  for (const size of [[800, 360], [844, 390], [667, 320]]) {
    for (let place = 1; place <= 6; place++) {
      const podium = [1, 2, 3].map((n) => ({ place: n, name: 'Sand Hopper', me: n === place }));
      const end = { place, result: resultText(game.words, {}, 80), stars: place < 4 ? 4 - place : 0, race: 'Harbour Run', news: ['New best time!'], hasNext: true, podium: place > 3 ? [...podium, { place, me: true }] : podium };
      const { placed } = placeScreen(game, 'finish', (about) => finishScreen(about, end), size);
      assert.deepEqual(placed.clashes, [], `${size} ${place}`);
      const { box } = placed.parts.find(({ name }) => name === 'do');
      assert.ok(box[1] + box[3] >= size[1] - 14, `${size} ${place}: ${box}`);
      const texts = placed.parts.flatMap(({ node }) => [...walk(node)].map(([one]) => one)).filter(({ text }) => text !== undefined);
      if (place > 3) assert.ok(texts.some(({ text }) => text === `You ${place}`), 'the player is named');
      for (const { px } of texts.filter(({ text }) => text === 'Sand Hopper')) assert.ok(px >= 13, `${size}: ${px}`);
    }
  }
});

test('a size that the author asked for is named when its text does not fit', () => {
  const text = 'style { base: chrome }\nwords { race: "WWWWWWWW" }\nscreen menu {\n  race: L\n}';
  const { findings } = section.screens(made(text).game, withLines(text));
  for (const one of findings) assert.doesNotMatch(one.text, /add a (line|block)/);
});

test('a large speed never touches the car: it goes above it, at every size, or gets smaller with a warning', () => {
  for (const base of Object.keys(STYLES)) {
    for (const lines of ['speed: L', 'speed: bottom L']) {
      const { game } = compile(withLines(`style { base: ${base} }\nscreen playing { ${lines} }`));
      for (const [w, h] of [[568, 320], [667, 320], [667, 375], [800, 360], [915, 412], [1024, 768], [1280, 720]]) {
        const { box: [x, y, wide, high] } = placeScreen(game, 'playing', buildersOf(game).playing, [w, h]).placed.parts.find(({ name }) => name === 'speed');
        // The wheels come down to 0.77 of the height.
        assert.ok(x > w * 0.58 || x + wide < w * 0.42 || y >= h * 0.77 || y + high <= h * 0.5, `${base} ${lines} ${w}x${h}: ${[x, y, wide, high].map(Math.round)}`);
      }
    }
  }
  const told = (text) => { const all = withLines(text); return judgeScreens(compile(all).game, makeFinder(all)).findings; };
  assert.deepEqual(told('screen playing { speed: L }'), []);
  const none = told('style { base: chrome }\nscreen playing {\n  speed: bottom L\n}').find(({ text }) => /touch the player's car/.test(text));
  assert.equal(none?.level, 'WARN');
  assert.match(none.text, /speed is L, which would touch the player's car, and there is only room for M when .* Give speed the size M, or another place -> "[^"]+" line \d+$/);
  // Beside the car it gets smaller for want of room, which is only a note.
  assert.equal(told('style { base: chrome }\nscreen playing { speed: L }').find(({ text }) => /touch the player's car/.test(text)), undefined);
});
