// @vitest-environment jsdom
/**
 * A restored domain's row comes to the top of the page and takes the focus
 * (FUT-9323), each time it is restored: the list it lands in can be long.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import {
  TENANT_DOMAINS_COPY_SHAPE,
  createDomainsScreen,
  type TenantDomainItem,
  type TenantDomainWrite,
  type TenantDomainsCopy,
} from '../domains/react';
import { DomainsScreenProvider } from '../domains/react/context';
import { DomainRow } from '../domains/react/row';

afterEach(cleanup);

/** Every word names its key. */
const group = (shape: Record<string, 'text' | 'sentence'>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(shape).map(([key, kind]) => [key, kind === 'text' ? `«${key}»` : () => `«${key}»`]));

const PACK = {
  records: group(TENANT_DOMAINS_COPY_SHAPE.records),
  pair: {
    ...group(TENANT_DOMAINS_COPY_SHAPE.pair),
    pairAnnouncement: () => ({ before: '', and: ' + ', after: '' }),
    answersAt: () => ({ before: '', after: '' }),
    redirectsFrom: () => ({ before: '', after: '' }),
    locale: 'en-GB',
  },
  closeAlert: '«close»',
} as unknown as TenantDomainsCopy;

const { DomainsCard } = createDomainsScreen({
  copy: { locales: { 'x-test': PACK }, defaultLocale: 'x-test' },
  components: { ConfirmButton: () => null, Segmented: () => null },
});

const GONE: TenantDomainItem = {
  id: 'gone',
  hostname: 'example.net',
  wwwHostname: null,
  principal: 'root',
  principalHostname: 'example.net',
  status: 'PENDING',
  recordName: '_check.example.net',
  dnsRecords: { verification: { type: 'TXT', name: '_check', fqdn: '_check.example.net', values: ['tok-123'] }, pointing: [] },
  dnsPointsHere: null,
  canonical: false,
  archived: true,
  archivedAt: '2026-12-10T12:00:00Z',
  archivedBy: null,
  verifiedAt: null,
  createdAt: '2026-01-01T00:00:00Z',
};

it('brings a restored row to the top and gives it the focus, the second time too', async () => {
  const seen: [Element, unknown][] = [];
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element, how) {
    seen.push([this, how]);
  };
  const run = vi.fn((write: TenantDomainWrite<TenantDomainItem>) => {
    if (write.kind === 'restore') write.settled?.(null);
  });
  const card = (live: boolean) => (
    <DomainsCard
      domains={live ? [{ ...GONE, archived: false }] : []}
      removed={live ? [] : [GONE]}
      dnsTargets={['203.0.113.10']}
      disabled={false}
      copy={PACK}
      writes={{ writes: { errors: [], isPending: () => false, dismiss: vi.fn() }, run, remove: async () => undefined }}
    />
  );
  const view = render(card(false));
  for (const time of [1, 2]) {
    fireEvent.click(screen.getByTestId('domain-restore'));
    view.rerender(card(true));
    const row = screen.getByRole('region', { name: 'example.net' });
    await waitFor(() => expect(seen).toHaveLength(time));
    expect(seen[time - 1]).toEqual([row, { block: 'start' }]);
    await waitFor(() => expect(document.activeElement).toBe(row));
    view.rerender(card(false));
  }
});

it('brings a restored row into view once: the row coming back later without a restore moves nothing', async () => {
  const seen: Element[] = [];
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
    seen.push(this);
  };
  const run = vi.fn((write: TenantDomainWrite<TenantDomainItem>) => {
    if (write.kind === 'restore') write.settled?.(null);
  });
  const card = (live: boolean) => (
    <DomainsCard
      domains={live ? [{ ...GONE, archived: false }] : []}
      removed={live ? [] : [GONE]}
      dnsTargets={['203.0.113.10']}
      disabled={false}
      copy={PACK}
      writes={{ writes: { errors: [], isPending: () => false, dismiss: vi.fn() }, run, remove: async () => undefined }}
    />
  );
  const view = render(card(false));
  fireEvent.click(screen.getByTestId('domain-restore'));
  view.rerender(card(true));
  await waitFor(() => expect(seen).toHaveLength(1));
  view.rerender(card(false));
  view.rerender(card(true));
  // `rerender` runs in act(): the row's effects have run by now, so a second reveal would already be seen.
  expect(seen).toHaveLength(1);
});

it('the row itself: told to show, it comes to the top once, takes the focus with no scroll of its own, and says it did', async () => {
  const seen: [Element, unknown][] = [];
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element, how) {
    seen.push([this, how]);
  };
  const focus = vi.spyOn(HTMLElement.prototype, 'focus');
  const onRevealed = vi.fn();
  const row = (reveal: boolean) => (
    <DomainsScreenProvider value={{ copy: PACK, components: { ConfirmButton: () => null, Segmented: () => null } }}>
      <DomainRow
        domain={{ ...GONE, archived: false }}
        dnsTargets={['203.0.113.10']}
        disabled={false}
        busy={false}
        reveal={reveal}
        onRevealed={onRevealed}
        onVerify={vi.fn()}
        onPrincipal={vi.fn()}
        onRemove={async () => undefined}
      />
    </DomainsScreenProvider>
  );
  try {
    const view = render(row(false));
    expect([seen.length, focus.mock.calls.length]).toEqual([0, 0]);
    view.rerender(row(true));
    const shown = screen.getByTestId('domain-row');
    await waitFor(() => expect(document.activeElement).toBe(shown));
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    // The card takes `reveal` back at once: the row still comes into view, once.
    view.rerender(row(false));
    await waitFor(() => expect(seen).toEqual([[shown, { block: 'start' }]]));
    expect(onRevealed).toHaveBeenCalledTimes(1);
  } finally {
    focus.mockRestore();
  }
});
