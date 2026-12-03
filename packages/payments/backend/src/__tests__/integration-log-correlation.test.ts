import { afterEach, describe, expect, it, vi } from 'vitest';

import type { CredentialStore } from '../core/credential-store';
import { withIntegrationLog } from '../core/exchange-adapters';
import { recordWebhookDelivery } from '../core/exchange-webhook';
import { createPaymentsGateway } from '../core/gateway';
import type { PaymentProviderAdapter } from '../core/provider';
import { defineProviders } from '../core/registry';
import type { ChargeSnapshot, NormalizedWebhookEvent } from '../core/types';
import { createMemoryAttemptLedger, createMemoryChargeStore } from '../memory';
import { createMemoryWebhookInbox } from '../memory-webhook-inbox';
import { pagbankProvider } from '../providers/pagbank';
import { PT_BR_PAGBANK_COPY } from '../providers/pt-BR';
import { TENANT, pixInput } from './fixtures';
import { PAGBANK, ofOperation, stubFetch, stubLog, timeline, wire, world } from './integration-log-fixtures';

/**
 * FUT-572, review round 1: every record lands on the payment's timeline — the
 * calls a webhook delivery makes back to the provider, a capture or refund
 * whose id travels inside an input object, a walk that recovers a charge its
 * own write lost — and a delivery naming several payments is on each one's.
 */

afterEach(() => {
  vi.unstubAllGlobals();
});

const infinitePayDelivery = (body: Record<string, unknown>) => ({
  provider: 'infinitepay',
  rawBody: JSON.stringify(body),
  headers: { 'content-type': 'application/json' },
});

describe('a webhook delivery: its ask-backs are on the payment timeline', () => {
  it('ACCEPTED: the order timeline holds the delivery AND the payment_check it made, under the same ids', async () => {
    stubFetch((address) => (address.endsWith('/payment_check') ? { status: 200, body: { success: true, paid: true, amount: 12_50 } } : undefined));
    const log = stubLog();
    await world(log).gateway.handleWebhook(TENANT, infinitePayDelivery({ order_nsu: 'order-ask-1', transaction_nsu: 'tx-1', slug: 'sl', invoice_slug: 'sl' }));

    await vi.waitFor(() => expect(ofOperation(log.records, 'webhook.verify')).toHaveLength(1));
    const operations = timeline(log.records, 'order', 'order-ask-1').map((record) => record.meta.operation);
    expect(operations).toEqual(expect.arrayContaining(['webhook.delivery', 'webhook.verify']));
    const inbound = log.records.find((record) => record.direction === 'inbound');
    expect(inbound?.meta.correlation).toEqual({ order: 'order-ask-1', charge: 'order-ask-1', payment: 'order-ask-1' });
    expect(ofOperation(log.records, 'webhook.verify')[0]?.meta).toMatchObject({ tenantId: 'tenant-1', correlation: inbound?.meta.correlation });
  });

  it('REFUSED: the ask-back is still on the order the body names, and the refused body itself is not stored', async () => {
    stubFetch((address) => (address.endsWith('/payment_check') ? { status: 200, body: { success: false, paid: false } } : undefined));
    const log = stubLog();
    await expect(world(log).gateway.handleWebhook(TENANT, infinitePayDelivery({ order_nsu: 'order-ask-2', paid: true }))).rejects.toThrow();

    await vi.waitFor(() => expect(ofOperation(log.records, 'webhook.verify')).toHaveLength(1));
    const operations = timeline(log.records, 'order', 'order-ask-2').map((record) => record.meta.operation);
    expect(operations).toEqual(expect.arrayContaining(['webhook.delivery', 'webhook.verify']));
    const inbound = log.records.find((record) => record.direction === 'inbound');
    expect(inbound?.capture.outcome).toBe('refused');
    // Anyone can POST a webhook URL: what they sent is metadata, never a row of content.
    expect(JSON.stringify(inbound?.capture.request)).not.toContain('order-ask-2');
    expect(inbound?.capture.request).toEqual({
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: { notRecorded: 'refused delivery', bytes: expect.any(Number) },
    });
  });

  it('a delivery naming TWO payments is recorded once per payment, so each timeline finds it', async () => {
    const log = stubLog();
    const paid = (charge: string, order: string): NormalizedWebhookEvent =>
      ({ type: 'charge.paid', charge: { providerChargeId: charge, reference: order } }) as unknown as NormalizedWebhookEvent;
    const delivery = { provider: 'batching', rawBody: '{"batch":2}', headers: {} };

    await recordWebhookDelivery({ integrationLog: log }, TENANT, delivery, async () => [paid('ch-a', 'order-a'), paid('ch-b', 'order-b'), paid('ch-a', 'order-a')]);

    expect(log.records.map((record) => record.meta.correlation)).toEqual([
      { charge: 'ch-a', order: 'order-a', payment: 'order-a' },
      { charge: 'ch-b', order: 'order-b', payment: 'order-b' },
    ]);
    expect(log.records.every((record) => record.capture.response?.body !== undefined)).toBe(true);
  });
});

