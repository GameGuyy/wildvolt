# How Wildvolt makes a race

For whoever builds the engine. An agent that makes a game reads the guide (step 7), not this. Marks: **[M]** measured, **[C]** calculated from measured parts, **[I]** inferred, **[N]** not built. All times were taken on a Mac under heavy load. **Nothing has been measured on a phone yet.** [M1], [M2] and [M3] come from the trials `attack/repair-1`, `-2` and `-3`: `w` holds reader, world, chain of stages and proof as one; `b`, `b2`, `b3` the bodies.

## The idea
A person wishes. An agent writes a few short text files. The kit checks them, plays them, shows pictures and faults, and packs one HTML file.

**The engine knows how things move, look, sound and are proved. It never knows what they are.** No creature, vehicle, mechanic, track type, race format or way to win has a name in the engine. Whatever a wish names is written in the game's own text.

| Block | Says |
|---|---|
| `game` | title, language, first stage, values that are kept |
| `stage` | who takes part, what is good, when it ends, what comes next |
| `place` | the space, its ground, its layers of numbers, its route |
| `kind` | anything that exists: its numbers, its rules, how it plays |
| `body` | what a kind looks like and how its parts move |
| `look` | light, colours, air, far away, camera, music |
| `cue` | one moment that is seen, heard and felt |
| `make`, `list` | a formula or a row of constants with a name |

Five ideas carry the rest. A new wish should be met by one of them before a word is added:

1. **One table of words** with form, least and most, in `core/wv/words.mjs`. The reader, the faults, the guide's reference and `uses` are made from it. A plain number outside its bounds is a fault; a formula is held between them when it runs.
2. **A game is a chain of stages.** A menu, a shop and a race are the same thing. With `rank` a stage is a *contest*, without it it is *quiet*.
3. **A surface is a direction and a depth.** Floor, wall, ceiling, slope and block have one rule, and each thing has its own `down`.
4. **A colour is a formula of a place.** So stripes, lanes, kerbs, spots, hills and skylines need no list.
5. **A mind is a pair of hands and nothing else, and all hands go through one gate** (see Hands) that lets through only what a thumb on this screen can do. So a robot is the author's mind with one thing changed. What a mind may *know* the gate cannot hold back; the proof asks about it.

## Laws
1. **One rule book.** Page and kit run the same `world/` and the same compiled rules. A test compares the fingerprint of the state in the packed page with the kit's.
2. **No subject in the engine.** A test fails when a file of the engine holds the name of a kind, mechanic or format of any test game.
3. **Only what was wished for.** Code, sounds and content that the game's text does not use are not in the page. Coins, shops, stars and rivals exist only when the text says so.
4. **A wish adds text, never code.** New engine code must serve three wishes that have nothing in common, or it is refused.
5. **Same seed, same result, on every phone.** `again` takes the next seed from a counter that is kept.
6. **A step makes no objects.** What the browser boxes by itself is measured, see Speed.
7. **Nothing is swallowed.** What the reader can see is a fault with its line, the limit and the nearest thing that can be made. What only a run can show has one rule: *what is not there reads as 0, no or no word, a write to it does nothing, and each is counted by line* and becomes an ask. That holds for lists, rows, letters, cards, a write outside a layer, a thing beyond `most`, a start value or a number of racers out of bounds, a cue cut by its budget. A lost event is a fault.
8. **Proof before the file.** A game that crashes, never ends or ignores its player is not packed.
9. **Old games stay.** Games of `car` blocks are built by the old section with its own copy of the old core.

## What is fixed
These say **how**, never **what**: the mover; contact; the camera's spring; feet that stay planted, wheels that roll, ends that lag; one light and one material; the least and the most of a cue; the start and the end of a contest; the screens; the hands of a phone; the step of 1/60 s; limits of work and size. The author decides every number, word, shape, colour, cue, card, gauge and stage in them. A thing may be added here only when it names no subject.

## Space
Metres, seconds, degrees. `s` along, `x` to the right, `h` up. A place is a box in these three.

```
place NAME {
  s: a..b   x: a..b   h: a..b
  edge s|x|h: wall | open | join        wall stops, open lets out, join makes a loop. Usual: wall
  down: S X H                           where weight pulls at first. Usual: 0 0 -1
  ground: EXPR of s, x                  height of the floor; a layer is read smoothly here. Usual: 0
  pieces { M [bend DEG] [rise PERCENT] [roll DEG] [wrap -0.6..1] [wide M], .. }     optional: the form of the way, stretch by stretch, 256 at most
  layer NAME s|x|h a..b [s|x|h a..b] cell .1..100 [= EXPR] [as raise | block .1..100 | over] [colour EXPR]
  route cell M cost EXPR to EXPR        gives `togo` and `lead`; 4,096 cells at most
  scatter BODY most 1..4096 [share EXPR] size .05..60 .05..60 [seed N]        `most` are tried, each stays with this chance; drawn only
}
```

- **A layer is a grid of numbers with a name.** Rules read and write it with any `vec`, and its bounds are its own. So it is a memory too: time along `s`, round along `x`. Beyond its edge it is read as at the edge.
- `raise` lifts the ground, `block M` is solid from 0.5 up and drawn as walls of that height with smooth edges, `over` is a ceiling. In its colour `value` is the number of the layer, read smoothly.
- **The form of the way.** A stretch bends and climbs evenly by what it says, and *ends* with the `roll`, `wrap` and `wide` it says, eased from the stretch before. `wrap` closes the way from side to side: 1 is a tube, 0.4 a gutter, 0 flat, below 0 the back of a log. This is what `parts/places` draws: the forms of all its 28 places, written like this and read back, lie within 6 degrees of heading and roll, 10 % of the climb, 11 % of the width and 0.13 of wrap; 895 bytes of text in the middle [M3].
- **One rule for bank, gutter and tube:** where the way leans by an angle, weight pulls to the low side by its sine and onto the way by its cosine, 0.3 at least. So a thing on the roof of a tube slides down its side and never drops through the middle. A ball finds the middle of a gutter, a road that rolls 20 degrees lets a car drift, a narrow stretch pushes in [M3]. A thing with a `down` of its own ignores the lean.
- `ds = v / (1 - bend*x)`; the kit refuses `bend*x` above 0.8. The nose of a thing that drives with `go NUMBER` takes only the share `follow` of a bend by itself; the rest is steering. `go VEC` is written along the way and follows it wholly. `bend(s) rise(s) roll(s) wrap(s) wide(s)` can be read [N, step 1].
- `route` is worked out at the start. `reroute` works 256 cells a step, always in the same order, and the old answer holds until it is ready [N].

