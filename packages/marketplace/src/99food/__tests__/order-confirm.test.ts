import { describe, expect, it } from "vitest";

import { TENANT } from "../../__tests__/harness";
import { EXPIRED, answer } from "./open-platform";
import { FIRST, LAST, MINUTE, P, SHOP, accepted, arrive, confirmed, connect, ended, event, food, mount, runConfirm, wait, waiting } from "./order-calls";
import { ORDER_ID } from "./order-bodies";

/**
 * The store's yes on 99Food (FUT-7708): `POST /v1/order/order/confirm`, page
 * 1985: "confirmed in 5 minutes after sending the orderNew webhook or the order
 * will be canceled automatically by the system". `[guard]` marks a rule the
 * engine already kept before the adapter moved to these calls.
 *
 * No real answer of this call was ever recorded: the answers are the docs' examples.
 */

/** Page 1985: "Order status does not allow this operation." */
const NOT_ALLOWED = answer(12010, "Order status does not allow this operation.");
const TIMED_OUT = new Error("The operation was aborted due to timeout");

describe("the confirm call", () => {
  it("[C1] an accept inside the window posts the order's id to 99Food's confirm once, and is stamped", async () => {
    const http = food();
    const { h, orderId } = await accepted(http);

    expect(await runConfirm(h, orderId)).toEqual({ kind: "done", action: "confirm" });

    expect(http.calls()).toEqual(["confirm"]);
    expect(h.acceptance(orderId)).toMatchObject({ status: "ACCEPTED", confirmedAt: h.clock.at, confirmFailedAt: null });
  });

  it("[C2] the id goes as the 19-digit integer it is, beside the store's token and nothing else", async () => {
    const http = food();
    const { h, orderId } = await accepted(http);
    await runConfirm(h, orderId);

    expect(http.bodies("confirm")).toHaveLength(1);
    const [body] = http.bodies("confirm");
    expect(body).toContain(`"order_id":${ORDER_ID}`);
    expect(Object.keys(JSON.parse(body ?? "{}") as object).sort()).toEqual(["auth_token", "order_id"]);
    expect(body).toContain(`"auth_token":"token-${SHOP}-1"`);
  });

  it("[C3] [guard] an order id that is not a number ends the confirm at once as our own failure: no call, no crash", async () => {
    const http = food();
    const { h, orderId } = await accepted(http);
    h.patchAcceptance(orderId, { externalOrderId: "4818e72f-2304-466f" });

    expect(await ended(runConfirm(h, orderId))).toBe("failed");

    expect(http.calls()).toEqual([]);
    expect(h.acceptance(orderId)?.confirmFailedAt).toEqual(h.clock.at);
  });

  it("[C4] an errno 0 whose `data` is false did not confirm the order: failed, never stamped as confirmed", async () => {
    const http = food({ confirm: [answer(0, "ok", "false")] });
    const { h, orderId } = await accepted(http);

    expect(await ended(runConfirm(h, orderId))).toBe("failed");
    expect(http.calls()).toEqual(["confirm"]);

    expect(h.acceptance(orderId)).toMatchObject({ confirmedAt: null, confirmFailedAt: h.clock.at });
  });
});

