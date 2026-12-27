# Wildvolt

**Ask an AI for a game in a normal chat, on your phone, and get a real 3D game file back.**

Wildvolt is a game engine that the AI runs itself. The AI writes the game as short text files, really test-drives it, looks at pictures
of it, fixes what is wrong, and hands you one web file that plays offline in your phone's browser. No computer needed.

![Night race through neon streets](docs/pictures/neon-bazaar.jpg)

| | |
|---|---|
| ![Harbour track in the rain](docs/pictures/crane-harbour.jpg) | ![Night track between towers](docs/pictures/skyline-flyover.jpg) |

These are screenshots from a phone. The game was made in the Claude app on that phone in about nine minutes, from this request:
"Make me a 3D racing game like Asphalt 8, called Monsoon Rush. Rainy city at sunset and at night, 5 cars, 4 tracks, 8 races, drifting,
nitro and jumps." It ran at 60 frames a second on a Samsung Galaxy A12.

## Install it once

1. Download **[wildvolt.zip](https://github.com/GameGuyy/wildvolt/releases/latest/download/wildvolt.zip)**. Do not unpack it.
2. In your phone's browser, open [claude.ai/customize/skills/yours](https://claude.ai/customize/skills/yours) and sign in.
3. Tap **Add**, then **Upload plugin**, choose `wildvolt.zip` and tap **Upload**.
4. In the Claude app, start a new chat and just ask. Nothing needs to be attached.

Talk the way you normally do, short is fine:

> make me a car racing game in the snow

> make the cars faster and the sky more pink

Claude must be allowed to run code and create files (in its settings). To change a game later, in a new chat, attach its project file
(`.volt.zip`) or its web file: a new chat remembers nothing of the last one.

ChatGPT and Gemini can also take skills, but Wildvolt has not been tested there yet.

## What is ready

| Games | State |
|---|---|
| Racing: cars, tracks, drifting, nitro, jumps, shortcuts, rivals, stars | Ready |
| Shooter, puzzle, arcade, horror, sports | Planned, not ready |

## Limits

- It is early work (version 0.1.0). It makes web files only, no app store files.
- A game cannot add rules, models, pictures or sounds of its own yet.
- The playtest really drives every race, with test drivers. It cannot tell how driving feels in the hand, or how the game looks, sounds
  and runs on your phone. Play it, and tell the AI what to change.
- Open project files only from people you trust. The kit checks their size and names, but an AI will read the text inside.

## Licence

[MIT](LICENSE).

## Build it yourself

With Node 18 or later: `cd engine`, then `npm install` once and `npm run kit`. After the install, making
the files needs no internet. They appear in `engine/dist`, all three holding the same program:

| File | For |
|---|---|
| `wildvolt.zip` | A skill to install once in an AI app that takes skills |
| `wildvolt.mjs` | Any other chat that can run Node: attach it and ask the AI to run `node wildvolt.mjs` |
| `wildvolt-0.1.0.tgz` | A computer: `npm install -g ./wildvolt-0.1.0.tgz`, then `wildvolt` works anywhere |

The kit itself uses no internet and installs nothing.

## How the engine is laid out

| Folder | Holds |
|---|---|
| `engine/core` | What every kind of game shares: the commands, the language, pictures without a browser, and the parts of the game page |
| `engine/sections/racing` | Racing: its words, rules, test drivers, checks, page and guide |
| `engine/sections/example` | A tiny section that is never offered. It shows, and tests, how one is made |

To add a kind of game, read [engine/sections/README.md](engine/sections/README.md).

## Tests

In `engine`: `npm test` builds everything and tests it. `npm run test:browser` plays the sample games in an installed Chrome and needs
Node 22 or later.
