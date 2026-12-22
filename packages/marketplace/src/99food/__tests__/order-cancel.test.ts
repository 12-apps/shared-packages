import { describe, expect, it } from "vitest";

import { TENANT, scriptedHttp } from "../../__tests__/harness";
import { NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR } from "../pt-BR";
import { createNinetyNineFoodAdapter } from "..";
import { answer, store, tokenAnswer } from "./open-platform";
import { FIRST, LAST, MINUTE, P, confirmed, ended, event, food, mount, refusing, runCancel, runStep, wait, waiting, type Kind } from "./order-calls";
import { ORDER_ID } from "./order-bodies";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness and its own 99Food inside the case, and
   the module's lists are read only: the rule reads a call on either as a
   write to shared state. */

/**
 * The store's no on 99Food (FUT-7708): `POST /v1/order/order/cancel`, page
 * 1991. The answer IS the outcome, as on Rappi. `[guard]` marks a rule the
 * engine already kept before the adapter moved to this call.
 *
 * No real answer of this call was ever recorded: the answers are the docs' examples.
 */

/** Pages 1991 and 2273, in the words the store already reads for iFood. */
const REASONS: Record<string, string> = {
  "1010": "Item indisponível",
  "1020": "Restaurante fechado",
  "1030": "Muitos pedidos no momento",
  "1040": "Acidente ou falta de água ou luz",
  "1050": "Cliente pediu o cancelamento",
  "1060": "Restaurante sem entregador",
  "1070": "Cardápio desatualizado",
  "1071": "Pedido fora da área de entrega",
  "1072": "Área de risco",
  "1073": "Cliente golpista / trote",
  "1074": "Taxas ou promoções",
  "1080": "Outro motivo",
};
/** Page 2273: these "do not apply to platform delivery, so they must not be offered". */
const STORE_ONLY = ["1060", "1071", "1072"];
const ANY_KIND = Object.keys(REASONS).filter((code) => !STORE_ONLY.includes(code));
const REFUSED = answer(12010, "Order status does not allow this operation.");

const sent = (body: string | undefined) => JSON.parse(body ?? "{}") as { reason_id?: unknown; reason?: unknown };
const sortedCodes = (reasons: readonly { code: string }[]) => reasons.map((reason) => reason.code).sort();

describe("the reasons offered", () => {
  it("[X1] are 99Food's twelve, in pt-BR", () => {
    const { h } = mount();
    expect(Object.fromEntries(h.engine.reasons(P).map(({ code, label }) => [code, label]))).toEqual(REASONS);
  });

  it("[X2] a sold-out item suggests 1010; with none, neither 1010 nor a store-delivery reason is preselected", () => {
    const { h } = mount();
    expect(h.engine.suggestReason(P, { itemUnavailable: true })?.code).toBe("1010");
    expect(ANY_KIND.filter((code) => code !== "1010")).toContain(h.engine.suggestReason(P, { itemUnavailable: false })?.code);
  });

  it.each<[Kind, string[]]>([
    ["store", Object.keys(REASONS)],
    ["platform", ANY_KIND],
    ["pickup", ANY_KIND],
  ])("[X3] a %s order's refusal dialog lists its own", async (kind, codes) => {
    const { h, orderId } = await waiting(food(), kind);
    expect(sortedCodes(await h.engine.orderReasons(TENANT, orderId))).toEqual(codes);
  });

  it.each<Kind>(["platform", "pickup"])("[X4] a %s order's state carries the narrowed list, so no screen falls back to the whole one", async (kind) => {
    const { h, orderId } = await waiting(food(), kind);
    const state = (await h.engine.orderStates(TENANT, [orderId])).get(orderId);
    expect(sortedCodes(state?.cancellationReasons ?? [])).toEqual(ANY_KIND);
  });

  it.each(STORE_ONLY)("[X5] a platform order refused for %s is turned back with the codes that are valid, and nothing is sent", async (reasonCode) => {
    const http = food();
    const { h, orderId } = await waiting(http, "platform");

    const outcome = await h.engine.decide({ clientId: TENANT, orderId, decision: "REJECT", reasonCode });

    expect(outcome).toMatchObject({ kind: "invalidReason", problem: "INVALID_REASON" });
    expect(outcome.kind === "invalidReason" ? [...outcome.validCodes].sort() : []).toEqual(ANY_KIND);
    expect(http.calls()).toEqual([]);
  });

  it("[X6] a cancel after the accept is checked against the same narrowed list", async () => {
    const { h, orderId } = await confirmed(food(), "platform");
    const outcome = await h.engine.recordStoreCancellation({ clientId: TENANT, orderId, reasonCode: "1071" });
    expect(outcome.kind === "invalidReason" ? [...outcome.validCodes].sort() : outcome.kind).toEqual(ANY_KIND);
  });
});

