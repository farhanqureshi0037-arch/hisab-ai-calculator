/* HISAB AI — resilient offline service worker */
const CACHE_NAME = 'hisabai-v30';
const APP_SHELL = ['./', './index.html', './css/base.css?v=30', './css/style.css?v=30', './js/storage.js?v=30', './js/calculator.js?v=30', './js/voice.js?v=30', './js/app.js?v=30', './js/i18n.js?v=30', './manifest.json', './manus-routes.json', './robots.txt', './sitemap.xml', './icons/brand-logo.png', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE_NAME).then(async cache => { await Promise.allSettled(APP_SHELL.map(asset => cache.add(asset))); await self.skipWaiting(); })); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('hisabai-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url); if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(caches.match(event.request).then(cached => {
    if (cached) return cached;
    return fetch(event.request).then(response => { if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(event.request, response.clone())); return response; }).catch(() => event.request.mode === 'navigate' ? caches.match('./index.html') : Response.error());
  }));
});
