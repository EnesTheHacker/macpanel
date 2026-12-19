/* MaçPanel bildirim yardımcısı. Yalnızca bir bildirime tıklanınca siteyi öne getirir ya da açar;
   sayfa isteklerine karışmaz, hiçbir şeyi önbelleğe almaz. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const id = (e.notification.data && e.notification.data.id) || '';
  const scope = self.registration.scope;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const c = list.find((w) => w.url.indexOf(scope) === 0);
      if (c) {
        c.postMessage({ mp: 'open', id });
        return c.focus ? c.focus() : c;
      }
      return self.clients.openWindow(scope + (id ? '#m=' + encodeURIComponent(id) : ''));
    })
  );
});
