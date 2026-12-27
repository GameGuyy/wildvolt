Playkiln is a test kit for finding out whether an AI in a phone chat app can make a small 3D puzzle as a web build.
It is an early test, not the finished engine: expect things to change, and its playtest replies are simulated.
Nothing is published yet, so you make the files yourself.

## Make the files

With Node 18 or later: `cd phase0`, then `npm install` and `npm run kit`. After the install, making the files needs no internet.
They appear in `phase0/dist`, all three holding the same program:

| File | For |
|---|---|
| `playkiln.mjs` | A phone chat: attach it and ask the AI to run `node playkiln.mjs` |
| `playkiln.zip` | Chat apps that refuse `.mjs` uploads |
| `playkiln-0.0.1.tgz` | A computer: `npm install -g ./playkiln-0.0.1.tgz`, then `playkiln` works anywhere |

## Tests

In `phase0`: `npm test` builds the files and tests them.
`npm run test:browser` tests the board in an installed Chrome and leaves pictures and a playable `game-v1.html` in `phase0/dist`.

`npm run test:android` opens a web file in Chrome on a connected phone, or else on the
`Medium_Phone_API_36.0` emulator, and plays it with touches. It needs Node 22 or later and the Android SDK
(found on `PATH`, in `ANDROID_HOME` or `ANDROID_SDK_ROOT`, or in its usual folder), and the emulator needs
the computer's hardware acceleration. Without them it says so and skips. On a phone it puts one file,
`playkiln-android-test-<code>.html`, in Download. At the end, also after Ctrl+C, it removes the files, Chrome
tabs and saved progress that run made, and prints what it could not remove. Always left behind: Chrome history
entries for the test page. If an attempt to open the file fails, Chrome may be left asking for permission, and
a tab it cannot recognise as its own stays open.

## Test it on your phone

Follow [phase0/PHONE-TEST.md](phase0/PHONE-TEST.md). What happened goes in [phase0/RESULTS.md](phase0/RESULTS.md).
