// @vitest-environment jsdom
/**
 * The records card with an edge: a pair shows an A row for @ and a CNAME row
 * for www, a subdomain one CNAME row, each from the records the HOST built
 * (`dnsRecords.pointing`), with no address of the deploy where the edge goes.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  TENANT_DOMAINS_COPY_SHAPE,
  createDomainsScreen,
  type TenantDomainItem,
  type TenantDomainsComponents,
  type TenantDomainsCopy,
} from '../domains/react';

afterEach(cleanup);

const EDGE = 'edge.example.org';
const DEPLOY = '203.0.113.10';

/** A pack whose every word names its key: text `«key»`, a sentence `«key arg…»`. */
function packOf(): TenantDomainsCopy {
  const group = (shape: Record<string, 'text' | 'sentence'>) =>
    Object.fromEntries(
      Object.entries(shape).map(([key, kind]) => [
        key,
        kind === 'text' ? `«${key}»` : (...args: unknown[]) => `«${[key, ...args].join(' ')}»`,
      ]),
    );
  const pair = {
    ...group(TENANT_DOMAINS_COPY_SHAPE.pair),
    pairAnnouncement: () => ({ before: '«both»', and: ' + ', after: '' }),
    answersAt: () => ({ before: '«answersAt»', after: '' }),
    redirectsFrom: () => ({ before: '', after: '' }),
    locale: 'en-GB',
  };
  return { records: group(TENANT_DOMAINS_COPY_SHAPE.records), pair, closeAlert: '«close»' } as unknown as TenantDomainsCopy;
}

const PACK = packOf();
const components: TenantDomainsComponents = {
  ConfirmButton: ({ children, dataTestId }) => (
    <button type="button" data-testid={dataTestId}>
      {children}
    </button>
  ),
  Segmented: ({ dataTestId }) => <div data-testid={dataTestId} />,
};
const screenOf = createDomainsScreen({ copy: { locales: { 'x-test': PACK }, defaultLocale: 'x-test' }, components });

function item(extra: Partial<TenantDomainItem>): TenantDomainItem {
  return {
    id: 'd1',
    hostname: 'example.net',
    wwwHostname: 'www.example.net',
    principal: 'root',
    principalHostname: 'example.net',
    status: 'PENDING',
    recordName: '_check.example.net',
    dnsRecords: { verification: { type: 'TXT', name: '_check', fqdn: '_check.example.net', values: ['tok'] }, pointing: [] },
    dnsPointsHere: null,
    canonical: false,
    archived: false,
    archivedAt: null,
    archivedBy: null,
    verifiedAt: null,
    createdAt: '2026-01-01T00:00:00Z',
    ...extra,
  };
}

function renderRow(domain: TenantDomainItem): void {
  render(
    <screenOf.DomainsCard
      domains={[domain]}
      removed={[]}
      dnsTargets={[DEPLOY]}
      disabled={false}
      copy={PACK}
      writes={{ writes: { errors: [], isPending: () => false, dismiss: vi.fn() }, run: vi.fn(), remove: vi.fn(async () => undefined) }}
    />,
  );
}

function renderCard(domain: TenantDomainItem): HTMLElement {
  renderRow(domain);
  return screen.getByTestId('domain-dns-target');
}

const valuesOf = (scope: HTMLElement) =>
  within(scope)
    .getAllByRole('textbox')
    .map((field) => (field as HTMLInputElement).value);

