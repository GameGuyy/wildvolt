# Wildvolt racing guide

This makes a 3D arcade racing game for phones: up to 12 cars, 16 tracks and 40 races, with ramps, drifts, nitro, shortcuts, knockouts, rivals with moods, coins, upgrades, goals, a second round, a garage, stars, music, sound and saves. You write what is special: the places, roads, cars, races and rivals. The engine brings the driving, drawing, menus, pay and prices.

If this text is cut short where you read it, save it and read it in parts: `node wildvolt.mjs guide racing > guide.txt`.

## Working steps

Keep messages to the person short. Go from step to step without waiting.

1. **Decide the idea** in a few lines: title, 3 to 4 places that look nothing alike, 5 cars with a character each, 6 to 8 races. The person's wishes come first.
2. **Start:** `node wildvolt.mjs new "Neon Coast" --kind racing --wish "a cute game for my kids"`, with what the person said. It makes a small plain starter with `game.wv`, `cars.wv`, `tracks.wv`, `races.wv`, and `style.wv`, with a light and a style that fit those words.
3. **Write your own four files** in the current folder (not in `game/src`) and add each one with `node wildvolt.mjs write game.wv`. Under the same name it replaces the starter's file. A file with mistakes is refused, with the line and the fix. Until all four are in, `write` lists what does not fit together yet. That is normal.
4. **Play:** `node wildvolt.mjs play`. Test drivers race every race for real. Read every line, and **open the pictures** it names with your image viewer.
5. **Fix** each FAIL and WARN: each names a file, a line and a change. Edit your own copy, `write` it, `play` again. Then improve what looks dull in the pictures. `node wildvolt.mjs play "Track name"` draws six moments and a large map of one track.
6. **Ship:** `node wildvolt.mjs ship`. Give the person both files that it names, and say:
   - the web file (`.html`) is the game. Open it in the phone's browser; it needs no internet;
   - a new chat remembers nothing of this one: to change the game there, attach the project file (`.volt.zip`) or the web file;
   - what was tested and what was not: see "What play cannot tell".

**Looks, words, buttons, feeling:** read the second page, `node wildvolt.mjs guide racing looks`, as soon as the person speaks of the style, colours, letters, words, buttons, left hand, camera or shaking. It has a table of what people say and what to change.

Later wishes: edit, write, play, ship again. Progress in the game is kept when races and cars keep their names.

## Commands

| Command | What it does |
|---|---|
| `new "<name>" --kind racing` | Starts a project in the folder `game`. `--wish "..."` chooses the style |
| `guide racing looks` | The second page: style, screens, words, controls, feel, and what people say |
| `write <file>` | Checks one `.wv` file and adds or replaces it |
| `remove <file>` | Takes a file out of the project |
| `undo` | Takes back the last `write` or `remove` (one step) |
| `play` | Races everything, reports, draws pictures. Usually 10 to 30 s. On a slow computer it may ask you to run it again to finish |
| `play "<track>"` | Pictures of one track |
| `play screens` | Only the screens, in a few seconds |
| `ship` | Writes the web file and the project file. Refuses while anything is open |
| `ship --keep-warnings` | Ships with WARN lines open. Only for ones that you looked at and want |
| `open <file>` | Continues from a project file or a shipped web file |
| `inspect <topic>` | One part of this guide, or `inspect warnings` |
| `doctor`, `report` | About this computer; how long the work took |

Each is typed after `node wildvolt.mjs`. Add `--dir <folder>` for a project folder other than `game`.

## The language

Files hold blocks. A block has a name and lines of `key: value`. Commas and line ends both separate. Comments start with `//`. Blocks may stand in any file and in any order. Every key below may be left out, except where it says needed.

### Game and music

```wv
game "Neon Coast" { kind: racing, start_car: "Tern" }

music { mood: dreamy, tempo: 118, key: f_sharp_minor }

car "Tern" { stars: 0 }
```

