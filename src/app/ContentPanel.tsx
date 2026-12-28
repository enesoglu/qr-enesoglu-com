import { useState, type ChangeEvent } from 'react';
import { RadioGroup, Switch } from '../components/Controls';
import { ChevronDownIcon } from '../components/Icons';
import { validatePayload } from '../core/payloads';
import type { Payload, PayloadKind } from '../core/types';
import { kindLabels, kinds, useAppStore } from './store';

const labels: Record<string, string> = {
  text: 'Text or URL',
  ssid: 'Network name',
  password: 'Password',
  firstName: 'First name',
  lastName: 'Last name',
  organization: 'Organization',
  title: 'Job title',
  phone: 'Phone number',
  email: 'Email address',
  website: 'Website',
  address: 'Address',
  note: 'Note',
  to: 'Recipient email',
  subject: 'Subject',
  body: 'Message',
  number: 'Phone number',
  message: 'Message',
};

const placeholders: Record<string, string> = {
  text: 'Enter text or URL',
  ssid: 'Enter network name',
  firstName: 'Ada',
  to: 'name@example.com',
  number: '+90 555 000 00 00',
};

const autocomplete: Record<string, string> = {
  firstName: 'given-name',
  lastName: 'family-name',
  organization: 'organization',
  title: 'organization-title',
  phone: 'tel',
  number: 'tel',
  email: 'email',
  to: 'email',
  website: 'url',
  address: 'street-address',
};

const primaryFieldByKind: Record<PayloadKind, string> = {
  text: 'text',
  wifi: 'ssid',
  contact: 'firstName',
  email: 'to',
  phone: 'number',
  sms: 'number',
};

function fieldType(field: string): string {
  if (field === 'password') return 'password';
  if (field === 'email' || field === 'to') return 'email';
  if (field === 'number' || field === 'phone') return 'tel';
  if (field === 'website') return 'url';
  return 'text';
}

function primaryFieldValue(payload: Payload): string {
  switch (payload.kind) {
    case 'text':
      return payload.text;
    case 'wifi':
      return payload.ssid;
    case 'contact':
      return payload.firstName;
    case 'email':
      return payload.to;
    case 'phone':
    case 'sms':
      return payload.number;
  }
}

function headlineLengthBucket(text: string): 'short' | 'medium' | 'long' {
  const length = text.trim().length;
  if (length > 26 || text.includes('\n')) return 'long';
  if (length > 15) return 'medium';
  return 'short';
}

export function useContentValidation() {
  const { activeKind, payloads } = useAppStore();
  const payload = payloads[activeKind];
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  let issues: { field: string; message: string }[] = [];
  try {
    issues = validatePayload(payload);
  } catch {
    /* Encoding status explains unavailable core features. */
  }
  const touch = (id: string) =>
    setTouched((current) =>
      current[id] ? current : { ...current, [id]: true },
    );
  const errorFor = (field: string) => {
    const id = `content-${activeKind}-${field}`;
    return touched[id]
      ? issues.find((issue) => issue.field === field)?.message
      : undefined;
  };
  return { payload, activeKind, touch, errorFor };
}

export function ContentHero({
  touch,
  errorFor,
}: {
  touch: (id: string) => void;
  errorFor: (field: string) => string | undefined;
}) {
  const { activeKind, payloads, setKind, updatePayload } = useAppStore();
  const payload = payloads[activeKind];
  const primaryField = primaryFieldByKind[activeKind];
  const id = `content-${activeKind}-${primaryField}`;
  const value = primaryFieldValue(payload);
  const error = errorFor(primaryField);
  const lengthBucket = headlineLengthBucket(
    value || placeholders[primaryField] || '',
  );

  return (
    <section className="content-hero" aria-label="QR content">
      <h2 className="sr-only">Content</h2>
      <label className="hero-eyebrow" htmlFor={id}>
        {labels[primaryField] ?? primaryField}
      </label>
      {primaryField === 'text' ? (
        <div
          className="headline-grow"
          data-length={lengthBucket}
          data-replicated-value={value || placeholders.text}
        >
          <textarea
            id={id}
            className="headline-input"
            rows={1}
            value={value}
            placeholder={placeholders.text}
            autoComplete="off"
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) =>
              updatePayload(primaryField, event.target.value)
            }
            onBlur={() => touch(id)}
          />
        </div>
      ) : (
        <input
          id={id}
          className="headline-input"
          data-length={lengthBucket}
          type={fieldType(primaryField)}
          value={value}
          placeholder={placeholders[primaryField]}
          autoComplete={autocomplete[primaryField] ?? 'off'}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => updatePayload(primaryField, event.target.value)}
          onBlur={() => touch(id)}
        />
      )}
      {error && (
        <p className="field-error" id={`${id}-error`} role="status">
          {error}
        </p>
      )}
      <div className="kind-tabs-wrap">
        <RadioGroup
          label="Content type"
          scrollable
          value={kindLabels[activeKind]}
          options={kinds.map((kind) => kindLabels[kind])}
          onChange={(label) => {
            const kind = kinds.find((item) => kindLabels[item] === label);
            if (kind) setKind(kind);
          }}
        />
      </div>
    </section>
  );
}

