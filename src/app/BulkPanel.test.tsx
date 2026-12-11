import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BulkPanel } from './BulkPanel';
import { useAppStore, defaultDesign } from './store';
import { createBatchZip } from '../core/batch';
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
  'loads a TSV via the %s with the first row preserved',
  async (method) => {
    render(<BulkPanel />);
    const input = screen.getByLabelText('Upload CSV, TSV or TXT');
    expect(input.getAttribute('accept')).toContain('.tsv');
    const file = new File(['url\tname\nsecond\tnext'], 'content.TSV');
    if (method === 'picker')
      fireEvent.change(input, { target: { files: [file] } });
    else fireEvent.drop(input, { dataTransfer: { files: [file] } });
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
it('cancels an in-flight generation using its abort signal', async () => {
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
