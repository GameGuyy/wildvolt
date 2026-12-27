// The parts of core/ui, the letters and the findings, with a style and a screen of the test's own.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { simpler } from '../build/outlines.mjs';
import { fillPage, onlyUsed } from '../fill.mjs';
import { fontsFor, letterStyles, measurer } from '../kit/fonts.mjs';
import { missingIn, stemOf, widthOf, writeFont } from '../kit/letters.mjs';
import { Painting } from '../kit/draw.mjs';
import { drawScreen, placeScreen, screenFindings, SIZES } from '../kit/screens.mjs';
import { isTall, Layout, placeParts, SWIPE, unitFor } from '../ui/layout.mjs';
import { inkOf, shapesOf } from '../ui/paint.mjs';
import { button, col, placedAs, say } from '../ui/parts.mjs';
import { skin } from '../ui/skin.mjs';
import { contrast, LETTERS, paletteOf, PLAIN, READABLE, styleNotes, typeOf, wholeStyle } from '../ui/style.mjs';

const STYLE = { ...PLAIN, letters: 'narrow' };
const place = (parts, [w, h] = SIZES.wide, style = STYLE, safe) => placeParts(new Layout(style, unitFor(w, h), measurer(fontsFor(style))), parts, { w, h, safe });
const box = (name, where, w = 100, h = 40, more = {}) => ({ name, place: where, make: () => ({ w, h, skin: 'tag' }), ...more });
const boxes = (placed) => Object.fromEntries(placed.parts.map(({ name, box: b }) => [name, b]));
const apart = ([ax, ay, aw, ah], [bx, by, bw, bh]) => ax + aw <= bx || bx + bw <= ax || ay + ah <= by || by + bh <= ay;

