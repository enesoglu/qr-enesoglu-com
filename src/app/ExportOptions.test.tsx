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
    screen.getByRole<HTMLSelectElement>('combobox', { name: 'Size' }).value,
  ).toBe('custom');
  expect(
    screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Size in pixels' })
      .value,
  ).toBe('1024');
  fireEvent.change(screen.getByRole('combobox', { name: 'Size' }), {
    target: { value: '1024' },
  });
  expect(screen.queryByRole('spinbutton')).toBeNull();
});

it('keeps the PNG size error live region mounted and updates its text', () => {
  useAppStore.setState({ exportOptions: { format: 'png', sizePx: 1024 } });
  render(<ExportOptions />);
  const status = screen.getByRole('status');
  expect(status.textContent).toBe('');
  expect(status.className).toBe('sr-only');

  fireEvent.change(screen.getByRole('combobox', { name: 'Size' }), {
    target: { value: 'custom' },
  });
  const input = screen.getByRole<HTMLInputElement>('spinbutton', {
    name: 'Size in pixels',
  });
  fireEvent.change(input, { target: { value: '17' } });
  expect(screen.getByRole('status')).toBe(status);
  expect(status.className).toBe('field-error');
  expect(status.textContent).toBe('Choose a whole number from 64 to 8192.');
  expect(input.getAttribute('aria-describedby')).toBe(status.id);

  fireEvent.click(screen.getByRole('radio', { name: 'SVG' }));
  expect(screen.getByRole('status')).toBe(status);
  expect(status.className).toBe('sr-only');
  expect(status.textContent).toBe('');

  fireEvent.click(screen.getByRole('radio', { name: 'PNG' }));
  expect(screen.getByRole('status')).toBe(status);
  expect(status.className).toBe('field-error');
  expect(status.textContent).toBe('Choose a whole number from 64 to 8192.');

  fireEvent.change(
    screen.getByRole<HTMLInputElement>('spinbutton', {
      name: 'Size in pixels',
    }),
    { target: { value: '1024' } },
  );
  expect(screen.getByRole('status')).toBe(status);
  expect(status.className).toBe('sr-only');
  expect(status.textContent).toBe('');
});
