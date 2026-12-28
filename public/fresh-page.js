// The page itself comes from the network when it answers in time, so the first
// visit after a release already shows it. Offline or slow, the stored page opens.
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(
    (async () => {
      const response = await fetch(event.request, {
        signal: AbortSignal.timeout(3000),
      }).catch(() => undefined);
      if (response?.ok) return response;
      const stored = await caches.match('/index.html', { ignoreSearch: true });
      return stored ?? response ?? Response.error();
    })(),
  );
  // Workbox would otherwise answer the same request from its store.
  event.stopImmediatePropagation();
});
