import * as rules from "./rules.js";
import { ANSWERS, GUESSES } from "./words.js";
import { store, KEY } from "./store.js";
import { sound } from "./sound.js";

const $ = (id) => document.getElementById(id);
const el = (tag, className = "", text = "") => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== "") node.textContent = text;
  return node;
};

const MARK_WORDS = { correct: "right spot", present: "wrong spot", absent: "not in the word" };
const RECENT_ANSWERS = 200;
const MODES = { daily: "Daily", free: "Unlimited", challenge: "Friend" };
const PUBLIC_PAGE = "https://rahibchy.github.io/infer/"; // where links made in the Windows and Android apps lead

let state;
let typed = "";
let revealing = false;
let rows = [];
let keys = {};
let round = 0; // goes up with every new game, so old animations know to stop

const status = () => rules.gameStatus(state.game);
const today = () => rules.dayNumber(new Date());
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
// Does nothing on computers and iPhones, which can't vibrate from a web page.
const buzz = (pattern) => state.settings.vibrate && navigator.vibrate?.(pattern);
// A friend can pick any accepted word. The game itself only picks everyday ones.
const pool = (game) => (game.mode === "challenge" ? [...GUESSES] : ANSWERS);
const countWords = (n) => `${n.toLocaleString("en")} ${n === 1 ? "word" : "words"}`;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// Runs an animation and waits for it. The timeout covers windows that are hidden
// or minimised, where animations stop but the game still has to carry on.
function animate(node, frames, options) {
  if (calm()) return Promise.resolve();
  const total = (options.duration || 0) + (options.delay || 0);
  return Promise.race([
    node.animate(frames, { easing: "ease-out", ...options }).finished.catch(() => {}),
    wait(total + 120),
  ]);
}

// ---------- Board ----------

function buildBoard() {
  $("board").replaceChildren();
  rows = Array.from({ length: rules.MAX_GUESSES }, () => {
    const row = el("div", "row");
    const slots = Array.from({ length: rules.WORD_LENGTH }, () => row.appendChild(el("div", "slot")));
    $("board").append(row);
    return slots;
  });
}

function placeTile(slot, letter, mark = "") {
  const tile = el("div", `tile ${mark}`.trim(), letter);
  if (mark) tile.setAttribute("aria-label", `${letter}, ${MARK_WORDS[mark]}`);
  tile.setAttribute("role", "img");
  slot.replaceChildren(tile);
  return tile;
}

function drawBoard() {
  buildBoard();
  showReady();
  state.game.guesses.forEach((guess, r) => {
    rules.score(guess, state.game.answer).forEach((mark, i) => placeTile(rows[r][i], guess[i], mark));
  });
  colourKeys();
}

async function reveal(slots, guess, marks) {
  const thisRound = round;
  await Promise.all(marks.map(async (mark, i) => {
    const tile = slots[i].firstChild;
    const flat = "perspective(500px) rotateX(0deg)";
    const edge = "perspective(500px) rotateX(-90deg)";
    await animate(tile, [{ transform: flat }, { transform: edge }], { duration: 150, delay: i * 140, easing: "ease-in", fill: "forwards" });
    if (thisRound !== round) return;
    const turned = placeTile(slots[i], guess[i], mark);
    sound.flip(mark);
    if (mark !== "absent") buzz(mark === "correct" ? 25 : 12);
    await animate(turned, [{ transform: edge }, { transform: flat }], { duration: 190 });
  }));
}

function shake(slots) {
  for (const slot of slots) {
    animate(slot, [0, -7, 7, -5, 5, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 380 });
  }
}

function celebrate(slots, tries) {
  slots.forEach((slot, i) => {
    animate(slot.firstChild, [
      { transform: "translateY(0)" },
      { transform: "translateY(-42%)", offset: .4 },
      { transform: "translateY(0)", offset: .75 },
      { transform: "translateY(-8%)", offset: .87 },
      { transform: "translateY(0)" },
    ], { duration: 620, delay: i * 80 });
  });
  if (calm()) return;
  const colours = ["--correct", "--present", "--correct-edge"];
  slots.forEach((slot, i) => {
    const box = slot.getBoundingClientRect();
    for (let n = 0; n < (7 - tries) * 3; n++) {
      const bit = el("span", "bit");
      const size = 6 + Math.random() * 8;
      const x = (Math.random() - .5) * 220;
      const up = 90 + Math.random() * 170;
      const turn = (Math.random() - .5) * 700;
      bit.style.cssText = `left:${box.left + box.width / 2}px;top:${box.top}px;width:${size}px;height:${size}px;background:var(${colours[n % 3]});opacity:0`;
      document.body.append(bit);
      animate(bit, [
        { transform: "translate(0, 0)", opacity: 1, easing: "cubic-bezier(.1, .7, .4, 1)" },
        { transform: `translate(${x * .7}px, ${-up}px) rotate(${turn / 2}deg)`, opacity: 1, offset: .4, easing: "cubic-bezier(.6, 0, .9, .6)" },
        { transform: `translate(${x}px, ${innerHeight - box.top}px) rotate(${turn}deg)`, opacity: 1 },
      ], { duration: 1300 + Math.random() * 500, delay: 120 + i * 80 }).then(() => bit.remove());
    }
  });
}

