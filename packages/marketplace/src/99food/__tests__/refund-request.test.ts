import { describe, expect, it } from "vitest";

import {
  ANSWER_PATH,
  APPLY_ID,
  DETAIL_PATH,
  MINUTE,
  NO as NO_CANCEL,
  OPT_IN_PATH,
  SECOND,
  apply,
  delivered,
  disputes,
  drain,
  engineOver,
  foodAdapter,
  later,
  requestsPlatform,
  sweeps,
  timedOut,
  withOrder,
} from "./cancel-requests";
import { BAD_SECRET, EXPIRED, NOT_AUTHORIZED, answer, tokenAnswer } from "./open-platform";
import { ORDER_ID } from "./order-bodies";
import { P, arrive, connect } from "./order-calls";
import {
  DAY,
  HOUR,
  NO,
  OTHER_REFUND_ID,
  PHOTO,
  REFUND_ID,
  REFUND_PATH,
  REFUND_REASONS,
  YES,
  answerSent,
  answered,
  applyRefund,
  dayGoesBy,
  reasonList,
  refundOf,
  refundRequested,
  refunds,
  refundsPlatform,
  reply,
  sendRefundOnce,
} from "./refund-requests";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness inside the case; the rule reads a call on
   that local as a write to shared state. */

/**
 * FUT-7711, the contract: a 99Food customer's request for a refund is a
 * dispute on the same port as the request to cancel (FUT-7710). It opens on
 * `orderRefundApply`, is answered once through `order/apply/refund` inside 24
 * hours, and silence AGREES to it, where silence refuses a cancellation.
 *
 * NOT recorded: no real request and no real answer has been seen. The fixtures
 * are the docs' examples (pages 1981 and 1997). A row marked `[guard]` was
 * already true before the change and has to stay so.
 */

const ARRIVED = new Date("2026-11-11T12:00:00.000Z");
const DEADLINE = new Date(ARRIVED.getTime() + DAY);
const FAR = Date.parse("2030-01-01T00:00:00.000Z");
type Body = Record<string, unknown>;
const bodyOf = (http: ReturnType<typeof refundsPlatform>, index = 0): Body => JSON.parse(http.bodies(REFUND_PATH)[index]!) as Body;

