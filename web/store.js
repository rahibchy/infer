// Saves the game. The Windows app keeps it in a file next to the .exe, everything
// else keeps it in the browser's own storage.
import { emptyRecords, importOldRecords } from "./rules.js";

export const KEY = "wordle";
const desktop = new URLSearchParams(location.search).has("desktop");

const fresh = () => ({
  records: emptyRecords(),
  settings: { theme: "auto", hard: false, sound: true, vibrate: true, contrast: false },
  game: null,
  parked: {}, // unfinished or finished games in the other modes
  recent: [],
});

const bridge = () => new Promise((ready) => {
  if (window.pywebview?.api?.load) ready(window.pywebview.api);
  else window.addEventListener("pywebviewready", () => ready(window.pywebview.api), { once: true });
});

function parse(text) {
  const base = fresh();
  try {
    const saved = JSON.parse(text);
    if (!saved || typeof saved !== "object") return base;
    return {
      ...base, ...saved,
      records: { ...base.records, ...saved.records },
      settings: { ...base.settings, ...saved.settings },
    };
  } catch {
    return base;
  }
}

export const store = {
  kind: desktop ? "desktop" : window.AndroidApp ? "android" : "browser",

  async load() {
    if (!desktop) {
      try { return parse(localStorage.getItem(KEY)); } catch { return fresh(); }
    }
    const { data, stats, leaderboard } = await (await bridge()).load();
    if (data) return parse(data);
    return { ...fresh(), records: importOldRecords(stats, leaderboard) };
  },

  async save(state) {
    const text = JSON.stringify(state);
    if (desktop) return (await bridge()).save(text);
    try { localStorage.setItem(KEY, text); } catch { /* storage is full or blocked, so just keep playing */ }
  },
};

if (desktop) {
  document.addEventListener("keydown", async (event) => {
    if (event.key === "F11") {
      event.preventDefault();
      (await bridge()).toggle_fullscreen();
    } else if (event.key === "Escape" && !document.querySelector("dialog[open]")) {
      (await bridge()).exit_fullscreen();
    }
  });
}
