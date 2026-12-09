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
  const edgeRecords: TenantDomainItem['dnsRecords']['pointing'] = [
    { type: 'A', name: '@', fqdn: 'example.net', values: [DEPLOY] },
    { type: 'CNAME', name: 'www', fqdn: 'www.example.net', values: [EDGE] },
  ];
  const pairWith = (pointing: TenantDomainItem['dnsRecords']['pointing'], extra: Partial<TenantDomainItem> = {}) =>
    item({ dnsRecords: { verification: { type: 'TXT', name: '_check', fqdn: '_check.example.net', values: ['tok'] }, pointing }, ...extra });
  /** An ACTIVE edge pair stored with `www` as principal, its root pointing here and its `www.` answering `www`. */
  const storedWww = (www: boolean | null) =>
    pairWith(edgeRecords, {
      status: 'ACTIVE',
      principal: 'www',
      principalHostname: 'www.example.net',
      dnsPointsHere: www === false ? false : www,
      names: [
        { hostname: 'example.net', dnsPointsHere: true },
        { hostname: 'www.example.net', dnsPointsHere: www },
      ],
    });

  it('an edge pair whose www points here offers no choice: the edge serves www', () => {
    renderRow(storedWww(true));
    expect(screen.queryAllByTestId('domain-principal')).toHaveLength(0);
    expect(screen.queryAllByTestId('domain-principal-edge')).toHaveLength(0);
    expect(screen.getByTestId('domain-answers')).toBeTruthy();
  });

  it('with no per-name answers, a folded `true` is the www pointing here: no choice', () => {
    renderRow(pairWith(edgeRecords, { status: 'ACTIVE', dnsPointsHere: true, principal: 'www', principalHostname: 'www.example.net' }));
    expect(screen.queryAllByTestId('domain-principal')).toHaveLength(0);
  });

  it.each([
    ['null (no www record yet)', null],
    ['false (www points elsewhere)', false],
  ] as const)('an ACTIVE stored www principal with the www at %s keeps its choice, with no edge line (nothing checks it again)', (_label, www) => {
    renderRow(storedWww(www));
    expect(screen.getByTestId('domain-principal')).toBeTruthy();
    expect(screen.queryAllByTestId('domain-principal-edge')).toHaveLength(0);
  });

  it.each([
    ['null (not checked yet)', null],
    ['false (www points elsewhere)', false],
  ] as const)('a PENDING edge pair with the www at %s: the choice, and the line under it', (_label, www) => {
    renderRow(pairWith(edgeRecords, { names: [{ hostname: 'example.net', dnsPointsHere: true }, { hostname: 'www.example.net', dnsPointsHere: www }] }));
    expect(screen.getByTestId('domain-principal')).toBeTruthy();
    expect(screen.getAllByTestId('domain-principal-edge').map((caption) => caption.textContent)).toEqual([
      '«edgePrincipalPending www.example.net»',
    ]);
  });

  it('the choice sits in a box whose long names break inside their part (overflow-wrap is inherited)', () => {
    renderRow(storedWww(null));
    const box = screen.getByTestId('domain-principal-box');
    expect(box.contains(screen.getByTestId('domain-principal'))).toBe(true);
    expect(getComputedStyle(box).overflowWrap).toBe('anywhere');
  });

  it('a PENDING edge pair (www not checked yet) keeps its choice, with one line saying www will be the main address', () => {
    renderCard(pairWith(edgeRecords));
    expect(screen.getByTestId('domain-principal')).toBeTruthy();
    expect(screen.getAllByTestId('domain-principal-edge').map((caption) => caption.textContent)).toEqual([
      '«edgePrincipalPending www.example.net»',
    ]);
  });

  it('a PENDING edge pair whose www already points here: no choice, and the line in its place', () => {
    renderCard(pairWith(edgeRecords, { names: [{ hostname: 'example.net', dnsPointsHere: null }, { hostname: 'www.example.net', dnsPointsHere: true }] }));
    expect(screen.queryAllByTestId('domain-principal')).toHaveLength(0);
    expect(screen.getAllByTestId('domain-principal-edge')).toHaveLength(1);
  });

  it('the line is optional: a pack without its key boots and shows no line', () => {
    const pair = { ...PACK.pair };
    delete pair.edgePrincipalPending;
    const without = createDomainsScreen({ copy: { locales: { 'x-test': { ...PACK, pair } }, defaultLocale: 'x-test' }, components });
    render(
      <without.DomainsCard
        domains={[pairWith(edgeRecords)]}
        removed={[]}
        dnsTargets={[DEPLOY]}
        disabled={false}
        copy={{ ...PACK, pair }}
        writes={{ writes: { errors: [], isPending: () => false, dismiss: vi.fn() }, run: vi.fn(), remove: vi.fn(async () => undefined) }}
      />,
    );
    expect(screen.getByTestId('domain-principal')).toBeTruthy();
    expect(screen.queryAllByTestId('domain-principal-edge')).toHaveLength(0);
  });

  it('a pair with A records for both names keeps its choice, as before, with no edge line', () => {
    renderCard(
      pairWith([
        { type: 'A', name: '@', fqdn: 'example.net', values: [DEPLOY] },
        { type: 'A', name: 'www', fqdn: 'www.example.net', values: [DEPLOY] },
      ]),
    );
    expect(screen.getByTestId('domain-principal')).toBeTruthy();
    expect(screen.queryAllByTestId('domain-principal-edge')).toHaveLength(0);
  });

  it('a pair whose host sent no pointing records keeps its choice', () => {
    renderRow(pairWith([]));
    expect(screen.getByTestId('domain-principal')).toBeTruthy();
  });
});
