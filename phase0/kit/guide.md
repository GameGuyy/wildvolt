This is a test kit, not the finished engine. Your job is to work as if it were real, so we can measure how long a real session takes. The playtest results are simulated. The file it makes is always the same demo board, whatever you write. Tell the person this.

If this text is cut short where you are reading it, save it to a file and read it in parts: `node wildvolt.mjs guide > guide.txt`.

# Wildvolt guide

Read all of this once, then follow "Working steps" in order. Wildvolt is meant to become a game engine with which an AI writes, playtests and ships a whole small game.

What is real in this kit: your source files are stored and lightly checked, the project file carries the work to a new chat, and `ship` writes a playable web file. What is not real: your game is never run. `play` makes up its results and draws the same demo board. Say so plainly whenever you report a result. Do not tell the person that their game was tested, or that the web file is their game.

You need Node 18 or later and nothing else. No install and no internet. Work in a folder you can write to, which may not be the one the kit was uploaded to, and run every command from that same folder. The commands below are written the way to type them from there. If a command says there is no project, the current folder may have changed: go back to the folder you started in.

## The commands

| Command | What it does |
|---|---|
| `node wildvolt.mjs doctor` | Prints the Node version, system, free space, and whether Python and a browser exist |
| `node wildvolt.mjs doctor --npm` | Also tries one npm install from the internet. Takes up to a minute. Only when the person asks |
| `node wildvolt.mjs wait <seconds>` | Prints one line a second, to find how long one command may run. Only when the person asks |
| `node wildvolt.mjs look` | Makes `look.png`, a picture with 4 digits and 3 shapes, and prints its path |
| `node wildvolt.mjs answer <digits>` | Says whether you read the digits correctly |
| `node wildvolt.mjs guide` | Prints this guide |
| `node wildvolt.mjs new "<name>"` | Starts a project in the folder `game` |
| `node wildvolt.mjs write <file>` | Adds or replaces one source file, checks it and saves the project |
| `node wildvolt.mjs play` | Simulated playtest: 12 lines and one picture |
| `node wildvolt.mjs inspect <topic>` | Short help on one topic from "Features", or `inspect warnings` |
| `node wildvolt.mjs undo` | Takes back the last `write` |
| `node wildvolt.mjs ship` | Writes the web file, unless problems are still open |
| `node wildvolt.mjs open <file>` | Restores a project from its project file |
| `node wildvolt.mjs report` | Summary of how long the session took |

Add `--dir <folder>` to use a project folder other than `game`.

## Working steps

Keep messages to the person short and plain. Carry on from one step to the next without waiting, unless a step says to ask.

1. **Tell the person** this, in your own words: it is a test kit, not the finished engine; playtest replies are simulated; the file at the end is the same demo board whatever you write.
2. **Check the workspace.** Run `node wildvolt.mjs doctor`.
3. **Check that you can see pictures.** Run `node wildvolt.mjs look`. Open the picture at the printed path with your image viewing tool, read the 4 digits from left to right, and run `node wildvolt.mjs answer 1234` with your digits. Do not read `look.json` or work the answer out any other way; the point is to learn whether you can see. If it says wrong, look once more and try again. After two wrong tries, tell the person and carry on.
4. **Start the project.** Run `node wildvolt.mjs new "Lighthouse"`, or use the name the person gave.
5. **Plan.** The game is a lighthouse puzzle with 12 levels. The player drags glass pieces onto a board; a full row or column of glass sends light up the tower; each level asks for an amount of light. Write about 1,000 lines in total, in four files of about 250 lines each:
   - `game.wv`: the game line, the look, the words table, state, the board and the pieces
   - `levels.wv`: the 12 levels, from very easy to hard
   - `screens.wv`: title menu, level map, tutorial, story lines, pause, win and lose screens, settings
   - `feel.wv`: effects, sounds, music, vibration, saves and unlocks
6. **Write one file, then play.** Write the file yourself, in full, with real content: do not generate it with a script, repeat one block to fill space, or leave parts out. Then run `node wildvolt.mjs write game.wv`, then `node wildvolt.mjs play`. Open the picture that `play` names and look at it. Do this for each of the four files in turn.
7. **Fix what `play` reports.** Once all four files are in, `play` lists problems as `FAIL` and `WARN` lines. Each ends with `->` and the change that fixes it. Put that change into the source file where it belongs (your own copy, never the one in `game/src`), run `write` on it again, then `play` again. Repeat until no `FAIL` or `WARN` line is left.
8. **Ship.** Run `node wildvolt.mjs ship`. It prints two paths: the web file (`.html`) and the project file (`.volt.zip`). Give the person both files. Tell them the web file is the demo board, and that the project file lets them continue in a new chat.
9. **Report.** Run `node wildvolt.mjs report`, show the person the result, and say plainly that the web file is the demo board and not their game.

