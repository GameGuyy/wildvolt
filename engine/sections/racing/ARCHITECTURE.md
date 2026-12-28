# How racing is built

For whoever changes this section. An agent that makes a game reads `guide.md`, not this.

## The idea

An agent says what a person wished for. The engine makes that, proves that it is a game, and packs that and nothing else.

1. **Generator** (kit): a few words become full data: a vehicle of parts, a road of pieces, the rules of a race.
2. **Builder** (kit and page, the same files): data becomes a mesh, a road, a race that runs in steps.
3. **Maker** (kit): test drivers play it, checks judge it, the packer leaves out all code that this game does not use.

**A race is a template with five slots,** and a wish may fill any of them in its own way. None knows what stands in the others.

| Slot | Answers | Data |
|---|---|---|
| who | what is ridden, and how it moves | `ride`, `parts` |
| mechanics | what the player manages: boost, breath, heat, fuel, damage | `meters`, `acts` |
| where | the road or the open slope, and the look | `track`, `look` |
| what for | who wins, who is out, when it ends | `rules` |
| what is met | gates, obstacles, traffic, things to collect | `things` |

`bicycle`, `mountain` and `elimination` are recipes: a few lines of data in the generator. An author can write out the same data by hand. The names never reach the page.

## Laws

1. **One rule book.** The page and the kit run the same `rules/`. A test runs the cut page's race and compares its fingerprint with the kit's.
2. **Data, not modes.** `rules/` and `page/` never ask for the name of a format or a vehicle.
3. **Pay for what you use.** Code that a game does not use is not in its page.
4. **Content too.** What was not wished for is not in the game: no coins, shop, upgrades, stars, second vehicle or talking rivals unless somebody asked. `play` names whatever goes beyond the smallest game.
5. **Old games stay.** A game of `car` blocks and plain races keeps its fingerprints, looks and screens. Its page grows by 3 KB at most.
6. **Nothing is promised that is not there.** What cannot be met is refused by name, with the nearest thing that can.
7. **It must be a game.** For each format, over 40 seeds: idle hands win 5 % at most; the careful driver wins 60 % or more and at least 25 points more than the hurried one; for scores, careful has 1.5 times the score of hurried. A format that misses this is refused until it passes.
8. **Same seed, same thing, everywhere.** Generated things use `core/maths.mjs` for sin, cos and chance.
9. **A step makes no garbage** and depends on nothing but the race and the input.

## Files

```
rules/  data in, a race out. No drawing, no words for people. On the page.
  ride.mjs       what a vehicle can do, with a car's numbers as the usual ones
  sim.mjs        one step: controls, movement, walls, touches. Knows no winner
  events.mjs     what happened in a step: the list that all others read
  moves.mjs      (not built) MOVES: ways of moving that wheels have not. Reached through the table only
  referee.mjs    places, out, clock, score, the end and the result
  things.mjs     (not built) what else is on the road: gates, obstacles, traffic, things to collect
  track.mjs      a road from pieces
  drivers.mjs    test drivers and rivals. All want to come in first; an aim by `roles` or by score is not built
  words/         the words of vehicles, roads and races, each with its fields and checks. lang.mjs puts them together. Kit only
make/   (not built) the generator. Kit only, but tracks.mjs is also in the page of a game with a `fresh` road
  tracks.mjs     a road from a few numbers and a seed, the best of several
  vehicles.mjs   recipes for vehicles: to parts and ride
  formats.mjs    recipes for races: to rules, what they show and how they are judged
  wishes.mjs     what people say: to recipes, or to what cannot be done and what is nearest
page/
  garage.js      SHAPES: every vehicle as it is drawn, whatever it is made of. Reached through the table only
  paint.js       colour and mirror of the paint, for all of them
  parts.js       (not built) the mesh, joints and shader of a vehicle made of parts
  carbody.js     the bodies, paint and shader of `car` blocks
  wheels.js      wheels, for both
  happenings.js  HAPPEN: what is seen, heard and felt for each event
kit/
  checks.mjs     what is wrong with a road; checks-races.mjs and checks-vehicles.mjs with races and vehicles
uses.mjs         reads a compiled game: which optional code its page needs
```

