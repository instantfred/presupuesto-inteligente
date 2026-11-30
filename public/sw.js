const CACHE_NAME = 'presupuesto-public-v5'
const PUBLIC_ASSETS = ['/icon-sprout-192.png', '/icon-sprout-512.png', '/icon-sprout-maskable-512.png', '/apple-touch-icon-sprout.png']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(PUBLIC_ASSETS)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(
      names.filter((name) => name.startsWith('presupuesto-') && name !== CACHE_NAME).map((name) => caches.delete(name))
    )).then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  // Nunca guardar HTML privado, RSC, endpoints, sesiones ni respuestas de Supabase.
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.search || !PUBLIC_ASSETS.includes(url.pathname)) return
  event.respondWith(caches.open(CACHE_NAME).then(async (cache) => {
    const cached = await cache.match(event.request)
    if (cached) return cached
    const response = await fetch(event.request)
    if (response.ok && response.type === 'basic') await cache.put(event.request, response.clone())
    return response
  }))
})