describe('the records card with an edge', () => {
  it('a pair: an A row for @ to the deploy and a CNAME row for www to the edge', () => {
    const records = renderCard(
      item({
        dnsRecords: {
          verification: { type: 'TXT', name: '_check', fqdn: '_check.example.net', values: ['tok'] },
          pointing: [
            { type: 'A', name: '@', fqdn: 'example.net', values: [DEPLOY] },
            { type: 'CNAME', name: 'www', fqdn: 'www.example.net', values: [EDGE] },
          ],
        },
      }),
    );
    expect(valuesOf(records)).toEqual(['A', '@', DEPLOY, 'CNAME', 'www', EDGE]);
    expect(within(records).getAllByText('«recordLabel CNAME»').length).toBeGreaterThan(0);
  });

  it("a subdomain: ONE CNAME row to the edge, never the deploy's address", () => {
    const records = renderCard(
      item({
        hostname: 'shop.example.net',
        wwwHostname: null,
        principalHostname: 'shop.example.net',
        recordName: '_check.shop.example.net',
        dnsRecords: {
          verification: { type: 'TXT', name: '_check.shop', fqdn: '_check.shop.example.net', values: ['tok'] },
          pointing: [{ type: 'CNAME', name: 'shop', fqdn: 'shop.example.net', values: [EDGE] }],
        },
      }),
    );
    expect(valuesOf(records)).toEqual(['CNAME', 'shop', EDGE]);
    expect(within(records).getByText('2. «pointWithRecord CNAME»')).toBeTruthy();
    expect(records.textContent).not.toContain(DEPLOY);
  });

  it("a subdomain whose host sent no pointing records: the deploy's addresses, as before", () => {
    const records = renderCard(
      item({ hostname: 'shop.example.net', wwwHostname: null, principalHostname: 'shop.example.net', recordName: '_check.shop.example.net' }),
    );
    expect(valuesOf(records)).toEqual(['A', 'shop', DEPLOY]);
  });
});

describe('the principal choice with an edge', () => {
  const pairWith = (pointing: TenantDomainItem['dnsRecords']['pointing'], extra: Partial<TenantDomainItem> = {}) =>
    item({ dnsRecords: { verification: { type: 'TXT', name: '_check', fqdn: '_check.example.net', values: ['tok'] }, pointing }, ...extra });

  it('a pair whose www goes through the edge offers no choice: its root only redirects to www', () => {
    renderCard(
      pairWith(
        [
          { type: 'A', name: '@', fqdn: 'example.net', values: [DEPLOY] },
          { type: 'CNAME', name: 'www', fqdn: 'www.example.net', values: [EDGE] },
        ],
        { principal: 'www', principalHostname: 'www.example.net' },
      ),
    );
    expect(screen.queryByTestId('domain-principal')).toBeNull();
  });

  const edgeRecords: TenantDomainItem['dnsRecords']['pointing'] = [
    { type: 'A', name: '@', fqdn: 'example.net', values: [DEPLOY] },
    { type: 'CNAME', name: 'www', fqdn: 'www.example.net', values: [EDGE] },
  ];

  it('a PENDING edge pair says, in one caption, that its www will be the main address', () => {
    renderCard(pairWith(edgeRecords));
    expect(screen.getAllByTestId('domain-principal-edge').map((caption) => caption.textContent)).toEqual([
      '«edgePrincipalPending www.example.net»',
    ]);
  });

  it('an ACTIVE edge pair has no caption: its answers line says where it answers', () => {
    renderRow(pairWith(edgeRecords, { status: 'ACTIVE', dnsPointsHere: true, principal: 'www', principalHostname: 'www.example.net' }));
    expect(screen.queryByTestId('domain-principal-edge')).toBeNull();
    expect(screen.getByTestId('domain-answers')).toBeTruthy();
  });

  it('a pair with A records for both names keeps its choice, as before', () => {
    renderCard(
      pairWith([
        { type: 'A', name: '@', fqdn: 'example.net', values: [DEPLOY] },
        { type: 'A', name: 'www', fqdn: 'www.example.net', values: [DEPLOY] },
      ]),
    );
    expect(screen.getByTestId('domain-principal')).toBeTruthy();
    expect(screen.queryByTestId('domain-principal-edge')).toBeNull();
  });

  it('a pair whose host sent no pointing records keeps its choice', () => {
    renderRow(pairWith([]));
    expect(screen.getByTestId('domain-principal')).toBeTruthy();
  });
});