describe('colours', () => {
  test('contrast is counted as in the rules for readable pages', () => {
    assert.equal(contrast('#000000', '#ffffff'), 21);
    assert.equal(contrast('#777777', '#777777'), 1);
    assert.ok(Math.abs(contrast('#767676', '#ffffff') - 4.54) < 0.01);
  });

  test('whatever colours are asked for, text on them can be read', () => {
    const levels = ['00', '55', 'aa', 'ff'];
    for (const surface of ['glass', 'paper', 'metal']) {
      for (const r of levels) for (const g of levels) for (const b of levels) {
        for (const other of ['#ffffff', '#101010', '#7f7f7f', '#ff8800']) {
          const p = paletteOf({ ...STYLE, surface, panel: `#${r}${g}${b}`, accent: other, panel_see: 0.2 });
          const name = `${surface} #${r}${g}${b} ${other}`;
          assert.ok(contrast(p.ink, p.panel) >= READABLE, `ink on ${name}`);
          assert.ok(contrast(p.onAccent, p.button.fill) >= READABLE, `on the button of ${name}`);
          assert.ok(contrast(p.accentInk, p.panel) >= READABLE, `bright text on ${name}`);
          assert.ok(contrast(p.dim, p.panel) >= READABLE, `quiet text on ${name}`);
        }
      }
    }
  });

  test('the ink of every box can be read on what is really painted there, whatever colours are asked for', () => {
    const levels = ['00', '7a', 'ff'];
    const colours = [...levels.flatMap((r) => levels.flatMap((g) => levels.map((b) => `#${r}${g}${b}`))), '#d3172a', '#cf5f1a', '#5555aa', '#55aa55'];
    const weak = {};
    for (const [surface, corners] of [['glass', 'cut'], ['paper', 'round'], ['metal', 'pill']]) {
      for (const [panel, accent] of [...colours.map((one) => [one, '#d3172a']), ...colours.map((one) => [one === '#7a7a7a' ? '#0b0d14' : '#cfd5dc', one])]) {
        const style = { ...STYLE, surface, corners, panel, accent, panel_see: 0.7 };
        const about = { style, p: paletteOf(style), unit: 1 };
        for (const [name, on] of [['panel'], ['card'], ['tag'], ['quiet'], ['icon'], ['plate'], ['hint'], ['said'], ['main'], ['pad'], ['pad', true], ['quiet', true], ['step'], ['step', true]]) {
          for (const ink of name === 'main' || on ? [undefined] : [undefined, 'dim', 'accentInk']) {
            // Where the words stand: on a pad in the middle, on a step under its top, on what is said over its line.
            const [w, h, top] = name === 'pad' ? [80, 80, 32] : name === 'step' ? [80, 50, 22] : name === 'said' ? [80, 60, 16] : [80, 40, 12];
            const box = { box: [0, 0, w, h], skin: name, on, way: name === 'pad' ? 'small' : undefined };
            const { colour } = inkOf({ ink }, [box], about);
            for (const behind of ['#ffffff', '#000000']) {
              const painting = new Painting(w, h);
              painting.box(0, 0, w, h, behind);
              for (const shape of shapesOf(box, about).back) painting.shape(shape, 0, 0);
              const seen = [];
              for (let y = top; y < top + 18; y += 2) for (let x = 24; x < 56; x += 4) { const i = (y * w + x) * 3; seen.push(contrast(colour, `#${[...painting.pixels.subarray(i, i + 3)].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`)); }
              // Without the few points of a thin line.
              const least = seen.sort((a, b) => a - b)[Math.floor(seen.length * 0.12)];
              if (least < READABLE - 0.12) (weak[`${surface} ${name}${on ? ' on' : ''} ${ink ?? ''}`] ??= []).push(`${panel} ${accent} ${least.toFixed(1)}`);
            }
          }
        }
      }
    }
    assert.deepEqual(Object.entries(weak).map(([what, list]) => `${what}: ${list.length}, such as ${list[0]}`), []);
  });

  test('a colour that somebody names is seen as it is: an edge or another ink helps, never another colour', () => {
    const colours = ['#e02020', '#ff0000', '#ff5fa8', '#ffd23f', '#2fd07a', '#1f4fd8', '#0b0d14', '#ffffff', '#8a3ffc', '#fbf2dc'];
    for (const surface of ['glass', 'paper', 'metal']) for (const panel of [...colours, '#cfd5dc']) for (const accent of colours) {
      const p = paletteOf({ ...STYLE, surface, accent, panel });
      const label = `${accent} on ${panel} ${surface}`;
      const same = (a, b) => [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 26);
      assert.ok(same(p.button.fill, accent), `${label}: ${p.button.fill}`);
      assert.ok(contrast(p.button.ink, p.button.fill) >= READABLE, label);
      if (accent !== panel) assert.ok(p.accent === accent || contrast(accent, panel) < 1.25, `${label}: ${p.accent}`);
      assert.ok(contrast(accent, panel) >= 2.9 || p.seam === p.ink, `${label} has no edge`);
    }
    // Red words on blue would become pink ones: they have the ink of the panel.
    const p = paletteOf({ ...STYLE, accent: '#e02020', panel: '#1f4fd8' });
    assert.deepEqual([p.button.fill, p.accentInk, p.seam], ['#e02020', p.ink, p.ink]);
    const main = (surface) => skin({ ...STYLE, surface }, paletteOf({ ...STYLE, surface, accent: '#e02020', panel: '#1f4fd8' }), 'main', 300, 52, 1);
    for (const surface of ['glass', 'metal']) assert.ok(main(surface).some(({ stroke, width }) => stroke === p.ink && width === 2), surface);
    assert.deepEqual(styleNotes({ ...STYLE, accent: '#e02020', panel: '#1f4fd8', panel_see: 1 }), []);
    assert.match(styleNotes({ ...STYLE, surface: 'paper', accent: '#fbf2dc', panel: '#fbf2dc', panel_see: 1 }).map(({ text }) => text).join(), /accent #fbf2dc is the panel colour/);
  });

  test('the colour of the stars is the second one that the author names, or their own', () => {
    const bases = { one: { surface: 'glass', usual: { ...STYLE, second: '#2f7fc4', accent: null } } };
    const of = (given) => {
      const style = wholeStyle(given, bases);
      const { gold } = paletteOf(style);
      const [[{ fill }]] = shapesOf({ kind: 'stars', all: 3, won: 1, box: [0, 0, 60, 20] }, { style, p: paletteOf(style), unit: 1 }).stars;
      assert.equal(fill, gold);
      return gold;
    };
    assert.deepEqual([of(null), of({ second: '#8a3ffc' }), of({ stars: '#ff5fa8' }), of({ second: '#8a3ffc', stars: '#ff5fa8' })], ['#ffcf33', '#8a3ffc', '#ff5fa8', '#ff5fa8']);
    // One that is lost on the panel has an edge.
    const style = wholeStyle({ stars: '#401060', panel: '#0b0d14' }, bases);
    assert.ok(shapesOf({ kind: 'stars', all: 3, won: 1, box: [0, 0, 60, 20] }, { style, p: paletteOf(style), unit: 1 }).stars[0].some(({ stroke }) => stroke));
    // Where even that is not enough it is filled lighter too, but stays the colour that was asked for. Paper has its ink.
    const fillOn = (surface, panel, stars = '#8a3ffc') => paletteOf(wholeStyle({ stars, panel }, { one: { surface, usual: { ...STYLE, second: '#2f7fc4', accent: null } } })).gold;
    for (const surface of ['glass', 'metal']) {
      const fill = fillOn(surface, '#1746c9');
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(fill.slice(i, i + 2), 16));
      assert.ok(contrast(fill, '#1746c9') >= 2 && b > r && r > g, `${surface} ${fill}`);
      assert.equal(fillOn(surface, '#0b0d14'), '#8a3ffc');
    }
    assert.equal(fillOn('paper', '#ffffff', '#ffe95c'), '#ffe95c');
  });

  test('a panel is only as clear as its text allows, over a white and a black game', () => {
    assert.ok(paletteOf({ ...STYLE, panel_see: 0.2 }).see > 0.5);
    assert.equal(paletteOf({ ...STYLE, panel_see: 0.95 }).see, 0.95);
  });

  test('what a game does not say comes from the complete style', () => {
    const bases = { one: { surface: 'glass', usual: { panel: '#111111', border: 0 } }, two: { surface: 'paper', usual: { panel: '#eeeeee', border: 2 } } };
    assert.deepEqual(wholeStyle(null, bases), { base: 'one', surface: 'glass', text: 'M', stars: null, panel: '#111111', border: 0 });
    assert.deepEqual(wholeStyle({ base: 'two', border: 5, panel: null }, bases), { base: 'two', surface: 'paper', text: 'M', stars: null, panel: '#eeeeee', border: 5 });
  });
});

