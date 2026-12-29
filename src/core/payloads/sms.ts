import type { Payload, PayloadIssue } from '../types';

type SmsPayload = Extract<Payload, { kind: 'sms' }>;

export function encodeSms(payload: SmsPayload): string {
  const number = payload.number.replace(/[\s():-]/g, '');
  return `SMSTO:${number}:${payload.message}`;
}

export function validateSms(payload: SmsPayload): PayloadIssue[] {
  if (!payload.number.trim())
    return [{ field: 'number', message: 'Phone number is required' }];
  return /\d/.test(payload.number) && !/[:\r\n]/.test(payload.number)
    ? []
    : [{ field: 'number', message: 'Enter a valid phone number' }];
}
