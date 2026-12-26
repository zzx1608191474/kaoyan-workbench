// Service Worker：缓存应用外壳，让 Android 平板在无网络（图书馆/自习室）时也能打开使用
const CACHE_NAME = 'kaoyan-workbench-20261226063416';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './renderer/style.css',
  './renderer/web-api.js',
  './renderer/store.js',
  './renderer/engine/tasks.js',
  './renderer/engine/study.js',
  './renderer/engine/library.js',
  './renderer/engine/roadmap.js',
  './renderer/engine/ai.js',
  './renderer/engine/sync.js',
  './renderer/views/today.js',
  './renderer/views/plans.js',
  './renderer/views/timetable.js',
  './renderer/views/review.js',
  './renderer/views/roadmap.js',
  './renderer/views/goals.js',
  './renderer/views/photo.js',
  './renderer/views/profile.js',
  './renderer/views/settings.js',
  './renderer/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 外部接口（Supabase / DeepSeek / CDN）不走应用壳缓存
  if (url.origin !== self.location.origin) return;

  // 同源资源采用网络优先，离线时回退到缓存
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