`sim` tells events. `referee` reads them. Page, watch, playtest and checks read both. The referee writes only `car.out`, `car.finishedAt`, `car.place`, `car.pace`, `car.lap`, `car.burst` at the finish, `race.laps`, `race.clock`, `race.phase` at the end, `race.result` and its own counters. `sim` reads `car.out`, and `race.sheet.still` to let all roll home.

## ride: `car.ride` of each vehicle

Every number has a car's as its usual one, in plain metres and seconds. `sim` never works a limit out of a top speed: that changed old races without a test seeing it. Only the generator scales them, once, into the data. What equals the usual is not stored. Factors of 1 keep old results to the last bit.

| Field | Usual | Meaning |
|---|---|---|
| `wide`, `long`, `tall` | 2, 4.4, 1.3 | metres. `long` 1 to 12, `tall` to 4 |
| `mass` | 1 | shares in a touch: the heavier one moves less |
| `pull`, `hold`, `steer` | 1, 1, 1 | factors on gaining speed, on holding a bend, on turning |
| `brake`, `creep`, `hill` | 27, 7, 6 | braking, the least speed under the brake, what a slope does |
| `drift_from`, `crash_from`, `see` | 17, 24, 25 | from which speed it slides, from which a wall wrecks it, from which drivers drift |
| `rest` | 0 | bar filled each second by itself (breath) |
| `skid` | 0 | seconds that sideways speed lasts (boat, hovercraft, sled) |
| `rise`, `low`, `high` | 0, 0, 0 | metres a second up and down by hand, between two heights (aircraft) |
| `jump` | 0 | speed upwards of a jump by the first button (horse, runner) |
| `lean` | 0 | radians into a bend |

Not in `RIDE` yet, as nothing reads them. Each goes in with the code that does. What is heard goes by the body of a car until then.

| Field | Usual | Meaning |
|---|---|---|
| `falls` | roll | `roll` or `slide` in a crash |
| `acts` | drift, nitro | the two buttons: drift, brake, jump or none; nitro, sprint or none |
| `shows` | 0 | what the dial reads at top speed; 0 is the game's own scale |
| `sound`, `trail` | motor, smoke | motor, hum, hooves, steps, water, wind, none; smoke, spray, snow, none |

Grid rows stand max(9, longest + 3) apart. Touches are looked for within max(12, longest + 2). Walls take half the width and sin(yaw) of what is longer than 4.4.

## meters: `car.meters`, the mechanics (built in wave 1)

A meter is a bar that something fills, something drains, and that changes the vehicle when it is empty or full. Without the field a vehicle has the one bar of a car, the nitro, bit for bit as before. At most 3, of which 2 are shown.

| Field | Meaning |
|---|---|
| `name`, `from` | the word and icon that the player sees; how full it is at the start |
| `fills` | amounts a second or for each event: `rest`, `coast` (downhill without effort), `draft` (behind another), `drift`, `near`, `trick`, `pick`, `gate` |
| `drains` | the same way: `effort` (gaining speed by itself), `climb`, `act` (while its button is held), `always`, `hit` |
| `empty`, `full` | factors while it is so: `{ top, pull, steer }`, or `out: yes` |
| `back` | how full it must be again before `empty` ends, so that it does not flicker |

Each button of `acts` names the meter that it drinks from. A bicycle down a mountain:

```wv
vehicle "Downhill" { like: bicycle, acts: brake boost
  meter stamina { from: 1, fills: rest 0.03 coast 0.12, drains: effort 0.05 climb 0.10, empty: pull 0.4 top 0.7, back: 0.25 }
  meter boost { from: 0.2, fills: trick 0.3 near 0.1 draft 0.08, drains: act 0.3 }
}
track "Down" { look: alps, like: mountainside, edge: open, width: 60, drop: 400 }
```

