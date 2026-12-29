import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createBatchZip } from '../core/batch';
import { BulkPanel } from './BulkPanel';
import { defaultDesign, useAppStore } from './store';

vi.mock('../core/batch', async (original) => ({
  ...(await original<typeof import('../core/batch')>()),
  createBatchZip: vi.fn(),
}));
vi.mock('../core/export/png', () => ({
  createBatchRasterizer: () => ({ rasterize: vi.fn(), dispose: vi.fn() }),
}));

beforeEach(() => {
  useAppStore.setState({
    bulkInput: '',
    bulkFormat: 'Plain text',
    bulkHasHeader: false,
    design: defaultDesign(),
    exportOptions: { format: 'svg', sizePx: 1024 },
    mode: 'Bulk',
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('parses row summaries with original line diagnostics and preserves input while editing design', async () => {
  render(<BulkPanel />);
  fireEvent.click(screen.getByRole('radio', { name: 'CSV' }));
  fireEvent.click(screen.getByLabelText('First row is a header'));
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'data,filename\none,first\n,missing\ntwo,second' },
  });
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Generate ZIP' })
      .disabled,
  ).toBe(true);
  expect(await screen.findByText('2 codes, 1 error')).toBeTruthy();
  expect(screen.getByText('Line 3: Data is required')).toBeTruthy();
  expect(screen.getByAltText('First bulk code preview')).toBeTruthy();
  fireEvent.click(screen.getByText('Edit design'));
  expect(useAppStore.getState().mode).toBe('Single');
  expect(useAppStore.getState()).toMatchObject({
    bulkInput: expect.stringContaining('one,first'),
    bulkFormat: 'CSV',
    bulkHasHeader: true,
  });
});

it.each(['picker', 'drop'])(
  'loads a TSV via the %s with the first row preserved and shows drag-over state without raw file input',
  async (method) => {
    render(<BulkPanel />);
    const input = screen.getByLabelText('Upload CSV, TSV or TXT');
    expect(input.className).toContain('sr-only');
    expect(input.getAttribute('accept')).toContain('.tsv');
    const dropZone = input.closest('.file-drop')!;
    expect(dropZone.getAttribute('data-drag-over')).toBe('false');
    fireEvent.dragEnter(dropZone);
    expect(dropZone.getAttribute('data-drag-over')).toBe('true');

    const file = new File(['url\tname\nsecond\tnext'], 'content.TSV');
    if (method === 'picker') {
      fireEvent.dragLeave(dropZone);
      expect(dropZone.getAttribute('data-drag-over')).toBe('false');
      fireEvent.change(input, { target: { files: [file] } });
    } else {
      fireEvent.drop(input, { dataTransfer: { files: [file] } });
      expect(dropZone.getAttribute('data-drag-over')).toBe('false');
    }
    await screen.findByText('File loaded.');
    expect(useAppStore.getState()).toMatchObject({
      bulkFormat: 'TSV',
      bulkHasHeader: false,
    });
    expect(await screen.findByText('2 codes, 0 errors')).toBeTruthy();
  },
);

it('rejects oversized pasted text while preserving the existing editor input', () => {
  useAppStore.setState({ bulkInput: 'keep' });
  render(<BulkPanel />);
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'x'.repeat(10 * 1024 * 1024 + 1) },
  });
  expect(
    screen.getByText('Bulk input must be 10 MiB or smaller.'),
  ).toBeTruthy();
  expect(useAppStore.getState().bulkInput).toBe('keep');
});

it('disables ZIP export when quoted row boundaries are ambiguous', () => {
  useAppStore.setState({
    bulkInput: 'ok,first\n"bad,second\nlost,third',
    bulkFormat: 'CSV',
  });
  render(<BulkPanel />);
  expect(screen.getByRole('alert').textContent).toContain('Line 2');
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Generate ZIP' })
      .disabled,
  ).toBe(true);
});

