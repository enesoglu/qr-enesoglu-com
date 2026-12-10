self.addEventListener('message', (event) => {
  if (event.data !== 'ACTIVATE_ON_RELOAD') return;
  event.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      if (tabs.length === 1 && tabs[0].id === event.source.id) {
        await self.skipWaiting();
      } else {
        event.ports[0].postMessage('keep-current');
      }
    })(),
  );
});
