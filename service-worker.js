// Acordes. El shell activo conserva una versión completa de la app.
const CACHE = "acordes-circulo-v15";
const ASSETS = [
  "./", "./index.html", "./acordes.css", "./piano.js?v=7", "./guitar-duo.js?v=7",
  "./guitar-motion.js?v=2", "./manifest.json", "./icon-192.png", "./icon-512.png",
  "./assets/fonts/manrope-latin-wght-normal.woff2",
  "./assets/fonts/manrope-latin-ext-wght-normal.woff2",
  "./assets/fonts/manrope-OFL.txt",
  "./assets/fonts/inter-latin-wght-normal.woff2",
  "./assets/fonts/inter-latin-ext-wght-normal.woff2",
  "./assets/fonts/inter-OFL.txt",
  "./assets/fonts/ibm-plex-mono-latin-400-normal.woff2",
  "./assets/fonts/ibm-plex-mono-latin-ext-400-normal.woff2",
  "./assets/fonts/ibm-plex-mono-OFL.txt",
];
const SHELL = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href));

self.addEventListener("install", event => {
  const requests = [...SHELL].map(url => new Request(url, {cache: "reload"}));
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(requests)));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith("acordes-circulo-") && key !== CACHE)
      .map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  const url = new URL(request.url);
  if (request.mode === "navigate") url.search = "";
  if (!SHELL.has(url.href)) return;
  event.respondWith(caches.open(CACHE).then(cache => cache.match(url.href))
    .then(hit => hit || fetch(request)));
});