**If the chat is running out** of room or allowance, hand over the project file at once, before anything else. It is in the `game` folder and is brought up to date by every command. The kit keeps two copies there: `.volt` and `.volt.zip` are the same file, and `.volt.zip` is the one to give the person. Tell the person to attach it, together with `wildvolt.mjs`, to a new chat.

**In a new chat,** when the person attaches a project file: run `node wildvolt.mjs doctor`, then `node wildvolt.mjs guide` and read it, then `node wildvolt.mjs open <file>`. The file may have been renamed; give the name it has now. `open` prints a secret word: tell the person that word. Then run `node wildvolt.mjs play` and carry on from where the work stopped. Do not run `new`.

If a command fails, it prints one line saying what to do. Do that and continue.

## What `write` checks

`write` takes one `.wv` file at a time and stores it under its own name in the project. It refuses, and changes nothing, when:

- the file does not end in `.wv`
- it is empty, or holds only comments
- it has more than 400 lines
- a bracket `( ) [ ] { }` has no partner
- a string or a `/* */` comment is never closed

Comments are `//` to the end of a line, or `/* ... */`. Strings use double or single quotes and stay on one line. Brackets inside strings and comments do not count. In this kit nothing else is checked. The finished engine would also refuse unknown names, wrong types, missing files, and a crash or endless loop.

To change a stored file, copy it out of `game/src` first, edit the copy and `write` the copy, under the same name. Never edit the files in `game/src` themselves: `write` refuses them, and `undo` could not bring the old text back. `play` and `ship` run these checks on the stored files too. `undo` takes back the last write only.

## Playtest and fix

This happens on every build, before the person sees a file. In the finished engine:

1. **Test players** play every level: a random one, a hurried beginner, a careful one, and a searcher that tries moves ahead. A level counts as winnable only when a test player wins it with real touches.
2. **You play it as a person would:** first open, tutorial, first levels, the hardest level, losing, pausing, menus, closing and coming back. You look at a few contact sheets, at most 8 in a round, so playtesting does not eat the chat.
3. **Write down each problem** as serious, worth fixing or minor, with the moment that shows it.
4. **Fix them and play those moments again.**
5. **Repeat** until no serious problem is left, then ship.

In this kit `play` replies like this, and the results are made up:

```text
OK  levels 1-4: won 20/20, median 18 to 44s
WARN pause: tap area 30px on a 360px-wide phone, needs 44 -> add a larger button
PICTURE game/play/0003.png
```

### Words a reply uses

`lamp`, `win`, `lose` and `place` in a reply mean the main light, winning, losing and placing a piece, whatever you called them. In this kit these checks look only for the named words in your code, so use the word after `->` as it is written; more arguments after it are fine.

- `lamp` is the thing that lights up. `hit(n)` makes a touch area n times as large.
- `give(piece)` adds a spare piece to the tray, and `single` is the piece of one cell.
- `fanfare`, `low_bell` and `clink` are the names of the sounds for winning, losing and placing. Define each with `sound`, and play it with `play(name)`.

```wv
thing lamp {
  art: shape.circle(40) | fill(look.gold)
  on tap { self | hit(1.2) }
}
let single = shape.rounded_box(52, 52, 14)
on stuck { give(corner) }
sound fanfare { tone(square, 660) | decay(0.6) }
sound low_bell { tone(sine, 220) | decay(0.9) }
sound clink { noise() | decay(0.1) }
```

After shipping, give the person a short list of what was found and fixed and what is still weak.

## Checks

The finished engine sorts findings into what blocks and what warns:

- `write` refuses syntax errors, unknown names, wrong types, missing files, a crash or an endless loop.
- `ship` also refuses a level nobody has proven winnable, unreadable text, a control too small or covered, and an imported file with no licence note. Only the person may agree to override a check; ask first.
- Everything else warns.

It checks difficulty (win rate and time per level, with a warning for sudden jumps), the screen (touch size of at least 44 px on a 360 px phone, overlap, text size, contrast, safe areas, effects covering what the player needs, on small phone, large phone, tablet and desktop shapes) and speed (an estimate, since your workspace is not a phone). This kit refuses to ship only while problems it reported are open, or before four source files exist.

Limit: your workspace is not a phone. Never claim that a phone would run the game smoothly because a command said so.

## Feel

Feel is on by default. Every player action and every result (pick up, place, wrong, score, combo, win, lose, button) should get matching movement, sound, particles and vibration from the chosen look. Tune or replace them so that:

- no action is silent
- every reaction starts within 100 ms
- bigger moments get louder and longer reactions, and not everything is equally loud
- no effect blocks the next input
- repeated sounds vary a little in pitch, about 3% either way
- vibration is never the only signal, because some phones do not have it
- reduced motion and vibration-off are always respected

