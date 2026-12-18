import { describe, expect, it } from "vitest";

import type { MarketplaceAdapter } from "../core/adapter";
import type { LinkResult } from "../core/linking-port";
import { MARKETPLACE_OPENING_HOURS_JOB, type OpeningHoursJobPayload } from "../core/opening-hours";
import {
  openingShiftsOf,
  sameShifts,
  type MarketplaceOpeningHoursAdapter,
  type OpeningShift,
  type OpeningWeek,
} from "../core/opening-hours-port";
import { TENANT, createHarness } from "./harness";

/**
 * The store's week on a marketplace (FUT-7394): the host's week mapped to the
 * shifts a marketplace takes, and the job that sends it through a FAKE
 * marketplace. The owner's rules, as assertions: the week sent is the one the
 * host has at send time; a store with no week sends nothing; a refusal fails
 * with the marketplace's words and the local save is never touched.
 */

const ACME = "ACME_EATS";
const PLAIN = "PLAIN";
const closed: never[] = [];
const allDay = [{ open: "00:00", close: "24:00" }];

/** The ticket's week: Monday to Friday closed, Saturday 10-19, Sunday in three shifts. */
const TICKET_WEEK: OpeningWeek = [
  closed,
  closed,
  closed,
  closed,
  closed,
  [{ open: "10:00", close: "19:00" }],
  [
    { open: "09:00", close: "12:00" },
    { open: "13:00", close: "16:00" },
    { open: "17:00", close: "23:00" },
  ],
];

/** The ticket's week as shifts, a fresh list per call. */
const ticketShifts = (): OpeningShift[] => [
  { day: "SATURDAY", start: "10:00", minutes: 540 },
  { day: "SUNDAY", start: "09:00", minutes: 180 },
  { day: "SUNDAY", start: "13:00", minutes: 180 },
  { day: "SUNDAY", start: "17:00", minutes: 360 },
];
const TICKET_SHIFTS: readonly OpeningShift[] = ticketShifts();

describe("openingShiftsOf: the host's week as a marketplace's shifts", () => {
  it("maps the ticket's week: split shifts kept, closed days absent", () => {
    expect(openingShiftsOf(TICKET_WEEK)).toEqual(TICKET_SHIFTS);
  });

  it("ends an all-day stretch at 23:59, as iFood takes it", () => {
    const week = [allDay, allDay, allDay, allDay, allDay, allDay, allDay];
    const shifts = openingShiftsOf(week);
    expect(shifts).toHaveLength(7);
    expect(shifts.every((shift) => shift.start === "00:00" && shift.minutes === 1439)).toBe(true);
    expect(openingShiftsOf([[{ open: "00:00", close: "00:00" }]])).toEqual([{ day: "MONDAY", start: "00:00", minutes: 1439 }]);
  });

  it("splits a stretch past midnight, Sunday's into Monday", () => {
    const week: OpeningWeek = [closed, closed, closed, closed, [{ open: "22:00", close: "02:00" }], closed, [{ open: "20:00", close: "01:30" }]];
    expect(openingShiftsOf(week)).toEqual([
      { day: "MONDAY", start: "00:00", minutes: 90 },
      { day: "FRIDAY", start: "22:00", minutes: 119 },
      { day: "SATURDAY", start: "00:00", minutes: 120 },
      { day: "SUNDAY", start: "20:00", minutes: 239 },
    ]);
  });

  it("joins a day's stretches that touch or overlap (a marketplace refuses overlapping shifts)", () => {
    const week: OpeningWeek = [
      [
        { open: "14:00", close: "18:00" },
        { open: "08:00", close: "12:00" },
        { open: "12:00", close: "15:00" },
      ],
      [{ open: "00:00", close: "03:00" }],
      closed,
      closed,
      closed,
      closed,
      [{ open: "23:00", close: "01:00" }],
    ];
    expect(openingShiftsOf(week)).toEqual([
      { day: "MONDAY", start: "00:00", minutes: 60 },
      { day: "MONDAY", start: "08:00", minutes: 600 },
      { day: "TUESDAY", start: "00:00", minutes: 180 },
      { day: "SUNDAY", start: "23:00", minutes: 59 },
    ]);
  });

  it("reads a week closed every day, or no week, as no shift; skips what is not a time", () => {
    expect(openingShiftsOf([closed, closed, closed, closed, closed, closed, closed])).toEqual([]);
    expect(openingShiftsOf([])).toEqual([]);
    expect(openingShiftsOf([[{ open: "25:00", close: "26:00" }, { open: "nine", close: "10:00" }]])).toEqual([]);
  });

  it("compares two weeks whatever their order", () => {
    expect(sameShifts(ticketShifts().reverse(), ticketShifts())).toBe(true);
    expect(sameShifts(ticketShifts().slice(1), ticketShifts())).toBe(false);
  });
});

