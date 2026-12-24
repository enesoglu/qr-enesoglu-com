import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  Checkbox,
  ColorInput,
  FileDropZone,
  RadioGroup,
  RangeField,
  ShapePicker,
  Switch,
  useFileDrop,
} from '../components/Controls';
import {
  ChevronDownIcon,
  MinusIcon,
  PlusIcon,
  UploadIcon,
  WarningIcon,
} from '../components/Icons';
import type { Fill, LogoOptions, QrDesign } from '../core/types';
import type { LevelState } from '../core/export/logo-levels';
import { BodySample, DotSample, FrameSample } from './ShapeSamples';
import { useLogoLevels } from './logo-levels';
import { errorMessage, useAppStore } from './store';

const bodyShapes = ['square', 'rounded', 'dot', 'diamond', 'fluid'] as const;
const frameShapes = ['square', 'rounded', 'circle'] as const;
const dotShapes = ['square', 'rounded', 'circle', 'diamond'] as const;
const eccPercentages: Record<QrDesign['errorCorrection'], string> = {
  L: '7%',
  M: '15%',
  Q: '25%',
  H: '30%',
};

const moduleText = (value: number) =>
  `${value} module${value === 1 ? '' : 's'}`;

const levelProblems: Partial<Record<LevelState, string>> = {
  logo: 'unreadable with this logo',
  'too-long': 'content too long',
};

function capitalize(value: string): string {
  return value.length ? value[0].toUpperCase() + value.slice(1) : value;
}

function colorName(hex: string): string {
  const lower = hex.toLowerCase();
  if (lower === '#000000') return 'Black';
  if (lower === '#ffffff') return 'White';
  return hex;
}

export function coloursSummary(design: QrDesign, compact = false): string {
  const { fill } = design.body;
  if (fill.type === 'linear') return compact ? 'Linear' : 'Linear gradient';
  if (fill.type === 'radial') return compact ? 'Radial' : 'Radial gradient';
  const fg = colorName(fill.color);
  const bg = design.background.transparent
    ? 'transparent'
    : colorName(design.background.color).toLowerCase();
  return `${fg} on ${bg}`;
}

export function shapesSummary(design: QrDesign, compact = false): string {
  const body = design.body.shape;
  const frame = design.cornerFrame.shape;
  const dot = design.cornerDot.shape;
  if (compact) {
    if (body === frame && frame === dot) return capitalize(body);
    return frame === dot
      ? `${capitalize(body)}, ${frame}`
      : `${capitalize(body)}, custom`;
  }
  const corners = frame === dot ? `${frame} corners` : 'custom corners';
  return `${capitalize(body)} body, ${corners}`;
}

export function logoSummary(design: QrDesign): string {
  return design.logo ? `Added, ${Math.round(design.logo.size * 100)}%` : 'None';
}

export function advancedSummary(design: QrDesign, compact = false): string {
  const pct = eccPercentages[design.errorCorrection];
  if (compact)
    return design.margin === 4 ? pct : `${pct}, ${design.margin} mod`;
  return `${pct} error correction, ${design.margin} module margin`;
}

export function ColorsPanel() {
  const { design, setDesign } = useAppStore();
  const fill = design.body.fill;
  const first = fill.type === 'solid' ? fill.color : fill.stops[0].color;
  const second = fill.type === 'solid' ? '#555555' : fill.stops[1].color;

  function setFill(next: Fill) {
    setDesign({ ...design, body: { ...design.body, fill: next } });
  }
  function changeStop(index: 0 | 1, color: string) {
    if (fill.type === 'solid') setFill({ type: 'solid', color });
    else
      setFill({
        ...fill,
        stops: [
          { offset: 0, color: index === 0 ? color : first },
          { offset: 1, color: index === 1 ? color : second },
        ],
      });
  }

  return (
    <div>
      {fill.type === 'solid' ? (
        <div className="fields-two">
          <ColorInput
            label="Code"
            value={first}
            onChange={(color) => changeStop(0, color)}
          />
          <ColorInput
            label="Background"
            value={design.background.color}
            onChange={(color) =>
              setDesign({
                ...design,
                background: { ...design.background, color },
              })
            }
          />
        </div>
      ) : (
        <>
          <div className="fields-two">
            <ColorInput
              label="First colour"
              value={first}
              onChange={(color) => changeStop(0, color)}
            />
            <ColorInput
              label="Second colour"
              value={second}
              onChange={(color) => changeStop(1, color)}
            />
          </div>
          {fill.type === 'linear' && (
            <RangeField
              label="Rotation"
              value={fill.rotation}
              valueText={`${fill.rotation}°`}
              min={0}
              max={360}
              onChange={(rotation) => setFill({ ...fill, rotation })}
            />
          )}
          <ColorInput
            label="Background"
            value={design.background.color}
            onChange={(color) =>
              setDesign({
                ...design,
                background: { ...design.background, color },
              })
            }
          />
        </>
      )}
      <div className="colours-bottom-row">
        <RadioGroup
          label="Fill type"
          compact
          value={fill.type}
          options={['solid', 'linear', 'radial'] as const}
          formatLabel={capitalize}
          onChange={(type) =>
            setFill(
              type === 'solid'
                ? { type, color: first }
                : type === 'linear'
                  ? {
                      type,
                      rotation: 0,
                      stops: [
                        { offset: 0, color: first },
                        { offset: 1, color: second },
                      ],
                    }
                  : {
                      type,
                      stops: [
                        { offset: 0, color: first },
                        { offset: 1, color: second },
                      ],
                    },
            )
          }
        />
        <Switch
          label="Transparent background"
          checked={design.background.transparent}
          onChange={(transparent) =>
            setDesign({
              ...design,
              background: { ...design.background, transparent },
            })
          }
        />
      </div>
    </div>
  );
}

