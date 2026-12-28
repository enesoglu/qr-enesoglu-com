import { lazy, Suspense, useEffect, useId, useState } from 'react';
import { RadioGroup } from '../components/Controls';
import { QrBrandMark, WarningIcon } from '../components/Icons';
import {
  ContentHero,
  ContentSecondaryFields,
  useContentValidation,
} from './ContentPanel';
import { DesignAccordion } from './DesignPanels';
import {
  ExportOptions,
  formatExportSummary,
  pngSizeError,
} from './ExportOptions';
import { LogoAdvice } from './LogoAdvice';
import { PreviewCard, PreviewSurface, useQrPreview } from './PreviewCard';
import { ScanBadge, ScanReasons } from './ScanStatus';
import { kindLabels, useAppStore } from './store';
import { useTheme } from './theme';

const BulkPanel = lazy(() =>
  import('./BulkPanel')
    .then((module) => ({ default: module.BulkPanel }))
    .catch(() => ({
      default: () => (
        <p className="field-error" role="alert">
          Bulk tools could not load. Switch to Single to return to your draft.
        </p>
      ),
    })),
);

const repository = 'https://github.com/enesoglu/qr-enesoglu-com';

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true,
  );
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    )
      return;
    const media = window.matchMedia('(min-width: 1024px)');
    const onChange = (event: MediaQueryListEvent) =>
      setIsDesktop(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return isDesktop;
}

function MobileSingleWorkspace({
  touch,
  errorFor,
}: {
  touch: (id: string) => void;
  errorFor: (field: string) => string | undefined;
}) {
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
  const editingBulkDesign = useAppStore((state) => state.editingBulkDesign);
  const invalidPngSize = exportOptions.format === 'png' && !validSize;
  const [showExport, setShowExport] = useState(invalidPngSize);
  const exportOpen = showExport || invalidPngSize;
  const exportDrawerId = useId();
  const exportSummary = formatExportSummary(exportOptions);
  const svgCopySizeError =
    rendered.svg && canCopy && exportOptions.format === 'svg' && !validSize
      ? `Copy image uses the PNG size. ${pngSizeError}`
      : '';
  const emptyDownloadSizeError =
    !rendered.svg && invalidPngSize
      ? `PNG size is invalid. ${pngSizeError}`
      : '';

  return (
    <div className="single-mobile">
      <ContentSecondaryFields touch={touch} errorFor={errorFor} />
      <aside
        className="mobile-preview-sticky"
        aria-label="QR preview and download"
      >
        <h2 className="sr-only">Preview</h2>
        <div
          className={`mobile-preview-grid${rendered.svg ? '' : ' mobile-preview-grid--empty'}`}
        >
          <PreviewSurface
            svg={rendered.svg}
            kindLabel={kindLabels[rendered.activeKind]}
            transparent={design.background.transparent}
            backgroundColor={design.background.color}
            margin={design.margin}
            pending={pending}
            emptyIcon={emptyState.icon}
          />
          <div className="mobile-preview-meta">
            <ScanBadge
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
            {rendered.svg && (
              <>
                <button
                  type="button"
                  className="btn-summary-toggle"
                  aria-label={`Export options, ${exportSummary}`}
                  aria-expanded={exportOpen}
                  aria-controls={exportDrawerId}
                  onClick={() =>
                    setShowExport((open) => (invalidPngSize ? true : !open))
                  }
                >
                  {exportSummary}
                </button>
                {canCopy && (
                  <button
                    type="button"
                    className="btn-secondary"
                    aria-label="Copy image"
                    disabled={!ready || !validSize}
                    onClick={() => void exportImage(true)}
                  >
                    Copy
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        {rendered.svg && (
          <ScanReasons
            svg={rendered.svg}
            expected={expected}
            pending={pending}
            pngSize={
              exportOptions.format === 'png' && validSize
                ? exportOptions.sizePx
                : undefined
            }
          />
        )}
        <p
          className={svgCopySizeError ? 'field-error' : 'sr-only'}
          role="status"
        >
          {svgCopySizeError && <WarningIcon />}
          <span>{svgCopySizeError}</span>
        </p>
        {rendered.svg && (
          <div
            id={exportDrawerId}
            className="mobile-export-drawer"
            hidden={!exportOpen}
          >
            <ExportOptions onEdit={() => setShowExport(true)} />
          </div>
        )}
      </aside>
      {(rendered.svg || rendered.tooLong || editingBulkDesign) && (
        <DesignAccordion isDesktop={false} />
      )}
      <div className="mobile-download-wrap">
        <LogoAdvice />
        <button
          type="button"
          className="btn-primary"
          disabled={!ready}
          onClick={() => void exportImage()}
        >
          Download {exportOptions.format.toUpperCase()}
        </button>
        <p
          className={emptyDownloadSizeError ? 'field-error' : 'sr-only'}
          role="status"
        >
          {emptyDownloadSizeError && <WarningIcon />}
          <span>{emptyDownloadSizeError}</span>
        </p>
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
    </div>
  );
}

function SingleWorkspace() {
  const isDesktop = useIsDesktop();
  const { touch, errorFor } = useContentValidation();

  return (
    <>
      <ContentHero touch={touch} errorFor={errorFor} />
      {isDesktop ? (
        <div className="single-workspace">
          <div className="single-left">
            <ContentSecondaryFields touch={touch} errorFor={errorFor} />
            <DesignAccordion isDesktop />
          </div>
          <PreviewCard />
        </div>
      ) : (
        <MobileSingleWorkspace touch={touch} errorFor={errorFor} />
      )}
    </>
  );
}

export function App() {
  const { mode, setMode } = useAppStore();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-left">
          <span className="brand-mark">
            <QrBrandMark />
          </span>
          <h1 className="sr-only">qr</h1>
          <RadioGroup
            label="Mode"
            value={mode}
            options={['Single', 'Bulk'] as const}
            onChange={setMode}
          />
        </div>
        <div className="header-right">
          <button
            type="button"
            className="theme-dot-btn"
            aria-label={
              theme === 'dark'
                ? 'Switch to light theme'
                : 'Switch to dark theme'
            }
            aria-pressed={theme === 'dark'}
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              toggleTheme({
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2,
              });
            }}
          >
            <span className="theme-dot" aria-hidden="true" />
          </button>
          <a className="home-link" href="https://enesoglu.com">
            enesoglu
          </a>
        </div>
      </header>
      <main className="app-main">
        {mode === 'Single' ? (
          <SingleWorkspace />
        ) : (
          <Suspense
            fallback={
              <p className="status-line" role="status">
                Loading bulk tools…
              </p>
            }
          >
            <BulkPanel />
          </Suspense>
        )}
      </main>
      <footer className="app-footer">
        <span>Runs entirely in your browser. Nothing is uploaded.</span>
        <a href={repository}>GitHub</a>
      </footer>
    </div>
  );
}