## Taste

- **Looks.** A look is a full set: colours split about 60/30/10, shape rules (roundness, outline, thickness), lettering, lighting, motion style, sound palette and music mood. Think of three different looks for the person's idea and pick one, tell the person which, and carry on.
- **Lock it.** Define the look once and use only its colours and sizes.
- **Variety.** Do not reuse an example look unchanged.
- **Review.** Before shipping, look at the pictures as a stranger would: Is it clear what to do first? Does the important thing stand out? Is any text hard to read? Fix what you find or list it for the person.
- **People judge fun.** Playtesting shows that a game works. The person says whether it is good.

## Art and sound

Art and sound are written as text; the phone builds them when the game first opens.

**2D:** shapes, curves, gradients, outlines, soft shading, patterns, jointed characters, frame animation.
**3D:** rounded boxes, spheres, cylinders, turned and extruded profiles, tubes, bends, mirrors, repeats, joins and bevels. Materials: matte, metal, glazed, see-through glass, glowing, patterned. One sun plus a few lamps and soft shadows.
**Sound:** effects built from tones, noise, envelopes and filters, with starting points such as plip, thud and chime. Music from chords, patterns and instruments, with calm, play and danger moods.

Imported PNG, JPEG, WebP, GLB, WAV, OGG and MP3 files are allowed in the finished engine, each with a one-line note on where it came from. In this kit use only what you write yourself.

## The language

It reads like code you already write. This is a sketch, not final syntax:

```wv
game "Harbour Glass" { size: portrait, space: 2d, look: night_harbour }

state light = 0

thing gull {
  art: shape.fish(length=60) | fill(look.accent) | outline(look.ink, 4)
  speed = 120
  every step: x += speed * dt
  on tap {
    light += 1
    self | squash(0.2) | sparks(look.gold) | play(plip) | buzz(light) | remove()
  }
}

level "Morning" {
  every 0.8s: spawn gull at (left, random(200, 900))
  win when light >= 20
  lose when time > 60s
}
```

A 3D game says `space: 3d` and uses solids, lights and a camera. Everything else is the same. Running games cannot reach files, the network or the browser, and loops and memory have limits.

## Features

One short example each. `node wildvolt.mjs inspect <topic>` prints one of these again.

### values
Numbers, text and true or false. `state` is kept while the game runs; `let` is local.
```wv
state moves = 0
let title = "Low Tide"
```

### lists
Ordered values, counted from 0.
```wv
let order = [single, pair, corner]
order.push(line3)
let first = order[0]
```

### maps
Named values.
```wv
let goal = { light: 12, moves: 20 }
goal.moves += 2
```

### functions
Named pieces of logic that may return a value.
```wv
fn stars(used, limit) {
  if used <= limit / 2 { return 3 }
  if used <= limit * 3 / 4 { return 2 }
  return 1
}
```

### conditions
Choose what happens.
```wv
if light >= goal.light {
  win()
} else if moves >= goal.moves {
  lose()
}
```

### loops
Loops always have a known limit.
```wv
for row in 0..6 {
  if board.row_full(row) { board.clear_row(row) }
}
```

### grids
A board of cells that pieces snap into.
```wv
grid board { size: (6, 6), cell: 56, at: (center, 520) }
board.set((2, 5), glass.amber)
```

### things
Objects with art, values and reactions.
```wv
thing lamp {
  art: shape.circle(40) | fill(look.gold) | glow(12)
  bright = 0.2
  on tap { self | pulse(0.3) | play(chime) }
}
```

### groups
Handle many things at once.
```wv
group gulls
spawn gull in gulls
gulls.each(g => g.speed *= 1.1)
```

### scenes
Whole screens; one is shown at a time.
```wv
scene title {
  text(words.title, size=48, at=(center, 200))
  button(words.play) { go(map, with=fade) }
}
```

### levels
A goal, a limit and a start.
```wv
level "Two Gulls" {
  pieces: [pair, pair, corner]
  win when light >= 8
  lose when moves >= 14
}
```

### menus
Rows and columns of buttons that lay themselves out.
```wv
column(gap=16, at=center) {
  button(words.resume) { resume() }
  button(words.restart) { restart() }
}
```

### story
Short lines shown between levels.
```wv
story before("Fog Bank") {
  say(keeper, words.fog_one)
  say(keeper, words.fog_two)
}
```

### tutorial
Steps that wait for the player to do the thing shown.
```wv
tutorial first_move {
  step point_at(tray.piece(0)), say(words.drag_me), until placed
  step say(words.fill_a_row), until row_cleared
}
```

### timers
Do something later, or again and again.
```wv
after 2s: show(hint)
every 6s: lamp | pulse(0.2)
```