- `start_car` must have `stars: 0`.
- `mood`: driving, bright, dark, dreamy, fierce. `tempo`: 60 to 200. `key`: a note with `_major` or `_minor`, such as `c_major`, `b_flat_minor`. `volume`: 0 to 1; at 0 the music is off until a player turns it on.

### Looks

A look is the light, weather and colours of a place. Each track uses one.

```wv
look coral_dusk {
  time: dusk, weather: clear, fog: 0.25
  sky: #3b2a6b, horizon: #ff9a6b, sun: #ffe0b0
  ground: #3d5a45, road: #34353f, line: #ffe9c2, glow: #38f0d0
}
```

- `time`: day, dusk, night. `weather`: clear, rain, dust, snow. Weather changes how it looks and sounds, not how cars grip.
- `fog`: 0 to 1. Above 0.6 the next bend is hard to see.
- `glow` colours boosts, arrows, kerbs and signs. Make it strong and unlike the ground.
- `line` must stand out from `road`. Keep `road` darker than `ground` by day.

### Cars

```wv
car "Old Heron" {
  body: muscle, paint: #e2562b, trim: #17181d, stripe: #f7f0e0, spoiler: lip, height: normal
  speed: 312, pull: 0.7, grip: 0.45, drift: 0.9, nitro: 0.6, stars: 6
}
```

| Key | Values |
|---|---|
| `body` | wedge, coupe, muscle, rally, hyper, buggy |
| `paint`, `trim`, `stripe` | a colour; `stripe` may be `none` |
| `spoiler` | none, lip, wing, tall |
| `height` | low, normal, high |
| `speed` | 180 to 450, as on the dial. Good games stay between 280 and 380 |
| `pull` | 0 to 1: how fast it gains speed |
| `grip` | 0 to 1: how fast it can take bends |
| `drift` | 0 to 1: how well it slides, which fills the nitro |
| `nitro` | 0 to 1: how strong and long a burst is |
| `stars` | stars needed to open it. A win gives 3, second place 2, third 1, for each race |

### Tracks

A track is pieces of road, one after another, in metres and degrees.

```wv
look dune { time: day, weather: dust, sky: #4a8fd0, horizon: #ffdfae, ground: #cf9a5c, road: #4d4a52, glow: #ff7a2f }

// A loop: the turns add up to 360 degrees to the right.
track "Lantern Dunes" {
  look: dune, width: 16, loop: yes
  straight 260 { boost at 170, scenery: rocks }
  turn right 60 radius 120 bank 6
  straight 150
  ramp 18 height 2.5 spin flat
  straight 230 { scenery: fields }
  turn right 110 radius 95 bank 8
  fork left 200 { boost at 90 }
  turn right 60 radius 110 climb 6
  straight 120 { boost at 50, scenery: arches }
  turn left 50 radius 100 climb -6 { scenery: rocks }
  turn right 75 radius 90 bank 8
  straight 200 { boost at 60, scenery: stands }
}

// A sprint from one place to another: no laps, and it may end anywhere.
track "Dry River" {
  look: dune, width: 15, loop: no
  straight 260 { boost at 170, scenery: stands }
  turn left 70 radius 95 bank 8 { scenery: rocks }
  turn right 100 radius 80 climb 8 bank 10
  straight 160 { boost at 60, scenery: tunnel }
  ramp 20 height 3.5 spin roll
  straight 260 { scenery: fields }
  turn right 60 radius 110 climb -8
  fork right 220 { width: 7, boost at 80 }
  turn left 120 radius 75 bank 12
  straight 180 { boost at 60, scenery: bridge }
  turn right 50 radius 130
  straight 300 { boost at 120, scenery: stands }
}
```

| Piece | Written | Notes |
|---|---|---|
| Straight | `straight 220` | 10 to 2000 long |
| Bend | `turn right 70 radius 90` | `left` or `right`, 5 to 350 degrees, radius 15 to 1000 |
| Ramp | `ramp 18 height 3 spin roll` | 8 to 40 long, height 0.5 to 8. At least 4 times as long as high. `spin`: none, flat (like a plate), roll, flip (end over end) |
| Shortcut | `fork left 200` | 100 to 600 long. The main road swings out; the shortcut leaves on the named side, nearly straight and narrow |