describe('a call whose first argument is an input object is recorded under the charge it names', () => {
  const loggedPagBank = (log: ReturnType<typeof stubLog>) =>
    withIntegrationLog(defineProviders({ pagbank: pagbankProvider(PT_BR_PAGBANK_COPY) } as const), log).get('pagbank');

  it('a FAILED capture carries the charge from its input', async () => {
    stubFetch(() => ({ status: 400, body: { error_messages: [{ code: 'invalid_parameter' }] } }));
    const log = stubLog();
    await expect(loggedPagBank(log).captureCharge?.({ providerChargeId: 'CHG_1' }, PAGBANK)).rejects.toThrow();

    await vi.waitFor(() => expect(ofOperation(log.records, 'charge.capture').length).toBeGreaterThan(0));
    for (const record of ofOperation(log.records, 'charge.capture')) {
      expect(record.meta).toMatchObject({ integration: 'pagbank', correlation: { charge: 'CHG_1' } });
    }
  });

  it('a FAILED refund carries the charge from its input', async () => {
    stubFetch(() => ({ status: 400, body: { error_messages: [{ code: 'invalid_parameter' }] } }));
    const log = stubLog();
    await expect(loggedPagBank(log).refund?.({ providerChargeId: 'CHG_2' }, PAGBANK)).rejects.toThrow();

    await vi.waitFor(() => expect(ofOperation(log.records, 'refund').length).toBeGreaterThan(0));
    expect(ofOperation(log.records, 'refund')[0]?.meta.correlation).toMatchObject({ charge: 'CHG_2' });
  });

  it('a cancel carries the charge it was given and the order its answer names', async () => {
    stubFetch(() => ({ status: 200, body: {} }));
    const log = stubLog();
    const cancelling = {
      name: 'cancelling',
      cancelCharge: async (providerChargeId: string) => {
        await wire(`charges/${providerChargeId}/cancel`);
        return { provider: 'cancelling', providerChargeId, reference: 'order-cancel-1', status: 'CANCELED' };
      },
    } as unknown as PaymentProviderAdapter;
    await withIntegrationLog(defineProviders({ cancelling } as const), log).get('cancelling').cancelCharge?.('CHG_3', PAGBANK);

    await vi.waitFor(() => expect(ofOperation(log.records, 'charge.cancel')).toHaveLength(1));
    expect(ofOperation(log.records, 'charge.cancel')[0]?.meta.correlation).toEqual({ charge: 'CHG_3', order: 'order-cancel-1', payment: 'order-cancel-1' });
  });
});

describe('a walk that recovers a charge its own write lost', () => {
  it('records the recovery read under the attempt that created the charge', async () => {
    stubFetch(() => ({ status: 200, body: {} }));
    const log = stubLog();
    const recovering = {
      name: 'recovering',
      capabilities: { methods: ['PIX'], confirmation: 'PROVIDER' },
      getCharge: async (providerChargeId: string): Promise<ChargeSnapshot> => {
        await wire(`charges/${providerChargeId}`, 'GET');
        return { provider: 'recovering', providerChargeId, reference: 'order-recover-1', status: 'PENDING', amount: pixInput().amount, method: 'PIX' } as ChargeSnapshot;
      },
    } as unknown as PaymentProviderAdapter;
    const credentials: CredentialStore = {
      providerChain: async () => ['recovering'],
      defaultProvider: async () => 'recovering',
      getCredentials: async () => ({ environment: 'PRODUCTION', fields: {} }),
    };
    const attempts = createMemoryAttemptLedger();
    // Attempt 2 created the charge; the charge row was never written.
    await attempts.record({ merchant: TENANT, idempotencyKey: 'idem-recover-1', reference: 'order-recover-1', provider: 'recovering', attemptNo: 2, outcome: 'SUCCEEDED', providerChargeId: 'ch-recover-1' });
    const gateway = createPaymentsGateway({
      providers: defineProviders({ recovering } as const),
      credentials,
      charges: createMemoryChargeStore(),
      webhooks: createMemoryWebhookInbox(),
      attempts,
      integrationLog: log,
    });

    await gateway.charge(TENANT, { ...pixInput('order-recover-1'), idempotencyKey: 'idem-recover-1' }).catch(() => undefined);
    await vi.waitFor(() => expect(ofOperation(log.records, 'charge.refresh')).toHaveLength(1));
    expect(ofOperation(log.records, 'charge.refresh')[0]?.meta).toMatchObject({ attempt: 2, correlation: { charge: 'ch-recover-1' } });
  });
});
