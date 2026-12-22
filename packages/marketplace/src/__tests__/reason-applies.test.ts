import { describe, expect, it } from "vitest";

import { food, refusing, runCancel } from "../99food/__tests__/order-calls";
import type { MarketplaceAdapter } from "../core/adapter";
import { ownReasonsOf, reasonsForOrder, resolveReason } from "../core/registry";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { TENANT } from "./harness";

/**
 * `MarketplaceAdapter.reasonApplies`: which static reasons an order takes, by
 * who carries it. The journeys through the engine are 99Food's
 * (`../99food/__tests__/order-cancel.test.ts`); here, what it leaves alone.
 */

const plain = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
const all = () => plain.cancellationReasons();
const FIRST = all()[0]!.code;
/** The first reason is the store's own delivery's. */
const picky: MarketplaceAdapter = { ...plain, reasonApplies: (code, deliveredBy) => code !== FIRST || deliveredBy === "MERCHANT" };

describe("reasonApplies", () => {
  it("leaves a reason out for the carriers it does not apply to, a pickup (null) included", () => {
    expect(reasonsForOrder(picky, null, "MERCHANT")).toEqual(all());
    for (const deliveredBy of ["MARKETPLACE", null]) {
      expect(reasonsForOrder(picky, null, deliveredBy)).toEqual(all().slice(1));
      expect(resolveReason(picky, FIRST, null, deliveredBy)).toBeNull();
      expect(resolveReason(picky, null, null, deliveredBy)?.code).toBe(all()[1]!.code);
    }
  });

  it("keeps every reason when the caller does not say who carries the order", () => {
    expect(resolveReason(picky, FIRST)?.code).toBe(FIRST);
  });

  it("never narrows the list the marketplace answered for the order itself", () => {
    const answered = [{ code: FIRST, description: "as the marketplace says it" }];
    expect(ownReasonsOf(picky, answered, null)?.map((reason) => reason.code)).toEqual([FIRST]);
  });

  it("changes nothing for an adapter without it: every reason, and no list of the order's own", () => {
    expect(reasonsForOrder(plain, null, null)).toEqual(all());
    expect(ownReasonsOf(plain, null, null)).toBeNull();
    expect(ownReasonsOf(picky, null, null)).toEqual(all().slice(1));
  });

  it("holds in the job that sends the cancel: a stored reason not for this order's carrier is never sent", async () => {
    const http = food();
    const { h, orderId } = await refusing(http, "store", "1060");
    h.patchAcceptance(orderId, { deliveredBy: "MARKETPLACE" });

    await runCancel(h, orderId);

    expect(http.calls()).toEqual([]);
    expect((await h.engine.orderStates(TENANT, [orderId])).get(orderId)?.cancellationFailure).toBe("UNREACHABLE");
  });
});
