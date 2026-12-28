# Sections

A section is one kind of game. The core (`engine/core`) has everything that no kind owns: the commands, how the language is read, pictures
without a browser, and the life and parts of the game page. A section never takes anything from another section, and the core never takes
anything from a section. A test checks both.

[example](example) is a whole section as small as one can be. Copy it to start a new one. It is not a kind that the kit offers.

## Adding one

1. Make the folder `engine/sections/<kind>`, its name one word of small letters and digits. `npm run build` finds it by itself and makes `dist/<kind>.html`, its sample.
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

Keep shaders in files that lie directly in `page`: the build shortens them there. It takes a text for a shader when it starts with
`#version`, `${FRAME}`, `uniform` or `layout`, and has a `void main` or a `vec`.

## The object in `index.mjs`

The commands know nothing else about a kind.

| Name | What it is |
|---|---|
| `kind` | Its word, as in `new "Name" --kind racing` and `game "Name" { kind: racing }` |
| `about` | One line that helps to choose it |
| `guide` | The text of `guide.md` (`import guide from './guide.md'`) |
| `pages` | `{ name: text }`: further pages of the guide, read when they are needed. `looks.md` of racing is `guide racing looks`, and `guides/racing-looks.md` in the zip. `{}` when there are none |
| `words` | Words for replies: `name`, an example title; `file`, an example file; `topic`, an example for `inspect`; `tested`, as in "The races are done now"; `part`, as in "one track" |
| `starter(title, wish)` | `{ name, text }[]`: a small plain game that works. `wish` is what the person said, which may choose its light and its style |
| `aboutStyle(wish)` | A line or two for the reply of `new`: which style (and light) that was, and how to change it. `''` for a section without styles |
| `blocks(files)` | every block of the files, as `readBlocks` in core/lang.mjs gives them |
| `mistakes({ name, text })` | `{ line, text }[]`: what is wrong inside one file, whatever the others hold |
| `compile(files, { kept })` | `{ game, problems }`: see The language. `kept` remembers what takes long to work out between commands: `get(key)` and `set(key, value)`, and `far(text)` for how far it is, see `core/kit/keep.mjs`; let what `set` throws pass. It is null for `write`, which needs a quick answer: then leave that part out. `game` is null when a problem is an error, and must have a `title` |
| `describe(game)` | Its parts in a few words |
| `plain(game, title)` | `{ same, all }`: how many of its parts are still the starter's |
| `test(game, before, until)` | The playtest. Gives results that JSON can hold, with `done`. It stops soon after `until` (as `Date.now()` gives it) and goes on from `before` the next time, but always gets a step further. The same game always gives the same results |
| `sofar(game, results)` | How far an unfinished playtest is |
| `tell(game, results)` | Lines that say what happened in it |
| `judge(game, results, files)` | `{ level: 'FAIL' or 'WARN', text }[]`, the worst first: what is wrong, then `->` and what to change, with file and line |
| `parts(game)` | The names that `play "name"` takes a closer look at |
| `pictures(game, results, files, part)` | `{ name, key, draw }[]`, the quickest first; of one part when `part` is given. The same `key` means the same picture, which is then not drawn again. `draw(until)` gives `{ png, about, whole }`, and `whole: false` when time ran out |
| `screens(game, files)` | `{ findings, notes, pictures }`: what is wrong with the start, menu and other screens, as `judge` tells it, what is only told, and their pictures, as in `pictures`. All empty for a section without styles. `play screens` shows only these, without a playtest |
| `unknown` | One line: what its playtest cannot tell |
| `page(game, { gameId, version })` | The finished web file, under 400 KB |

A chat stops a command after about two minutes, and phones are slow: `play` gives tests 34 seconds and pictures 14 more.

## The language: `core/lang.mjs`

A section lists its blocks as `{ type: { key: rule } }`, with the rules `number`, `word`, `colour`, `name` and `yesNo`. `LOOK` and `MUSIC` are
ready rules for what the core's sky and composer read. `compileWith(files, Reader, language, assemble, how)` reads the files, reports what is
wrong with every line, and calls `assemble(blocks, reportIn, fine)` to make the game; `namedBlocks`, `onlyBlock`, `named` and `fill` do most of that.

