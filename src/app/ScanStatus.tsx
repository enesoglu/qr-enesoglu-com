import { useEffect, useState } from 'react';
import { CheckIcon, WarningIcon } from '../components/Icons';
import { previewScanSize } from '../core/export/scan-analysis';
import type { ScanResult } from '../core/types';
import { errorMessage } from './store';

export function ScanStatus({
  svg,
  expected,
  pngSize,
}: {
  svg: string;
  expected: string;
  pngSize?: number;
}) {
  const checksPngSize = pngSize !== undefined && pngSize <= previewScanSize;
  const size = checksPngSize ? pngSize : previewScanSize;
  const [checked, setChecked] = useState<{
    svg: string;
    expected: string;
    size: number;
    result: ScanResult;
  } | null>(null);
  useEffect(() => {
    if (!svg) return;
    let current = true;
    const timer = setTimeout(() => {
      void import('../core/export/scan')
        .then(({ checkScannability }) => checkScannability(svg, expected, size))
        .then((result) => {
          if (current) setChecked({ svg, expected, size, result });
        })
        .catch((error: unknown) => {
          if (current)
            setChecked({
              svg,
              expected,
              size,
              result: {
                decodable: false,
                matches: false,
                contrastRatio: 0,
                warnings: [errorMessage(error)],
              },
            });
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
      {state === 'warn' && result?.warnings[0] && (
        <p className="scan-status-note">{result.warnings[0]}</p>
      )}
      {!!result?.warnings.length && (
        <details className="scan-status-details">
          <summary
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.currentTarget.parentElement?.removeAttribute('open');
                event.stopPropagation();
              }
            }}
          >
            All scan warnings ({result.warnings.length})
          </summary>
          <ul>
            {result.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
