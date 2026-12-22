import { describe, expect, it } from "vitest";

import { ifoodDispute } from "../../__tests__/dispute-fixtures";
import { TENANT, createHarness, deliverIfood, ifoodPlaced } from "../../__tests__/harness";
import {
  ANSWER_PATH,
  APPLY_ID,
  MINUTE,
  NO,
  OTHER_APPLY_ID,
  REASONS,
  SECOND,
  agree,
  apply,
  applyAgain,
  decide,
  delivered,
  dispute,
  disputes,
  drain,
  engineOver,
  foodAdapter,
  later,
  refuse,
  requested,
  requestsPlatform,
  sendOnce,
  sent,
  sweeps,
  timedOut,
  withOrder,
} from "./cancel-requests";
import { answer, tokenAnswer, BAD_SECRET, EXPIRED, NOT_AUTHORIZED } from "./open-platform";
import { P, arrive, connect } from "./order-calls";
import { ORDER_ID } from "./order-bodies";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness inside the case; the rule reads a call on
   that local as a write to shared state. */

/**
 * FUT-7710, the contract: a 99Food customer's request to cancel is a dispute on
 * the engine's port, as iFood's is. It opens on `orderCancelApply`, is answered
 * once through `order/apply/cancel` inside its five minutes, and closes on the
 * store's answer or on its deadline: 99Food announces neither.
 *
 * NOT recorded: no real request and no real answer has been seen. The fixtures
 * are the docs' examples (pages 1981 and 1995). A row marked `[guard]` was
 * already true before the change and has to stay so.
 */

const ARRIVED = new Date("2026-11-11T12:00:00.000Z");
const DEADLINE = new Date(ARRIVED.getTime() + 5 * MINUTE);
const cancelsAsked = (http: ReturnType<typeof requestsPlatform>) => http.paths().filter((path) => path === "/v1/order/order/cancel");