export function ShapesPanel() {
  const { design, setDesign } = useAppStore();
  const fill = design.body.fill;
  const first = fill.type === 'solid' ? fill.color : fill.stops[0].color;
  const followsBody =
    design.cornerFrame.color === null && design.cornerDot.color === null;

  return (
    <div>
      <ShapePicker
        label="Body"
        sample={(shape) => <BodySample shape={shape} />}
        value={design.body.shape}
        options={bodyShapes}
        onChange={(shape) =>
          setDesign({ ...design, body: { ...design.body, shape } })
        }
      />
      <div className="shape-corners">
        <ShapePicker
          label="Corner frame"
          sample={(shape) => <FrameSample shape={shape} />}
          value={design.cornerFrame.shape}
          options={frameShapes}
          onChange={(shape) =>
            setDesign({
              ...design,
              cornerFrame: { ...design.cornerFrame, shape },
            })
          }
        />
        <ShapePicker
          label="Corner dot"
          sample={(shape) => <DotSample shape={shape} />}
          value={design.cornerDot.shape}
          options={dotShapes}
          onChange={(shape) =>
            setDesign({ ...design, cornerDot: { ...design.cornerDot, shape } })
          }
        />
      </div>
      <div className="brand-field">
        <Checkbox
          label="Corner colour follows body"
          checked={followsBody}
          onChange={(checked) =>
            setDesign({
              ...design,
              cornerFrame: {
                ...design.cornerFrame,
                color: checked ? null : first,
              },
              cornerDot: {
                ...design.cornerDot,
                color: checked ? null : first,
              },
            })
          }
        />
      </div>
      {design.cornerFrame.color !== null && (
        <ColorInput
          label="Corner colour"
          value={design.cornerFrame.color}
          onChange={(color) =>
            setDesign({
              ...design,
              cornerFrame: { ...design.cornerFrame, color },
              cornerDot: { ...design.cornerDot, color },
            })
          }
        />
      )}
    </div>
  );
}

export async function readLogo(file: File): Promise<LogoOptions> {
  if (
    !['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(
      file.type,
    )
  )
    throw new Error('Choose a PNG, JPEG, WebP or SVG image.');
  if (file.size > 2 * 1024 * 1024)
    throw new Error('Choose an image smaller than 2 MB.');
  const src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read this image.'));
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Unable to read this image.'));
    reader.readAsDataURL(file);
  });
  const aspectRatio = await new Promise<number>((resolve, reject) => {
    const image = new Image();
    image.onload = () =>
      image.naturalWidth > 0 && image.naturalHeight > 0
        ? resolve(image.naturalWidth / image.naturalHeight)
        : reject(new Error('The image has no dimensions.'));
    image.onerror = () => reject(new Error('Unable to load this image.'));
    image.src = src;
  });
  return { src, aspectRatio, size: 0.16, padding: 1, clearModules: true };
}

const raisedLevelNote = 'Error correction raised to H for the logo.';

