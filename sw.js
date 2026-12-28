// Uygulama dosyaları telefonda durur: internetsiz açılır, internet varsa arkada güncellenir.
const DEPO = "antrenman-1", DOSYALAR = ["./", "app.js", "stil.css", "ikon.png", "manifest.webmanifest"];
self.addEventListener("install", e => e.waitUntil(caches.open(DEPO).then(c => c.addAll(DOSYALAR.map(d => new Request(d, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method != "GET" || new URL(e.request.url).origin != location.origin) return; // Drive istekleri doğrudan gider
  e.respondWith(caches.open(DEPO).then(async c => {
    const eski = await c.match(e.request, { ignoreSearch: true });
    const yeni = fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!eski) return yeni;
    e.waitUntil(yeni.catch(() => {}));
    return eski;
  }));
});
