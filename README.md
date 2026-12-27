# Playkiln

Playkiln lets an AI in a chat write, really playtest and ship a small 3D game as one web file that plays on a phone.
It is early work. Racing is ready. Shooter, puzzle, arcade, horror and sports games are planned and not ready yet.

## Make the racing kit

With Node 18 or later: `cd engine`, then `npm install` once and `npm run kit`. After the install, making
the files needs no internet. They appear in `engine/dist`, all three holding the same program:

| File | For |
|---|---|
| `playkiln.zip` | A skill to install once in an AI app that takes skills: a folder `playkiln` with `SKILL.md`, the program and the guide. Then ask for a game in any new chat |
| `playkiln.mjs` | Any other chat that can run Node: attach it and ask the AI to run `node playkiln.mjs` |
| `playkiln-0.1.0.tgz` | A computer: `npm install -g ./playkiln-0.1.0.tgz`, then `playkiln` works anywhere |

Nothing is published yet. The kit itself uses no internet and installs nothing.

To change a game in a new chat, attach its project file (`.kiln.zip`) or its web file: a new chat remembers nothing of the last one.
Open project files only from people you trust. The kit checks their size and names, but an AI will read the text inside.

## Limits

- It makes web files only, no app store files, and no game kind but racing.
- A game cannot add rules, models, pictures or sounds of its own yet.
- The playtest really drives every race, with test drivers. It cannot tell how driving feels in the hand, or how the game looks, sounds
  and runs on a phone. Play it on one.
- No licence has been chosen yet, so nobody else has the right to copy or reuse this code.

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
| `playkiln.mjs` | A phone chat: attach it and ask the AI to run `node playkiln.mjs` |
| `playkiln.zip` | Chat apps that refuse `.mjs` uploads |
| `playkiln-0.0.1.tgz` | A computer: `npm install -g ./playkiln-0.0.1.tgz`, then `playkiln` works anywhere |

### Tests

In `phase0`: `npm test` builds the files and tests them.
`npm run test:browser` needs Node 22 or later. It tests the board in an installed Chrome and leaves pictures and a playable `game-v1.html` in `phase0/dist`.

`npm run test:android` opens a web file in Chrome on a connected phone, or else on the
`Medium_Phone_API_36.0` emulator, and plays it with touches. It needs Node 22 or later and the Android SDK
(found on `PATH`, in `ANDROID_HOME` or `ANDROID_SDK_ROOT`, or in its usual folder), and the emulator needs
the computer's hardware acceleration. Without them it says so and skips. On a phone it puts one file,
`playkiln-android-test-<code>.html`, in Download. At the end, also after Ctrl+C, it removes the files, Chrome
tabs and saved progress that run made, and prints what it could not remove. Always left behind: Chrome history
entries for the test page. If an attempt to open the file fails, Chrome may be left asking for permission, and
a tab it cannot recognise as its own stays open.

### Test it on your phone

Follow [phase0/PHONE-TEST.md](phase0/PHONE-TEST.md). What happened goes in [phase0/RESULTS.md](phase0/RESULTS.md).
