/* 상범님 비서실 — 이전 유통기한 앱 캐시를 모두 지우고 새 화면으로 넘깁니다.
   새 오피스는 캐시하지 않습니다(항상 네트워크에서 최신 화면). */
const VERSION = 'pickle-office-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    let hadOld = false;
    try {
      const keys = await caches.keys();
      hadOld = keys.length > 0;
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch (e) {}
    try { await self.clients.claim(); } catch (e) {}
    if (hadOld) {
      try {
        const list = await self.clients.matchAll({ type: 'window' });
        for (const c of list) {
          if (!c.url.includes('from=sw')) {
            const sep = c.url.includes('?') ? '&' : '?';
            try { c.navigate(c.url.split('#')[0] + sep + 'from=sw'); } catch (e) {}
          }
        }
      } catch (e) {}
    }
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});
