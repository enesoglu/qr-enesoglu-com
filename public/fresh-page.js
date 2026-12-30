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

// The fresh page above can already be a newer release while this worker still
// controls the tab, and this worker's store only knows the previous hashed
// chunks. The waiting worker has already stored the new ones, so /assets/
// requests answer from the shared cache before reaching a network that may
// be gone.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (
    url.origin !== self.location.origin ||
    !url.pathname.startsWith('/assets/')
  )
    return;
  event.respondWith(
    (async () => {
      // Match by address, like Workbox does with its cache keys: hashed
      // assets have one copy per URL, and the stored entry need not satisfy
      // the live request's Vary headers.
      const stored = await caches.match(url.href);
      if (stored) return stored;
      const response = await fetch(event.request).catch(() => undefined);
      return response ?? Response.error();
    })(),
  );
  // Workbox would otherwise answer the same request from its store.
  event.stopImmediatePropagation();
});
