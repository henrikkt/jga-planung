/* JGA Planung – Offline-Unterstützung (nur lesen)
 * - App selbst: wird zwischengespeichert, damit sie auch ohne Netz startet
 * - Daten aus Supabase: immer zuerst frisch aus dem Netz, ohne Netz der letzte Stand
 * - Beim Abmelden löscht die App den Daten-Zwischenspeicher (jga-data)
 */
const SHELL = 'jga-shell-v1'
const DATA = 'jga-data-v1'
const BASE = new URL('./', self.location).pathname // z. B. /jga-planung/

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll([BASE, BASE + 'index.html', BASE + 'manifest.webmanifest', BASE + 'apple-touch-icon.png'])).catch(() => {}))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if ((k.startsWith('jga-shell') && k !== SHELL) || (k.startsWith('jga-data') && k !== DATA)) await caches.delete(k)
    await self.clients.claim()
  })())
})

// Die App meldet nach dem Start, welche Dateien sie geladen hat -> sofort offline verfügbar
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'precache' && Array.isArray(e.data.urls)) {
    const urls = e.data.urls.filter((u) => { try { const x = new URL(u); return x.origin === self.location.origin && x.pathname.startsWith(BASE) } catch { return false } })
    e.waitUntil(caches.open(SHELL).then((c) => Promise.all(urls.map((u) => c.match(u, { ignoreVary: true }).then((hit) => hit || c.add(u).catch(() => {}))))))
  }
})

async function networkFirst(req, cacheName, fallbackKey) {
  const cache = await caches.open(cacheName)
  try {
    const res = await fetch(req)
    if (res.ok) cache.put(fallbackKey || req, res.clone())
    return res
  } catch (err) {
    const hit = await cache.match(fallbackKey || req, { ignoreVary: true })
    if (hit) return hit
    throw err
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(SHELL)
  const hit = await cache.match(req, { ignoreVary: true })
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok) cache.put(req, res.clone())
  return res
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // Seitenaufruf: frische Version, offline die gespeicherte App
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    e.respondWith(networkFirst(req, SHELL, BASE + 'index.html'))
    return
  }
  // Gebaute Dateien haben eindeutige Namen -> dürfen dauerhaft aus dem Speicher kommen
  if (url.origin === self.location.origin && url.pathname.startsWith(BASE + 'assets/')) {
    e.respondWith(cacheFirst(req))
    return
  }
  if (url.origin === self.location.origin && url.pathname.startsWith(BASE)) {
    e.respondWith(networkFirst(req, SHELL))
    return
  }
  // Daten aus der Datenbank (nur lesende Abfragen)
  if (url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/rest/v1/')) {
    e.respondWith(networkFirst(req, DATA))
  }
})
