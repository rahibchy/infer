import test from "node:test";
import assert from "node:assert/strict";
import * as r from "../web/rules.js";
import { ANSWERS, GUESSES } from "../web/words.js";

const marks = (guess, answer) => r.score(guess, answer).map((m) => m[0]).join("");
const game = (answer, guesses = [], hard = false) => ({ answer, guesses, hard });

test("marks letters", () => {
  assert.equal(marks("crane", "crane"), "ccccc");
  assert.equal(marks("slate", "crane"), "aacac");
  assert.equal(marks("trace", "crane"), "accpc");
});

test("repeated letters are only marked as often as they occur", () => {
  assert.equal(marks("eerie", "crane"), "aapac");
  assert.equal(marks("speed", "abide"), "aapap");
  assert.equal(marks("allow", "llama"), "pcpaa");
  assert.equal(marks("geese", "eject"), "apcaa");
});

test("keyboard keeps the best mark for a letter", () => {
  const keys = r.keyMarks(["eerie", "slate"], "crane");
  assert.equal(keys.e, "correct");
  assert.equal(keys.a, "correct");
  assert.equal(keys.s, "absent");
  assert.equal(r.keyMarks(["trace", "crane"], "crane").c, "correct");
  assert.equal(r.keyMarks(["crane", "trace"], "crane").c, "correct");
});

test("hard mode makes you use every hint", () => {
  assert.equal(r.hardModeProblem("stone", ["slate"], "crane"), "3rd letter must be A");
  assert.equal(r.hardModeProblem("grape", ["trace"], "crane"), "Guess must use C");
  assert.equal(r.hardModeProblem("crane", ["trace", "slate"], "crane"), "");
  assert.equal(r.hardModeProblem("solid", ["allow"], "llama"), "2nd letter must be L");
  assert.equal(r.hardModeProblem("plaza", ["allow"], "llama"), "Guess must use L 2 times");
});

test("unplayable guesses are explained and leave the game alone", () => {
  const g = game("crane", ["slate"]);
  assert.equal(r.guessProblem("cran", g, GUESSES), "Not enough letters");
  assert.equal(r.guessProblem("zzzzz", g, GUESSES), "Not in the word list");
  assert.equal(r.guessProblem("slate", g, GUESSES), "Already tried");
  assert.equal(r.guessProblem("stone", g, GUESSES), "");
  assert.equal(r.guessProblem("stone", { ...g, hard: true }, GUESSES), "3rd letter must be A");
  assert.deepEqual(g.guesses, ["slate"]);
});

test("a game is won, lost or still going", () => {
  const six = ["slate", "stone", "grape", "brown", "money", "light"];
  assert.equal(r.gameStatus(game("crane", ["slate"])), "playing");
  assert.equal(r.gameStatus(game("crane", ["slate", "crane"])), "won");
  assert.equal(r.gameStatus(game("crane", six)), "lost");
  assert.equal(r.gameStatus(game("light", six)), "won");
});

test("recent answers aren't repeated", () => {
  assert.equal(r.pickAnswer(["a", "b", "c"], ["a", "b"], () => 0.99), "c");
  assert.ok(r.pickAnswer(["a"], ["a"]));
});

test("records count wins, losses and streaks", () => {
  let s = r.emptyRecords();
  const win = (tries, seconds) => ({ won: true, tries, seconds, word: "crane", date: "2026-12-28" });
  s = r.recordGame(s, win(4, 50));
  s = r.recordGame(s, win(3, 90));
  s = r.recordGame(s, win(4, 20));
  s = r.recordGame(s, { won: false });
  assert.deepEqual([s.games, s.wins, s.streak, s.bestStreak], [4, 3, 0, 3]);
  assert.deepEqual(s.tries, [0, 0, 1, 2, 0, 0]);
  assert.deepEqual(s.solves.map((x) => [x.tries, x.seconds]), [[3, 90], [4, 20], [4, 50]]);
});

test("records from the first desktop version carry over, without the losses in the solves", () => {
  const s = r.importOldRecords(
    { games: 5, wins: 2, losses: 3, current_streak: 0, max_streak: 2 },
    [{ tries: 4, time_taken: 28, word: "SHRED", datestamp: "2026-12-28 18:18:19" },
     { tries: 0, time_taken: 44, word: "WAFTS" }, { tries: 4, time_taken: 9, word: "BATHE" }, null],
  );
  assert.deepEqual([s.games, s.wins, s.bestStreak], [5, 2, 2]);
  assert.deepEqual(s.solves.map((x) => x.word), ["bathe", "shred"]);
  assert.deepEqual(s.tries, [0, 0, 0, 2, 0, 0]);
  assert.deepEqual(r.importOldRecords(null, "broken"), r.emptyRecords());
});