it('renders bulk PNGs at the selected size', async () => {
  vi.mocked(createBatchZip).mockResolvedValueOnce(new Blob());
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:download'),
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    value: vi.fn(),
    configurable: true,
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  useAppStore.setState({
    bulkInput: 'one',
    exportOptions: { format: 'png', sizePx: 4096 },
  });

  render(<BulkPanel />);
  fireEvent.click(screen.getByRole('button', { name: 'Generate ZIP' }));
  await screen.findByText(/ZIP download ready/);

  const [rows, options] = vi.mocked(createBatchZip).mock.lastCall!;
  expect(options.render(rows[0].data)).toContain('width="4096" height="4096"');
});

it('shows progress headline and cancels an in-flight generation using its abort signal', async () => {
  vi.mocked(createBatchZip).mockImplementation(
    (_rows, options) =>
      new Promise((_resolve, reject) => {
        options.onProgress?.(1, 3);
        options.signal?.addEventListener(
          'abort',
          () => reject(new Error('cancelled')),
          { once: true },
        );
      }),
  );
  useAppStore.setState({ bulkInput: 'one\ntwo\nthree' });
  render(<BulkPanel />);
  fireEvent.click(screen.getByText('Generate ZIP'));
  expect(screen.getByText('Generating codes')).toBeTruthy();
  expect(screen.getByText('1 of 3')).toBeTruthy();
  expect(screen.getByRole<HTMLProgressElement>('progressbar').value).toBe(1);
  fireEvent.click(screen.getByText('Cancel'));
  await screen.findByText('Generation cancelled.');
  expect(vi.mocked(createBatchZip).mock.calls.at(-1)?.[1].signal?.aborted).toBe(
    true,
  );
  expect(screen.queryByRole('progressbar')).toBeNull();
});

it('aborts generation when the panel unmounts', async () => {
  vi.mocked(createBatchZip).mockImplementation(
    (_rows, options) =>
      new Promise((_resolve, reject) => {
        options.signal?.addEventListener(
          'abort',
          () => reject(new Error('cancelled')),
          { once: true },
        );
      }),
  );
  useAppStore.setState({ bulkInput: 'one' });
  const view = render(<BulkPanel />);
  fireEvent.click(screen.getByText('Generate ZIP'));
  view.unmount();
  await waitFor(() =>
    expect(
      vi.mocked(createBatchZip).mock.calls.at(-1)?.[1].signal?.aborted,
    ).toBe(true),
  );
});

it('rejects a file that is not UTF-8 instead of encoding damaged text', async () => {
  useAppStore.setState({ bulkInput: 'keep' });
  render(<BulkPanel />);
  // "Şişli" saved as Windows-1254, the Turkish Excel default.
  const file = new File(
    [new Uint8Array([0xde, 0x69, 0xfe, 0x6c, 0x69])],
    'turkish.csv',
  );
  fireEvent.change(screen.getByLabelText('Upload CSV, TSV or TXT'), {
    target: { files: [file] },
  });
  await screen.findByText('The file is not UTF-8. Save it as UTF-8 and retry.');
  expect(useAppStore.getState().bulkInput).toBe('keep');
});

it('names the preview group for assistive technology', () => {
  render(<BulkPanel />);
  expect(screen.getByRole('group', { name: 'Bulk QR previews' })).toBeTruthy();
});

