import { SignJWT, decodeJwt, importPKCS8, exportPKCS8, generateKeyPair } from "jose";
import { describe, expect, it, vi } from "vitest";

import { signAccessToken, verifyAccessToken } from "../access-token";
import { createApiMcpOauth } from "../create-api-mcp-oauth";
import { hashToken } from "../refresh";
import { asHarness, authorize, codeFrom, pkcePair, registerTestClient, testSigningKey, token } from "./fixtures";

const ORIGIN = "https://app.example.com";
const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
type Overrides = Partial<Parameters<typeof createApiMcpOauth>[0]>;

/** Consent to code to tokens, through the real endpoints. */
async function connected(overrides: Overrides) {
  const { api, stores } = await asHarness(overrides);
  const { clientId } = await registerTestClient(api);
  const { verifier, challenge } = await pkcePair();
  const code = codeFrom(await authorize(api, {
    response_type: "code", client_id: clientId, redirect_uri: REDIRECT, scope: "mcp:read",
    code_challenge: challenge, code_challenge_method: "S256", state: "s",
  }));
  const grant = () => token(api, {
    grant_type: "authorization_code", client_id: clientId, code, redirect_uri: REDIRECT, code_verifier: verifier,
  });
  const refresh = (refreshToken: string) =>
    token(api, { grant_type: "refresh_token", client_id: clientId, refresh_token: refreshToken });
  const claimsOf = async (accessToken: string) =>
    (await verifyAccessToken(api.context.signingKey, accessToken, { origin: ORIGIN })).claims;
  return { api, stores, clientId, grant, refresh, claimsOf };
}

describe("the host's claims in an access token", () => {
  it("are asked at the grant and again at each refresh", async () => {
    const reach = { current: "one" };
    const asked = vi.fn(() => ({ reach: reach.current }));
    const h = await connected({ accessTokenClaims: asked });
    const first = await (await h.grant()).json();
    expect(await h.claimsOf(first.access_token)).toEqual({ reach: "one" });

    reach.current = "two";
    const second = await (await h.refresh(first.refresh_token)).json();
    expect(await h.claimsOf(second.access_token)).toEqual({ reach: "two" });
    expect(asked).toHaveBeenCalledTimes(2);
    expect(asked).toHaveBeenLastCalledWith({
      email: "owner@example.com", subject: "google-sub-1", clientId: h.clientId, scopes: ["mcp:read"],
    });
  });

  it("are asked again for a refresh retried inside the grace window", async () => {
    const reach = { current: "one" };
    const h = await connected({ accessTokenClaims: () => ({ reach: reach.current }) });
    const first = await (await h.grant()).json();
    await h.refresh(first.refresh_token);
    reach.current = "two";
    const retried = await h.refresh(first.refresh_token);
    expect(retried.status).toBe(200);
    expect(await h.claimsOf((await retried.json()).access_token)).toEqual({ reach: "two" });
  });

  it("are absent when the host configures none", async () => {
    const h = await connected({});
    const { access_token } = await (await h.grant()).json();
    expect(decodeJwt(access_token)).not.toHaveProperty("host_claims");
    expect(await verifyAccessToken(h.api.context.signingKey, access_token, { origin: ORIGIN })).not.toHaveProperty("claims");
  });

  it("live no longer than the lifetime the host set, at the grant and at a refresh", async () => {
    const h = await connected({ accessTokenClaims: () => ({ reach: "one" }), accessTokenTtlSeconds: 60 });
    const lifetime = (accessToken: string) => {
      const { exp = 0, iat = 0 } = decodeJwt(accessToken);
      return exp - iat;
    };
    const first = await (await h.grant()).json();
    expect(lifetime(first.access_token)).toBe(60);
    expect(lifetime((await (await h.refresh(first.refresh_token)).json()).access_token)).toBe(60);
  });

  it("stop the issue when the host cannot answer, and the refresh token stays usable", async () => {
    const down = { current: false };
    const h = await connected({
      accessTokenClaims: () => {
        if (down.current) throw new Error("synthetic host failure");
        return { reach: "one" };
      },
    });
    const first = await (await h.grant()).json();
    down.current = true;
    await expect(h.refresh(first.refresh_token)).rejects.toThrow("synthetic host failure");
    expect((await h.stores.refreshTokens.findByHash(hashToken(first.refresh_token)))?.revokedAt).toBeNull();
    down.current = false;
    expect((await h.refresh(first.refresh_token)).status).toBe(200);
  });

  it("store no refresh token when the first issue cannot be answered", async () => {
    const h = await connected({ accessTokenClaims: () => Promise.reject(new Error("synthetic host failure")) });
    await expect(h.grant()).rejects.toThrow("synthetic host failure");
    expect(h.stores.refreshTokens.rows()).toEqual([]);
  });
});

describe("trusting them", () => {
  const input = { email: "owner@example.com", subject: "sub", scopes: ["mcp:read"], origin: ORIGIN };

  it("never replace a claim the server decides by", async () => {
    const key = await testSigningKey();
    const signed = await signAccessToken(key, { ...input, claims: { sub: "other", scope: "mcp:write", email: "x@example.com" } });
    expect(await verifyAccessToken(key, signed ?? "", { origin: ORIGIN })).toEqual({
      email: "owner@example.com", subject: "sub", scopes: ["mcp:read"],
      claims: { sub: "other", scope: "mcp:write", email: "x@example.com" },
    });
  });

  it("give nothing from a token whose payload was changed, or that another key signed", async () => {
    const key = await testSigningKey();
    const signed = (await signAccessToken(key, { ...input, claims: { reach: "one" } })) ?? "";
    const [head, body, signature] = signed.split(".");
    const forgedBody = Buffer.from(JSON.stringify({ ...decodeJwt(signed), host_claims: { reach: "all" } })).toString("base64url");
    expect(forgedBody).not.toBe(body);
    await expect(verifyAccessToken(key, `${head}.${forgedBody}.${signature}`, { origin: ORIGIN }))
      .rejects.toMatchObject({ code: "invalid_token", reason: "unverified" });

    const { privateKey } = await generateKeyPair("ES256", { extractable: true });
    const other = await importPKCS8(await exportPKCS8(privateKey), "ES256");
    const foreign = await new SignJWT({ ...decodeJwt(signed), host_claims: { reach: "all" } })
      .setProtectedHeader({ alg: "ES256", kid: "test-key-1" }).sign(other);
    await expect(verifyAccessToken(key, foreign, { origin: ORIGIN })).rejects.toMatchObject({ reason: "unverified" });
  });

  it("give nothing once the token's connection is revoked", async () => {
    const key = await testSigningKey();
    const signed = await signAccessToken(key, {
      ...input, clientId: "c", refreshTokenHash: "a".repeat(64), claims: { reach: "one" },
    });
    await expect(verifyAccessToken(key, signed ?? "", { origin: ORIGIN, isActive: () => false }))
      .rejects.toMatchObject({ code: "invalid_token" });
  });
});