describe("[Q] the request", () => {
  it("[Q1] opens a dispute with the customer's words and photo, no amount, and 24 hours that end in a yes", async () => {
    const { h, http, orderId } = await refundRequested();
    const view = await refundOf(h, orderId);

    expect(view).toMatchObject({
      orderId,
      provider: P,
      externalOrderId: ORDER_ID,
      action: "REFUND",
      status: "OPEN",
      message: "missing items, I want to refund",
      evidenceUrls: [PHOTO],
      // Page 1981 sends neither an amount nor the items.
      items: [],
      requestedAmountCents: null,
      expiresAt: DEADLINE,
      openedAt: ARRIVED,
      timeoutAction: "ACCEPT_CANCELLATION",
      // Page 1997 takes a yes or a no: no counter-offer.
      alternatives: [],
      answer: null,
      failure: null,
      settlement: null,
    });
    expect(view.rejectReasons.map((reason) => reason.code)).toEqual(REFUND_REASONS.map(([id]) => id));
    expect(h.disputeCalls).toEqual([{ orderId, change: { kind: "opened", disputeId: view.disputeId } }]);
    expect(http.paths()).toEqual([]);
  });

  it("[Q2] shows the eight reasons of the docs in the store's language, and one it does not know as sent", async () => {
    const base_reason_list = reasonList([...REFUND_REASONS, ["430099", "Raining"]]);
    const { h, orderId } = await refundRequested(undefined, { base_reason_list });
    const words = (await refundOf(h, orderId)).rejectReasons.map((reason) => reason.description);

    const english = REFUND_REASONS.map(([, text]) => text);
    expect(words).toHaveLength(9);
    expect(words.filter((word) => english.includes(word) || word.trim() === "")).toEqual([]);
    expect(words[8]).toBe("Raining");
  });

  it("[Q3] its 25 hourly deliveries are one dispute with the first deadline, and the last does not reopen it", async () => {
    const { h, orderId } = await refundRequested();
    for (let hour = 1; hour <= 23; hour += 1) {
      later(h, HOUR);
      await sweeps(h);
      await applyRefund(h);
    }
    expect(await refundOf(h, orderId)).toMatchObject({ status: "OPEN", expiresAt: DEADLINE });
    later(h, HOUR + SECOND);
    await sweeps(h);
    await applyRefund(h);

    expect(await refundOf(h, orderId)).toMatchObject({ status: "SETTLED", expiresAt: DEADLINE });
    expect(h.disputeCalls.map((call) => call.change.kind)).toEqual(["opened", "settled"]);
  });

  it("[Q4] a refund and a cancellation of one order under one apply_id are two disputes, each with its own clock and silence", async () => {
    const { h, orderId } = await withOrder(refundsPlatform());
    await apply(h);
    // The docs' two examples carry the same apply_id.
    expect(await applyRefund(h, { apply_id: APPLY_ID })).toMatchObject({ kind: "dispute", change: "opened" });

    const views = await disputes(h, orderId);
    expect(new Set(views.map((view) => view.disputeId)).size).toBe(2);
    expect(views.map(({ timeoutAction, expiresAt }) => [timeoutAction, expiresAt]).sort()).toEqual([
      ["ACCEPT_CANCELLATION", DEADLINE],
      ["REJECT_CANCELLATION", new Date(ARRIVED.getTime() + 5 * MINUTE)],
    ]);
  });

  it("[Q5] answered one yes and one no, each goes to its own address with the apply_id 99Food sent", async () => {
    const http = refundsPlatform();
    const { h, orderId } = await withOrder(http);
    await apply(h);
    await applyRefund(h, { apply_id: APPLY_ID });
    const cancel = (await disputes(h, orderId)).find((view) => view.timeoutAction === "REJECT_CANCELLATION")!;
    await answered(h, cancel, NO_CANCEL);
    await answered(h, await refundOf(h, orderId), YES);

    expect([http.count(ANSWER_PATH), http.count(REFUND_PATH)]).toEqual([1, 1]);
    expect(JSON.parse(http.bodies(ANSWER_PATH)[0]!)).toMatchObject({ agree: false });
    expect(bodyOf(http)).toMatchObject({ agree: true });
    expect(http.bodies(REFUND_PATH)[0]).toContain(`"apply_id":${APPLY_ID}`);
  });

  it("[Q6] two refunds of one order are two disputes, each with its own answer", async () => {
    const { h, http, orderId } = await refundRequested();
    const first = await refundOf(h, orderId);
    expect(await applyRefund(h, { apply_id: OTHER_REFUND_ID })).toMatchObject({ kind: "dispute", change: "opened" });
    await answered(h, first, NO);

    expect((await refunds(h, orderId)).map((view) => view.status).sort()).toEqual(["OPEN", "SETTLED"]);
    expect(http.count(REFUND_PATH)).toBe(1);
  });

  it("[Q7] before its order it waits, and its 24 hours count from when it arrived", async () => {
    const h = engineOver(refundsPlatform());
    await connect(h);
    expect(await applyRefund(h)).toEqual({ kind: "ignored", reason: "dispute before its order" });
    later(h, MINUTE);
    const orderId = await arrive(h);
    for (const owed of await h.engine.retryable()) await h.engine.reprocess(owed);

    expect(await refundOf(h, orderId)).toMatchObject({ status: "OPEN", expiresAt: DEADLINE });
  });

  it("[Q8] the 24 hours count from the arrival here, not from the time 99Food wrote on it", async () => {
    const { h, orderId } = await withOrder(refundsPlatform());
    await applyRefund(h, {}, { sentAt: h.clock.at.getTime() / 1000 - 120 });
    expect(await refundOf(h, orderId)).toMatchObject({ expiresAt: DEADLINE });
  });

  it.each(["orderCancel", "orderFinish"])("[Q9] after %s it opens as on any other order, and the order is not touched", async (type) => {
    const { h, orderId } = await withOrder(refundsPlatform());
    await delivered(h, type);
    const before = { ...h.acceptance(orderId) };
    const refused = [...h.refused];
    expect(await applyRefund(h)).toMatchObject({ kind: "dispute", change: "opened" });

    expect(h.acceptance(orderId)).toEqual(before);
    expect(h.refused).toEqual(refused);
  });

  it("[Q10] another request after a refund was agreed is a new dispute", async () => {
    const { h, orderId } = await refundRequested();
    await answered(h, await refundOf(h, orderId), YES);
    later(h, HOUR);
    expect(await applyRefund(h, { apply_id: OTHER_REFUND_ID })).toMatchObject({ kind: "dispute", change: "opened" });

    expect((await refunds(h, orderId)).map((view) => view.status).sort()).toEqual(["OPEN", "SETTLED"]);
  });

  it("[Q11] delivered to another store, it opens nothing on the order of the first", async () => {
    const { h, orderId } = await withOrder(refundsPlatform());
    await connect(h, "tenant-2", "shop-2");

    expect(await applyRefund(h, {}, { clientId: "tenant-2", shop: "shop-2" })).toEqual({ kind: "ignored", reason: "dispute before its order" });
    expect(await disputes(h, orderId)).toEqual([]);
  });

  it("[Q12] [guard] with no apply_id it is recorded and opens nothing", async () => {
    const { h, orderId } = await withOrder(refundsPlatform());
    expect(await applyRefund(h, { apply_id: undefined })).toMatchObject({ kind: "ignored" });
    expect(await disputes(h, orderId)).toEqual([]);
  });

  it.each([
    ["missing", undefined],
    ["empty", []],
    ["unusable", [{ base_reason_id: "430001" }, { base_reason: "Other" }, { base_reason_id: " ", base_reason: " " }, {}]],
  ])("[Q13] with its reason list %s the store can still refuse, with the docs' Other", async (_name, base_reason_list) => {
    const { h, http, orderId } = await refundRequested(undefined, { base_reason_list });
    const view = await refundOf(h, orderId);
    expect(view.rejectReasons).toHaveLength(1);
    await answered(h, view, { kind: "REJECT", reasonCode: view.rejectReasons[0]!.code });

    expect(bodyOf(http)).toMatchObject({ agree: false, base_reason_id: "430008", base_reason: "Other" });
  });

  it.each([
    ["no photo field", { images: undefined }, []],
    ["only addresses that are not https", { images: ["http://user/a.jpg", "javascript:alert(1)", "", 7] }, []],
    ["one good photo among them", { images: ["http://user/a.jpg", PHOTO] }, [PHOTO]],
  ])("[Q14] with %s it opens with the photos a screen can show", async (_name, patch, evidenceUrls) => {
    const { h, orderId } = await refundRequested(undefined, patch);
    expect(await refundOf(h, orderId)).toMatchObject({ evidenceUrls });
  });

  it("[Q15] with a blank reason of the customer, none is shown", async () => {
    const { h, orderId } = await refundRequested(undefined, { apply_reason: "  " });
    expect(await refundOf(h, orderId)).toMatchObject({ message: null });
  });
});

