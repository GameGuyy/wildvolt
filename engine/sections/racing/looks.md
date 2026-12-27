# Wildvolt racing: looks, words, buttons and feeling

This page is for making a racing game somebody's own: how its screens look, what they say, how it is held and how it feels. Read it when the person asks for any of that, or starts with a wish for a style.

All blocks here may be left out, and every line in them too. Put them into a file of their own, such as `style.wv`. A number that is too high or too low is brought back with a note. The kit keeps texts readable and buttons large enough, and says what it changed.

After a change: `node wildvolt.mjs write style.wv`, then `node wildvolt.mjs play screens`. That draws every screen in seconds, sideways and upright. Open the pictures.

## What people say

Do what is asked, only that, and at once. Say in one short line what you changed. People write short and with mistakes: read what they mean.

**The game keeps its earlier wishes in `style.wv`, and `write` replaces the whole file.** So take the file as it is now (`game/src/style.wv`), copy it, change or add only your line in the block that is there, keep all others, and write the whole copy. After `style { base: paper }`, the wish for pink gives `style { base: paper, accent: #ff5fa8 }`. `write` tells what is gone from the game.

| They say | You change |
|---|---|
| make it cute, for my kid | `style { base: paper }` |
| like a old luxury car, clasic | `style { base: chrome }` |
| cool street racing look | `style { base: street }` |
| change the colour to pink | `style { accent: #ff5fa8 }` |
| make the stars purple | `style { stars: #8a3ffc }` |
| i want blue and yelow | `style { accent: #2fb4ff, second: #ffd23f }` |
| black and gold | `style { accent: #d9a520, panel: #0b0b0d }`, and `glow: #d9a520` in each `look` of `game.wv`: the edges and signs of the track |
| boxes are to dark | `style { panel: #f2f4f8 }` |
| cant see the road behind the boxes | `style { panel_see: 0.6 }` |
| other font, more round | `style { letters: round }` |
| i dont like this font | the next of `letters`, and nothing else: narrow (street), round, wide (chrome), hand (paper), stencil, thin |
| text biger in the menu | `style { text: L }` |
| no slanted stuff, make it round | `style { slant: no, corners: round }` |
| less jumpy menus | `style { motion: fade }` |
| buttons too small | `controls { buttons: L }` |
| buttons are in the way | `controls { buttons: S, buttons_see: 0.3 }` |
| i cant see the butons | `controls { buttons_see: 0.9 }` |
| im left handed | `controls { left_handed: yes }` |
| steer by tilting the phone | `controls { steer: tilt }` |
| it shakes to much, i get sick | `feel { shake: 0, speed_lines: 0.2 }` |
| more action!! more crazy | `feel { shake: 0.8, sparks: 1, speed_lines: 0.9, slow_motion: 0.8 }` |
| camera is too close | `feel { camera_distance: 0.9 }` |
| i want to see my car bigger | `feel { camera_distance: 0.2 }` |
| camera feels lazy | `feel { camera_lag: 0.2 }` |
| stop the vibrating | `feel { buzz: 0 }` |
| no slow motion pls | `feel { slow_motion: 0 }` |
| call nitro turbo | `words { nitro: "Turbo" }` |
| start button should say vroom | `words { race: "Vroom!" }` |
| when i win it should say you are the king | `words { win: "You are king" }` |
| when i lose say try again bro | `words { no_stars: "Try again, bro" }` |
| make it feel more fast | `feel { speed_lines: 1, camera_distance: 0.3, camera_lag: 0.7, shake: 0.7 }` |
| confeti when i win | `feel { confetti: 1 }` |
| speed in mph | `words { speed_unit: "mph" }`: the numbers change with it |
| made by Raj on the start | `words { made_by: "Made by Raj" }` |
| music off for everyone | `volume: 0` in the `music` block of `game.wv`; quieter is 0.4 |
| engine sound too loud | `sound { volume: 0.4 }`: engines and all other sounds. At 0 they start off |
| put it in spanish | every word of the list below in a `words` block, such as `words { race: "Correr", settings: "Ajustes" }` |
| no map | `screen playing { map: off }` |
| speed at the top | `screen playing { speed: top }` |
| brake on the left side | `screen playing { buttons: bottom_left, steering: bottom_right }` |
| show the car big in the garage | `screen menu { arrange: big_car }` |
| make my car green | `paint` of that car, in `cars.wv`. `stripe` lies over it, `trim` is the small parts, such as the wing |
| night race, rain | `time: night, weather: rain` in the `look` of that track |
| its too hard | `level` of the race 0.15 lower, in `races.wv` |
| to easy, boring | `level` of the races 0.15 higher, one more of `rivals` |
| car is slow | `speed` of that car 20 higher, in `cars.wv` |

