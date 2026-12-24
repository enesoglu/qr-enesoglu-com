import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
export const themeStorageKey = 'qr-enesoglu-com:theme';

const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function getStoredTheme(): Theme | null {
  try {
    const value = localStorage.getItem(themeStorageKey);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

export function getSystemTheme(): Theme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
    return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

export function resolveTheme(): Theme {
  return getStoredTheme() ?? getSystemTheme();
}

export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.app = 'qr';
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
    return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function initTheme(): () => void {
  applyTheme(resolveTheme());
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
    return () => {};
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = (event: MediaQueryListEvent) => {
    if (getStoredTheme() !== null) return;
    applyTheme(event.matches ? 'dark' : 'light');
    notify();
  };
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

type ViewTransitionDocument = Omit<Document, 'startViewTransition'> & {
  startViewTransition?: Document['startViewTransition'];
};

export function currentTheme(): Theme {
  if (typeof document !== 'undefined') {
    const active = document.documentElement.dataset.theme;
    if (active === 'light' || active === 'dark') return active;
  }
  return resolveTheme();
}

export function toggleTheme(origin?: { x: number; y: number }): Theme {
  const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem(themeStorageKey, next);
  } catch {
    /* Keep the selected theme in memory when storage is unavailable. */
  }
  const commit = () => {
    applyTheme(next);
    notify();
  };
  const doc =
    typeof document !== 'undefined'
      ? (document as ViewTransitionDocument)
      : undefined;
  if (
    origin &&
    doc?.startViewTransition &&
    !prefersReducedMotion() &&
    typeof window !== 'undefined'
  ) {
    const x = origin.x;
    const y = origin.y;
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );
    const transition = doc.startViewTransition(commit);
    void transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${radius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 520,
            easing: 'cubic-bezier(0.6, 0, 0.2, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      })
      .catch(() => {});
  } else {
    commit();
  }
  return next;
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => currentTheme());
  useEffect(() => {
    const cleanup = initTheme();
    const sync = () => setTheme(currentTheme());
    listeners.add(sync);
    sync();
    return () => {
      listeners.delete(sync);
      cleanup();
    };
  }, []);
  return { theme, toggleTheme };
}