type LogoUploadStatus =
  | { kind: 'reading' }
  | { kind: 'added'; raised: boolean }
  | { kind: 'removed' }
  | { kind: 'error'; text: string };

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function useLogoUpload() {
  const { design, setLogo, logoLevelRaised } = useAppStore();
  const [status, setStatus] = useState<LogoUploadStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);

  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );

  async function upload(file?: File) {
    if (!file) return;
    const token = ++request.current;
    setBusy(true);
    setStatus({ kind: 'reading' });
    try {
      const [logo] = await Promise.all([readLogo(file), nextTick()]);
      if (request.current === token) {
        const raised = setLogo(logo);
        setStatus({ kind: 'added', raised });
      }
    } catch (error) {
      await nextTick();
      if (request.current === token) {
        setStatus({ kind: 'error', text: errorMessage(error) });
      }
    } finally {
      if (request.current === token) setBusy(false);
    }
  }

  function updateLogo(patch: Partial<LogoOptions>) {
    if (design.logo) setLogo({ ...design.logo, ...patch });
  }

  function removeLogo() {
    request.current++;
    setBusy(false);
    setLogo(null);
    setStatus({ kind: 'removed' });
  }

  const isError = status?.kind === 'error';
  const liveText =
    status === null
      ? ''
      : status.kind === 'reading'
        ? 'Reading image…'
        : status.kind === 'added'
          ? status.raised
            ? design.logo && logoLevelRaised
              ? raisedLevelNote
              : ''
            : 'Logo added.'
          : status.kind === 'removed'
            ? 'Logo removed.'
            : status.text;

  const showRaisedNote = Boolean(
    design.logo && logoLevelRaised && liveText !== raisedLevelNote,
  );

  return {
    design,
    busy,
    isError,
    liveText,
    showRaisedNote,
    upload,
    updateLogo,
    removeLogo,
  };
}

type LogoUpload = ReturnType<typeof useLogoUpload>;

function LogoStatusMessage({
  upload,
  visible,
  className,
}: {
  upload: LogoUpload;
  visible: boolean;
  className?: string;
}) {
  const show = visible && Boolean(upload.liveText);
  return (
    <p
      className={
        show
          ? `status-line${upload.isError ? ' status-line--error' : ''}${className ? ` ${className}` : ''}`
          : 'sr-only'
      }
      role="status"
    >
      {show && upload.isError && <WarningIcon />}
      <span>{upload.liveText}</span>
    </p>
  );
}