type Replace = LinkResult<void>;

function hoursMarketplace() {
  const sent: OpeningShift[][] = [];
  const answers: Replace[] = [];
  const held: { shifts: OpeningShift[] } = { shifts: [] };
  const openingHours: NonNullable<MarketplaceOpeningHoursAdapter["openingHours"]> = {
    read: async () => ({ kind: "ok", value: held.shifts }),
    replace: async (_ctx, _merchantId, shifts) => {
      const answer = answers.shift() ?? { kind: "ok", value: undefined };
      sent.push([...shifts]);
      if (answer.kind === "ok") held.shifts = [...shifts];
      return answer;
    },
  };
  return { openingHours, sent, answers, held };
}

function adapter(provider: string, openingHours?: MarketplaceOpeningHoursAdapter["openingHours"]): MarketplaceAdapter & MarketplaceOpeningHoursAdapter {
  return {
    provider,
    capabilities: {
      apiConfirm: false,
      apiCancel: false,
      cancelAfterAccept: false,
      asyncCancellationOutcome: false,
      perOrderAppLink: false,
      confirmTakesPreparationTime: false,
    },
    normalize: () => null,
    readSignature: () => null,
    verifySignature: () => false,
    cancellationReasons: () => [{ code: "X", label: "X", itemUnavailable: false, needsItems: false }],
    confirm: async () => ({ kind: "accepted" }),
    requestCancellation: async () => ({ kind: "accepted" }),
    appLink: () => "https://partners.example.test/",
    ...(openingHours ? { openingHours } : {}),
  };
}

/** A fresh harness, ACME (takes a week) and PLAIN (does not) connected; the host's week is `week.current`. */
async function setup(options: { queueDown?: true; weekThrows?: true } = {}) {
  const acme = hoursMarketplace();
  const hostWeek: { current: OpeningWeek | null } = { current: TICKET_WEEK };
  const harness = createHarness({
    adapters: [adapter(ACME, acme.openingHours), adapter(PLAIN)],
    openingHours: {
      week: async () => {
        if (options.weekThrows) throw new Error("host database down");
        return hostWeek.current;
      },
    },
    ...(options.queueDown ? { queueDown: true } : {}),
  });
  await harness.connect(ACME);
  await harness.connect(PLAIN);
  const jobs = () => harness.enqueued.filter((entry) => entry.name === MARKETPLACE_OPENING_HOURS_JOB);
  const lastPayload = () => jobs().at(-1)?.payload as unknown as OpeningHoursJobPayload;
  const state = async () => (await harness.engine.openingHoursState(TENANT)).find((view) => view.provider === ACME);
  return { h: harness, acme, week: hostWeek, jobs, lastPayload, state };
}

const ONLY = { attempt: 1, maxAttempts: 1 };

describe("sendOpeningHours: the ask", () => {
  it("queues one job per marketplace that takes a week, and says which cannot", async () => {
    const { h, jobs, state } = await setup();
    const result = await h.engine.sendOpeningHours({ clientId: TENANT });
    expect(result.marketplaces).toEqual([
      { provider: ACME, outcome: "queued" },
      { provider: PLAIN, outcome: "unsupported" },
    ]);
    expect(jobs()).toHaveLength(1);
    expect(jobs()[0]?.payload).toMatchObject({ clientId: TENANT, provider: ACME });
    expect((await state())?.state).toBe("SENDING");
    expect(h.published).toContain(TENANT);
  });

  it("fails the ask at once when the queue refuses it, so the screen offers it again", async () => {
    const { h, state } = await setup({ queueDown: true });
    const result = await h.engine.sendOpeningHours({ clientId: TENANT, provider: ACME });
    expect(result.marketplaces).toEqual([{ provider: ACME, outcome: "not-queued" }]);
    expect(await state()).toMatchObject({ state: "FAILED", failureCode: "UNANSWERED" });
  });
});

