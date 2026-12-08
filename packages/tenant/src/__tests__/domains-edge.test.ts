/**
 * Names served through an edge (a CDN's custom hostnames): every name that is
 * not a zone apex points to the edge's hostname with ONE CNAME, the apex keeps
 * its A/AAAA records to the deploy, and the pointing check accepts the CNAME,
 * the edge's addresses, or still the deploy's own, so a name moving over is
 * never told "not pointed" while it is served.
 */
import { describe, expect, it } from 'vitest';

import { createDnsChecks } from '../domains/checks';
import { createDomainDns, edgeTargetFor, edgeTargetOf, wwwCompanionOf } from '../domains/dns-names';
import type { TenantDomainResolver } from '../domains/port';
import { TenantConfigError } from '../validate';

const EDGE = 'edge.example.org';
const DEPLOY = '203.0.113.10';
const EDGE_IP = '198.51.100.7';

const records = () => createDomainDns({ recordPrefix: '_acme-check' });
const domain = (hostname: string) => ({ hostname, wwwHostname: wwwCompanionOf(hostname), verificationToken: 'tok-1' });

function resolver(answers: { a?: Record<string, string[]>; cname?: Record<string, string[]> | null } = {}): TenantDomainResolver & {
  asked: string[];
} {
  const asked: string[] = [];
  const lookup = (table: Record<string, string[]> | undefined, kind: string) => async (name: string) => {
    asked.push(`${kind} ${name}`);
    return table?.[name] ?? [];
  };
  const base: TenantDomainResolver & { asked: string[] } = {
    asked,
    txt: async () => [],
    ipv4: lookup(answers.a, 'a'),
    ipv6: async () => [],
  };
  if (answers.cname !== null) base.cname = lookup(answers.cname ?? {}, 'cname');
  return base;
}

const checks = (r: TenantDomainResolver, edge: string | null = EDGE, targets: string[] = [DEPLOY]) =>
  createDnsChecks({ resolver: r, dnsTargets: () => targets, recordPrefix: '_acme-check', edgeTarget: () => edge });

describe('the edge target', () => {
  it('is one spelling of a hostname, and nothing else', () => {
    expect(edgeTargetOf(' Edge.Example.ORG. ')).toBe(EDGE);
    expect(edgeTargetOf('')).toBeNull();
    expect(edgeTargetOf(undefined)).toBeNull();
    expect(edgeTargetOf(DEPLOY)).toBeNull();
    expect(edgeTargetOf('2001:db8::1')).toBeNull();
  });

  it('applies to every name but a zone apex', () => {
    expect(edgeTargetFor('www.acme.com.br', EDGE)).toBe(EDGE);
    expect(edgeTargetFor('shop.acme.com', EDGE)).toBe(EDGE);
    expect(edgeTargetFor('acme.com.br', EDGE)).toBeNull();
    expect(edgeTargetFor('www.acme.com.br', null)).toBeNull();
  });
});

describe('the records with an edge', () => {
  it('a pair: an A for @ to the deploy, ONE CNAME for www to the edge; the TXT unchanged', () => {
    const dns = records().recordsOf(domain('acme.com.br'), [DEPLOY], EDGE);
    expect(dns.pointing).toEqual([
      { type: 'A', name: '@', fqdn: 'acme.com.br', values: [DEPLOY] },
      { type: 'CNAME', name: 'www', fqdn: 'www.acme.com.br', values: [EDGE] },
    ]);
    expect(dns.verification).toEqual({ type: 'TXT', name: '_acme-check', fqdn: '_acme-check.acme.com.br', values: ['tok-1'] });
    expect(dns.replaceRecordsNamed).toEqual(['@', 'www']);
  });

  it('a subdomain: one CNAME, even beside a dual-stacked deploy', () => {
    const dns = records().recordsOf(domain('menu.acme.com.br'), [DEPLOY, '2001:db8::1'], EDGE);
    expect(dns.pointing).toEqual([{ type: 'CNAME', name: 'menu', fqdn: 'menu.acme.com.br', values: [EDGE] }]);
  });

  it('no edge (absent, null or an address): the records of today', () => {
    const today = records().recordsOf(domain('acme.com.br'), [DEPLOY]);
    expect(records().recordsOf(domain('acme.com.br'), [DEPLOY], null)).toEqual(today);
    expect(records().recordsOf(domain('acme.com.br'), [DEPLOY], '192.0.2.1')).toEqual(today);
    expect(today.pointing.map((record) => record.type)).toEqual(['A', 'A']);
  });
});

