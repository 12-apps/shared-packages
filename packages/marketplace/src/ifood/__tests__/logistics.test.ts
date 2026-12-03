import { describe, expect, it } from "vitest";

import type { AdapterCallContext, MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import { scriptedHttp } from "../../__tests__/scripted-http";
import { bearer } from "../outbound";
import {
  ifoodLogisticsAssignDriver,
  ifoodLogisticsStep,
  ifoodLogisticsStepsTo,
  ifoodLogisticsVerifyDeliveryCode,
  type IfoodLogisticsVehicle,
} from "../logistics";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its own context; nothing is shared. */

/**
 * FUT-5988: iFood's Logistics module, the store's own motoboy reporting each
 * step of an iFood delivery. Wire format only; iFood is a scripted fake.
 */

const NOW = new Date("2026-12-03T12:00:00.000Z");
const BASE = "https://merchant-api.ifood.com.br/logistics/v1.0/orders/ext%2F1";
const TOKEN: MarketplaceHttpResponse = { status: 200, body: JSON.stringify({ accessToken: "tok", expiresIn: 3600 }) };
const DRIVER = { name: " Zé Motoboy ", phone: "+55 (11) 98888-7777", vehicle: "MOTORCYCLE" as const };

function context(answer: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse) {
  const http = scriptedHttp((request) => (request.url.endsWith("/oauth/token") ? TOKEN : answer(request)));
  const ctx: AdapterCallContext = {
    http: http.http,
    credentials: { clientId: "logistics-app", clientSecret: "secret", webhookSecret: null },
    environment: "SANDBOX",
    tokens: new Map(),
    now: NOW,
  };
  const calls = () => http.requests.filter((r) => !r.url.endsWith("/oauth/token"));
  return { ctx, calls };
}

describe("assignDriver", () => {
  it("posts the driver to the Logistics base with the name trimmed and the phone as digits", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    expect(await ifoodLogisticsAssignDriver(ctx, "ext/1", DRIVER)).toEqual({ kind: "accepted" });
    const [call] = calls();
    expect(call?.url).toBe(`${BASE}/assignDriver`);
    expect(call?.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(call?.body ?? "")).toEqual({ workerName: "Zé Motoboy", workerPhone: "5511988887777", workerVehicleType: "MOTORCYCLE" });
  });

  it("answers a second assignment's 409 as a final refusal", async () => {
    const { ctx } = context(() => ({ status: 409, body: "driver already assigned" }));

    expect(await ifoodLogisticsAssignDriver(ctx, "ext/1", DRIVER)).toEqual({ kind: "refused", status: 409, message: "driver already assigned" });
  });

  it.each([
    [{ ...DRIVER, name: "  " }, "DRIVER_NAME"],
    [{ ...DRIVER, phone: "1234" }, "DRIVER_PHONE"],
    [{ ...DRIVER, vehicle: "TRUCK" as IfoodLogisticsVehicle }, "DRIVER_VEHICLE"],
  ])("refuses an invalid driver before calling iFood (%#)", async (driver, reason) => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    expect(await ifoodLogisticsAssignDriver(ctx, "ext/1", driver)).toEqual({ kind: "invalid", reason });
    expect(calls()).toEqual([]);
  });

  it("uses the Logistics app's own token, apart from another app's", async () => {
    const { ctx } = context(() => ({ status: 202, body: "" }));
    await ifoodLogisticsAssignDriver(ctx, "ext/1", DRIVER);

    expect([...ctx.tokens.keys()]).toEqual(["IFOOD:SANDBOX:logistics-app"]);
    expect(await bearer({ ...ctx, credentials: { ...ctx.credentials, clientId: "pdv-app" } })).toEqual({ token: "tok" });
    expect(ctx.tokens.size).toBe(2);
  });
});

