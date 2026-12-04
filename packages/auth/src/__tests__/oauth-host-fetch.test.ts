// @vitest-environment node
import { customFetch } from "@auth/core";
import Apple from "@auth/core/providers/apple";
import Facebook from "@auth/core/providers/facebook";
import Google from "@auth/core/providers/google";
import type { Provider } from "@auth/core/providers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { buildProviders as BuildProviders } from "../build-config";
import type { createApiAuth as CreateApiAuth } from "../create-api-auth";

/**
 * The host's `fetch` for the environment's OAuth providers: with one, every
 * request Auth.js makes for Google, Facebook and Apple goes through it; without
 * one, the providers are exactly what they were.
 *
 * Every test re-imports the module: `getEnv()` memoises the environment, so the
 * stubbed credentials below would otherwise change nothing.
 */

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("AUTH_SECRET", "test-secret-value-long-enough");
  vi.stubEnv("AUTH_TRUST_HOST", "true");
  vi.stubEnv("AUTH_URL", "");
  vi.stubEnv("OAUTH_MOCK_ISSUER", "");
  vi.stubEnv("GOOGLE_CLIENT_ID", "google-client-id");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "google-client-secret");
  vi.stubEnv("FACEBOOK_CLIENT_ID", "facebook-client-id");
  vi.stubEnv("FACEBOOK_CLIENT_SECRET", "facebook-client-secret");
  vi.stubEnv("APPLE_CLIENT_ID", "apple-client-id");
  vi.stubEnv("APPLE_CLIENT_SECRET", "apple-client-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function freshBuildProviders(): Promise<typeof BuildProviders> {
  return ((await import("../build-config")) as { buildProviders: typeof BuildProviders }).buildProviders;
}

async function freshCreateApiAuth(): Promise<typeof CreateApiAuth> {
  return ((await import("../create-api-auth")) as { createApiAuth: typeof CreateApiAuth }).createApiAuth;
}

type Bag = Record<string | symbol, unknown>;

function byId(providers: readonly Provider[], id: string): Bag {
  const provider = providers.find((p) => (p as { id?: string }).id === id);
  if (!provider) throw new Error(`no ${id} provider`);
  return provider as unknown as Bag;
}

function optionsOf(provider: Bag): Bag {
  return provider.options as Bag;
}

/**
 * A provider as plain data: functions by their source, symbol keys by their
 * description. Two providers with the same picture are the same config.
 */
function picture(value: unknown): unknown {
  if (typeof value === "function") return `fn:${String(value)}`;
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(picture);
  const out: Record<string, unknown> = {};
  for (const key of Reflect.ownKeys(value)) {
    const name = typeof key === "symbol" ? `@@${key.description ?? ""}` : key;
    out[name] = picture((value as Bag)[key]);
  }
  return out;
}

/** The providers as they were built before the seam existed. */
function previousProviders(): Provider[] {
  return [
    Google({
      clientId: "google-client-id",
      clientSecret: "google-client-secret",
      authorization: { params: { prompt: "consent", access_type: "offline", response_type: "code" } },
    }),
    Facebook({ clientId: "facebook-client-id", clientSecret: "facebook-client-secret" }),
    Apple({ clientId: "apple-client-id", clientSecret: "apple-client-secret" }),
  ];
}

describe("without a host fetch", () => {
  it("builds the providers exactly as before", async () => {
    const buildProviders = await freshBuildProviders();
    expect(picture(buildProviders())).toEqual(picture(previousProviders()));
  });

  it("puts no customFetch in any provider's options", async () => {
    const providers = (await freshBuildProviders())();
    for (const id of ["google", "facebook", "apple"]) {
      expect(customFetch in optionsOf(byId(providers, id))).toBe(false);
    }
    // Apple's own wrapper, untouched (a fresh function per call, so by source).
    expect(String(byId(providers, "apple")[customFetch])).toBe(
      String(byId(previousProviders(), "apple")[customFetch]),
    );
  });
});

