// Keeps a copy of the game on the device so it opens without a connection.
// The publish workflow puts the commit number in VERSION, so every release replaces the old files.
const VERSION = "2.0.0";
const CACHE = `wordle-${VERSION}`;
const FILES = [
  "./", "style.css", "app.js", "rules.js", "words.js", "store.js", "sound.js", "manifest.webmanifest",
  "sounds/win.wav", "sounds/lose.wav", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith("wordle-") && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(caches.match(event.request, { ignoreSearch: true }).then((hit) => hit || fetch(event.request)));
});