- After the numbers, a bend, straight or fork takes `climb 8` (metres up; negative goes down). A bend also takes `bank 10` (0 to 30 degrees).
- In `{ }`: `boost at 90` (metres from the start of the piece; repeat for more), `scenery: ...`, `width: ...` (8 to 30; for a shortcut 5 to 12).
- `scenery`: palms, pines, towers, neon, rocks, stands, cranes, fields and none go on until the next one is named. tunnel, bridge and arches belong to their own piece only.
- `width` of a track: 8 to 30. 14 to 17 is good; under 12 is rough with rivals.
- `loop: yes` closes the road by itself with a last stretch. It can only do that when the turns add up to about 360 degrees one way (right minus left) and the last piece ends some way behind the start line, heading towards it.

**Making a loop close.** Draw it on paper as a rectangle with bumps: four sides, about 90 degrees at each corner. Every extra bend one way needs the same the other way. If the road does not close, or the engine had to add a long plain stretch, `write` says how far the end is from the start line and mostly also what closes it: new lengths for two straights, or pieces to add at the end. Do what it says, then give the new pieces scenery and boosts. When it names nothing, first make the turns add up to 360.

**Bridges.** A road may cross over itself if one part is 7 m or more higher. Climb before, come down after.

### Races

```wv
car "Tern" { stars: 0 }
look plain { time: day }
track "Ring" {
  look: plain
  straight 300
  turn right 180 radius 90
  straight 300
  turn right 180 radius 90
}
race "First Light" { track: "Ring", laps: 3, rivals: 5, level: 0.2 }
```

- `track` is needed. `laps`: 1 to 10 (1 on a sprint). `rivals`: 1 to 7.
- `level`: 0 to 1, how good and how fast the rivals are. The kit works out their speed for each race.
- `goal` and `paint`: see below.

### Rewards, goals and rivals

```wv
rewards { on: yes, coins: normal }

rival "Vex" { car: "Tern", colour: #ff2e63, mood: angry, says: "Stay out of my way!", says_won: "Too slow!", says_lost: "This is not over!" }

car "Tern" { stars: 0 }
look plain { time: day }
track "Ring" { look: plain
  straight 300
  turn right 180 radius 90
  straight 300
  turn right 180 radius 90
}
race "First Light" { track: "Ring", level: 0.2, goal: perfect_nitro, paint: gold }
```

**`rewards`** makes players come back. With `on: yes`:
- Every finished race pays coins: 500, 375, 300 by place, 250 behind that. Clean drifts and perfect nitros add up to 100.
- Coins buy steps of engine, tyres and nitro: three each, for 250, 600 and 1200. They belong to the player and work in every car. Cars still open by stars.
- Each race has a goal. It counts only with a star, so in the first three. The first time it pays 100 and wins a new paint.
- A star in the last race opens a second round: the same races, faster rivals, harder goals, pay times 1.5.
- `help`: each finish of a race without a star makes its rivals a little slower, until there is one; from two first places in a row on the next rivals are faster, until the player does not win. The player is not told. `help: no` turns off both.
- A shop sells what never changes a race: 3 nitro flames, 3 tyre smokes, the paint of a missed goal after round one, and the main rival's colours after 3 wins against that rival. `flames` and `smokes` name up to 3 colours each: `flames: #4dff88 #ff4fd8`. `shop: no` closes it.
- `coins`: few, normal, many. Pay and prices move together, so the game keeps its pace. There are no numbers to set: with other ones all is bought after one race, or nothing ever.
- `on: no`, or no block: no coins, upgrades, goals or second round, only stars.

