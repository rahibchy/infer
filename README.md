# Wordle Desktop

A Wordle-style word-guessing game for the desktop, written in Python with Tkinter and packaged as a standalone Windows `.exe` with PyInstaller.

Guess the hidden five-letter word in six tries. After each guess, tiles turn green (right letter, right spot), yellow (right letter, wrong spot) or grey (not in the word).

## Features

- Six-guess board with colour feedback and an on-screen keyboard that tracks used letters
- Physical keyboard input as well as clickable keys; F11 for fullscreen
- Sound effects for correct and incorrect guesses (pygame-ce)
- Persistent stats: games played, wins, losses, current and best streak
- Leaderboard of fastest solves, ranked by tries and time
- 5,700+ word dictionary
- One-file Windows build with a custom icon

## Run from source

```bash
pip install -r requirements.txt
python wordle.py
```

Requires Python 3.9 or later; tested on 3.12 and 3.14. If you installed an earlier version of this game, run `pip uninstall pygame` first, because the two packages clash. Tkinter ships with the standard Windows and macOS Python installers.

## Build the Windows executable

```bash
pip install pyinstaller
pyinstaller wordle.spec
```

The executable is written to `dist/wordle.exe`. Word list and sounds are bundled inside it; stats and leaderboard files are saved next to the `.exe`.

## How it was built

The game started as a Jupyter notebook and went through several iterations before becoming a desktop app. The notebooks in [`earlier-versions/`](earlier-versions) show that progression, from a first text-based draft to the 3.0 version with the full UI.

## Project structure

```
wordle.py          game logic and Tkinter UI
wordle.spec        PyInstaller build config
words.txt          word list
correct.wav, incorrect.wav, icon.ico
earlier-versions/  notebook drafts (v1 to 3.0)
```

## Note

Wordle is a trademark of The New York Times Company. This is an independent fan project built for learning and is not affiliated with or endorsed by NYT.