describe('places', () => {
  test('parts that share a place stand in a column, and one can hang on another', () => {
    const { a, b, c, d } = boxes(place([box('a', 'top_left'), box('b', 'top_left'), box('c', { beside: 'a' }), box('d', { under: 'b' })]));
    assert.ok(a[1] + a[3] <= b[1] && a[0] === b[0]);
    assert.ok(c[0] >= a[0] + a[2] && c[1] === a[1]);
    assert.ok(d[1] >= b[1] + b[3]);
  });

  test('nothing lies on anything, inside the screen and clear of a notch, for every place and both ways to hold a phone', () => {
    const places = ['top_left', 'top', 'top_right', 'left', 'middle', 'right', 'bottom_left', 'bottom', 'bottom_right'];
    for (const [w, h] of [...Object.values(SIZES), [568, 320], [1280, 720], [412, 915]]) {
      const placed = place(places.map((where) => box(where, where, 90, 50)), [w, h], STYLE, [40, 0, 0, 44]);
      assert.deepEqual(placed.clashes, []);
      const all = placed.parts.map((part) => part.box);
      all.forEach((one, i) => {
        assert.ok(one[0] >= 43 && one[1] >= 39 && one[0] + one[2] <= w && one[1] + one[3] <= h, `${places[i]} at ${one} in ${w}x${h}`);
        for (const other of all.slice(i + 1)) assert.ok(apart(one, other), `${one} on ${other} in ${w}x${h}`);
      });
    }
  });

  test('what a thumb holds stays off the edges, where a swipe leaves the game', () => {
    const { steer } = boxes(place([box('steer', 'bottom_left', 160, 80, { held: 'steer' })]));
    assert.ok(steer[0] >= SWIPE);
  });

  test('S, M and L are sizes; without room a part gets smaller; what then still does not fit is told', () => {
    const wide = (size) => boxes(place([box('a', 'top', 100, 40, { size })])).a[2];
    assert.ok(wide('S') < wide('M') && wide('M') < wide('L'));
    const shrunk = place([box('a', 'top', 300, 220), box('b', 'bottom', 300, 220)]);
    assert.ok(shrunk.parts.some(({ size }) => size === 'S'));
    const never = place([box('a', 'top', 300, 340), box('b', 'bottom', 300, 340)]);
    assert.equal(never.clashes.length, 1);
    assert.deepEqual([...never.clashes[0].parts, ...never.clashes[0].with].sort(), ['a', 'b']);
  });

  test('a part that is off is gone, and one that hangs on it or on itself goes home', () => {
    const placed = place([box('a', 'off'), box('b', { under: 'a' }, 90, 40, { home: 'left' }), box('c', { under: 'd' }), box('d', { under: 'c' })]);
    assert.deepEqual(placed.parts.map(({ name }) => name), ['b', 'c', 'd']);
    assert.ok(placed.parts.every((part) => part.box.every(Number.isFinite)));
    assert.ok(boxes(placed).b[0] < 100);
    // Its home is gone too: then it takes the place of what is off.
    const [bar] = place([box('speed', 'off', 100, 40, { home: { under: 'pause' } }), box('bar', { under: 'speed' }, 100, 40, { home: { under: 'speed' } }), box('pause', 'top_right')]).parts;
    assert.ok(bar.box[0] > 600 && bar.box[1] > 40, String(bar.box));
  });

  test('a text breaks into lines, then gets smaller, then is cut and says so', () => {
    const text = (words, more) => place([{ name: 'a', place: 'top', make: () => col([say(words, 'item', { w: 120, ...more })]) }]).parts[0].node.kids[0];
    const two = text('Hold on tight now', { lines: 3 });
    assert.ok(two.said.length > 1 && !two.cut);
    assert.ok(text('Quite a long name', { least: 0.3 }).px < text('Short', { least: 0.3 }).px);
    assert.ok(text('A name that nobody could ever fit into this', { least: 0.9 }).cut);
    assert.deepEqual(text('10\u00a0laps and more', { lines: 3 }).said.join(' '), '10 laps and more');
  });
});

