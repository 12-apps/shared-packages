import { describe, expect, it } from 'vitest';

import { syncApplePayDomains, type ApplePayDomainRecord, type ApplePayDomainStore } from '../domain-sync';
import { ApplePayRegistrationError, type ApplePayRegistrationClient } from '../registration';

/**
 * The per-store reconciliation with Apple (FUT-5370), Apple MOCKED at the
 * client: register what is wanted, unregister what left, forget what Apple
 * never held, record Apple's refusals, and ask for a retry only when one can help.
 */

const STORE = 'store-1';

function memoryStore(initial: ApplePayDomainRecord[] = []) {
  const state = { rows: initial.map((row) => ({ ...row, error: undefined as string | undefined })) };
  const store: ApplePayDomainStore = {
    want: async (_tenant, names) => {
      state.rows = state.rows.map((row) => ({ ...row, wanted: names.includes(row.hostname) }));
      for (const name of names) {
        if (!state.rows.some((row) => row.hostname === name)) state.rows.push({ hostname: name, status: 'PENDING', wanted: true, error: undefined });
      }
    },
    rows: async () => state.rows.map(({ hostname, status, wanted }) => ({ hostname, status, wanted })),
    markRegistered: async (_tenant, names) => {
      state.rows = state.rows.map((row) => (names.includes(row.hostname) ? { ...row, status: 'REGISTERED', error: undefined } : row));
    },
    markFailed: async (_tenant, names, error) => {
      state.rows = state.rows.map((row) => (names.includes(row.hostname) ? { ...row, status: 'FAILED', error: error.code } : row));
    },
    noteError: async (_tenant, names, error) => {
      state.rows = state.rows.map((row) => (names.includes(row.hostname) ? { ...row, error: error.code } : row));
    },
    forget: async (_tenant, names) => {
      state.rows = state.rows.filter((row) => !names.includes(row.hostname));
    },
  };
  return { store, current: () => state.rows };
}

function apple(fail?: { register?: Error; unregister?: Error }) {
  const calls: { op: string; domains: readonly string[]; partner: string }[] = [];
  const client: ApplePayRegistrationClient = {
    registerMerchant: async (input) => {
      calls.push({ op: 'register', domains: input.domainNames, partner: input.partnerInternalMerchantIdentifier });
      if (fail?.register) throw fail.register;
    },
    unregisterMerchant: async (input) => {
      calls.push({ op: 'unregister', domains: input.domainNames, partner: input.partnerInternalMerchantIdentifier });
      if (fail?.unregister) throw fail.unregister;
    },
  };
  return { client, calls };
}

const input = (desired: string[]) => ({ tenantId: STORE, merchantName: 'Future Drink', desired });