export function ContentSecondaryFields({
  touch,
  errorFor,
}: {
  touch: (id: string) => void;
  errorFor: (field: string) => string | undefined;
}) {
  const { activeKind, payloads, updatePayload } = useAppStore();
  const payload = payloads[activeKind];
  const primaryField = primaryFieldByKind[activeKind];
  const entries = Object.entries(payload).filter(
    ([field]) => field !== 'kind' && field !== primaryField,
  );
  if (!entries.length) return null;

  function renderField(field: string, value: string | boolean) {
    const id = `content-${activeKind}-${field}`;
    const error = errorFor(field);
    if (field === 'hidden') {
      return (
        <div className="brand-field" key={id}>
          <Switch
            label="Hidden network"
            checked={Boolean(value)}
            onChange={(checked) => updatePayload(field, checked)}
          />
        </div>
      );
    }
    if (field === 'encryption') {
      return (
        <label className="brand-field" key={id}>
          <span className="brand-field-label">Security</span>
          <span className="select-wrap">
            <select
              className="brand-select"
              value={String(value)}
              onChange={(event) => updatePayload(field, event.target.value)}
            >
              <option value="WPA">WPA / WPA2 / WPA3</option>
              <option value="WEP">WEP</option>
              <option value="nopass">No password</option>
            </select>
            <ChevronDownIcon className="select-chevron" />
          </span>
        </label>
      );
    }
    const shared = {
      id,
      value: String(value),
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        updatePayload(field, event.target.value),
      onBlur: () => touch(id),
      'aria-invalid': !!error,
      'aria-describedby': error ? `${id}-error` : undefined,
      autoComplete: autocomplete[field] ?? 'off',
    };
    const isMultiline = ['body', 'message', 'note', 'address'].includes(field);
    return (
      <div className="brand-field" key={id}>
        <label className="brand-field-label" htmlFor={id}>
          {labels[field] ?? field}
        </label>
        {isMultiline ? (
          <textarea
            {...shared}
            className="brand-textarea"
            rows={field === 'body' || field === 'message' ? 3 : 2}
          />
        ) : (
          <input
            {...shared}
            className="brand-input"
            type={fieldType(field)}
            disabled={
              field === 'password' &&
              payload.kind === 'wifi' &&
              payload.encryption === 'nopass'
            }
          />
        )}
        {error && (
          <p className="field-error" id={`${id}-error`} role="status">
            {error}
          </p>
        )}
      </div>
    );
  }

  if (payload.kind === 'contact') {
    return (
      <section
        className="secondary-fields contact-fields"
        aria-label="Contact details"
      >
        {renderField('lastName', payload.lastName)}
        <div className="fields-two">
          {renderField('organization', payload.organization)}
          {renderField('title', payload.title)}
        </div>
        <div className="fields-two">
          {renderField('phone', payload.phone)}
          {renderField('email', payload.email)}
        </div>
        {renderField('website', payload.website)}
        <div className="fields-two">
          {renderField('address', payload.address)}
          {renderField('note', payload.note)}
        </div>
      </section>
    );
  }

  return (
    <section
      className="secondary-fields"
      aria-label={`${kindLabels[activeKind]} details`}
    >
      {entries.map(([field, value]) => renderField(field, value))}
    </section>
  );
}
