// Game rules and record keeping. Nothing in here touches the page, so it can be tested on its own.

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;

// Marks each letter "correct", "present" or "absent". A repeated letter is only
// marked as many times as it appears in the answer.
export function score(guess, answer) {
  const marks = Array(WORD_LENGTH).fill("absent");
  const left = {};
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === answer[i]) marks[i] = "correct";
    else left[answer[i]] = (left[answer[i]] || 0) + 1;
  }
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (marks[i] === "absent" && left[guess[i]] > 0) {
      marks[i] = "present";
      left[guess[i]]--;
    }
  }
  return marks;
}

// The best mark seen so far for each letter, used to colour the keyboard.
export function keyMarks(guesses, answer) {
  const rank = { absent: 0, present: 1, correct: 2 };
  const keys = {};
  for (const guess of guesses) {
    score(guess, answer).forEach((mark, i) => {
      const letter = guess[i];
      if (!(letter in keys) || rank[mark] > rank[keys[letter]]) keys[letter] = mark;
    });
  }
  return keys;
}

const ORDINALS = ["1st", "2nd", "3rd", "4th", "5th"];

// Hard mode: every hint shown so far has to be used. Returns what is wrong, or "".
export function hardModeProblem(guess, guesses, answer) {
  for (const earlier of guesses) {
    const marks = score(earlier, answer);
    for (let i = 0; i < WORD_LENGTH; i++) {
      if (marks[i] === "correct" && guess[i] !== earlier[i]) {
        return `${ORDINALS[i]} letter must be ${earlier[i].toUpperCase()}`;
      }
    }
    const needed = {};
    marks.forEach((mark, i) => {
      if (mark !== "absent") needed[earlier[i]] = (needed[earlier[i]] || 0) + 1;
    });
    for (const [letter, count] of Object.entries(needed)) {
      const has = [...guess].filter((l) => l === letter).length;
      if (has < count) {
        return `Guess must use ${letter.toUpperCase()}${count > 1 ? ` ${count} times` : ""}`;
      }
    }
  }
  return "";
}

// Returns the message to show if a guess can't be played, or "" if it can.
export function guessProblem(guess, game, words) {
  if (guess.length < WORD_LENGTH) return "Not enough letters";
  if (!words.has(guess)) return "Not in the word list";
  if (game.guesses.includes(guess)) return "Already tried";
  return game.hard ? hardModeProblem(guess, game.guesses, game.answer) : "";
}

export function gameStatus(game) {
  if (game.guesses.includes(game.answer)) return "won";
  return game.guesses.length >= MAX_GUESSES ? "lost" : "playing";
}

// Picks an answer that hasn't come up recently.
export function pickAnswer(answers, recent = [], random = Math.random) {
  const fresh = answers.filter((word) => !recent.includes(word));
  const pool = fresh.length ? fresh : answers;
  return pool[Math.floor(random() * pool.length)];
}

// Days are counted from the first daily word, which was number 1 on 29 December 2026.
export function dayNumber(date) {
  return (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(2026, 11, 28)) / 86400000;
}

// Everyone gets the same word on the same day, and none repeats until all have been used.
// 487 shares no factor with the 1,230 answers. Changing the answer list changes every daily word.
export function dailyAnswer(day, answers) {
  const n = answers.length;
  return answers[(((day * 487) % n) + n) % n];
}

// Hides a word from a glance at a challenge link. It is not meant to stop someone determined.
export function challengeCode(word) {
  const number = [...word].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 97, 0);
  return ((number * 7654321 + 1234567) % 26 ** WORD_LENGTH).toString(36);
}

export const challengeWord = (code, words) => [...words].find((word) => challengeCode(word) === code);

// How many words were still possible after each guess.
export function wordsLeft(game, words) {
  let left = [...words];
  return game.guesses.map((guess) => {
    const seen = score(guess, game.answer).join();
    left = left.filter((word) => score(guess, word).join() === seen);
    return left.length;
  });
}

// What was special about a win, or "".
export function winNote(before, after) {
  if (after.wins === 1) return "Your first win";
  if (before.solves.length && after.solves[0] !== before.solves[0]) return "Your best solve yet";
  if (after.streak < 3) return "";
  return after.bestStreak > before.bestStreak ? `New best streak: ${after.streak} wins` : `${after.streak} wins in a row`;
}

// Another tab saved the game. Take its records, settings and other games, so this tab can't save old ones
// over them. This tab keeps its own board unless the other one got further with the same word, or has a newer daily word.
export function catchUp(mine, saved) {
  const { mode, answer, day, guesses } = mine.game;
  const theirs = saved.game?.mode === mode ? saved.game : saved.parked[mode];
  const further = theirs?.day > day || (theirs?.answer === answer && theirs.day === day && theirs.guesses.length > guesses.length); // or a newer daily word
  const parked = { ...saved.parked };
  delete parked[mode];
  if (saved.game && saved.game.mode !== mode) parked[saved.game.mode] = saved.game;
  const records = saved.records.games >= mine.records.games ? saved.records : mine.records;
  return { ...saved, records, parked, game: further ? theirs : mine.game };
}

export const emptyRecords = () => ({
  games: 0, wins: 0, streak: 0, bestStreak: 0, tries: [0, 0, 0, 0, 0, 0], solves: [],
});

export function rankSolves(solves) {
  return [...solves].sort((a, b) => a.tries - b.tries || a.seconds - b.seconds);
}

const SOLVES_KEPT = 50;

export function recordGame(records, { won, tries, seconds, word, date }) {
  const next = { ...records, tries: [...records.tries], games: records.games + 1 };
  if (!won) return { ...next, streak: 0 };
  next.wins++;
  next.streak++;
  next.bestStreak = Math.max(next.bestStreak, next.streak);
  next.tries[tries - 1]++;
  next.solves = rankSolves([...records.solves, { word, tries, seconds, date }]).slice(0, SOLVES_KEPT);
  return next;
}

// Reads the two files the first desktop version saved.
export function importOldRecords(stats, leaderboard) {
  const records = emptyRecords();
  if (stats && typeof stats === "object") {
    records.games = stats.games || 0;
    records.wins = stats.wins || 0;
    records.streak = stats.current_streak || 0;
    records.bestStreak = stats.max_streak || 0;
  }
  const solves = (Array.isArray(leaderboard) ? leaderboard : [])
    .filter((e) => e && e.tries >= 1 && e.tries <= MAX_GUESSES && typeof e.word === "string")
    .map((e) => ({
      word: e.word.toLowerCase(), tries: e.tries, seconds: e.time_taken || 0, date: (e.datestamp || "").slice(0, 10),
    }));
  for (const solve of solves) records.tries[solve.tries - 1]++;
  records.solves = rankSolves(solves).slice(0, SOLVES_KEPT);
  return records;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const pad = (n) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

const SQUARES = { correct: "\u{1F7E9}", present: "\u{1F7E8}", absent: "\u2B1C" };
const CONTRAST_SQUARES = { ...SQUARES, correct: "\u{1F7E7}", present: "\u{1F7E6}" };

// The copyable result. It shows the pattern but never the word.
export function shareText(game, seconds, title, contrast) {
  const squares = contrast ? CONTRAST_SQUARES : SQUARES;
  const won = gameStatus(game) === "won";
  const tries = `${won ? game.guesses.length : "X"}/${MAX_GUESSES}${game.hard ? "*" : ""}`;
  const rows = game.guesses.map((g) => score(g, game.answer).map((mark) => squares[mark]).join(""));
  return [`${title} ${tries}${won ? ` in ${formatTime(seconds)}` : ""}`, "", ...rows].join("\n");
}