describe("[Q] the request", () => {
  it("[Q1] opens a dispute with the customer's words, 99Food's reasons and five minutes to answer", async () => {
    const { h, http, orderId } = await requested();
    const view = await dispute(h, orderId);

    expect(view).toMatchObject({
      disputeId: APPLY_ID,
      orderId,
      provider: P,
      externalOrderId: ORDER_ID,
      status: "OPEN",
      message: "do not want",
      evidenceUrls: [],
      items: [],
      requestedAmountCents: null,
      expiresAt: DEADLINE,
      openedAt: ARRIVED,
      // Silence refuses (page 1981).
      timeoutAction: "REJECT_CANCELLATION",
      alternatives: [],
      answer: null,
      failure: null,
      settlement: null,
    });
    expect(view!.rejectReasons.map((reason) => reason.code)).toEqual(REASONS);
    expect(h.disputeCalls).toEqual([{ orderId, change: { kind: "opened", disputeId: APPLY_ID } }]);
    expect(http.paths()).toEqual([]);
    expect(h.refused).toEqual([]);
  });

  it("[Q2] shows the four reasons of the docs in the store's language, and one it does not know as sent", async () => {
    const { h, orderId } = await requested(undefined, { reason_list: [...REASONS, "raining"].map((reason) => ({ reason })) });
    const view = await dispute(h, orderId);
    const words = view!.rejectReasons.map((reason) => reason.description);

    expect(words).toHaveLength(5);
    expect(words.filter((word) => REASONS.includes(word) || word.trim() === "")).toEqual([]);
    expect(words[4]).toBe("raining");
  });

  it("[Q3] a resend every two minutes keeps one dispute and its first deadline", async () => {
    const { h, orderId } = await requested();
    later(h, 2 * MINUTE);
    await apply(h);
    later(h, 2 * MINUTE);
    await apply(h);

    expect(await dispute(h, orderId)).toMatchObject({ status: "OPEN", expiresAt: DEADLINE });
    expect(h.disputeCalls).toHaveLength(1);
  });

  it("[Q4] two requests on one order are two disputes, each with its own answer", async () => {
    const { h, http, orderId } = await requested();
    expect(await applyAgain(h)).toMatchObject({ kind: "dispute", disputeId: OTHER_APPLY_ID, change: "opened" });
    await refuse(h);
    await sent(h);

    const states = (await disputes(h, orderId)).map((view) => [view.disputeId, view.status]);
    expect(states).toEqual([[APPLY_ID, "SETTLED"], [OTHER_APPLY_ID, "OPEN"]]);
    expect(http.count(ANSWER_PATH)).toBe(1);
  });

  it("[Q5] before its order it waits, and its deadline counts from when it arrived", async () => {
    const h = engineOver(requestsPlatform());
    await connect(h);
    expect(await apply(h)).toEqual({ kind: "ignored", reason: "dispute before its order" });
    later(h, MINUTE);
    const orderId = await arrive(h);
    for (const owed of await h.engine.retryable()) await h.engine.reprocess(owed);

    expect(await dispute(h, orderId)).toMatchObject({ status: "OPEN", expiresAt: DEADLINE });
  });

  it("[Q13] the deadline counts from when it arrived here, not from the time 99Food wrote on it", async () => {
    const { h, orderId } = await withOrder();
    await apply(h, {}, { sentAt: h.clock.at.getTime() / 1000 - 120 });

    expect((await disputes(h, orderId)).map(({ expiresAt }) => expiresAt)).toEqual([DEADLINE]);
  });

  it("[Q6] on an order already cancelled it changes nothing of the order, and closes by itself", async () => {
    const { h, orderId } = await withOrder();
    await delivered(h, "orderCancel");
    expect(await apply(h)).toMatchObject({ kind: "dispute", change: "opened" });
    later(h, 6 * MINUTE);
    await sweeps(h);

    expect(await dispute(h, orderId)).toMatchObject({ status: "SETTLED" });
    expect(h.refused).toEqual([{ orderId, reason: "CANCELLED" }]);
  });

  it("[Q7] on a finished order it is kept as on any other, and the order is not touched", async () => {
    const { h, orderId } = await withOrder();
    await delivered(h, "orderFinish");
    const before = { ...h.acceptance(orderId) };
    expect(await apply(h)).toMatchObject({ kind: "dispute", change: "opened" });

    expect(h.acceptance(orderId)).toEqual(before);
    expect(h.refused).toEqual([]);
  });

  it("[Q8] delivered to another store, it opens nothing on the order of the first", async () => {
    const { h, orderId } = await withOrder();
    await connect(h, "tenant-2", "shop-2");
    const other = { clientId: "tenant-2", shop: "shop-2" };

    expect(await apply(h, {}, other)).toEqual({ kind: "ignored", reason: "dispute before its order" });
    expect(await disputes(h, orderId)).toEqual([]);
  });

  it("[Q9] [guard] with no apply_id it is recorded and opens nothing", async () => {
    const { h, orderId } = await withOrder();
    expect(await apply(h, { apply_id: undefined })).toMatchObject({ kind: "ignored" });
    expect(await disputes(h, orderId)).toEqual([]);
  });

  it.each([
    ["missing", undefined],
    ["empty", []],
    ["blank", [{ reason: " " }, {}]],
  ])("[Q10] with its reason list %s the store can still refuse, and no reason is sent", async (_name, reason_list) => {
    const { h, http, orderId } = await requested(undefined, { reason_list });
    const offered = (await dispute(h, orderId))!.rejectReasons;
    expect(offered).toHaveLength(1);
    expect(await decide(h, { kind: "REJECT", reasonCode: offered[0]!.code })).toMatchObject({ kind: "queued" });
    await sent(h);

    expect(http.bodies(ANSWER_PATH)).toHaveLength(1);
    const body = JSON.parse(http.bodies(ANSWER_PATH)[0]!) as Record<string, unknown>;
    expect(body.agree).toBe(false);
    expect(body.reason ?? "").toBe("");
  });

  it("[Q11] with a blank reason of the customer, none is shown", async () => {
    const { h, orderId } = await requested(undefined, { apply_reason: "  " });
    expect(await dispute(h, orderId)).toMatchObject({ message: null });
  });

  it("[Q12] the adapter declares its disputes, so the screens draw them", () => {
    expect(foodAdapter().capabilities.disputes).toBe(true);
  });
});

