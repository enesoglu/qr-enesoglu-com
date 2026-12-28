import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { decodeSvg } from '../core/export/scan';
import type { ErrorCorrectionLevel } from '../core/types';
import { AdvancedPanel } from './DesignPanels';
import { LogoAdvice } from './LogoAdvice';
import { useAppStore } from './store';

vi.mock('../core/export/scan', () => ({ decodeSvg: vi.fn() }));

const data = 'https://example.com';
const logo = {
  src: 'data:image/png;base64,AA==',
  aspectRatio: 1,
  size: 0.2,
  padding: 1,
  clearModules: true,
};

/** Reads at these levels with the logo, and always without it. */
function readsAt(...levels: ErrorCorrectionLevel[]) {
  vi.mocked(decodeSvg).mockImplementation((svg) => {
    const level = /data-qr-ecc="(\w)"/.exec(svg)![1] as ErrorCorrectionLevel;
    const reads = !svg.includes('<image') || levels.includes(level);
    return Promise.resolve(reads ? data : null);
  });
}

function show(errorCorrection: ErrorCorrectionLevel) {
  const state = useAppStore.getState();
  state.setKind('text');
  state.updatePayload('text', data);
  state.setDesign({ ...state.design, logo: { ...logo }, errorCorrection });
  render(
    <>
      <AdvancedPanel />
      <LogoAdvice />
    </>,
  );
}

const option = (level: string) =>
  screen.getByRole<HTMLOptionElement>('option', {
    name: new RegExp(`^${level} ·`),
  });

beforeEach(() => useAppStore.setState(useAppStore.getInitialState()));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('switches off only the levels the logo breaks, and says why', async () => {
  readsAt('M', 'Q', 'H');
  show('H');
  expect(option('L').disabled).toBe(false);
  await screen.findByText(/our test cannot read level L\./);
  expect(option('L').disabled).toBe(true);
  expect(option('L').textContent).toContain('unreadable with this logo');
  expect(['M', 'Q', 'H'].map((level) => option(level).disabled)).toEqual([
    false,
    false,
    false,
  ]);
  expect(screen.queryByText(/covers too much/)).toBeNull();
});

it('explains an unreadable code beside the download and repairs it', async () => {
  readsAt('Q', 'H');
  show('M');
  await screen.findByText(/could not read it at level M.*Level H works/);
  fireEvent.click(screen.getByRole('button', { name: 'Use level H' }));
  expect(useAppStore.getState().design.errorCorrection).toBe('H');
  expect(screen.queryByText(/covers too much/)).toBeNull();
});

it('asks for a smaller logo when no level reads', async () => {
  readsAt();
  show('H');
  await screen.findByText(/No level works with this logo/);
  expect(screen.queryByRole('button', { name: /Use level/ })).toBeNull();
});

it('keeps the chosen level while the logo is resized, and raises it for a new image', () => {
  const { setDesign, setLogo } = useAppStore.getState();
  setDesign({
    ...useAppStore.getState().design,
    logo: { ...logo },
    errorCorrection: 'M',
  });
  expect(setLogo({ ...logo, size: 0.15 })).toBe(false);
  expect(useAppStore.getState().design.errorCorrection).toBe('M');
  expect(setLogo({ ...logo, src: 'data:image/png;base64,BB==' })).toBe(true);
  expect(useAppStore.getState().design.errorCorrection).toBe('H');
});