test("times", () => {
  assert.equal(r.formatTime(0), "0:00");
  assert.equal(r.formatTime(83.9), "1:23");
  assert.equal(r.formatTime(3725), "1:02:05");
});

test("copied result shows the pattern but not the word", () => {
  const text = r.shareText(game("crane", ["trace", "crane"], true), 83, "Infer");
  assert.equal(text, "Infer 2/6* in 1:23\n\n⬜🟩🟩🟨🟩\n🟩🟩🟩🟩🟩");
  assert.ok(r.shareText(game("crane", ["trace"]), 1, "W", true).endsWith("⬜🟧🟧🟦🟧"));
  const lost = r.shareText(game("crane", ["slate", "stone", "grape", "brown", "money", "light"]), 83, "W");
  assert.ok(lost.startsWith("W X/6\n"));
});

test("everyone gets the same daily word, and none repeats", () => {
  assert.equal(r.dayNumber(new Date(2026, 11, 29, 0, 1)), 1);
  assert.equal(r.dayNumber(new Date(2026, 11, 29, 23, 59)), 1);
  assert.equal(r.dayNumber(new Date(2027, 0, 1)), 4);
  const words = ANSWERS.map((_, i) => r.dailyAnswer(i + 1, ANSWERS));
  assert.equal(new Set(words).size, ANSWERS.length);
  assert.ok(r.dailyAnswer(-5, ANSWERS)); // a device with the wrong date still gets a word
});

test("challenge links lead back to the word and don't show it", () => {
  const codes = new Set([...GUESSES].map(r.challengeCode));
  assert.equal(codes.size, GUESSES.size);
  assert.equal(r.challengeWord(r.challengeCode("crane"), GUESSES), "crane");
  assert.ok(!r.challengeCode("crane").includes("crane"));
  assert.equal(r.challengeWord("nonsense", GUESSES), undefined);
});

test("counts the words still possible after each guess", () => {
  const words = ["crane", "crate", "grape", "slate", "money"];
  assert.deepEqual(r.wordsLeft(game("crane", ["slate", "crate", "crane"]), words), [2, 1, 1]);
});

test("says what was special about a win", () => {
  const win = (records, tries, seconds) => r.recordGame(records, { won: true, tries, seconds, word: "crane", date: "" });
  const one = win(r.emptyRecords(), 4, 50);
  const two = win(one, 5, 50);
  const three = win(two, 5, 60);
  assert.equal(r.winNote(r.emptyRecords(), one), "Your first win");
  assert.equal(r.winNote(one, two), "");
  assert.equal(r.winNote(two, three), "New best streak: 3 wins");
  assert.equal(r.winNote(two, win(two, 3, 90)), "Your best solve yet");
  assert.equal(r.winNote({ ...two, bestStreak: 9 }, win({ ...two, bestStreak: 9 }, 5, 90)), "3 wins in a row");
});

test("word lists are clean", () => {
  assert.equal(ANSWERS.length, 1230); // the README gives both numbers
  assert.equal(GUESSES.size, 5677);
  assert.equal(new Set(ANSWERS).size, ANSWERS.length);
  for (const word of GUESSES) assert.match(word, /^[a-z]{5}$/);
  for (const word of ["aargh", "zowie", "wafts", "ville", "jowls"]) assert.ok(!ANSWERS.includes(word));
  for (const word of ["gipsy", "gypsy", "idiot", "moron", "bitch", "whore"]) assert.ok(!GUESSES.has(word));
});

test("an older tab takes on what another tab saved, so it can't save over it", () => {
  const state = (guesses, games, more = {}) => ({
    game: { mode: "daily", day: 3, answer: "crane", guesses },
    parked: {}, records: { ...r.emptyRecords(), games, wins: games }, ...more,
  });
  const stale = state(["slate"], 4);
  const after = r.catchUp(stale, state(["slate", "crane"], 5));
  assert.equal(after.records.games, 5);
  assert.deepEqual(after.game.guesses, ["slate", "crane"]); // finished elsewhere, so it can't be played and counted again

  const free = { mode: "free", answer: "stone", guesses: ["solid"] };
  const other = r.catchUp(stale, state(["crane"], 5, { game: free, parked: { daily: stale.game } }));
  assert.equal(other.game, stale.game); // this tab stays on its own board
  assert.equal(other.parked.free, free); // and keeps the other tab's
  assert.equal(r.catchUp(stale, state([], 0)).records.games, 4); // never goes backwards

  const today = { mode: "daily", day: 4, answer: "stone", guesses: ["stone"] };
  assert.equal(r.catchUp(stale, state([], 5, { game: today })).game, today); // yesterday's board gives way to today's
});