it('labels the bulk export toggle with aria-controls and keeps it open while custom PNG size is wrong', () => {
  useAppStore.setState({
    bulkInput: 'https://example.com',
    exportOptions: { format: 'png', sizePx: 1024 },
  });
  const view = render(<BulkPanel />);
  const toggle = screen.getByRole('button', {
    name: 'Export options, PNG, 1024 px',
  });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  const drawerId = toggle.getAttribute('aria-controls');
  expect(drawerId).toBeTruthy();
  const drawer = document.getElementById(drawerId!);
  expect(drawer).toBeTruthy();
  expect(drawer?.hidden).toBe(true);

  fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(drawer?.hidden).toBe(false);

  fireEvent.change(screen.getByRole('combobox', { name: 'Size' }), {
    target: { value: 'custom' },
  });
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Size in pixels' }), {
    target: { value: '17' },
  });
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Generate ZIP' })
      .disabled,
  ).toBe(true);
  expect(
    screen.getByText('Choose a whole number from 64 to 8192.'),
  ).toBeTruthy();

  const invalidToggle = screen.getByRole('button', {
    name: 'Export options, PNG, 17 px',
  });
  fireEvent.click(invalidToggle);
  expect(invalidToggle.getAttribute('aria-expanded')).toBe('true');
  expect(drawer?.hidden).toBe(false);
  expect(
    screen.getByText('Choose a whole number from 64 to 8192.'),
  ).toBeTruthy();

  // Arriving in Bulk with an already-wrong size opens the export drawer too.
  view.unmount();
  render(<BulkPanel />);
  const reopenedToggle = screen.getByRole('button', {
    name: 'Export options, PNG, 17 px',
  });
  const reopenedDrawer = document.getElementById(
    reopenedToggle.getAttribute('aria-controls')!,
  );
  expect(reopenedToggle.getAttribute('aria-expanded')).toBe('true');
  expect(reopenedDrawer?.hidden).toBe(false);
  expect(
    screen.getByText('Choose a whole number from 64 to 8192.'),
  ).toBeTruthy();

  fireEvent.change(screen.getByRole('spinbutton', { name: 'Size in pixels' }), {
    target: { value: '1024' },
  });
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Generate ZIP' })
      .disabled,
  ).toBe(false);
  const validToggle = screen.getByRole('button', {
    name: 'Export options, PNG, 1024 px',
  });
  expect(validToggle.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(validToggle);
  expect(validToggle.getAttribute('aria-expanded')).toBe('false');
  expect(reopenedDrawer?.hidden).toBe(true);
});

it('keeps bulk status live regions mounted and sends ZIP start through progress alone', async () => {
  vi.mocked(createBatchZip).mockImplementation(
    (_rows, options) =>
      new Promise((_resolve, reject) => {
        options.onProgress?.(1, 2);
        options.signal?.addEventListener(
          'abort',
          () => reject(new Error('cancelled')),
          { once: true },
        );
      }),
  );
  useAppStore.setState({ bulkInput: 'one\ntwo' });
  const view = render(<BulkPanel />);
  const initialStatuses = Array.from(
    view.container.querySelectorAll('[role="status"]'),
  );
  const summaryNode = screen.getByText('2 codes, 0 errors');
  expect(initialStatuses).toContain(summaryNode);
  const progressNode = view.container.querySelector(
    '[data-bulk-progress="true"]',
  )!;
  expect(progressNode.textContent).toBe('');

  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'x'.repeat(10 * 1024 * 1024 + 1) },
  });
  const messageNode = screen.getByText('Bulk input must be 10 MiB or smaller.');
  expect(messageNode.getAttribute('role')).toBe('status');
  expect(initialStatuses).toContain(messageNode);

  fireEvent.click(screen.getByRole('button', { name: 'Generate ZIP' }));
  expect(view.container.contains(summaryNode)).toBe(true);
  expect(progressNode.textContent).toBe('Generating codes: 0 of 2');
  expect(messageNode.textContent).toBe('');
  expect(screen.queryByText('Generating codes…')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await screen.findByText('Generation cancelled.');
  expect(messageNode.textContent).toBe('Generation cancelled.');
  expect(progressNode.textContent).toBe('');
  expect(view.container.contains(summaryNode)).toBe(true);
});

it('produces a fresh live-region update on consecutive bulk file uploads', async () => {
  render(<BulkPanel />);
  const input = screen.getByLabelText('Upload CSV, TSV or TXT');

  fireEvent.change(input, {
    target: { files: [new File(['first'], 'first.txt')] },
  });
  const status = screen.getByText('Reading file…');
  expect(status.getAttribute('role')).toBe('status');
  await waitFor(() => expect(status.textContent).toBe('File loaded.'));

  fireEvent.change(input, {
    target: { files: [new File(['second'], 'second.txt')] },
  });
  expect(status.textContent).toBe('Reading file…');
  await waitFor(() => expect(status.textContent).toBe('File loaded.'));
  expect(useAppStore.getState().bulkInput).toBe('second');
});
