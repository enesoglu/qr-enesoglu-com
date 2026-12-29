import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Checkbox, FileDropZone, RadioGroup } from '../components/Controls';
import { WarningIcon } from '../components/Icons';
import {
  createBatchZip,
  fitsBatchInput,
  inputSizeMessage,
  MAX_INPUT_BYTES,
  parseBatchInput,
} from '../core/batch';
import { createBatchRasterizer } from '../core/export/png';
import { renderSvg } from '../core/render';
import {
  ExportOptions,
  formatExportSummary,
  validPngSize,
} from './ExportOptions';
import { cropSvgMarginForDisplay } from './PreviewCard';
import { errorMessage, useAppStore } from './store';

const MAX_PREVIEW_TILES = 8;

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export function BulkPanel() {
  const {
    bulkInput,
    setBulkInput,
    bulkFormat,
    setBulkFormat,
    bulkHasHeader,
    setBulkHasHeader,
    design,
    exportOptions,
    editBulkDesign,
  } = useAppStore();
  const [settledInput, setSettledInput] = useState(bulkInput);
  useEffect(() => {
    const timer = setTimeout(() => setSettledInput(bulkInput), 100);
    return () => clearTimeout(timer);
  }, [bulkInput]);
  const pending = settledInput !== bulkInput;
  const parsed = useMemo(
    () =>
      parseBatchInput(settledInput, {
        format: bulkFormat,
        hasHeader: bulkHasHeader,
      }),
    [settledInput, bulkFormat, bulkHasHeader],
  );
  const errorCount =
    parsed.errors.length +
    (parsed.omittedErrors ?? 0) +
    Number(!!parsed.blockingError);

  const previews = useMemo(
    () =>
      parsed.rows.slice(0, MAX_PREVIEW_TILES).map((row) => {
        try {
          return {
            svg: renderSvg(row.data, design, { sizePx: 160 }),
            error: '',
          };
        } catch (error) {
          return { svg: '', error: errorMessage(error) };
        }
      }),
    [parsed.rows, design],
  );

  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [announcedProgress, setAnnouncedProgress] = useState('');
  const [message, setMessage] = useState('');
  const invalidPngSize =
    exportOptions.format === 'png' && !validPngSize(exportOptions.sizePx);
  const [showExport, setShowExport] = useState(invalidPngSize);
  const exportOpen = showExport || invalidPngSize;
  const bulkId = useId();
  const exportDrawerId = `${bulkId}-export`;
  const exportSummary = formatExportSummary(exportOptions);
  const controller = useRef<AbortController | null>(null);
  const uploadRequest = useRef(0);
  const lastAnnouncedAt = useRef(0);

  useEffect(
    () => () => {
      controller.current?.abort();
      controller.current = null;
      uploadRequest.current++;
    },
    [],
  );

  async function upload(file?: File) {
    if (!file || controller.current) return;
    const token = ++uploadRequest.current;
    setMessage('Reading file…');
    try {
      const extension = /\.(csv|tsv|txt)$/i.exec(file.name)?.[1].toLowerCase();
      if (!extension) throw new Error('Choose a CSV, TSV or TXT file.');
      if (file.size > MAX_INPUT_BYTES) throw new Error(inputSizeMessage);
      const [text] = await Promise.all([file.text(), nextTick()]);
      if (token === uploadRequest.current && !controller.current) {
        if (!fitsBatchInput(text)) throw new Error(inputSizeMessage);
        // Other encodings decode to U+FFFD and would end up inside the codes.
        if (text.includes('\uFFFD'))
          throw new Error('The file is not UTF-8. Save it as UTF-8 and retry.');
        setBulkFormat(
          extension === 'csv'
            ? 'CSV'
            : extension === 'tsv'
              ? 'TSV'
              : 'Plain text',
        );
        setBulkHasHeader(false);
        setBulkInput(text);
        setMessage('File loaded.');
      }
    } catch (error) {
      await nextTick();
      if (token === uploadRequest.current) setMessage(errorMessage(error));
    }
  }

  async function generate() {
    if (
      controller.current ||
      pending ||
      parsed.blockingError ||
      !parsed.rows.length
    )
      return;
    uploadRequest.current++;
    const aborter = new AbortController();
    controller.current = aborter;
    setProgress({ done: 0, total: parsed.rows.length });
    lastAnnouncedAt.current = Date.now();
    setAnnouncedProgress(`Generating codes: 0 of ${parsed.rows.length}`);
    setMessage('');
    const rasterizer = createBatchRasterizer(aborter.signal);
    try {
      const blob = await createBatchZip(parsed.rows, {
        ...exportOptions,
        render: (data) =>
          renderSvg(
            data,
            design,
            exportOptions.format === 'png'
              ? { sizePx: exportOptions.sizePx }
              : undefined,
          ),
        rasterize: rasterizer.rasterize,
        signal: aborter.signal,
        onProgress: (done, total) => {
          if (controller.current !== aborter) return;
          setProgress({ done, total });
          const now = Date.now();
          if (done === total || now - lastAnnouncedAt.current >= 950) {
            lastAnnouncedAt.current = now;
            setAnnouncedProgress(`Generating codes: ${done} of ${total}`);
          }
        },
      });
      if (aborter.signal.aborted || controller.current !== aborter) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `qr-codes-${Date.now()}.zip`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(
        'ZIP download ready. Any generation errors are listed in errors.txt inside the ZIP.',
      );
    } catch (error) {
      if (controller.current === aborter)
        setMessage(
          aborter.signal.aborted
            ? 'Generation cancelled.'
            : errorMessage(error),
        );
    } finally {
      rasterizer.dispose();
      if (controller.current === aborter) {
        controller.current = null;
        setProgress(null);
        setAnnouncedProgress('');
      }
    }
  }

  const tileCount = progress
    ? Math.min(MAX_PREVIEW_TILES, progress.total)
    : Math.max(4, previews.length);
  const completedTiles = progress
    ? progress.total <= MAX_PREVIEW_TILES
      ? progress.done
      : progress.done >= progress.total
        ? MAX_PREVIEW_TILES
        : Math.min(
            MAX_PREVIEW_TILES - 1,
            Math.floor((progress.done / progress.total) * MAX_PREVIEW_TILES),
          )
    : previews.length;

  const hasInputErrors = Boolean(parsed.errors.length || parsed.blockingError);
  const textareaDescribedBy =
    [
      parsed.errors.length ? `${bulkId}-errors` : '',
      parsed.omittedErrors ? `${bulkId}-omitted` : '',
      parsed.blockingError ? `${bulkId}-blocking` : '',
    ]
      .filter(Boolean)
      .join(' ') || undefined;

  return (
    <section className="bulk-panel" aria-label="Bulk QR codes">
      <div className="bulk-hero">
        <div className="bulk-hero-main">
          <span className="hero-eyebrow">
            {progress
              ? 'Generating codes'
              : pending
                ? 'Checking input…'
                : 'Bulk codes'}
          </span>
          <h2 className="bulk-headline">
            {progress
              ? `${progress.done} of ${progress.total}`
              : `${parsed.rows.length} ${parsed.rows.length === 1 ? 'code' : 'codes'}`}
          </h2>
          {progress && (
            <progress
              className="bulk-progress-bar"
              max={progress.total}
              value={progress.done}
              aria-label="Generation progress"
            />
          )}
          <p
            className={
              !progress && (errorCount > 0 || pending)
                ? `status-line${errorCount > 0 ? ' status-line--error' : ''}`
                : 'sr-only'
            }
            role="status"
          >
            {progress
              ? ''
              : pending
                ? 'Checking input…'
                : `${parsed.rows.length} ${parsed.rows.length === 1 ? 'code' : 'codes'}, ${errorCount} ${errorCount === 1 ? 'error' : 'errors'}`}
          </p>
          <p
            className="sr-only"
            aria-live="polite"
            aria-atomic="true"
            data-bulk-progress="true"
          >
            {announcedProgress}
          </p>
        </div>
        {progress && (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              controller.current?.abort();
              setMessage('Cancelling…');
            }}
          >
            Cancel
          </button>
        )}
      </div>

      <fieldset className="bulk-format-bar" disabled={!!progress}>
        <RadioGroup
          label="Input format"
          compact
          value={bulkFormat}
          options={['Plain text', 'CSV', 'TSV'] as const}
          onChange={setBulkFormat}
        />
        {bulkFormat !== 'Plain text' && (
          <Checkbox
            label="First row is a header"
            checked={bulkHasHeader}
            disabled={!!progress}
            onChange={setBulkHasHeader}
          />
        )}
      </fieldset>

      <div className="bulk-workspace">
        <div className="bulk-left">
          <label className="brand-field">
            <span className="brand-field-label">
              {bulkFormat === 'Plain text'
                ? 'One item per line'
                : 'Data in the first column, optional filename in the second'}
            </span>
            <textarea
              className="brand-textarea bulk-textarea"
              rows={8}
              value={bulkInput}
              disabled={!!progress}
              aria-invalid={hasInputErrors}
              aria-describedby={textareaDescribedBy}
              placeholder={
                bulkFormat === 'Plain text'
                  ? 'enesoglu.com\nqr.enesoglu.com'
                  : 'https://enesoglu.com,home'
              }
              onChange={(event) => {
                uploadRequest.current++;
                if (!fitsBatchInput(event.target.value)) {
                  setMessage(inputSizeMessage);
                  return;
                }
                setMessage('');
                setBulkInput(event.target.value);
              }}
            />
          </label>

          {!!parsed.errors.length && (
            <ul className="bulk-errors" id={`${bulkId}-errors`}>
              {parsed.errors.map((error, index) => (
                <li className="bulk-error-item" key={index}>
                  <WarningIcon />
                  <span>
                    Line {error.line}: {error.message}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {!!parsed.omittedErrors && (
            <p className="field-error" id={`${bulkId}-omitted`}>
              <WarningIcon />
              <span>{parsed.omittedErrors} additional errors.</span>
            </p>
          )}
          {parsed.blockingError && (
            <p className="field-error" id={`${bulkId}-blocking`} role="alert">
              <WarningIcon />
              <span>{parsed.blockingError}</span>
            </p>
          )}

          <div>
            <FileDropZone
              compact
              label="Upload CSV, TSV or TXT"
              buttonLabel="Upload a CSV, TSV or TXT file"
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
              disabled={!!progress}
              onFile={(file) => void upload(file)}
            />
          </div>
        </div>

        <div className="bulk-right">
          <div className="bulk-grid" role="group" aria-label="Bulk QR previews">
            {Array.from({ length: tileCount }, (_, index) => {
              const preview = previews[index];
              if (progress) {
                if (index < completedTiles && preview?.svg) {
                  return (
                    <div className="bulk-tile" key={index}>
                      <img
                        width="160"
                        height="160"
                        alt={index === 0 ? 'First bulk code preview' : ''}
                        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(cropSvgMarginForDisplay(preview.svg))}`}
                      />
                    </div>
                  );
                }
                const isActive = index === completedTiles;
                return (
                  <div className="bulk-tile bulk-tile--slot" key={index}>
                    <span
                      className={`bulk-tile-dot${isActive ? ' bulk-tile-dot--active' : ''}`}
                      aria-hidden="true"
                    />
                  </div>
                );
              }
              if (preview?.svg) {
                return (
                  <div className="bulk-tile" key={index}>
                    <img
                      width="160"
                      height="160"
                      alt={index === 0 ? 'First bulk code preview' : ''}
                      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(cropSvgMarginForDisplay(preview.svg))}`}
                    />
                  </div>
                );
              }
              return (
                <div className="bulk-tile bulk-tile--slot" key={index}>
                  <span className="bulk-tile-dot" aria-hidden="true" />
                </div>
              );
            })}
          </div>

          <div className="bulk-design-note">
            <span>Uses your current single design.</span>
            <button
              type="button"
              className="btn-text"
              disabled={!!progress}
              onClick={editBulkDesign}
            >
              Edit design
            </button>
          </div>
          <p
            className={previews[0]?.error ? 'field-error' : 'sr-only'}
            role="status"
          >
            {previews[0]?.error && <WarningIcon />}
            <span>{previews[0]?.error ?? ''}</span>
          </p>

          <div className="bulk-export-row">
            <button
              type="button"
              className="btn-primary"
              disabled={
                !!progress ||
                pending ||
                !!parsed.blockingError ||
                !parsed.rows.length ||
                invalidPngSize
              }
              onClick={() => void generate()}
            >
              Generate ZIP
            </button>
            <button
              type="button"
              className="btn-summary-toggle"
              aria-label={`Export options, ${exportSummary}`}
              aria-expanded={exportOpen}
              aria-controls={exportDrawerId}
              disabled={!!progress}
              onClick={() =>
                setShowExport((open) => (invalidPngSize ? true : !open))
              }
            >
              {exportSummary}
            </button>
          </div>

          <fieldset
            id={exportDrawerId}
            className="bulk-export-drawer"
            disabled={!!progress}
            hidden={!exportOpen}
          >
            <legend className="sr-only">Export options</legend>
            <ExportOptions onEdit={() => setShowExport(true)} />
          </fieldset>

          <p className={message ? 'status-line' : 'sr-only'} role="status">
            {message}
          </p>
        </div>
      </div>
    </section>
  );
}
