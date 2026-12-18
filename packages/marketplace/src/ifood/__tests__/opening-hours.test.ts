import { describe, expect, it } from "vitest";

import type { AdapterCallContext, MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import type { MarketplaceOpeningHoursApi, OpeningShift } from "../../core/opening-hours-port";
import { createIfoodAdapter } from "..";
import { IFOOD_ADAPTER_COPY_EN_US } from "../en-US";
import { ifoodOpeningHoursBody, ifoodShiftsOf } from "../opening-hours";

/**
 * iFood's opening hours (FUT-7394), read off the requests sent to a fake HTTP
 * client. The answers are the shapes iFood's test merchant gave on 2026-12-18:
 * a GET lists the week's shifts with `HH:MM:SS` starts, a PUT replaces it
 * (201), and a refused week is 400 `InvalidOpeningHours`.
 */

const HOURS = "https://merchant-api.ifood.com.br/merchant/v1.0/merchants/merchant-1/opening-hours";
const NOW = new Date("2026-12-18T11:00:00.000Z");

type Answer = (request: MarketplaceHttpRequest) => MarketplaceHttpResponse;

function context(answer: Answer) {
  const sent: MarketplaceHttpRequest[] = [];
  const ctx: AdapterCallContext = {
    http: async (request) => {
      if (/oauth\/token/u.test(request.url)) return { status: 200, body: JSON.stringify({ accessToken: "tok", expiresIn: 3600 }) };
      sent.push(request);
      return answer(request);
    },
    credentials: { clientId: "app", clientSecret: "secret", webhookSecret: null },
    environment: "SANDBOX",
    tokens: new Map(),
    now: NOW,
  };
  return { ctx, sent };
}

const json = (status: number, body: unknown): MarketplaceHttpResponse => ({ status, body: JSON.stringify(body) });

function ifoodHours(): MarketplaceOpeningHoursApi {
  const adapter = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
  if (!adapter.openingHours) throw new Error("the iFood adapter declares no opening-hours capability");
  return adapter.openingHours;
}

/** The ticket's week: Saturday 10-19, Sunday in three shifts, Monday to Friday closed. */
const TICKET_WEEK: OpeningShift[] = [
  { day: "SATURDAY", start: "10:00", minutes: 540 },
  { day: "SUNDAY", start: "09:00", minutes: 180 },
  { day: "SUNDAY", start: "13:00", minutes: 180 },
  { day: "SUNDAY", start: "17:00", minutes: 360 },
];

describe("iFood opening hours: replace", () => {
  it("PUTs the whole week as iFood's body, starts in HH:MM:SS, with the bearer token", async () => {
    const { ctx, sent } = context(() => json(201, []));
    const result = await ifoodHours().replace(ctx, "merchant-1", TICKET_WEEK);
    expect(result).toEqual({ kind: "ok", value: undefined });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ method: "PUT", url: HOURS });
    expect(sent[0]?.headers).toMatchObject({ Authorization: "Bearer tok", "Content-Type": "application/json" });
    expect(JSON.parse(sent[0]?.body ?? "null")).toEqual({
      storeId: "merchant-1",
      shifts: [
        { dayOfWeek: "SATURDAY", start: "10:00:00", duration: 540 },
        { dayOfWeek: "SUNDAY", start: "09:00:00", duration: 180 },
        { dayOfWeek: "SUNDAY", start: "13:00:00", duration: 180 },
        { dayOfWeek: "SUNDAY", start: "17:00:00", duration: 360 },
      ],
    });
  });

  it("passes iFood's refusal back with its words (400 InvalidOpeningHours)", async () => {
    const { ctx } = context(() => json(400, { error: { code: "InvalidOpeningHours", message: "Client call returned a bad request status", dayShifts: [] } }));
    const result = await ifoodHours().replace(ctx, "merchant-1", TICKET_WEEK);
    expect(result.kind).toBe("refused");
    if (result.kind === "refused") expect(result.status).toBe(400);
  });

  it("answers retry when iFood does not answer (5xx or a thrown call)", async () => {
    expect((await ifoodHours().replace(context(() => json(503, {})).ctx, "merchant-1", TICKET_WEEK)).kind).toBe("retry");
    const thrown = await ifoodHours().replace(
      context(() => {
        throw new Error("socket hang up");
      }).ctx,
      "merchant-1",
      TICKET_WEEK,
    );
    expect(thrown).toEqual({ kind: "retry", reason: "socket hang up" });
  });
});

