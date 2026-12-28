import { describe, expect, it, vi } from "vitest";

import type { AdapterCallContext, MarketplaceAdapter } from "../core/adapter";
import type { DisputeAnswerResult, MarketplaceDisputeApi, NormalizedDisputeOpened } from "../core/dispute-port";
import { withAnswerDeadline } from "../core/dispute-close";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { DISPUTE_ID, ifoodDispute } from "./dispute-fixtures";
import { TENANT, createHarness, deliverIfood, ifoodPlaced, scriptedHttp, type Harness } from "./harness";
import { createMemoryDb } from "./memory-db";

/**
 * FUT-7710, the engine's half: a marketplace that never says how a dispute
 * ended (`announcesSettlement: false`), whichever it is. Here it is iFood's own
 * adapter with that one fact changed, so nothing below knows a provider.
 */

const PAYLOAD = { clientId: TENANT, disputeId: DISPUTE_ID };
const FIRST = { attempt: 1, maxAttempts: 3 };
const SECOND = 1_000;

function silent(answer: MarketplaceDisputeApi["answer"], announcesSettlement = false): MarketplaceAdapter {
  return { ...createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US }), disputes: announcesSettlement ? { answer } : { announcesSettlement: false, answer } };
}

async function disputed(answer: MarketplaceDisputeApi["answer"], announcesSettlement = false): Promise<{ h: Harness; deadline: number; calls: { count: number } }> {
  const calls = { count: 0 };
  const h = createHarness({
    disputeHook: true,
    http: scriptedHttp(() => ({ status: 200, body: "" })),
    adapters: [
      silent(async (...args) => {
        calls.count += 1;
        return answer(...args);
      }, announcesSettlement),
    ],
  });
  await h.connect();
  await deliverIfood(h, ifoodPlaced("ext-1"));
  await deliverIfood(h, ifoodDispute("ext-1"));
  const [view] = await h.engine.disputes({ clientId: TENANT });
  return { h, calls, deadline: view!.expiresAt!.getTime() };
}

/** The same, where each call waits for the case to give its reply. */
async function unreplied(announcesSettlement: boolean) {
  const reply: ((result: DisputeAnswerResult) => void)[] = [];
  const seat = await disputed(() => new Promise<DisputeAnswerResult>((resolve) => void reply.push(resolve)), announcesSettlement);
  return { ...seat, reply };
}

const accepted = async (): Promise<DisputeAnswerResult> => ({ kind: "accepted" });
const at = (h: Harness, ms: number) => h.setNow(new Date(ms));
const agree = (h: Harness) => h.engine.answerDispute({ ...PAYLOAD, answer: { kind: "ACCEPT" } });
const state = async (h: Harness) => (await h.engine.disputes({ clientId: TENANT, orderIds: [h.disputeCalls[0]!.orderId] }))[0];
const heard = (h: Harness) => h.disputeCalls.map((call) => call.change.kind);

describe("a late reply to an answer already given back", () => {
  it.each<[string, boolean, DisputeAnswerResult]>([
    ["taken", false, { kind: "accepted" }],
    ["refused", false, { kind: "refused", status: 400, message: "no", code: "REFUSED" }],
    ["taken, where the marketplace announces the end", true, { kind: "accepted" }],
    ["answered by somebody else, where the marketplace announces the end", true, { kind: "refused", status: 409, message: "answered", code: "ALREADY_ANSWERED" }],
  ])("%s, leaves the newer answer waiting", async (_reply, announces, late) => {
    const { h, deadline, calls, reply } = await unreplied(announces);
    at(h, deadline - 60 * SECOND);
    await agree(h);
    const slow = h.engine.runDisputeAnswer(PAYLOAD, FIRST);
    await vi.waitFor(() => expect(calls.count).toBe(1));
    const last = h.engine.runDisputeAnswer(PAYLOAD, { attempt: 3, maxAttempts: 3 });
    await vi.waitFor(() => expect(calls.count).toBe(2));
    reply[1]!({ kind: "retry", reason: "no answer" });
    expect(await last).toEqual({ kind: "failed", code: "UNREACHABLE" });

    at(h, deadline - 30 * SECOND);
    await agree(h);
    reply[0]!(late);
    await slow;

    expect(await state(h)).toMatchObject({ status: "SENDING", answer: { kind: "ACCEPT" } });
    expect(heard(h)).toEqual(["opened"]);
  });
});