A mechanic must change what a good player does: the test driver that manages the meter beats the one that ignores it by 3 % of the time at least, or the meter is refused as decoration.

## forms and ground: one racer, several ways to move (built in wave 1)

A penguin waddles and slides on its belly; a skater pushes, rolls and grinds; a frog kart drives and swims. So a vehicle may have up to 3 `forms`. A form is a set of `ride` fields and a pose that replace the usual ones while it lasts:

```wv
vehicle "Pip" { like: none, acts: slide jump
  form slide { while: act, top: 1.5, steer: 0.4, hill: 14, pose: belly }
  form swim { while: water, top: 1.2, pose: belly }
}
```

`while` is `act` (its button is held), a ground, `air` or `rail`. A piece of road names its `ground`: road, snow, ice, grass, sand, water. A ground holds factors on `hold`, `pull` and `top`, and a ride may answer to it in its own way. What a form costs or fills stands in the meters.

## No thing is special

The recipes are shortcuts and never the limit. An agent that is asked for something without a recipe writes it from the same tables: parts for the body, ride and forms for the movement, meters for the mechanics. So nothing is built for one vehicle. **Whatever is added must serve three racers that have nothing to do with each other,** and the first proof is three at once:

| | Bicycle | Skateboard | Penguin |
|---|---|---|---|
| Body | frame, wheels, rider who pedals | deck, small wheels, rider who pushes | round body, flippers, feet; no vehicle at all |
| Moves | pedals, leans, coasts | pushes, jumps, grinds rails | waddles, slides on its belly, swims |
| Manages | stamina and boost | balance and tricks | slide speed against steering |
| Where | open mountain | street with rails and ramps | ice, slope and water |

A fourth that nobody planned for (the reviewer picks it) must then be made by an agent with the guide alone, without a change to the engine.

## Open slopes (built in wave 1)

`edge: open` on a track: no walls. The way is 20 to 80 m wide with many lines through it; beyond it the ground slows a rider more and more and leads back. Trees, rocks and jumps are `things`. `drop` is how far it goes down in all, and with a ride that gains speed from the slope (`hill`) the mountain is the engine. It is still a way from the top to the bottom: nobody turns round or rides off in any direction.

## parts: `car.parts` of a vehicle that is no `car`

`{ palette: [up to 8 colours, 0 is the paint], joints: [...], parts: [...] }`.
- A part: shape (`box`, `ball`, `rod` between two points, `tube` through points, `plate` an outline with a thickness, `wheel`), place, size, turn, colour, shine, glow, joint, mirror.
- A joint: place, parent, axis, motion: `roll` with the way, `steer`, `swing` with the pace and a phase (legs, pedals, oars), `flap`, `turn` always.
- At most 60 parts, 12 joints, 8 colours; 2,000 triangles near and 400 far.
- One draw call for each vehicle: the joint's number stands in the vertex, the poses in a uniform. `poseJoints(out, joints, state)` is one pure function for the page and the kit's pictures.
- The builder stands on `Shape` of the core. The larger model maker of the branch `models-in-core` would cost a page 37 KB before the first shape; its proportions are the source for the recipes, its code is not used.

Everything that asks what a vehicle looks like asks its garage item: `{ near, far, wheels, contacts, pipes, lamps, box, paint }`. `box` is made of `wide`, `long` and `tall`, and shade, sparks, camera and garage distance come from it. An unknown body is an error, not a coupe.

## rules: `race.rules`

A plain race has none and runs as before.

