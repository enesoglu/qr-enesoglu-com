import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  getStoredTheme,
  initTheme,
  themeStorageKey,
  toggleTheme,
} from './theme';

function mockMatchMedia(initialDark: boolean, reducedMotion = false) {
  let dark = initialDark;
  const darkListeners = new Set<(event: MediaQueryListEvent) => void>();

  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-color-scheme: dark')
        ? dark
        : query.includes('prefers-reduced-motion: reduce')
          ? reducedMotion
          : false,
      media: query,
      addEventListener: (
        _type: string,
        listener: (event: MediaQueryListEvent) => void,
      ) => {
        if (query.includes('prefers-color-scheme: dark'))
          darkListeners.add(listener);
      },
      removeEventListener: (
        _type: string,
        listener: (event: MediaQueryListEvent) => void,
      ) => {
        darkListeners.delete(listener);
      },
    })),
  );

  return {
    setDark(next: boolean) {
      dark = next;
      for (const listener of darkListeners) {
        listener({ matches: next } as MediaQueryListEvent);
      }
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.app;
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('follows the device colour scheme until the visitor chooses', () => {
  const media = mockMatchMedia(true);
  const cleanup = initTheme();
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(document.documentElement.dataset.app).toBe('qr');
  expect(getStoredTheme()).toBeNull();

  media.setDark(false);
  expect(document.documentElement.dataset.theme).toBe('light');

  toggleTheme();
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(localStorage.getItem(themeStorageKey)).toBe('dark');

  media.setDark(false);
  expect(document.documentElement.dataset.theme).toBe('dark');
  cleanup();
});

it('skips View Transitions when reduced motion is enabled', () => {
  mockMatchMedia(false, true);
  const startViewTransition = vi.fn();
  Object.defineProperty(document, 'startViewTransition', {
    value: startViewTransition,
    configurable: true,
  });
  const cleanup = initTheme();
  toggleTheme({ x: 100, y: 40 });
  expect(startViewTransition).not.toHaveBeenCalled();
  expect(document.documentElement.dataset.theme).toBe('dark');
  cleanup();
  Reflect.deleteProperty(document, 'startViewTransition');
});

it('keeps toggling in memory when localStorage throws', () => {
  mockMatchMedia(false);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('denied');
  });
  const cleanup = initTheme();
  expect(toggleTheme()).toBe('dark');
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(toggleTheme()).toBe('light');
  expect(document.documentElement.dataset.theme).toBe('light');
  cleanup();
});
