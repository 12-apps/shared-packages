/**
 * The transport of the public-registry lookups.
 *
 * The providers are free, keyless public services with no SLA, so a lookup
 * never throws for a network problem, a timeout, a rate limit or a malformed
 * body: it is `null`, and the caller falls back to manual typing.
 */

/** The network as a lookup uses it: the platform's `fetch`, or a host's wrapper around it. */
export type LookupFetch = (
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<{ readonly ok: boolean; json(): Promise<unknown> }>;

/** How long a provider gets before the lookup gives up. */
const TIMEOUT_MS = 4_000;

/**
 * GET a JSON document, or `null` for any failure at all.
 *
 * @param url - Fully-formed provider URL (callers encode their own path parts).
 * @param userAgent - Who is asking, as the providers' docs ask.
 * @returns The parsed body, or `null` on non-2xx / timeout / network / parse error.
 */
export async function fetchJson<T>(send: LookupFetch, url: string, userAgent: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await send(url, {
      headers: { Accept: "application/json", "User-Agent": userAgent },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Trim to a non-empty string, or `null`: providers return `""` liberally. */
export function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}
