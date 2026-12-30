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
  useAppStore.setState({ exportOptions: { format: 'svg', sizePx: 512 } });

  render(<PreviewCard />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy image' }));
  expect(vi.mocked(svgToPngBlob)).toHaveBeenLastCalledWith(
    expect.stringContaining('width="512" height="512"'),
    512,
  );
  expect(write).toHaveBeenCalledExactlyOnceWith([
    new TestClipboardItem({ 'image/png': promise }),
  ]);

  finish(png);
  await screen.findByText('Image copied.');

  // The copied image is no longer the one on screen.
  act(() =>
    useAppStore.setState({ exportOptions: { format: 'png', sizePx: 1024 } }),
  );
  expect(screen.queryByText('Image copied.')).toBeNull();
});

it('hides the copy message when the content or the design changes', async () => {
  vi.mocked(svgToPngBlob).mockResolvedValue(new Blob());
  vi.stubGlobal('ClipboardItem', class {});
  vi.stubGlobal(
    'navigator',
    Object.create(navigator, {
      clipboard: { value: { write: () => Promise.resolve() } },
    }),
  );
  render(<PreviewCard />);

  const { payloads, design } = useAppStore.getState();
  for (const change of [
    { payloads: { ...payloads, text: { kind: 'text', text: 'Other' } } },
    { design: { ...design, margin: design.margin + 1 } },
  ] as const) {
    const copy = screen.getByRole('button', { name: 'Copy image' });
    await waitFor(() => expect(copy).toHaveProperty('disabled', false));
    fireEvent.click(copy);
    await screen.findByText('Image copied.');
    act(() => useAppStore.setState(change));
    expect(screen.queryByText('Image copied.')).toBeNull();
  }
});

it('names everything an empty Wi-Fi form still needs', () => {
  const wifi = {
    kind: 'wifi',
    ssid: '',
    password: '',
    encryption: 'WPA',
    hidden: false,
  } as const;
  const message = (change: object) =>
    emptyPreviewState({ ...wifi, ...change }, '').message;
  expect(message({})).toBe(
    'Add the network name and password to see the code.',
  );
  expect(message({ ssid: 'Home' })).toBe('Add the password to see the code.');
  expect(message({ password: 'secret' })).toBe(
    'Add the network name to see the code.',
  );
  expect(message({ encryption: 'nopass' })).toBe(
    'Add the network name to see the code.',
  );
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
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:download');
  Object.defineProperty(URL, 'createObjectURL', {
    value: createObjectURL,
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    value: vi.fn(),
    configurable: true,
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  useAppStore.setState({ exportOptions: { format: 'svg', sizePx: 1500 } });

  const view = render(<PreviewCard />);
  const initialStatuses = Array.from(
    view.container.querySelectorAll('[role="status"]'),
  );

  fireEvent.click(screen.getByRole('button', { name: 'Download SVG' }));
  const downloadStatus = await screen.findByText('Download ready.');
  expect(downloadStatus.getAttribute('role')).toBe('status');
  expect(initialStatuses).toContain(downloadStatus);
  const [blob] = createObjectURL.mock.lastCall!;
  expect(blob.type).toBe('image/svg+xml');
  expect(await blob.text()).toContain('width="1024" height="1024"');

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

it('passes an SVG at the selected PNG download size to the rasterizer', async () => {
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:download'),
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    value: vi.fn(),
    configurable: true,
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.mocked(svgToPngBlob).mockResolvedValueOnce(
    new Blob(['qr'], { type: 'image/png' }),
  );
  useAppStore.setState({ exportOptions: { format: 'png', sizePx: 1500 } });

  render(<PreviewCard />);
  fireEvent.click(screen.getByRole('button', { name: 'Download PNG' }));
  await screen.findByText('Download ready.');

  expect(vi.mocked(svgToPngBlob)).toHaveBeenLastCalledWith(
    expect.stringContaining('width="1500" height="1500"'),
    1500,
  );
});

it('produces a fresh live-region update on consecutive SVG downloads', async () => {
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:download'),
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    value: vi.fn(),
    configurable: true,
  });
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => {});
  useAppStore.setState({ exportOptions: { format: 'svg', sizePx: 1024 } });

  render(<PreviewCard />);
  const button = screen.getByRole('button', { name: 'Download SVG' });

  fireEvent.click(button);
  const status = screen.getByText('Preparing download…');
  expect(status.getAttribute('role')).toBe('status');
  await waitFor(() => expect(status.textContent).toBe('Download ready.'));

  fireEvent.click(button);
  expect(status.textContent).toBe('Preparing download…');
  await waitFor(() => expect(status.textContent).toBe('Download ready.'));
  expect(click).toHaveBeenCalledTimes(2);
});

it('shows the PNG size error beside Copy image on desktop when SVG is selected with an invalid PNG size', () => {
  class TestClipboardItem {
    constructor(readonly data: Record<string, Promise<Blob>>) {}
  }
  vi.stubGlobal('ClipboardItem', TestClipboardItem);
  vi.stubGlobal(
    'navigator',
    Object.create(navigator, { clipboard: { value: { write: vi.fn() } } }),
  );
  useAppStore.setState({
    exportOptions: { format: 'png', sizePx: 17, customSize: true },
  });

  const view = render(<PreviewCard />);
  const initialStatuses = Array.from(
    view.container.querySelectorAll('[role="status"]'),
  );
  fireEvent.click(screen.getByRole('radio', { name: 'SVG' }));
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Download SVG' })
      .disabled,
  ).toBe(false);
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Copy image' })
      .disabled,
  ).toBe(true);
  const errorText = screen.getByText(
    'Copy image uses the PNG size. Choose a whole number from 64 to 8192.',
  );
  expect(errorText.closest('p')?.className).toContain('field-error');
  expect(initialStatuses).toContain(errorText.closest('p'));
});

it('keeps Checking in the live region instead of Enter valid content while editing colors', () => {
  render(<PreviewCard />);
  act(() => {
    const current = useAppStore.getState().design;
    useAppStore.getState().setDesign({
      ...current,
      body: { ...current.body, fill: { type: 'solid', color: '#153b65' } },
    });
  });
  expect(
    screen.queryByText('Enter valid content to check scanning.'),
  ).toBeNull();
  expect(screen.getByText('Checking…')).toBeTruthy();
});

it('shows Checking during debounce when valid content replaces an empty preview', () => {
  useAppStore.setState({
    payloads: {
      ...useAppStore.getState().payloads,
      text: { kind: 'text', text: '' },
    },
  });
  render(<PreviewCard />);
  const status = screen.getByText('Enter text or a URL to see the code.');
  expect(status.getAttribute('role')).toBe('status');

  act(() => {
    useAppStore.getState().updatePayload('text', 'https://example.com');
  });
  expect(status.textContent).toBe('Preview scan · Checking…');
  expect(screen.queryByText('Enter text or a URL to see the code.')).toBeNull();
  expect(
    screen.queryByText('Enter valid content to check scanning.'),
  ).toBeNull();
});

it('keeps the empty prompt during debounce while incomplete input stays invalid', () => {
  useAppStore.setState({
    activeKind: 'wifi',
    payloads: {
      ...useAppStore.getState().payloads,
      wifi: createEmptyPayload('wifi'),
    },
  });
  render(<PreviewCard />);
  const status = screen.getByText(
    'Add the network name and password to see the code.',
  );

  act(() => {
    useAppStore.getState().updatePayload('ssid', 'Home');
  });
  expect(status.textContent).toBe('Add the password to see the code.');
  expect(screen.queryByText('Checking…')).toBeNull();
});
