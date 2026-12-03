import type { MerchantRef } from '../core/types';

import type { ActivationProofStore, OutstandingActivation } from './reconcile';

/**
 * Prisma adapter for the reconcile sweep's proof reads (FUT-572). Both read
 * only this package's own tables — the provider-config rows and the webhook
 * inbox — so the queries live here, duck-typed on the delegates like every
 * other Prisma store in this package: it never imports a generated client.
 *
 * The one thing a structural type cannot spell is Prisma's JSON null filter
 * (`Prisma.AnyNull`, a runtime sentinel). The host passes it in as `anyNull`,
 * so "a pending-verification row present" stays exactly `not: AnyNull` —
 * neither a database NULL nor a JSON `null` counts as outstanding.
 */

/**
 * The provider-config table, as much of it as the outstanding list reads. Its
 * own type rather than a `Pick` of `ProviderConfigDelegate`: that delegate's
 * `findMany` takes no `select` and returns whole rows, so it cannot spell this
 * query. Same table, same columns — rename one, rename both.
 */
export interface ActivationConfigDelegate {
  findMany(args: {
    where: {
      merchantKind: 'TENANT';
      chargeVerifiedAt: null;
      pendingVerification: { not: object };
    };
    take: number;
    select: { merchantId: true; provider: true; pendingVerification: true };
  }): Promise<{ merchantId: string; provider: string; pendingVerification: unknown }[]>;
}

/**
 * The webhook inbox, as much of it as the proof lookup reads — its own type
 * for the same reason (`WebhookEventDelegate` has no `findFirst` with `select`).
 */
export interface ActivationWebhookDelegate {
  findFirst(args: {
    where: {
      merchantKind: string;
      merchantId: string;
      provider: string;
      status: 'PROCESSED';
      payload: { contains: string };
    };
    select: { payload: true };
  }): Promise<{ payload: string } | null>;
}

export interface PrismaActivationProofDeps {
  /** `prisma.paymentProviderConfig`. */
  providerConfig: ActivationConfigDelegate;
  /** `prisma.paymentWebhookEvent`. */
  webhookEvents: ActivationWebhookDelegate;
  /**
   * `Prisma.AnyNull` from the host's generated client — an object sentinel, so
   * a bare `null` is refused here; `JsonNull` or `DbNull` would narrow which
   * rows count as outstanding and must not be passed.
   */
  anyNull: object;
}

/** The stored reference, when the pending JSON holds a string one. */
function storedReference(pending: unknown): string | null {
  const reference = (pending as { reference?: unknown } | null)?.reference;
  return typeof reference === 'string' ? reference : null;
}

export function createPrismaActivationProofStore(deps: PrismaActivationProofDeps): ActivationProofStore {
  const { providerConfig, webhookEvents, anyNull } = deps;
  return {
    /**
     * Unproven TENANT configs holding an outstanding activation charge. The
     * stored reference is handed over raw — the sweep checks it against the
     * row's own identity (`ownsVerificationReference`), so a row carrying
     * another store's reference settles nothing.
     */
    async listOutstanding(limit) {
      const rows = await providerConfig.findMany({
        where: { merchantKind: 'TENANT', chargeVerifiedAt: null, pendingVerification: { not: anyNull } },
        take: limit,
        select: { merchantId: true, provider: true, pendingVerification: true },
      });
      return rows.map(
        (row): OutstandingActivation => ({
          merchant: { kind: 'TENANT', id: row.merchantId },
          provider: row.provider,
          reference: storedReference(row.pendingVerification),
        }),
      );
    },
    /**
     * The RAW payload of a PROCESSED delivery naming this reference. The
     * `status` narrowing is the anti-forgery guard (the sweep never sees the
     * row's status); `contains` only narrows — the adapter decides whether
     * the reference is the delivery's own correlation key (FUT-726).
     */
    async findProcessedDeliveryPayload(merchant: MerchantRef, provider, reference) {
      const row = await webhookEvents.findFirst({
        where: {
          merchantKind: merchant.kind,
          merchantId: merchant.id,
          provider,
          status: 'PROCESSED',
          // perf-ok(ilike): one store's deliveries from one provider, by the (merchant_kind, merchant_id, provider, event_id) unique index's prefix; contains only narrows within them, once per outstanding activation.
          payload: { contains: reference },
        },
        select: { payload: true },
      });
      return row?.payload ?? null;
    },
  };
}