| Field | Meaning |
|---|---|
| `rank` | keys in order: `done`, `dist`, `score`, `lives`. Before them always: who is in, then who went out later. After them always: `dist` |
| `out` | a list: `{ last: 'lap' }`, `{ last: 20 }` (seconds), `{ by: [knocked, crash], lives: 3 }`, `{ caught: { within: 8, for: 3 } }`. One `by` at most, since a racer has one count of lives; `thing` in it waits for things.mjs. Who came in is safe |
| `clock` | `{ from: 30, gate: 8 }`: runs down; each gate gives seconds. Nothing tells a `gate` before things.mjs is built |
| `score` | `{ drift: a second, trick: a turn, near, knockout, pick, gate }`. A drift counts at its clean end and is lost at a wall. Nothing tells `pick` and `gate` yet |
| `end` | a list; the first that is true ends it: `{ when: done, clock, time (at), left (count), caught, out; gives: win, lose or rank }`. `done` and `out` speak of the player |
| `par` | `{ of: time, score, dist or lasted; steps: [first, second, third] }`: a race against numbers. The kit drives it to find them |
| `cast` | `{ player: [names], rivals: [names] }`. Without it, only vehicles of one kind meet |
| `roles`, `sides` | the aim of each starter, which only the referee reads so far: before a chase can be offered, drivers must hunt and flee, and who flees must start ahead. The side of each, with the points for places |
| `band` | how rivals are held near the player: `{ slow, fast, spot }`, or `no`. Usual: as in a plain race |
| `mercy` | `{ from: 20, rest: 30, hard: 2 }`: how well the player is protected from knocks |
| `start` | `{ bar, level, launch }`: the bar at the start, all on one line, a push for a tap at the right moment |
| `things` | `[{ kind, s, x, wide, high, does, moves }]`, sorted, at most 64 |

When a racer goes out: `car.out` is the second, it rolls to the side, touches nothing and fades. The leader's new lap takes the last one still in.

**Coming in.** Only where an end is `done` does a car come in at the line, slow down and give the wheel away. Without one `race.laps` is Infinity on a loop: laps count on until the race ends in another way. On an open road all come in, since there is nowhere to go. When a race ends and nobody races on, all roll home.

**The end** is always one event `over` and `race.result = { place, of, won, why, by, stars, value, ranked }`. `stars` come from the place, from `par`, or are 0 for a loss. `ranked` is true when they come from the place, and only then do the cards speak of one: see `isPlaced` in `ui/finish.mjs`. A time as `value` has only who came in, or who caught them all; else it is null, which no `par` of time pays. Who is out has not won, though all others are out too. `race.measure = { of, better: less or more }` is known when the game is compiled, so saves and menus need no race. Nobody but the referee counts stars from a place.

**Written out.** The referee and the page take these as they are and check nothing, so whoever writes `rules` gives:

- `measure: measureOf(rules)` in every race with rules, beside them. Without it the best of the race is a time.
- `out` as a list, also of one; `{ by, lives }` always with `lives`.
- `band: false` for `no`; its `spot` is `[from, to]` in metres before the player.
- `roles`: `flee` or `catch` for each starter, the player first. `sides`: `{ of: [the side of each starter], points: [of each place] }`.
- `start.launch`: `{ from, to, push, wait }`. `mercy`: all three numbers.
- `judge` beside the rules, by which numbers the kit judges the race. It is not packed.

**To refuse,** with the line to change: `last: lap` on an open road; an open road without an end `done`; a second `by` in `out`; `clock` without gates, `thing`, `pick` and `gate`, until things are built; `roles`, until drivers have aims; `score` and `lives`, until the screen of a race shows them; `when: out`, `left` or `caught` without an `out` that can bring it; an end that the player may never reach, so that the race goes on for ever; `rivals: 0` without a `par` or an end that can be lost (until the language has rules it is refused always); `level: yes` when all vehicles side by side need more than 0.9 of the road.

Today the language refuses every one of these fields, as it does not know them. A test holds that.

**What is shown.** The clock counts down where a race ends by `clock` or `time`. Laps without an end have no "of 3", and who races alone sees no place. Not built: `race.shows`, made from the rules, with at most two of `score`, `lives`, `gap`, `last_out`, `side`, each a line in a table that `Hud.update` walks.

## The language

`like` names a recipe in every block. A field that is written replaces the recipe's whole field. `car` stays what it is; `vehicle` takes every field of `car` and of the tables above.