let toastTimer;
function toast(text) {
  const row = rows[Math.min(state.game.guesses.length, rows.length - 1)][0];
  $("toast").style.top = `${row.offsetTop + row.offsetHeight * 1.3}px`;
  $("toast").textContent = text;
  $("live").textContent = text;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 1700);
}

function showHint(event) {
  if (event.detail) event.currentTarget.blur(); // after a click, Enter should play the word, not ask again
  if (revealing) return; // the count would give away tiles that are still turning
  const { game } = state;
  toast(`${countWords(rules.wordsLeft(game, pool(game)).at(-1) ?? pool(game).length)} still possible`);
}

// ---------- Keyboard ----------

function buildKeyboard() {
  for (const line of ["qwertyuiop", "asdfghjkl", "<zxcvbnm>"]) {
    const row = el("div", "keys");
    for (const char of line) {
      const name = { ">": "Enter", "<": "Backspace" }[char] || char;
      const key = el("button", char === name ? "key" : "key wide");
      const cap = key.appendChild(el("span", "cap", name === "Backspace" ? "" : name));
      if (name === "Backspace") {
        cap.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h12v14H9l-6-7zM12.5 9.5l5 5M17.5 9.5l-5 5"/></svg>';
        key.setAttribute("aria-label", "Delete letter");
      }
      key.type = "button";
      key.tabIndex = -1; // typing already works, so Tab goes straight to the menus
      key.addEventListener("pointerdown", (event) => {
        if (event.button) return;
        event.preventDefault();
        buzz(12);
        press(name);
      });
      key.addEventListener("click", (event) => {
        if (event.detail === 0) press(name); // screen readers send a click with no pointer
      });
      keys[name] = key;
      row.append(key);
    }
    $("keyboard").append(row);
  }
}

// Enter stands out once there is a full word to play, or a new game to start.
function showReady() {
  const over = status() !== "playing" && !revealing;
  keys.Enter.classList.toggle("ready", over || typed.length === rules.WORD_LENGTH);
  $("hint").disabled = over;
  keys.Enter.firstChild.textContent = over ? "New game" : "Enter";
}

function colourKeys() {
  const marks = rules.keyMarks(state.game.guesses, state.game.answer);
  for (const [name, key] of Object.entries(keys)) {
    if (name.length > 1) continue;
    key.classList.remove("correct", "present", "absent");
    if (marks[name]) key.classList.add(marks[name]);
    key.setAttribute("aria-label", marks[name] ? `${name}, ${MARK_WORDS[marks[name]]}` : name);
  }
}

function onKeyDown(event) {
  if (event.ctrlKey || event.altKey || event.metaKey || document.querySelector("dialog[open]")) return;
  if (event.key === "Enter") {
    if (event.repeat || document.activeElement?.closest("header")) return;
    event.preventDefault();
  }
  const name = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (!keys[name]) return;
  keys[name].classList.add("down");
  setTimeout(() => keys[name].classList.remove("down"), 110);
  press(name);
}

// ---------- Playing ----------

function press(name) {
  if (status() !== "playing") {
    if (name === "Enter" && !revealing) playMode("free");
    return;
  }
  if (name === "Enter") return void submit();
  const slots = rows[state.game.guesses.length];
  if (name === "Backspace") {
    if (!typed) return;
    typed = typed.slice(0, -1);
    slots[typed.length].replaceChildren();
    sound.tap();
  } else if (typed.length < rules.WORD_LENGTH) {
    const tile = placeTile(slots[typed.length], name);
    typed += name;
    clock.start();
    sound.tap();
    animate(tile, [{ transform: "scale(.7)" }, { transform: "scale(1.07)", offset: .6 }, { transform: "scale(1)" }], { duration: 130 });
  }
  showReady();
}