describe("[A] the answer", () => {
  it("[A1] agreeing calls order/apply/cancel once, its ids digit by digit, and closes the dispute", async () => {
    const { h, http, orderId } = await requested();
    expect(await agree(h)).toMatchObject({ kind: "queued" });
    expect(http.paths()).toEqual([]);
    expect(h.queued.filter((job) => job.name === "marketplace.dispute-answer")).toHaveLength(1);
    await sent(h);

    const [body, ...more] = http.bodies(ANSWER_PATH);
    expect(more).toEqual([]);
    expect(body).toContain(`"order_id":${ORDER_ID}`);
    expect(body).toContain(`"apply_id":${APPLY_ID}`);
    expect(JSON.parse(body!)).toMatchObject({ agree: true, auth_token: "token-shop-1-1" });
    expect(await dispute(h, orderId)).toMatchObject({ status: "SETTLED", answer: { kind: "ACCEPT" }, settlement: { outcome: "ACCEPTED" } });
  });

  it("[A2] refusing sends the reason as 99Food wrote it, closes the dispute, and the order goes on", async () => {
    const { h, http, orderId } = await requested();
    const before = { ...h.acceptance(orderId) };
    await refuse(h);
    await sent(h);

    expect(JSON.parse(http.bodies(ANSWER_PATH)[0]!)).toMatchObject({ agree: false, reason: "preparing" });
    expect(await dispute(h, orderId)).toMatchObject({ status: "SETTLED", answer: { kind: "REJECT" }, settlement: { outcome: "REJECTED" } });
    expect(h.acceptance(orderId)).toEqual(before);
    expect(h.refused).toEqual([]);
  });

  it.each(["", "  ", "out of gas"])("[A3] a refusal for the reason %j, not on 99Food's list, is not taken", async (reasonCode) => {
    const { h, http, orderId } = await requested();

    expect(await decide(h, { kind: "REJECT", reasonCode })).toEqual({ kind: "refused", code: "INVALID_REASON" });
    expect(await dispute(h, orderId)).toMatchObject({ status: "OPEN" });
    expect(http.count(ANSWER_PATH)).toBe(0);
  });

  it("[A4] two people at once: one answer is taken, the other hears it was answered, one call", async () => {
    const { h, http } = await requested();
    const both = await Promise.all([agree(h), refuse(h)]);
    await drain(h);

    expect(both.map((result) => result.kind).sort()).toEqual(["queued", "refused"]);
    expect(both).toContainEqual({ kind: "refused", code: "ALREADY_ANSWERED" });
    expect(http.count(ANSWER_PATH)).toBe(1);
  });

  it("[A5] the job run a second time sends nothing", async () => {
    const { h, http } = await requested();
    await agree(h);
    await sent(h);

    expect(await sendOnce(h)).toMatchObject({ kind: "skipped" });
    expect(http.count(ANSWER_PATH)).toBe(1);
  });

  it("[A6] after the deadline it is not taken: it reads as expired", async () => {
    const { h, http } = await requested();
    later(h, 5 * MINUTE);

    expect(await agree(h)).toEqual({ kind: "refused", code: "EXPIRED" });
    expect(http.count(ANSWER_PATH)).toBe(0);
  });

  it("[A7] given in time but reached by the queue too late, it is not sent and the dispute closes as expired", async () => {
    const { h, http, orderId } = await requested();
    later(h, 5 * MINUTE - SECOND);
    await agree(h);
    later(h, 2 * SECOND);
    await sendOnce(h);

    expect(http.count(ANSWER_PATH)).toBe(0);
    expect(await dispute(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "EXPIRED" } });
  });

  it("[A8] lost on the way, it is sent again inside the window", async () => {
    const { h, http, orderId } = await requested(requestsPlatform({ answer: [timedOut(), answer(0, "ok")] }));
    await agree(h);
    await sent(h);

    expect(http.count(ANSWER_PATH)).toBe(2);
    expect(await dispute(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "ACCEPTED" } });
  });

  it("[A9] lost three times with minutes left, it comes back to the store to answer again", async () => {
    const http = requestsPlatform({ answer: [timedOut(), timedOut(), timedOut(), answer(0, "ok")] });
    const { h, orderId } = await requested(http);
    await agree(h);
    await sent(h);
    expect(await dispute(h, orderId)).toMatchObject({ status: "OPEN", failure: "UNREACHABLE" });

    expect(await agree(h)).toMatchObject({ kind: "queued" });
    await sent(h);
    expect(await dispute(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "ACCEPTED" } });
  });

  it.each([
    ["no answer comes", { answer: [timedOut()] }, 4 * MINUTE + 50 * SECOND],
    ["the store's token stays expired", { get: [EXPIRED] }, 3 * MINUTE + 30 * SECOND],
  ])("[A10] when %s until the deadline, nothing leaves after it and the dispute closes as expired", async (_name, script, answeredAfter) => {
    const http = requestsPlatform(script);
    const { h, orderId } = await requested(http);
    later(h, answeredAfter);
    await agree(h);
    const asked: Date[] = [];
    const run = h.engine.runDisputeAnswer.bind(h.engine);
    h.engine.runDisputeAnswer = async (payload, attempt) => {
      const before = http.requests.length;
      try {
        return await run(payload, attempt);
      } finally {
        if (http.requests.length > before) asked.push(h.clock.at);
      }
    };
    await sent(h);
    later(h, 5 * MINUTE);
    await sweeps(h);

    expect(asked.length).toBeGreaterThan(0);
    expect(asked.filter((at) => at >= DEADLINE)).toEqual([]);
    expect(await dispute(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "EXPIRED" } });
  });

  it("[A11] an expired store token is renewed, and the answer still goes in time", async () => {
    const renewed = tokenAnswer("token-new", Date.parse("2030-01-01T00:00:00.000Z"));
    const { h, http, orderId } = await requested(requestsPlatform({ get: [EXPIRED, renewed] }));
    await agree(h);
    await sent(h);

    expect(http.count(ANSWER_PATH)).toBe(1);
    expect(h.clock.at < DEADLINE).toBe(true);
    expect(await dispute(h, orderId)).toMatchObject({ settlement: { outcome: "ACCEPTED" } });
  });

  it("[A12] the host hears it opened once and closed once", async () => {
    const { h, orderId } = await requested();
    await refuse(h);
    await sent(h);
    later(h, 6 * MINUTE);
    await sweeps(h);

    expect(h.disputeCalls).toEqual([
      { orderId, change: { kind: "opened", disputeId: APPLY_ID } },
      { orderId, change: { kind: "settled", disputeId: APPLY_ID } },
    ]);
  });

  it("[A13] two stores of one app: each answer carries its own store's token", async () => {
    const { h, http } = await requested();
    const other = { clientId: "tenant-2", shop: "shop-2", orderId: "5764607801871631399" };
    await connect(h, other.clientId, other.shop);
    await arrive(h, "store", other.clientId, other.shop, other.orderId);
    await apply(h, { apply_id: OTHER_APPLY_ID }, other);
    await agree(h);
    await h.engine.answerDispute({ clientId: other.clientId, disputeId: OTHER_APPLY_ID, answer: NO });
    await drain(h);

    const tokens = http.bodies(ANSWER_PATH).map((body) => [/"apply_id":(\d+)/.exec(body)?.[1], /"auth_token":"([^"]+)"/.exec(body)?.[1]]);
    expect(tokens).toEqual([[APPLY_ID, "token-shop-1-1"], [OTHER_APPLY_ID, "token-shop-2-1"]]);
  });
});