describe("a marketplace that never says how a dispute ended", () => {
  it("closes on the accepted answer, and two workers closing it tell the host once", async () => {
    const { h, deadline } = await disputed(accepted);
    at(h, deadline - 60 * SECOND);
    await agree(h);
    await Promise.all([h.engine.runDisputeAnswer(PAYLOAD, FIRST), h.engine.runDisputeAnswer(PAYLOAD, FIRST)]);

    expect(await state(h)).toMatchObject({ status: "SETTLED", settlement: { outcome: "ACCEPTED" } });
    expect(heard(h)).toEqual(["opened", "settled"]);
  });

  it("closes when somebody else answered first, without saying which way", async () => {
    const { h, deadline } = await disputed(async () => ({ kind: "refused", status: 409, message: "answered", code: "ALREADY_ANSWERED" }));
    at(h, deadline - 60 * SECOND);
    await agree(h);
    await h.engine.runDisputeAnswer(PAYLOAD, FIRST);

    expect(await state(h)).toMatchObject({ status: "SETTLED", settlement: { outcome: "OTHER" } });
  });

  it("leaves an answer still waiting for its reply to its job: the sweep of the same instant does not call it expired", async () => {
    const replies: ((result: DisputeAnswerResult) => void)[] = [];
    const { h, deadline, calls } = await disputed(() => new Promise<DisputeAnswerResult>((resolve) => void replies.push(resolve)));
    at(h, deadline - SECOND);
    await agree(h);
    const sending = h.engine.runDisputeAnswer(PAYLOAD, FIRST);
    await vi.waitFor(() => expect(calls.count).toBe(1));
    at(h, deadline + SECOND);
    await h.engine.expireLapsed();
    expect(await state(h)).toMatchObject({ status: "SENDING" });
    replies[0]!({ kind: "accepted" });
    await sending;

    expect(await state(h)).toMatchObject({ status: "SETTLED", settlement: { outcome: "ACCEPTED" } });
    expect(heard(h)).toEqual(["opened", "settled"]);
  });

  it("sends nothing when the deadline passed while the adapter waited for a token", async () => {
    let harness: Harness | null = null;
    let end = 0;
    const slow = async (ctx: AdapterCallContext): Promise<DisputeAnswerResult> => {
      await ctx.http({ method: "POST", url: "https://m.test/token", headers: {} });
      at(harness!, end);
      const lost = await ctx.http({ method: "POST", url: "https://m.test/answer", headers: {} }).catch(() => null);
      return lost ? { kind: "accepted" } : { kind: "retry", reason: "no answer" };
    };
    const { h, deadline } = await disputed(slow);
    harness = h;
    end = deadline;
    at(h, deadline - SECOND);
    await agree(h);
    await expect(h.engine.runDisputeAnswer(PAYLOAD, FIRST)).rejects.toThrow("no answer");
    expect(await h.engine.runDisputeAnswer(PAYLOAD, { attempt: 2, maxAttempts: 3 })).toMatchObject({ kind: "skipped" });

    expect(h.http.requests.map((request) => request.url).filter((url) => new URL(url).origin === "https://m.test")).toEqual(["https://m.test/token"]);
    expect(await state(h)).toMatchObject({ status: "SETTLED", settlement: { outcome: "EXPIRED" } });
  });

  it("closes at the sweep an answer whose job died, a minute past the deadline and not before", async () => {
    const { h, deadline } = await disputed(accepted);
    at(h, deadline - SECOND);
    await agree(h);
    at(h, deadline + 59 * SECOND);
    await h.engine.expireLapsed();
    expect(await state(h)).toMatchObject({ status: "SENDING" });
    at(h, deadline + 61 * SECOND);
    await h.engine.expireLapsed();

    expect(await state(h)).toMatchObject({ status: "SETTLED", settlement: { outcome: "EXPIRED" } });
  });

  it("is closed at the deadline though the orders' pass of the same sweep failed", async () => {
    const { h, deadline } = await disputed(accepted);
    at(h, deadline + SECOND);
    vi.spyOn(h.memory.db.marketplaceAcceptance, "findMany").mockRejectedValueOnce(new Error("connection reset by peer"));
    await expect(h.engine.expireLapsed()).rejects.toThrow("connection reset by peer");

    expect(heard(h)).toEqual(["opened", "settled"]);
  });

  it("carries the marketplace's wait only while it ends before the deadline", async () => {
    const { h, deadline } = await disputed(async () => ({ kind: "retry", reason: "later", retryAfterMs: 90 * SECOND }));
    at(h, deadline - 100 * SECOND);
    await agree(h);
    await expect(h.engine.runDisputeAnswer(PAYLOAD, FIRST)).rejects.toMatchObject({ retryAfterMs: 90 * SECOND });
    at(h, deadline - 80 * SECOND);
    await expect(h.engine.runDisputeAnswer(PAYLOAD, FIRST)).rejects.toMatchObject({ retryAfterMs: undefined });
  });
});