describe("runOpeningHours: the send", () => {
  it("sends the week the host has AT SEND TIME and records it SENT", async () => {
    const { h, acme, week, lastPayload, state } = await setup();
    await h.engine.sendOpeningHours({ clientId: TENANT });
    week.current = [allDay, closed, closed, closed, closed, closed, closed];
    expect(await h.engine.runOpeningHours(lastPayload(), ONLY)).toEqual({ kind: "done", state: "SENT" });
    expect(acme.sent).toEqual([[{ day: "MONDAY", start: "00:00", minutes: 1439 }]]);
    expect(await state()).toMatchObject({ state: "SENT", failureCode: null });
    expect((await state())?.sentAt).toBeInstanceOf(Date);
  });

  it("sends nothing for a store with no week, and records it EMPTY", async () => {
    const { h, acme, week, lastPayload, state } = await setup();
    week.current = null;
    await h.engine.sendOpeningHours({ clientId: TENANT });
    expect(await h.engine.runOpeningHours(lastPayload(), ONLY)).toEqual({ kind: "done", state: "EMPTY" });
    expect(acme.sent).toEqual([]);
    expect((await state())?.state).toBe("EMPTY");
  });

  it("sends nothing for a week closed all seven days, and fails it WEEK_ALL_CLOSED (the marketplace would keep its old week)", async () => {
    const { h, acme, week, lastPayload, state } = await setup();
    week.current = [[], [], [], [], [], [], []];
    await h.engine.sendOpeningHours({ clientId: TENANT });
    expect(await h.engine.runOpeningHours(lastPayload(), ONLY)).toEqual({ kind: "failed", code: "WEEK_ALL_CLOSED" });
    expect(acme.sent).toEqual([]);
    expect(await state()).toMatchObject({ state: "FAILED", failureCode: "WEEK_ALL_CLOSED", failureDetail: null });
  });

  it("records a run that throws on its last attempt UNANSWERED, never leaving it SENDING", async () => {
    const { h, acme, lastPayload, state } = await setup({ weekThrows: true });
    await h.engine.sendOpeningHours({ clientId: TENANT });
    await expect(h.engine.runOpeningHours(lastPayload(), { attempt: 1, maxAttempts: 2 })).rejects.toThrow("host database down");
    expect((await state())?.state).toBe("SENDING");
    await expect(h.engine.runOpeningHours(lastPayload(), { attempt: 2, maxAttempts: 2 })).rejects.toThrow("host database down");
    expect(acme.sent).toEqual([]);
    expect(await state()).toMatchObject({ state: "FAILED", failureCode: "UNANSWERED" });
  });

  it("fails a refusal at once with the marketplace's words", async () => {
    const { h, acme, lastPayload, state } = await setup();
    acme.answers.push({ kind: "refused", status: 400, message: "InvalidOpeningHours" });
    await h.engine.sendOpeningHours({ clientId: TENANT });
    expect(await h.engine.runOpeningHours(lastPayload(), { attempt: 1, maxAttempts: 3 })).toEqual({ kind: "failed", code: "REFUSED" });
    expect(await state()).toMatchObject({ state: "FAILED", failureCode: "REFUSED", failureDetail: "InvalidOpeningHours" });
  });

  it("retries an unanswered send, and fails it UNANSWERED on the last attempt", async () => {
    const { h, acme, lastPayload, state } = await setup();
    acme.answers.push({ kind: "retry", reason: "503" }, { kind: "retry", reason: "timeout" });
    await h.engine.sendOpeningHours({ clientId: TENANT });
    await expect(h.engine.runOpeningHours(lastPayload(), { attempt: 1, maxAttempts: 2 })).rejects.toThrow(/timeout|503/u);
    expect((await state())?.state).toBe("SENDING");
    expect(await h.engine.runOpeningHours(lastPayload(), { attempt: 2, maxAttempts: 2 })).toEqual({ kind: "failed", code: "UNANSWERED" });
    expect(await state()).toMatchObject({ state: "FAILED", failureCode: "UNANSWERED" });
  });

  it("skips a run whose ask a newer one replaced, and never overwrites the newer ask", async () => {
    const { h, acme, lastPayload, state } = await setup();
    await h.engine.sendOpeningHours({ clientId: TENANT });
    const old = lastPayload();
    h.setNow(new Date(h.clock.at.getTime() + 60_000));
    await h.engine.sendOpeningHours({ clientId: TENANT });
    expect(await h.engine.runOpeningHours(old, ONLY)).toEqual({ kind: "skipped", reason: "a newer ask replaced this one" });
    expect(acme.sent).toEqual([]);
    expect((await state())?.state).toBe("SENDING");
    expect(await h.engine.runOpeningHours(lastPayload(), ONLY)).toEqual({ kind: "done", state: "SENT" });
  });
});

describe("readOpeningHours: the live read-back", () => {
  it("reads the week the marketplace holds now", async () => {
    const { h, acme } = await setup();
    acme.held.shifts = ticketShifts();
    const result = await h.engine.readOpeningHours({ clientId: TENANT, provider: ACME });
    expect(result).toMatchObject({ kind: "ok", value: { provider: ACME, shifts: TICKET_SHIFTS } });
  });

  it("says a marketplace without the capability, or not connected, cannot be read", async () => {
    const { h } = await setup();
    expect(await h.engine.readOpeningHours({ clientId: TENANT, provider: PLAIN })).toEqual({ kind: "unavailable", code: "NOT_SUPPORTED" });
    h.patchIntegration({ enabled: false });
    expect(await h.engine.readOpeningHours({ clientId: TENANT, provider: ACME })).toEqual({ kind: "unavailable", code: "NOT_CONNECTED" });
  });
});