describe("the cancel call", () => {
  it.each(Object.entries(REASONS))("[X7] %s goes as its integer `reason_id`, with its words as `reason`", async (code, label) => {
    const http = food();
    const { h, orderId } = await refusing(http, "store", code);

    await ended(runCancel(h, orderId));

    expect(http.calls()).toEqual(["cancel"]);
    expect(http.bodies("cancel")[0]).toContain(`"order_id":${ORDER_ID}`);
    expect(sent(http.bodies("cancel")[0])).toMatchObject({ reason_id: Number(code), reason: label });
  });

  it.each([
    ["a text the caller gives goes trimmed", "  Faltou gás  ", "Faltou gás"],
    ["a blank text never goes blank", "   ", "Outro motivo"],
    ["an empty text never goes blank", "", "Outro motivo"],
  ])("[X8] 1080: %s", async (_name, text, reason) => {
    const http = scriptedHttp((request) =>
      request.url.endsWith("/get") ? tokenAnswer("store-token", Date.parse("2030-01-01T00:00:00.000Z")) : answer(0, "ok", "true"),
    );
    const adapter = createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR });
    const other = { code: "1080", label: "Outro motivo", itemUnavailable: false, needsItems: false };

    const result = await adapter.requestCancellation(
      store(http.http).at(0),
      { externalOrderId: ORDER_ID, externalDisplayId: null, hostOrderCode: "order-1", placedAt: new Date(0) },
      { reason: other, text, mode: "MANUAL", offendingSkus: [] },
    );

    expect(result).toEqual({ kind: "accepted" });
    expect(sent(http.requests.at(-1)?.body)).toMatchObject({ reason_id: 1080, reason });
  });

  it("[X9] with no reason named, one that is valid for the order goes", async () => {
    const http = food();
    const { h, orderId } = await confirmed(http, "platform");
    await h.engine.recordStoreCancellation({ clientId: TENANT, orderId });
    await ended(runCancel(h, orderId));

    expect(ANY_KIND.map(Number)).toContain(sent(http.bodies("cancel")[0]).reason_id);
  });
});

