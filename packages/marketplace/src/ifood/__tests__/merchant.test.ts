import { describe, expect, it } from "vitest";

import type { AdapterCallContext, MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import type { MarketplaceMerchantApi } from "../../core/merchant-port";
import { createIfoodAdapter } from "..";
import { IFOOD_ADAPTER_COPY_EN_US } from "../en-US";

/**
 * iFood's merchant capability (FUT-7393), one block per Merchant API call,
 * read off the requests sent to a fake HTTP client: the details, the status,
 * and the interruptions a person lists, creates and deletes on the store card.
 * The answers are the shapes iFood's test merchant gave on 2026-12-18.
 */

const MERCHANT = "https://merchant-api.ifood.com.br/merchant/v1.0/merchants/merchant-1";
const INTERRUPTIONS = `${MERCHANT}/interruptions`;
const NOW = new Date("2026-12-18T01:40:00.000Z");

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
const FORBIDDEN = json(403, { message: "Forbidden" });
const throwing: Answer = () => {
  throw new Error("socket hang up");
};

/** A fresh iFood adapter's merchant capability. */
function ifoodMerchant(): MarketplaceMerchantApi {
  const adapter = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
  if (!adapter.merchant) throw new Error("the iFood adapter declares no merchant capability");
  return adapter.merchant;
}

describe("iFood merchant: details", () => {
  it("reads the id, name and address line with the bearer token", async () => {
    const { ctx, sent } = context(() =>
      json(200, {
        id: "merchant-1",
        name: "Teste (C)",
        address: { street: "Rua A", number: "10", district: "Centro", city: "São Paulo", state: "SP", postalCode: "01000000" },
      }),
    );
    const result = await ifoodMerchant().details(ctx, "merchant-1");
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") return;
    expect(result.value.id).toBe("merchant-1");
    expect(result.value.name).toBe("Teste (C)");
    expect(result.value.address).toContain("Rua A");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ method: "GET", url: MERCHANT, headers: { Authorization: "Bearer tok" } });
  });

  it("refuses an answer without an id as not the documented shape", async () => {
    const { ctx } = context(() => json(200, { name: "no id" }));
    expect(await ifoodMerchant().details(ctx, "merchant-1")).toEqual({
      kind: "refused",
      status: 200,
      message: "iFood's answer is not the documented shape",
    });
  });

  it("passes iFood's 403 (no Merchant module) back as refused with its status", async () => {
    const { ctx } = context(() => FORBIDDEN);
    expect(await ifoodMerchant().details(ctx, "merchant-1")).toMatchObject({ kind: "refused", status: 403 });
  });

  it("is a retry on a 5xx and on a call that never answered", async () => {
    expect(await ifoodMerchant().details(context(() => json(503, {})).ctx, "merchant-1")).toMatchObject({ kind: "retry" });
    expect(await ifoodMerchant().details(context(throwing).ctx, "merchant-1")).toEqual({ kind: "retry", reason: "socket hang up" });
  });
});

describe("iFood merchant: status", () => {
  it("picks the delivery operation (lower-case, as the live API writes it) and its title", async () => {
    const { ctx, sent } = context(() =>
      json(200, [
        { operation: "takeout", available: false, state: "CLOSED", message: { title: "Retirada fechada" } },
        { operation: "delivery", available: true, state: "OK", validations: [{ id: "is-connected", state: "OK" }], message: { title: "Loja aberta" } },
      ]),
    );
    expect(await ifoodMerchant().status(ctx, "merchant-1")).toEqual({
      kind: "ok",
      value: { available: true, state: "OK", title: "Loja aberta", reason: null },
    });
    expect(sent[0]).toMatchObject({ method: "GET", url: `${MERCHANT}/status` });
  });

  it("gives the first failing check's title as the reason", async () => {
    const { ctx } = context(() =>
      json(200, [
        {
          operation: "DELIVERY",
          available: false,
          state: "CLOSED",
          message: { title: "Loja fechada" },
          validations: [
            { id: "is-connected", state: "OK", message: { title: "Conectada" } },
            { id: "unavailabilities", state: "CLOSED", message: { title: "Pausa programada ativa" } },
          ],
        },
      ]),
    );
    expect(await ifoodMerchant().status(ctx, "merchant-1")).toEqual({
      kind: "ok",
      value: { available: false, state: "CLOSED", title: "Loja fechada", reason: "Pausa programada ativa" },
    });
  });

  it("refuses an empty list, and passes a 403 back", async () => {
    expect(await ifoodMerchant().status(context(() => json(200, [])).ctx, "merchant-1")).toMatchObject({ kind: "refused", status: 200 });
    expect(await ifoodMerchant().status(context(() => FORBIDDEN).ctx, "merchant-1")).toMatchObject({ kind: "refused", status: 403 });
  });
});

