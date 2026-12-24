import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createEmptyPayload } from '../core/payloads';
import { App } from './App';
import { readLogo } from './DesignPanels';
import { downloadFilename } from './PreviewCard';
import { defaultDesign, useAppStore } from './store';

beforeEach(() => {
  useAppStore.setState({
    activeKind: 'text',
    mode: 'Single',
    editingBulkDesign: false,
    design: defaultDesign(),
    previousDesign: null,
    logoLevelRaised: false,
    exportOptions: { format: 'png', sizePx: 1024 },
    payloads: {
      text: { kind: 'text', text: 'https://example.com' },
      wifi: createEmptyPayload('wifi'),
      contact: createEmptyPayload('contact'),
      email: createEmptyPayload('email'),
      phone: createEmptyPayload('phone'),
      sms: createEmptyPayload('sms'),
    },
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('keeps separate drafts when switching content kinds', () => {
  render(<App />);
  fireEvent.change(screen.getByLabelText('Text or URL'), {
    target: { value: 'My draft' },
  });
  fireEvent.click(screen.getByRole('radio', { name: 'Wi-Fi' }));
  fireEvent.change(screen.getByLabelText('Network name'), {
    target: { value: 'Home network' },
  });
  fireEvent.click(screen.getByRole('radio', { name: 'Text' }));
  expect(screen.getByLabelText<HTMLTextAreaElement>('Text or URL').value).toBe(
    'My draft',
  );
  fireEvent.click(screen.getByRole('radio', { name: 'Wi-Fi' }));
  expect(screen.getByLabelText<HTMLInputElement>('Network name').value).toBe(
    'Home network',
  );
});

it('shows field validation only after touch and safely updates the preview', async () => {
  render(<App />);
  const initial = screen.getByRole('img').getAttribute('src');
  const field = screen.getByLabelText('Text or URL');
  fireEvent.change(field, { target: { value: 'Hello' } });
  await waitFor(() =>
    expect(screen.getByRole('img').getAttribute('src')).not.toBe(initial),
  );
  fireEvent.change(field, { target: { value: '' } });
  expect(screen.queryByText('Enter text or a URL.')).toBeNull();
  fireEvent.blur(field);
  expect(screen.getByText('Enter text or a URL.')).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole('img')).toBeNull());
  expect(
    screen
      .getByRole('button', { name: 'Download PNG' })
      .hasAttribute('disabled'),
  ).toBe(true);
});

it('updates transparency and rejects malformed color text without changing the design', () => {
  render(<App />);
  fireEvent.click(
    screen.getByRole('switch', { name: 'Transparent background' }),
  );
  expect(useAppStore.getState().design.background.transparent).toBe(true);
  fireEvent.change(screen.getByLabelText('Background'), {
    target: { value: '#zzzzzz' },
  });
  expect(useAppStore.getState().design.background.color).toBe('#ffffff');
  expect(
    screen.getByText('Use a six-digit hex color, such as #112233.'),
  ).toBeTruthy();
});

it('keeps rare settings closed with their current values and updates summaries after edits', () => {
  render(<App />);
  const shapesTrigger = screen.getByRole('button', { name: /Shapes/ });
  const logoTrigger = screen.getByRole('button', { name: /Logo/ });
  const advancedTrigger = screen.getByRole('button', { name: /Advanced/ });

  expect(shapesTrigger.getAttribute('aria-expanded')).toBe('false');
  expect(shapesTrigger.textContent).toContain('Square body, square corners');
  expect(logoTrigger.getAttribute('aria-expanded')).toBe('false');
  expect(logoTrigger.textContent).toContain('None');
  expect(advancedTrigger.getAttribute('aria-expanded')).toBe('false');
  expect(advancedTrigger.textContent).toContain(
    '15% error correction, 4 module margin',
  );

  fireEvent.click(shapesTrigger);
  expect(shapesTrigger.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(
    screen.getByRole('group', { name: 'Body' }).querySelectorAll('input')[1],
  );
  fireEvent.click(shapesTrigger);
  expect(shapesTrigger.getAttribute('aria-expanded')).toBe('false');
  expect(shapesTrigger.textContent).toContain('Rounded body, square corners');
});

it('opens desktop Colours for every type except Contact', () => {
  render(<App />);
  const colours = screen.getByRole('button', { name: /Colours/ });
  expect(colours.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(screen.getByRole('radio', { name: 'Contact' }));
  expect(colours.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(screen.getByRole('radio', { name: 'Wi-Fi' }));
  expect(colours.getAttribute('aria-expanded')).toBe('true');
});

it('loads a logo locally, shows drag-over feedback without a raw file input, and raises ECC', async () => {
  class LoadedImage {
    naturalWidth = 200;
    naturalHeight = 100;
    onload: (() => void) | null = null;
    set src(_value: string) {
      queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal('Image', LoadedImage);
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /Logo/ }));
  const input = screen.getByLabelText('Upload logo');
  expect(input.className).toContain('sr-only');
  const dropZone = input.closest('.file-drop')!;
  expect(dropZone.getAttribute('data-drag-over')).toBe('false');
  fireEvent.dragEnter(dropZone);
  expect(dropZone.getAttribute('data-drag-over')).toBe('true');
  fireEvent.dragLeave(dropZone);
  expect(dropZone.getAttribute('data-drag-over')).toBe('false');

  fireEvent.change(input, {
    target: { files: [new File(['image'], 'logo.png', { type: 'image/png' })] },
  });
  await waitFor(() =>
    expect(
      screen.getByText('Error correction raised to H for the logo.'),
    ).toBeTruthy(),
  );
  // The raised note replaces the transient reading message.
  expect(screen.queryByText('Reading image…')).toBeNull();
  expect(useAppStore.getState().design.errorCorrection).toBe('H');
  expect(useAppStore.getState().design.logo?.aspectRatio).toBe(2);
  expect(useAppStore.getState().design.logo?.size).toBe(0.16);
  expect(useAppStore.getState().design.logo?.src).toMatch(
    /^data:image\/png;base64,/,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Remove logo' }));
  expect(useAppStore.getState().design.logo).toBeNull();
});

it('dismisses the raised-level note once another level is chosen', async () => {
  class LoadedImage {
    naturalWidth = 200;
    naturalHeight = 100;
    onload: (() => void) | null = null;
    set src(_value: string) {
      queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal('Image', LoadedImage);
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /Logo/ }));
  fireEvent.change(screen.getByLabelText('Upload logo'), {
    target: { files: [new File(['image'], 'logo.png', { type: 'image/png' })] },
  });
  await waitFor(() =>
    expect(
      screen.getByText('Error correction raised to H for the logo.'),
    ).toBeTruthy(),
  );
  expect(screen.getByText('16%')).toBeTruthy();
  expect(screen.getByText('1 module')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /Advanced/ }));
  fireEvent.change(screen.getByLabelText('Error correction'), {
    target: { value: 'Q' },
  });
  await waitFor(() =>
    expect(
      screen.queryByText('Error correction raised to H for the logo.'),
    ).toBeNull(),
  );

  // Returning to H manually does not bring the note back.
  fireEvent.change(screen.getByLabelText('Error correction'), {
    target: { value: 'H' },
  });
  expect(
    screen.queryByText('Error correction raised to H for the logo.'),
  ).toBeNull();
});

it('allows undoing Reset design', () => {
  render(<App />);
  fireEvent.change(screen.getByLabelText('Code'), {
    target: { value: '#153b65' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Advanced/ }));
  fireEvent.change(screen.getByLabelText(/Quiet zone/), {
    target: { value: '7' },
  });
  expect(useAppStore.getState().design.margin).toBe(7);

  fireEvent.click(screen.getByRole('button', { name: 'Reset design' }));
  expect(useAppStore.getState().design).toEqual(defaultDesign());
  expect(screen.getByText('Design reset.')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(useAppStore.getState().design.margin).toBe(7);
  expect(useAppStore.getState().design.body.fill).toEqual({
    type: 'solid',
    color: '#153b65',
  });
  expect(screen.getByText('Design restored.')).toBeTruthy();
});

it('keeps the earlier design undoable when Reset design is pressed twice', () => {
  render(<App />);
  fireEvent.change(screen.getByLabelText('Code'), {
    target: { value: '#153b65' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Advanced/ }));
  fireEvent.change(screen.getByLabelText(/Quiet zone/), {
    target: { value: '7' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Reset design' }));
  expect(useAppStore.getState().design).toEqual(defaultDesign());

  fireEvent.click(screen.getByRole('button', { name: 'Reset design' }));
  expect(useAppStore.getState().previousDesign?.margin).toBe(7);

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(useAppStore.getState().design.margin).toBe(7);
  expect(useAppStore.getState().design.body.fill).toEqual({
    type: 'solid',
    color: '#153b65',
  });
  expect(screen.getByText('Design restored.')).toBeTruthy();
});

it('rejects unsupported and oversized logo files', async () => {
  await expect(
    readLogo(new File(['text'], 'logo.txt', { type: 'text/plain' })),
  ).rejects.toThrow('Choose a PNG');
  await expect(
    readLogo(
      new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'logo.png', {
        type: 'image/png',
      }),
    ),
  ).rejects.toThrow('smaller than 2 MB');
});

it('downloads an SVG with the content kind, timestamp and extension', async () => {
  const create = vi.fn(() => 'blob:download');
  Object.defineProperty(URL, 'createObjectURL', {
    value: create,
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    value: vi.fn(),
    configurable: true,
  });
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => {});
  render(<App />);
  fireEvent.click(screen.getByRole('radio', { name: 'SVG' }));
  fireEvent.click(screen.getByRole('button', { name: 'Download SVG' }));
  await waitFor(() => expect(click).toHaveBeenCalledOnce());
  const anchor = click.mock.instances[0];
  expect((anchor as HTMLAnchorElement).download).toMatch(
    /^qr-text-\d{8}-\d{6}\.svg$/,
  );
  expect(create.mock.calls[0]).toBeTruthy();
  expect(downloadFilename('wifi', 'png', new Date(2026, 0, 2, 3, 4, 5))).toBe(
    'qr-wifi-20260102-030405.png',
  );
});

it('opens bulk tools and returns to the single editor', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('radio', { name: 'Bulk' }));
  await screen.findByText('0 codes, 0 errors');
  fireEvent.click(screen.getByRole('button', { name: 'Edit design' }));
  expect(screen.getByLabelText('Text or URL')).toBeTruthy();
});

function mockPhoneViewport() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

it('shows phone design rows after Bulk Edit design even without a code, and hides them otherwise', async () => {
  mockPhoneViewport();
  useAppStore.setState({
    payloads: {
      ...useAppStore.getState().payloads,
      text: { kind: 'text', text: '' },
    },
  });
  render(<App />);
  expect(screen.queryByRole('button', { name: /Colours/ })).toBeNull();

  fireEvent.click(screen.getByRole('radio', { name: 'Bulk' }));
  const editDesign = await screen.findByRole('button', { name: 'Edit design' });
  fireEvent.click(editDesign);

  expect(screen.getByRole('button', { name: /Colours/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Shapes/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Logo/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Advanced/ })).toBeTruthy();

  fireEvent.click(screen.getByRole('radio', { name: 'Bulk' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Single' }));
  expect(screen.queryByRole('button', { name: /Colours/ })).toBeNull();
});

it('labels the phone export toggle with aria-controls and keeps it open while custom PNG size is wrong', () => {
  mockPhoneViewport();
  render(<App />);
  const toggle = screen.getByRole('button', {
    name: 'Export options, PNG, 1024 px',
  });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  const drawerId = toggle.getAttribute('aria-controls');
  expect(drawerId).toBeTruthy();
  const drawer = document.getElementById(drawerId!);
  expect(drawer).toBeTruthy();
  expect(drawer?.hidden).toBe(true);
  expect(
    document.querySelectorAll(
      '.mobile-preview-sticky .scan-status [role="status"]',
    ),
  ).toHaveLength(1);
  const sizeStatus = drawer?.querySelector('[role="status"]');
  expect(sizeStatus).toBeTruthy();
  expect(sizeStatus?.textContent).toBe('');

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
    screen
      .getByRole<HTMLButtonElement>('button', { name: 'Download PNG' })
      .disabled,
  ).toBe(true);
  expect(drawer?.querySelector('[role="status"]')).toBe(sizeStatus);
  expect(sizeStatus?.textContent).toBe(
    'Choose a whole number from 64 to 8192.',
  );

  const invalidToggle = screen.getByRole('button', {
    name: 'Export options, PNG, 17 px',
  });
  fireEvent.click(invalidToggle);
  expect(invalidToggle.getAttribute('aria-expanded')).toBe('true');
  expect(drawer?.hidden).toBe(false);
  expect(drawer?.querySelector('[role="status"]')).toBe(sizeStatus);
  expect(sizeStatus?.textContent).toBe(
    'Choose a whole number from 64 to 8192.',
  );

  fireEvent.change(screen.getByRole('spinbutton', { name: 'Size in pixels' }), {
    target: { value: '1024' },
  });
  expect(
    screen
      .getByRole<HTMLButtonElement>('button', { name: 'Download PNG' })
      .disabled,
  ).toBe(false);
  const validToggle = screen.getByRole('button', {
    name: 'Export options, PNG, 1024 px',
  });
  expect(validToggle.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(validToggle);
  expect(validToggle.getAttribute('aria-expanded')).toBe('false');
  expect(drawer?.hidden).toBe(true);
});

it('shows the PNG size error beside disabled buttons on empty phone Single and when SVG hides PNG size', () => {
  mockPhoneViewport();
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
    payloads: {
      ...useAppStore.getState().payloads,
      text: { kind: 'text', text: '' },
    },
  });
  const emptyView = render(<App />);
  expect(
    screen
      .getByRole<HTMLButtonElement>('button', { name: 'Download PNG' })
      .disabled,
  ).toBe(true);
  const emptyError = screen.getByText(
    'PNG size is invalid. Choose a whole number from 64 to 8192.',
  );
  expect(emptyError.closest('p')?.className).toContain('field-error');
  emptyView.unmount();

  useAppStore.setState({
    exportOptions: { format: 'png', sizePx: 17, customSize: true },
    payloads: {
      ...useAppStore.getState().payloads,
      text: { kind: 'text', text: 'https://example.com' },
    },
  });
  const svgView = render(<App />);
  const initialStatuses = Array.from(
    svgView.container.querySelectorAll('[role="status"]'),
  );
  fireEvent.click(screen.getByRole('radio', { name: 'SVG' }));
  expect(
    screen
      .getByRole<HTMLButtonElement>('button', { name: 'Download SVG' })
      .disabled,
  ).toBe(false);
  expect(
    screen
      .getByRole<HTMLButtonElement>('button', { name: 'Copy image' })
      .disabled,
  ).toBe(true);
  const copyError = screen.getByText(
    'Copy image uses the PNG size. Choose a whole number from 64 to 8192.',
  );
  expect(copyError.closest('p')?.className).toContain('field-error');
  expect(initialStatuses).toContain(copyError.closest('p'));
});

it('exposes h2 headings for Content, Preview and every design row button on desktop and phone', () => {
  for (const phone of [false, true]) {
    if (phone) mockPhoneViewport();
    render(<App />);
    expect(
      screen.getByRole('heading', { level: 2, name: 'Content' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Preview' }),
    ).toBeTruthy();
    for (const title of ['Colours', 'Shapes', 'Logo', 'Advanced']) {
      const pattern = new RegExp(`^${title}`);
      const heading = screen.getByRole('heading', { level: 2, name: pattern });
      const button = screen.getByRole('button', { name: pattern });
      expect(heading.contains(button)).toBe(true);
    }
    cleanup();
    vi.unstubAllGlobals();
  }
});

it('keeps the logo status live region mounted above the collapsible panel across upload, collapse, errors and removal', async () => {
  const imageLoad: { finish: (() => void) | null } = { finish: null };
  class ControlledImage {
    naturalWidth = 200;
    naturalHeight = 100;
    onload: (() => void) | null = null;
    set src(_value: string) {
      imageLoad.finish = () => this.onload?.();
    }
  }
  vi.stubGlobal('Image', ControlledImage);
  render(<App />);
  const logoTrigger = screen.getByRole('button', { name: /Logo/ });
  const logoRow = logoTrigger.closest('section')!;
  const initialStatuses = logoRow.querySelectorAll('[role="status"]');
  expect(initialStatuses).toHaveLength(1);
  const statusNode = initialStatuses[0];
  expect(statusNode.textContent).toBe('');

  fireEvent.click(logoTrigger);
  fireEvent.change(screen.getByLabelText('Upload logo'), {
    target: { files: [new File(['image'], 'logo.png', { type: 'image/png' })] },
  });
  expect(statusNode.textContent).toBe('Reading image…');

  // Collapsing Logo while the read is pending keeps the live region mounted
  // and announces completion once the image installs.
  fireEvent.click(logoTrigger);
  expect(logoTrigger.getAttribute('aria-expanded')).toBe('false');
  expect(logoRow.querySelector('[role="status"]')).toBe(statusNode);

  await waitFor(() => expect(imageLoad.finish).toBeTruthy());
  imageLoad.finish?.();

  await waitFor(() =>
    expect(statusNode.textContent).toBe(
      'Error correction raised to H for the logo.',
    ),
  );
  expect(useAppStore.getState().design.logo).toBeTruthy();
  expect(logoRow.querySelectorAll('[role="status"]')).toHaveLength(1);
  expect(logoRow.querySelector('[role="status"]')).toBe(statusNode);
  expect(
    screen.getAllByText('Error correction raised to H for the logo.'),
  ).toHaveLength(1);

  // Reopen Logo and attempt a failing replacement upload: the upload error is
  // announced once while the raised-H explanation stays visible as plain text.
  fireEvent.click(logoTrigger);
  fireEvent.change(screen.getByLabelText('Choose another image'), {
    target: { files: [new File(['bad'], 'bad.txt', { type: 'text/plain' })] },
  });
  await waitFor(() =>
    expect(statusNode.textContent).toBe(
      'Choose a PNG, JPEG, WebP or SVG image.',
    ),
  );
  expect(logoRow.querySelectorAll('[role="status"]')).toHaveLength(1);
  const raisedNote = screen.getByText(
    'Error correction raised to H for the logo.',
  );
  expect(raisedNote.getAttribute('role')).toBeNull();
  expect(raisedNote.className).toBe('status-line');

  fireEvent.click(screen.getByRole('button', { name: 'Remove logo' }));
  expect(statusNode.textContent).toBe('Logo removed.');
  expect(logoRow.querySelector('[role="status"]')).toBe(statusNode);
});
