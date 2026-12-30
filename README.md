# Infer

A Wordle-style word game for Windows, Android and iPhone. Guess the hidden five-letter word in six tries. After each guess the tiles turn green (right letter, right spot), yellow (right letter, wrong spot) or grey (not in the word).

![The game on a computer in the light theme and on a phone in the dark theme](docs/screenshot.png)

## Get it

- **Windows:** download `infer.exe` from [Releases](https://github.com/rahibchy/infer/releases) and run it. There is nothing to install. Windows may warn about an unknown publisher because the file isn't signed: choose More info, then Run anyway.
- **Android:** download `infer.apk` from [Releases](https://github.com/rahibchy/infer/releases) and open it on your phone. Android asks you to allow installs from your browser the first time.
- **iPhone:** open [rahibchy.github.io/infer](https://rahibchy.github.io/infer/) in Safari, tap Share, then Add to Home Screen. It then opens full screen and works offline.

## Features

- Tiles that flip, shake and bounce, with sound, and vibration on Android
- Light and dark themes, and high-contrast colours
- A daily word that is the same for everyone, and unlimited play
- Challenge a friend: pick a word and send them a link
- A hint button that tells you how many words are still possible
- After each game, how many words were still possible after each guess
- Hard mode, where every hint has to be used in your next guess
- A copyable result that shows your pattern without giving away the word
- Wins, streaks, a chart of guesses per win, and your best solves
- Your game is saved after every guess, so you can close it and carry on later
- 1,230 everyday words as answers, and 5,677 words accepted as guesses
- Works with a keyboard, mouse or touch. On Windows, F11 is fullscreen

## How it is put together

The game is one web page in plain JavaScript, with no libraries. Each platform wraps the same files.

```
web/               the game: rules.js (rules), app.js (screen), words.js (word lists)
desktop/           Windows app: Python and pywebview, saves to a file next to the .exe
android/           Android app: one Java class around a WebView, and its build script
tests/             tests for the rules and word lists
earlier-versions/  the notebook drafts and the first desktop version
```

## Run and build

```bash
# tests (Node 22 or later)
npm test

# Windows app from source (Python 3.9 or later)
pip install -r desktop/requirements.txt
python desktop/wordle.py

# Windows .exe, written to dist/
pip install pyinstaller
pyinstaller desktop/wordle.spec
```

To build the Android app you need a JDK, the Android build tools and a signing key. `python android/build.py --help` lists the options.

## How it was built

The game started as a Jupyter notebook, then became a Tkinter desktop app, and was rebuilt as a web page so that it could run on phones too. [`earlier-versions/`](earlier-versions) shows that progression.

## Note

Wordle is a trademark of The New York Times Company. This is an independent fan project built for learning and is not affiliated with or endorsed by NYT.
