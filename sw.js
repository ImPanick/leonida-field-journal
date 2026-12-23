const CACHE = "leonida-field-journal-shell-v4-focus";
const SHELL = [
  "./",
  "./index.html",
  "./src/app.js",
  "./src/model.js",
  "./src/storage.js",
  "./src/analysis.js",
  "./src/study-ui.js",
  "./src/capabilities.js",
  "./src/game-bridge.js",
  "./src/style.css",
  "./icon.svg",
  "./manifest.webmanifest",
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                k.startsWith("leonida-field-journal-shell-") && k !== CACHE,
            )
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  if (
    event.request.method !== "GET" ||
    new URL(event.request.url).origin !== self.location.origin
  )
    return;
  const shellURL = new URL(event.request.url);
  // Hash routes share the same shell; query strings do not select different assets.
  shellURL.hash = "";
  shellURL.search = "";
  // Cache only the explicit app shell; never user files, private paths or arbitrary responses.
  const allowed = SHELL.some(
    (path) => new URL(path, self.registration.scope).href === shellURL.href,
  );
  if (!allowed) return;
  event.respondWith(
    caches
      .open(CACHE)
      .then(
        async (cache) =>
          (await cache.match(shellURL.href)) || fetch(event.request),
      ),
  );
});