describe("iFood opening hours: read", () => {
  it("reads the week Monday first and by start, dropping iFood's seconds and ids", async () => {
    const { ctx, sent } = context(() =>
      json(200, {
        storeId: "merchant-1",
        shifts: [
          { id: "s4", dayOfWeek: "SUNDAY", start: "17:00:00", duration: 360 },
          { id: "s1", dayOfWeek: "SATURDAY", start: "10:00:00", duration: 540 },
          { id: "s3", dayOfWeek: "SUNDAY", start: "13:00:00", duration: 180 },
          { id: "s2", dayOfWeek: "SUNDAY", start: "09:00:00", duration: 180 },
        ],
      }),
    );
    expect(await ifoodHours().read(ctx, "merchant-1")).toEqual({ kind: "ok", value: TICKET_WEEK });
    expect(sent[0]).toMatchObject({ method: "GET", url: HOURS });
  });

  it("leaves out a shift that is not one, and reads an empty week as no shift", async () => {
    const { ctx } = context(() =>
      json(200, {
        shifts: [
          { dayOfWeek: "HOLIDAY", start: "10:00:00", duration: 60 },
          { dayOfWeek: "MONDAY", start: "late", duration: 60 },
          { dayOfWeek: "MONDAY", start: "08:00:00", duration: 0 },
          { dayOfWeek: "monday", start: "00:00:00", duration: 1439 },
        ],
      }),
    );
    expect(await ifoodHours().read(ctx, "merchant-1")).toEqual({ kind: "ok", value: [{ day: "MONDAY", start: "00:00", minutes: 1439 }] });
    expect(await ifoodHours().read(context(() => json(200, { storeId: "merchant-1", shifts: [] })).ctx, "merchant-1")).toEqual({ kind: "ok", value: [] });
  });

  it("refuses a body with no shift list, and passes a 403 back", async () => {
    const shape = await ifoodHours().read(context(() => json(200, { storeId: "merchant-1" })).ctx, "merchant-1");
    expect(shape.kind).toBe("refused");
    const forbidden = await ifoodHours().read(context(() => json(403, { message: "Forbidden" })).ctx, "merchant-1");
    expect(forbidden).toMatchObject({ kind: "refused", status: 403 });
  });
});

describe("the iFood opening-hours mappers", () => {
  it("writes the PUT body: the store id, each shift's day, an HH:MM:SS start and its minutes", () => {
    expect(ifoodOpeningHoursBody("merchant-1", [{ day: "MONDAY", start: "08:00", minutes: 240 }])).toEqual({
      storeId: "merchant-1",
      shifts: [{ dayOfWeek: "MONDAY", start: "08:00:00", duration: 240 }],
    });
    expect(ifoodOpeningHoursBody("merchant-1", [])).toEqual({ storeId: "merchant-1", shifts: [] });
  });

  it("reads a week Monday first and by start, drops what is not a shift, and says null with no shift list", () => {
    const body = {
      shifts: [
        { dayOfWeek: "TUESDAY", start: "18:00:00", duration: 300 },
        { dayOfWeek: "MONDAY", start: "18:00:00", duration: 300 },
        { dayOfWeek: "MONDAY", start: "08:00:00", duration: 240 },
        { dayOfWeek: "FUNDAY", start: "08:00:00", duration: 60 },
        { dayOfWeek: "MONDAY", start: "late", duration: 60 },
        { dayOfWeek: "MONDAY", start: "09:00:00", duration: 0 },
      ],
    };
    expect(ifoodShiftsOf(body)).toEqual([
      { day: "MONDAY", start: "08:00", minutes: 240 },
      { day: "MONDAY", start: "18:00", minutes: 300 },
      { day: "TUESDAY", start: "18:00", minutes: 300 },
    ]);
    expect(ifoodShiftsOf({})).toBeNull();
    expect(ifoodShiftsOf(null)).toBeNull();
  });
});