- Every section also has the blocks `words`, `feel`, `sound` (the volume of all but the music) and, when parts are held while playing, `controls`: spread `ownFields(OURS)` into its fields and
  `ownOf(blocks, OURS, reportIn)` into its game, and put `OWN` among the nameless blocks (`core/ui/words.mjs`). `OURS` is `{ texts, feels, steers }`:
  every word that a player reads as `key: ['Usual', most letters]`, beside those in `core/ui/texts.mjs`; the words of `feel` that the game obeys; and the ways
  to steer, the usual one first. The page then takes every word from `game.words`. Longest words are tried on every screen by the tests.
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
`uiOf(blocks, STYLES, SCREENS, reportIn)` to its game (`core/ui/words.mjs`), and gives `{ letters: letterStyles(game), uses: uses(game) }`
to `fillPage`. Code that not every game needs stands between two marks with a kind and a way of it, and `uses(game)` says which ways a game needs:
`{ kind: Set of ways }`. All others are cut out of its file. A kind that nobody names is an error, and so is a way that has no code, for the kinds listed in `coded` beside `uses`. See `onlyUsed` in `core/fill.mjs`.

- A screen is `{ shade, parts, keep }`. `keep: { box, what }` is what the player must see, such as their car, in shares of the screen: parts stay off it
  while there is another way, and else the kit tells the author.
- A part may have `after`, the seconds before it comes in, `held` when a thumb is on it all the time, and `home`, where it goes when the part it hangs on is off.
- A text may have `from`, the block that it was written in, such as `'car Comet'`. A finding about it then names that line.

## Pictures without a browser

`core/kit/studio.mjs` has the light, sky and haze of the page. `new Studio(look, airOf(look))`, then:

| Name | What it does |
|---|---|
| `raster(width, height, camera)` | An empty picture, seen by a `Camera` of the page |
| `drawShape(raster, kind, place, tint, floor)` | One thing, as `drawShape` of the page draws it |
| `drawCopies(raster, kinds, packed)` | Many things, as `drawCopies` of the page draws them |
| `drawShade(raster, things, wide, long)` | The soft shadow under each of `{ pos, forward, up, height }` |
| `shade(...)` | How a surface is painted. Extend it for layers of your own, end with `paint(...)`, and leave the rest to `super.shade(...)` |
| `develop(raster)` | Adds sky and haze. Gives the bytes for `paste` |

`shapeOf` gives a shape of the page as numbers. `core/kit/picture.mjs` has `Canvas`, `write`, `paste` and `drawInTime` to put sheets together.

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
- `menu` extends `Menus`: `write()` fills the menu. Settings, the Tune card, moving progress, pause and the phone test are there. `tunes()` says which rows of
  the Tune card the game obeys, `tuning(on)` is called when it opens and closes, so that the game behind it can show what it changes, and `turned(key)`
  after each change.
