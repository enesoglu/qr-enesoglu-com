import { useEffect, useState } from 'react';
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
  return (
    <div className="scan-status">
      <p role="status">
        {svg && (checksPngSize ? `${size} px PNG scan · ` : 'Preview scan · ')}
        <span>
          {!svg
            ? 'Enter valid content to check scanning.'
            : !result
              ? 'Checking scan…'
              : result.matches && result.decodable && !result.warnings.length
                ? 'Scannable'
                : `May not scan${result.warnings[0] ? ` · ${result.warnings[0]}` : ''}`}
        </span>
      </p>
      {!!result?.warnings.length && (
        <details>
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
