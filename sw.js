/* Bana İngilizce Lazım LMS — arka plan betiği (sw.js) — v7.5
   Yalnızca telefon / tarayıcı bildirimlerini gösterir. Hiçbir dosyayı önbelleğe almaz,
   böylece site güncellemeleri her zaman hemen görünür. */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let d = {};
  try {
    const j = event.data ? event.data.json() : {};
    d = Object.assign({}, j.notification || {}, j.data || {});
  } catch (e) {
    d = { body: event.data ? event.data.text() : '' };
  }
  const title = d.title || 'Bana İngilizce Lazım';
  const scope = self.registration.scope;
  const options = {
    body: d.body || '',
    icon: scope + 'icons/icon-192.png?v=7.5',
    badge: scope + 'icons/badge-96.png?v=7.5',
    tag: 'bil-' + Date.now(),
    data: { url: d.url || scope },
    lang: 'tr'
  };
  // iOS ve Safari görünmeyen bildirime izin vermez: her zaman göster
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) return c.focus();
    }
    return self.clients.openWindow(url);
  })());
});
