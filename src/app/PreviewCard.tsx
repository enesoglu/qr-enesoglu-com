import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { LockIcon, QrPlaceholderIcon, WarningIcon } from '../components/Icons';
import { validatePayload } from '../core/payloads';
import { svgToPngBlob } from '../core/export/png';
import { renderSvg } from '../core/render';
import type { Payload, PayloadIssue } from '../core/types';
import { LogoAdvice } from './LogoAdvice';
import { ExportOptions, pngSizeError, validPngSize } from './ExportOptions';
import { ScanStatus } from './ScanStatus';
import {
  encodedData,
  errorMessage,
  kindLabels,
  previewSvg,
  useAppStore,
} from './store';

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export function downloadFilename(
  kind: string,
  format: string,
  date = new Date(),
) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `qr-${kind}-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}.${format}`;
}

/**
 * Crops the quiet-zone margin from the preview SVG's viewBox so the card's own
 * padding controls the edge-to-code distance. Exported files and scan checks
 * still use the unmodified SVG with the full quiet zone.
 */
export function cropSvgMarginForDisplay(svg: string): string {
  const marginMatch = /data-qr-margin="(\d+)"/.exec(svg);
  const viewBoxMatch = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  if (!marginMatch || !viewBoxMatch) return svg;
  const margin = Number(marginMatch[1]);
  const extent = Number(viewBoxMatch[1]);
  const inner = extent - margin * 2;
  if (margin <= 0 || inner <= 0) return svg;
  return svg.replace(
    viewBoxMatch[0],
    `viewBox="${margin} ${margin} ${inner} ${inner}"`,
  );
}

/** Wrong fields are named beside the empty code, as the Wi-Fi panel does. */
const namedFields: Partial<Record<string, string>> = {
  email: 'email address',
  to: 'recipient email',
  website: 'website',
  phone: 'phone number',
  number: 'phone number',
};

export function emptyPreviewState(
  payload: Payload,
  fallbackError: string,
  issues: PayloadIssue[] = [],
): { icon: 'lock' | 'qr'; message: string } {
  if (payload.kind === 'wifi') {
    const noName = !payload.ssid.trim();
    const noPassword = payload.encryption !== 'nopass' && !payload.password;
    if (noName || noPassword)
      return {
        icon: noPassword ? 'lock' : 'qr',
        message: `Add the ${[noName && 'network name', noPassword && 'password'].filter(Boolean).join(' and ')} to see the code.`,
      };
  }
  const wrong = issues.find((issue) => namedFields[issue.field]);
  if (wrong)
    return {
      icon: 'qr',
      message: `Correct the ${namedFields[wrong.field]} to see the code.`,
    };
  if (payload.kind === 'text') {
    return {
      icon: 'qr',
      message: !payload.text.trim()
        ? 'Enter text or a URL to see the code.'
        : fallbackError || 'Enter text or a URL to see the code.',
    };
  }
  return {
    icon: 'qr',
    message: fallbackError || 'Complete the fields to see the code.',
  };
}

export function useQrPreview() {
  const state = useAppStore();
  const { payloads, activeKind, design, exportOptions } = state;
  const [rendered, setRendered] = useState(() => ({
    ...previewSvg(state),
    payloads,
    activeKind,
    design,
  }));
  // A message is about the image it was made for, so any change hides it.
  const [status, setStatus] = useState({
    text: '',
    payloads,
    activeKind,
    design,
    exportOptions,
  });
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  const message =
    status.payloads === payloads &&
    status.activeKind === activeKind &&
    status.design === design &&
    status.exportOptions === exportOptions
      ? status.text
      : '';

  function setMessage(text: string) {
    setStatus({ text, payloads, activeKind, design, exportOptions });
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(
      () =>
        setRendered({
          ...previewSvg({ payloads, activeKind, design }),
          payloads,
          activeKind,
          design,
        }),
      100,
    );
    return () => clearTimeout(timer);
  }, [payloads, activeKind, design]);

  const pending =
    rendered.payloads !== payloads ||
    rendered.activeKind !== activeKind ||
    rendered.design !== design;
  const validSize = validPngSize(exportOptions.sizePx);
  const ready =
    !!rendered.svg &&
    !pending &&
    !busy &&
    (exportOptions.format === 'svg' || validSize);
  const canCopy =
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function';
  const expected = encodedData({ payloads, activeKind }).data;
  let issues: PayloadIssue[] = [];
  try {
    issues = validatePayload(payloads[activeKind]);
  } catch {
    /* The encoded error explains unavailable core features. */
  }
  const emptyState = emptyPreviewState(
    payloads[activeKind],
    rendered.error,
    issues,
  );

  async function exportImage(copy = false) {
    if (!ready) return;
    setBusy(true);
    setMessage(copy ? 'Copying image…' : 'Preparing download…');
    try {
      const svg = renderSvg(
        expected,
        design,
        copy || exportOptions.format === 'png'
          ? { sizePx: exportOptions.sizePx }
          : undefined,
      );
      if (copy) {
        // Safari requires the clipboard write to start within the click event.
        const png = svgToPngBlob(svg, exportOptions.sizePx);
        void png.catch(() => {});
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': png }),
        ]);
        await nextTick();
        if (mounted.current) setMessage('Image copied.');
      } else {
        const blob =
          exportOptions.format === 'png'
            ? await svgToPngBlob(svg, exportOptions.sizePx)
            : new Blob([svg], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = downloadFilename(activeKind, exportOptions.format);
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        await nextTick();
        if (mounted.current) setMessage('Download ready.');
      }
    } catch (error) {
      await nextTick();
      if (mounted.current) setMessage(errorMessage(error));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return {
    rendered,
    pending,
    validSize,
    ready,
    canCopy,
    message,
    expected,
    emptyState,
    design,
    exportOptions,
    exportImage,
  };
}

