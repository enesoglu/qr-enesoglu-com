import { useId } from 'react';
import { RadioGroup } from '../components/Controls';
import { ChevronDownIcon, WarningIcon } from '../components/Icons';
import type { Preferences } from './preferences';
import { useAppStore } from './store';

const pngPresets = [512, 1024, 2048, 4096];

export const pngSizeError = 'Choose a whole number from 64 to 8192.';

export function validPngSize(size: number) {
  return Number.isInteger(size) && size >= 64 && size <= 8192;
}

export function formatExportSummary(
  exportOptions: Preferences['exportOptions'],
): string {
  return exportOptions.format === 'svg'
    ? 'SVG'
    : `PNG, ${exportOptions.sizePx} px`;
}

export function ExportOptions({ onEdit }: { onEdit?: () => void }) {
  const { exportOptions, setExport } = useAppStore();
  const errorId = useId();
  const customSize =
    exportOptions.customSize || !pngPresets.includes(exportOptions.sizePx);
  const validSize = validPngSize(exportOptions.sizePx);
  const showSizeError = exportOptions.format === 'png' && !validSize;
  const updateExport = (options: Partial<Preferences['exportOptions']>) => {
    onEdit?.();
    setExport(options);
  };
  return (
    <>
      <RadioGroup
        label="File"
        variant="radio"
        value={exportOptions.format}
        options={['png', 'svg'] as const}
        formatLabel={(option) => option.toUpperCase()}
        onChange={(format) => updateExport({ format })}
      />
      {exportOptions.format === 'png' && (
        <>
          <label className="brand-field">
            <span className="brand-field-label">Size</span>
            <span className="select-wrap">
              <select
                className="brand-select"
                value={customSize ? 'custom' : exportOptions.sizePx}
                onChange={(event) => {
                  const isCustom = event.target.value === 'custom';
                  updateExport({
                    customSize: isCustom,
                    sizePx: isCustom ? 1500 : Number(event.target.value),
                  });
                }}
              >
                {pngPresets.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
                <option value="custom">Custom</option>
              </select>
              <ChevronDownIcon className="select-chevron" />
            </span>
          </label>
          {customSize && (
            <label className="brand-field">
              <span className="brand-field-label">Size in pixels</span>
              <input
                className="brand-input"
                type="number"
                min={64}
                max={8192}
                step={1}
                value={exportOptions.sizePx || ''}
                aria-invalid={!validSize}
                aria-describedby={!validSize ? errorId : undefined}
                onChange={(event) =>
                  updateExport({
                    sizePx: Number(event.target.value),
                    customSize: true,
                  })
                }
              />
            </label>
          )}
        </>
      )}
      <p
        className={showSizeError ? 'field-error' : 'sr-only'}
        id={errorId}
        role="status"
      >
        {showSizeError && <WarningIcon />}
        <span>{showSizeError ? pngSizeError : ''}</span>
      </p>
    </>
  );
}