describe("one confirm per order", () => {
  it("[C5] [guard] two accepts and a repeated orderNew owe one confirm job", async () => {
    const { h, orderId } = await accepted(food());
    const again = await h.engine.decide({ clientId: TENANT, orderId, decision: "ACCEPT" });

    expect(again).toMatchObject({ kind: "stale", reason: "ALREADY_DECIDED" });
    expect(await event(h, "orderNew")).toEqual({ kind: "duplicate" });
    expect(h.queued.filter((job) => job.name === "marketplace.outbound")).toHaveLength(1);
  });

  it("[C6] a second run of a confirm 99Food took calls nobody", async () => {
    const http = food();
    const { h, orderId } = await accepted(http);
    await runConfirm(h, orderId);

    expect(await ended(runConfirm(h, orderId))).toBe("skipped");
    expect(http.calls()).toEqual(["confirm"]);
  });

  it("[C7] two workers at once: the later 12010 never undoes the confirm 99Food took", async () => {
    const http = food({ confirm: [answer(0, "ok", "true"), NOT_ALLOWED] });
    const { h, orderId } = await accepted(http);

    await Promise.all([ended(runConfirm(h, orderId)), ended(runConfirm(h, orderId))]);
    await event(h, "orderConfirm");

    expect(new Set(http.calls())).toEqual(new Set(["confirm"]));
    expect(h.acceptance(orderId)).toMatchObject({ status: "ACCEPTED", confirmedAt: h.clock.at, confirmFailedAt: null });
  });

  it("[C8] [guard] an order the store already accepted in 99Food's own app is never confirmed by us", async () => {
    const http = food();
    const { h, orderId } = await accepted(http);
    await event(h, "orderConfirm");

    expect(await ended(runConfirm(h, orderId))).toBe("skipped");
    expect(http.calls()).toEqual([]);
  });

  it("[C9] the orderConfirm that echoes our own confirm changes nothing", async () => {
    const { h, orderId } = await accepted(food());
    await runConfirm(h, orderId);
    const stamped = h.acceptance(orderId)?.confirmedAt;
    wait(h, MINUTE);
    await event(h, "orderConfirm");

    expect(stamped).toBeInstanceOf(Date);
    expect(h.acceptance(orderId)?.confirmedAt).toEqual(stamped);
    expect(h.accepted).toEqual([orderId]);
  });
});

describe("the answer lost, and the retry", () => {
  it("[C10] a timeout after 99Food applied it: the retry's 12010 is final, and orderConfirm heals it", async () => {
    const http = food({ confirm: [TIMED_OUT, NOT_ALLOWED] });
    const { h, orderId } = await accepted(http);

    expect(await ended(runConfirm(h, orderId))).toBe("retry");
    expect(h.acceptance(orderId)).toMatchObject({ confirmedAt: null, confirmFailedAt: null });
    expect(await ended(runConfirm(h, orderId, { attempt: 2, maxAttempts: 3 }))).toBe("failed");
    expect(h.acceptance(orderId)?.confirmFailedAt).toEqual(h.clock.at);

    await event(h, "orderConfirm");
    expect(h.acceptance(orderId)).toMatchObject({ status: "ACCEPTED", confirmedAt: h.clock.at, confirmFailedAt: null });
    expect(http.calls()).toEqual(["confirm", "confirm"]);
  });

  it("[C11] a timeout whose orderConfirm arrives before the retry: the retry calls nobody", async () => {
    const http = food({ confirm: [TIMED_OUT] });
    const { h, orderId } = await accepted(http);
    await ended(runConfirm(h, orderId));
    await event(h, "orderConfirm");

    expect(await ended(runConfirm(h, orderId, LAST))).toBe("skipped");
    expect(http.calls()).toEqual(["confirm"]);
  });

  it("[C12] a token bought earlier that 99Food calls expired is renewed, and the confirm goes again in the same run", async () => {
    const http = food({ confirm: [TIMED_OUT, EXPIRED, answer(0, "ok", "true")] });
    const { h, orderId } = await accepted(http);
    await ended(runConfirm(h, orderId));
    // Past the 30 seconds 99Food asks between two token reads.
    wait(h, MINUTE);

    expect(await ended(runConfirm(h, orderId, { attempt: 2, maxAttempts: 3 }))).toBe("done");

    expect(http.everything()).toEqual(["get", "confirm", "confirm", "refresh", "get", "confirm"]);
    expect(http.bodies("confirm").at(-1)).toContain(`"auth_token":"token-${SHOP}-2"`);
  });
});

