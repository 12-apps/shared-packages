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
) => Promise<{
  readonly ok: boolean;
  /** The HTTP status. Only a 404 is read, as "the provider has no record"; without it a miss is a failure. */
  readonly status?: number;
  json(): Promise<unknown>;
}>;

/** How long a provider gets before the lookup gives up. */
const TIMEOUT_MS = 4_000;

/** The provider did not answer the question. Never a cached answer, never a caller's error. */
export class ProviderFailure extends Error {}

/**
 * GET a JSON document, telling "no record" apart from a provider that failed.
 *
 * @param url - Fully-formed provider URL (callers encode their own path parts).
 * @param userAgent - Who is asking, as the providers' docs ask.
 * @returns The parsed body, or `null` when the provider answers 404.
 * @throws {ProviderFailure} On any other non-2xx, a timeout, a network error, or a body that is empty or not JSON.
 */
export async function fetchRecord<T>(send: LookupFetch, url: string, userAgent: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await send(url, {
      headers: { Accept: "application/json", "User-Agent": userAgent },
      signal: controller.signal,
    });
    // `status` is read only on a refusal: an ok answer is read as it always was.
    if (!response.ok) {
      if (response.status === 404) return null;
      throw new Error(`The provider answered ${response.status ?? "with a refusal"}`);
    }
    const body = (await response.json()) as T | null | undefined;
    // `null` is the 404 above: a 200 that says nothing is a failure.
    if (body === null || body === undefined) throw new Error("The provider answered with an empty body");
    return body;
  } catch (cause) {
    throw new ProviderFailure("The provider failed", { cause });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * {@link fetchRecord} for a caller to whom a failure and a miss are the same.
 *
 * @returns The parsed body, or `null` on non-2xx / timeout / network / parse error.
 */
export async function fetchJson<T>(send: LookupFetch, url: string, userAgent: string): Promise<T | null> {
  return fetchRecord<T>(send, url, userAgent).catch(() => null);
}

/** Trim to a non-empty string, or `null`: providers return `""` liberally. */
export function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}
