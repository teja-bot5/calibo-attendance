// Calibo Attendance service worker.
// No offline mode (PRODUCT.md): this worker is minimal and only exists
// so the PWA can be installed. It does not cache any responses.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});