describe("[A] the answer", () => {
  it("[A1] agreeing calls order/apply/refund once, its ids digit by digit, and closes the dispute", async () => {
    const { h, http, orderId } = await refundRequested();
    const view = await refundOf(h, orderId);
    expect(await reply(h, view, YES)).toMatchObject({ kind: "queued" });
    expect(http.paths()).toEqual([]);
    await answerSent(h, view);

    const [body, ...more] = http.bodies(REFUND_PATH);
    expect(more).toEqual([]);
    expect(body).toContain(`"order_id":${ORDER_ID}`);
    expect(body).toContain(`"apply_id":${REFUND_ID}`);
    expect(bodyOf(http)).toMatchObject({ agree: true, auth_token: "token-shop-1-1" });
    expect(http.count(ANSWER_PATH)).toBe(0);
    expect(await refundOf(h, orderId)).toMatchObject({ status: "SETTLED", answer: { kind: "ACCEPT" }, settlement: { outcome: "ACCEPTED", amountCents: null } });
  });

  it.each(REFUND_REASONS)("[A2] refusing for %s sends the id and 99Food's own text", async (reasonCode, base_reason) => {
    const { h, http, orderId } = await refundRequested();
    await answered(h, await refundOf(h, orderId), { kind: "REJECT", reasonCode });

    expect(bodyOf(http)).toMatchObject({ agree: false, base_reason_id: reasonCode, base_reason });
    expect(await refundOf(h, orderId)).toMatchObject({ status: "SETTLED", answer: { kind: "REJECT" }, settlement: { outcome: "REJECTED" } });
  });

  it("[A3] refusing for a reason we do not know sends the text 99Food sent", async () => {
    const { h, http, orderId } = await refundRequested(undefined, { base_reason_list: reasonList([["430099", "Raining"]]) });
    await answered(h, await refundOf(h, orderId), { kind: "REJECT", reasonCode: "430099" });
    expect(bodyOf(http)).toMatchObject({ agree: false, base_reason_id: "430099", base_reason: "Raining" });
  });

  it.each(["", "  ", "1010"])("[A4] a refusal for the reason %j, not on this request's list, is not taken", async (reasonCode) => {
    const { h, http, orderId } = await refundRequested();
    const view = await refundOf(h, orderId);

    expect(await reply(h, view, { kind: "REJECT", reasonCode })).toEqual({ kind: "refused", code: "INVALID_REASON" });
    expect(await refundOf(h, orderId)).toMatchObject({ status: "OPEN" });
    expect(http.count(REFUND_PATH)).toBe(0);
  });

  it("[A5] two people at once: one answer is taken, the other hears it was answered, one call", async () => {
    const { h, http, orderId } = await refundRequested();
    const view = await refundOf(h, orderId);
    const both = await Promise.all([reply(h, view, YES), reply(h, view, NO)]);
    await answerSent(h, view);

    expect(both.map((result) => result.kind).sort()).toEqual(["queued", "refused"]);
    expect(both).toContainEqual({ kind: "refused", code: "ALREADY_ANSWERED" });
    expect(http.count(REFUND_PATH)).toBe(1);
  });

  it("[A6] the job run a second time sends nothing", async () => {
    const { h, http, orderId } = await refundRequested();
    const view = await refundOf(h, orderId);
    await answered(h, view, YES);

    expect(await sendRefundOnce(h, view)).toMatchObject({ kind: "skipped" });
    expect(http.count(REFUND_PATH)).toBe(1);
  });

  it("[A7] hours after it arrived it is still taken and sent", async () => {
    const { h, http, orderId } = await refundRequested();
    later(h, DAY - HOUR);
    await sweeps(h);
    await answered(h, await refundOf(h, orderId), NO);

    expect(http.count(REFUND_PATH)).toBe(1);
    expect(await refundOf(h, orderId)).toMatchObject({ settlement: { outcome: "REJECTED" } });
  });

  it("[A8] after 24 hours it is not taken: it reads as expired, then as closed by 99Food's yes", async () => {
    const { h, http, orderId } = await refundRequested();
    const view = await refundOf(h, orderId);
    later(h, DAY);
    expect(await reply(h, view, NO)).toEqual({ kind: "refused", code: "EXPIRED" });
    later(h, SECOND);
    await sweeps(h);

    expect(await reply(h, view, NO)).toMatchObject({ kind: "refused" });
    expect(await refundOf(h, orderId)).toMatchObject({ status: "SETTLED", answer: null, timeoutAction: "ACCEPT_CANCELLATION", settlement: { outcome: "EXPIRED" } });
    expect(http.count(REFUND_PATH)).toBe(0);
  });

  it("[A9] given in time but reached by the queue too late, it is not sent and the dispute closes as expired", async () => {
    const { h, http, orderId } = await refundRequested();
    const view = await refundOf(h, orderId);
    later(h, DAY - SECOND);
    await reply(h, view, NO);
    later(h, 2 * SECOND);
    await sendRefundOnce(h, view);

    expect(http.count(REFUND_PATH)).toBe(0);
    expect(await refundOf(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "EXPIRED" } });
  });

  it("[A10] lost on the way, it is sent again", async () => {
    const { h, http, orderId } = await refundRequested(refundsPlatform({ refund: [timedOut(), answer(0, "ok")] }));
    await answered(h, await refundOf(h, orderId), NO);

    expect(http.count(REFUND_PATH)).toBe(2);
    expect(await refundOf(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "REJECTED" } });
  });

  it("[A11] lost three times, it comes back to the store, who can answer again", async () => {
    const { h, orderId } = await refundRequested(refundsPlatform({ refund: [timedOut(), timedOut(), timedOut(), answer(0, "ok")] }));
    const view = await refundOf(h, orderId);
    await answered(h, view, NO);
    expect(await refundOf(h, orderId)).toMatchObject({ status: "OPEN", failure: "UNREACHABLE" });

    await answered(h, view, NO);
    expect(await refundOf(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "REJECTED" } });
  });

  it("[A12] when 99Food took a lost no and refuses the second, the expiry keeps the failure, so nobody reads it as a sure yes", async () => {
    const http = refundsPlatform({ refund: [timedOut(), answer(12010, "The order status does not allow it")] });
    const { h, orderId } = await refundRequested(http);
    await answered(h, await refundOf(h, orderId), NO);
    dayGoesBy(h);
    await sweeps(h);

    const view = await refundOf(h, orderId);
    expect(http.count(REFUND_PATH)).toBe(2);
    expect(view).toMatchObject({ status: "SETTLED", settlement: { outcome: "EXPIRED" } });
    expect(view.failure).not.toBeNull();
  });

  it("[A13] lost near the end, nothing leaves at the deadline or after it", async () => {
    const http = refundsPlatform({ refund: [timedOut()] });
    const { h, orderId } = await refundRequested(http);
    const view = await refundOf(h, orderId);
    later(h, DAY - 10 * SECOND);
    await reply(h, view, NO);
    const asked: Date[] = [];
    const run = h.engine.runDisputeAnswer.bind(h.engine);
    h.engine.runDisputeAnswer = async (payload, attempt) => {
      const before = http.count(REFUND_PATH);
      try {
        return await run(payload, attempt);
      } finally {
        if (http.count(REFUND_PATH) > before) asked.push(h.clock.at);
      }
    };
    await answerSent(h, view);
    later(h, MINUTE);
    await sweeps(h);

    expect(asked.length).toBeGreaterThan(0);
    expect(asked.filter((at) => at >= DEADLINE)).toEqual([]);
    expect(await refundOf(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "EXPIRED" } });
  });

  it("[A14] an expired store token is renewed and the answer goes", async () => {
    const get = [EXPIRED, tokenAnswer("token-new", FAR)];
    const { h, http, orderId } = await refundRequested(refundsPlatform({ get }));
    await answered(h, await refundOf(h, orderId), YES);

    expect(http.count(REFUND_PATH)).toBe(1);
    expect(await refundOf(h, orderId)).toMatchObject({ settlement: { outcome: "ACCEPTED" } });
  });

  it("[A15] two stores of one app: each answer carries its own store's token", async () => {
    const { h, http, orderId } = await refundRequested();
    const other = { clientId: "tenant-2", shop: "shop-2", orderId: "5764607801871631399" };
    await connect(h, other.clientId, other.shop);
    const otherOrder = await arrive(h, "store", other.clientId, other.shop, other.orderId);
    await applyRefund(h, { apply_id: OTHER_REFUND_ID }, other);
    await answered(h, await refundOf(h, orderId), YES);
    const [theirs] = await h.engine.disputes({ clientId: other.clientId, orderIds: [otherOrder] });
    const since = h.queued.length;
    await h.engine.answerDispute({ clientId: other.clientId, disputeId: theirs!.disputeId, answer: NO });
    await drain(h, since);

    const tokens = http.bodies(REFUND_PATH).map((body) => [/"apply_id":(\d+)/.exec(body)?.[1], /"auth_token":"([^"]+)"/.exec(body)?.[1]]);
    expect(tokens).toEqual([[REFUND_ID, "token-shop-1-1"], [OTHER_REFUND_ID, "token-shop-2-1"]]);
  });

  it.each([
    ["refund", applyRefund],
    ["cancel", apply],
  ])("[A16] a %s request whose apply_id is not a number goes back to the store, with no call", async (_name, request) => {
    const http = refundsPlatform();
    const { h, orderId } = await withOrder(http);
    expect(await request(h, { apply_id: "abc" })).toMatchObject({ kind: "dispute", change: "opened" });
    const [view] = await disputes(h, orderId);
    await answered(h, view!, YES);

    expect([http.count(REFUND_PATH), http.count(ANSWER_PATH)]).toEqual([0, 0]);
    expect(await disputes(h, orderId)).toEqual([expect.objectContaining({ status: "OPEN", failure: "UNSUPPORTED" })]);
  });
});