describe('pointing through the edge', () => {
  it('a CNAME to the edge points here, whatever its spelling, with no address asked', async () => {
    const r = resolver({ cname: { 'www.acme.com': ['Edge.Example.org.'] } });
    await expect(checks(r).pointsHere('www.acme.com')).resolves.toBe(true);
    expect(r.asked).toEqual(['cname www.acme.com']);
  });

  it("no CNAME answer (a flattening provider): the edge's addresses point here", async () => {
    const r = resolver({ a: { 'shop.acme.com': [EDGE_IP], [EDGE]: [EDGE_IP] } });
    await expect(checks(r).pointsHere('shop.acme.com')).resolves.toBe(true);
  });

  it("a host without a cname lookup checks by address, the deploy's still counting", async () => {
    const r = resolver({ a: { 'www.acme.com': [DEPLOY] }, cname: null });
    await expect(checks(r).pointsHere('www.acme.com')).resolves.toBe(true);
    const elsewhere = resolver({ a: { 'www.acme.com': ['192.0.2.99'], [EDGE]: [EDGE_IP] }, cname: null });
    await expect(checks(elsewhere).pointsHere('www.acme.com')).resolves.toBe(false);
  });

  it("a CNAME to another name: the deploy's addresses still point here, the edge's do not", async () => {
    const toRoot = resolver({ cname: { 'www.acme.com': ['acme.com'] }, a: { 'www.acme.com': [DEPLOY], [EDGE]: [EDGE_IP] } });
    await expect(checks(toRoot).pointsHere('www.acme.com')).resolves.toBe(true);
    const shared = resolver({ cname: { 'www.acme.com': ['other.example.com'] }, a: { 'www.acme.com': [EDGE_IP], [EDGE]: [EDGE_IP] } });
    await expect(checks(shared).pointsHere('www.acme.com')).resolves.toBe(false);
    expect(shared.asked).not.toContain(`a ${EDGE}`);
  });

  it('unknown stays unknown: nothing resolves, or a failing lookup', async () => {
    await expect(checks(resolver()).pointsHere('www.acme.com')).resolves.toBeNull();
    const failing: TenantDomainResolver = {
      txt: async () => [],
      ipv4: async () => Promise.reject(new Error('SERVFAIL')),
      ipv6: async () => Promise.reject(new Error('SERVFAIL')),
      cname: () => {
        throw new Error('not mocked');
      },
    };
    await expect(checks(failing).pointsHere('www.acme.com')).resolves.toBeNull();
  });

  it('the apex is never checked through the edge', async () => {
    const r = resolver({ a: { 'acme.com': [DEPLOY] }, cname: { 'acme.com': [EDGE] } });
    await expect(checks(r).pointsHere('acme.com')).resolves.toBe(true);
    expect(r.asked).toEqual(['a acme.com']);
  });

  it('reads the edge on every call: none means the A/AAAA check of today', async () => {
    const edges: (string | null)[] = [null, EDGE];
    const r = resolver({ a: { 'www.acme.com': [EDGE_IP] }, cname: { 'www.acme.com': [EDGE] } });
    const reading = createDnsChecks({
      resolver: r,
      dnsTargets: () => [DEPLOY],
      recordPrefix: '_acme-check',
      edgeTarget: () => edges.shift() ?? null,
    });
    await expect(reading.pointsHere('www.acme.com')).resolves.toBe(false);
    await expect(reading.pointsHere('www.acme.com')).resolves.toBe(true);
  });
});

describe('the edge config', () => {
  const keyOf = (build: () => unknown): string => {
    try {
      build();
    } catch (error) {
      expect(error).toBeInstanceOf(TenantConfigError);
      return (error as TenantConfigError).key;
    }
    throw new Error('expected a TenantConfigError');
  };

  it('names an edge target or a cname lookup that is not a function', () => {
    const base = { resolver: resolver(), dnsTargets: () => [], recordPrefix: '_x' };
    expect(keyOf(() => createDnsChecks({ ...base, edgeTarget: EDGE } as never))).toBe('edgeTarget');
    expect(keyOf(() => createDnsChecks({ ...base, resolver: { ...resolver(), cname: 'no' } } as never))).toBe('resolver.cname');
  });
});
