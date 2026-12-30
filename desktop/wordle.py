"""Windows version: shows the game in web/ in its own window and saves to a file."""

import ctypes
import json
import os
import sys
from ctypes import wintypes
from pathlib import Path

import webview

FROZEN = getattr(sys, "frozen", False)
ROOT = Path(sys._MEIPASS) if FROZEN else Path(__file__).resolve().parent.parent
# Saves keep the old name so that nobody loses their results.
DATA_NAME = "wordle_data.json"


def can_write(folder):
    probe = folder / ".wordle_write_test"
    try:
        probe.touch()
        probe.unlink()
        return True
    except OSError:
        return False


def data_folder():
    """Next to the .exe, as before, unless that folder is read-only."""
    if "WORDLE_DATA_DIR" in os.environ:
        return Path(os.environ["WORDLE_DATA_DIR"])
    beside = Path(sys.executable).parent if FROZEN else ROOT
    if can_write(beside):
        return beside
    folder = Path(os.environ["LOCALAPPDATA"]) / "Wordle"
    folder.mkdir(parents=True, exist_ok=True)
    return folder


class Api:
    """What the page can call, as window.pywebview.api."""

    def __init__(self, folder):
        self._folder = folder
        self._window = None
        self._fullscreen = False

    def _read(self, name):
        try:
            return (self._folder / name).read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            return None

    def _read_old(self, name):
        try:
            return json.loads(self._read(name) or "null")
        except json.JSONDecodeError:
            return None

    def load(self):
        # The last two are what the first version saved. The page only uses them
        # when there is no newer save, so old records carry over once.
        return {
            "data": self._read(DATA_NAME),
            "stats": self._read_old("wordle_stats.json"),
            "leaderboard": self._read_old("wordle_leaderboard.json"),
        }

    def save(self, text):
        # Written to a second file first, so a crash can't leave a half-written save.
        temporary = self._folder / (DATA_NAME + ".tmp")
        try:
            temporary.write_text(text, encoding="utf-8")
            temporary.replace(self._folder / DATA_NAME)
            return True
        except OSError:
            return False

    def toggle_fullscreen(self):
        self._fullscreen = not self._fullscreen
        self._window.toggle_fullscreen()

    def exit_fullscreen(self):
        if self._fullscreen:
            self.toggle_fullscreen()


WIDTH, HEIGHT = 900, 800


def window_place():
    """Centres the window above the taskbar, and shrinks it if the screen is short."""
    user32 = ctypes.windll.user32
    user32.SetProcessDPIAware()
    area = wintypes.RECT()
    user32.SystemParametersInfoW(0x30, 0, ctypes.byref(area), 0)  # SPI_GETWORKAREA
    scale = user32.GetDpiForSystem() / 96
    left, top, right, bottom = (int(edge / scale) for edge in (area.left, area.top, area.right, area.bottom))
    width, height = min(WIDTH, right - left), min(HEIGHT, bottom - top - 20)
    return {
        "width": width,
        "height": height,
        "x": left + (right - left - width) // 2,
        "y": top + (bottom - top - height) // 2,
    }


def main():
    api = Api(data_folder())
    api._window = webview.create_window(
        "Infer",
        str(ROOT / "web" / "index.html") + "?desktop",
        js_api=api,
        min_size=(400, 540),
        background_color="#ECEFF0",
        **window_place(),
    )
    webview.start(icon=str(ROOT / "desktop" / "icon.ico"))


if __name__ == "__main__":
    main()
