import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';

const source = readFileSync(
  fileURLToPath(new URL('../../public/fresh-page.js', import.meta.url)),
  'utf8',
);

const origin = 'http://127.0.0.1:4173';
const chunk = `${origin}/assets/scan-9f21c.js`;

interface FetchEventLike {
  request: Request;
  respondWith(response: Promise<Response>): void;
  stopImmediatePropagation(): void;
}

type FetchListener = (event: FetchEventLike) => void;

interface WorkerScopeLike {
  addEventListener(type: 'fetch', listener: FetchListener): void;
  location: { origin: string };
}

type CacheMatch = (
  request: string,
  options?: { ignoreSearch?: boolean },
) => Promise<Response | undefined>;

type FetchLike = (
  request: Request,
  init?: { signal?: AbortSignal },
) => Promise<Response>;

/** Registers the published script's fetch listeners on a stub worker. */
function loadWorker(caches: CacheMatch, fetch: FetchLike): FetchListener[] {
  const listeners: FetchListener[] = [];
  const self: WorkerScopeLike = {
    addEventListener: (_type, listener) => listeners.push(listener),
    location: { origin },
  };
  // The published worker is a plain classic script, so run its source in a
  // sandbox that provides the worker scope and the browser globals it uses.
  runInNewContext(source, {
    self,
    caches: { match: caches },
    fetch,
    URL,
    Response,
    AbortSignal,
  });
  return listeners;
}

/** Dispatches a fetch event the way the worker runtime does. */
function respond(
  listeners: FetchListener[],
  request: Request,
): Promise<Response> | undefined {
  let stopped = false;
  let response: Promise<Response> | undefined;
  const event: FetchEventLike = {
    request,
    respondWith(value) {
      if (response) throw new Error('respondWith was called twice');
      response = value;
    },
    stopImmediatePropagation() {
      stopped = true;
    },
  };
  for (const listener of [...listeners]) {
    listener(event);
    if (stopped) break;
  }
  return response;
}

it('serves a stored asset chunk from the shared cache without the network', async () => {
  const stored = new Response('waiting release chunk');
  // caches.match without a cache name searches every cache, so the store
  // the waiting worker filled is visible to the controlling one.
  const caches = vi.fn(async (request: string) =>
    request === chunk ? stored : undefined,
  );
  const fetch = vi.fn(async () => new Response('network chunk'));
  const response = respond(loadWorker(caches, fetch), new Request(chunk));
  expect(response).toBeDefined();
  const served = await response;
  expect(served).toBe(stored);
  expect(fetch).not.toHaveBeenCalled();
});

it('falls back to the network when the chunk is not stored', async () => {
  const network = new Response('network chunk');
  const caches = vi.fn(async () => undefined);
  const fetch = vi.fn(async () => network);
  const response = respond(loadWorker(caches, fetch), new Request(chunk));
  expect(response).toBeDefined();
  const served = await response;
  expect(served).toBe(network);
  expect(caches).toHaveBeenCalledWith(chunk);
});

it('answers an unstored chunk and a failing network with a network error', async () => {
  const caches = vi.fn(async () => undefined);
  const offline = async () => {
    throw new Error('network unreachable');
  };
  const response = respond(loadWorker(caches, offline), new Request(chunk));
  expect(response).toBeDefined();
  const served = await response;
  expect(served?.type).toBe('error');
});

it('lets asset requests that are not GET through', () => {
  const caches = vi.fn(async () => new Response('stored chunk'));
  const fetch = vi.fn(async () => new Response('network chunk'));
  const response = respond(
    loadWorker(caches, fetch),
    new Request(chunk, { method: 'POST' }),
  );
  expect(response).toBeUndefined();
  expect(caches).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it('lets requests outside the origin assets through', () => {
  const caches = vi.fn(async () => new Response('stored chunk'));
  const fetch = vi.fn(async () => new Response('network chunk'));
  const listeners = loadWorker(caches, fetch);
  expect(
    respond(listeners, new Request(`${origin}/index.html`)),
  ).toBeUndefined();
  expect(
    respond(
      listeners,
      new Request('https://cdn.example.org/assets/scan-9f21c.js'),
    ),
  ).toBeUndefined();
  expect(caches).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
