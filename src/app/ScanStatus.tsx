import { useEffect, useState } from 'react';
import { CheckIcon, WarningIcon } from '../components/Icons';
import { previewScanSize } from '../core/export/scan-analysis';
import type { ScanResult } from '../core/types';
import { errorMessage } from './store';

interface Checked {
  svg: string;
  expected: string;
  size: number;
  result: ScanResult;
}

/** The newest scan, shared by the badge and the reasons below it. */
let scanRun: {
  svg: string;
  expected: string;
  size: number;
  result: Promise<ScanResult>;
} | null = null;

function checkScan(
  svg: string,
  expected: string,
  size: number,
): Promise<ScanResult> {
  if (
    scanRun &&
    scanRun.svg === svg &&
    scanRun.expected === expected &&
    scanRun.size === size
  )
    return scanRun.result;
  const result = import('../core/export/scan')
    .then(({ checkScannability }) => checkScannability(svg, expected, size))
    .catch((error: unknown): ScanResult => ({
      decodable: false,
      matches: false,
      contrastRatio: 0,
      warnings: [errorMessage(error)],
    }));
  scanRun = { svg, expected, size, result };
  return result;
}

export function useScanCheck(
  svg: string,
  expected: string,
  pngSize?: number,
): {
  state: 'idle' | 'checking' | 'ok' | 'warn';
  result: ScanResult | null;
  checksPngSize: boolean;
  size: number;
} {
  const checksPngSize = pngSize !== undefined && pngSize <= previewScanSize;
  const size = checksPngSize ? pngSize : previewScanSize;
  const [checked, setChecked] = useState<Checked | null>(null);
  useEffect(() => {
    if (!svg) return;
    let current = true;
    const timer = setTimeout(() => {
      void checkScan(svg, expected, size).then((result) => {
        if (current) setChecked({ svg, expected, size, result });
      });
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [svg, expected, size]);

  const result =
    checked?.svg === svg &&
    checked.expected === expected &&
    checked.size === size
      ? checked.result
      : null;

  const isOk = Boolean(
    result && result.matches && result.decodable && !result.warnings.length,
  );
  const state = !svg ? 'idle' : !result ? 'checking' : isOk ? 'ok' : 'warn';
  return { state, result, checksPngSize, size };
}

/** The one live region: the short state is announced exactly once. */
function ScanRow({
  state,
  checksPngSize,
  size,
}: {
  state: 'checking' | 'ok' | 'warn';
  checksPngSize: boolean;
  size: number;
}) {
  return (
    <p
      role="status"
      className={`scan-status-row${state === 'warn' ? ' scan-status-row--warn' : ''}`}
    >
      {state === 'ok' && (
        <CheckIcon className="scan-status-icon" data-scan-icon="check" />
      )}
      {state === 'warn' && (
        <WarningIcon className="scan-status-icon" data-scan-icon="warning" />
      )}
      {state === 'checking' && (
        <span
          className="scan-status-dot"
          data-scan-icon="checking"
          aria-hidden="true"
        />
      )}
      <span className="sr-only">
        {checksPngSize ? `${size} px PNG scan · ` : 'Preview scan · '}
      </span>
      <span>
        {state === 'checking'
          ? 'Checking scan…'
          : state === 'ok'
            ? 'Scannable'
            : 'May not scan'}
      </span>
    </p>
  );
}

/** The reasons of a warning: plain text, never a second announcement. */
function ScanWarnings({ warnings }: { warnings: string[] }) {
  return (
    <>
      <p className="scan-status-note">{warnings[0]}</p>
      <details className="scan-status-details">
        <summary
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.currentTarget.parentElement?.removeAttribute('open');
              event.stopPropagation();
            }
          }}
        >
          All scan warnings ({warnings.length})
        </summary>
        <ul>
          {warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      </details>
    </>
  );
}

export function ScanStatus({
  svg,
  expected,
  pngSize,
}: {
  svg: string;
  expected: string;
  pngSize?: number;
}) {
  const { state, result, checksPngSize, size } = useScanCheck(
    svg,
    expected,
    pngSize,
  );

  if (state === 'idle') {
    return (
      <div className="scan-status" data-scan-state="idle">
        <p className="sr-only" role="status">
          Enter valid content to check scanning.
        </p>
      </div>
    );
  }

  return (
    <div className="scan-status" data-scan-state={state}>
      <ScanRow state={state} checksPngSize={checksPngSize} size={size} />
      {state === 'warn' && !!result?.warnings.length && (
        <ScanWarnings warnings={result.warnings} />
      )}
    </div>
  );
}

/** The short state beside the phone preview, above the export summary. */
export function ScanBadge({
  svg,
  expected,
  pngSize,
}: {
  svg: string;
  expected: string;
  pngSize?: number;
}) {
  const { state, checksPngSize, size } = useScanCheck(svg, expected, pngSize);
  if (state === 'idle') return null;
  return (
    <div className="scan-status" data-scan-state={state}>
      <ScanRow state={state} checksPngSize={checksPngSize} size={size} />
    </div>
  );
}

/** The reasons of a warning, below the phone preview at full width. */
export function ScanReasons({
  svg,
  expected,
  pngSize,
}: {
  svg: string;
  expected: string;
  pngSize?: number;
}) {
  const { state, result } = useScanCheck(svg, expected, pngSize);
  if (state !== 'warn' || !result?.warnings.length) return null;
  return (
    <div className="scan-status" data-scan-state={state}>
      <ScanWarnings warnings={result.warnings} />
    </div>
  );
}
