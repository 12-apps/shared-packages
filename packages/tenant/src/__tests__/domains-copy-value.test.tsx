// @vitest-environment jsdom
/**
 * One record value's copy button (FUT-9323): it says the value was copied for
 * two seconds, and where there is no clipboard, or the write fails for any
 * reason, it selects the field's text for the person to copy by hand.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { TENANT_DOMAINS_COPY_SHAPE, type TenantDomainItem, type TenantDomainsCopy } from '../domains/react';
import { DomainsScreenProvider } from '../domains/react/context';
import { VerificationRecord } from '../domains/react/records';
import { unhandledDuring } from './unhandled-during';

/** The browser's clipboard: `undefined` is a page that has none. */
const clipboard = (writeText?: (text: string) => Promise<void>): void => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText && { writeText } });
};

/** Every word names its key. */
const group = (shape: Record<string, 'text' | 'sentence'>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(shape).map(([key, kind]) => [key, kind === 'text' ? `«${key}»` : () => `«${key}»`]));

const PACK = {
  records: group(TENANT_DOMAINS_COPY_SHAPE.records),
  pair: group(TENANT_DOMAINS_COPY_SHAPE.pair),
} as unknown as TenantDomainsCopy;

const PENDING: TenantDomainItem = {
  id: 'one',
  hostname: 'example.net',
  wwwHostname: null,
  principal: 'root',
  principalHostname: 'example.net',
  status: 'PENDING',
  recordName: '_check.example.net',
  dnsRecords: { verification: { type: 'TXT', name: '_check', fqdn: '_check.example.net', values: ['tok-123'] }, pointing: [] },
  dnsPointsHere: null,
  canonical: false,
  archived: false,
  archivedAt: null,
  archivedBy: null,
  verifiedAt: null,
  createdAt: '2026-01-01T00:00:00Z',
};

beforeEach(() => {
  vi.useFakeTimers();
  render(
    <DomainsScreenProvider value={{ copy: PACK, components: { ConfirmButton: () => null, Segmented: () => null } }}>
      <VerificationRecord domain={PENDING} />
    </DomainsScreenProvider>,
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, 'clipboard');
});

/** The TXT value's field and its copy button. */
const parts = () => ({
  field: screen.getByTestId<HTMLInputElement>('domain-record-value'),
  button: screen.getByTestId('domain-record-copy'),
});

it('shows the whole value, to read and not to edit, and on hover too', () => {
  const { field } = parts();
  expect(field.value).toBe('tok-123');
  expect(field.readOnly).toBe(true);
  expect(screen.getByTitle('tok-123').contains(field)).toBe(true);
});

it('says the value was copied, for two seconds, and leaves the field alone', async () => {
  const writeText = vi.fn(async () => undefined);
  clipboard(writeText);
  const { field, button } = parts();
  const focused = vi.spyOn(field, 'focus');
  await act(async () => void fireEvent.click(button));
  expect(writeText).toHaveBeenCalledExactlyOnceWith('tok-123');
  expect(button.textContent).toBe('«copiedValue»');
  expect(focused).not.toHaveBeenCalled();
  act(() => void vi.advanceTimersByTime(1999));
  expect(button.textContent).toBe('«copiedValue»');
  act(() => void vi.advanceTimersByTime(1));
  expect(button.textContent).toBe('«copyValue»');
});

it('focuses and selects the whole value when the clipboard refuses', async () => {
  clipboard(() => Promise.reject(new DOMException('no', 'NotAllowedError')));
  const { field, button } = parts();
  const focused = vi.spyOn(field, 'focus');
  await act(async () => void fireEvent.click(button));
  expect(focused).toHaveBeenCalledTimes(1);
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, 'tok-123'.length]);
  expect(button.textContent).toBe('«copyValue»');
});

it('focuses and selects the whole value when the write fails for another reason, and the error reaches the host', async () => {
  const failure = new Error('x');
  clipboard(() => Promise.reject(failure));
  const { field, button } = parts();
  const focused = vi.spyOn(field, 'focus');
  const reached = await unhandledDuring(async () => {
    await act(async () => void fireEvent.click(button));
  });
  expect(reached).toEqual([failure]);
  expect(focused).toHaveBeenCalledTimes(1);
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, 'tok-123'.length]);
  expect(button.textContent).toBe('«copyValue»');
});

it('selects the whole value inside the click when the page has no clipboard', () => {
  clipboard(undefined);
  const { field, button } = parts();
  const focused = vi.spyOn(field, 'focus');
  fireEvent.click(button);
  expect(focused).toHaveBeenCalledTimes(1);
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, 'tok-123'.length]);
});
