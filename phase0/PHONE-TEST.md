# Phone test

## What you need

- Your phone, and internet.
- The Claude app and the ChatGPT app. Other AI apps are optional.
- Two files saved on your phone: `playkiln.mjs` and `playkiln.zip`.

## Good to know

- All of this is a test. It is not the finished game maker.
- The game the AI says it made is not really played. The web file always shows the same demo board.
- Do one app at a time. Do **Part 1** and **Part 2** in the Claude app, and send back its files. Then start ChatGPT.
- Both apps give files with the same names, so keep them apart. See **Before the next app**.
- If something fails, write down what you saw and carry on with the next step.
- If a message about a limit appears, take a screenshot of it.

## What to send back

Send these to the person or chat that gave you this test, for **each app** you tried:

- [ ] the web files (they end in `.html`)
- [ ] the project file (it ends in `.kiln.zip`)
- [ ] the result line (it starts with `PK0 v`)
- [ ] your screenshots
- [ ] your notes: the app, free or paid plan, how many chats you used, the secret word, and what failed
- [ ] your phone's model and Android or iPhone version

## Part 1: in the AI app

### Chat 1

1. Open the app.
2. Start a new chat.
3. Attach `playkiln.mjs`.
4. If the app will not take it, attach `playkiln.zip` instead. Write down which one worked.
5. Paste this and send it:

```text
Run `node playkiln.mjs doctor --npm` with this file. Then run `look`, open the picture it makes, and tell me the 4 digits using `answer`. Then run `wait 120` and tell me if it was cut off. Tell me exactly what worked and what didn't.
```

6. Wait until the AI has finished answering.
7. Take a screenshot of the answer.

### Chat 1, next message

1. Stay in the same chat.
2. Paste this and send it:

```text
Now run `guide` and follow it to make a game called Lighthouse. Fix every problem it finds. Then give me the web file and the project file here.
```

3. Wait until the AI has finished. If it asks you a question, answer it and let it carry on.
4. Download the web file (`.html`) to your phone.
5. Download the project file (`.kiln.zip`) to your phone.
6. Go to **Chat 2**.

### If the app stops or runs out

1. Paste this and send it:

```text
Give me the project file now.
```

2. Download the project file.
3. Take a screenshot of any limit message.
4. If a limit stopped you, wait until the app lets you chat again.
5. Go to **Chat 2**.
6. If you got no project file at all, write that down. Then go to **Part 2** with any web file you have.

### Chat 2

1. Start a **new** chat.
2. Attach the kit (the same one that worked before).
3. Attach the project file.
4. Paste this and send it:

```text
Run `node playkiln.mjs open` on my project file. Tell me the secret word. Then finish anything left, run `report`, make a new web file, and give me the files.
```

5. Wait until the AI has finished.
6. Write down the secret word it tells you.
7. Download the new web file and the new project file.

You now need **two** web files: one from Chat 1 and one from Chat 2.
They are named like `lighthouse-v1.html` and `lighthouse-v2.html`. A bigger number is newer.

If you only have one, paste this into Chat 2, then download what it gives you:

```text
Run `ship` again and give me the new web file.
```

## Part 2: on the phone

"Old file" means the web file with the smaller number. "New file" is the one with the bigger number.

- **Only one web file?** Use it as the old file. Skip steps 13 to 20, and write down that you had only one.
- **No web file?** Skip Part 2. Write that down.

### Open the file first

**iPhone**

1. Open the Files app and tap the old file.
2. If you see the board and can drag a piece, carry on there with step 1 below.
3. If not, try to open the file in Safari. Look for a Share button, then Safari or "Open in Safari". It may not be offered.
4. Carry on with step 1 in whichever one shows the board and lets you drag.
5. If neither does, write that down and stop Part 2 here.

**Android**

1. Open your Downloads and tap the old file. Pick your browser if the phone asks.
2. If you see no board, go back. Press and hold the file, look for **Open with** (it may be in a menu), then tap **Chrome**.
3. If you still see no board, write that down and stop Part 2 here.

Write down what you used to open it.

### The test

1. Look at the board. Take a screenshot if anything looks wrong.
2. Drag a piece from the bottom onto the board. Do this three times.
3. Take a screenshot.
4. Close the page. In a browser, close the tab, then close the app. In a file viewer, go back, then close the app.
5. Open the old file again, the same way. Are your pieces still there? Write yes or no.
6. Restart your phone.
7. Open the old file again, the same way. Are your pieces still there? Write yes or no.
8. Tap **Test my phone**.
9. Wait until a result appears. Keep the page open while it counts down.
10. Take a screenshot of the result.
11. Tap **Copy** under the result line. Wait for "Copied." Paste it into your notes.
12. Tap **Close**.
13. Tap **Copy my progress**.
14. Wait for "Copied." If the card says to hold the text, press and hold the code and copy it yourself.
15. Tap **Close**.
16. Paste the code into your notes, so you do not lose it.
17. Open the new file, the same way you opened the old one.
18. Tap **Bring back progress**.
19. Paste your code into the box. Tap **Bring it back**.
20. Is the board the same as in the old file? Write yes or no.

## Before the next app

1. Send back everything in **What to send back** for this app.
2. Then delete this app's web files and project files from your phone, or move them into a folder named after the app.
3. Only then start the next app at **Part 1**.

## The end

Check that you sent back everything in **What to send back**, for each app.
