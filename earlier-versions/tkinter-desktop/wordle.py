#!/usr/bin/env python
"""Wordle-style word game for the desktop (Tkinter + pygame)."""

import tkinter as tk
import random
import pathlib
import json
import os
import time
from datetime import datetime
import sys
import pygame

# --- Configuration ---
# Bundled assets live next to this script, or in PyInstaller's temp dir when frozen.
ASSET_DIR = pathlib.Path(getattr(sys, "_MEIPASS", pathlib.Path(__file__).resolve().parent))
# Player data lives next to the script, or next to the .exe when frozen.
DATA_DIR = pathlib.Path(sys.executable).parent if getattr(sys, "frozen", False) else pathlib.Path(__file__).resolve().parent

WORDLIST = ASSET_DIR / "words.txt"
STATS_FILE = DATA_DIR / "wordle_stats.json"
LEADERBOARD_FILE = DATA_DIR / "wordle_leaderboard.json"
MAX_GUESSES = 6
WORD_LENGTH = 5

# --- Colors ---
CORRECT_COLOR = "#6aaa64"
MISPLACED_COLOR = "#c9b458"
WRONG_COLOR = "#787c7e"
EMPTY_COLOR = "#d3d6da"
TEXT_COLOR = "#ffffff"

# --- Virtual Keyboard Layout ---
KEYBOARD_ROWS = [
    list("QWERTYUIOP"),
    list("ASDFGHJKL"),
    list("ZXCVBNM")
]

# --- Load Word List ---
def load_words():
    try:
        words = [
            word.upper()
            for word in WORDLIST.read_text(encoding="utf-8").splitlines()
            if len(word) == WORD_LENGTH and word.isalpha()
        ]
        if not words:
            # Fallback word list if file is empty or missing
            words = ["CRANE", "PLANE", "HEART", "LIGHT", "SOUND", "TRAIN", "BROWN", "QUICK", "STORM", "PLACE"]
        return words
    except FileNotFoundError:
        print(f"Warning: {WORDLIST} not found. Using default word list.")
        return ["CRANE", "PLANE", "HEART", "LIGHT", "SOUND", "TRAIN", "BROWN", "QUICK", "STORM", "PLACE"]

words = load_words()

# --- Sound Effects ---
def init_sounds():
    try:
        pygame.mixer.init()
        correct_sound = pygame.mixer.Sound(str(ASSET_DIR / "correct.wav"))
        incorrect_sound = pygame.mixer.Sound(str(ASSET_DIR / "incorrect.wav"))
        return correct_sound, incorrect_sound
    except (pygame.error, FileNotFoundError):
        print("Warning: Sound files not found. Game will run without sound.")
        return None, None

correct_sound, incorrect_sound = init_sounds()

def play_sound(sound):
    if sound:
        try:
            sound.play()
        except pygame.error:
            pass  # Ignore sound errors

# --- Stats Functions ---
def load_stats():
    if os.path.exists(STATS_FILE):
        try:
            with open(STATS_FILE, "r") as f:
                return json.load(f)
        except (json.JSONDecodeError, Exception):
            print("Warning: Stats file corrupted. Starting with fresh stats.")
            return {"games": 0, "wins": 0, "losses": 0, "current_streak": 0, "max_streak": 0}
    else:
        return {"games": 0, "wins": 0, "losses": 0, "current_streak": 0, "max_streak": 0}

def save_stats(stats):
    try:
        with open(STATS_FILE, "w") as f:
            json.dump(stats, f)
    except Exception as e:
        print(f"Warning: Could not save stats: {e}")

# --- Leaderboard Functions ---
def load_leaderboard():
    if os.path.exists(LEADERBOARD_FILE):
        try:
            with open(LEADERBOARD_FILE, 'r') as f:
                data = json.load(f)
                # Validate and filter entries to ensure all required keys exist
                valid_entries = []
                for entry in data:
                    if isinstance(entry, dict) and all(key in entry for key in ['tries', 'time_taken', 'word']):
                        valid_entries.append(entry)
                return valid_entries
        except (json.JSONDecodeError, Exception):
            print("Warning: Leaderboard file corrupted. Starting with empty leaderboard.")
            return []
    else:
        return []

