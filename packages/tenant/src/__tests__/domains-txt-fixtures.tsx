/**
 * The domains card in each state of the TXT record (FUT-9526), for the suites
 * that drive it: a pack whose every word names its key, the rows, the card, and
 * a host that answers a verify with what it saw.
 */
import { act, fireEvent, screen, type render } from '@testing-library/react';
import { vi } from 'vitest';

import {
  TENANT_DOMAINS_COPY_SHAPE,
  TENANT_DOMAINS_TXT_COPY_KEYS,
  createDomainsScreen,
  type TenantDomainItem,
  type TenantDomainRefusal,
  type TenantDomainVerifyAnswer,
  type TenantDomainWrite,
  type TenantDomainsComponents,
  type TenantDomainsCopy,
} from '../domains/react';

/** Every word names its key: text `«key»`, a sentence `«key arg…»`. */
function group(shape: Record<string, 'text' | 'sentence'>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(shape).map(([key, kind]) => [
      key,
      kind === 'text' ? `«${key}»` : (...args: unknown[]) => `«${[key, ...args.map(String)].join(' ')}»`,
    ]),
  );
}

export function packOf(withTxt: boolean): TenantDomainsCopy {
  const active = group(TENANT_DOMAINS_COPY_SHAPE.active);
  if (!withTxt) for (const key of TENANT_DOMAINS_TXT_COPY_KEYS) delete active[key];
  return {
    records: group(TENANT_DOMAINS_COPY_SHAPE.records),
    pair: {
      ...group(TENANT_DOMAINS_COPY_SHAPE.pair),
      pairAnnouncement: () => ({ before: '', and: ' + ', after: '' }),
      answersAt: () => ({ before: '«answersAt»', after: '' }),
      redirectsFrom: () => ({ before: '', after: '' }),
      locale: 'en-GB',
    },
    active,
    closeAlert: '«close»',
  } as unknown as TenantDomainsCopy;
}

const PACK = packOf(true);
export const components: TenantDomainsComponents = {
  ConfirmButton: ({ children, dataTestId }) => (
    <button type="button" data-testid={dataTestId}>
      {children}
    </button>
  ),
  Segmented: ({ dataTestId }) => <div data-testid={dataTestId} />,
};
const screenOf = createDomainsScreen({ copy: { locales: { 'x-test': PACK }, defaultLocale: 'x-test' }, components });

export const NOW = Date.parse('2026-12-30T12:00:00.000Z');
export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;
export const iso = (ms: number) => new Date(ms).toISOString();
/** Missing since `ms` before NOW; it goes down seven days after that. */
const since = (ms: number) => iso(NOW - ms);

export function item(extra: Partial<TenantDomainItem> = {}): TenantDomainItem {
  return {
    id: 'd1',
    hostname: 'example.net',
    wwwHostname: 'www.example.net',
    principal: 'root',
    principalHostname: 'example.net',
    status: 'ACTIVE',
    recordName: '_check.example.net',
    dnsRecords: {
      verification: { type: 'TXT', name: '_check', fqdn: '_check.example.net', values: ['tok-123'] },
      pointing: [{ type: 'A', name: '@', fqdn: 'example.net', values: ['203.0.113.10'] }],
    },
    dnsPointsHere: true,
    canonical: true,
    archived: false,
    archivedAt: null,
    archivedBy: null,
    verifiedAt: '2026-12-20T09:10:00.000Z',
    createdAt: '2026-01-01T00:00:00Z',
    ...extra,
  };
}

export const missing = (ms: number, extra: Partial<TenantDomainItem> = {}) => item({ txtMissingSince: since(ms), ...extra });
export const DOWN_AT = since(2 * DAY);
export const down = (extra: Partial<TenantDomainItem> = {}) =>
  item({ status: 'FAILED', txtMissingSince: since(9 * DAY), takenDownAt: DOWN_AT, ...extra });

export interface Props {
  domain?: TenantDomainItem;
  copy?: TenantDomainsCopy;
  busy?: boolean;
  /** The host holds every write of the card, Verificar too. */
  disabled?: boolean;
  errors?: TenantDomainRefusal<TenantDomainItem>[];
  run?: (write: TenantDomainWrite<TenantDomainItem>) => void;
}

export function Card({ domain = item(), copy = PACK, busy = false, disabled = false, errors = [], run = vi.fn() }: Props) {
  return (
    <screenOf.DomainsCard
      domains={[domain]}
      removed={[]}
      dnsTargets={['203.0.113.10']}
      disabled={disabled}
      copy={copy}
      platformAddress="app.example.org/acme"
      writes={{ writes: { errors, isPending: () => busy, dismiss: vi.fn() }, run, remove: vi.fn(async () => undefined) }}
    />
  );
}

export function atNow() {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
}

/** A host that answers its verify with what it saw, through `settled`, after its re-read. */
export function settlingHost(answer: TenantDomainVerifyAnswer | 'never') {
  const writes: TenantDomainWrite<TenantDomainItem>[] = [];
  const run = vi.fn((write: TenantDomainWrite<TenantDomainItem>) => writes.push(write));
  const settle = () =>
    act(() => {
      const write = writes.at(-1);
      if (answer !== 'never' && write?.kind === 'verify') write.settled?.(answer);
    });
  return { run, settle };
}

/** Taps Verificar and runs the write through busy and back, as a host's verify does (FUT-9556's signal). */
export function tapAndRun(rerender: ReturnType<typeof render>['rerender'], props: Props) {
  fireEvent.click(screen.getByTestId('domain-verify'));
  rerender(<Card {...props} busy />);
  rerender(<Card {...props} />);
}

/** A synchronous DOM focus, inside act: nothing to await. */
export function focusOn(element: HTMLElement) {
  act(() => {
    HTMLElement.prototype.focus.call(element);
  });
}
/** Records each `scrollIntoView` call (jsdom has none): on which element, and with what. */
export function watchScroll() {
  const calls: { target: Element; options: unknown }[] = [];
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    writable: true,
    value(this: Element, options?: unknown) {
      calls.push({ target: this, options });
    },
  });
  const stop = () => {
    delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  };
  return { calls, stop };
}
