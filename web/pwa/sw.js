// TumTum service worker: exists so the app can be installed. It caches nothing and never touches chat traffic.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