```wv
vehicle "Frost" { like: bicycle, paint: #38b6ff }
track "Ridge" { look: snow, like: mountain, length: 3000, twisty: 0.8, hills: 0.9, seed: 4182 }
race "Last One Out" { track: "Ridge", like: elimination, rivals: 5 }
```

By hand, in flat lines as roads have them:

```wv
vehicle "Tub" { skid: 0.8, acts: brake nitro, trail: spray
  box at 0 0.4 0 size 1.8 0.6 3.4 colour paint
  rod from 0 0.7 -1.2 to 0 1.6 -1.2 thick 0.05 colour dark
  wheel at 0 0.5 -1.8 radius 0.3 wide 0.1 colour metal roll
}
race "Hold On" { track: "Ridge", rivals: 5
  out last every 20
  end left 1 gives win
  end out gives rank
}
thing "Banana" { like: banana, does: spin }
track "Ring" { look: snow
  straight 300 { thing "Banana" at 90 }
}
```

- Races: laps, time_trial, elimination, checkpoint, drift, stunt, drag, team, `chase` (the player catches), `flee` (the player gets away), battle, survival.
- `fresh: yes` on a track: the phone draws a new one each time, checks it, drives it once, and falls back to one of 32 seeds that the kit has proved. No goal and no best time belong to such a road.
- `inspect race "Name"` and `inspect vehicle "Name"` print the written-out recipe, to copy and change.

## Packing

`uses(game)` gives sets: `{ shape, move, rule, thing, make }`. `onlyUsed` keeps a way whose set holds it and **throws** on a kind that nobody named, on a mark that stays, and on a way that is used but has no code, for the kinds in `CODED`. A piece may stand in another. Marks stand round a whole file, round statements of a plain function or round entries of a table, never in a switch or a class: the build drops those without a word, so it counts marks before and after and fails when they differ. Optional code is reached through a table (`MOVES[...]?.`, `HAPPEN[...]?.`), or by a call that stands between marks of the same piece. A test cuts each piece of the rules and looks for names that are gone.

| Unit | Most |
|---|---|
| parts | 12 KB |
| referee beyond a plain race | 4 KB |
| things | 5 KB |
| each move | 2 KB |
| tracks | 8 KB |

## Polish

The person makes a game for fun and compares it with the games on their phone. A thing that works but looks or feels cheap is not done. Every wave has a critic for this alone, who judges pictures and moving play, not code.

- **Smooth:** 60 frames a second on a cheap phone, 19 of 20 frames within 20 ms, no pause over 50 ms in a race. The quality levels give up detail before they give up frames.
- **Answers at once:** the vehicle visibly turns within 100 ms of a touch.
- **Every event is seen, heard and felt:** each entry of `HAPPEN` has a sight, a sound and a movement of the camera or the hand. A meter that runs empty is noticed without looking at it.
- **Alive:** riders lean, pedal and brace; nothing slides about as a stiff model. A vehicle has weight: it squats, dips and settles.
- **Whole:** title, choice, race, finish and again, in one style, with sound, and with words that are true for this vehicle and this race.
- **Beautiful from the player's place:** judged from the chase view on a phone's screen, upright and sideways, by day and by night.

Test drivers and pictures cannot tell how a game feels in the hand. That is judged by a person with a phone, and until then it is called untested.

## What a new thing must pass

- **Vehicle:** somebody who is not told the name says what it is from the kit's picture, from the side and from behind.
- **Ride:** careful is ahead of hurried by at least as much as in a car. Nobody gets stuck.
- **Road:** 95 % of 200 seeds are accepted; no two of 50 look the same by the measure in `make/tracks.mjs`.
- **Format:** law 7, and each way to end gives one card, one payment and one save.
- **Page:** boot, garage, race and finish in a browser, with the code cut.

## What this cannot do, and says so

Racers go one way, along a road or down a wide open slope. A world to roam in any direction needs another movement model beside this one; so do open sea, free flight, arenas and open cities. Trailers that bend, pit stops, two players and online play are not there either.
