import { RadioGroup } from '../components/Controls';
import { useAppStore } from './store';

const pngPresets = [512, 1024, 2048, 4096];

export function validPngSize(size: number) {
  return Number.isInteger(size) && size >= 64 && size <= 8192;
}
export function ExportOptions() {
  const { exportOptions, setExport } = useAppStore();
  const customSize =
    exportOptions.customSize || !pngPresets.includes(exportOptions.sizePx);
  const validSize = validPngSize(exportOptions.sizePx);
  return (
    <>
      <RadioGroup
        label="Format"
        value={exportOptions.format}
        options={['png', 'svg']}
        onChange={(format) => setExport({ format })}
      />
      {exportOptions.format === 'png' && (
        <>
          <label className="field">
            PNG size
            <select
              value={customSize ? 'custom' : exportOptions.sizePx}
              onChange={(event) => {
                const customSize = event.target.value === 'custom';
                setExport({
                  customSize,
                  sizePx: customSize ? 1500 : Number(event.target.value),
                });
              }}
            >
              {pngPresets.map((size) => (
                <option key={size} value={size}>
                  {size} × {size}
                </option>
              ))}
              <option value="custom">Custom</option>
            </select>
          </label>
          {customSize && (
            <label className="field">
              Size in pixels
              <input
                type="number"
                min={64}
                max={8192}
                step={1}
                value={exportOptions.sizePx || ''}
                aria-invalid={!validSize}
                onChange={(event) =>
                  setExport({
                    sizePx: Number(event.target.value),
                    customSize: true,
                  })
                }
              />
            </label>
          )}
          {!validSize && (
            <small role="status">Choose a whole number from 64 to 8192.</small>
          )}
        </>
      )}
    </>
  );
}
