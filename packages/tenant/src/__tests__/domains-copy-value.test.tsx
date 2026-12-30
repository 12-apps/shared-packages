// @vitest-environment jsdom
/**
 * One record value's copy button (FUT-9323): it says the value was copied for
 * two seconds, and where the clipboard refuses the write it selects the
 * field's text for the person to copy by hand.
 */
import { copyText } from '@12-apps/ui/utility/copyText';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { TENANT_DOMAINS_COPY_SHAPE, type TenantDomainItem, type TenantDomainsCopy } from '../domains/react';
import { DomainsScreenProvider } from '../domains/react/context';
import { VerificationRecord } from '../domains/react/records';

vi.mock('@12-apps/ui/utility/copyText', () => ({ copyText: vi.fn() }));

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
  vi.mocked(copyText).mockResolvedValue(true);
  const { field, button } = parts();
  const focused = vi.spyOn(field, 'focus');
  await act(async () => void fireEvent.click(button));
  expect(copyText).toHaveBeenLastCalledWith('tok-123');
  expect(button.textContent).toBe('«copiedValue»');
  expect(focused).not.toHaveBeenCalled();
  act(() => void vi.advanceTimersByTime(1999));
  expect(button.textContent).toBe('«copiedValue»');
  act(() => void vi.advanceTimersByTime(1));
  expect(button.textContent).toBe('«copyValue»');
});

it('focuses and selects the whole value when the clipboard refuses', async () => {
  vi.mocked(copyText).mockResolvedValue(false);
  const { field, button } = parts();
  const focused = vi.spyOn(field, 'focus');
  await act(async () => void fireEvent.click(button));
  expect(focused).toHaveBeenCalledTimes(1);
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, 'tok-123'.length]);
  expect(button.textContent).toBe('«copyValue»');
});
