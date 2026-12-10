import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { ExportOptions } from './ExportOptions';
import { useAppStore } from './store';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it('keeps custom PNG sizes editable after remounting, even at a preset size', () => {
  useAppStore.setState({ exportOptions: { format: 'png', sizePx: 1501 } });
  const view = render(<ExportOptions />);
  const size = screen.getByRole<HTMLInputElement>('spinbutton', {
    name: 'Size in pixels',
  });
  expect(size.value).toBe('1501');
  fireEvent.change(size, { target: { value: '1024' } });
  view.unmount();

  render(<ExportOptions />);
  expect(
    screen.getByRole<HTMLSelectElement>('combobox', { name: 'PNG size' }).value,
  ).toBe('custom');
  expect(
    screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Size in pixels' })
      .value,
  ).toBe('1024');
  fireEvent.change(screen.getByRole('combobox', { name: 'PNG size' }), {
    target: { value: '1024' },
  });
  expect(screen.queryByRole('spinbutton')).toBeNull();
});