/** iFood as it is, with an open dispute, and beside it a marketplace that never says how one ended. */
async function besideSilent(): Promise<{ h: Harness; deadline: number }> {
  const ifood = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
  const h = createHarness({ disputeHook: true, adapters: [ifood, { ...silent(accepted), provider: "SILENT" }] });
  await h.connect();
  await deliverIfood(h, ifoodPlaced("ext-1"));
  await deliverIfood(h, ifoodDispute("ext-1"));
  const [view] = await h.engine.disputes({ clientId: TENANT });
  return { h, deadline: view!.expiresAt!.getTime() };
}

describe("a marketplace that says how a dispute ended", () => {
  it("keeps its dispute past the deadline, beside one that never says", async () => {
    const { h, deadline } = await besideSilent();
    at(h, deadline + 3_600 * SECOND);
    await h.engine.expireLapsed();

    expect(await state(h)).toMatchObject({ status: "OPEN" });
    expect(heard(h)).toEqual(["opened"]);
  });

  it("costs the minute's sweep no read of the disputes", async () => {
    const memory = createMemoryDb();
    const reads = vi.spyOn(memory.db.marketplaceDispute!, "findMany");
    await createHarness({ store: memory }).engine.expireLapsed();
    expect(reads).not.toHaveBeenCalled();
  });
});

describe("withAnswerDeadline", () => {
  const opened = (patch: Partial<NormalizedDisputeOpened>) => ({
    provider: "ANY",
    eventId: "e",
    eventType: "asked",
    externalMerchantId: null,
    externalOrderId: "1",
    order: null,
    cancelled: false,
    dispute: { kind: "opened" as const, dispute: { disputeId: "d", expiresAt: null, openedAt: null, ...patch } as NormalizedDisputeOpened },
  });

  it("dates the deadline from the arrival, by the window THIS dispute states", () => {
    const arrived = new Date("2026-11-11T12:00:00.000Z");
    const dated = (ms: number) => withAnswerDeadline(opened({ answerWindowMs: ms }), arrived).dispute;
    expect(dated(300_000)).toMatchObject({ dispute: { openedAt: arrived, expiresAt: new Date("2026-11-11T12:05:00.000Z") } });
    expect(dated(86_400_000)).toMatchObject({ dispute: { expiresAt: new Date("2026-11-12T12:00:00.000Z") } });
  });

  it("changes nothing of a dispute that states an instant, or no deadline", () => {
    const event = opened({ expiresAt: new Date("2026-11-11T12:40:00.000Z") });
    expect(withAnswerDeadline(event, new Date("2026-11-11T12:00:00.000Z"))).toBe(event);
  });
});