## Kinds
```
kind NAME {
  most: 1..256     size: WIDE TALL LONG      solid: yes|no      stand: yes|no      body: NAME|none
  SETTING: N ..                         the table below
  has NAME a..b = EXPR [show "Word" [as bar|dots|number|clock]]
  has NAME: KIND                        points at another thing, or at none
  label hand.PART "Word"                every hand that is read needs one; x and y share one
  start { STEPS }
  always { STEPS }                      every step
  when EVENT[(v: KIND [, power])] [once] { STEPS }        told by a rule, or `bump`
  when land[(power)] | edge[(power)] | beat | over[(place, won)] { STEPS }        told by the engine, without a partner
  mind { [has NAME a..b = EXPR ..] STEPS }        how it plays when no person does
}
```

| Setting | Usual | Bounds | Is |
|---|---|---|---|
| `pull` | 10 | 0..200 | the most that `go` can push, m/s each second |
| `grip` | 30 | 0..200 | the most that holds it against going sideways |
| `nimble` | 120 | 0..1440 | degrees a second of a full `turn` |
| `slip` | 12 | 0..90 | how far the nose may stand out from the way it travels |
| `follow` | 0.3 | 0..1 | share of a bend that `go NUMBER` takes by itself |
| `weight` `drag` `bounce` `mass` | 1 0 0 1 | 0..5, 0..20, 0..1, 0.01..1000 | |

- Every value and setting stays between its bounds and keeps what was last written, whoever wrote it. **Each block, setting and line of a stage stands once**, or it is a fault; only `when` may be repeated.
- **A kind without a `body` is drawn as its box.** What nobody shall see says `body: none`.
- **Pointers are the only relation needed:** owner, partner, rider, target, team. A pointer to a thing that is gone reads as none, and of none every number is 0, every yes is no, every place 0 0 0 [M3].
- **A mind writes `hand` and its own memory** (its `has`, which no rule can read), with `let if each repeat`. All else in it is a fault [M2]. A kind that reads a hand without a `label`, or takes part and has no `mind`, is a fault; only one that reads nothing but `hand.pick` in a quiet stage needs neither [M3].
- **Names.** What can stand in an expression (kind, kept value, list, formula, layer, `has`, `let`, `each`, an argument) has a name of its own that is no word which can stand in an expression, a colour or a CHOICE, or it is a fault: the word table marks those words, and a test tries each of them as a name. Bodies, cues, looks, places and stages are never mixed up with these. No name begins with `_`.
- **A bump is told when it begins**, with the speed into it, and again only after 0.25 s apart. This is remembered for each pair, so a large thing feels all that fit round it: 16 at once [M2]. The queue has four places for each thing that can exist. `bump` needs two solid kinds, or it is a fault; `once` handles a pair of the same kind once.
- Order in a step: minds and `always` by kinds as written and things by number, contact, motion, ties and holds, events, places. A rule reads the newest value. `drop` takes effect after the events, so what was told to a thing is still heard, **and its row is free from the next step on**. The trial used a freed row at once and never came back from a step in which a solid runner left sparks; with this it runs 200,000 [M3].

### Steps
```
let NAME = EXPR
TARGET = | += | -= | *= | /= EXPR       own value, kept value, setting, yaw, vel, down, size, a cell, THING.value; `vel` also *= NUMBER
LAYER[place, radius] = EXPR             paints a round spot, 8 cells at most
if E { } [else if E { }] [else { }]     `else` may begin a new line
each v: KIND [within M] { }             two deep at most
repeat i N { }                          i goes from 0; N at most 32, a plain number
go NUMBER | go VEC                      wants this speed ahead, or this velocity
turn -1..1        push VEC              a push in m/s each second
leap SPEED                              jumps now, or within 0.1 s of touching or leaving a surface
put THING at VEC                        sets a place
hold THING at VEC | free THING          carries it, in the holder's own directions [N]
tie THING long M [stretch 0..1] | untie THING        [N]
new KIND at VEC { value = E, .. } | drop [THING]
tell THING NAME [E]    cue NAME [E]    say TEXT    offer N, TEXT [, BODY]
finish    lose    wear BODY [N]    reroute [N]
```

Steps stand on their own lines or are parted by `;`. **A TEXT is words, or words and numbers joined with `+`**: `"Lap " + n`, `"Left " + (n - 1)`, `text(N, places)`, an entry of a list; it may be a branch of `if` [M3]. The page joins them when a piece changes. `say` appears at whoever says it.

