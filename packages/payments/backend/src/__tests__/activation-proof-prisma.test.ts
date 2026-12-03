import { describe, expect, it, vi } from 'vitest';

import {
  createPrismaActivationProofStore,
  type ActivationConfigDelegate,
  type ActivationWebhookDelegate,
} from '../activation/prisma';
import { TENANT } from './fixtures';

/**
 * The Prisma proof store behind the activation reconcile sweep (FUT-572).
 * What it pins is the exact queries: the JSON null filter the host's
 * `Prisma.AnyNull` sentinel stands for, and the anti-forgery
 * `status: 'PROCESSED'` narrowing — the sweep never sees an inbox row's
 * status, so only this query keeps a RECEIVED or FAILED delivery from
 * activating a provider.
 */

/** Stands in for `Prisma.AnyNull`: the store must pass it through untouched. */
const ANY_NULL = Object.freeze({ sentinel: 'AnyNull' });

function world() {
  const providerConfig = { findMany: vi.fn<ActivationConfigDelegate['findMany']>().mockResolvedValue([]) };
  const webhookEvents = { findFirst: vi.fn<ActivationWebhookDelegate['findFirst']>().mockResolvedValue(null) };
  const store = createPrismaActivationProofStore({ providerConfig, webhookEvents, anyNull: ANY_NULL });
  return { providerConfig, webhookEvents, store };
}

describe('createPrismaActivationProofStore — listOutstanding', () => {
  it('asks for unproven TENANT rows with a pending verification, bounded by the limit', async () => {
    const { providerConfig, store: proofs } = world();

    await proofs.listOutstanding(25);

    expect(providerConfig.findMany).toHaveBeenCalledWith({
      where: { merchantKind: 'TENANT', chargeVerifiedAt: null, pendingVerification: { not: ANY_NULL } },
      take: 25,
      select: { merchantId: true, provider: true, pendingVerification: true },
    });
    expect(providerConfig.findMany.mock.calls[0]?.[0].where.pendingVerification.not).toBe(ANY_NULL);
  });

  it('maps each row to its tenant merchant and its stored string reference', async () => {
    const { providerConfig, store: proofs } = world();
    providerConfig.findMany.mockResolvedValue([
      { merchantId: TENANT.id, provider: 'infinitepay', pendingVerification: { reference: 'verify-ref' } },
    ]);

    await expect(proofs.listOutstanding(25)).resolves.toStrictEqual([
      { merchant: { kind: 'TENANT', id: TENANT.id }, provider: 'infinitepay', reference: 'verify-ref' },
    ]);
  });

  it('reports a null reference when the pending JSON holds no string one', async () => {
    const { providerConfig, store: proofs } = world();
    providerConfig.findMany.mockResolvedValue([
      { merchantId: 'a', provider: 'stone', pendingVerification: { reference: 42 } },
      { merchantId: 'b', provider: 'stone', pendingVerification: {} },
      { merchantId: 'c', provider: 'stone', pendingVerification: null },
    ]);

    const outstanding = await proofs.listOutstanding(25);

    expect(outstanding.map((row) => row.reference)).toStrictEqual([null, null, null]);
  });
});

describe('createPrismaActivationProofStore — findProcessedDeliveryPayload', () => {
  it("searches only the merchant's PROCESSED deliveries from the provider whose payload contains the reference", async () => {
    const { webhookEvents, store: proofs } = world();

    await proofs.findProcessedDeliveryPayload(TENANT, 'infinitepay', 'verify-ref');

    expect(webhookEvents.findFirst).toHaveBeenCalledWith({
      where: {
        merchantKind: 'TENANT',
        merchantId: TENANT.id,
        provider: 'infinitepay',
        status: 'PROCESSED',
        payload: { contains: 'verify-ref' },
      },
      select: { payload: true },
    });
  });

  it('answers the raw payload, or null when no delivery matches', async () => {
    const { webhookEvents, store: proofs } = world();

    await expect(proofs.findProcessedDeliveryPayload(TENANT, 'infinitepay', 'verify-ref')).resolves.toBeNull();

    webhookEvents.findFirst.mockResolvedValue({ payload: '{"reference":"verify-ref"}' });
    await expect(proofs.findProcessedDeliveryPayload(TENANT, 'infinitepay', 'verify-ref')).resolves.toBe(
      '{"reference":"verify-ref"}',
    );
  });
});
