import {
  useId,
  useState,
  useRef,
  type CSSProperties,
  type DragEvent,
  type ReactNode,
} from 'react';
import { CheckIcon, WarningIcon } from './Icons';

function sentenceCase(text: string): string {
  return text.length ? text[0].toUpperCase() + text.slice(1) : text;
}

export function RadioGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  variant = 'tabs',
  scrollable = false,
  compact = false,
  formatLabel,
}: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
  variant?: 'tabs' | 'radio';
  scrollable?: boolean;
  compact?: boolean;
  formatLabel?: (option: T) => string;
}) {
  const name = useId();
  if (variant === 'radio') {
    return (
      <fieldset className="radio-stack-group">
        <legend className="radio-stack-legend">{label}</legend>
        <div className="radio-stack">
          {options.map((option) => (
            <label key={option} className="brand-radio">
              <input
                type="radio"
                className="control-input"
                name={name}
                value={option}
                checked={value === option}
                onChange={() => onChange(option)}
              />
              <span className="brand-radio-circle" aria-hidden="true">
                <span className="brand-radio-dot" />
              </span>
              <span>{formatLabel ? formatLabel(option) : option}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <fieldset className="dot-tabs-group">
      <legend className="sr-only">{label}</legend>
      <div
        className={`dot-tabs${compact ? ' dot-tabs--compact' : ''}${scrollable ? ' dot-tabs--scroll' : ''}`}
      >
        {options.map((option) => {
          const selected = option === value;
          return (
            <label
              key={option}
              className={`dot-tab${selected ? ' is-selected' : ''}`}
            >
              <input
                type="radio"
                className="control-input"
                name={name}
                value={option}
                checked={selected}
                onChange={() => onChange(option)}
              />
              {selected && <span className="dot-tab-dot" aria-hidden="true" />}
              <span>{formatLabel ? formatLabel(option) : option}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function Switch({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="brand-switch">
      <input
        type="checkbox"
        role="switch"
        className="control-input"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="brand-switch-track" aria-hidden="true">
        <span className="brand-switch-thumb" />
      </span>
      <span>{label}</span>
    </label>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="brand-checkbox">
      <input
        type="checkbox"
        className="control-input"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="brand-checkbox-box" aria-hidden="true">
        {checked && <CheckIcon />}
      </span>
      <span>{label}</span>
    </label>
  );
}

export function RangeField({
  label,
  value,
  valueText,
  min,
  max,
  step = 1,
  disabled = false,
  onChange,
}: {
  label: string;
  value: number;
  valueText: string;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  // A hard colour stop keeps the filled part flat while tracking the value.
  const fill = `${Math.round(((value - min) / (max - min)) * 1000) / 10}%`;
  return (
    <label className="brand-field brand-field--range">
      <span className="brand-field-name">{label}</span>
      <span className="brand-field-value">{valueText}</span>
      <input
        className="brand-range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={{ '--range-fill': fill } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function ColorInput({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? value;
  const invalid = !/^#[\da-f]{6}$/i.test(text);
  return (
    <div className="brand-field">
      <label className="brand-field-label" htmlFor={id}>
        {label}
      </label>
      <div className="color-input-row">
        <span
          className="color-swatch"
          style={{ backgroundColor: invalid ? value : text }}
        >
          <input
            aria-label={`${label} picker`}
            type="color"
            value={value}
            disabled={disabled}
            onChange={(event) => {
              setDraft(null);
              onChange(event.target.value);
            }}
          />
        </span>
        <input
          id={id}
          className="brand-input color-hex-input"
          value={text}
          disabled={disabled}
          spellCheck={false}
          maxLength={7}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(event) => {
            const next = event.target.value;
            setDraft(next);
            if (/^#[\da-f]{6}$/i.test(next)) {
              onChange(next);
              setDraft(null);
            }
          }}
        />
      </div>
      {invalid && (
        <p className="field-error" id={`${id}-error`} role="status">
          <WarningIcon />
          <span>Use a six-digit hex color, such as #112233.</span>
        </p>
      )}
    </div>
  );
}

export function ShapePicker<T extends string>({
  label,
  value,
  options,
  onChange,
  sample,
}: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (shape: T) => void;
  sample: (shape: T) => ReactNode;
}) {
  const name = useId();
  return (
    <fieldset className="shape-picker">
      <legend>{label}</legend>
      <div className="shape-picker-grid" data-count={options.length}>
        {options.map((shape) => {
          const selected = value === shape;
          return (
            <label
              key={shape}
              className={`shape-option${selected ? ' is-selected' : ''}`}
            >
              <input
                type="radio"
                className="control-input"
                name={name}
                value={shape}
                checked={selected}
                onChange={() => onChange(shape)}
              />
              <span className="shape-tile" aria-hidden="true">
                {sample(shape)}
              </span>
              <span>{sentenceCase(shape)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Drag-and-drop state shared by the drop zone and the added-logo block. */
export function useFileDrop(
  disabled: boolean,
  onFile: (file?: File) => void,
): {
  dragOver: boolean;
  handlers: {
    onDragEnter: (event: DragEvent<HTMLElement>) => void;
    onDragOver: (event: DragEvent<HTMLElement>) => void;
    onDragLeave: (event: DragEvent<HTMLElement>) => void;
    onDrop: (event: DragEvent<HTMLElement>) => void;
  };
} {
  const [dragOver, setDragOver] = useState(false);
  const dragDepth = useRef(0);
  return {
    dragOver,
    handlers: {
      onDragEnter: (event) => {
        event.preventDefault();
        if (disabled) return;
        dragDepth.current++;
        setDragOver(true);
      },
      onDragOver: (event) => {
        event.preventDefault();
        if (!disabled && !dragOver) setDragOver(true);
      },
      onDragLeave: (event) => {
        event.preventDefault();
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragOver(false);
      },
      onDrop: (event) => {
        event.preventDefault();
        dragDepth.current = 0;
        setDragOver(false);
        if (!disabled) onFile(event.dataTransfer.files[0]);
      },
    },
  };
}

export function FileDropZone({
  label,
  buttonLabel,
  hint,
  accept,
  disabled = false,
  compact = false,
  icon,
  onFile,
}: {
  label: string;
  buttonLabel: ReactNode;
  hint?: string;
  accept: string;
  disabled?: boolean;
  compact?: boolean;
  icon?: ReactNode;
  onFile: (file?: File) => void;
}) {
  const { dragOver, handlers } = useFileDrop(disabled, onFile);

  return (
    <label
      className={`file-drop${compact ? ' file-drop--compact' : ' file-drop--tall'}`}
      data-drag-over={dragOver ? 'true' : 'false'}
      data-disabled={disabled ? 'true' : 'false'}
      {...handlers}
    >
      <input
        className="sr-only"
        aria-label={label}
        type="file"
        accept={accept}
        disabled={disabled}
        onChange={(event) => {
          onFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <span className="file-drop-main">
        <span className="file-drop-text">
          <span className="file-drop-title">
            {dragOver ? 'Drop file here' : buttonLabel}
          </span>
          {hint && !compact && (
            <span className="file-drop-hint">
              {dragOver ? 'Release to use this file' : hint}
            </span>
          )}
        </span>
        {icon && (
          <span className="file-drop-icon" aria-hidden="true">
            {icon}
          </span>
        )}
      </span>
    </label>
  );
}