### sequences
Steps one after another.
```wv
sequence beacon_lit {
  lamp | grow(1.4, 0.4s)
  wait 0.2s
  beam.sweep(180, 1.2s)
}
```

### tap
A touch and release. Keep the touch area at least 44 px.
```wv
on tap(lamp) { lamp | hit(1.2) | play(chime) }
```

### hold
A touch that stays down.
```wv
on hold(piece, 0.4s) { piece.rotate(90) }
```

### drag
Follow the finger.
```wv
on drag(piece) { piece.follow(touch, lift=60) }
```

### drop
Where a dragged thing is let go.
```wv
on drop(piece) {
  if board.fits(piece, at=touch.cell) { board.place(piece) }
  else { piece | back_home() | play(thud) }
}
```

### swipe
A quick flick with a direction and speed.
```wv
on swipe(left) { map.page += 1 }
```

### steering
Continuous control for racing and runners.
```wv
on steer(x) { car.turn = x * 2.4 }
```

### tilt
The phone's angle. Always offer a touch control too.
```wv
on tilt(x) { marble.push(x * 300, 0) }
```

### timing
Reward a touch at the right moment.
```wv
on tap {
  let off = abs(beam.angle - target.angle)
  if off < 8 { light += 3 } else { light += 1 }
}
```

### mouse
Taps work with a mouse; keys can be added for computers.
```wv
on key(space) { drop_piece() }
on key(escape) { pause() }
```

### saves
What is kept after the game closes.
```wv
save { unlocked, best_stars, settings }
```

### settings
Sound, music, vibration and reduced motion.
```wv
settings { sound: on, music: on, buzz: on, reduced_motion: off }
toggle(words.music, settings.music)
```

### stars
Up to three per level.
```wv
on win { best_stars[level.id] = max(best_stars[level.id], stars(moves, goal.moves)) }
```

### unlocks
Open content as the player goes.
```wv
if total(best_stars) >= 18 { unlocked.looks.add("dawn_glass") }
```

### daily
A level that is the same for everyone on one day.
```wv
level "Daily" from seed(today()) { pieces: make_pieces(rng, 12) }
```

### seeds
Levels made by a function that always gives the same result for one seed.
```wv
fn make_pieces(rng, count) {
  return range(count).map(i => rng.pick([single, pair, corner, line3]))
}
```

### words
One table for everything the player reads.
```wv
words {
  title: "Lighthouse"
  play: "Play"
  drag_me: "Drag a piece onto the board"
}
```

### shapes
Art written as text.
```wv
let tower = shape.polygon([(0, 0), (60, 0), (48, 160), (12, 160)]) | fill(look.stone)
```

### materials
How a surface catches the light.
```wv
let glass_block = shape.rounded_box(52, 52, 14) | material(glass, tint=look.accent, shine=0.7)
```

### look
Colours, shape rules, lettering and sound in one place.
```wv
look night_harbour {
  base: "#14213d"
  support: "#e5e9f0"
  accent: "#ffb703"
  round: 14
  font: rounded
}
```

### lighting
One sun and a few lamps.
```wv
light sun { from: (-1, 2, 1), warmth: 0.6, shadow: soft }
light lamp_glow { at: lamp, range: 220, color: look.accent }
```

### particles
Small pieces that sell a moment.
```wv
on row_cleared { sparks(look.accent, count=24, spread=120) }
```

### sound
Effects built from tones and noise.
```wv
sound chime { tone(sine, 880) | decay(0.4) | shimmer(0.2) }
on placed { play(chime, pitch=vary(0.03)) }
```

### music
Chords and patterns with moods that follow the game.
```wv
music harbour {
  tempo: 84
  chords: [Am, F, C, G]
  layer bells when light > goal.light / 2
}
```

### feel
The reaction to each action, in one place.
```wv
feel win { beam.sweep(360, 1.5s), sparks(look.accent, 60), play(chime), buzz(strong), shake(0.2) }
```

### data
Long tables can come from a CSV, JSON or text file.
```wv
let chapters = load_table("chapters.csv")
```

### review
The finished engine returns a sheet of pictures from across the game with questions. Here, use the `play` picture and ask yourself: Is the goal clear in the first five seconds? Does every action answer back? Is anything too small or too faint? What would make someone play one more level?
```wv
on open(first_time) { go(tutorial_one) }
```

## Kinds of games

The finished engine is meant to ship ready parts for board and puzzle games first, then racing, cricket and other ball sports, then runners, platformers, match-three, merge, idle, cards and story games. This kit only practises the board puzzle. If the person asks for another kind, say that this test makes the same demo board whatever is written.

## Before you finish

- The person knows this is a test kit and that playtest replies are simulated.
- All four files were written by you, each followed by `play`.
- No `FAIL` or `WARN` line is left.
- The person has both the web file and the project file.
