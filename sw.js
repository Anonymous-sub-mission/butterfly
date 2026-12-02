/* 蝴蝶 · 离线缓存（只缓存网页代码，不涉及任何个人数据）
 * 策略：先用缓存秒开，同时后台更新；识别组件（vendor）首次使用后长期缓存。 */
const CACHE = 'butterfly-v2';
const CORE = [
  './', './index.html', './manifest.json', './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png',
  './css/style.css',
  './js/data.js', './js/files.js', './js/charts.js', './js/core.js', './js/attach.js', './js/ocr.js', './js/sync.js',
  './js/view-today.js', './js/view-records.js', './js/view-archive.js', './js/view-trends.js', './js/view-doctor.js',
  './js/view-sync.js', './js/view-settings.js', './js/main.js',
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // GitHub API 等外部请求不经过缓存

  const isVendor = url.pathname.includes('/vendor/');
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached && isVendor) return cached;
      const net = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached || (req.mode === 'navigate' ? cache.match('./index.html') : Response.error()));
      return cached || net;
    })
  );
});
