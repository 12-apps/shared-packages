import type { WireRequest } from "@12-apps/wiring";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type ConsentApiConfig, type ConsentStore, createApiConsent, oneClickToken } from "../server";
import { signSignupTick } from "../signup-tick";
import { createTokenSigner } from "../token";
import { signUnsubscribeToken } from "../unsubscribe-token";

const frozenAt = () => new Date("2026-12-01T12:00:00.000Z");
const signers = {
  signupTick: createTokenSigner({ secret: () => "s3cret", label: "signup:v1" }),
  unsubscribe: createTokenSigner({ secret: () => "s3cret", label: "unsubscribe:v1" }),
};
const token = signUnsubscribeToken(signers.unsubscribe, { userId: "u9", clientId: "c1", channel: "EMAIL" });
const open: ConsentStore = { id: "c1", slug: "loja", gone: null };
const closed: ConsentStore = { ...open, gone: () => new Response("closed", { status: 410 }) };
const buyer = { userId: "u1", personal: true, userAgent: "ua" };

function host({ store = open as ConsentStore | null, gate = true, secure = false } = {}) {
  const records = { list: vi.fn(async () => [{ tenantSlug: "loja", storeName: "Loja", granted: true }]), grant: vi.fn(async () => true), revoke: vi.fn(async () => true) };
  const config: ConsentApiConfig = {
    records,
    stores: { bySlug: async () => store, nameOf: async (id) => (id === "c1" ? "Loja" : null), gateOn: async () => gate },
    signers,
    secureCookie: () => secure,
    copy: () => ({ impersonated: "not you", consentNotAsked: "not asked", badToken: "bad link" }),
  };
  const call = async (key: string, over: Partial<WireRequest<typeof buyer>>) => {
    const route = createApiConsent(config).routes.find((one) => `${one.method} ${one.path}` === key);
    if (!route) throw new Error(`no route ${key}`);
    return route.handle({ actor: buyer, params: {}, query: {}, body: undefined, ...over } as WireRequest<typeof buyer>);
  };
  return { records, call };
}

describe("the account's list and switch", () => {
  const PUT = "PUT /marketing-consents";

  it("lists the caller's own consents", async () => {
    const { call, records } = host();
    expect(await call("GET /marketing-consents", {})).toEqual({ status: 200, body: { data: [{ tenantSlug: "loja", storeName: "Loja", granted: true }] } });
    expect(records.list).toHaveBeenCalledWith("u1");
  });

  it("grants and revokes as the account, answering the store's own slug", async () => {
    const { call, records } = host();
    const act = { userId: "u1", clientId: "c1", userAgent: "ua", source: "ACCOUNT" };
    expect(await call(PUT, { body: { tenantSlug: "LOJA", granted: true } })).toEqual({ status: 200, body: { data: { tenantSlug: "loja", granted: true } } });
    expect(records.grant.mock.calls).toEqual([[act]]);
    expect(records.revoke).not.toHaveBeenCalled();
    expect(await call(PUT, { body: { tenantSlug: "loja", granted: false } })).toEqual({ status: 200, body: { data: { tenantSlug: "loja", granted: false } } });
    expect(records.revoke.mock.calls).toEqual([[act]]);
    expect(records.grant).toHaveBeenCalledTimes(1);
  });

  it("refuses an impersonated caller, an unknown store, and a grant where the store never asked", async () => {
    const own = host();
    expect(await own.call(PUT, { actor: { ...buyer, personal: false }, body: { tenantSlug: "loja", granted: true } })).toEqual({
      status: 403,
      body: { error: "not you", code: "CONSENT_IMPERSONATED" },
    });
    const unknown = host({ store: null });
    expect(await unknown.call(PUT, { body: { tenantSlug: "x", granted: true } })).toEqual({ status: 404, body: { error: "not asked", code: "TENANT_NOT_FOUND" } });
    const off = host({ gate: false });
    expect(await off.call(PUT, { body: { tenantSlug: "loja", granted: true } })).toEqual({ status: 409, body: { error: "not asked", code: "CONSENT_NOT_ASKED" } });
    for (const { records } of [own, unknown, off]) expect(records.grant).not.toHaveBeenCalled();
  });

  it("revokes though the store no longer asks", async () => {
    const { call, records } = host({ gate: false });
    expect(await call(PUT, { body: { tenantSlug: "loja", granted: false } })).toMatchObject({ status: 200 });
    expect(records.revoke).toHaveBeenCalledTimes(1);
  });

  it("answers the host's own refusal at a store its owner closed, and records nothing", async () => {
    const { call, records } = host({ store: closed });
    const answer = await call(PUT, { body: { tenantSlug: "loja", granted: false } });
    expect("response" in answer && answer.response.status).toBe(410);
    expect(records.revoke).not.toHaveBeenCalled();
  });
});