describe("the answer is the outcome", () => {
  it("[X10] a yes cancels the order at once, and the host is told once", async () => {
    const { h, orderId } = await refusing(food());

    expect(await ended(runCancel(h, orderId))).toBe("done");

    expect(h.acceptance(orderId)).toMatchObject({ status: "REJECTED", cancellationStatus: "CONFIRMED", cancellationReasonCode: "1030" });
    expect(h.cancellationConfirmed).toEqual([orderId]);
  });

  it("[X11] a no fails the request with 99Food's own words, and the order stays", async () => {
    const { h, orderId } = await confirmed(food({ cancel: [REFUSED] }));
    await h.engine.recordStoreCancellation({ clientId: TENANT, orderId, reasonCode: "1030" });

    expect(await ended(runCancel(h, orderId))).toBe("failed");

    expect(h.acceptance(orderId)).toMatchObject({ status: "ACCEPTED", cancellationStatus: "FAILED", cancellationFailureReason: "REFUSED" });
    expect(h.cancellationFailed).toEqual([{ orderId, reason: "REFUSED" }]);
    expect(JSON.stringify(h.cancellationFailureDetails)).toContain("Order status does not allow this operation.");
  });

  it("[X12] an errno 0 whose `data` is false did not cancel: failed, the order stays", async () => {
    const { h, orderId } = await confirmed(food({ cancel: [answer(0, "ok", "false")] }));
    await h.engine.recordStoreCancellation({ clientId: TENANT, orderId, reasonCode: "1030" });

    expect(await ended(runCancel(h, orderId))).toBe("failed");
    expect(h.acceptance(orderId)).toMatchObject({ status: "ACCEPTED", cancellationStatus: "FAILED", cancellationFailureReason: "REFUSED" });
  });

  it("[X13] a cancel after ready is still asked: 99Food judges it", async () => {
    const http = food();
    const { h, orderId } = await confirmed(http);
    await ended(runStep(h, orderId, "READY"));
    await h.engine.recordStoreCancellation({ clientId: TENANT, orderId, reasonCode: "1040" });

    expect(await ended(runCancel(h, orderId))).toBe("done");
    expect(http.calls()).toEqual(["ready", "cancel"]);
  });

  it("[X14] a cancel after delivered that 99Food refuses leaves the order as it was", async () => {
    const http = food({ cancel: [REFUSED] });
    const { h, orderId } = await confirmed(http);
    await ended(runStep(h, orderId, "HANDED_OVER"));
    await h.engine.recordStoreCancellation({ clientId: TENANT, orderId, reasonCode: "1040" });

    expect(await ended(runCancel(h, orderId))).toBe("failed");
    expect(http.calls()).toEqual(["ready", "delivered", "cancel"]);
    expect(h.acceptance(orderId)).toMatchObject({ status: "ACCEPTED", cancellationFailureReason: "REFUSED" });
  });

  it("[X15] once cancelled, a step or a second run calls nobody", async () => {
    const http = food();
    const { h, orderId } = await confirmed(http);
    await h.engine.recordStoreCancellation({ clientId: TENANT, orderId, reasonCode: "1030" });
    await ended(runCancel(h, orderId));

    expect(await ended(runCancel(h, orderId))).toBe("skipped");
    expect(await ended(runStep(h, orderId, "READY"))).toBe("skipped");
    expect(http.calls()).toEqual(["cancel"]);
  });
});

describe("the orderCancel that follows our own cancel", () => {
  it("[X16] tells the host nothing more, and the store's reason stays", async () => {
    const http = food();
    const { h, orderId } = await refusing(http);
    await ended(runCancel(h, orderId));
    const told = [...h.cancellationConfirmed];
    await event(h, "orderCancel");

    expect(told).toEqual([orderId]);
    expect(h.cancellationConfirmed).toEqual([orderId]);
    expect(h.refused).toEqual([]);
    expect(h.acceptance(orderId)).toMatchObject({ cancellationStatus: "CONFIRMED", cancellationReasonCode: "1030" });
    expect(http.calls()).toEqual(["cancel"]);
  });

  it("[X17] arriving before our answer is read, it still counts once", async () => {
    const http = food();
    const { h, orderId } = await refusing(http);
    await event(h, "orderCancel");

    expect(await ended(runCancel(h, orderId))).toBe("skipped");
    expect(h.cancellationConfirmed).toEqual([orderId]);
    expect(h.refused).toEqual([]);
    expect(h.acceptance(orderId)?.cancellationReasonCode).toBe("1030");
  });

  it("[X18] a cancel whose answer was lost: the retry's 12010 fails it, and orderCancel confirms it as the store's", async () => {
    const http = food({ cancel: [new Error("timeout"), REFUSED] });
    const { h, orderId } = await refusing(http);

    expect(await ended(runCancel(h, orderId))).toBe("retry");
    expect(h.acceptance(orderId)?.cancellationStatus).toBe("PENDING");
    expect(await ended(runCancel(h, orderId, { attempt: 2, maxAttempts: 3 }))).toBe("failed");
    await event(h, "orderCancel");

    expect(h.acceptance(orderId)).toMatchObject({ status: "REJECTED", cancellationStatus: "CONFIRMED", cancellationReasonCode: "1030" });
    expect(h.cancellationConfirmed).toEqual([orderId]);
    expect(h.refused).toEqual([]);
  });
});

describe("the time a cancel may take", () => {
  it("[X19] a retry past the answer window is not sent: TIMEOUT, told once", async () => {
    const http = food();
    const { h, orderId } = await refusing(http);
    wait(h, 5 * MINUTE + 1);

    expect(await ended(runCancel(h, orderId, LAST))).toBe("failed");
    expect(await ended(runCancel(h, orderId, FIRST))).toBe("skipped");
    expect(http.calls()).toEqual([]);
    expect(h.cancellationFailed).toEqual([{ orderId, reason: "TIMEOUT" }]);
  });
});
