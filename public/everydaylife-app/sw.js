/* Every Day — service worker for push notifications.
   Pushes arrive empty; we fetch this device's queued notifications and show them. */
const BASE = '/everydaylife-app/';
const params = new URLSearchParams(self.location.search);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let items = [];
    try {
      const r = await fetch(BASE + 'api/push/pending?d=' + encodeURIComponent(params.get('d') || '') + '&t=' + encodeURIComponent(params.get('t') || ''), { cache: 'no-store' });
      if (r.ok) items = (await r.json()).items || [];
    } catch (err) { /* offline: show a generic one below */ }
    if (!items.length) items = [{ title: 'Every Day 🐝', body: 'Há novidades na colmeia.' }];
    const shown = items.slice(-4);
    if (items.length > 4) shown[0] = { title: 'Every Day 🐝', body: (items.length - 3) + ' novidades na colmeia', tab: 'dash' };
    for (const n of shown) {
      await self.registration.showNotification(n.title || 'Every Day', {
        body: n.body || '', icon: BASE + 'icon-192.png', badge: BASE + 'icon-192.png',
        tag: n.tag || undefined, renotify: !!n.tag, data: { tab: n.tab || '' }
      });
    }
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const tab = (e.notification.data && e.notification.data.tab) || '';
  const url = BASE + (tab ? '?tab=' + tab : '');
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url.includes('/everydaylife-app') && 'focus' in c) { c.postMessage({ tab }); return c.focus(); }
    }
    return self.clients.openWindow(url);
  })());
});