### Expressions
- Numbers, yes and no, places, things. `+ - * /`, comparisons, `and or not`, `A if C else B`. Dividing by zero gives 0. No loop without a bound, no recursion, 64 brackets deep and 800 words a line at most.
- Of a thing: `at s x h vel speed yaw ahead side ground slope age nr place rank done out size down`, all settings and all its values. `ahead` and `side` are directions in the plane it stands on; `size` is one number, 0.1..10 times the size of its kind [M3]. Also `me`, `you` (the first person's thing), `time` (since the count), `dt`, `left` (racers still in), `beat`, `today` (a whole number for the date; the kit sets it).
- `make NAME(p, q) = EXPR` is a formula, `list NAME: N, N, ..` a row of numbers or of texts, never both, 1,024 at most; both stand outside all blocks. A text in quotes has 200 letters at most [N, step 1]. Formulas stand 12 deep at most.
- `LAYER[place]`, `ROW[n]` of a list or a kept row (from 0). Over a kind: `sum(v: KIND within M, EXPR)` is a number, `any(..)` yes or no; `most(..)`, `least(..)` and `nearest(KIND, M)` give **the thing** or none, so `most(v: KIND, v.s).s` is the number.

| Functions | Give |
|---|---|
| `abs min max clamp(v,lo,hi) floor sqrt sign mix(p,q,share) ease(share)` | numbers; `mix` also places and colours |
| `sin cos` of degrees, `wave(rounds)`, `toward(v, goal, by)`, `turnto(from, to)`, `wrap(degrees)` | -1..1, -1..1, a number moved on, the shortest turn, -180..180 |
| `vec(s,x,h) len(vec) dist(p,q) unit(vec) dot(p,q) facing(degrees) angle(vec)` | places, metres, degrees |
| `noise(vec)` or `noise(p, q)`, `dice(n)`, `chance(share)` | 0..1 smooth over about 1; 0..1 the same for n; yes that often, each step |
| `togo(vec) lead(vec) high(vec)` | effort to the goal, direction to it, height of the ground |
| `letter(text, n) length(text) text(n, places)` | pieces of text |

No example stands here, because agents copy examples. **What the trial does not have yet [N], each named in the proof of step 1:** it refuses `stand hold tie wear reroute today meant touch2`, the `vel` of a touch, `beat` as a number, the five functions of the way, a body on a card and `? a..b`; it reads `when beat`, `people count team stars` and `row` and does nothing with them; over a `join` a thing goes round, but nothing touches or sees across the seam. All else in these blocks is read, and `attack/repair-3/w/games/grammar.wv` uses nearly every word once.

## The mover
One function, `move(world, row)`, turns intent into motion. It has one frame: *up* is the surface that the thing stands on, or against its `down` in the air; *ahead* is its heading laid into that plane.

1. **Contact first,** so that surfaces have the last word. Solid things are a line along the body with a round edge of half its width. **A grid over all three axes finds who is near**, for contact, `within` and `nearest`. Its cells come in sizes of 1.5 m times 2, 4, 8 ..; each thing stands in the size that its longest side fits and looks for partners in its own and all larger sizes. So one rock among sheep costs no more than a sheep [M3]. It gives things in the order of their numbers, so a restored state plays on the same: 45 trial games do, with random hands [M2], also when things are made and dropped in every step [M3]. They part by mass, 6 cm a step at most, then by speed. Above 1.5 m/s both have a quarter of their grip and pull for 0.25 s, so a shove lasts. What pushes from behind slides aside to the nearer side.
2. The gate of the hands has smoothed the stick by 0.35 of the way each step, for a mind as for a thumb.
3. `go NUMBER` pushes ahead with `pull * min(1, missing speed / (1 + target/4))`. `grip` works sideways, in full from 1.5 m/s. `turn` turns the nose, but never more than `slip` out of the way it travels. `go VEC` pushes the same way towards the wish, and the nose turns **to the wish** at four times `nimble`.
4. Weight (18 m/s each second, turned by the lean of the way), pushes and drag are **added** to that. So a slope, a wind and a bump always count.
5. Leaps, with 0.1 s of patience before and after leaving a surface.
6. **Surfaces: ground, blocks, edges, tops of things.** Speed into one is taken away or comes back by `bounce`; speed along it stays. If the surface faces up for this thing, it stands. If not, `edge` is told, and a thing that drives with `go NUMBER` turns along it and keeps half its speed at least. Ground higher than 0.35 of the body and steeper than 60 degrees is a wall. It stays on ground that falls away no faster than three times its weight pulls. So a lip throws, a crest lifts and a landing keeps its speed, without rules.
7. Ties and holds, four rounds by position.

Speeds stay within 300 m/s. No rule moves the step's order or the camera. The page draws the height eased over a few steps.

| Case [M1; the row of 60 is M2; one trial each] | Before | Now |
|---|---|---|
| Full thumb for 2 s at 56 m/s: most slip | 180 degrees | 11 |
| Ramp of 2 m over 10 m at 18 m/s: upwards at the lip | -0.3 m/s | 2.7 |
| 18 behind 10 m/s, straight: past it after | never in 30 s, 1,653 bumps | 1.7 s, one bump |
| 60 balls pressed together: events lost | 36,528 of 54,674 | 0 of 782 |
| `down` turned over: runs, leaps and lands on the ceiling | impossible | yes |
| 240 solid walkers: a step alone; with one rock of 40 m far away; in a column along the third axis (microseconds, least of five) [M3] | 108; 531 to 5,081; 4,712 | 125; 192; 152 |

16 bodies with random thumbs, leaps and turned weight on hills, 5 seeds of 600 steps: no NaN, none outside the box or under the ground, the same twice [M1]. A slide is a lower `grip` and a higher `slip` while something is true. **How all this feels in a hand is not tested.** Tops of things, blocks, ties and holds are [N].

## Bodies
**A body is made on the phone from its own numbers. Nothing is baked and no mesh is in the page.** The unfinished `parts/bodies` makes it, and this grammar is a notation of what that part reads, word for word: 30 of its 30 bodies, written in it and read back, give the same mesh; the text of one has 1,315 bytes in the middle, 4,240 at most [M2].

```
body NAME {
  melt 0..1   hang 0..20   paint NAME C   nature { bounce loose lean limp pace tip hop roll: numbers that override what is worked out }
  part [ID] WHERE [WORDS]         WHERE: at P | at P to P | through P, P, ..     P is X to the right, Y up, Z ahead
  eye SIZE at P [WORDS]           two of them, unless `mirror no`
  patch [ID] at P [WORDS]         a thin piece laid on what is under it: a mouth, a belly, a number
  ride BODY at P [size N] [turn DEG] [on ID] [paint NAME C ..]        a whole body on this one, in its paints
  pose NAME by EXPR { ID [move P] [turn P] [size N], .. }
  hum { tone EXPR  loud EXPR  noise EXPR  ring HZ }
}
```

| WORDS (0..1 where no bounds stand) | |
|---|---|
| Shape | `size` half of each side, or `r` .002..30, one or a row; `deep` .02..4 thickness the other way; `square` -1..1; `cap`; `open` .003..1 wall; `cut -1..1`; `taper -1..1`; `turn -180..180`; `axis` x, y, z or P; `melt`; `ring sharp facet` |
| Where | `on ID` or `on none`, `hold ID`, `mirror`, `many` 1..12 with `step P` |
| Colour | `c c2 c3` a paint or `#rrggbb`; one of `lines checks dots grid` 0..40 0..40 with `share`; `under fade gloss`; or `colour EXPR` |
| Moving | `bend` 1..8 bones, `soft`, `wheel` .03..5 with `wide` and `spokes` 2..12, `steer`, `spin` -20..20 turns a second, `own`, `look`, `as` step, swing, flap, spine, trail or whip |
| Face | `lid`, `bulge`, `slant -1..1`, `smile -1..1` |
| By the thing's values [N] | `show EXPR`, `grow EXPR` 0..4, `glow EXPR`, `light` 0..30 m, `trail` 0..3 s, `text "T"` |

- **A bent part bends where its points were drawn**, so a knee goes the way it was drawn. What a part is for (it reaches the ground, hangs at a side, is thin) is worked out from where it is; `as` corrects it.
- **A colour is a formula** [N; `lines checks dots grid` are drawn today]: `mix` and `if` over `along round` (0..1 on the part), `time`, `paint` (one for each racer) and four of the wearer's values. The writer makes the shader from the same tree as the rules. A name that the wearer lacks is a fault with its line [M2].
- Lean, squash on landing, blinking, shade and dust come from the state of the mover; 21 of the 30 bodies correct them with `nature`.
- **Two shapes of a body: full, at most 2,000 triangles, and far, at most 360.** So 64 racers of any kind, 4 of them full, are at most 29,600 [C]. The test of a far shape is its outline: seen by the race's camera and from the side it shares 0.8 or more with the full one, and each part with an `id` has a surface of its own. 26 of 30 pass the outline today; sled, rickshaw, clipper and skeleton have 0.57 to 0.78, and 19 of 575 parts are gone in six bodies [M3]. A body that fails is an ask that names its lost parts, never a fault of the number of racers.
- **Who is full:** the person always; then the nearest. A rival takes a full place when it is nearer than 0.8 of the farthest full one, one at a time: first the one that leaves fades into its far shape for 0.25 s, then the one that comes into its full one, so 64 never pass 29,960 triangles [C; the fade is N, step 2]. In a crowd of 64 with 4 full that is 0.35 swaps a second, and the nearest rival is full 98.8 % of the time [M3]; the others close by are far shapes, and that will be seen.
- **Feet plant up to a speed** of 14.4 times the leg's length, which leaves a foot 5 frames on the ground [C]: 4.7 to 14.3 m/s for the 14 bodies with legs. Above it the legs go round as a wheel, at most 4 rounds a second, with dust at the feet [N]. The kit prints this speed beside the game's top speed.

**What the kit asks about, in the real view, from where the camera is:** a body under 8 % or over 30 % of the screen's height; one that shows a single colour; two kinds whose outlines share over 0.8 and whose colours are alike; colours too near the ground's; parts that touch nothing; over 60 joints or 2,000 triangles. It tells the author to put the sign of the creature where the camera looks: usually on the back.

## Look, cues, sound
```
look NAME { sky EXPR   sun -180..180 0..90 C   dark 0..1   fog 10..2000 C   ground EXPR   air 0..200 C   fall, drift -20..20
  far { high 0..1  colour EXPR }        a strip round the horizon, by `round` 0..1; two at most
  view { back 2..60  up 0..60  turn -180..180  tilt -80..80  wide 30..100  at THING | VEC  along nose|travel  lock yes|no }
  music { pace 40..220  key 0..11  warm 0..1  busy 0..1  loud 0..1 } }
cue NAME { tone 20..8000 [to 20..8000]   time .02..1.8 s   notes HALFTONES ..   gap .02..1 s   loud noise bright ring rough wet throat air rise thump echo wobble 0..1
  shiver 0..60 a second 0..1   odd   climbs   puff 0..60 [C]   spark   hides 0..1   grain .005..5   grow 0..10   fast 0..60   lift 0..5   stay .05..3 s
  flash 0..1 [C]   shake 0..1   zoom -0.12..0.12   slow 0..0.6 s   buzz MS .. }
```

All that stands here and in the body's block is read and checked: planted mistakes, one for nearly every word, get a line and the bounds [M2, M3]. `dark fall drift high warm busy` and the view may be formulas; the rest are numbers.

- `sky`, `ground`, `far` and the colour of a layer are formulas like those of a body, of `s x h`, `up`, `round`, `time`, `value`, `you`. **Under every ground colour lies a fine grain with streaks along the way**, steered by the size of things, so speed can be seen in any place. `light` on a part falls on the ground; the eight nearest count.
- **The words of a cue are the numbers that `parts/cues` plays**: its 26 heard cues, written in this block and read back, give the same samples, 262 bytes each in the middle [M3]. The sound is made ahead, between the title and the first count (18.5 ms in the middle, 205 at most [M3, Mac, under load]), so its numbers are plain; `cue NAME E` plays it with power E, louder and higher.
- **What an event has at the least:** without numbers a cue takes them from who fired it, from its power, and from whether a value rose or fell. The start, a win and a loss have cues in every contest. Rolling, sliding, stepping, wading and bumping have sound and dust worked out from speed, slip and mass.
- **What the player gives in any one second, whatever is fired** [N, step 6; most of it stands in `parts/cues`]: the same cue at most 6 times, what comes closer makes the next one stronger; 8 voices, and room is made by dropping hums, then others' cues, then the person's oldest; 3 full flashes, the person's included; 200 ms of buzz; one `slow` in 5 s. Of others the four nearest are heard, and nobody else's cue shakes, zooms, slows or buzzes. What was cut in the worst second is counted by line and is an ask with its number. No cue is a fault.
- In a game that reads `beat` no time is dropped: the world catches up over the next frames, and each bar of the music starts from the world's clock. Test: after a frame of 300 ms, cue and music are within 30 ms.

## Stages: before, during, between and after
```
game "Title" { words: LANGUAGE   first: STAGE   kept NAME a..b = N [for ever]   kept NAME[1..1024] a..b = N [for ever] }
stage NAME {
  place: CHOICE   look: CHOICE   who: KIND EXPR, KIND EXPR ..   time: EXPR   people: 1|2   count: 0..10
  start { STEPS }                       before the count; without it rows stand side by side at the least s
  rank: EXPR   team: EXPR   done: EXPR   out: EXPR      read by each racer, as if in its kind
  over: EXPR   won: EXPR   stars: EXPR   value: EXPR as time|number, less|more   row TEXT: EXPR      read by the person's
  then: CHOICE                          a stage, again or end
  meant ASK "why"                       answers an ask of the proof
}
CHOICE: NAME [if EXPR else CHOICE]
```

- **There is no menu block.** Choosing, arranging, training, betting and shopping are quiet stages whose rules `offer` cards.
- **`place`, `look`, `who` and `time` are worked out when the stage starts**, from kept values, lists and formulas; `then` also knows `won` and the person's `place`. The reader checks every stage in every place that it can choose, at once [M3]. So a chosen number of rivals, one more in each round, a chosen track and a longer level need no stage of their own. A layer that a rule reads must be in every place that the stage can choose. 64 racers at most; who joins later is in `who` and is `put` outside until then.
- **A stage holds the kinds that its `who`, its `start` and their rules name**, and no other.
- **Kept values belong to the person.** Everybody reads them. The person's own thing and a stage's `start` write them; the same line run by a rival does nothing. In a kind that no person plays it is a fault, and a line that never wrote for the person in any race of the proof is an ask [M3]. 1,024 numbers in all, rows included. A row holds best times, what is owned, dents of a track, or a ghost: where you were four times a second. [M2]: a hub that asks for rivals and one of three tracks, rounds that grow, best times, a ghost and owned things run as one text of 29 lines; a choice of 8, a race, a shop and a way back as one of 30. The text alone pays the coins, in `when over(place, won)`.
- **30 cards at most**, in one row that is pushed along, or in rows of small keys when each has one or two letters, so letters can be typed. **A quiet stage** has no count, no ceremony and no card at the end. It lasts until `over`, or until its `time` if it has one.
- **The start of a contest is the engine's:** `count` seconds are counted (usual 3), and in the first of them the camera comes in and the hands are shown with their labels; `again` counts 1. `time` begins after it and is 120 s if nothing is said. A label comes back until its hand was used once.
- **The end of a contest is the engine's.** `over` is told to every thing, done or out too, and what it writes is kept. The world runs on for 1.5 s with a slow turn of the camera and the cue of a win or a loss, then comes the card with the best `value` so far and one button that leads straight on.
- **Place:** who is done comes first, in the order of finishing. If the stage has a `done`, who is still in comes before who is out. Then the greater `rank`, then who lasted longer. `team` puts racers together; its place is that of its best sum of ranks.
- **Usual `won`:** first, and done if the stage has a `done`. **Usual `value`:** the time, less is better, if there is a `done`; else the `rank`, more is better. So in "how far do you get" being out is only how it ends. A racer who is out touches nothing. `result = { place, of, won, why, by, stars, value, rows }`.

## Hands
**All stand under one word:** `hand.x hand.y` (one stick wherever the thumb lands, -1..1), `hand.a` to `hand.f` (yes while pressed, so 0 or 1 in a sum) each with `.tap` (just pressed), `.held` (seconds so far) and `.off` (just let go: the seconds it was held), `hand.touch` and `hand.touch2` (two fingers) each with `.at` and `.vel`, `hand.tilt.x hand.tilt.y`, `hand.pick` (the card chosen, 0 if none). A button appears only when a rule reads it. More than six actions are cards. **A rule reads the hands of its own thing and of no other.** With `people: 2` the first two rows are the persons'; each half of the screen has a stick and two buttons.

**The gate.** Person, rival, robot: whatever is pressed passes it in the world, before any rule reads it [M3]:
- a button that changed stays so for 4 steps, so 7.5 presses a second at most, and no short press of a thumb is lost;
- `hand.pick` is a card that this thing was offered in the last step, else 0;
- `hand.touch.at` lies no farther than the camera shows, and no farther than ten times the camera's height, where a thumb's width covers a quarter of the way [C]; what is beyond is drawn in to that distance;
- the stick is smoothed.

A mind that picked a card it could not pay, put its finger 290 m ahead or tapped 30 times a second won 8 of 8 before; now it buys nothing, reaches 50 m and runs no faster than a thumb [M3]. `touch.at` is where the finger meets the picture. `core/world/view.mjs` turns a finger into a place from the `view`, for page and kit alike [N, step 2; the trial takes a ball round the thing].

## Showing
At most four gauges, those of the person's own thing; `show` in a kind that no person plays is a fault. A gauge that nears an end pulses. **Each value that changes what the player can do is seen in two places:** a gauge and the body, light or sound. The compiler follows every `has` that reaches `go`, `turn`, `leap`, `push`, a setting or the condition of a hand, and asks when nothing shows it. **What a mind reads must be seen too.** The kit asks when a mind reads a layer that has no height and no colour which follows its `value`, a kind with `body: none`, or a value of somebody else that is on no gauge and in no formula of its body [M3]. It cannot know that a colour is too faint or a thing hidden behind another; the pictures show that.

## Files
```
core/wv/       words.mjs the one table, and the reference printed from it; read.mjs text to tree and faults; write.mjs tree to rules, shader, meta
core/world/    page and kit; no drawing: world.mjs rows, step, events, results; mover.mjs; space.mjs with grid and way; fields.mjs; view.mjs
core/body/     page and kit: plan.mjs, skin.mjs, pose.mjs; page: draw.js
core/place/    ground, blocks, ceilings, scatter, far
core/show/     start, end, gauges, cards, camera, hands, cues, music by the bar
core/robots/   drive.mjs, judge.mjs, tune.mjs
core/page core/ui core/kit core/build      the present core
sections/race/     the new section: what sections/README.md asks for, handed on to core/; guide; library.   sections/racing/   the old one, frozen
```

The old section uses 48 files of the core [M], so it cannot stay frozen while they change: **it takes its copy first, in step 0.** Then the present core is changed where it stands and nothing is doubled. `core/world` imports only `core/maths.mjs`. Only `core/kit/sections.mjs` names the sections.

### Contracts
```
type Tree, Meta = plain data            Meta: where all stands in N and Y, stages, kept, hands, cues, uses
type Fault   = { file, line, says, meant }
read(files: [{ name, text }])           -> { tree, faults: Fault[], asks: Fault[] }      all faults of all files at once
write(tree, { cover })                  -> { code: string, colours: string, metas: { "STAGE/PLACE": Meta } }
load(code)                              -> rules     kit: checks every word of `code` against a fixed list, then makes the
                                           function. Page: `const rules = (engine) => ({ .. })` stands in the page's script
startOf(metas, { stage, kept })         -> { meta, who: number[], time, look }        works out CHOICE and EXPR of a stage
makeWorld(rules, meta, { who, time, kept, seed, today }) -> World
World = { N: Float64Array, Y: Float32Array, hands: Hands[], step(), events, lost, missed: { line: n }, work, snapshot(), restore(s),
          result: null | Result, kept(): number[], next(): stage | 'again' | 'end' }
events = { n, kind: Int16Array, row: Int32Array, power: Float64Array }      cues and says of the last step
planBody(tree, body, kind) -> Plan      skinOf(plan, triangles) -> { vertices, indices, triangles }; farOf(plan) -> the same
newPose(plan, seed) -> Pose             poseBody(out, plan, pose, N, row, dt)      feet, lag, blinks
play(game, change, { stage, kept, seed }) -> { result, done, out, secs, still: { secs, at }, cues: { name: most in one second at the
          person's own thing }, hands: { hand: { share, taps, turns } }, lost, missed, never: line[], work: { most, seed, step }, kept, next }
walk(game, { deep, states }) -> { states: [{ stage, kept, by }], left: n }        the chain, played as Proof says
judge(game, before, until) -> { done, faults, asks, best, table, moments, left }      goes on from `before`, stops soon after `until`
timeOf(game, state, { seed, step }) -> { middle, worst }      apart from `judge`, because it hangs on the machine
guarded(command, seconds) -> what the command says, or a fault with the stage, seed and step where it stood still [N, step 1]
pack(game) -> { html, bytes: { part: n } }
game = { files, tree, rules, code, metas }
```

- **The code is written once for each stage and each place that it can choose**, laid out for the most that `who` can give by the bounds of the kept values [N: the trial compiles anew at each stage]. The page never compiles.
- The page reads `N` and `Y` and never writes. It keeps the last two states and draws between them. `hands` is the only way in.
- `snapshot` is for the planner and holds all that a step reads and all counters, so what the planner only tried is counted nowhere; `kept` goes between stages, and only the page's `store` writes on the phone.
- A body's expressions are compiled once for each kind that wears it. `wear` with a body that reads a value the wearer lacks is a fault.
- `World.work` counts pairs tested, cells looked into, things moved and statements run in the last step; only the kit's copy of the rules counts. At most 4 steps a frame; more time is dropped, but not in a game that reads `beat`.

## Packing
`meta.uses` names every engine function, step, hand, option and way to show that the compiled game calls, and whether it has routes, layers, solids, texts and events. `onlyUsed` keeps marked code whose name is in it and **throws** on a mark that nobody named. World and show are plain functions and entries of objects, not classes, because a mark cannot stand in a class.

| Part of a page | Bytes, minified | Budget |
|---|---|---|
| Core page of the example section: screens, sound, sky, one lantern | 114,066 [M] | 105,000 |
| Effects, far strips, words over the game | 13,841 [M, old] | 14,000 |
| World with mover, grid, way, stages, route | 21,480 [M3] | 25,000 |
| Skin, pose, drawing of bodies | 38,470 [M2, unfinished] | 38,000 |
| Place: way, land, scenery; its light and materials are not counted yet | 13,597 [M3, unfinished] | 36,000 |
| Start, end, gauges, cards, camera, hands | 52,716 [M, old section's] | 50,000 |
| Moments and voices of cues; the rest of `parts/cues` is a copy of the core page | 7,896 [M2] | 9,000 |
| Letters | 10,865 [M, old] | 11,000 |
| Rules, texts and six bodies of a game | about 17,500 [C] | 30,000 |
| **Sum** | **about 291,000, and what the place lacks** [C] | **318,000 of 400,000** |

This is a sum of folders, not a page. Step 2 replaces it: the build prints the bytes of one page with each part switched on in turn.

## Speed
| | Now | Limit |
|---|---|---|
| Time of a step | small games 1 to 20 microseconds; 64 runners who keep apart 171 [M3] | 0.4 ms on the Mac [I], until step 0b sets it |
| Work of a step | 13.8 to 31 ns each in the six heaviest states tried [M3, under load], so 0.4 ms is about 13,000; 64 runners 12,200 | 13,000 [I]; the text alone 1,000,000 |
| Things | 240 solid ones that only walk 125; the same 240 pressed into one gate 769 [M3] | 64 racers, 256 other things, **and** the work above |
| Cells of all layers; of a route | | 262,144; 4,096 |
| Triangles in view, draws | the old page: 27,500 to 55,400 in 40 to 46 draws [M] | 60,000 and 100 [I]: place with scatter 20,000, bodies 30,000, effects 10,000. The way of a whole place has 32,436 in the middle [M3], so it is drawn in stretches |
| Garbage | 28 to 70 collections in 10,000 steps (167 s), 0.1 ms each, 1.3 at worst [M2, Mac] | none over 2 ms on the phone |
| Making a kind's body | full 21 to 27 ms, far 10 in the middle; full 98 to 146 at most [M2 and a critic, Mac]; three times that at a load of 39 [M3] | 500 ms for all of a stage on the Mac, about 3 s on a phone six times slower [C] |

- **Work decides, time is checked.** The work of a step is the same number on every machine. The proof keeps the largest of all its races with seed and step; above the limit it is a fault that names the kinds. A game that is cheap for 40 s and then drives 240 sheep into a gate is found this way: 4,356, then 38,096 [M3]. `timeOf` runs the 600 steps round that one five times and takes the least of the five for each; the page's phone test turns work into milliseconds once.
- **The text has a bound too:** the writer multiplies `most` by everything nested in it, and above 1,000,000 a kind is a fault with its line [M3]. Four sums inside each other over 64 racers ran 7 s a step before. **No command can stand still:** every play runs in a process of its own with a limit in seconds (`guarded`).
- **The kit adds up the triangles in view** at every second of the mind's races: each thing its far shape, or its own if that is smaller, then the full ones as `floor((30,000 - far shapes) / 1,640)`. That is all of 8, 14 of 16, 11 of 32, 4 of 64 [C]. When not even 4 fit, it is a fault that names the kinds. Many bodies of one kind go in one draw, with their joints in a texture [N, step 2]: without it 64 bodies break the 100 draws.
- **Nothing is made while a contest runs.** A stage names its kinds, so all its bodies, places and cues are made before the count: behind the title or a still card, and before a quiet stage takes its first touch. `skinOf` is one call that cannot be cut, and there a stopped frame does no harm. The kit prints the waiting time; above the limit it is an ask that names the slowest bodies. World start without bodies above 150 ms on the Mac is a fault.
- The quality levels give up, in this order: pixels, shine, full bodies, feet of far bodies, scatter.

## Proof
**First the kit walks the chain.** From the first stage it follows the mind for 12 stages; then it takes every other branch, nearest first, up to 24 states. A state is a stage with the kept values that its rules read. In a quiet stage one robot presses each card at its first moment, and after it the mind plays on, or without a mind each card in turn. What is known and was not played is said with its number. The first state of each contest meets all robots; every further one three races of the mind.

**Every robot is the author's `mind` with one thing changed, on the same seeds.** The rivals run their own minds. So robots know every hand and mechanic that the author can invent, and a race costs one run.

| Robot | Change |
|---|---|
| its mind; idle | nothing; all hands at rest |
| thumb of 33, 80, 170 ms | presses arrive late by a random time, the stick needs time to cross [I: a person on a phone sets these three] |
| without a hand | that hand at rest |
| without thought | the stick held at rest, a quarter, a half, three quarters or an end, alone and with each button held or at a pace; the finger always on the farthest place the gate allows; one card, or all in turn. Up to 40 ways on two seeds, the best of them on all |
| planner | leaves the mind for 0.2, 1 or 3 s with the stick at any quarter, lets it play on, keeps what ends better and may go on with what it held last. It runs last, to find another way of playing |

**Better is what the stage says:** won, then done and not out if it has a `done`, then its `value` by less or more. The first line of the report is the best way found against the mind, in that value. **What a hand does is tested directly,** at 12 moments when the mind takes or holds it (else at chosen times): first let go, then half a second with it and half a second let go, against the same time without it. Any difference in the world counts. The report says it in metres: the agent sees at once that up goes down.

**Faults** stop the packing: a compile fault; NaN; too slow; an event lost; a quiet stage or a card that nothing leads out of in 60 s; a contest over within 3 s in every way of playing; a `done` that nobody reaches, or that everybody is out before; a person who never wins, judged by the thumbs, the ways without thought and the planner but **not by the mind** (by a `won` of the author's, or: the best place in all these races is one that equal racers would miss less than once in 50); a hand that changes nothing at any moment, unless the mind is worse without it; a rule that never ran although every state was played, with the reason (an ask in the trial [M3]); a word on screen that is not true.

**Asks** are sentences with their numbers, never a wall: idle is as good as the mind; a hand hurts or does not help; a way without thought is as good or better; a thumb of 80 ms loses what the mind gains; the person's place by its mind is far from even, whatever the kinds are; the one who finishes was shown last a second before; a shown value that never moves; what law 7 counts; the planner wins by a way that uses the hands otherwise, with pictures of it. An ask needs three quarters of 8 seeds, or odds of 1 in 50. The author changes the game or writes `meant`, and the person is told.

**What the trial said, 8 seeds [M2].** The nine games spoiled in the first repair are all named. A mind that writes its own fuel is a fault at the line. Rivals of a faster kind: "the person never wins, best place 4 of 4 in 56 races". A fast strip behind slow grass: a held stick with the button at a pace takes 18.9 s and wins 8 of 8, the mind 33.2 s and 5. Mines that nobody can see: an ask. One card of 8 that makes the person unbeatable: an ask in the race after that card. A shop that cannot be left: a fault. Three fair games that were refused before (pick up and fire, hold and let go, how far do you get) raise no fault. **And in the third repair [M3]:** a strip that is fast at half stick is found by `x held at 0.5`, 20.3 s against 36.0; the repair before called 34.7 s the best. A bet that was never paid: the line, and "the person never wins". Mines in one flat colour, and mines with `body: none`: asks. A cue fired in every step for 0.9 s: "60 times in its worst second". A finish that nobody can reach and rivals that nobody can catch are still named when only the hands that err are asked. One person wrote these sentences and saw these files, so step 3 needs new ones. A small game takes 0.4 to 5 s of CPU with the planner.

- **The budget of a contest is 25 million things times steps**, about 80 s of CPU, so three commands; of a whole game 75 million [C]. After the first race `judge` takes the most that fits: 8 seeds and 40 ways, 5 and 20, 3 and 8, or 2 seeds with mind, idle and one thumb of 80 ms. That last plan always runs and is an ask, "proved thinly". The planner runs only if it fits. With 3 seeds only large differences are seen. `time` is 600 s at most. 64 racers for 150 s are 0.58 million a race, and with two hands 40 races, 23 million [C]. The moments of the hands are snapshots of the mind's races, not races played again [N, step 3].
- A number may be left open: `? 2..6`. `tune` moves it until the mind, the thumb of 80 ms and idle stand apart and the race has the length asked for. It uses the best robot and says how far apart the others are [N].
- `judge` keeps what it has by a key of the compiled game and goes on in the next command, 34 s each. It counts steps, not seconds, so the same game gives the same report on every machine.
- Pictures: title, start, three moments, each way to end, each body from where the camera is. The agent must look at them.

**Robots cannot say whether a game is fun, funny, calm or beautiful, and a wrong mind misjudges a good game.** A mind may also look farther ahead than the screen shows. A person with a phone decides. Until then the word is untested.

## Safety
- A file is read by the kit and never run. Every token has a type before it is used; only the writer makes code, from checked numbers and its own names, never from the text of a token. 48 hostile files and 600 random spoils of two good files ran no code and gave no crash without a line [M2]. `load` checks each word of the code against a fixed list; in the trial the writer does this itself, `load` is [N].
- Texts are data and reach the screen through `textContent` or the canvas. The packer writes every `<` of a text as an escape wherever it stands in a script. The page carries a policy without network, `eval` or outside sources [N, step 2], and stores numbers under one key.
- `sin`, `cos`, `angle`, noise and chance come from `core/maths.mjs` and hashes of whole numbers.

## Polish
The person compares the game with those on their phone. 99 of 100 frames within 20 ms on the named phone, and none over 34 after the first second: today's phone test asks only for 50 frames and 34 ms, so step 0b measures the old page there first. In two pictures 0.1 s apart at the usual speed enough of the view has changed. Title, start, play, end and again are in one style. Every wave has a critic who sees only pictures and moving play.

- **A touch is answered twice, both measured on the packed page.** The control shows it in the next frame: its mark, looked for on the whole screen. And the view shows it within 100 ms in 9 of 10 turns: 5 % of the picture differs from the same race without the touch, with the 39 ms until a frame reads it, as `parts/polish` measures it. The old page needs 114 ms on average and 222 at worst, and 11 of 20 turns are in time [M]; at the lower mark of 0.5 % all 20 are, so that one proves nothing. Whether the lean of the body is enough, or the camera must lean too, is tried in step 2 [N].
- From the end of a race to the next go, one tap: under 4 s for `again`, under 7 s for another stage (1.5 s of ceremony and a count of 3 leave 2.5 s for card and tap [C]). The old page: 9.4 to 12.1 s and 3 taps [M].

**The library.** Texts that worked are kept by the words of their wish. An agent may read and copy them. **The engine never reads the library, and no text in it can do more than any other text.** Unseen wishes are made with the library and without. When more than 10 of 100 fewer succeed without it, the language or the guide is at fault, not the wish.

## Order of work
This replaces the order in `decision.json`. No number of coverage is quoted again before step 1 is proved. **A thing marked [N] is built in the step whose proof names it, or it leaves the grammar at the end of that step.**

0. **Freeze** the old section with its copy of the core. Proof: its tests and fingerprints pass.
0b. **One phone, before anything is built round its limits.** The owner names it; its model, chip, memory and year are written here. **It is a Samsung Galaxy A12** (named 2026-12-28); chip and memory to be read from the phone, for the model was sold with more than one chip. Proposed: the cheapest sold in 2021 or 2022 that he can borrow, 60 Hz, with only small cores (Cortex-A53 or A55) [I]. On it, as they are: the trial world (page of nothing but `attack/repair-3/w/world.mjs`, which needs no Node) with 8, 64 and 240 things, and the old page's frames and touch. This sets the limits of work, time and triangles and says whether 60 frames a second was ever true. **If 64 runners take more than 3 ms a step there, the limits of racers and things change before step 1, not after.**
1. **Words, reader, writer, world**, starting from the trial `attack/repair-3/w`; `words.mjs` prints the **reference**, all words with form, bounds and one line of meaning. Proof: every line of this file's grammar compiles; each planted mistake of all attackers is a fault or a counted ask, and every fault of every stage comes at once; the chain runs with no line of the harness that writes into the world; under the limit of work: 240 solid walkers in a row along each of the three axes, and with one thing of 40 m among them; 200,000 steps in which solid things make and drop others where they stand; 10,000 warm steps with no collection over 2 ms; `load` refuses each word that is not on its list; `guarded` ends a step that never returns and names it; 1,000 random programs, all with `new` and `drop` in one step, without NaN, the same twice and after a restore; the table of the mover; and one small world for each of these: laps over a `join` with a bump and a `nearest` across the seam, a tube, a gutter, a rolled bend that holds a car, a thing carried and thrown by `hold`, six on a `tie` for 200,000 steps no more than 2 % too long, one who `stand`s on what moves, a `block` met at its corner and jumped onto, `reroute` round a wall built in the way, `team`, two people. 17 games written by an agent that has only the reference and the chapters Space to Showing of this file, at least 14 compile within three rounds.
2. **One thin game on that phone**, from stand-ins with names: `parts/bodies` as it is, with many in one draw and the fade of two shapes built here; flat ground with one raised and coloured layer and the grain; four cards of plain text, one word with `</script>` in it; one cue and the old effects; the engine's start and end; labels; the policy. Proof: the same fingerprint in Node and two browsers; one file under 400 KB and its table of bytes; frame times, triangles, draws and collections for 8, 30 and 64 bodies in one pack round the camera; no body made while a contest runs, and the seconds before the first count; both answers to a touch; the time to the next go, for `again` and for another stage; the error and the fastest tapping of three people's thumbs with stick, button, `tilt` and two fingers. **This is the go or no-go and sets every [I] that is left.** The same test runs again at the end of 4, 5 and 6.
3. **Robots.** Proof: ten new spoiled games, spoiled by somebody else, at least 9 named rightly, among them a mind that tries to do what no thumb can, one that knows what nobody sees, a shortcut at a middle place of the stick, and a game in which only the mind wins; ten unspoiled ones by somebody else raise no fault, among them one without an end, one with things to pick up and use, one of holding and letting go, one of tapping, one with a choice before and something kept after, one with 64 racers for 150 s; each report within three commands of one core; `tune` brings three games to the length asked for.
4. **Bodies**, beside 5 and 6. Proof: ten unseen ones, among them a vehicle with flat sides, one with stripes by formula and one that changes with a value, from text alone; a person says 8 of 10 right **from the race's camera** at a phone's size, near and far shape; each far shape passes the test of its outline and its parts at 360 triangles; below its planting speed a foot on the ground moves less than 2 cm; above it a person who sees the race says that it runs, not slides; `wear`, `trail`, `light` and `text` in one body each.
5. **Places**, from `parts/places`: its way, land and scenery take `pieces`, layers and `scatter` instead of its own traits and dice. Proof: six unseen ones, one indoors, one from the side, one open, one a tube, one changed by play, each written from the reference; a stranger names each from one picture; the triangles in view of each.
6. **Show:** cues, music, gauges, cards. Proof: with the sound off and the gauges hidden a person says when the main value is nearly empty; with the picture off, which of three events happened; a cue at every bound fired in every step, and 60 things that bump at once, stay within the budgets of a second; the test of `beat`.
7. **Guide**, the reference with teaching text, **and 20 unseen wishes** by a fresh agent, 10 without the library, no change of the engine meanwhile. Proof: 12 of 20 whole as strangers judge.
8. **40 new wishes.** Proof: 26 of 40 whole, 95 of 100 compile within three rounds, a critic of polish passes 30.
9. **Hands on.** The owner and three others play ten games, and a kart blind against the old one. Then the old section takes no new games.

## What this cannot do, and says so
- Other phones, the network, microphone, camera or photographs; more than two people on one phone, or a picture for each of two; more than 30 cards, 6 buttons and 4 gauges at a time; thumbs faster than 7.5 presses a second.
- Crowds that think: 64 racers and 256 things have rules, fewer when each looks at many others or all press together (240 in one gate took 0.77 ms a step [M3], twice the limit). Larger crowds are only drawn. With 64 racers four are full and the rest have a fifth of the triangles, also close by; about 65 things with a rich body can be in view at once [C].
- A tube with two sides: who leaves the wall of a tube falls back onto it and cannot cross the middle.
- More than 1,024 kept numbers: a ghost of two numbers, four times a second, lasts two minutes [C].
- A mind that knows too much is only asked about, and the robots cannot find every shortcut: they hold the stick at nine places and change it five times a second at most.
- Real machines and materials that carry each other: stacks, gears, cloth, water, smoke that fills a room. Rules can act them.
- Songs with words, speech, real faces, brands and characters that belong to somebody. A long fight or a dance is poses blended by rules and looks like a toy.
- A drive with today's old car model: its feel must first be matched and judged by hand.
