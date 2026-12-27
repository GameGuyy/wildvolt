# Sections

A section is one kind of game. The core (`engine/core`) has everything that no kind owns: the commands, how the language is read, pictures
without a browser, and the life and parts of the game page. A section never takes anything from another section, and the core never takes
anything from a section. A test checks both.

[example](example) is a whole section as small as one can be. Copy it to start a new one. It is not a kind that the kit offers.

## Adding one

1. Make the folder `engine/sections/<kind>`. `npm run build` finds it by itself and makes `dist/<kind>.html`, its sample.
2. When it is ready, name it in `index.mjs` (`READY`) and take it out of `COMING`. From then on it is in the kit, and its guide in `wildvolt.zip`.
3. Say so where people and AIs read it: `core/kit/SKILL.md` (the description and steps 2, 4 and 5), and the table in the main `README.md`.

## The files

| File | What it is |
|---|---|
| `index.mjs` | The section as one object, its default export: see below |
| `guide.md` | All that an AI must read to make such a game, in short plain English. `inspect <topic>` finds its parts by their `##` and `###` titles |
| `rules/` | The words of the language and the rules of play. The page and the kit run the same files, so a playtest is the real game |
| `kit/` | Test drivers, checks, pictures and the starter. Runs only in Node |
| `page.mjs` | `buildGame`: puts a game into `dist/<kind>.page.mjs`, which the build makes from `page/` |
| `ui/` | Its complete styles, and its screens as parts that the core places: see Styles and screens. Optional |
| `page/main.js`, `page/screens.html`, `page/page.css` | The game page. The build joins them with those of the core |
| `sample/*.wv` | A good game that the build compiles and builds |
| `test/*.test.mjs`, `test/browser.mjs` | Its tests. `npm test` and `npm run test:browser` find them by themselves |

Keep shaders in files that lie directly in `page`: the build shortens them there.

## The object in `index.mjs`

The commands know nothing else about a kind.

| Name | What it is |
|---|---|
| `kind` | Its word, as in `new "Name" --kind racing` and `game "Name" { kind: racing }` |
| `about` | One line that helps to choose it |
| `guide` | The text of `guide.md` (`import guide from './guide.md'`) |
| `words` | Words for replies: `name`, an example title; `file`, an example file; `topic`, an example for `inspect`; `tested`, as in "The races are done now"; `part`, as in "one track" |
| `starter(title)` | `{ name, text }[]`: a small plain game that works |
| `mistakes({ name, text })` | `{ line, text }[]`: what is wrong inside one file, whatever the others hold |
| `compile(files)` | `{ game, problems }`: see The language. `game` is null when a problem is an error, and must have a `title` |
| `describe(game)` | Its parts in a few words |
| `plain(game, title)` | `{ same, all }`: how many of its parts are still the starter's |
| `test(game, before, until)` | The playtest. Gives results that JSON can hold, with `done`. It stops soon after `until` (as `Date.now()` gives it) and goes on from `before` the next time, but always gets a step further. The same game always gives the same results |
| `sofar(game, results)` | How far an unfinished playtest is |
| `tell(game, results)` | Lines that say what happened in it |
| `judge(game, results, files)` | `{ level: 'FAIL' or 'WARN', text }[]`, the worst first: what is wrong, then `->` and what to change, with file and line |
| `parts(game)` | The names that `play "name"` takes a closer look at |
| `pictures(game, results, files, part)` | `{ name, key, draw }[]`, the quickest first; of one part when `part` is given. The same `key` means the same picture, which is then not drawn again. `draw(until)` gives `{ png, about, whole }`, and `whole: false` when time ran out |
| `screens(game, files)` | `{ findings, pictures }`: what is wrong with the start, menu and other screens, as `judge` tells it, and their pictures, as in `pictures`. Both empty for a section without styles. `play screens` shows only these, without a playtest |
| `unknown` | One line: what its playtest cannot tell |
| `page(game, { gameId, version })` | The finished web file, under 400 KB |

A chat stops a command after about two minutes, and phones are slow: `play` gives tests 34 seconds and pictures 14 more.

## The language: `core/lang.mjs`

A section lists its blocks as `{ type: { key: rule } }`, with the rules `number`, `word`, `colour`, `name` and `yesNo`. `LOOK` and `MUSIC` are
ready rules for what the core's sky and composer read. `compileWith(files, Reader, language, assemble, how)` reads the files, reports what is
wrong with every line, and calls `assemble(blocks, reportIn, fine)` to make the game; `namedBlocks`, `onlyBlock`, `named` and `fill` do most of that.