async function submit() {
  if (revealing) return;
  const { game } = state;
  const guess = typed;
  const slots = rows[game.guesses.length];
  const problem = rules.guessProblem(guess, game, GUESSES);
  if (problem) {
    toast(problem);
    sound.no();
    buzz([35, 50, 35]);
    shake(slots);
    return;
  }

  // The guess counts, and is saved, before anything moves. Closing the game
  // halfway through a reveal can't lose it or undo it.
  const thisRound = round;
  typed = "";
  showReady();
  game.guesses.push(guess);
  const result = status();
  const tries = game.guesses.length;
  if (result !== "playing") clock.stop();
  // A friend can pick any word, so challenges don't touch the player's own records.
  if (result !== "playing" && game.mode !== "challenge") {
    const before = state.records;
    state.records = rules.recordGame(before, {
      won: result === "won", tries, seconds: Math.floor(game.seconds), word: game.answer,
      date: new Date().toLocaleDateString("en-CA"),
    });
    if (result === "won") game.note = rules.winNote(before, state.records);
  }
  store.save(state);

  revealing = true;
  const marks = rules.score(guess, game.answer);
  await reveal(slots, guess, marks);
  if (thisRound !== round) return;
  revealing = false;
  showReady();
  colourKeys();
  $("live").textContent = marks.map((mark, i) => `${guess[i]} ${MARK_WORDS[mark]}`).join(", ");
  if (result === "playing") return;

  if (result === "won") {
    sound.win();
    buzz([30, 60, 30, 60, 90]);
    celebrate(slots, tries);
  } else {
    sound.lose();
    buzz(160);
  }
  await wait(result === "won" ? 1500 : 700);
  if (thisRound === round) openStats();
}

// Puts a game on the board and keeps the current one for later.
function show(game) {
  clock.stop();
  round++;
  revealing = false;
  typed = "";
  if (state.game) state.parked[state.game.mode] = state.game;
  delete state.parked[game.mode];
  state.game = game;
  if (!game.guesses.length) game.hard = state.settings.hard;
  store.save(state);
  $("mode").textContent = MODES[game.mode];
  clock.show();
  drawBoard();
}

const fresh = (mode, answer) => ({ mode, answer, guesses: [], seconds: 0 });
const savedGame = (mode) => (state.game?.mode === mode ? state.game : state.parked[mode]);
const inPlay = (game) => Boolean(game) && rules.gameStatus(game) === "playing";

// The saved game in this mode if it can still be opened: today's daily word, or anything unfinished.
function openGame(mode) {
  const game = savedGame(mode);
  return (mode === "daily" ? game?.day === today() : inPlay(game)) ? game : null;
}

function playMode(mode) {
  const saved = openGame(mode);
  if (saved) return show(saved);
  if (mode === "daily") return show({ ...fresh(mode, rules.dailyAnswer(today(), ANSWERS)), day: today() });
  const answer = rules.pickAnswer(ANSWERS, state.recent);
  state.recent = [...state.recent, answer].slice(-RECENT_ANSWERS);
  show(fresh("free", answer));
}

// Opens the word in a challenge link. The same link again carries on where it was left, but only one friend
// game is kept, so opening a different link drops an unfinished one.
function openChallengeLink() {
  const word = rules.challengeWord(new URLSearchParams(location.hash.slice(1)).get("c"), GUESSES);
  if (!word) return false;
  history.replaceState(null, "", location.pathname + location.search);
  const saved = savedGame("challenge");
  show(saved?.answer === word ? saved : fresh("challenge", word));
  toast("A friend picked this word");
  return true;
}

// Runs when another tab saves. Nothing is saved from here, or the two tabs would keep answering each other.
async function onOtherTab(event) {
  if (event.key !== KEY || !event.newValue) return;
  const next = rules.catchUp(state, await store.load());
  const moved = next.game !== state.game;
  if (moved) { clock.stop(); round++; revealing = false; typed = ""; }
  state = next;
  sound.on = state.settings.sound;
  applyTheme();
  if (moved) { clock.show(); drawBoard(); }
}

// The clock starts with the first letter and pauses while the game is hidden.
const clock = {
  timer: 0,
  last: 0,
  show() { $("timer").textContent = rules.formatTime(state.game.seconds); },
  start() {
    if (this.timer || status() !== "playing") return;
    this.last = performance.now();
    this.timer = setInterval(() => this.tick(), 250);
  },
  tick() {
    const now = performance.now();
    state.game.seconds += (now - this.last) / 1000;
    this.last = now;
    this.show();
  },
  stop() {
    if (!this.timer) return;
    this.tick();
    clearInterval(this.timer);
    this.timer = 0;
  },
};