**When a wish is not clear, do not ask. Take this:**

- "The colour" is `accent`. "The colour of my car" is its `paint`. "Darker" or "brighter" without more is the `look` of the track.
- "Buttons too small" or "too big" is one size up or down: S, M, L. Already L? Then `buttons_see: 0.8`, and say that this is the largest.
- "Too hard" or "too easy" is the race last spoken of, or else the first three.
- "A bit" is 0.15, "more" is 0.3, "much more" is all the way to 0 or 1.
- "I don't like it" about all of the looks: another `base`, nothing else. About one thing, such as the font or a colour: only that one, and the `base` stays.
- "Like before" is `undo` right after a `write`; later, take the line out again.
- A wish that no block can do, such as a photo, a voice or a new button: say so in one line, and offer the nearest thing here.

Tell the person too that the game has a card for this: Settings or Pause, then Make it yours. Button size and see-through, left-handed, steering, camera, shaking and the colour change there at once, only on their own phone.

## Style

```wv
style {
  base: street, accent: #ff3d7f, second: #ffd23f, panel: #10131f, panel_see: 0.8
  letters: narrow, corners: cut, border: 0, slant: yes, icons: line, motion: snap, taps: click
}
```

| Key | Values |
|---|---|
| `base` | street: dark glass, quick. paper: a drawn notebook, cute. chrome: a classic dashboard, luxury |
| `accent` | the bright colour of the main button, bars and marks. Street without one takes the `glow` of each place |
| `second` | the colour beside it: lines, marks and the stars |
| `stars` | the colour of the stars alone |
| `panel` | the colour of boxes and buttons. The kit chooses the colour of the words on it. A colour that you name is kept: where it is hard to see, it gets an edge |
| `panel_see` | 0.2 to 1: how solid the boxes are |
| `letters` | narrow, wide, round, thin, stencil, hand |
| `text` | M or L: how large the words in menus and cards are. For the race it is the sizes of `screen playing` |
| `corners` | cut, round, square, pill |
| `border` | 0 to 6: the edge of boxes |
| `slant` | yes or no |
| `icons` | line, solid |
| `motion` | how screens come in: snap, slide, bounce, fade, none |
| `taps` | the sound of buttons: click, soft, chime, metal, none |

Choose a `base` first; it brings everything else to match. Then change one or two lines, rarely more.

## Screens

```wv
screen playing { map: off, speed: top, lap: under place, buttons: bottom_right L }
screen menu { arrange: big_car }
```

- `screen playing` has the parts place, lap, clock, map, speed, nitro_bar, pause, steering and buttons. Each takes a place: top_left, top, top_right, left, right, bottom_left, bottom, bottom_right, or `under`, `over` or `beside` another part. After it, or alone, a size: S, M, L. `off` takes a part away.
- `arrange`: start has poster, sign, badge; menu has sides, stack, big_car; pause has side, note, band; finish has side, report, podium.
- With `rewards`, menu also has coins, upgrades, goal, rival, why, paint, shop and shelf (their card), playing goal and rival, finish coins, goal, pay, rival and new_car: `screen menu { rival: off, goal: top L }`.
- `play` says when parts lie on each other or on the car, and names the line.

## Words

```wv
words { race: "Go!", garage: "My cars", nitro: "Boost", hint_nitro: "Hit {nitro} now!" }
```

Every word that a player reads can be changed. When one is too long, the game keeps its usual word, and the kit says how many letters fit. `{nitro}` stands for the game's own word, `{nitro:small}` for the same in the middle of a sentence; words with `{n}`, `{all}`, `{time}`, `{place}` or `{car}` need them.