describe("with a host fetch", () => {
  it("hands Google and Facebook the host fetch as customFetch", async () => {
    const hostFetch = vi.fn<typeof fetch>();
    const providers = (await freshBuildProviders())(hostFetch);
    expect(optionsOf(byId(providers, "google"))[customFetch]).toBe(hostFetch);
    expect(optionsOf(byId(providers, "facebook"))[customFetch]).toBe(hostFetch);
  });

  it("keeps the mock issuer override beside it", async () => {
    vi.stubEnv("OAUTH_MOCK_ISSUER", "http://127.0.0.1:9999");
    const hostFetch = vi.fn<typeof fetch>();
    const google = optionsOf(byId((await freshBuildProviders())(hostFetch), "google"));
    expect(google.issuer).toBe("http://127.0.0.1:9999");
    expect(google.wellKnown).toBe("http://127.0.0.1:9999/.well-known/openid-configuration");
    expect(google[customFetch]).toBe(hostFetch);
  });

  it("sends Facebook's own userinfo request through the host fetch", async () => {
    const globalFetch = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", globalFetch);
    const hostFetch = vi.fn<typeof fetch>(async () => Response.json({ id: "1", name: "Ana" }));
    const facebook = optionsOf(byId((await freshBuildProviders())(hostFetch), "facebook"));
    const request = (facebook.userinfo as { request: (context: unknown) => Promise<unknown> }).request;
    const url = new URL("https://graph.facebook.com/me?fields=id,name,email,picture");
    const profile = await request({ tokens: { access_token: "tok" }, provider: { userinfo: { url } } });
    expect(profile).toEqual({ id: "1", name: "Ana" });
    expect(hostFetch).toHaveBeenCalledWith(url, { headers: { Authorization: "Bearer tok" } });
    expect(globalFetch).not.toHaveBeenCalled();
  });

  it("replaces Apple's wrapper with the same discovery patch over the host fetch", async () => {
    const globalFetch = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", globalFetch);
    const hostFetch = vi.fn<typeof fetch>(async (input) =>
      String(input).endsWith("/.well-known/openid-configuration")
        ? Response.json({ issuer: "https://appleid.apple.com", token_endpoint: "https://appleid.apple.com/auth/token" })
        : new Response("token"),
    );
    const apple = byId((await freshBuildProviders())(hostFetch), "apple");
    const viaHost = apple[customFetch] as typeof fetch;

    const discovery = await viaHost("https://appleid.apple.com/.well-known/openid-configuration");
    expect(await discovery.json()).toEqual({
      issuer: "https://appleid.apple.com",
      token_endpoint: "https://appleid.apple.com/auth/token",
      userinfo_endpoint: "https://appleid.apple.com/fake_endpoint",
    });
    const token = await viaHost("https://appleid.apple.com/auth/token", { method: "POST" });
    expect(await token.text()).toBe("token");
    expect(hostFetch).toHaveBeenLastCalledWith("https://appleid.apple.com/auth/token", { method: "POST" });
    expect(hostFetch).toHaveBeenCalledTimes(2);
    expect(globalFetch).not.toHaveBeenCalled();
  });

  it("reaches the providers through createApiAuth, and Auth.js's discovery uses it", async () => {
    const globalFetch = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", globalFetch);
    const hostFetch = vi.fn<typeof fetch>(async () =>
      Response.json({
        issuer: "https://accounts.google.com",
        authorization_endpoint: "https://accounts.google.com/o/oauth2/v2/auth",
        token_endpoint: "https://oauth2.googleapis.com/token",
        jwks_uri: "https://www.googleapis.com/oauth2/v3/certs",
      }),
    );
    const { handler } = (await freshCreateApiAuth())({ fetch: hostFetch, authUrl: "http://host" });

    const csrf = await handler(new Request("http://host/api/auth/csrf"));
    const { csrfToken } = (await csrf.json()) as { csrfToken: string };
    const cookie = (csrf.headers.getSetCookie() ?? []).map((line) => line.split(";")[0]).join("; ");
    const signIn = await handler(
      new Request("http://host/api/auth/signin/google", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", cookie },
        body: new URLSearchParams({ csrfToken }),
      }),
    );

    expect(signIn.headers.get("location")).toMatch(/^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/u);
    expect(String(hostFetch.mock.calls[0]?.[0])).toBe("https://accounts.google.com/.well-known/openid-configuration");
    expect(globalFetch).not.toHaveBeenCalled();
  });

  it("is ignored when the host builds its own providers", async () => {
    const custom = { id: "custom-oauth", name: "Custom", type: "oidc" } as never;
    const { config } = (await freshCreateApiAuth())({ fetch: vi.fn<typeof fetch>(), providers: [custom] });
    expect(config.providers).toEqual([custom]);
  });
});
