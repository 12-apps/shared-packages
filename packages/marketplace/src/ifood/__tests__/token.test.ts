import { describe, expect, it } from "vitest";

import type { AdapterCallContext, MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import { TENANT, createHarness, scriptedHttp } from "../../__tests__/harness";
import { ifoodConfirm } from "../outbound";
import { bearer } from "../token";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its own context and harness; nothing is shared. */

/**
 * FUT-5984 gap 7, ADOPTING.md §12 cases T1-T5: "Renove tokens de autenticação
 * apenas quando expirados, não antecipadamente" (iFood's Order homologation
 * criteria). A token is used until the `expiresIn` it came with runs out, on
 * the store's own grant and on a linked store's; a 401 still forgets it and
 * buys a new one, once, inside the same call.
 */

const NOW = new Date("2026-12-02T12:00:00.000Z");
const ORDER = { externalOrderId: "ext-1", externalDisplayId: null, hostOrderCode: "o-1", placedAt: NOW };

function context(answers: (request: MarketplaceHttpRequest, grants: number) => MarketplaceHttpResponse) {
  const counted = { grants: 0 };
  const http = scriptedHttp((request) => {
    if (request.url.endsWith("/oauth/token")) counted.grants += 1;
    return answers(request, counted.grants);
  });
  const ctx: AdapterCallContext = {
    http: http.http,
    credentials: { clientId: "app", clientSecret: "secret", webhookSecret: null },
    environment: "SANDBOX",
    tokens: new Map(),
    now: NOW,
  };
  return { ctx, http, grants: () => counted.grants };
}

const token = (grants: number): MarketplaceHttpResponse => ({ status: 200, body: JSON.stringify({ accessToken: `tok-${grants}`, expiresIn: 3600 }) });

describe("the store's own grant", () => {
  it("[T1] a token 30 s from its expiry is still used: no new grant", async () => {
    const { ctx, grants } = context((_r, n) => token(n));
    expect(await bearer(ctx)).toEqual({ token: "tok-1" });

    const late = { ...ctx, now: new Date(NOW.getTime() + 3600_000 - 30_000) };
    expect(await bearer(late)).toEqual({ token: "tok-1" });
    expect(grants()).toBe(1);
  });

  it("[T2] an expired token is renewed", async () => {
    const { ctx, grants } = context((_r, n) => token(n));
    await bearer(ctx);

    expect(await bearer({ ...ctx, now: new Date(NOW.getTime() + 3600_000) })).toEqual({ token: "tok-2" });
    expect(grants()).toBe(2);
  });

  it("[T3] a 401 forgets the token and buys a new one once, inside the same call", async () => {
    const { ctx, http } = context((request, n) => {
      if (request.url.endsWith("/oauth/token")) return token(n);
      return request.headers.Authorization === "Bearer tok-1" ? { status: 401, body: "expired" } : { status: 202, body: "" };
    });

    expect(await ifoodConfirm(ctx, ORDER)).toEqual({ kind: "accepted" });
    expect(http.requests.map((r) => r.url.split("/").at(-1))).toEqual(["token", "confirm", "token", "confirm"]);
  });

  it("[T4] a second 401 is a retry, and no third grant is asked", async () => {
    const { ctx, grants } = context((request, n) => (request.url.endsWith("/oauth/token") ? token(n) : { status: 401, body: "no" }));

    expect((await ifoodConfirm(ctx, ORDER)).kind).toBe("retry");
    expect(grants()).toBe(2);
  });
});

describe("a linked store's grant", () => {
  it("[T5] an access token 30 s from its expiry is still used: no refresh", async () => {
    const app = { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null };
    const form = (request: MarketplaceHttpRequest) => Object.fromEntries(new URLSearchParams(request.body ?? ""));
    const http = scriptedHttp((request) => {
      if (request.url.includes("/oauth/userCode")) {
        return { status: 200, body: JSON.stringify({ userCode: "U", authorizationCodeVerifier: "v", verificationUrl: "https://p/x", expiresIn: 600 }) };
      }
      if (request.url.includes("/oauth/token")) {
        return { status: 200, body: JSON.stringify({ accessToken: "access-1", expiresIn: 21600, refreshToken: "refresh-1" }) };
      }
      return { status: 200, body: JSON.stringify([{ id: "m-1", name: "L" }]) };
    });
    const h = createHarness({ codeLinking: true, http, appCredentials: () => app });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
    await h.engine.finishLink({ clientId: TENANT, provider: "IFOOD", authorizationCode: "C", actorId: null, enabled: true });

    h.setNow(new Date(h.clock.at.getTime() + 21_600_000 - 30_000));
    await h.engine.linkedMerchants({ clientId: TENANT, provider: "IFOOD" });

    expect(http.requests.filter((r) => form(r).grantType === "refresh_token")).toHaveLength(0);
  });
});
