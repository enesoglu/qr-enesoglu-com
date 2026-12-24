import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createEmptyPayload, validatePayload } from '../core/payloads';
import { svgToPngBlob } from '../core/export/png';
import { emptyPreviewState, PreviewCard } from './PreviewCard';
import { useAppStore } from './store';

vi.mock('../core/export/png', () => ({ svgToPngBlob: vi.fn() }));

beforeEach(() => useAppStore.setState(useAppStore.getInitialState()));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('starts writing to the clipboard before PNG rasterization finishes', async () => {
  const png = new Blob(['qr'], { type: 'image/png' });
  let finish: (blob: Blob) => void = () => {};
  const promise = new Promise<Blob>((resolve) => {
    finish = resolve;
  });
  vi.mocked(svgToPngBlob).mockReturnValueOnce(promise);
  class TestClipboardItem {
    constructor(readonly data: Record<string, Promise<Blob>>) {}
  }
  const write = vi.fn(async ([item]: TestClipboardItem[]) => {
    await item.data['image/png'];
  });
  vi.stubGlobal('ClipboardItem', TestClipboardItem);
  vi.stubGlobal(
    'navigator',
    Object.create(navigator, { clipboard: { value: { write } } }),
  );
  useAppStore.setState({ exportOptions: { format: 'png', sizePx: 512 } });

  render(<PreviewCard />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy image' }));
  expect(write).toHaveBeenCalledExactlyOnceWith([
    new TestClipboardItem({ 'image/png': promise }),
  ]);

  finish(png);
  await screen.findByText('Image copied.');
});

it('names the wrong field beside the empty code, as Wi-Fi does', () => {
  const contact = {
    ...createEmptyPayload('contact'),
    firstName: 'Ada',
    lastName: 'Person',
  };
  const withBadEmail = { ...contact, email: 'ada@example' };
  expect(
    emptyPreviewState(withBadEmail, '', validatePayload(withBadEmail)).message,
  ).toBe('Correct the email address to see the code.');

  const withBadWebsite = { ...contact, email: '', website: 'not a url' };
  expect(
    emptyPreviewState(withBadWebsite, '', validatePayload(withBadWebsite))
      .message,
  ).toBe('Correct the website to see the code.');

  const withBadPhone = { kind: 'phone', number: 'call me' } as const;
  expect(
    emptyPreviewState(withBadPhone, '', validatePayload(withBadPhone)).message,
  ).toBe('Correct the phone number to see the code.');

  const email = { kind: 'email', to: 'bad', subject: '', body: '' } as const;
  expect(emptyPreviewState(email, '', validatePayload(email)).message).toBe(
    'Correct the recipient email to see the code.',
  );

  // A form with nothing wrong keeps the general prompt.
  expect(emptyPreviewState(contact, '', validatePayload(contact)).message).toBe(
    'Complete the fields to see the code.',
  );
});

it('keeps live regions mounted for content too long and export messages', async () => {
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:download'),
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    value: vi.fn(),
    configurable: true,
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  useAppStore.setState({ exportOptions: { format: 'svg', sizePx: 1024 } });

  const view = render(<PreviewCard />);
  const initialStatuses = Array.from(
    view.container.querySelectorAll('[role="status"]'),
  );

  fireEvent.click(screen.getByRole('button', { name: 'Download SVG' }));
  const downloadStatus = await screen.findByText('Download ready.');
  expect(downloadStatus.getAttribute('role')).toBe('status');
  expect(initialStatuses).toContain(downloadStatus);

  act(() => {
    useAppStore.getState().updatePayload('text', 'x'.repeat(5000));
  });
  const tooLongText =
    'Content is too long. Shorten it or choose a lower error correction level.';
  const tooLongStatus = await waitFor(() => screen.getByText(tooLongText));
  expect(tooLongStatus.getAttribute('role')).toBe('status');
  expect(initialStatuses).toContain(tooLongStatus);
  expect(screen.getAllByText(tooLongText)).toHaveLength(1);
});
