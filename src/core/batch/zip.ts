import { strToU8, Zip, ZipDeflate, ZipPassThrough } from 'fflate';
import type { BatchOptions, BatchRow } from '../types';
import { createFilenameAllocator } from './filenames';

function abortError(): Error {
  const error = new Error('Batch export was cancelled');
  error.name = 'AbortError';
  return error;
}

function checkAbort(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

/** Reject promptly even when an injected asynchronous callback is still pending. */
function abortable<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return work;
  return new Promise((resolve, reject) => {
    const abort = () => reject(abortError());
    signal.addEventListener('abort', abort, { once: true });
    work
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', abort));
    if (signal.aborted) abort();
  });
}

const MAX_ENTRY_BYTES = 128 * 1024 * 1024;
const CHUNK_BYTES = 256 * 1024;

function yieldToBrowser(signal?: AbortSignal): Promise<void> {
  return abortable(
    new Promise<void>((resolve) => setTimeout(resolve, 0)),
    signal,
  );
}

export async function createBatchZip(
  rows: BatchRow[],
  options: BatchOptions,
): Promise<Blob> {
  const { signal, onProgress } = options;
  checkAbort(signal);
  const chunks: BlobPart[] = [];
  const archive = new Zip((error, chunk) => {
    if (error) throw error;
    chunks.push(chunk);
  });
  const failures: string[] = [];
  const allocate = createFilenameAllocator(rows.length);
  const sizeError = new Error(
    'Batch files exceed 128 MiB. Use fewer rows or smaller images.',
  );
  let remaining = MAX_ENTRY_BYTES;
  function checkSize(size: number) {
    if (size > remaining) throw sizeError;
  }

  onProgress?.(0, rows.length);
  for (const [index, row] of rows.entries()) {
    await yieldToBrowser(signal);
    checkAbort(signal);
    const filename = `${allocate(row.filename, index)}.${options.format}`;
    let data: Uint8Array | undefined;
    try {
      const svg = options.render(row.data);
      checkAbort(signal);
      if (options.format === 'svg') {
        checkSize(svg.length);
        data = strToU8(svg);
      } else {
        const blob = await abortable(
          options.rasterize(svg, options.sizePx),
          signal,
        );
        checkSize(blob.size);
        data = new Uint8Array(await abortable(blob.arrayBuffer(), signal));
      }
    } catch (error) {
      checkAbort(signal);
      if (error === sizeError) throw error;
      const message =
        error instanceof Error ? error.message : 'Could not generate QR code';
      failures.push(`Line ${row.line ?? index + 1} (${filename}): ${message}`);
    }
    if (data) {
      checkSize(data.byteLength);
      remaining -= data.byteLength;
      const entry =
        options.format === 'png'
          ? new ZipPassThrough(filename)
          : new ZipDeflate(filename);
      archive.add(entry);
      // Finish each entry before rendering the next, yielding within large entries for cancellation.
      let start = 0;
      while (start + CHUNK_BYTES < data.length) {
        entry.push(data.subarray(start, start + CHUNK_BYTES));
        start += CHUNK_BYTES;
        await yieldToBrowser(signal);
        checkAbort(signal);
      }
      entry.push(data.subarray(start), true);
    }
    checkAbort(signal);
    onProgress?.(index + 1, rows.length);
  }
  await Promise.resolve();
  checkAbort(signal);
  if (failures.length) {
    const data = strToU8(failures.join('\n'));
    checkSize(data.length);
    const entry = new ZipDeflate('errors.txt');
    archive.add(entry);
    entry.push(data, true);
  }
  archive.end();
  return new Blob(chunks, { type: 'application/zip' });
}
