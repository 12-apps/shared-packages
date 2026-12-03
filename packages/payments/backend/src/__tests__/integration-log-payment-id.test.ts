import { afterEach, describe, expect, it, vi } from 'vitest';

import { withIntegrationLog } from '../core/exchange-adapters';
import { withExchangeContext, withPaymentCorrelation } from '../core/exchange-log';
import { recordWebhookDelivery } from '../core/exchange-webhook';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import type { NormalizedWebhookEvent } from '../core/types';
import { TENANT, pixInput } from './fixtures';
import { PAGBANK, ofOperation, pagbankDownInfinitePayUp, stubFetch, stubLog, timeline, wire, world } from './integration-log-fixtures';

/**
 * FUT-572: every record that names an `order` carries `payment`, the payable's
 * handle with the `--<n>` attempt suffix removed, so ONE timeline query finds a
 * payment's every attempt; and a host may hand in a GETTER for its recorder.
 */

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('withPaymentCorrelation', () => {
  it('adds the handle of the order the ids name', () => {
    expect(withPaymentCorrelation({ order: 'ped-1--3', charge: 'CHG' })).toEqual({ order: 'ped-1--3', charge: 'CHG', payment: 'ped-1' });
    expect(withPaymentCorrelation({ order: 'ped-1' })).toEqual({ order: 'ped-1', payment: 'ped-1' });
  });

  it('keeps a payment the ids already carry, and leaves ids naming no order as they are', () => {
    expect(withPaymentCorrelation({ order: 'ped-1--2', payment: 'pay-7' })).toEqual({ order: 'ped-1--2', payment: 'pay-7' });
    const chargeOnly = { charge: 'CHG' };
    expect(withPaymentCorrelation(chargeOnly)).toBe(chargeOnly);
  });
});

describe('the payment id on recorded exchanges', () => {
  it('a later attempt reference is on the payable handle timeline: create, probe and the walk to the next provider', async () => {
    stubFetch(pagbankDownInfinitePayUp);
    const log = stubLog();

    await world(log).gateway.charge(TENANT, { ...pixInput('ped-retry--2'), idempotencyKey: 'idem-retry' });

    await vi.waitFor(() => expect(timeline(log.records, 'payment', 'ped-retry')).toHaveLength(3));
    expect(log.records.every((record) => record.meta.correlation?.['payment'] === 'ped-retry')).toBe(true);
    expect(log.records.every((record) => record.meta.correlation?.['order'] === 'ped-retry--2')).toBe(true);
  });

  it('a payment set in context wins over the one derived from the order', async () => {
    stubFetch(() => ({ status: 200, body: {} }));
    const log = stubLog();
    const cancelling = {
      name: 'cancelling',
      cancelCharge: async (providerChargeId: string) => {
        await wire(`charges/${providerChargeId}/cancel`);
        return { provider: 'cancelling', providerChargeId, reference: 'ped-ctx--1', status: 'CANCELED' };
      },
    } as unknown as PaymentProviderAdapter;
    const registry = withIntegrationLog(defineProviders({ cancelling } as const), log);

    await withExchangeContext({ correlation: { payment: 'pay-own' } }, () => registry.get('cancelling').cancelCharge?.('CHG_9', PAGBANK));

    await vi.waitFor(() => expect(ofOperation(log.records, 'charge.cancel')).toHaveLength(1));
    expect(ofOperation(log.records, 'charge.cancel')[0]?.meta.correlation).toEqual({ charge: 'CHG_9', order: 'ped-ctx--1', payment: 'pay-own' });
  });

  it('an inbound delivery naming an attempt reference is recorded under its handle', async () => {
    const log = stubLog();
    const paid = { type: 'charge.paid', charge: { providerChargeId: 'ch-w', reference: 'ped-hook--1' } } as unknown as NormalizedWebhookEvent;

    await recordWebhookDelivery({ integrationLog: log }, TENANT, { provider: 'batching', rawBody: '{}', headers: {} }, async () => [paid]);

    expect(log.records.map((record) => record.meta.correlation)).toEqual([{ charge: 'ch-w', order: 'ped-hook--1', payment: 'ped-hook' }]);
  });
});

describe('a getter for the recorder', () => {
  it('is called per record, never before the first exchange, and records like the recorder itself', async () => {
    stubFetch(pagbankDownInfinitePayUp);
    const log = stubLog();
    const getter = vi.fn(() => log);

    const { gateway } = world(getter);
    expect(getter).not.toHaveBeenCalled();
    await gateway.charge(TENANT, { ...pixInput('ped-lazy'), idempotencyKey: 'idem-lazy' });

    await vi.waitFor(() => expect(timeline(log.records, 'payment', 'ped-lazy')).toHaveLength(3));
    expect(getter).toHaveBeenCalled();
  });

  it('the same getter twice is one log, and a different log is still refused', () => {
    const getter = () => stubLog();
    const registry = defineProviders({ cancelling: { name: 'cancelling' } as unknown as PaymentProviderAdapter } as const);
    const logged = withIntegrationLog(registry, getter);

    expect(withIntegrationLog(logged, getter)).toBe(logged);
    expect(() => withIntegrationLog(logged, stubLog())).toThrow(/another integration log/);
  });
});
