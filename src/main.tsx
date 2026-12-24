import '@fontsource-variable/onest/wght.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { initTheme } from './app/theme';
import './styles/index.css';

initTheme();

async function activateOnReload(): Promise<boolean> {
  const [navigation] = performance.getEntriesByType('navigation');
  if (
    !import.meta.env.PROD ||
    (navigation as PerformanceNavigationTiming | undefined)?.type !==
      'reload' ||
    !('serviceWorker' in navigator)
  )
    return false;

  const waiting = (await navigator.serviceWorker.getRegistration())?.waiting;
  if (!waiting) return false;

  // Only a deliberate reload may switch releases while this editor is open.
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    function finish(reload: boolean) {
      clearTimeout(timeout);
      channel.port1.close();
      waiting?.removeEventListener('statechange', changed);
      resolve(reload);
    }
    function changed() {
      if (waiting?.state === 'activated') finish(true);
      if (waiting?.state === 'redundant') finish(false);
    }
    const timeout = setTimeout(() => finish(false), 3000);
    channel.port1.onmessage = () => finish(false);
    waiting.addEventListener('statechange', changed);
    waiting.postMessage('ACTIVATE_ON_RELOAD', [channel.port2]);
  });
}

if (await activateOnReload().catch(() => false)) {
  location.reload();
} else {
  const root = document.getElementById('root');
  if (!root) throw new Error('Missing application root');
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