describe('syncApplePayDomains', () => {
  it('registers a new live domain under the store id and records it REGISTERED', async () => {
    const { store, current } = memoryStore();
    const { client, calls } = apple();
    const result = await syncApplePayDomains(input(['Menu.FutureDrink.com.br']), { store, client });
    expect(calls).toEqual([{ op: 'register', domains: ['menu.futuredrink.com.br'], partner: STORE }]);
    expect(result).toEqual({ registered: ['menu.futuredrink.com.br'], unregistered: [], failed: [], retry: false });
    expect(current()).toMatchObject([{ hostname: 'menu.futuredrink.com.br', status: 'REGISTERED', wanted: true }]);
  });

  it('is idempotent: a store already registered calls Apple not at all', async () => {
    const { store } = memoryStore([{ hostname: 'a.example', status: 'REGISTERED', wanted: true }]);
    const { client, calls } = apple();
    await syncApplePayDomains(input(['a.example']), { store, client });
    expect(calls).toEqual([]);
  });

  it('unregisters a removed domain, then forgets it; a never-sent one is forgotten without a call', async () => {
    const { store, current } = memoryStore([
      { hostname: 'gone.example', status: 'REGISTERED', wanted: true },
      { hostname: 'failed.example', status: 'FAILED', wanted: true },
      { hostname: 'pending.example', status: 'PENDING', wanted: true },
    ]);
    const { client, calls } = apple();
    const result = await syncApplePayDomains(input([]), { store, client });
    // A FAILED name may be held by Apple (a timed-out registration that was applied).
    expect(calls).toEqual([
      { op: 'unregister', domains: ['gone.example'], partner: STORE },
      { op: 'unregister', domains: ['failed.example'], partner: STORE },
    ]);
    expect(result.unregistered).toEqual(['gone.example', 'failed.example']);
    expect(current()).toEqual([]);
  });

  it('records a final refusal as FAILED and does not ask for a retry', async () => {
    const { store, current } = memoryStore();
    const { client } = apple({ register: new ApplePayRegistrationError('REJECTED', 'domain not verified', 400, '{"statusMessage":"x"}') });
    const result = await syncApplePayDomains(input(['a.example']), { store, client });
    expect(result).toMatchObject({ failed: ['a.example'], retry: false });
    expect(current()).toMatchObject([{ hostname: 'a.example', status: 'FAILED', error: 'REJECTED' }]);
  });

  it('asks for a retry on a timeout, and the next pass registers the FAILED name', async () => {
    const { store, current } = memoryStore();
    const first = await syncApplePayDomains(input(['a.example']), {
      store,
      client: apple({ register: new ApplePayRegistrationError('TIMEOUT', 'slow') }).client,
    });
    expect(first.retry).toBe(true);
    const second = await syncApplePayDomains(input(['a.example']), { store, client: apple().client });
    expect(second.registered).toEqual(['a.example']);
    expect(current()).toMatchObject([{ status: 'REGISTERED' }]);
  });

  it('keeps a REGISTERED name whose unregistration failed, with the error, for the next pass', async () => {
    const { store, current } = memoryStore([{ hostname: 'gone.example', status: 'REGISTERED', wanted: true }]);
    const { client } = apple({ unregister: new ApplePayRegistrationError('UPSTREAM_ERROR', '503', 503) });
    const result = await syncApplePayDomains(input([]), { store, client });
    expect(result.retry).toBe(true);
    expect(current()).toMatchObject([{ hostname: 'gone.example', status: 'REGISTERED', wanted: false, error: 'UPSTREAM_ERROR' }]);
  });

  it('sends Apple the whole wanted list when one name is new', async () => {
    const { store } = memoryStore([{ hostname: 'a.example', status: 'REGISTERED', wanted: true }]);
    const { client, calls } = apple();
    const result = await syncApplePayDomains(input(['a.example', 'b.example']), { store, client });
    expect(calls[0]?.domains).toEqual(['a.example', 'b.example']);
    expect(result.registered).toEqual(['b.example']);
  });

  it("forgets a removed name when Apple answers 417 (not registered) instead of retrying it forever", async () => {
    const { store, current } = memoryStore([{ hostname: 'gone.example', status: 'FAILED', wanted: true }]);
    const { client } = apple({ unregister: new ApplePayRegistrationError('REJECTED', 'not registered', 417) });
    const result = await syncApplePayDomains(input([]), { store, client });
    expect(result).toMatchObject({ unregistered: ['gone.example'], failed: [], retry: false });
    expect(current()).toEqual([]);
  });

  it('fails a name that is not a domain on its own and registers its siblings', async () => {
    const { store, current } = memoryStore();
    const { client, calls } = apple();
    const result = await syncApplePayDomains(input(['menu.example.com', 'not a domain']), { store, client });
    expect(calls).toEqual([{ op: 'register', domains: ['menu.example.com'], partner: STORE }]);
    expect(result).toMatchObject({ registered: ['menu.example.com'], failed: ['not a domain'], retry: false });
    expect(current()).toMatchObject([
      { hostname: 'menu.example.com', status: 'REGISTERED' },
      { hostname: 'not a domain', status: 'FAILED', error: 'INVALID_REQUEST' },
    ]);
  });

  it("lets the store's own failure propagate instead of recording it as Apple's", async () => {
    const { store } = memoryStore();
    const { client } = apple();
    const broken = { ...store, markRegistered: async () => { throw new Error('database down'); } };
    await expect(syncApplePayDomains(input(['a.example']), { store: broken, client })).rejects.toThrow('database down');
  });
});