// ---------- Panels ----------

function openPanel(panel) {
  if (!document.querySelector("dialog[open]")) panel.showModal();
}

// Also called by the Android app when Back is pressed.
window.closePanel = () => {
  const open = document.querySelector("dialog[open]");
  open?.close();
  return Boolean(open);
};

function openStats() {
  const { game, records } = state;
  const result = status();
  const over = result !== "playing" && !revealing;
  $("outcome").hidden = !over;
  $("stats-title").hidden = over;
  if (over) {
    const n = game.guesses.length;
    const solved = `Solved in ${n} ${n === 1 ? "guess" : "guesses"}, ${rules.formatTime(game.seconds)}`;
    $("outcome-title").textContent = result === "won" ? game.note || solved : "Out of guesses. It was:";
    $("outcome-detail").textContent = game.note ? solved : "";
    $("again").textContent = game.mode === "free" ? "Play again" : "Play unlimited";
    const left = rules.wordsLeft(game, pool(game));
    $("left").replaceChildren(...game.guesses.map((guess, i) => {
      const item = el("li");
      const marks = rules.score(guess, game.answer);
      const note = guess === game.answer ? "Solved" : countWords(left[i]);
      item.append(...marks.map((mark, l) => el("span", `tile ${mark}`, guess[l])), el("span", "", note));
      return item;
    }));
    $("outcome-word").replaceChildren(...[...game.answer].map((l) => el("span", `tile ${result === "won" ? "correct" : ""}`, l)));
    $("copy").textContent = "Copy result";
  }

  const totals = [
    ["Played", records.games],
    ["Won", `${records.games ? Math.round((records.wins / records.games) * 100) : 0}%`],
    ["Streak", records.streak],
    ["Best streak", records.bestStreak],
  ];
  $("totals").replaceChildren(...totals.map(([name, value]) => {
    const item = el("div");
    item.append(el("dt", "", name), el("dd", "", value));
    return item;
  }));

  const most = Math.max(1, ...records.tries);
  $("tries").replaceChildren(...records.tries.map((count, i) => {
    const item = el("li", over && result === "won" && game.mode !== "challenge" && game.guesses.length === i + 1 ? "now" : "");
    const bar = el("i");
    bar.style.width = `${(count / most) * 82}%`;
    item.append(el("b", "", i + 1), bar, el("span", "", count));
    return item;
  }));

  const best = records.solves.slice(0, 5).map((solve) => {
    const item = el("li");
    item.append(el("b", "", solve.word), el("span", "", `${solve.tries} ${solve.tries === 1 ? "guess" : "guesses"}`), el("span", "", rules.formatTime(solve.seconds)));
    return item;
  });
  $("solves").replaceChildren(...(best.length ? best : [el("li", "none", "Words you solve will be listed here.")]));
  openPanel($("stats"));
  if (over) $("again").focus({ focusVisible: false });
}

function openSettings() {
  const started = state.game.guesses.length > 0 && status() === "playing";
  $("hard").checked = started ? state.game.hard : state.settings.hard;
  $("hard").disabled = started;
  $("hard-note").textContent = started ? "Can be changed when this game is over" : "Every hint must be used in your next guess";
  $("contrast").checked = state.settings.contrast;
  $("sound").checked = state.settings.sound;
  $("vibrate").checked = state.settings.vibrate;
  document.querySelector(`#theme [value=${state.settings.theme}]`).checked = true;
  openPanel($("settings"));
}

function openGames() {
  const status = { daily: "Everyone gets the same word today", free: "A new word whenever you like" };
  for (const button of $("modes").children) {
    const game = openGame(button.value);
    let text = status[button.value];
    if (game && !inPlay(game)) text = rules.gameStatus(game) === "won" ? `Solved in ${game.guesses.length}. New word tomorrow` : "Out of guesses. New word tomorrow";
    else if (game?.guesses.length) text = `In progress, ${game.guesses.length} of ${rules.MAX_GUESSES} guesses used`;
    button.lastElementChild.textContent = text || "Not started";
    button.hidden = button.value === "challenge" && !game;
  }
  $("challenge-word").value = "";
  $("challenge-note").textContent = "";
  openPanel($("games"));
}

