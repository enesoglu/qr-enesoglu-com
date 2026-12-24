import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { checkScannability } from '../core/export/scan';
import { ScanStatus } from './ScanStatus';

vi.mock('../core/export/scan', () => ({ checkScannability: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('shows distinct icons and text for Scannable vs May not scan and exposes every warning', async () => {
  vi.mocked(checkScannability).mockResolvedValue({
    decodable: true,
    matches: true,
    contrastRatio: 21,
    warnings: [],
  });
  const view = render(<ScanStatus svg="first" expected="hello" />);
  expect(screen.getByText('Checking scan…')).toBeTruthy();
  expect(
    view.container.querySelector('[data-scan-icon="checking"]'),
  ).toBeTruthy();
  await screen.findByText('Scannable');
  expect(view.container.querySelector('[data-scan-icon="check"]')).toBeTruthy();
  expect(view.container.querySelector('[data-scan-icon="warning"]')).toBeNull();
  expect(screen.getByRole('status').textContent).toBe(
    'Preview scan · Scannable',
  );

  vi.mocked(checkScannability).mockResolvedValue({
    decodable: true,
    matches: true,
    contrastRatio: 2,
    warnings: ['Low contrast', 'Small quiet zone'],
  });
  view.rerender(<ScanStatus svg="second" expected="hello" />);
  await screen.findByText('May not scan');
  expect(
    view.container.querySelector('[data-scan-icon="warning"]'),
  ).toBeTruthy();
  expect(view.container.querySelector('[data-scan-icon="check"]')).toBeNull();
  expect(screen.getAllByText('Low contrast').length).toBeGreaterThan(0);
  expect(screen.getByText('Small quiet zone')).toBeTruthy();
});

it('rechecks the same QR when the selected PNG size changes', async () => {
  vi.mocked(checkScannability)
    .mockResolvedValueOnce({
      decodable: true,
      matches: true,
      contrastRatio: 21,
      warnings: [],
    })
    .mockResolvedValueOnce({
      decodable: false,
      matches: false,
      contrastRatio: 21,
      warnings: ['Too small'],
    });
  const view = render(<ScanStatus svg="qr" expected="hello" pngSize={1024} />);
  await screen.findByText('Scannable');
  expect(checkScannability).toHaveBeenLastCalledWith('qr', 'hello', 400);
  view.rerender(<ScanStatus svg="qr" expected="hello" pngSize={64} />);
  expect(screen.queryByText('Scannable')).toBeNull();
  await screen.findByText('May not scan');
  expect(checkScannability).toHaveBeenLastCalledWith('qr', 'hello', 64);
  expect(screen.getByRole('status').textContent).toBe(
    '64 px PNG scan · May not scan',
  );
  expect(screen.getAllByText('Too small').length).toBeGreaterThan(0);
});

it('debounces changes and discards stale scan results', async () => {
  let finish: (
    value: Awaited<ReturnType<typeof checkScannability>>,
  ) => void = () => {};
  vi.mocked(checkScannability)
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    )
    .mockResolvedValue({
      decodable: false,
      matches: false,
      contrastRatio: 0,
      warnings: ['Latest warning'],
    });
  const view = render(<ScanStatus svg="old" expected="old" />);
  await waitFor(() => expect(checkScannability).toHaveBeenCalledOnce());
  view.rerender(<ScanStatus svg="intermediate" expected="intermediate" />);
  view.rerender(<ScanStatus svg="latest" expected="latest" />);
  await screen.findByText('May not scan');
  expect(screen.getAllByText('Latest warning').length).toBeGreaterThan(0);
  finish({ decodable: true, matches: true, contrastRatio: 21, warnings: [] });
  await waitFor(() => expect(screen.queryByText('Scannable')).toBeNull());
  expect(checkScannability).toHaveBeenCalledTimes(2);
});
