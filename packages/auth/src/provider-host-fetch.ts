import { customFetch } from "@auth/core";
import type { FacebookProfile } from "@auth/core/providers/facebook";
import type { AppleProfile } from "@auth/core/providers/apple";
import type { Provider } from "@auth/core/providers";
import type { OAuthConfig, OAuthUserConfig } from "@auth/core/providers/oauth";

/**
 * How the environment's OAuth providers send their requests through a host's
 * `fetch` (`ApiAuthConfig.fetch`). Each helper adds nothing at all without one,
 * so a host that does not pass it gets the providers exactly as before.
 */

/**
 * The provider option that sends Auth.js's own requests for a provider —
 * discovery, token, userinfo — through the host's `fetch`.
 */
export function withHostFetch(hostFetch: typeof fetch | undefined): { [customFetch]?: typeof fetch } {
  return hostFetch ? { [customFetch]: hostFetch } : {};
}

/**
 * What Auth.js hands a provider's userinfo `request`. Spelled out here because
 * `@auth/core` 0.41 types the handler through a name it never declares.
 */
interface FacebookUserinfoContext {
  tokens: { access_token?: string };
  provider: { userinfo?: { url?: URL | string } };
}

/**
 * Facebook's userinfo is the provider's own `request`, which calls the global
 * `fetch` and so never sees `[customFetch]`. With a host fetch, the same
 * request — the same URL and bearer header, read as JSON — goes through it.
 */
export function facebookHostFetch(hostFetch: typeof fetch | undefined): Partial<OAuthUserConfig<FacebookProfile>> {
  if (!hostFetch) return {};
  return {
    ...withHostFetch(hostFetch),
    userinfo: {
      async request({ tokens, provider }: FacebookUserinfoContext) {
        const url = provider.userinfo?.url;
        if (!url) throw new Error("Facebook provider has no userinfo URL");
        const response = await hostFetch(url, {
          headers: { Authorization: `Bearer ${tokens.access_token}` },
        });
        // No status check, on purpose: Auth.js's own Facebook request reads the
        // body the same way, and this override must not change behaviour.
        return (await response.json()) as FacebookProfile;
      },
    },
  };
}

/** Apple's discovery document as Apple's own `[customFetch]` patches it. */
const APPLE_FAKE_USERINFO = "https://appleid.apple.com/fake_endpoint";

/**
 * Apple's provider carries its OWN `[customFetch]`, which Auth.js prefers to
 * the one in the options: it patches a `userinfo_endpoint` into the discovery
 * document (Apple publishes none) and calls the global `fetch`. With a host
 * fetch, that wrapper is replaced by the same patch over the host's fetch.
 */
export function appleHostFetch(provider: OAuthConfig<AppleProfile>, hostFetch: typeof fetch | undefined): Provider {
  if (!hostFetch) return provider;
  const viaHost: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (!url.pathname.endsWith(".well-known/openid-configuration")) return hostFetch(input, init);
    const response = await hostFetch(input, init);
    const json = (await response.clone().json()) as Record<string, unknown>;
    return Response.json({ ...json, userinfo_endpoint: APPLE_FAKE_USERINFO });
  };
  return { ...provider, [customFetch]: viaHost };
}