async function copyChallenge(event) {
  event.preventDefault();
  const word = $("challenge-word").value.trim().toLowerCase();
  const note = $("challenge-note");
  if (!GUESSES.has(word)) {
    note.textContent = word.length < rules.WORD_LENGTH ? "Your word needs five letters" : "That isn't in the word list";
    return;
  }
  const page = store.kind === "browser" ? location.origin + location.pathname : PUBLIC_PAGE;
  const copied = await copyText(`${page}#c=${rules.challengeCode(word)}`, $("games"));
  note.textContent = copied ? "Link copied. Now paste it to your friend." : "Couldn't copy the link";
}

async function copyResult() {
  const { game } = state;
  const name = { daily: ` daily ${game.day}`, challenge: " challenge" }[game.mode] || "";
  const copied = await copyText(rules.shareText(game, game.seconds, document.title + name, state.settings.contrast), $("stats"));
  $("copy").textContent = copied ? "Copied" : "Couldn't copy";
  setTimeout(() => { $("copy").textContent = "Copy result"; }, 1800);
}

async function copyText(text, panel) {
  let copied = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const box = el("textarea", "sr");
    box.value = text;
    panel.append(box);
    box.select();
    copied = document.execCommand("copy");
    box.remove();
  }
  return copied;
}

const systemDark = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const { theme } = state.settings;
  const dark = theme === "dark" || (theme === "auto" && systemDark.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.dataset.contrast = state.settings.contrast ? "high" : "";
  document.querySelector("meta[name=theme-color]").content = dark ? "#17191b" : "#eceff0";
  window.AndroidApp?.setDark(dark);
}

function changeSettings(change) {
  Object.assign(state.settings, change);
  if (!state.game.guesses.length) state.game.hard = state.settings.hard;
  sound.on = state.settings.sound;
  applyTheme();
  store.save(state);
}

// ---------- Start ----------

async function start() {
  state = await store.load();
  if (state.game && !GUESSES.has(state.game.answer)) state.game = null;
  if (state.game) state.game.mode ??= "free"; // saved before there were modes
  const firstTime = !state.game;
  sound.on = state.settings.sound;
  applyTheme();
  buildKeyboard();
  if (!openChallengeLink()) {
    const mode = state.game?.mode;
    if (mode && openGame(mode) && status() === "playing") show(state.game);
    else playMode(openGame("daily") && !inPlay(openGame("daily")) ? "free" : "daily");
  }
  if (firstTime) openPanel($("help"));

  document.addEventListener("keydown", onKeyDown);
  window.addEventListener("storage", onOtherTab);
  window.addEventListener("hashchange", () => { window.closePanel(); openChallengeLink(); });
  $("hint").addEventListener("click", showHint);
  $("open-games").addEventListener("click", openGames);
  $("modes").addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (button) { $("games").close(); playMode(button.value); }
  });
  $("challenge").addEventListener("submit", copyChallenge);
  $("open-help").addEventListener("click", () => { $("settings").close(); openPanel($("help")); });
  $("start").addEventListener("click", () => $("help").close());
  $("help").addEventListener("close", () => { if (state.game.mode === "challenge" && !state.game.guesses.length) toast("A friend picked this word"); });
  $("open-stats").addEventListener("click", openStats);
  $("open-settings").addEventListener("click", openSettings);
  $("copy").addEventListener("click", copyResult);
  $("again").addEventListener("click", () => { $("stats").close(); playMode("free"); });
  $("theme").addEventListener("change", (e) => changeSettings({ theme: e.target.value }));
  $("hard").addEventListener("change", (e) => changeSettings({ hard: e.target.checked }));
  $("contrast").addEventListener("change", (e) => changeSettings({ contrast: e.target.checked }));
  $("sound").addEventListener("change", (e) => changeSettings({ sound: e.target.checked }));
  $("vibrate").addEventListener("change", (e) => { changeSettings({ vibrate: e.target.checked }); buzz(25); });
  $("vibrate-row").hidden = !navigator.vibrate || !matchMedia("(pointer: coarse)").matches;
  systemDark.addEventListener("change", applyTheme);
  for (const panel of document.querySelectorAll("dialog")) {
    panel.querySelector(".close").addEventListener("click", () => panel.close());
    panel.addEventListener("click", (e) => { if (e.target === panel) panel.close(); });
    // Without this, focus returns to the menu button and Enter would reopen the panel.
    panel.addEventListener("close", () => document.activeElement?.blur());
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { clock.stop(); store.save(state); }
    else if (state.game.mode === "daily" && state.game.day !== today() && (!state.game.guesses.length || status() !== "playing")) playMode("daily");
    else if (state.game.seconds > 0) clock.start();
  });

  const iPhone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  $("install").hidden = !iPhone || navigator.standalone === true;
  if (store.kind === "browser" && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}

start();