- **Start and pause:** touch, made_by (empty, so not shown), getting_ready, pause, paused, go_on, start_again
- **Garage:** garage, race, locked, speed, grip, nitro, drift, stars_of, car_before, next_car, race_before, next_race, first_race, car_of, need_star, need_stars, one_lap, laps, sprint, day, dusk, night, rain, dust, snow, best, one_rival, rivals
- **Racing:** lap, speed_unit, first, second, third, later, go, last_lap, win, finish, perfect, near_miss, crash, knockout, knocked_out, spin, roll, flip, trick, double, triple
- **Hints:** hint_buttons, hint_drag, hint_tilt, hint_drift, hint_nitro, hint_again, no_tilt
- **After a race:** again, your_time, you, came, new_best, new_car, no_stars
- **Settings:** settings, sound, music, vibration, less_movement, done, back, close, tune, button_size, button_see_through, sensitivity, left_handed, steering, by_buttons, by_drag, by_tilt, camera_distance, shaking, colour, to_normal, less, more
- **Moving progress and the phone test:** move_progress, move_how, your_progress, copy, copied, copy_by_hand, paste_here, use_line, wrong_line, moved, not_kept, test_phone, testing, test_stopped, test_leave, test_again, runs_well, runs_badly, send_line, result, no_picture, other_browser

With `rewards`:

- **Coins and shop:** coins, goal, second_round, shop, buy, owned, pay_place, pay_skill, pay_goal, flame, smoke, rival_paint, shop_rival, shop_paint, purse_lost
- **Upgrades:** engine, tyres, step_of, to_go, faster, gain_top, gain_seconds_to, gain_push, gain_fill, gain_burst, gain_lasts
- **The next step:** then_buy, then_save, then_car, then_car_one, then_next, then_again, then_goal, then_stars, then_time
- **Goals:** goal_no_walls, goal_shortcuts, goal_perfect_nitro, goal_long_drift, goal_time, goal_beat_rival, goal_any_beat_rival; for a single one goal_one_shortcuts, goal_one_perfect_nitro, goal_one_long_drift
- **Paints:** paint, paint_of, and paint_lime, paint_violet, paint_coral, paint_matt, paint_sky, paint_black, paint_gold, paint_chrome
- **Rivals:** passed_you, you_passed. Those that you do not write yourself are rival_1 to rival_8, each with a tag such as rival_1_tag. What a mood says is mood and moment: angry_tag, angry_says, angry_says_won, angry_says_lost, angry_says_again, and the same for proud, sly, calm and friendly. Several lines take turns: `angry_says: "Move! / My road!"`, 40 letters each.

Any language works. Where the letters of a style lack a sign, the phone shows that text in letters of its own, and `play` says so.

## Controls

```wv
controls { steer: buttons, buttons: M, buttons_see: 0.5, left_handed: no }
```

- `steer`: buttons, drag (a thumb slides from side to side) or tilt.
- `buttons`: S, M or L. Large ones get smaller where a phone has no room, and `play` says so.
- `buttons_see`: 0 is only a hint of the buttons, 1 is solid. Below 0.35 their words are white with a dark edge.
- `left_handed: yes` changes the sides: drift and nitro left, steering right.
- What `screen playing` says about steering or buttons counts more than this block.

## Feel

```wv
feel { shake: 0.5, slow_motion: 0.5, buzz: 0.5, sparks: 0.5, speed_lines: 0.5, camera_distance: 0.5, camera_lag: 0.5, confetti: 0 }
```

Each goes from 0 to 1, and 0.5 is the usual game; only `confetti`, paper that falls after a win, is usually 0. `shake`, `slow_motion`, `buzz` (the phone's vibration), `sparks` and `speed_lines` are off at 0 and twice as strong at 1; `speed_lines` opens the view more at speed too. `camera_distance`: 0 is close, 1 far. `camera_lag`: 0 follows at once, 1 swings wide in bends.

Nothing here changes a race: rivals, times and stars stay as they are. "Less movement" in the settings of a phone wins over all of it.