- More than `key: value` inside a block, such as racing's pieces of road, goes in a class that extends `Reader` (`extras`, `own`, `ownWords`).
- Every problem has a `scope`: `file` when its file alone shows it, `game` when only the whole game does. With `{ alone: true }` only the
  first kind is reported, which is all that `mistakes` needs.
- `findLines(readBlocks(files, Reader, language)).at('level', 'First Light', 'speed')` gives the file and line to name in a finding.

## The rules of play

One fixed step at a time, with only `+ - * /` and `Math.sqrt`, or the functions in `core/maths.mjs`: other maths differs between machines, and
then a playtest would not be the game on the phone. Chance comes from `randomFrom` there, never from `Math.random`.

## Styles and screens: `core/ui`

A screen is a list of parts, each a small tree of boxes and texts (`parts.mjs`). `layout.mjs` gives every box its place, for any size of screen;
`skin.mjs` and `paint.mjs` say what it looks like; `style.mjs` has the words of `style { ... }` and picks colours that can be read. The page
(`core/page/screens.js`) and the kit (`core/kit/screens.mjs`) both use these files, so the kit's pictures are what the player sees.

A section brings its own complete styles and arrangements: see `racing/ui`. It adds `uiFields(STYLES, SCREENS)` to the fields of its language and
`uiOf(blocks, STYLES, SCREENS, reportIn)` to its game (`core/ui/words.mjs`), and gives `letterStyles(game)` to `fillPage`.

## Pictures without a browser

`core/kit/studio.mjs` has the light, sky and haze of the page: `Studio` with `lit`, `raster`, `drawShade`, `shade` (extend it for painted
surfaces) and `develop`, and `shapeOf`, which gives the page's own shapes as numbers. `core/kit/picture.mjs` has `Canvas`, `write`, `paste` and
`drawInTime` to put sheets together.

## The page

`page/screens.html` holds `<section id="menu" class="screen" hidden>` and `<section id="hud" hidden>` with a button `#pause`. The title, the
cards and the dark between places are the core's. `page/main.js` makes the parts and hands them over:

```js
const page = openPage({ empty, clean });            // empty(game) and clean(stored, game) give progress with opens and settings
const life = new Life(page, { stage, camera, quality, sound, menu }, play);
requestAnimationFrame(life.tick);
life.boot(performance.now());
```

- `stage` extends `Stage` (`core/page/stage.js`): `prepare(step)` calls `makeNumbers()` once, makes what every place shares and ends with `check()`; its own way in, such as
  `enter(...)`, makes a place and sets `world` and `ready`; `draw(scene, level)` starts with `begin(...)`.
- `camera` is a `Camera`, `quality` a `Quality`, `sound` a `Sound`; extend them where the game needs more.
- `menu` extends `Menus`: `write()` fills the menu, and `ownSettings()` gives rows of its own. Settings, moving progress, pause and the phone test are there.
- To go to a place: `life.enter(wish, make)`. To start a game: `if (!life.starting()) return;`, get everything ready, then `life.started()`. When it is over: `life.ended()`.

What there is to draw and to hear with, all in `core/page`:

| File | What it gives |
|---|---|
| `shape.js`, `gl.js` | Shapes made of points, shader programs, and `FRAME`, the numbers that every shader starts with |
| `sky.js`, `bake.js`, `far.js` | The air of a look, and its sky, ground, mirrors and horizon |
| `copies.js` | Many copies of a few shapes in one call, simpler from far away |
| `stack.js` | Pictures with words, windows and patterns, in one texture |
| `effects.js` | Shadows, lamps, smoke, sparks, flames, rain and snow |
| `music.js`, `noises.js` | The music of a game, and tools for sounds of its own |

`play` is what the section does:

| Name | When it is used |
|---|---|
| `playing` | The word for `wvr.at` while a game is played, such as `'race'` |
| `turned` | How the phone is held: `'landscape'`, `'portrait'` or `'any'` |
| `testing` | What the phone test says when it starts |
| `parts` | How many times `step` is called while loading, for the bar |
| `scene` | What `stage.draw` is given |
| `first()` | Goes to the first place |
| `behindTitle()` | Sets up what is seen behind the title |
| `touched()` | The first touch: the only moment to ask for some rights |
| `toMenu()` | Shows the menu |
| `advance(dt)` | Every frame before it is drawn, not while paused |
| `quiet()`, `resumed()` | On pause and after it |
| `resized()` | The screen changed |
| `restore(step)` | Makes everything again after the phone took the picture away |
| `startAgain()` | Starts the game that was starting when that happened |
| `test()` | Starts a game that plays by itself |
| `counts()` | Whether this frame counts for the phone test |
| `say(words, ms)` | Shows a line while playing |
| `hooks` | More for our own browser tests, under `wvr.hooks` |

A page asks the network for nothing, has buttons of at least 44 px, and works held either way.
