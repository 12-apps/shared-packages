import { describe, expect, it, vi } from "vitest";

import type { AdapterCallContext, MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import { scriptedHttp } from "../../__tests__/scripted-http";
import { bearer } from "../token";
import {
  IFOOD_LOGISTICS,
  ifoodLogisticsAssignDriver,
  ifoodLogisticsStep,
  ifoodLogisticsStepsTo,
  ifoodLogisticsVerifyDeliveryCode,
  type IfoodLogisticsVehicle,
} from "../logistics";
import { tokenKeys } from "../../__tests__/token-keys";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its own context; nothing is shared. */

/**
 * FUT-5988: iFood's Logistics module, the store's own motoboy reporting each
 * step of an iFood delivery. Wire format only; iFood is a scripted fake.
 */

const NOW = new Date("2026-12-03T12:00:00.000Z");
const BASE = "https://merchant-api.ifood.com.br/logistics/v1.0/orders/ext%2F1";
const grantFor = (grantCall: MarketplaceHttpRequest): MarketplaceHttpResponse => {
  const clientId = new URLSearchParams(grantCall.body ?? "").get("clientId");
  return { status: 200, body: JSON.stringify({ accessToken: clientId === "logistics-app" ? "tok" : `tok-${clientId}`, expiresIn: 3600 }) };
};
const DRIVER = { name: " Zé Motoboy ", phone: "+55 (11) 98888-7777", vehicle: "MOTORCYCLE" as const };

function context(answer: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse) {
  const http = scriptedHttp((request) => (request.url.endsWith("/oauth/token") ? grantFor(request) : answer(request)));
  const ctx: AdapterCallContext = {
    http: http.http,
    credentials: { clientId: "logistics-app", clientSecret: "secret", webhookSecret: null },
    environment: "SANDBOX",
    tokens: new Map(),
    now: NOW,
  };
  const calls = () => http.requests.filter((r) => !r.url.endsWith("/oauth/token"));
  const grants = () => http.requests.filter((r) => r.url.endsWith("/oauth/token"));
  return { ctx, calls, grants };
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

    expect(await ifoodLogisticsAssignDriver(ctx, "ext/1", DRIVER)).toEqual({ kind: "refused", status: 409, message: "iFood Logistics answered 409" });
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
    const { ctx, calls, grants } = context(() => ({ status: 202, body: "" }));
    await ifoodLogisticsAssignDriver(ctx, "ext/1", DRIVER);

    expect(new URLSearchParams(grants()[0]?.body ?? "").get("clientId")).toBe("logistics-app");
    expect(calls()[0]?.headers.Authorization).toBe("Bearer tok");
    expect(await bearer({ ...ctx, credentials: { ...ctx.credentials, clientId: "pdv-app" } })).toEqual({ token: "tok-pdv-app" });
    expect(tokenKeys(ctx.tokens)).toEqual(["IFOOD:SANDBOX:logistics-app", "IFOOD:SANDBOX:pdv-app"]);
  });

  it("never uses a linked store's grant: the Logistics app buys its own token", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));
    const accessToken = vi.fn(async () => ({ token: "pdv-grant" }));

    expect(await ifoodLogisticsAssignDriver({ ...ctx, grant: { key: "grant-key", accessToken } }, "ext/1", DRIVER)).toEqual({ kind: "accepted" });
    expect(accessToken).not.toHaveBeenCalled();
    expect(calls()[0]?.headers.Authorization).toBe("Bearer tok");
  });

  it("keeps iFood's answer body out of a refusal and a retry", async () => {
    const echo = { status: 400, body: '{"workerPhone":"5511988887777"}' };
    const { ctx } = context(() => echo);
    expect(JSON.stringify(await ifoodLogisticsAssignDriver(ctx, "ext/1", DRIVER))).not.toContain("5511988887777");

    const failing = context(() => ({ status: 500, body: "code 1234 failed" }));
    expect(await ifoodLogisticsVerifyDeliveryCode(failing.ctx, "ext/1", "1234")).toEqual({ kind: "retry", reason: "iFood Logistics answered 500" });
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
    [{ status: 422, body: JSON.stringify({ code: "INVALID_CODE" }) }, { kind: "wrong-code" }],
    [
      { status: 422, body: JSON.stringify({ message: "Order didn't have confirmation from merchant", code: "ORDER_NOT_AVAILABLE_FOR_HANDSHAKE" }) },
      { kind: "refused", status: 422, message: "iFood Logistics answered 422", ifoodCode: "ORDER_NOT_AVAILABLE_FOR_HANDSHAKE" },
    ],
    [{ status: 412, body: "code not requested" }, { kind: "not-requested" }],
    [
      { status: 400, body: JSON.stringify({ errorType: "NOT_FOUND", description: "Confirmation code is invalid", code: "400" }) },
      { kind: "wrong-code" },
    ],
    [{ status: 200, body: "" }, { kind: "verified" }],
    [{ status: 409, body: "out of order" }, { kind: "refused", status: 409, message: "iFood Logistics answered 409" }],
  ])("reads iFood's answer %# as its outcome", async (response, outcome) => {
    const { ctx } = context(() => response);

    expect(await ifoodLogisticsVerifyDeliveryCode(ctx, "ext/1", "1234")).toEqual(outcome);
  });

  it("tells the engine iFood refused the check, never a wrong code, on an order not open to the handshake", async () => {
    const { ctx } = context(() => ({
      status: 422,
      body: JSON.stringify({ message: "Order didn't have confirmation from merchant", code: "ORDER_NOT_AVAILABLE_FOR_HANDSHAKE" }),
    }));
    const order = { externalOrderId: "ext/1", externalDisplayId: null, hostOrderCode: "p-1", placedAt: NOW };

    expect(await IFOOD_LOGISTICS.verifyDeliveryCode?.(ctx, order, "1234")).toEqual({
      kind: "UNAVAILABLE",
      reason: "refused 422 ORDER_NOT_AVAILABLE_FOR_HANDSHAKE",
    });
  });

  it.each([
    [JSON.stringify({ code: "BAD_REQUEST", message: "code 0000 is invalid" }), "refused 400 BAD_REQUEST"],
    [JSON.stringify({ code: "0000" }), "refused 400"],
    [JSON.stringify({ code: "bad request with 1234" }), "refused 400"],
    ["not json", "refused 400"],
  ])("names iFood's error code on a refusal it cannot classify, never its text (%#)", async (body, reason) => {
    const { ctx } = context(() => ({ status: 400, body }));
    const order = { externalOrderId: "ext/1", externalDisplayId: null, hostOrderCode: "p-1", placedAt: NOW };

    expect(await IFOOD_LOGISTICS.verifyDeliveryCode?.(ctx, order, "0000")).toEqual({ kind: "UNAVAILABLE", reason });
  });

  it.each([
    [JSON.stringify({ code: "ABCD" }), "abcd"],
    [JSON.stringify({ code: "CODE_X7Q2_INVALID" }), "x7q2"],
  ])("never names an error code that echoes the typed code (%#)", async (body, typed) => {
    const { ctx } = context(() => ({ status: 400, body }));
    const order = { externalOrderId: "ext/1", externalDisplayId: null, hostOrderCode: "p-1", placedAt: NOW };

    expect(await IFOOD_LOGISTICS.verifyDeliveryCode?.(ctx, order, typed)).toEqual({ kind: "UNAVAILABLE", reason: "refused 400" });
  });

  it("reads iFood's 400 for a wrong code as a wrong code, never an unchecked close", async () => {
    const { ctx } = context(() => ({
      status: 400,
      body: JSON.stringify({ errorType: "NOT_FOUND", description: "Confirmation code is invalid", code: "400" }),
    }));
    const order = { externalOrderId: "ext/1", externalDisplayId: null, hostOrderCode: "p-1", placedAt: NOW };

    expect((await IFOOD_LOGISTICS.verifyDeliveryCode?.(ctx, order, "0000"))?.kind).toBe("WRONG_CODE");
  });

  it("reads iFood's empty 200 for the right code as verified", async () => {
    const { ctx } = context(() => ({ status: 200, body: "" }));
    const order = { externalOrderId: "ext/1", externalDisplayId: null, hostOrderCode: "p-1", placedAt: NOW };

    expect((await IFOOD_LOGISTICS.verifyDeliveryCode?.(ctx, order, "4408"))?.kind).toBe("VERIFIED");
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
