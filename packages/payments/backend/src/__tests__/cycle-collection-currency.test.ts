import { describe, expect, it, vi } from 'vitest';

import { createCycleCollector, type CollectableCycle, type CycleCollectionDeps } from '../core/cycle-collection';
import type { MerchantRef, PaymentMethodKind } from '../core/types';

/**
 * A SUBSCRIPTION CYCLE IN DOLLARS (FUT-5898). Reais stay where they always
 * were — the chain head — and a dollar cycle is collected by card at the first
 * provider that charges dollars, never by Pix.
 */

const PLATFORM: MerchantRef = { kind: 'PLATFORM', id: 'platform' };

function cycleIn(currency: string): CollectableCycle {
  return {
    id: `cycle-${currency}`,
    groupId: 'sub-1',
    amount: { amountCents: 9_900, currency },
    customer: { name: 'Acme Inc', email: 'billing@acme.example' },
  };
}

function world(currency: string, providerFor?: (currency: string, method: PaymentMethodKind) => string | null) {
  const charge = vi.fn(async (_merchant: MerchantRef, input: { amount: unknown }) => ({
    provider: 'stripe',
    providerChargeId: 'pi_1',
    snapshot: { status: 'PENDING', amount: input.amount },
    createdAt: new Date('2999-01-01T00:00:00Z'),
  }));
  const instruments = vi.fn(async (_group: string, provider: string) => ({
    instrument: { provider, providerInstrumentId: `pm_${provider}`, providerCustomerId: null },
    hasAny: true,
  }));
  const gateway = providerFor
    ? { charge, providerFor: vi.fn(async (_m: MerchantRef, c: string, method: PaymentMethodKind) => providerFor(c, method)) }
    : { charge };
  const deps = {
    gateway,
    credentials: { defaultProvider: async () => 'pagbank' },
    cycles: { read: async () => ({ cycle: cycleIn(currency), providerChargeId: null }), recordRaised: vi.fn(async () => undefined) },
    instruments,
    merchant: PLATFORM,
    enabled: async () => true,
  } as unknown as CycleCollectionDeps;
  return { collector: createCycleCollector(deps), charge, instruments, gateway };
}

const stripeForDollars = (currency: string) => (currency === 'USD' ? 'stripe' : 'pagbank');

describe('a dollar cycle', () => {
  it('is charged by card at the provider that charges dollars, with the card saved there', async () => {
    const { collector, charge, instruments } = world('USD', stripeForDollars);
    const result = await collector.collectByCard('cycle-USD');
    expect(result.skipped).toBeNull();
    expect(instruments).toHaveBeenCalledWith('sub-1', 'stripe');
    expect(charge.mock.calls[0]?.[1]).toMatchObject({ amount: { amountCents: 9_900, currency: 'USD' } });
  });

  it('is skipped, with nothing sent, when no provider charges dollars', async () => {
    const { collector, charge } = world('USD', () => null);
    expect((await collector.collectByCard('cycle-USD')).skipped).toBe('currency-unsupported');
    expect(charge).not.toHaveBeenCalled();
  });

  it('is never raised as a Pix', async () => {
    const { collector, charge } = world('USD', stripeForDollars);
    expect(await collector.collectByPush('cycle-USD')).toEqual({ skipped: 'currency-unsupported', snapshot: null });
    expect(charge).not.toHaveBeenCalled();
  });
});

describe('a reais cycle', () => {
  it('is collected at the chain head, as before, without asking the gateway', async () => {
    const { collector, instruments, gateway } = world('BRL', stripeForDollars);
    await collector.collectByCard('cycle-BRL');
    expect(instruments).toHaveBeenCalledWith('sub-1', 'pagbank');
    expect('providerFor' in gateway && gateway.providerFor).not.toHaveBeenCalled();
  });

  it('is collected at the head by a gateway that predates providerFor', async () => {
    const { collector, instruments } = world('BRL');
    await collector.collectByCard('cycle-BRL');
    expect(instruments).toHaveBeenCalledWith('sub-1', 'pagbank');
  });
});

describe('a gateway that predates providerFor', () => {
  it('skips a dollar cycle instead of charging it at the reais head', async () => {
    const { collector, charge } = world('USD');
    expect((await collector.collectByCard('cycle-USD')).skipped).toBe('currency-unsupported');
    expect(charge).not.toHaveBeenCalled();
  });
});