describe("the window, and an order cancelled meanwhile", () => {
  it("[C13] [guard] the screen counts 5 minutes from the orderNew", async () => {
    const { h, orderId } = await waiting(food());

    expect(await h.engine.pending(TENANT)).toEqual([
      expect.objectContaining({ orderId, provider: P, acknowledgeBy: new Date(h.clock.at.getTime() + 5 * MINUTE) }),
    ]);
  });

  it("[C14] [guard] past the 5 minutes the minute's sweep expires the order, and an accept is refused here: no call", async () => {
    const http = food();
    const { h, orderId } = await waiting(http);
    const since = h.queued.length;
    wait(h, 5 * MINUTE + 1);
    await h.engine.expireLapsed();

    expect(await h.engine.decide({ clientId: TENANT, orderId, decision: "ACCEPT" })).toMatchObject({ kind: "stale", reason: "EXPIRED" });
    expect(h.queued.slice(since)).toEqual([]);
    expect(http.calls()).toEqual([]);
  });

  it("[C15] a confirm that reaches 99Food after the window (an accept in the sweep's last minute) is refused for good, and orderCancel then closes the order once", async () => {
    const http = food({ confirm: [NOT_ALLOWED] });
    const { h, orderId } = await waiting(http);
    wait(h, 5 * MINUTE + 1);
    await h.engine.decide({ clientId: TENANT, orderId, decision: "ACCEPT" });

    expect(await ended(runConfirm(h, orderId))).toBe("failed");
    expect((await h.engine.orderStates(TENANT, [orderId])).get(orderId)).toMatchObject({ status: "ACCEPTED", confirmedAt: null, confirmFailedAt: h.clock.at });

    expect(await event(h, "orderCancel")).toEqual({ kind: "cancelled" });
    expect(h.acceptance(orderId)).toMatchObject({ status: "REJECTED", cancellationStatus: null });
    expect(h.refused).toEqual([{ orderId, reason: "CANCELLED" }]);
    expect(http.calls()).toEqual(["confirm"]);
  });

  it("[C16] [guard] an order the customer cancelled before the job ran is not confirmed", async () => {
    const http = food();
    const { h, orderId } = await accepted(http);
    await event(h, "orderCancel");

    expect(await ended(runConfirm(h, orderId))).toBe("skipped");
    expect(http.calls()).toEqual([]);
    expect(h.refused).toEqual([{ orderId, reason: "CANCELLED" }]);
  });

  it("[C17] an accept the store cancelled before the confirm went out sends no confirm, only the cancel", async () => {
    const http = food();
    const { h, orderId } = await accepted(http);
    await h.engine.recordStoreCancellation({ clientId: TENANT, orderId, reasonCode: "1030" });

    expect(await ended(runConfirm(h, orderId))).toBe("skipped");
    expect(await ended(h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, FIRST))).toBe("done");
    expect(http.calls()).toEqual(["cancel"]);
  });

  it("[C18] [guard] orderPartialCancel does nothing here (FUT-7710 owns it)", async () => {
    const http = food();
    const { h, orderId } = await confirmed(http);
    const before = { ...h.acceptance(orderId) };

    expect(await event(h, "orderPartialCancel")).toMatchObject({ kind: "ignored" });

    expect(h.acceptance(orderId)).toEqual(before);
    expect(h.refused).toEqual([]);
    expect(http.calls()).toEqual([]);
  });
});

describe("two stores with the same app", () => {
  it("[C19] each confirm carries its own store's token", async () => {
    const http = food();
    const { h } = mount(http);
    const stores = [
      { clientId: TENANT, shop: SHOP, external: ORDER_ID },
      { clientId: "tenant-2", shop: "shop-2", external: "5764607801871631354" },
    ];
    for (const { clientId, shop, external } of stores) {
      await connect(h, clientId, shop);
      const orderId = await arrive(h, "store", clientId, shop, external);
      await h.engine.decide({ clientId, orderId, decision: "ACCEPT" });
      expect(await ended(runConfirm(h, orderId, FIRST, clientId))).toBe("done");
    }

    expect(http.bodies("confirm")).toEqual([
      expect.stringMatching(new RegExp(`(?=.*"auth_token":"token-${SHOP}-1")(?=.*${ORDER_ID})`)),
      expect.stringMatching(/(?=.*"auth_token":"token-shop-2-1")(?=.*5764607801871631354)/),
    ]);
  });
});
