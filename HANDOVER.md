# Handover

Where the work on Wildvolt stands on 28 December 2026, 22:55, for whoever goes on with it: a person or an AI. Read this first, then `MEMORY.md` and `TODO.md` in the same folder (on the owner's Mac only, never in git).

## What is being made

An engine whose user is an AI agent. A person types a wish for a race game in a chat, the agent writes short text files, the kit builds and test-drives the game, and the person gets one offline HTML file for the phone. **Any** race: characters, mechanics, places and goals are generated, nothing comes from a fixed list, only what the person wants is in the game, and it must look, sound and feel polished. The owner's own examples are examples, never the plan.

## Branches

| Branch | What it holds |
|---|---|
| `main` | What is released, v0.1.0 |
| `any-race` | **Go on here.** Made from `style`. Only on the owner's Mac, not pushed |
| `any-race-wip` | Automatic saves of the checkout while wave 0 is being joined. Not tested |
| `any-race-lab` | Automatic saves of the temp folder: the new design, its prototype, the six parts, the critics' reports. `STATUS.txt` says which steps were finished, `LEFT-OUT.txt` what was too big |
| `style` | The next racing version, the base of all this |
| `rewards` | Faster rivals for players who win every race. One test is red, do not merge it yet |
| `models-in-core` | People and a dog made from code, half moved into the core. Paused |

To read the lab: `git show any-race-lab:kernel/DESIGN.md`, or `git worktree add ../wildvolt-lab any-race-lab`.

## Where it stands

1. **Wave 0**, clean seams and stronger checks in the old racing section with no change of behaviour: joined in the checkout, not committed. The agent that joined it reports 544 of 544 for `npm test` and 103 of 106 for `npm run test:browser`. One critic found 3 serious problems, the other is at work, the repair comes after. Then the old section gets nothing new.
2. **The open design** is decided and attacked three times: `engine/ARCHITECTURE.md`. A tiny safe language in which the agent writes racers, mechanics, places and goals. Fatal problems 0, 0, 0; serious 54, 18, 18. All were answered, 3 of them with "cannot be fixed", which the text says at its end. **The third repair has not been attacked.** It replaces `engine/sections/racing/ARCHITECTURE.md` for all new work. Paths in it such as `attack/repair-3/w` and `parts/` are in the lab.
3. **Six parts that the design needs**, in `parts/` in the lab, none joined to a game yet: sound and cues, controls and display, robot players, bodies, places and the polish meter. All six are built, attacked and repaired; no repair was attacked again. Seen on pictures: **bodies look good and move believably; places are varied but look like a test scene** (flat loud skies, bare ground, boxes that fill a tunnel). Light, colour and scenery of places need real work before a game can look polished. Their set pieces are still a menu of 10 kinds.
4. **The new engine has begun**, in `new/` in the lab: a page that tests the owner's phone, the reader and the world. `new/PROGRESS-*.md` say how far each is.

## Next, in this order

1. Finish the points above. Commit wave 0 on `any-race` once both test commands pass and the old race fingerprints are the same.
2. The owner's test phone is a **Samsung Galaxy A12** (his choice, 28 December 2026). He runs `new/phone/phone-test.html` on it and sends back the text; it was given to him at 22:55. Ask for the result if it is not here. Its numbers set the limits in the design (step 0b).
3. One thin game, from a wish to a file on that phone (step 2).
4. Then steps 3 to 9 of the design, each with its proof. Critics after every step.

## Warnings

- **Nothing has been measured on a phone.** All times are from a busy Mac.
- **The first prototype (`kernel/lang`) can run any program that a game file contains.** Never give it a file from a stranger. The trial reader in `attack/repair-1` refused the attacker's file.
- `sealed/fresh-wishes.json` in the lab is for the last test. Nobody who designs or builds may read it.
- Expected on new wishes: 50 to 70 % whole at first (inferred). A first draft is seldom a good game: of five that could be judged, one was.
- Bodies need 30.7 KB of page code, more than twice the 14 KB asked for: they fit only in place of the old car builder (30.4 KB). A finished page is expected near 343,000 bytes of 400,000 (calculated).
- Nobody has listened to the sounds yet.
- **The robot players are not a gate to trust alone.** On five new games they judged 7 of 10 right at first (measured). They have no verdict on the engine's cars yet, and they cannot say whether a game is fun.
- **The repository is on a USB drive that dropped out twice on 28 December, 21:25:51 to 21:33:37 and at 21:47:10 for 3 seconds, both times without a clean unmount.** The cause is not known: cable, port, hub or power. After such a stop run `git fsck` and compare the checkout with `any-race-wip`. `save/checkpoint.sh` also keeps a whole copy of the repository on the internal disk, in the temp folder under `backup/`.

## How the owner wants it done

- Opus at high effort does the work, Fable at medium effort only criticises. A critic must prove each problem. Attack, repair, attack again, after every step.
- Commit often, and keep this file true after every step. Push only when the owner says so. No AI is named in commits.
- Work in parallel, lead with numbers, say plainly what is not proved.

## Going on after a stop

- Same session: resume the open runs with the Workflow tool, `scriptPath` and `resumeFromRunId`; finished steps are kept.

| Run | What |
|---|---|
| `wf_606fd168-751` | Wave 0 |
| the newest `new-engine-step-1-*.js` in `workflows/` | Phone test, reader, world |

- New session: read `STATUS.txt` and `workflows/*-results.json` in the lab. The scripts beside them hold every step's task: start the ones marked OPEN again.
- `save/checkpoint.sh` in the lab saves both automatic branches. It never touches the checkout and never pushes.

# The older racing work (branch `style`)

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
