import { describe, expect, it } from "vitest";

import { arrive, connect, food, runCancel } from "../99food/__tests__/order-calls";
import { createNinetyNineFoodAdapter } from "../99food";
import { NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR } from "../99food/pt-BR";
import type { MarketplaceAdapter } from "../core/adapter";
import { ownReasonsOf, reasonsForOrder, resolveReason } from "../core/registry";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { TENANT, createHarness } from "./harness";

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
});

/** 99Food's reasons for a store that delivers itself. */
const STORE_ONLY = ["1060", "1071", "1072"];
const storeOnlyIn = (reasons: readonly { code: string }[]) => reasons.map(({ code }) => code).filter((code) => STORE_ONLY.includes(code));

/** An order the platform delivers, in a database that answers only the columns selected. */
async function platformOrder() {
  const marketplace = food();
  const harness = createHarness({
    http: marketplace,
    selectedColumnsOnly: true,
    adapters: [createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR })],
  });
  await connect(harness);
  return { h: harness, http: marketplace, orderId: await arrive(harness, "platform") };
}

/**
 * Each reader selects `deliveredBy` itself; one that does not would read the kind
 * as not known, and offer or take the store-delivery reasons again.
 */
describe("reasonApplies, over the columns each reader selects", () => {
  it("holds in the refusal dialog's list", async () => {
    const { h, orderId } = await platformOrder();
    const reasons = await h.engine.orderReasons(TENANT, orderId);
    expect(reasons).toHaveLength(9);
    expect(storeOnlyIn(reasons)).toEqual([]);
  });

  it("holds in the order's state", async () => {
    const { h, orderId } = await platformOrder();
    const reasons = (await h.engine.orderStates(TENANT, [orderId])).get(orderId)?.cancellationReasons ?? [];
    expect(reasons).toHaveLength(9);
    expect(storeOnlyIn(reasons)).toEqual([]);
  });

  it("holds when a refusal is checked", async () => {
    const { h, orderId } = await platformOrder();
    const outcome = await h.engine.decide({ clientId: TENANT, orderId, decision: "REJECT", reasonCode: "1060" });
    expect(outcome).toMatchObject({ kind: "invalidReason", problem: "INVALID_REASON" });
    expect(storeOnlyIn(outcome.kind === "invalidReason" ? outcome.validCodes.map((code) => ({ code })) : [])).toEqual([]);
    expect(h.memory.tables.marketplaceAcceptance.rows[0]).toMatchObject({ status: "AWAITING", cancellationStatus: null });
  });

  it("holds in the job that sends the cancel: a stored reason not for this order is never sent", async () => {
    const { h, http, orderId } = await platformOrder();
    h.patchAcceptance(orderId, { status: "REJECTED", cancellationStatus: "PENDING", cancellationReasonCode: "1060", cancellationRequestedAt: h.clock.at });

    await runCancel(h, orderId);

    expect(http.calls()).toEqual([]);
    expect((await h.engine.orderStates(TENANT, [orderId])).get(orderId)?.cancellationFailure).toBe("UNREACHABLE");
  });
});