describe("[G] after the store agreed", () => {
  it("[G1] 99Food's orderCancel cancels the order here, once, as the marketplace's cancellation", async () => {
    const { h, http, orderId } = await requested();
    await agree(h);
    await sent(h);
    expect(h.refused).toEqual([]);
    await delivered(h, "orderCancel");
    later(h, MINUTE);
    await delivered(h, "orderCancel");

    expect(h.refused).toEqual([{ orderId, reason: "CANCELLED" }]);
    expect(h.cancellationConfirmed).toEqual([]);
    expect(cancelsAsked(http)).toEqual([]);
  });

  it("[G2] when the answer was lost and orderCancel came first, the order is cancelled once and the dispute closes", async () => {
    const http = requestsPlatform({ answer: [timedOut(), answer(12010, "The order status does not allow it")] });
    const { h, orderId } = await requested(http);
    await agree(h);
    await expect(sendOnce(h)).rejects.toThrow();
    await delivered(h, "orderCancel");
    await sent(h);
    later(h, 6 * MINUTE);
    await sweeps(h);

    expect(h.refused).toEqual([{ orderId, reason: "CANCELLED" }]);
    expect(await dispute(h, orderId)).toMatchObject({ status: "SETTLED" });
  });

  it("[G3] with the store's own cancel already queued, the order is cancelled once and no cancel is sent after it", async () => {
    const { h, http, orderId } = await requested();
    await h.engine.recordStoreCancellation({ clientId: TENANT, orderId, reasonCode: "1030" });
    await agree(h);
    await sent(h);
    await delivered(h, "orderCancel");
    await h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, { attempt: 1, maxAttempts: 3 });

    expect([...h.cancellationConfirmed, ...h.refused.map((call) => call.orderId)]).toEqual([orderId]);
    expect(cancelsAsked(http)).toEqual([]);
  });
});