def save_leaderboard(leaderboard):
    try:
        with open(LEADERBOARD_FILE, 'w') as f:
            json.dump(leaderboard, f)
    except Exception as e:
        print(f"Warning: Could not save leaderboard: {e}")

def add_leaderboard_entry(tries, time_taken, word):
    try:
        leaderboard = load_leaderboard()
        entry = {
            'tries': int(tries),
            'time_taken': int(time_taken),
            'word': str(word),
            'datestamp': datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        }
        leaderboard.append(entry)
        # Sort by tries (fewest first, but failed attempts go to end), then by time (fastest first)
        leaderboard.sort(key=lambda x: (999 if x.get('tries', 0) == 0 else x.get('tries', 999), x.get('time_taken', 999999)))
        save_leaderboard(leaderboard)
    except Exception as e:
        print(f"Warning: Could not add leaderboard entry: {e}")

def format_time(secs):
    try:
        secs = int(secs)
        h = secs // 3600
        m = (secs % 3600) // 60
        s = secs % 60
        return f"{h:02d}:{m:02d}:{s:02d}"
    except (ValueError, TypeError):
        return "00:00:00"

# --- Main Game Class ---
class WordleApp(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("WORDLE")
        self.fullscreen = False
        self.geometry("900x700")
        self.minsize(900, 700)
        self.bind("<F11>", self.toggle_fullscreen)
        self.bind("<Escape>", self.exit_fullscreen)
        self.stats = load_stats()
        self.timer_job = None

        # Layout: Leaderboard (left), Game (right)
        self.leaderboard_frame = tk.Frame(self, width=300, bg="#f0f0f0")
        self.leaderboard_frame.pack(side=tk.LEFT, fill=tk.Y)
        self.leaderboard_frame.pack_propagate(False)
        
        self.game_frame = tk.Frame(self, width=600, bg="white")
        self.game_frame.pack(side=tk.RIGHT, fill=tk.BOTH, expand=True)

        # Leaderboard widgets
        self.leaderboard_label = tk.Label(self.leaderboard_frame, text="Leaderboard", font=("Helvetica", 18, "bold"), bg="#f0f0f0")
        self.leaderboard_label.pack(pady=10)
        
        self.leaderboard_canvas = tk.Canvas(self.leaderboard_frame, width=280, height=650, bg="#f0f0f0", highlightthickness=0)
        self.leaderboard_canvas.pack(pady=5)

        # Game widgets
        self.canvas = tk.Canvas(self.game_frame, width=600, height=700, bg="white", highlightthickness=0)
        self.canvas.pack(fill=tk.BOTH, expand=True)
        
        # Bind key events to the main window
        self.bind("<Key>", self.on_key)
        self.focus_set()

        self.reset_game()

    def reset_game(self):
        self.ANSWER = random.choice(words)
        self.guesses = []
        self.current_guess = ""
        self.result = ""
        self.key_status = {}
        self.start_time = time.time()
        self.elapsed_time = 0
        self.tries_used = 0
        
        # Stop any existing timer
        if self.timer_job:
            self.after_cancel(self.timer_job)
        
        # Start new timer
        self.update_timer()
        self.draw_grid()
        self.draw_leaderboard()
        self.focus_set()

    def draw_grid(self):
        self.canvas.delete("all")
        
        # Draw guess grid
        for row in range(MAX_GUESSES):
            for col in range(WORD_LENGTH):
                x1 = 130 + col * 70
                y1 = 30 + row * 70
                x2 = x1 + 60
                y2 = y1 + 60
                color = EMPTY_COLOR
                letter = ""
                
                if row < len(self.guesses):
                    letter = self.guesses[row][col][0]
                    color = self.guesses[row][col][1]
                elif row == len(self.guesses) and col < len(self.current_guess):
                    letter = self.current_guess[col]
                
                self.canvas.create_rectangle(x1, y1, x2, y2, fill=color, outline="#888", width=2)
                self.canvas.create_text((x1 + x2) // 2, (y1 + y2) // 2, text=letter, font=("Helvetica", 24, "bold"), fill=TEXT_COLOR if color != EMPTY_COLOR else "#222")
        
        # Draw result message
        if self.result:
            self.canvas.create_text(300, 480, text=self.result, font=("Helvetica", 16, "bold"), fill="#222")
            self.canvas.create_text(300, 500, text="Press Enter to play again", font=("Helvetica", 12), fill="#666")
        
        # Draw statistics
        stats_text = f"Games: {self.stats['games']}  Wins: {self.stats['wins']}  Streak: {self.stats['current_streak']}  Max Streak: {self.stats['max_streak']}"
        self.canvas.create_text(300, 520, text=stats_text, font=("Helvetica", 12), fill="#333")
        
        # Draw timer
        if self.result:
            elapsed = int(self.elapsed_time)
        else:
            elapsed = int(time.time() - self.start_time)
        timer_text = f"Time: {format_time(elapsed)}"
        self.canvas.create_text(300, 550, text=timer_text, font=("Helvetica", 12), fill="#333")
        
        # Draw virtual keyboard
        self.draw_keyboard()

    def draw_keyboard(self):
        y0 = 570
        for row_idx, row in enumerate(KEYBOARD_ROWS):
            x0 = 120 + row_idx * 20
            for col_idx, key in enumerate(row):
                x = x0 + col_idx * 38
                y = y0 + row_idx * 42
                status = self.key_status.get(key, "")
                
                if status == "correct":
                    color = CORRECT_COLOR
                elif status == "misplaced":
                    color = MISPLACED_COLOR
                elif status == "wrong":
                    color = WRONG_COLOR
                else:
                    color = EMPTY_COLOR
                
                self.canvas.create_rectangle(x, y, x+36, y+40, fill=color, outline="#888", width=2)
                self.canvas.create_text(x+18, y+20, text=key, font=("Helvetica", 12, "bold"), fill=TEXT_COLOR if color != EMPTY_COLOR else "#222")

    def draw_leaderboard(self):
        self.leaderboard_canvas.delete("all")
        
        try:
            leaderboard = load_leaderboard()
            
            # Table headers
            self.leaderboard_canvas.create_text(35, 20, text="Tries", font=("Helvetica", 12, "bold"), anchor="w")
            self.leaderboard_canvas.create_text(80, 20, text="Time", font=("Helvetica", 12, "bold"), anchor="w")
            self.leaderboard_canvas.create_text(175, 20, text="Word", font=("Helvetica", 12, "bold"), anchor="w")
            
            # Table entries with safe key access
            y = 45
            for entry in leaderboard[:15]:  # Show top 15
                if not isinstance(entry, dict):
                    continue
                
                # Use .get() with default values to prevent KeyError
                tries_val = entry.get('tries', 0)
                tries = str(tries_val) if tries_val > 0 else "X"
                time_taken = entry.get('time_taken', 0)
                time_str = format_time(time_taken)
                word = entry.get('word', '-----')
                
                self.leaderboard_canvas.create_text(35, y, text=tries, font=("Helvetica", 11), anchor="w")
                self.leaderboard_canvas.create_text(80, y, text=time_str, font=("Helvetica", 11), anchor="w")
                self.leaderboard_canvas.create_text(175, y, text=word, font=("Helvetica", 11), anchor="w")
                y += 25
                
        except Exception as e:
            print(f"Warning: Could not draw leaderboard: {e}")
            self.leaderboard_canvas.create_text(140, 100, text="Leaderboard Error", font=("Helvetica", 12), anchor="center")

    def on_key(self, event):
        # If game is over, only allow Enter to restart
        if len(self.guesses) >= MAX_GUESSES or self.result:
            if event.keysym == "Return":
                self.reset_game()
            return
        
        if event.keysym == "Return":
            if len(self.current_guess) == WORD_LENGTH and self.current_guess in words:
                colored = self.color_guess(self.current_guess)
                self.guesses.append(colored)
                self.tries_used += 1
                
                if self.current_guess == self.ANSWER:
                    self.result = "You win! The word was " + self.ANSWER
                    self.stats["games"] += 1
                    self.stats["wins"] += 1
                    self.stats["current_streak"] += 1
                    self.stats["max_streak"] = max(self.stats["max_streak"], self.stats["current_streak"])
                    self.elapsed_time = int(time.time() - self.start_time)
                    save_stats(self.stats)
                    play_sound(correct_sound)
                    add_leaderboard_entry(self.tries_used, self.elapsed_time, self.ANSWER)
                    self.stop_timer()
                    self.draw_leaderboard()
                    
                elif len(self.guesses) == MAX_GUESSES:
                    self.result = "Game over! The word was " + self.ANSWER
                    self.stats["games"] += 1
                    self.stats["losses"] += 1
                    self.stats["current_streak"] = 0
                    self.elapsed_time = int(time.time() - self.start_time)
                    save_stats(self.stats)
                    play_sound(incorrect_sound)
                    add_leaderboard_entry(0, self.elapsed_time, self.ANSWER)
                    self.stop_timer()
                    self.draw_leaderboard()
                else:
                    play_sound(incorrect_sound)
                
                self.current_guess = ""
                self.draw_grid()
                
            else:
                self.result = "Invalid word!"
                play_sound(incorrect_sound)
                self.draw_grid()
                self.after(1000, self.clear_result)
                
        elif event.keysym == "BackSpace":
            self.current_guess = self.current_guess[:-1]
            self.draw_grid()
            
        elif event.char.isalpha() and len(self.current_guess) < WORD_LENGTH:
            self.current_guess += event.char.upper()
            self.draw_grid()

    def clear_result(self):
        if not (len(self.guesses) >= MAX_GUESSES or "win" in self.result.lower() or "over" in self.result.lower()):
            self.result = ""
            self.draw_grid()

    def color_guess(self, guess):
        answer_chars = list(self.ANSWER)
        guess_chars = list(guess)
        colored = [("", EMPTY_COLOR)] * WORD_LENGTH
        used = [False] * WORD_LENGTH

        # First pass: correct positions
        for i in range(WORD_LENGTH):
            if guess_chars[i] == answer_chars[i]:
                colored[i] = (guess_chars[i], CORRECT_COLOR)
                used[i] = True
            else:
                colored[i] = (guess_chars[i], WRONG_COLOR)

        # Second pass: misplaced letters
        for i in range(WORD_LENGTH):
            if colored[i][1] == CORRECT_COLOR:
                continue
            for j in range(WORD_LENGTH):
                if not used[j] and guess_chars[i] == answer_chars[j]:
                    colored[i] = (guess_chars[i], MISPLACED_COLOR)
                    used[j] = True
                    break

        # Update key_status for virtual keyboard
        for i, (letter, color) in enumerate(colored):
            if color == CORRECT_COLOR:
                self.key_status[letter] = "correct"
            elif color == MISPLACED_COLOR:
                if self.key_status.get(letter) != "correct":
                    self.key_status[letter] = "misplaced"
            elif color == WRONG_COLOR:
                if self.key_status.get(letter) not in ("correct", "misplaced"):
                    self.key_status[letter] = "wrong"
        
        return colored

    def update_timer(self):
        if not self.result:
            self.draw_grid()
            self.timer_job = self.after(1000, self.update_timer)
        else:
            self.stop_timer()

    def stop_timer(self):
        if self.timer_job:
            self.after_cancel(self.timer_job)
            self.timer_job = None

    def toggle_fullscreen(self, event=None):
        self.fullscreen = not self.fullscreen
        self.attributes("-fullscreen", self.fullscreen)
        if not self.fullscreen:
            self.geometry("900x700")
        self.draw_grid()
        self.draw_leaderboard()

    def exit_fullscreen(self, event=None):
        self.fullscreen = False
        self.attributes("-fullscreen", False)
        self.geometry("900x700")
        self.draw_grid()
        self.draw_leaderboard()

if __name__ == "__main__":
    app = WordleApp()
    app.mainloop()