**A race** may name its `goal`: no_walls (at most one hard hit), shortcuts (every one, in each lap), perfect_nitro (several), time (under so many seconds), long_drift (several; a long drift lasts 1.5 seconds or more), beat_rival (finish ahead of the main rival). The kit sets the numbers so that whoever tries can do it and nobody does by luck. Name none and it picks one that fits; in the first two races that is an easy gift, in the last one mostly beat_rival. A later goal of the same kind asks for more. `play` chooses the goals, and says when yours does not fit. `paint` is what the goal wins: lime, violet, coral, sky, black, gold, matt, chrome, or a colour such as `#d9a520`.

**`rival`** is a person to beat, with or without `rewards`. All of it may be left out; the kit has names, cars, tags and lines for each mood.
- `mood`: calm, friendly, proud, sly (takes shortcuts), angry (brave, pushes, hard words).
- `says` before a race, `says_won` when the rival wins, `says_lost` when the player does. `says_again` for the main rival, before a race when the player was ahead the last time. At most 40 letters each; longer ones are cut. Several lines take turns: `says: "Move! / My road!"`.
- `tag`: a few words beside the name, as "never lifts". At most 24 letters.
- The first rival is the main one, or the one with `main: yes`: comes back in every third race, the last one and all of the second round, and saves nitro for the last straight. At most 8 rivals.

## What people ask for

| Wish | Change |
|---|---|
| Give more coins, lots of coins | `coins: many` |
| Coins are too easy | `coins: few` |
| Make cars cheaper | lower `stars` of the cars. Cars cost no coins |
| No money in my game | `rewards { on: no }` |
| The rival should be angry | `mood: angry` in the `rival` block |
| The last race is too hard | lower its `level` by 0.1 to 0.2 |
| It is too easy | raise `level`, or more `rivals` |
| Add gold paint | `paint: gold` in a race: its goal wins it |
| A police chase | tell the person that there is no chase and no police yet; the nearest is `rival "Officer" { mood: angry, main: yes }`, who pushes, in a race with `rivals: 1` |
| Losing should not make it easier, winning not harder | `help: no` in `rewards` |
| Pink nitro flames | `flames: #ff4fd8` in `rewards`: the shop sells it |
| Make a race game with my bike, rival is angry, give lots of coins | tell the person that there are no bikes yet; `body: buggy` in their colours, `mood: angry`, `coins: many` |

## What makes it good

### Tracks that are fun

- **Aim at 60 to 120 seconds a race.** A car covers about 55 m each second: 4,000 to 6,000 m in all, so 2 or 3 laps of 2,000 m, or a sprint of 4,000 m.
- **Something new every 5 seconds,** about 250 m: a bend, a ramp, a shortcut, a boost, a new sight. Never 700 m of plain road.
- **Mix the bends.** Radius 60 to 100 with 60 to 120 degrees asks for a drift, which fills the nitro. Radius 120 to 200 is taken flat out. Three equal bends in a row are dull; a tight one after a fast one is exciting. Left after right makes a swing.
- **Bank** tight bends 6 to 12, so that they can be taken quickly.
- **Start** with a straight of 200 or more. End a sprint with one of 250 or more.
- **Ramps** need speed and room: 120 m of straight before, 200 to 280 m after. Height 2 to 4 is right. Use one or two on a track; make one the big moment, with `spin roll` before a view.
- **Shortcuts:** one on a track, with a straight or a gentle bend before it. Put a boost inside, so that it is worth the risk.
- **Boosts** belong where the way ahead is clear: on straights, 60 m or more before a bend.
- **Height** gives views. Climb 8 to 15 over one or two bends, race along the top, then drop.
- **Give each track one sight to remember:** a tunnel that opens onto a bridge, stands at the finish, neon after a dark climb. Change scenery 3 to 5 times a lap.

### Places that differ

Change at least three of: time, weather, ground colour, scenery, shape of the road. For example a wet harbour at dusk (cranes, palms), a dusty noon desert (rocks, wide long bends), a snowy pass (pines, tight and steep), a neon city at night (sprint, neon, towers). A place with the same road and other colours still feels the same.

### Cars that differ

