import type { MarketplaceHttpResponse, OutboundResult } from "./adapter";

/**
 * The 4xx statuses that are NOT a refusal: a request timeout (408), "too
 * early" (425) and a rate limit (429) say "ask again later" by HTTP's own
 * semantics, and a marketplace rate-limits its merchant API.
 */
const TRANSIENT_CLIENT_STATUSES = new Set([408, 425, 429]);

/**
 * Read one HTTP answer the way the engine acts on it. Shared by every adapter
 * whose API speaks plain status codes, so the rule is one rule rather than one
 * per marketplace: 2xx accepted; a 4xx other than 408/425/429 refused and
 * final; everything else (408, 425, 429, 5xx, anything unexpected) retried.
 */
export function outboundResultOf(response: MarketplaceHttpResponse): OutboundResult {
  if (response.status >= 200 && response.status < 300) return { kind: "accepted" };
  const message = response.body.slice(0, 300);
  const refusal = response.status >= 400 && response.status < 500 && !TRANSIENT_CLIENT_STATUSES.has(response.status);
  if (refusal) return { kind: "refused", status: response.status, message };
  return { kind: "retry", reason: `status ${response.status}: ${message}` };
}

/**
 * {@link outboundResultOf} for a token grant: a final 4xx there says our
 * credentials were not accepted, never a judgement of any order, so it is an
 * `own` refusal.
 */
export function tokenGrantResultOf(response: MarketplaceHttpResponse): OutboundResult {
  const result = outboundResultOf(response);
  return result.kind === "refused" ? { ...result, own: true } : result;
}

/** A call that never got an answer is a retry, with the reason a log can read. */
export async function answered(call: () => Promise<OutboundResult>): Promise<OutboundResult> {
  try {
    return await call();
  } catch (error) {
    return { kind: "retry", reason: error instanceof Error ? error.message : String(error) };
  }
}