- `page.screens.now` is what the game's blocks `controls` and `feel` and the person's Tune card come to: `steer`, `accent` and `feel`, all as numbers that are 1 for
  the usual game. Call `page.screens.tune(progress.settings)` in `settingsChanged`, and multiply what shakes, sparkles or slows down by `now.feel`, and what a finger steers by `now.sharp` (1 for most; the player's own choice, never a rival's or a test driver's). The core
  does it for `page.buzz` and for all parts of a screen with `held`. None of it may reach the rules: a race or level is the same with every setting.
- To go to a place: `await life.enter(wish, make)`. `wish` is anything that tells places apart. `make` is async and builds the place; it may return
  a function, which runs only when no newer wish has come since. Change what is on the screen there, not in `make`.
- To start a game: `if (!life.starting()) return;`, get everything ready, `if (life.state.lost) return;`, then `life.started()`. When it is over: `life.ended()`.
- `page.screens` puts screens and `page.cards` cards on the page, as in Styles and screens. Call `page.screens.paint(glow)` with the bright colour of a new
  place. `page.screens.sign(el, build, top)` draws a small tree into an element of your own, such as `#say`,
  `top(w, h, about)` points from the top: see `put` in `racing/page/hud.js`.
- `page.buzz(ms)` shakes the phone, unless the person turned that off. Do not call `navigator.vibrate`.
- `progress.settings.calm` is the person's wish for less movement, and set from the start where the phone asks for it. Obey it: no shaking
  camera, no slow motion, slower turns, less rushing air. The core cannot do this for you.

What there is to draw, hear and play with, all in `core/page`:

| File | What it gives |
|---|---|
| `controls.js` | Fingers, keys and tilting |
| `callouts.js` | Words over the game: `say`, `count`, `hint`, and `set`, which writes a value only when it changed. They come and go in the motion they are given, and need `#say`, `#big` and `#hint`. `last` is the word that ends a game: no other comes after it. `still(name)` takes a word away at once. A section that writes words on plates gives its own `put(el, text, colour)` |
| `shape.js`, `gl.js` | Shapes made of points, shader programs, and `FRAME`, the numbers that every shader starts with |
| `lit.js` | The light on solid things: `drawShape` for one, and the program for many copies |
| `scenery.js` | Ready things: `PALM`, `PINE`, `TREE`, `ROCK`, `OFFICE`, `GLASS`, `NEON_HOUSE`, `STAND`, `LAMP`, `BOARD`, `TUFT`, `BARN` |
| `copies.js` | Many copies of a few shapes in one call, simpler from far away |
| `stack.js`, `painters.js` | `paintStack`: pictures with words, windows and patterns in one texture, and what paints them |
| `sky.js`, `bake.js`, `far.js` | The air of a look, and its sky, ground, mirrors and horizon |
| `effects.js` | Shadows, light on the ground, smoke, sparks, flames, rain and snow |
| `music.js`, `noises.js` | The music of a game, and tools for sounds of its own |

A page holds only what its section imports. Two things are missing, and a kind that needs them must bring them: light from a torch or a lamp that
moves, and a camera that looks round freely. `Camera` only circles a thing or stands round it.

### Fingers, keys and tilting

Extend `Controls` of `controls.js` and give it the parts of the screen that feel fingers: `super({ look: $('look'), move: $('move') })`. Put them beside
the buttons, not round them, with `touch-action: none`. A finger stays with its area, `{ area, from, at, since }`, until it is lifted.

| To feel | Do this |
|---|---|
| Buttons that are held | In `read()`, go through `this.touches` and `this.keys`, whose names are those of `KeyboardEvent.code` |
| A stick | In `read()`: `at` less `from`, over the px that count as all the way, kept from -1 to 1 |
| Dragging to look round | In `move(touch, dx, dy)`, add `dx` and `dy` to the angles |
| A touch or a swipe | In `up(touch, ms)`: a short time, and `at` near `from` or far from it |
| Tilting | `feelTilt(true)`, from a touch, as some phones ask first; then `this.tilt` from -1 to 1. `onNoTilt()` says that the phone feels nothing |

Call `clear()` in `quiet()` and `resumed()`, or a finger that was down goes on pressing. Do not call it in `resized()`, which also comes when only the
drawing quality changes: `Controls` itself lets go of the fingers when the phone is turned.

### Shapes

In a `Shape`, x is right, y up and **z ahead**, and corners go anticlockwise as seen from outside. In the world **ahead is -z**: a thing with heading 0
looks along -z, and its heading turns it to the right. `standing(to, place, heading, sizes)` makes the matrix for `drawShape`.

Things are darker near the ground and carry snow above it. `drawShape` takes the 0 of the shape for the ground; for a thing in the air, or a part such as a
leg that hangs from a hip, give it the height of the ground as its last argument. `drawShape` of the `Studio` takes it too.

A look is what a triangle is made of. `skin(colour, { layer, shine, tint, moves })` gives one for the shared light. For a shader of your own it is
four numbers from 0 to 1 and, if you like, a whole one up to 127. `finish()` makes 28 bytes for each corner:

| Where | What | In `skin` |
|---|---|---|
| `layout(location=0) in vec3` | Place in metres | |
| `layout(location=1) in vec4` | Normal, and the fifth number over 127 | `moves`: 0, `WINDY`, `STORMY`, `RUNS` (its picture runs on) or `COVERED` (no snow) |
| `layout(location=2) in vec4` | The four numbers | Colour as a square root of light, and layer, shine and tint in one byte |
| `layout(location=3) in vec2` | Place on the picture | From 0 to 1, bottom to top |

A kind, as in `scenery.js`, is `[near, far, crease, change, end]`: its shape from near and from far, the cosine below which an edge stays sharp, the metres
where one becomes the other, and where it ends.

### Many copies

`packCopies` sorts them, `copyMeshes` makes the meshes and `drawCopies` draws those in sight. Use `startCopyProgram` of `lit.js`, or a shader of your
own that starts with `FRAME` and reads, besides the four above:

| Where | What |
|---|---|
| `layout(location=4) in vec4` | Place, heading |
| `layout(location=5) in vec4` | Sizes to the right, up and ahead; slope ahead |
| `layout(location=6) in vec4` | Colour, and a number of its own from 0 to 1: other windows lit, another sway. For `STAND` add 64 times how loud its people are, below 1, and 64 more when it is near |

### Pictures in shaders

`startPrograms` ties these names to fixed places. Before drawing, put a texture there: `useTexture(gl, PICTURE_PLACES.uSkyArt, texture)`.

| Name | What belongs there |
|---|---|
| `uOwnArt` | One of the section's own |
| `uGroundArt`, `uDetail` | The ground from `groundPicture`, and fine grain |
| `uWalls` | The stack from `paintStack`, a `sampler2DArray`. The light of `lit.js` needs it, with at least `[LAYER.plain, plain]` |
| `uReflect`, `uSkyArt`, `uFar` | What wet and shiny things mirror, the sky, and the horizon |

Layers 0 to 6 of the stack are in `LAYER`; a section's own are 7 to 23, as the pictures of the kit use 24 for shadows. A painter is `(g, rnd,
words, accent) => (x, y) => shine`: it draws on `g`, and gives how much each place shines by itself, from 0 to 1.

### The air: `airOf(look)`

Colours are three amounts of light, not of a screen; `light('#rrggbb')` makes them, and `show()` in a shader turns them back.

| Name | What it is |
|---|---|
| `top`, `horizon`, `ground`, `glow` | The colours of the look |
| `sunAt` | The way to the sun, or the moon |
| `sunColour`, `direct` | The sun as it is seen, and its light on things |
| `ambient`, `bounce` | Light from the sky, and from the ground |
| `haze`, `hazeSun`, `thick` | The colour of far air, the same towards the sun, and how thick it is |
| `night` | 1 at night, 0.45 at dusk, 0 by day |
| `wet`, `snow`, `lamps` | How wet the ground is, whether snow lies, how bright lamps are |
| `air` | Four numbers for the painted sky: clouds, haze, night, and a spare one |

### The camera

`new Camera({ long, wide })`: half the length and half the width in metres of the thing it looks at, so that all of it fits on a narrow screen.

| Name | What it does |
|---|---|
| `circle(view, angle, back, height, wide, dt, look, middle)` | Goes round something: `view` has `pos`, `baseForward` and `baseUp`; an angle of 0 is behind it. A greater `wide` sees more |
| `aim(angle, back, height, look, ahead, middle)` | The same, at once, round `place`, `way` and `lean` |
| `room(angle)` | The least distance at which the whole thing fits |
| `jolt(power)` | Sets `shake`, from 0 to 1. The section lets it fade and hands it to `tremble` |
| `tremble(amount)` | Moves the eye by some metres, for this frame |

For a view of your own, extend it and set `eye`, `forward`, `right`, `up` and `wide`: half the height of what is seen one metre ahead. `aspect`, the width
of the picture against its height, is set for you.

### What `Menus` needs

`new Menus(app, home)`: `home` is the word for the menu, as on a button. `app` has all that `openPage` gave, `sound`, and:

| Name | What it does |
|---|---|
| `settingsChanged()` | Obeys the settings and keeps them |
| `line()`, `takeLine(line)` | Progress as one line, and back: false when it is wrong. `sealLine` and `openLine` of `store.js` do most of it |
| `again()`, `resume()`, `toMenu()`, `testPhone()` | The game once more, and the same as in `life` |

`play` is what the section does:

| Name | When it is used |
|---|---|
| `playing` | The word for `wvr.at` while a game is played, such as `'race'` |
| `turned` | How the phone is held: `'landscape'`, `'portrait'` or `'any'` |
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
