import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { svgToPngBlob } from '../core/export/png';
import { PreviewCard } from './PreviewCard';
import { useAppStore } from './store';

vi.mock('../core/export/png', () => ({ svgToPngBlob: vi.fn() }));

afterEach(() => {
  cleanup();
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