describe("[S] silence", () => {
  it("[S1] past 24 hours a sweep closes it as expired, once, on a row that says silence agreed", async () => {
    const { h, http, orderId } = await refundRequested();
    dayGoesBy(h);
    await sweeps(h);
    await sweeps(h);

    expect(await refundOf(h, orderId)).toMatchObject({
      status: "SETTLED",
      answer: null,
      failure: null,
      timeoutAction: "ACCEPT_CANCELLATION",
      settlement: { outcome: "EXPIRED", amountCents: null },
    });
    expect(h.disputeCalls.map((call) => call.change.kind)).toEqual(["opened", "settled"]);
    expect(http.paths()).toEqual([]);
  });

  it("[S2] a second before the 24 hours it is still open", async () => {
    const { h, orderId } = await refundRequested();
    later(h, DAY - SECOND);
    await sweeps(h);
    expect(await refundOf(h, orderId)).toMatchObject({ status: "OPEN" });
  });

  it("[S3] with both open, the cancellation ends after five minutes and the refund stays open", async () => {
    const { h, orderId } = await withOrder(refundsPlatform());
    await apply(h);
    await applyRefund(h);
    later(h, 6 * MINUTE);
    await sweeps(h);

    const states = (await disputes(h, orderId)).map((view) => [view.timeoutAction, view.status, view.settlement?.outcome ?? null]);
    expect(states.sort()).toEqual([
      ["ACCEPT_CANCELLATION", "OPEN", null],
      ["REJECT_CANCELLATION", "SETTLED", "EXPIRED"],
    ]);
  });

  it("[S4] an answer whose job was lost is queued again by the sweep, and goes", async () => {
    const { h, http, orderId } = await refundRequested();
    await reply(h, await refundOf(h, orderId), NO);
    later(h, 11 * MINUTE);
    const since = h.queued.length;
    await sweeps(h);
    await drain(h, since);

    expect(http.count(REFUND_PATH)).toBe(1);
    expect(await refundOf(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "REJECTED" } });
  });

  it("[S5] an answer whose job was lost near the end is not sent late: the sweep closes it", async () => {
    const { h, http, orderId } = await refundRequested();
    later(h, DAY - 5 * MINUTE);
    await reply(h, await refundOf(h, orderId), NO);
    later(h, 11 * MINUTE);
    const since = h.queued.length;
    await sweeps(h);
    await drain(h, since);

    expect(http.count(REFUND_PATH)).toBe(0);
    expect(await refundOf(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "EXPIRED" } });
  });
});

