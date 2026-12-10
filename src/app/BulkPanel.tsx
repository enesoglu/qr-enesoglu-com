import { useEffect, useMemo, useRef, useState } from 'react';
import {
  parseBatchInput,
  createBatchZip,
  fitsBatchInput,
  MAX_INPUT_BYTES,
  inputSizeMessage,
} from '../core/batch';
import { RadioGroup } from '../components/Controls';
import { createBatchRasterizer } from '../core/export/png';
import { renderSvg } from '../core/render';
import { errorMessage, useAppStore } from './store';
import { ExportOptions, validPngSize } from './ExportOptions';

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
    setMode,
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
  const preview = useMemo(() => {
    try {
      return parsed.rows[0]
        ? {
            svg: renderSvg(parsed.rows[0].data, design, { sizePx: 160 }),
            error: '',
          }
        : { svg: '', error: '' };
    } catch (error) {
      return { svg: '', error: errorMessage(error) };
    }
  }, [parsed, design]);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [message, setMessage] = useState('');
  const controller = useRef<AbortController | null>(null);
  const uploadRequest = useRef(0);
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
    try {
      const extension = /\.(csv|tsv|txt)$/i.exec(file.name)?.[1].toLowerCase();
      if (!extension) throw new Error('Choose a CSV, TSV or TXT file.');
      if (file.size > MAX_INPUT_BYTES) throw new Error(inputSizeMessage);
      const text = await file.text();
      if (token === uploadRequest.current && !controller.current) {
        if (!fitsBatchInput(text)) throw new Error(inputSizeMessage);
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
    setMessage('Generating codes…');
    const rasterizer = createBatchRasterizer(aborter.signal);
    try {
      const blob = await createBatchZip(parsed.rows, {
        ...exportOptions,
        render: (data) => renderSvg(data, design),
        rasterize: rasterizer.rasterize,
        signal: aborter.signal,
        onProgress: (done, total) => {
          if (controller.current === aborter) setProgress({ done, total });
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
      }
    }
  }
  return (
    <section className="panel bulk-panel">
      <h2>Bulk</h2>
      <fieldset disabled={!!progress}>
        <RadioGroup
          label="Input format"
          value={bulkFormat}
          options={['Plain text', 'CSV', 'TSV']}
          onChange={setBulkFormat}
        />
        {bulkFormat !== 'Plain text' && (
          <label>
            <input
              type="checkbox"
              checked={bulkHasHeader}
              onChange={(event) => setBulkHasHeader(event.target.checked)}
            />
            First row is a header
          </label>
        )}
      </fieldset>
      <label className="field">
        {bulkFormat === 'Plain text'
          ? 'One item per line'
          : 'Data in the first column, optional filename in the second'}
        <textarea
          rows={8}
          value={bulkInput}
          disabled={!!progress}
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
      <label
        className="drop-zone"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void upload(event.dataTransfer.files[0]);
        }}
      >
        Upload CSV, TSV or TXT, or drop a file here
        <input
          aria-label="Upload CSV, TSV or TXT"
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
          disabled={!!progress}
          onChange={(event) => {
            void upload(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </label>
      <p role="status">
        {pending
          ? 'Checking input…'
          : `${parsed.rows.length} ${parsed.rows.length === 1 ? 'code' : 'codes'}, ${errorCount} ${errorCount === 1 ? 'error' : 'errors'}`}
      </p>
      {!!parsed.errors.length && (
        <ul>
          {parsed.errors.map((error, index) => (
            <li key={index}>
              Line {error.line}: {error.message}
            </li>
          ))}
        </ul>
      )}
      {!!parsed.omittedErrors && (
        <p>{parsed.omittedErrors} additional errors.</p>
      )}
      {parsed.blockingError && <p role="alert">{parsed.blockingError}</p>}
      <div className="bulk-design">
        {preview.svg && (
          <img
            width="160"
            height="160"
            alt="First bulk code preview"
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(preview.svg)}`}
          />
        )}
        <p>Uses your current Single design.</p>
        {preview.error && <p role="status">{preview.error}</p>}
        <button
          type="button"
          disabled={!!progress}
          onClick={() => setMode('Single')}
        >
          Edit design
        </button>
      </div>
      <fieldset disabled={!!progress}>
        <legend>Export options</legend>
        <ExportOptions />
      </fieldset>
      <button
        className="primary"
        disabled={
          !!progress ||
          pending ||
          !!parsed.blockingError ||
          !parsed.rows.length ||
          (exportOptions.format === 'png' &&
            !validPngSize(exportOptions.sizePx))
        }
        onClick={() => void generate()}
      >
        Generate ZIP
      </button>
      {progress && (
        <div>
          <label>
            Generation progress{' '}
            <progress max={progress.total} value={progress.done} />
          </label>
          <p>
            {progress.done} / {progress.total}
          </p>
          <button
            onClick={() => {
              controller.current?.abort();
              setMessage('Cancelling…');
            }}
          >
            Cancel
          </button>
        </div>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
