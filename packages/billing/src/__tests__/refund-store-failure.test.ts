// @vitest-environment node
/**
 * The money of a subscription refund is back and the series' own row could not be written (FUT-8466): the refund
 * stands, and the host's error tracker hears the store's error, never as a provider's.
 */
import { describe, expect, it, vi } from "vitest";

import { createMemoryRefundRetryStore, type RefundRetryStore } from "@12-apps/payments-backend";

import { createSubscriptionRefund } from "../server/refund";
import type { RefundablePayment, RefundablePaymentStore, SubscriptionRefundDeps } from "../server/refund-ports";
import { MERCHANT } from "./fixtures";

const PAID: RefundablePayment = {
  id: "pay-1",
  state: "PAID",
  provider: "acquirer-a",
  providerChargeId: "chg-1",
  method: "PIX",
  amountCents: 5900,
  currency: "BRL",
  requestedAt: null,
  pendingReason: null,
  requestId: null,
  notReturnedRefundId: null,
  sentAgain: false,
};
const gone = new Error("the database went away");

/** A payment whose refund the provider takes, over a series store that fails `failures` writes after that. */
function refundOver(failures: number, ports: Pick<SubscriptionRefundDeps, "onStoreFailure" | "onProviderFailure">) {
  const at = { failures, sent: 0 };
  const markRefunded = vi.fn(async () => true);
  const rows: RefundablePaymentStore = {
    find: async () => ({ ...PAID }),
    claim: async () => true,
    markRefunded,
    markRefundPending: async () => true,
    sendingAgain: async () => undefined,
    sentNothing: async () => undefined,
  };
  const memory = createMemoryRefundRetryStore();
  const series: RefundRetryStore = {
    insert: (row) => memory.insert(row),
    find: (...key) => memory.find(...key),
    findByReference: (...key) => memory.findByReference(...key),
    due: (...page) => memory.due(...page),
    saveIf: async (row, version) => {
      if (at.sent > 0 && at.failures > 0) {
        at.failures -= 1;
        throw gone;
      }
      return memory.saveIf(row, version);
    },
  };
  const gateway = {
    refund: async () => {
      at.sent += 1;
      return { provider: "acquirer-a", providerChargeId: "chg-1", providerRefundId: "rf-1", status: "REFUNDED", amount: { amountCents: 5900, currency: "BRL" } };
    },
    refreshCharge: async () => ({ status: "PAID" }),
  };
  const bound = createSubscriptionRefund({
    payments: async () => ({ gateway: gateway as never }),
    merchant: MERCHANT,
    store: async () => rows,
    series: async () => series,
    ...ports,
  });
  return { refunds: bound, at, markRefunded };
}

describe("the series store fails after the money is back", () => {
  it("tells onStoreFailure once, not onProviderFailure, and the answer stays REFUNDED", async () => {
    const onStoreFailure = vi.fn();
    const onProviderFailure = vi.fn();
    const { refunds, at, markRefunded } = refundOver(1, { onStoreFailure, onProviderFailure });

    expect(await refunds.refund("pay-1")).toMatchObject({ outcome: "REFUNDED", paymentId: "pay-1" });

    expect([at.sent, at.failures, markRefunded.mock.calls.length]).toEqual([1, 0, 1]);
    expect(onStoreFailure.mock.calls).toEqual([
      [{ merchant: MERCHANT, provider: "acquirer-a", providerChargeId: "chg-1", reference: "pay-1", subject: "subscription-payment", error: gone }],
    ]);
    expect(onProviderFailure).not.toHaveBeenCalled();
  });

  it("a host that binds no port still answers REFUNDED", async () => {
    expect(await refundOver(1, {}).refunds.refund("pay-1")).toMatchObject({ outcome: "REFUNDED" });
  });

  it("a store that takes the write tells nothing", async () => {
    const onStoreFailure = vi.fn();
    await refundOver(0, { onStoreFailure }).refunds.refund("pay-1");
    expect(onStoreFailure).not.toHaveBeenCalled();
  });
});
