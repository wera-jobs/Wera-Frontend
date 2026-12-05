/* The dashboard's service worker (Wera-Frontend#193).
 *
 * It shows Wera's notices (strong matches, interview reminders, closed
 * postings, followed companies) sent by Web Push, and opens the page a
 * notice leads to when tapped. It caches nothing: pages and data always
 * come from the network, so a deploy is never hidden behind an old copy.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let m = { title: 'Wera', body: '', url: '/', tag: '' };
  try {
    m = { ...m, ...event.data.json() };
  } catch {
    if (event.data) m.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(m.title, {
      body: m.body,
      tag: m.tag || undefined,
      icon: '/icons/192.png',
      data: { url: m.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin);
  // Only ever open Wera's own pages.
  const link = url.origin === self.location.origin ? url.href : self.location.origin + '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if (new URL(w.url).origin === self.location.origin && 'navigate' in w) {
          return w.focus().then(() => w.navigate(link));
        }
      }
      return self.clients.openWindow(link);
    }),
  );
});
