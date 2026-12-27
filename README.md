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