describe("[S] silence", () => {
  it("[S1] past the deadline a sweep closes it as expired, once, and the order goes on", async () => {
    const { h, http, orderId } = await requested();
    const before = { ...h.acceptance(orderId) };
    later(h, 5 * MINUTE + SECOND);
    await sweeps(h);
    await sweeps(h);

    expect(await dispute(h, orderId)).toMatchObject({ status: "SETTLED", answer: null, settlement: { outcome: "EXPIRED" } });
    expect(h.disputeCalls.map((call) => call.change.kind)).toEqual(["opened", "settled"]);
    expect(h.acceptance(orderId)).toEqual(before);
    expect(h.refused).toEqual([]);
    expect(http.paths()).toEqual([]);
  });

  it("[S2] a sweep before the deadline leaves it open", async () => {
    const { h, orderId } = await requested();
    later(h, 5 * MINUTE - SECOND);
    await sweeps(h);
    expect(await dispute(h, orderId)).toMatchObject({ status: "OPEN" });
  });

  it("[S3] a reminder that arrives after it closed does not open it again", async () => {
    const { h, orderId } = await requested();
    later(h, 6 * MINUTE);
    await sweeps(h);
    await apply(h);
    expect(await dispute(h, orderId)).toMatchObject({ status: "SETTLED" });
  });

  it("[S4] an answer whose job was lost is not sent past the deadline: the sweep closes it", async () => {
    const { h, http, orderId } = await requested();
    await agree(h);
    later(h, 11 * MINUTE);
    const since = h.queued.length;
    await sweeps(h);
    await drain(h, since);

    expect(await dispute(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "EXPIRED" } });
    expect(http.count(ANSWER_PATH)).toBe(0);
  });

  it("[S5] [guard] iFood's dispute past its deadline still waits for iFood's own settlement", async () => {
    const h = createHarness({ selectedColumnsOnly: true, disputeHook: true });
    await h.connect();
    const placed = await deliverIfood(h, ifoodPlaced("ext-1"));
    await deliverIfood(h, ifoodDispute("ext-1"));
    later(h, 60 * MINUTE);
    await sweeps(h);

    if (placed.kind !== "ingested") throw new Error(placed.kind);
    expect(await dispute(h, placed.orderId)).toMatchObject({ status: "OPEN", settlement: null });
  });
});

describe("[E] what 99Food answers to an answer", () => {
  it.each([
    ["10101", NOT_AUTHORIZED],
    ["12004", answer(12004, "The order does not exist")],
    ["12010", answer(12010, "The order status does not allow it")],
    ["12099, an order errno no page lists", answer(12099, "?")],
    ["14105", answer(14105, "The application does not exist")],
    ["14106", BAD_SECRET],
    ["data: false", answer(0, "ok", "false")],
  ])("[E1] %s is a final no: one call, back to the store with the failure, then closed by the deadline", async (_name, said) => {
    const { h, http, orderId } = await requested(requestsPlatform({ answer: [said] }));
    await agree(h);
    await sent(h);

    expect(http.count(ANSWER_PATH)).toBe(1);
    const view = await dispute(h, orderId);
    expect(view).toMatchObject({ status: "OPEN", answer: null });
    expect(view!.failure).not.toBeNull();
    expect(view!.failure).not.toBe("UNREACHABLE");
    later(h, 6 * MINUTE);
    await sweeps(h);
    expect(await dispute(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "EXPIRED" } });
  });

  it.each([
    ["10100", answer(10100, "system busy")],
    ["10103", answer(10103, "try later")],
    ["12007", answer(12007, "try later")],
    ["14103", answer(14103, "too many requests")],
    ["an unknown errno", answer(99999, "?")],
    ["HTTP 429", { status: 429, body: "" }],
    ["HTTP 500", { status: 500, body: "" }],
    ["a malformed body", { status: 200, body: "<html>" }],
  ])("[E2] %s is asked again, and the next yes closes it", async (_name, said) => {
    const { h, http, orderId } = await requested(requestsPlatform({ answer: [said, answer(0, "ok")] }));
    await agree(h);
    await sent(h);

    expect(http.count(ANSWER_PATH)).toBe(2);
    expect(await dispute(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "ACCEPTED" } });
  });
});