describe("[G] what an agreed refund does here", () => {
  it.each(["the store", "silence"])("[G1] agreed by %s, the order is not touched, nothing else is called, and the host hears it once", async (who) => {
    const { h, http, orderId } = await refundRequested();
    const before = { ...h.acceptance(orderId) };
    if (who === "the store") await answered(h, await refundOf(h, orderId), YES);
    dayGoesBy(h);
    await sweeps(h);

    expect(await refundOf(h, orderId)).toMatchObject({ status: "SETTLED" });
    expect(h.acceptance(orderId)).toEqual(before);
    expect(h.refused).toEqual([]);
    expect(http.count(DETAIL_PATH)).toBe(0);
    expect(h.disputeCalls.map((call) => call.change.kind)).toEqual(["opened", "settled"]);
  });

  it("[G2] if 99Food then sends orderCancel, the order is cancelled once, by that event alone", async () => {
    const { h, orderId } = await refundRequested();
    await answered(h, await refundOf(h, orderId), YES);
    expect(h.refused).toEqual([]);
    await delivered(h, "orderCancel");
    later(h, MINUTE);
    await delivered(h, "orderCancel");

    expect(h.refused).toEqual([{ orderId, reason: "CANCELLED" }]);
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
    const { h, http, orderId } = await refundRequested(refundsPlatform({ refund: [said] }));
    await answered(h, await refundOf(h, orderId), NO);

    expect(http.count(REFUND_PATH)).toBe(1);
    const view = await refundOf(h, orderId);
    expect(view).toMatchObject({ status: "OPEN", answer: null });
    expect(view.failure).not.toBeNull();
    expect(view.failure).not.toBe("UNREACHABLE");
    dayGoesBy(h);
    await sweeps(h);
    expect(await refundOf(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "EXPIRED" } });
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
    const { h, http, orderId } = await refundRequested(refundsPlatform({ refund: [said, answer(0, "ok")] }));
    await answered(h, await refundOf(h, orderId), YES);

    expect(http.count(REFUND_PATH)).toBe(2);
    expect(await refundOf(h, orderId)).toMatchObject({ status: "SETTLED", settlement: { outcome: "ACCEPTED" } });
  });
});

describe("[O] asking 99Food for the customers' refund requests", () => {
  it("[O1] a store that connects, or connects again after FUT-7710, says yes to both kinds", async () => {
    const http = requestsPlatform();
    const h = engineOver(http);
    await connect(h);
    await drain(h);
    const since = h.queued.length;
    later(h, 10 * MINUTE);
    await connect(h);
    await drain(h, since);

    const asked = http.bodies(OPT_IN_PATH).map((body) => JSON.parse(body) as Body);
    const both = { auth_token: "token-shop-1-1", receive_cancel_apply: 1, receive_refund_apply: 1 };
    expect(asked).toEqual([both, both]);
  });

  it("[O2] [guard] the adapter declares its disputes, so the screens draw the refund too", () => {
    expect(foodAdapter().capabilities.disputes).toBe(true);
  });
});
