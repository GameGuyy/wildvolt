# Phase 0 results

The first Linux run is the phone test.

The steps are in [PHONE-TEST.md](PHONE-TEST.md).

## Claude app

| Check | Pass? | What happened |
|---|---|---|
| Tool runs (`doctor` and `ship`) | not run yet | |
| Sees pictures (4-digit code within 2 tries) | not run yet | |
| Returns a file (web file reaches the phone and plays) | not run yet | |
| Continues later (new chat reports the right secret word) | not run yet | |
| Full session (3 chats or fewer, within one day's allowance) | not run yet | |

| Fact | Value |
|---|---|
| File attached (`playkiln.mjs` or `playkiln.zip`) | not run yet |
| Plan used | not run yet |
| Chats used | not run yet |
| Limit messages, word for word | not run yet |

## ChatGPT app

| Check | Pass? | What happened |
|---|---|---|
| Tool runs (`doctor` and `ship`) | not run yet | |
| Sees pictures (4-digit code within 2 tries) | not run yet | |
| Returns a file (web file reaches the phone and plays) | not run yet | |
| Continues later (new chat reports the right secret word) | not run yet | |
| Full session (3 chats or fewer, within one day's allowance) | not run yet | |

| Fact | Value |
|---|---|
| File attached (`playkiln.mjs` or `playkiln.zip`) | not run yet |
| Plan used | not run yet |
| Chats used | not run yet |
| Limit messages, word for word | not run yet |

## Phones

Pass marks: smooth is a middle frame rate of at least 50 fps (`fps`) with the slowest 5% of frames no worse
than 34 ms (`p95`); art and sound are built in 5 seconds or less (`art` + `sound`); progress is kept after closing
and restarting, and moves to the new file by copy and paste. A phone miss does not fail an app.

### Phone 1

| Fact | Value |
|---|---|
| Model | not run yet |
| System version | not run yet |
| Result line | not run yet |
| Progress kept after closing | not run yet |
| Progress kept after restarting the phone | not run yet |
| Progress moved to the new file | not run yet |

### Phone 2 (optional)

| Fact | Value |
|---|---|
| Model | not run yet |
| System version | not run yet |
| Result line | not run yet |
| Progress kept after closing | not run yet |
| Progress kept after restarting the phone | not run yet |
| Progress moved to the new file | not run yet |

## Rehearsal

Not run yet. A rehearsal is a practice run on a computer, not a result.

## Emulator

An emulator, not a phone. **Not run yet: nothing has been shown on Android.**

`npm run test:android` was run on the computer used to make the kit. No phone was connected, and the
`Medium_Phone_API_36.0` emulator could not run: the Android Emulator hypervisor driver was not running
(setting it up needs an administrator), and with acceleration turned off the emulator crashed while starting.
The test reported this and skipped.

| Check | Result |
|---|---|
| Picture is not black and shows the board | not run yet |
| A piece dragged with a touch lands | not run yet |
| Opening again counts `opens` up, and keeps the board or not | not run yet |
| Test my phone gives a result line | not run yet |
| How the file was opened (Files app, content://, file://, or http only) | not run yet |

## Decision
