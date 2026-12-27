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

## Tests of the racing kit

In `engine`: `npm test` builds everything and tests it. `npm run test:browser` plays the sample game in an installed Chrome and needs
Node 22 or later.

## The first test kit

`phase0` holds the first test kit, for finding out whether an AI in a phone chat app can make a small 3D puzzle as a web build.
Its playtest replies are simulated.

### Make the files

With Node 18 or later: `cd phase0`, then `npm install` and `npm run kit`. After the install, making the files needs no internet.
They appear in `phase0/dist`, all three holding the same program:

| File | For |
|---|---|
| `wildvolt.mjs` | A phone chat: attach it and ask the AI to run `node wildvolt.mjs` |
| `wildvolt.zip` | Chat apps that refuse `.mjs` uploads |
| `wildvolt-0.0.1.tgz` | A computer: `npm install -g ./wildvolt-0.0.1.tgz`, then `wildvolt` works anywhere |

### Tests

In `phase0`: `npm test` builds the files and tests them.
`npm run test:browser` needs Node 22 or later. It tests the board in an installed Chrome and leaves pictures and a playable `game-v1.html` in `phase0/dist`.

`npm run test:android` opens a web file in Chrome on a connected phone, or else on the
`Medium_Phone_API_36.0` emulator, and plays it with touches. It needs Node 22 or later and the Android SDK
(found on `PATH`, in `ANDROID_HOME` or `ANDROID_SDK_ROOT`, or in its usual folder), and the emulator needs
the computer's hardware acceleration. Without them it says so and skips. On a phone it puts one file,
`wildvolt-android-test-<code>.html`, in Download. At the end, also after Ctrl+C, it removes the files, Chrome
tabs and saved progress that run made, and prints what it could not remove. Always left behind: Chrome history
entries for the test page. If an attempt to open the file fails, Chrome may be left asking for permission, and
a tab it cannot recognise as its own stays open.

### Test it on your phone

Follow [phase0/PHONE-TEST.md](phase0/PHONE-TEST.md). What happened goes in [phase0/RESULTS.md](phase0/RESULTS.md).
