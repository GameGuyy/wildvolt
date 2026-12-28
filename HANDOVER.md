# Handover

Where the work on Wildvolt stands on 28 December 2026, for whoever goes on with it: a person or an AI.

`main` is what is released (v0.1.0). The branches below are unfinished work and may change or fail.

| Branch | What it holds |
|---|---|
| `style` | The next racing version: screens in three styles, words, controls, feel, coins, upgrades, shop, goals, rivals. Go on here |
| `rewards` | A trial on top of it: faster rivals for players who win every race. One test is red, do not merge it yet |
| `models-in-core` | People and a dog made from code, half moved into the core. Paused |

## Left before the next racing release

1. The last polish of the reward screens. The newest commit is marked WIP: its text sizes are measured but not looked at upright, the small gauge beside "Engine 1 > 2" is too narrow in two styles, and the full tests have not run on it. Still to build: an answer when buying at the finish (figures before and after, a flash on the car), "New car: NAME" on the button after a car was won, the coins at once with less movement, a clearer mark for the paint to be won, the gap to the rival in red or green.
2. The rule for strong players. After two and three first places in a row rivals are 3.5 and 7 % faster. `kit/playtest.mjs` drives the winner's races only at the full bonus and so fails a good game: let it drive without the bonus, or take a milder rule. Then race the 20-race size and the real page.
3. `npm test` and `npm run test:browser` in full.
4. An AI with only the installed kit makes three games from short, misspelled wishes.
5. A test on a cheap phone: speed while coins fly, with smoke in the shop, and when a car is won.
6. A review of the whole branch, a new README, the release.

## After racing

- **Makers for every genre.** An AI picks a kind of thing (bicycle, motorbike, boat), changes it and adds to it, and the kit checks that it can be recognised. Each game gets a style of its own: its screens, the way the world is drawn, and the shapes in it. A wish that cannot be met is named, never dropped in silence. The first proof: the smallest model makes three bicycles without seeing them.
- Then arcade, puzzle, shooter, horror and sports, in 2D and 3D, one after another.

## Working on it

In `engine/`: `npm install`, then `npm run kit` (builds `wildvolt.zip`), `npm test`, `npm run test:browser` (needs Chrome). `engine/sections/README.md` says what a new genre must bring.

Rules that hold: no dependencies in a finished game, one file that runs offline, at most 400 KB; a game with rewards at most 328,000 bytes, without them 306,000; a game without rewards looks and plays as before; the fingerprints of all races stay the same unless a rule is changed on purpose. Three tests measure time ("5 times slower" in the kit, `large.test`, "a button answers a real touch") and can fail on a busy computer: run them alone before believing them.
