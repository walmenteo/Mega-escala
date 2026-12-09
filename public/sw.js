const CACHE_NAME = 'mega-escala-shell-v8'
const APP_ROOT = new URL('./', self.registration.scope).pathname
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll([APP_ROOT, APP_ROOT + 'manifest.webmanifest'])))
  self.skipWaiting()
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))))
  self.clients.claim()
})
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  event.respondWith(fetch(request).then(response => {
    if (response.ok && request.url.startsWith(self.location.origin + APP_ROOT)) {
      const copy = response.clone()
      caches.open(CACHE_NAME).then(cache => cache.put(request, copy))
    }
    return response
  }).catch(() => caches.match(request).then(cached => cached || caches.match(APP_ROOT))))
})
