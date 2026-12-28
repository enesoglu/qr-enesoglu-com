import { DEFAULT_DESIGN } from '../core/defaults';
import type { Fill, LogoOptions, PayloadKind, QrDesign } from '../core/types';
import type { PersistStorage, StorageValue } from 'zustand/middleware';

export const preferencesKey = 'qr-enesoglu-com:v1';
export const maxStoredLogoBytes = 500 * 1024;
export interface Preferences {
  design: QrDesign;
  exportOptions: {
    format: 'png' | 'svg';
    sizePx: number;
    customSize?: boolean;
  };
  activeKind: PayloadKind;
}
export type StoredPreferences = Omit<Preferences, 'design'> & {
  design?: QrDesign;
};

export function selectPreferences({
  design,
  exportOptions,
  activeKind,
}: Preferences): Preferences {
  return { design, exportOptions, activeKind };
}
function object(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function choice<T extends string>(
  value: unknown,
  choices: readonly T[],
  fallback: T,
): T {
  return choices.find((item) => item === value) ?? fallback;
}
function number(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
  integer = false,
): number {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max &&
    (!integer || Number.isInteger(value))
    ? value
    : fallback;
}
function color(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
    ? value
    : fallback;
}
function fill(value: unknown): Fill {
  const saved = object(value);
  if (
    (saved.type === 'linear' || saved.type === 'radial') &&
    Array.isArray(saved.stops) &&
    saved.stops.length === 2
  ) {
    const stops: Extract<Fill, { type: 'linear' }>['stops'] = [0, 1].map(
      (index) => {
        const stop = object(
          saved.stops instanceof Array ? saved.stops[index] : undefined,
        );
        return {
          offset: number(stop.offset, 0, 1, index),
          color: color(stop.color, '#000000'),
        };
      },
    ) as Extract<Fill, { type: 'linear' }>['stops'];
    return saved.type === 'linear'
      ? { type: 'linear', rotation: number(saved.rotation, 0, 360, 0), stops }
      : { type: 'radial', stops };
  }
  return { type: 'solid', color: color(saved.color, '#000000') };
}
function logo(value: unknown): LogoOptions | null {
  const saved = object(value);
  if (
    typeof saved.src !== 'string' ||
    !/^data:image\/(?:png|jpeg|webp|svg\+xml)(?:;base64)?,/i.test(saved.src) ||
    new TextEncoder().encode(saved.src).byteLength > maxStoredLogoBytes
  )
    return null;
  return {
    src: saved.src,
    aspectRatio: number(
      saved.aspectRatio,
      Number.MIN_VALUE,
      Number.MAX_VALUE,
      1,
    ),
    size: number(saved.size, 0.1, 0.3, 0.16),
    padding: number(saved.padding, 0, 4, 1, true),
    clearModules:
      typeof saved.clearModules === 'boolean' ? saved.clearModules : true,
  };
}
/** Construct a whitelist at every read/write boundary; stored payloads are ignored. */
export function readPreferences(value: unknown): Preferences {
  const saved = object(value),
    design = object(saved.design),
    body = object(design.body),
    frame = object(design.cornerFrame),
    dot = object(design.cornerDot),
    background = object(design.background),
    options = object(saved.exportOptions);
  return {
    activeKind: choice<PayloadKind>(
      saved.activeKind,
      ['text', 'wifi', 'contact', 'email', 'phone', 'sms'],
      'text',
    ),
    exportOptions: {
      format: choice(options.format, ['png', 'svg'], 'png'),
      sizePx: number(options.sizePx, 64, 8192, 1024, true),
      ...(options.customSize === true && { customSize: true }),
    },
    design: {
      errorCorrection: choice(
        design.errorCorrection,
        ['L', 'M', 'Q', 'H'],
        'M',
      ),
      margin: number(design.margin, 0, 10, 4, true),
      body: {
        shape: choice(
          body.shape,
          ['square', 'rounded', 'dot', 'diamond', 'fluid'],
          'square',
        ),
        fill: fill(body.fill),
      },
      cornerFrame: {
        shape: choice(frame.shape, ['square', 'rounded', 'circle'], 'square'),
        color:
          frame.color === null || frame.color === undefined
            ? null
            : color(frame.color, '#000000'),
      },
      cornerDot: {
        shape: choice(
          dot.shape,
          ['square', 'rounded', 'circle', 'diamond'],
          'square',
        ),
        color:
          dot.color === null || dot.color === undefined
            ? null
            : color(dot.color, '#000000'),
      },
      background: {
        color: color(background.color, '#ffffff'),
        transparent: background.transparent === true,
      },
      logo: logo(design.logo),
    },
  };
}
export function isDefaultDesign(design: QrDesign): boolean {
  return JSON.stringify(design) === JSON.stringify(DEFAULT_DESIGN);
}

function savedPreferences(value: StoredPreferences): StoredPreferences {
  const saved = readPreferences(value);
  // Omit the default design so Reset design removes the stored customization.
  return {
    ...saved,
    design: isDefaultDesign(saved.design) ? undefined : saved.design,
  };
}
export function migratePreferences(value: unknown, version: number) {
  return readPreferences(version > 1 ? undefined : value);
}
/** Storage denial, malformed JSON and quota exhaustion must not interrupt editing. */
export function createPreferencesStorage() {
  let previous: StoredPreferences | undefined;
  const storage: PersistStorage<StoredPreferences> = {
    getItem(key) {
      previous = undefined;
      try {
        const value = localStorage.getItem(key);
        return value
          ? (JSON.parse(value) as StorageValue<StoredPreferences>)
          : null;
      } catch {
        return null;
      }
    },
    setItem(key, { state, version }) {
      if (
        previous?.design === state.design &&
        previous?.exportOptions === state.exportOptions &&
        previous?.activeKind === state.activeKind
      )
        return;
      previous = state;
      try {
        localStorage.setItem(
          key,
          JSON.stringify({ state: savedPreferences(state), version }),
        );
      } catch {
        /* Keep preferences in memory when storage is unavailable. */
      }
    },
    removeItem(key) {
      previous = undefined;
      try {
        localStorage.removeItem(key);
      } catch {
        /* Storage may be disabled. */
      }
    },
  };
  return {
    storage,
    remember(state?: Preferences) {
      previous = state && selectPreferences(state);
    },
  };
}
