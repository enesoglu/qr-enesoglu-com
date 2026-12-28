import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { checkScannability } from '../core/export/scan';
import { ScanBadge, ScanReasons, ScanStatus } from './ScanStatus';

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
  expect(screen.getByText('Checking…')).toBeTruthy();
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

it('keeps the scan status live region mounted across idle and active states', async () => {
  vi.mocked(checkScannability).mockResolvedValue({
    decodable: true,
    matches: true,
    contrastRatio: 21,
    warnings: [],
  });
  const desktop = render(<ScanStatus svg="" expected="" />);
  const statusNode = screen.getByRole('status');
  expect(statusNode.textContent).toBe('Enter valid content to check scanning.');
  desktop.rerender(<ScanStatus svg="idle-to-ok" expected="hello" />);
  expect(screen.getByRole('status')).toBe(statusNode);
  await screen.findByText('Scannable');
  expect(screen.getByRole('status')).toBe(statusNode);
  desktop.unmount();

  const phone = render(<ScanBadge svg="" expected="" />);
  const badgeStatus = screen.getByRole('status');
  expect(badgeStatus.textContent).toBe(
    'Enter valid content to check scanning.',
  );
  phone.rerender(<ScanBadge svg="badge-idle-to-ok" expected="hello" />);
  expect(screen.getByRole('status')).toBe(badgeStatus);
  await screen.findByText('Scannable');
  expect(screen.getByRole('status')).toBe(badgeStatus);
});

it('names the tested PNG size visibly in the warning when 400 px or less is tested', async () => {
  vi.mocked(checkScannability).mockResolvedValue({
    decodable: false,
    matches: false,
    contrastRatio: 21,
    warnings: ['The code could not be decoded at this size.'],
  });
  const view = render(<ScanStatus svg="small" expected="hello" pngSize={64} />);
  await screen.findByText('May not scan');
  const note = view.container.querySelector('.scan-status-note');
  expect(note?.classList.contains('sr-only')).toBe(false);
  expect(note?.textContent).toContain('64 px');

  view.rerender(<ScanStatus svg="small" expected="hello" pngSize={400} />);
  await waitFor(() =>
    expect(checkScannability).toHaveBeenLastCalledWith('small', 'hello', 400),
  );
  await waitFor(() =>
    expect(
      view.container.querySelector('.scan-status-note')?.textContent,
    ).toContain('400 px'),
  );

  view.rerender(<ScanStatus svg="small2" expected="hello" pngSize={401} />);
  await waitFor(() =>
    expect(checkScannability).toHaveBeenLastCalledWith('small2', 'hello', 400),
  );
  await screen.findByText('May not scan');
  const previewNote =
    view.container.querySelector('.scan-status-note')?.textContent ?? '';
  expect(previewNote).toContain('The code could not be decoded at this size.');
  expect(previewNote).not.toContain('401 px');
  expect(previewNote).not.toContain('400 px');
  view.unmount();

  const phone = render(
    <ScanReasons svg="small-phone" expected="hello" pngSize={64} />,
  );
  await waitFor(() =>
    expect(
      phone.container.querySelector('.scan-status-note')?.textContent,
    ).toContain('64 px'),
  );
});

it('shows Checking instead of Enter valid content while a valid code preview is pending', async () => {
  vi.mocked(checkScannability).mockResolvedValue({
    decodable: true,
    matches: true,
    contrastRatio: 21,
    warnings: [],
  });
  const desktop = render(<ScanStatus svg="valid" expected="hello" />);
  await screen.findByText('Scannable');

  desktop.rerender(<ScanStatus svg="valid" expected="hello" pending />);
  expect(screen.getByRole('status').textContent).toBe(
    'Preview scan · Checking…',
  );
  expect(
    screen.queryByText('Enter valid content to check scanning.'),
  ).toBeNull();
  desktop.rerender(<ScanStatus svg="updated" expected="hello" />);
  await screen.findByText('Scannable');
  desktop.unmount();

  render(<ScanBadge svg="valid-phone" expected="hello" pending />);
  expect(screen.getByRole('status').textContent).toBe(
    'Preview scan · Checking…',
  );
  expect(
    screen.queryByText('Enter valid content to check scanning.'),
  ).toBeNull();
});

it('shows Checking instead of the empty prompt while valid input replaces a missing SVG', () => {
  const idleMessage = 'Enter text or a URL to see the code.';
  const desktop = render(
    <ScanStatus svg="" expected="" idleMessage={idleMessage} />,
  );
  const desktopStatus = screen.getByRole('status');
  expect(desktopStatus.textContent).toBe(idleMessage);

  desktop.rerender(
    <ScanStatus svg="" expected="hello" pending idleMessage={idleMessage} />,
  );
  expect(screen.getByRole('status')).toBe(desktopStatus);
  expect(desktopStatus.textContent).toBe('Preview scan · Checking…');
  expect(screen.queryByText(idleMessage)).toBeNull();
  expect(
    screen.queryByText('Enter valid content to check scanning.'),
  ).toBeNull();

  // Still-invalid input keeps the empty prompt instead of flashing Checking.
  desktop.rerender(
    <ScanStatus svg="" expected="" pending idleMessage={idleMessage} />,
  );
  expect(desktopStatus.textContent).toBe(idleMessage);
  desktop.unmount();

  const phone = render(
    <ScanBadge svg="" expected="" idleMessage={idleMessage} />,
  );
  const phoneStatus = screen.getByRole('status');
  expect(phoneStatus.textContent).toBe(idleMessage);

  phone.rerender(
    <ScanBadge svg="" expected="hello" pending idleMessage={idleMessage} />,
  );
  expect(screen.getByRole('status')).toBe(phoneStatus);
  expect(phoneStatus.textContent).toBe('Preview scan · Checking…');
  expect(screen.queryByText(idleMessage)).toBeNull();
});
