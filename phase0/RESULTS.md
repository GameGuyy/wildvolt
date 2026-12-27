# Phase 0 results

The first Linux run is the phone test.

The steps are in [PHONE-TEST.md](PHONE-TEST.md).

This kit's full phone test was never finished: the racing kit in `../engine` took its place. What was seen with this kit in the Claude
Android app on 27 December 2026: `playkiln.mjs` could be attached, Node 22.24.0 was there, and a picture made by `look` could be opened.
The tables below stay unfilled.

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

A practice run on a computer, **not a result**: it says nothing about the phone apps or about phones.

Two chats with Claude agents, each given only the kit and the person's messages.

| What | What happened |
|---|---|
| `doctor` | Run without `--npm` |
| 4-digit code | Read at the first try |
| `wait 120` | Ran to the end |
| Chat 1 | Wrote four files, 1,050 lines, with 7 writes and none refused, and reached version 1 |
| Chat 2 | Opened the project file under a changed name, gave the right secret word and made version 2 |
| `report` | 43 calls, 2 sessions, 8 minutes, about 16,500 tokens sent and 13,000 printed |

What confused them, all fixed in the kit since:

- A correct fix with more arguments, such as `play(clink, pitch=...)`, was not accepted.
- `play` used level names of its own, which looked like the AI's, and never showed levels 10 to 12.
- The guide did not explain the words a reply uses, such as `lamp`, `give(single)` and `fanfare`.
- "Nothing to fix so far" with fewer than four files read as a pass.
- `open` did not say where the work had stopped or point to the guide.
- There are two copies of the project file and nothing said which to hand over.
- The guide said both to carry on without waiting and to ask the person which look they want.
- The last step did not say to tell the person that the web file is the demo board, not their game.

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