export function PreviewSurface({
  svg,
  kindLabel,
  transparent,
  backgroundColor,
  margin,
  pending,
  emptyIcon,
}: {
  svg: string;
  kindLabel: string;
  transparent: boolean;
  backgroundColor: string;
  margin: number;
  pending: boolean;
  emptyIcon: 'lock' | 'qr';
}) {
  if (!svg) {
    return (
      <div
        className="preview-surface preview-surface--empty"
        aria-busy={pending}
      >
        {emptyIcon === 'lock' ? (
          <LockIcon className="empty-preview-icon" />
        ) : (
          <QrPlaceholderIcon className="empty-preview-icon" />
        )}
      </div>
    );
  }
  const displaySvg = cropSvgMarginForDisplay(svg);
  const surfaceStyle = {
    '--qr-margin': margin,
    ...(!transparent && backgroundColor.toLowerCase() !== '#ffffff'
      ? { backgroundColor }
      : {}),
  } as CSSProperties;
  return (
    <div
      className={`preview-surface${transparent ? ' preview-surface--checker' : ''}`}
      style={surfaceStyle}
      aria-busy={pending}
    >
      <img
        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(displaySvg)}`}
        width="340"
        height="340"
        alt={`QR code preview for ${kindLabel}`}
      />
    </div>
  );
}

export function PreviewCard() {
  const {
    rendered,
    pending,
    validSize,
    ready,
    canCopy,
    message,
    expected,
    emptyState,
    design,
    exportOptions,
    exportImage,
  } = useQrPreview();

  const svgCopySizeError =
    canCopy && exportOptions.format === 'svg' && !validSize
      ? `Copy image uses the PNG size. ${pngSizeError}`
      : '';

  return (
    <aside className="preview-pane" aria-label="QR preview and download">
      <h2 className="sr-only">Preview</h2>
      <div className="preview-main">
        <PreviewSurface
          svg={rendered.svg}
          kindLabel={kindLabels[rendered.activeKind]}
          transparent={design.background.transparent}
          backgroundColor={design.background.color}
          margin={design.margin}
          pending={pending}
          emptyIcon={emptyState.icon}
        />
        <div
          className={`preview-actions${canCopy ? '' : ' preview-actions--single'}`}
        >
          <button
            type="button"
            className="btn-primary"
            disabled={!ready}
            onClick={() => void exportImage()}
          >
            Download {exportOptions.format.toUpperCase()}
          </button>
          {canCopy && (
            <button
              type="button"
              className="btn-secondary"
              disabled={!ready || !validSize}
              onClick={() => void exportImage(true)}
            >
              Copy image
            </button>
          )}
        </div>
        <p
          className={svgCopySizeError ? 'field-error' : 'sr-only'}
          role="status"
        >
          {svgCopySizeError && <WarningIcon />}
          <span>{svgCopySizeError}</span>
        </p>
        <LogoAdvice />
        {!canCopy && (
          <p className="status-line">
            Image copying is unavailable in this browser. Download the image
            instead.
          </p>
        )}
        <p className={message ? 'status-line' : 'sr-only'} role="status">
          {message}
        </p>
      </div>
      <div className="preview-sidebar">
        <ScanStatus
          svg={rendered.svg}
          expected={expected}
          pending={pending}
          pngSize={
            exportOptions.format === 'png' && validSize
              ? exportOptions.sizePx
              : undefined
          }
          idleMessage={!rendered.svg ? emptyState.message : undefined}
        />
        <ExportOptions />
      </div>
    </aside>
  );
}
