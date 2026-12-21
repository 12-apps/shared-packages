import type { LookupAddress } from 'node:dns';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPublicOnlyLookup, isNonPublicAddress } from './index';

const dns = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock('node:dns', () => dns);

const PUBLIC: LookupAddress = { address: '93.184.216.34', family: 4 };

function resolvesTo(...addresses: LookupAddress[]): void {
  dns.lookup.mockImplementation((_host: string, _options: unknown, done: (e: null, a: LookupAddress[]) => void) =>
    done(null, addresses),
  );
}

/** What a socket dialling `host` is told, as [error, address or addresses]. */
function dial(all: boolean): Promise<[Error | null, unknown]> {
  const lookup = createPublicOnlyLookup(() => new Error('refused here'));
  return new Promise((resolve) => {
    lookup('host.example', { all }, (error, address) => resolve([error, address]));
  });
}

afterEach(() => {
  dns.lookup.mockReset();
});

describe('createPublicOnlyLookup', () => {
  it('hands the socket the public address it resolved', async () => {
    resolvesTo(PUBLIC);
    expect(await dial(false)).toEqual([null, PUBLIC.address]);
    expect(await dial(true)).toEqual([null, [PUBLIC]]);
  });

  it.each([
    ['a loopback address', '127.0.0.1', 4],
    ['the metadata service', '169.254.169.254', 4],
    ['an IPv6 loopback', '::1', 6],
    ['an IPv4 address mapped into IPv6', '::ffff:10.0.0.1', 6],
  ])("fails with the caller's error for %s, even beside a public one", async (_label, address, family) => {
    resolvesTo(PUBLIC, { address, family });
    expect((await dial(true))[0]?.message).toBe('refused here');
  });

  it('refuses a name that resolves to nothing, and passes a DNS failure on as it is', async () => {
    resolvesTo();
    expect((await dial(false))[0]?.message).toBe('refused here');
    const failure = Object.assign(new Error('no such host'), { code: 'ENOTFOUND' });
    dns.lookup.mockImplementation((_h: string, _o: unknown, done: (e: Error) => void) => done(failure));
    expect((await dial(false))[0]).toBe(failure);
  });
});

describe('isNonPublicAddress', () => {
  it('judges an address, and refuses what is not one', () => {
    expect(isNonPublicAddress(PUBLIC.address)).toBe(false);
    expect(isNonPublicAddress('2606:4700::1111')).toBe(false);
    expect(isNonPublicAddress('::ffff:7f00:1')).toBe(true);
    expect(isNonPublicAddress('example.com')).toBe(true);
  });
});
