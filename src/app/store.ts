import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_DESIGN } from '../core/defaults';
import {
  isDefaultDesign,
  preferencesKey,
  createPreferencesStorage,
  readPreferences,
  selectPreferences,
  migratePreferences,
  type Preferences,
  type StoredPreferences,
} from './preferences';
import {
  createEmptyPayload,
  encodePayload,
  validatePayload,
} from '../core/payloads';
import { QrDataTooLongError, renderSvg } from '../core/render';
import type {
  BatchInputFormat,
  Payload,
  PayloadKind,
  QrDesign,
  LogoOptions,
} from '../core/types';

export const kinds: PayloadKind[] = [
  'text',
  'wifi',
  'contact',
  'email',
  'phone',
  'sms',
];
export const kindLabels = {
  text: 'Text',
  wifi: 'Wi-Fi',
  contact: 'Contact',
  email: 'Email',
  phone: 'Phone',
  sms: 'SMS',
};
export function defaultDesign(): QrDesign {
  return structuredClone(DEFAULT_DESIGN);
}
interface AppState {
  bulkInput: string;
  setBulkInput: (bulkInput: string) => void;
  bulkFormat: BatchInputFormat;
  setBulkFormat: (format: BatchInputFormat) => void;
  bulkHasHeader: boolean;
  setBulkHasHeader: (hasHeader: boolean) => void;
  payloads: Record<PayloadKind, Payload>;
  activeKind: PayloadKind;
  design: QrDesign;
  previousDesign: QrDesign | null;
  /** True from the upload that raised the level until a level is chosen. */
  logoLevelRaised: boolean;
  exportOptions: Preferences['exportOptions'];
  mode: 'Single' | 'Bulk';
  editingBulkDesign: boolean;
  setKind: (kind: PayloadKind) => void;
  updatePayload: (field: string, value: string | boolean) => void;
  setDesign: (design: QrDesign) => void;
  setExport: (options: Partial<AppState['exportOptions']>) => void;
  setMode: (mode: AppState['mode']) => void;
  editBulkDesign: () => void;
  setLogo: (logo: LogoOptions | null) => boolean;
  resetDesign: () => void;
  undoResetDesign: () => void;
}
export function createAppStore() {
  const preferences = createPreferencesStorage();
  return create<AppState>()(
    persist<AppState, [], [], StoredPreferences>(
      (set) => ({
        bulkInput: '',
        setBulkInput: (bulkInput) => set({ bulkInput }),
        bulkFormat: 'Plain text',
        setBulkFormat: (bulkFormat) => set({ bulkFormat }),
        bulkHasHeader: false,
        setBulkHasHeader: (bulkHasHeader) => set({ bulkHasHeader }),
        payloads: {
          text: { kind: 'text', text: 'https://example.com' },
          wifi: createEmptyPayload('wifi'),
          contact: createEmptyPayload('contact'),
          email: createEmptyPayload('email'),
          phone: createEmptyPayload('phone'),
          sms: createEmptyPayload('sms'),
        },
        activeKind: 'text',
        design: defaultDesign(),
        previousDesign: null,
        logoLevelRaised: false,
        exportOptions: { format: 'png', sizePx: 1024 },
        mode: 'Single',
        editingBulkDesign: false,
        setKind: (activeKind) => set({ activeKind }),
        updatePayload: (field, value) =>
          set((state) => ({
            payloads: {
              ...state.payloads,
              [state.activeKind]: {
                ...state.payloads[state.activeKind],
                [field]: value,
              },
            },
          })),
        setDesign: (design) =>
          set((state) => ({
            design,
            previousDesign: null,
            // Choosing another error correction level dismisses the note
            // about the level a logo upload raised.
            logoLevelRaised:
              design.errorCorrection === state.design.errorCorrection
                ? state.logoLevelRaised
                : false,
          })),
        setExport: (options) =>
          set((state) => ({
            exportOptions: { ...state.exportOptions, ...options },
          })),
        setMode: (mode) => set({ mode, editingBulkDesign: false }),
        editBulkDesign: () => set({ mode: 'Single', editingBulkDesign: true }),
        setLogo: (logo) => {
          let raised = false;
          set((state) => {
            // Only a new image raises the level. Resizing keeps the chosen one.
            raised =
              !!logo &&
              logo.src !== state.design.logo?.src &&
              ['L', 'M'].includes(state.design.errorCorrection);
            return {
              design: {
                ...state.design,
                logo,
                errorCorrection: raised ? 'H' : state.design.errorCorrection,
              },
              previousDesign: null,
              logoLevelRaised: raised,
            };
          });
          return raised;
        },
        resetDesign: () =>
          set((state) =>
            // Resetting a design that is already the default must keep the
            // earlier undo target instead of replacing it with the default.
            isDefaultDesign(state.design)
              ? {}
              : {
                  previousDesign: structuredClone(state.design),
                  design: defaultDesign(),
                },
          ),
        undoResetDesign: () =>
          set((state) =>
            state.previousDesign
              ? { design: state.previousDesign, previousDesign: null }
              : state,
          ),
      }),
      {
        name: preferencesKey,
        version: 1,
        storage: preferences.storage,
        partialize: selectPreferences,
        onRehydrateStorage: () => preferences.remember,
        migrate: migratePreferences,
        merge: (saved, current) => ({ ...current, ...readPreferences(saved) }),
      },
    ),
  );
}
export const useAppStore = createAppStore();
export function errorMessage(error: unknown): string {
  if (error instanceof QrDataTooLongError)
    return 'Content is too long. Shorten it or choose a lower error correction level.';
  return error instanceof Error
    ? error.message
    : 'Unable to generate a QR code.';
}
export function encodedData(state: Pick<AppState, 'payloads' | 'activeKind'>) {
  try {
    const payload = state.payloads[state.activeKind];
    const issues = validatePayload(payload);
    return {
      data: issues.length ? '' : encodePayload(payload),
      error: issues.length
        ? 'Complete the content fields to generate a QR code.'
        : '',
    };
  } catch (error) {
    return { data: '', error: errorMessage(error) };
  }
}
export function previewSvg(
  state: Pick<AppState, 'payloads' | 'activeKind' | 'design'>,
) {
  const encoded = encodedData(state);
  if (!encoded.data) return { svg: '', error: encoded.error, tooLong: false };
  try {
    return {
      svg: renderSvg(encoded.data, state.design, { sizePx: 320 }),
      error: '',
      tooLong: false,
    };
  } catch (error) {
    return {
      svg: '',
      error: errorMessage(error),
      // The message tells the user to lower the level, so the design rows
      // must stay reachable while it shows.
      tooLong: error instanceof QrDataTooLongError,
    };
  }
}
