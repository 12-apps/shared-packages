import { describe, expect, it } from "vitest";

import { createIfoodAdapter } from "..";
import type {
  AdapterCallContext,
  CancellationReason,
  MarketplaceHttpRequest,
  MarketplaceHttpResponse,
} from "../../core/adapter";
import { IFOOD_ADAPTER_COPY_EN_US } from "../en-US";

/**
 * FUT-6440: iFood refused every order cancel with `400 InvalidParameter:
 * Field 'cancellationCode' is required`, because the request carried the code
 * alone as `{ reason: "<code>" }`. The body is `{ reason, cancellationCode }`:
 * the code of the reason the store picked, and the store's text, else that
 * reason's label. With no code nothing is sent, and the refusal is ours.
 */

const API = "https://merchant-api.ifood.com.br/order/v1.0/orders/ord-1";
const NOW = new Date("2026-12-09T18:00:00.000Z");
const TOKEN = { status: 200, body: JSON.stringify({ accessToken: "tok-1", expiresIn: 3600 }) };
const ORDER = { externalOrderId: "ord-1", externalDisplayId: "3173", hostOrderCode: "o-1", placedAt: NOW };
/** The adapter, built per call: no state is shared between cases. */
const ifood = () => createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });

function context(answer: (request: MarketplaceHttpRequest) => MarketplaceHttpResponse) {
  const requests: MarketplaceHttpRequest[] = [];
  const ctx: AdapterCallContext = {
    http: async (request) => {
      requests.push(request);
      return request.url.endsWith("/token") ? TOKEN : answer(request);
    },
    credentials: { clientId: "app", clientSecret: "secret", webhookSecret: null },
    environment: "SANDBOX",
    tokens: new Map(),
    now: NOW,
  };
  return { ctx, calls: () => requests.filter((r) => !r.url.endsWith("/token")) };
}

const reason = (overrides: Partial<CancellationReason> = {}): CancellationReason => ({
  code: "503",
  label: "Item indisponível",
  itemUnavailable: true,
  needsItems: false,
  ...overrides,
});

const input = (overrides: Partial<CancellationReason> = {}, text = "") => ({
  reason: reason(overrides),
  text,
  mode: "MANUAL" as const,
  offendingSkus: [],
});

describe("requestCancellation's body", () => {
  it("carries cancellationCode and the reason's label as the reason text", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    expect(await ifood().requestCancellation(ctx, ORDER, input())).toEqual({ kind: "accepted" });
    expect(calls()).toHaveLength(1);
    const request = calls()[0];
    expect(request).toMatchObject({ method: "POST", url: `${API}/requestCancellation` });
    expect(request?.headers).toMatchObject({ Authorization: "Bearer tok-1", "Content-Type": "application/json" });
    expect(JSON.parse(request?.body ?? "{}")).toEqual({ reason: "Item indisponível", cancellationCode: "503" });
  });

  it("sends the store's own text as the reason when it wrote one", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    await ifood().requestCancellation(ctx, ORDER, input({}, "  Acabou o queijo  "));
    expect(JSON.parse(calls()[0]?.body ?? "{}")).toEqual({ reason: "Acabou o queijo", cancellationCode: "503" });
  });

  it("falls back to the code as the reason text when the reason has no label", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    await ifood().requestCancellation(ctx, ORDER, input({ code: "510", label: " " }));
    expect(JSON.parse(calls()[0]?.body ?? "{}")).toEqual({ reason: "510", cancellationCode: "510" });
  });

  it("sends nothing without a code, and the refusal is ours, not iFood's", async () => {
    const { ctx, calls } = context(() => ({ status: 202, body: "" }));

    const result = await ifood().requestCancellation(ctx, ORDER, input({ code: "  " }));
    expect(result).toMatchObject({ kind: "refused", own: true });
    expect(calls()).toHaveLength(0);
  });

  it("reads iFood's 400 as a refusal", async () => {
    const { ctx } = context(() => ({
      status: 400,
      body: JSON.stringify({ error: { code: "InvalidParameter", message: "Field 'cancellationCode' is required" } }),
    }));

    expect(await ifood().requestCancellation(ctx, ORDER, input())).toMatchObject({ kind: "refused", status: 400 });
  });
});

describe("the order's cancellationReasons", () => {
  it("reads iFood's { cancelCodeId, description } list", async () => {
    const list = [
      { cancelCodeId: "503", description: "Item indisponível" },
      { cancelCodeId: 501, description: "Problemas de sistema" },
    ];
    const { ctx } = context(() => ({ status: 200, body: JSON.stringify(list) }));

    expect(await ifood().orderCancellationReasons?.(ctx, ORDER)).toEqual({
      kind: "reasons",
      reasons: [
        { code: "503", description: "Item indisponível" },
        { code: "501", description: "Problemas de sistema" },
      ],
    });
  });

  it("prefers cancelCodeId over code, and drops an entry with a blank code", async () => {
    const list = [
      { cancelCodeId: "503", code: "999", description: "Item indisponível" },
      { cancelCodeId: " ", description: "Vazio" },
    ];
    const { ctx } = context(() => ({ status: 200, body: JSON.stringify(list) }));

    expect(await ifood().orderCancellationReasons?.(ctx, ORDER)).toEqual({
      kind: "reasons",
      reasons: [{ code: "503", description: "Item indisponível" }],
    });
  });

  it("still reads { code, description } entries", async () => {
    const { ctx } = context(() => ({ status: 200, body: JSON.stringify({ reasons: [{ code: "510", description: "Motivo" }] }) }));

    expect(await ifood().orderCancellationReasons?.(ctx, ORDER)).toEqual({
      kind: "reasons",
      reasons: [{ code: "510", description: "Motivo" }],
    });
  });
});