function LogoPanelBody({ upload }: { upload: LogoUpload }) {
  const {
    design,
    busy,
    showRaisedNote,
    upload: uploadFile,
    updateLogo,
    removeLogo,
  } = upload;
  const drop = useFileDrop(busy, (file) => void uploadFile(file));

  return (
    <div
      className={design.logo ? 'logo-added' : undefined}
      data-drag-over={
        design.logo ? (drop.dragOver ? 'true' : 'false') : undefined
      }
      {...(design.logo ? drop.handlers : {})}
    >
      {design.logo ? (
        <div className="logo-file-row">
          <img
            className="logo-thumb"
            src={design.logo.src}
            alt=""
            width="52"
            height="52"
          />
          <label
            className={`btn-secondary logo-choose${busy ? ' logo-choose--busy' : ''}`}
          >
            <input
              className="sr-only"
              type="file"
              aria-label="Choose another image"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              disabled={busy}
              onChange={(event) => {
                void uploadFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            Choose another image
          </label>
        </div>
      ) : (
        <FileDropZone
          label="Upload logo"
          buttonLabel={
            <>
              Choose an image
              <span className="file-drop-desktop"> or drop it here</span>
            </>
          }
          hint="PNG, JPEG, WebP or SVG, up to 2 MB"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          disabled={busy}
          icon={<UploadIcon />}
          onFile={(file) => void uploadFile(file)}
        />
      )}
      {showRaisedNote && <p className="status-line">{raisedLevelNote}</p>}
      {design.logo && (
        <>
          <div className="fields-two">
            <RangeField
              label="Logo size"
              value={Math.round(design.logo.size * 100)}
              valueText={`${Math.round(design.logo.size * 100)}%`}
              min={10}
              max={30}
              onChange={(size) => updateLogo({ size: size / 100 })}
            />
            <RangeField
              label="Logo padding"
              value={design.logo.padding}
              valueText={moduleText(design.logo.padding)}
              min={0}
              max={4}
              onChange={(padding) => updateLogo({ padding })}
            />
          </div>
          <div className="logo-actions">
            <div className="brand-field">
              <Switch
                label="Clear modules behind logo"
                checked={design.logo.clearModules}
                onChange={(clearModules) => updateLogo({ clearModules })}
              />
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={removeLogo}
            >
              Remove logo
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function LogoPanel() {
  const upload = useLogoUpload();
  return (
    <>
      <LogoStatusMessage upload={upload} visible />
      <LogoPanelBody upload={upload} />
    </>
  );
}

export function AdvancedPanel() {
  const { design, previousDesign, setDesign, resetDesign, undoResetDesign } =
    useAppStore();
  const [restored, setRestored] = useState(false);
  const levels = useLogoLevels();
  const levelNoteId = useId();
  const blocked = (['L', 'M', 'Q', 'H'] as const).filter(
    (level) => levels?.[level] === 'logo',
  );

  return (
    <div>
      <div className="fields-two">
        <label className="brand-field">
          <span className="brand-field-label">Error correction</span>
          <span className="select-wrap">
            <select
              className="brand-select"
              value={design.errorCorrection}
              aria-describedby={blocked.length ? levelNoteId : undefined}
              onChange={(event) => {
                setRestored(false);
                setDesign({
                  ...design,
                  errorCorrection: event.target
                    .value as QrDesign['errorCorrection'],
                });
              }}
            >
              {(['L', 'M', 'Q', 'H'] as const).map((level) => {
                const problem = levels && levelProblems[levels[level]];
                return (
                  <option
                    key={level}
                    value={level}
                    disabled={!!problem && level !== design.errorCorrection}
                  >
                    {`${level} · ${eccPercentages[level]} recovery${problem ? ` · ${problem}` : ''}`}
                  </option>
                );
              })}
            </select>
            <ChevronDownIcon className="select-chevron" />
          </span>
        </label>
        <RangeField
          label="Quiet zone"
          value={design.margin}
          valueText={moduleText(design.margin)}
          min={0}
          max={10}
          onChange={(margin) => {
            setRestored(false);
            setDesign({ ...design, margin });
          }}
        />
      </div>
      <p
        className={blocked.length > 0 ? 'status-line' : 'sr-only'}
        id={levelNoteId}
        role="status"
      >
        {blocked.length > 0
          ? `With this logo our test cannot read level ${blocked.join(' or ')}. A smaller logo can make ${blocked.length > 1 ? 'them' : 'it'} work again.`
          : ''}
      </p>
      <button
        type="button"
        className="btn-danger-outline"
        onClick={() => {
          setRestored(false);
          resetDesign();
        }}
      >
        Reset design
      </button>
      {previousDesign && (
        <div className="undo-bar" role="status">
          <span>Design reset.</span>
          <button
            type="button"
            className="btn-text"
            onClick={() => {
              undoResetDesign();
              setRestored(true);
            }}
          >
            Undo
          </button>
        </div>
      )}
      {!previousDesign && restored && (
        <p className="status-line" role="status">
          Design restored.
        </p>
      )}
    </div>
  );
}

type DesignRowId = 'colours' | 'shapes' | 'logo' | 'advanced';

export function DesignAccordion({ isDesktop }: { isDesktop: boolean }) {
  const design = useAppStore((state) => state.design);
  const activeKind = useAppStore((state) => state.activeKind);
  const logoUpload = useLogoUpload();
  const baseId = useId();
  const [userOverrides, setUserOverrides] = useState<
    Partial<Record<DesignRowId, boolean>>
  >({});

  // On desktop Colours starts open, except for Contact where the form leads.
  const defaultsColoursOpen = isDesktop && activeKind !== 'contact';

  const isOpen = (id: DesignRowId): boolean =>
    userOverrides[id] ?? (defaultsColoursOpen && id === 'colours');

  const toggle = (id: DesignRowId) =>
    setUserOverrides((current) => ({
      ...current,
      [id]: !(current[id] ?? (defaultsColoursOpen && id === 'colours')),
    }));

  const compact = !isDesktop;
  const rows: {
    id: DesignRowId;
    title: string;
    summary: string;
    content: ReactNode;
  }[] = [
    {
      id: 'colours',
      title: 'Colours',
      summary: coloursSummary(design, compact),
      content: <ColorsPanel />,
    },
    {
      id: 'shapes',
      title: 'Shapes',
      summary: shapesSummary(design, compact),
      content: <ShapesPanel />,
    },
    {
      id: 'logo',
      title: 'Logo',
      summary: logoSummary(design),
      content: <LogoPanelBody upload={logoUpload} />,
    },
    {
      id: 'advanced',
      title: 'Advanced',
      summary: advancedSummary(design, compact),
      content: <AdvancedPanel />,
    },
  ];

  const firstOpenOnDesktop = isDesktop && isOpen('colours');

  return (
    <div
      className={`design-rows${firstOpenOnDesktop ? ' design-rows--first-open' : ''}`}
    >
      {rows.map((row) => {
        const open = isOpen(row.id);
        const panelId = `${baseId}-${row.id}`;
        return (
          <section className="design-row" key={row.id}>
            <h2 className="design-row-heading">
              <button
                type="button"
                className="design-row-trigger"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => toggle(row.id)}
              >
                <span className="design-row-title">{row.title}</span>
                <span className="design-row-value">
                  {open ? '' : row.summary}
                </span>
                <span className="design-row-icon" aria-hidden="true">
                  {open ? <MinusIcon /> : <PlusIcon />}
                </span>
              </button>
            </h2>
            {row.id === 'logo' && (
              <LogoStatusMessage
                upload={logoUpload}
                visible={open}
                className="logo-row-status"
              />
            )}
            {open && (
              <div id={panelId} className="design-row-body">
                {row.content}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