describe("iFood merchant: interruptions (list)", () => {
  it("reads iFood's zone-less times as UTC, across the store's day boundary", async () => {
    const { ctx, sent } = context(() =>
      json(200, [{ id: "int-1", description: "Reforma", start: "2026-12-18T01:48:19", end: "2026-12-18T03:00:00" }]),
    );
    const result = await ifoodMerchant().interruptions(ctx, "merchant-1");
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") return;
    const [entry] = result.value;
    expect(entry?.start?.toISOString()).toBe("2026-12-18T01:48:19.000Z");
    // 01:48 UTC on the 18th is 22:48 on the 17th in São Paulo (UTC-3).
    const local = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      dateStyle: "short",
      timeStyle: "short",
      hourCycle: "h23",
    }).format(entry?.start ?? undefined);
    expect(local).toBe("2026-12-17, 22:48");
    expect(entry).toMatchObject({ id: "int-1", description: "Reforma" });
    expect(sent[0]).toMatchObject({ method: "GET", url: INTERRUPTIONS });
  });

  it("reads a time that carries a zone as written, and a missing one as null", async () => {
    const { ctx } = context(() => json(200, [{ id: "int-2", start: "2026-12-17T22:48:19-03:00", end: null }]));
    expect(await ifoodMerchant().interruptions(ctx, "merchant-1")).toEqual({
      kind: "ok",
      value: [{ id: "int-2", description: null, start: new Date("2026-12-18T01:48:19.000Z"), end: null }],
    });
  });

  it("passes a 403 back, and is a retry when the call never answered", async () => {
    expect(await ifoodMerchant().interruptions(context(() => FORBIDDEN).ctx, "merchant-1")).toMatchObject({ kind: "refused", status: 403 });
    expect(await ifoodMerchant().interruptions(context(throwing).ctx, "merchant-1")).toEqual({ kind: "retry", reason: "socket hang up" });
  });
});

describe("iFood merchant: interrupt (create)", () => {
  const input = {
    key: "key-1",
    description: "Reforma",
    start: new Date("2026-12-18T01:48:42.512Z"),
    end: new Date("2026-12-18T04:00:00.000Z"),
  };

  it("sends UTC with its offset, and returns iFood's own id and the times it echoed", async () => {
    const { ctx, sent } = context(() =>
      json(201, { id: "ifood-own-id", description: "Reforma", start: "2026-12-18T01:48:42", end: "2026-12-18T04:00:00" }),
    );
    expect(await ifoodMerchant().interrupt(ctx, "merchant-1", input)).toEqual({
      kind: "ok",
      value: {
        id: "ifood-own-id",
        description: "Reforma",
        start: new Date("2026-12-18T01:48:42.000Z"),
        end: new Date("2026-12-18T04:00:00.000Z"),
      },
    });
    expect(sent[0]).toMatchObject({ method: "POST", url: INTERRUPTIONS });
    expect(JSON.parse(sent[0]?.body ?? "{}")).toEqual({
      id: "key-1",
      description: "Reforma",
      start: "2026-12-18T01:48:42+00:00",
      end: "2026-12-18T04:00:00+00:00",
    });
  });

  it("keeps what it sent when the answer has no body", async () => {
    const { ctx } = context(() => ({ status: 201, body: "" }));
    expect(await ifoodMerchant().interrupt(ctx, "merchant-1", input)).toEqual({
      kind: "ok",
      value: { id: "key-1", description: "Reforma", start: input.start, end: input.end },
    });
  });

  it("passes a 4xx back as refused, and a 5xx as a retry", async () => {
    expect(await ifoodMerchant().interrupt(context(() => json(400, { message: "bad end" })).ctx, "merchant-1", input)).toMatchObject({
      kind: "refused",
      status: 400,
    });
    expect(await ifoodMerchant().interrupt(context(() => json(502, {})).ctx, "merchant-1", input)).toMatchObject({ kind: "retry" });
  });
});

describe("iFood merchant: removeInterruption (delete)", () => {
  it("deletes by iFood's id and reads a 204 as removed", async () => {
    const { ctx, sent } = context(() => ({ status: 204, body: "" }));
    expect(await ifoodMerchant().removeInterruption(ctx, "merchant-1", "ifood-own-id")).toEqual({ kind: "ok", value: "removed" });
    expect(sent[0]).toMatchObject({ method: "DELETE", url: `${INTERRUPTIONS}/ifood-own-id` });
  });

  it("reads a 404 as already removed", async () => {
    const { ctx } = context(() => json(404, { message: "not found" }));
    expect(await ifoodMerchant().removeInterruption(ctx, "merchant-1", "gone")).toEqual({ kind: "ok", value: "removed" });
  });

  it("reads iFood's 409 RecentlyCreatedInterruption as too recent, and any other 409 as refused", async () => {
    const recent = json(409, { error: { code: "RecentlyCreatedInterruption", message: "Interruption was recently created" } });
    expect(await ifoodMerchant().removeInterruption(context(() => recent).ctx, "merchant-1", "new")).toEqual({ kind: "ok", value: "tooRecent" });
    const other = json(409, { error: { code: "SomethingElse" } });
    expect(await ifoodMerchant().removeInterruption(context(() => other).ctx, "merchant-1", "new")).toMatchObject({
      kind: "refused",
      status: 409,
    });
  });

  it("is a retry when the call never answered", async () => {
    expect(await ifoodMerchant().removeInterruption(context(throwing).ctx, "merchant-1", "x")).toEqual({ kind: "retry", reason: "socket hang up" });
  });
});