describe("the steps", () => {
  it.each([
    ["GOING_TO_ORIGIN", "goingToOrigin"],
    ["ARRIVED_AT_ORIGIN", "arrivedAtOrigin"],
    ["DISPATCHED", "dispatch"],
    ["ARRIVED_AT_DESTINATION", "arrivedAtDestination"],
  ] as const)("%s posts %s with no body", async (step, action) => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    expect(await ifoodLogisticsStep(ctx, "ext/1", step)).toEqual({ kind: "accepted" });
    expect(calls().map((c) => [c.url, c.body])).toEqual([[`${BASE}/${action}`, undefined]]);
  });

  it("answers an out-of-order 409 as refused, a 429 and a 5xx as retries", async () => {
    for (const [status, kind] of [
      [409, "refused"],
      [429, "retry"],
      [503, "retry"],
    ] as const) {
      const { ctx } = context(() => ({ status, body: "x" }));
      expect((await ifoodLogisticsStep(ctx, "ext/1", "DISPATCHED")).kind).toBe(kind);
    }
  });

  it("is a retry when the network throws", async () => {
    const { ctx } = context(() => {
      throw new Error("socket hang up");
    });

    expect(await ifoodLogisticsStep(ctx, "ext/1", "DISPATCHED")).toEqual({ kind: "retry", reason: "socket hang up" });
  });

  it("names the steps still owed, in iFood's order", () => {
    expect(ifoodLogisticsStepsTo(null, "ARRIVED_AT_ORIGIN")).toEqual(["GOING_TO_ORIGIN", "ARRIVED_AT_ORIGIN"]);
    expect(ifoodLogisticsStepsTo("ARRIVED_AT_ORIGIN", "ARRIVED_AT_DESTINATION")).toEqual(["DISPATCHED", "ARRIVED_AT_DESTINATION"]);
    expect(ifoodLogisticsStepsTo("DISPATCHED", "DISPATCHED")).toEqual([]);
    expect(ifoodLogisticsStepsTo("ARRIVED_AT_DESTINATION", "GOING_TO_ORIGIN")).toEqual([]);
  });
});

describe("verifyDeliveryCode", () => {
  it("posts the code without spaces and reads `success: true` as verified", async () => {
    const { ctx, calls } = context(() => ({ status: 200, body: JSON.stringify({ success: true }) }));

    expect(await ifoodLogisticsVerifyDeliveryCode(ctx, "ext/1", " 12 34 ")).toEqual({ kind: "verified" });
    const [call] = calls();
    expect(call?.url).toBe(`${BASE}/verifyDeliveryCode`);
    expect(JSON.parse(call?.body ?? "")).toEqual({ code: "1234" });
  });

  it.each([
    [{ status: 200, body: JSON.stringify({ success: false }) }, { kind: "wrong-code" }],
    [{ status: 422, body: "invalid code" }, { kind: "wrong-code" }],
    [{ status: 412, body: "code not requested" }, { kind: "not-requested" }],
    [{ status: 409, body: "out of order" }, { kind: "refused", status: 409, message: "out of order" }],
  ])("reads iFood's answer %# as its outcome", async (response, outcome) => {
    const { ctx } = context(() => response);

    expect(await ifoodLogisticsVerifyDeliveryCode(ctx, "ext/1", "1234")).toEqual(outcome);
  });

  it("is a retry when a 2xx carries no `success`", async () => {
    const { ctx } = context(() => ({ status: 200, body: "ok" }));

    expect((await ifoodLogisticsVerifyDeliveryCode(ctx, "ext/1", "1234")).kind).toBe("retry");
  });

  it.each(["", "  ", "12-34", "1234567890123"])("refuses the code %j before calling iFood", async (code) => {
    const { ctx, calls } = context(() => ({ status: 200, body: JSON.stringify({ success: true }) }));

    expect(await ifoodLogisticsVerifyDeliveryCode(ctx, "ext/1", code)).toEqual({ kind: "invalid", reason: "CODE" });
    expect(calls()).toEqual([]);
  });
});
