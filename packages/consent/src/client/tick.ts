import type { ConsentTransport } from "./transport";

/**
 * `@12-apps/consent/tick`: the tick's two light halves, the checkout's on the
 * order request and the sign-up press's. Apart from the boxes on purpose: a
 * checkout or sign-up page is on its host's preloaded path, and the boxes load
 * after it, on demand.
 */

export type { ConsentTransport } from "./transport";

/** An order request carrying the checkout's marketing tick (THIS form's). */
export type WithMarketingConsent<T> = T & { marketingConsent?: boolean };

/** The order request with THIS checkout's tick on it. */
export function withMarketingConsent<T extends object>(input: T, ticked: boolean): WithMarketingConsent<T> {
  return { ...input, marketingConsent: ticked };
}

/**
 * The sign-up press's box state, sent before the OAuth or e-mail round trip.
 * The server keeps a ticked box in a signed, httpOnly, ten-minute cookie that
 * only the account this press creates takes; an unticked press (or one with no
 * box, `tenantSlug` "") clears it, so a tick left on a shared device never
 * reaches the next person. Nothing waits in this browser's storage.
 */
export async function sendSignupTick({ request, basePath }: ConsentTransport, tenantSlug: string, ticked: boolean): Promise<void> {
  try {
    await request(`${basePath}/marketing-consents/signup`, {
      method: "PUT",
      body: { ...(tenantSlug ? { tenantSlug } : {}), ticked },
    });
  } catch {
    // Never in the way of a sign-up: a lost tick grants nothing (the safe side),
    // and a tick left earlier expires in its ten minutes.
  }
}