describe("the sign-up tick", () => {
  beforeEach(() => void vi.useFakeTimers({ now: frozenAt() }));
  afterEach(() => void vi.useRealTimers());

  const CLEARED = "signup_marketing=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";
  const cookieOf = async (options: Parameters<typeof host>[0], body: object) => {
    const answer = await host(options).call("PUT /marketing-consents/signup", { body });
    if (!("response" in answer)) throw new Error("not a raw answer");
    expect(answer.response.status).toBe(204);
    return answer.response.headers.get("set-cookie");
  };

  it("plants the signed cookie for ten minutes, Secure where the host says so", async () => {
    const planted = `signup_marketing=${signSignupTick(signers.signupTick, "c1", frozenAt().getTime())}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`;
    expect(await cookieOf({}, { tenantSlug: "loja", ticked: true })).toBe(planted);
    expect(await cookieOf({ secure: true }, { tenantSlug: "loja", ticked: true })).toBe(`${planted}; Secure`);
  });

  it("clears it when unticked, with no store, or at a store unknown, closed or not asking", async () => {
    expect(await cookieOf({}, { tenantSlug: "loja", ticked: false })).toBe(CLEARED);
    expect(await cookieOf({}, { ticked: true })).toBe(CLEARED);
    expect(await cookieOf({ store: null }, { tenantSlug: "x", ticked: true })).toBe(CLEARED);
    expect(await cookieOf({ store: closed }, { tenantSlug: "loja", ticked: true })).toBe(CLEARED);
    expect(await cookieOf({ gate: false }, { tenantSlug: "loja", ticked: true })).toBe(CLEARED);
  });
});

describe("the unsubscribe link", () => {
  const GET = "GET /marketing-unsubscribe";
  const POST = "POST /marketing-unsubscribe";

  it("names the store of a genuine link, writing nothing, and says when it is not one", async () => {
    const { call, records } = host();
    expect(await call(GET, { query: { token } })).toEqual({ status: 200, body: { data: { valid: true, storeName: "Loja" } } });
    expect(await call(GET, { query: { token: `${token}x` } })).toEqual({ status: 200, body: { data: { valid: false, storeName: null } } });
    expect(await call(GET, {})).toEqual({ status: 200, body: { data: { valid: false, storeName: null } } });
    expect(records.revoke).not.toHaveBeenCalled();
  });

  it("revokes what the token names, by the page or by the one-click, with the gate off too", async () => {
    const { call, records } = host({ gate: false });
    const done = { status: 200, body: { data: { unsubscribed: true } } };
    expect(await call(POST, { body: { token, clientId: "c1", oneClick: false } })).toEqual(done);
    expect(await call(POST, { body: { token, oneClick: true } })).toEqual(done);
    expect(records.revoke.mock.calls).toEqual([
      [{ userId: "u9", clientId: "c1", source: "UNSUBSCRIBE_LINK", userAgent: "ua" }],
      [{ userId: "u9", clientId: "c1", source: "LIST_UNSUBSCRIBE", userAgent: "ua" }],
    ]);
  });

  it("refuses a bad token, and a body naming another store than the token's", async () => {
    const { call, records } = host();
    const bad = { status: 400, body: { error: "bad link", code: "UNSUBSCRIBE_BAD_TOKEN" } };
    expect(await call(POST, { body: { token: "x.y", oneClick: false } })).toEqual(bad);
    expect(await call(POST, { body: { token, clientId: "c2", oneClick: false } })).toEqual(bad);
    expect(records.revoke).not.toHaveBeenCalled();
  });
});

describe("oneClickToken", () => {
  const post = (contentType: string, body: string, query = "?token=t1") =>
    new Request(`https://loja.test/api${query}`, { method: "POST", headers: { "content-type": contentType }, body });
  const FORM = "application/x-www-form-urlencoded";

  it("takes the query's token from a form post, or from the RFC 8058 body under any type", async () => {
    expect(await oneClickToken(post(FORM, "a=b"))).toBe("t1");
    expect(await oneClickToken(post("text/plain", "List-Unsubscribe=One-Click\r\n"))).toBe("t1");
  });

  it("is null with no token in the query, and undefined for the page's JSON", async () => {
    expect(await oneClickToken(post(FORM, "List-Unsubscribe=One-Click", ""))).toBeNull();
    expect(await oneClickToken(post("application/json", '{"token":"t1"}'))).toBeUndefined();
  });

  it("leaves the request's body readable", async () => {
    const request = post("application/json", '{"token":"t1"}');
    await oneClickToken(request);
    expect(await request.json()).toEqual({ token: "t1" });
  });
});