describe('letters', () => {
  const all = Object.keys(LETTERS).filter((name) => /^\w+$/.test(name) && name !== 'none');

  test('every font has the usual signs of western languages, and numbers that do not tremble', () => {
    for (const letters of all) {
      for (const [face, font] of Object.entries(fontsFor({ letters, slant: false }))) {
        assert.deepEqual(missingIn(font, 'Ä Å Ø Æ œ ¿ ¡ € £ ° × “ ” ’ – —'), [], `${letters} ${face}`);
        assert.deepEqual(missingIn(font, 'The quick brown fox, 0123456789! é ü ñ ç ß · …'), [], `${letters} ${face}`);
        const wide = new Set([...'0123456789'].map((sign) => widthOf(font, sign)));
        assert.equal(wide.size, 1, `${letters} ${face}`);
      }
    }
    assert.deepEqual(missingIn(fontsFor(STYLE).text, 'Go ★ 東'), ['★', '東']);
  });

  test('a font file holds only the signs that are asked for', () => {
    const { text } = fontsFor(STYLE);
    const [few, more] = ['abc', 'abcdefghijklmnopqrstuvwxyz'].map((signs) => writeFont(text, signs, 'Test'));
    assert.equal(few.toString('latin1', 0, 4), 'wOF2');
    assert.equal(few.readUInt32BE(8), few.length);
    assert.ok(few.length < 900 && more.length > few.length * 2, `${few.length}, ${more.length}`);
  });

  test('a game gets two fonts with their makers named, and none when it has no letters', () => {
    const styles = letterStyles({ title: 'Ünder', style: { ...PLAIN, letters: 'hand' } });
    assert.match(styles, /SIL Open Font License 1\.1/);
    assert.match(styles, /Caveat Brush, Copyright .+; Patrick Hand, Copyright .+\. \*\//);
    assert.equal(styles.match(/@font-face/g).length, 2);
    assert.equal(letterStyles({ style: PLAIN }), '');
  });

  test('an outline with fewer points stays where it was', () => {
    const round = Array.from({ length: 48 }, (_, i) => [Math.round(500 + 300 * Math.cos(i / 48 * 6.2832)), Math.round(500 + 300 * Math.sin(i / 48 * 6.2832)), 1]);
    const few = simpler(round, 4);
    assert.ok(few.length < 26, `${few.length} points`);
    for (const [x, y, on] of few) if (on) assert.ok(Math.abs(Math.hypot(x - 500, y - 500) - 300) < 6, `${x}, ${y}`);
    const corner = [[0, 0, 1], [100, 0, 1], [100, 100, 1], [0, 100, 1]];
    assert.deepEqual(new Set(simpler(corner, 4).map(String)), new Set(corner.map(String)));
  });
});

describe('a file with only what a game uses', () => {
  const page = '<title>__PK_TITLE__</title>x={"[surface:glass":0,glass:1,"]surface:glass":0,"[surface:paper":0,paper:{"[start:sign":0,sign:2,"]start:sign":0},"]surface:paper":0};__PK_GAME__';

  test('drops the ways that the game does not have, and every mark', () => {
    const only = onlyUsed(page, { style: { ...PLAIN, surface: 'paper' }, screens: { start: { arrange: 'poster' } } });
    assert.match(only, /x=\{paper:\{\},\};/);
    assert.match(onlyUsed(page, {}), /x=\{glass:1,\};/);
  });

  test('never touches what the author wrote', () => {
    const filled = fillPage(page, 'A', { game: { note: '"[surface:paper":0,secret"]surface:paper":0' } });
    assert.match(filled, /secret/);
  });
});

describe('findings', () => {
  const screens = { menu: { arrange: null, usual: {}, places: {} } };
  const look = (parts, size = 'wide', style = STYLE) => {
    const screen = placeScreen({ style, screens, words: {} }, 'menu', () => ({ shade: null, parts }), SIZES[size]);
    return screenFindings(screen);
  };
  const part = (make, more = {}) => ({ name: 'card', place: 'middle', make, ...more });

  test('are none for a good screen', () => {
    for (const size of Object.keys(SIZES)) assert.deepEqual(look([part(() => col([say('Paused', 'name'), button('go', 'Go on', { skin: 'main' })], { skin: 'panel', pad: 12 }))], size), []);
  });

  test('tell of parts that lie on each other, with the line of the one that the author placed', () => {
    const parts = placedAs([box('a', 'top', 300, 340), box('b', 'top', 300, 340)], { b: { place: 'bottom' } });
    const [{ key, text }] = look(parts);
    assert.equal(key, 'screen menu b');
    assert.match(text, /lie on each other when the phone is held sideways/);
  });

  test('tell of small buttons, words that are cut off, and signs without a letter', () => {
    const texts = (make) => look([part(make)]).map(({ text }) => text).join('\n');
    assert.match(texts(() => ({ kids: [{ press: 'go', w: 20, h: 20, skin: 'icon' }], dir: 'row' })), /button go is smaller than a finger needs/);
    assert.match(texts(() => col([say('A name that nobody could ever fit into this', 'item', { w: 80 })], { skin: 'panel' })), /is cut off/);
    assert.match(texts(() => col([say('Go ★', 'item')], { skin: 'panel' })), /none of the kinds of letters has ★/);
  });

  test('tell of a size that was asked for and not given, but only as a note', () => {
    const parts = placedAs([box('a', 'top', 300, 230), box('b', 'bottom_left', 250, 60)], { a: { size: 'L' } });
    const [{ key, text, note }] = look(parts);
    assert.equal(key, 'screen menu a');
    assert.match(text, /a is L but there is only room for M when the phone is held sideways/);
    assert.equal(note, true);
    assert.deepEqual(look(placedAs([box('a', 'top', 60, 40)], { a: { size: 'L' } })), []);
  });

  test('tell of words so thin that they are lost over the game, and not when they stand on a panel', () => {
    const style = { ...STYLE, letters: 'thin' };
    const thin = (more, ink) => look([part(() => col([say('Sunday', 'title', { ink, scale: 0.4 })], more))], 'wide', style).map(({ key, text }) => `${key}: ${text}`).join();
    assert.match(thin({}, 'bright'), /^style letters: "Sunday" is written so thin/);
    assert.equal(thin({ skin: 'panel', pad: 10 }), '');
  });

  test('name the part that pushes another over what must be seen, never the one that was only pushed', () => {
    const keep = { box: [0.3, 0.4, 0.4, 0.5], what: "the player's car" };
    const parts = placedAs([box('map', 'top', 100, 330), box('hint', 'top', 200, 60)], { map: { place: 'top', size: 'M' } });
    const screen = placeScreen({ style: STYLE, screens }, 'menu', () => ({ shade: null, keep, parts }), SIZES.wide);
    assert.deepEqual(new Set(screenFindings(screen).map(({ key }) => key)), new Set(['screen menu map']));
  });

  test('tell of steering and buttons under the same thumb', () => {
    const held = (name, where) => box(name, where, 100, 80, { held: name });
    assert.match(look([held('steer', 'bottom_left'), held('act', 'left')])[0].text, /under the same thumb/);
    assert.deepEqual(look([held('steer', 'bottom_left'), held('act', 'bottom_right')]), []);
  });

  test('pictures are as large as the phone and show the letters', () => {
    const grey = { width: 2, height: 2, bytes: Buffer.alloc(12, 90) };
    for (const size of Object.values(SIZES)) {
      const screen = placeScreen({ style: STYLE, screens }, 'menu', () => ({ shade: null, parts: [part(() => say('MMMM', 'title', { ink: 'bright' }))] }), size);
      const { width, height, bytes } = drawScreen(screen, grey);
      assert.deepEqual([width, height, bytes.length], [...size, size[0] * size[1] * 3]);
      const [x, y, w, h] = screen.placed.parts[0].box.map(Math.round);
      let white = 0;
      for (let row = y; row < y + h; row++) for (let i = x; i < x + w; i++) white += bytes[(row * width + i) * 3] > 240 ? 1 : 0;
      assert.ok(white > w * h * 0.15, `${white} white points`);
      assert.equal(isTall(...size), size[1] > size[0]);
    }
  });
});

test('large words and numbers are in the heavier of two fonts, and so is a name on the game itself', () => {
  for (const letters of ['narrow', 'wide', 'round', 'thin', 'stencil', 'hand']) {
    const fonts = fontsFor({ letters, slant: false });
    const stem = (type, open) => stemOf(fonts[typeOf({ ...PLAIN, letters }, type, open).face]);
    const heavier = Math.max(...Object.values(fonts).map(stemOf));
    for (const type of ['said', 'place', 'speed', 'time', 'count', 'huge', 'main']) assert.equal(stem(type), heavier, `${letters} ${type}`);
    assert.equal(stem('name', true), heavier, letters);
  }
});