Give each car one thing it is best at and one weakness, another `body`, and a paint that nobody confuses. The dearer car should win a race against the cheaper one.

| Role | speed | pull | grip | drift | nitro | stars |
|---|---|---|---|---|---|---|
| Friendly start car | 290 | 0.55 | 0.6 | 0.55 | 0.5 | 0 |
| Quick off the line, holds bends | 298 | 0.8 | 0.8 | 0.65 | 0.45 | 2 |
| Drifter, wild in bends | 315 | 0.7 | 0.4 | 0.95 | 0.6 | 6 |
| Jumper with strong nitro | 318 | 0.95 | 0.65 | 0.7 | 0.8 | 10 |
| The dream car | 350 | 0.85 | 0.8 | 0.65 | 0.9 | 14 |

The last car should open before the last race for somebody who always comes second: at most 2 stars for each race before it, so 14 with 8 races. `play` fails a later one.

There are cars only: no bikes, trucks or boats. The nearest to a bike is `body: buggy`; to a truck `body: buggy, height: high`. Say so to the person.

### Difficulty that grows

- First race: under 60 seconds, so one lap, `level: 0.2`, 4 or 5 rivals, the widest and gentlest track. A beginner should come in the first three, and buy the first upgrade right after it.
- Then raise `level` by about 0.1 a race, up to 0.85 or 0.9 in the last. Use each track twice: later with more laps, more rivals and a higher level.
- Rivals stay near the speed the player brings, so a faster car or engine helps, but does not make the late races a walk. In `play`, the careful driver should win nearly always, the average one most early races and fewer late ones, and the hurried one rarely after the start.

### Names and feeling

Short names that make a picture: "Salt Shaker", "White Out". One mood for the whole game, and music that fits it. No real car makers, models, places with a trademark, or names from other games.

## Reading play

- **FAIL** must be fixed: a race that cannot be finished or won. **WARN** makes the game worse. Both end with `->` and a change.
- "Wins: careful 5/5, average 4/5, hurried 1/5" counts races won out of races driven. All three at 5/5 is too easy.
- **Three tables** follow in a game with rewards: a player who is always second, one who wins everything, and a person who makes mistakes and tries again. Each line is a race: car, steps of engine-tyres-nitro, speed of the rivals beside the player's, goal, coins, what is bought, and the places of the test drivers with just that. It fails a race that cannot be won with what the player has by then, one from the third on that is won without drift and nitro, a last car that comes too late, and a person who gets no star in four finishes in a row. Good is about 1.5 finishes for each race and never more than two in a row without a star.
- Drifts and nitro near 0 mean too few real bends. Many crashes mean a bend that surprises: see its line.
- `drive.png`: is the road easy to read? Does each place look like itself? Is there something to see on both sides? `maps.png`: does each track have its own shape, with ramps on straights? `cars.png`: can you tell the cars apart at once?

## What play cannot tell

The races are real: the same rules and physics as in the finished game, driven by three test drivers. But no person and no phone took part. Nobody has yet judged how the driving feels in the hand, how the game looks and sounds on the phone, how smoothly it runs there, or whether it is fun. The pictures are drawn by the kit; the phone's picture has more detail. Tell the person this, and ask them to play it. `Test my phone` in the game's settings measures the speed on their phone and gives a line of text that they can send you.

## Limits

- This section makes racing games only, and `ship` makes a web file only: no app store file.
- You cannot add new rules, buttons, screens, models, pictures or sounds of your own yet. If the person asks for one, say so.
- No online play, no real money, no advertising, no waiting times, no boxes with chance. Progress is saved in the browser that plays the game.
- At most 40 files of 200 KB, 12 cars, 16 tracks, 20 looks, 40 races, 8 rivals. A name has at most 40 letters.
- A track has at most 200 pieces and 12 km. A piece has at most 12 boosts. The smallest radius of a bend is half the width of the road and 8 m more: 16 on a road of 16. A race over 300 seconds is not tested, and `play` fails it.
