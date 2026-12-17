/**
 * The package's vocabulary: the address a lookup resolves, the typed answer,
 * the provider interface and the transport port every provider calls through.
 */

/** A resolved address, normalized across providers. `null` = the provider had no value. */
export interface PostalAddress {
  /** The postal code that was resolved, as the country's bare normal form. */
  readonly postalCode: string;
  /** Street name, without the number. */
  readonly street: string | null;
  /** Neighborhood (district). */
  readonly neighborhood: string | null;
  /** City or municipality. */
  readonly city: string | null;
  /** State or region code, validated by the country's rule. */
  readonly state: string | null;
}

/**
 * Why a lookup could not be answered:
 * - `timeout` — the provider did not answer within the attempt's time;
 * - `http` — it answered with a non-2xx status (other than 404 and 429) or a body that is not JSON;
 * - `network` — the request never got an answer (DNS, reset, refused);
 * - `limited` — the provider refused for rate (429), or a host budget refused the call.
 */
export type FailureReason = 'timeout' | 'http' | 'network' | 'limited';

/** The engine's answer, and each provider's answer, in one shape. */
export type LookupResult =
  | { readonly status: 'found'; readonly address: PostalAddress }
  | { readonly status: 'notFound' }
  | { readonly status: 'failed'; readonly reason: FailureReason };

/** What a provider hands back for one code: the same three outcomes. */
export type ProviderOutcome = LookupResult;

/** The minimum of a `fetch` Response the engine reads. */
export interface FetchResponse {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
}

/**
 * The transport port: `fetch`-shaped, so the platform `fetch`, a recorded
 * fetch or an integration client's fetch all fit. The host supplies it.
 */
export type FetchPort = (
  url: string,
  init: { readonly headers: Record<string, string>; readonly signal: AbortSignal },
) => Promise<FetchResponse>;

/** One provider call's raw answer, already sorted into the outcome rules' terms. */
export type JsonAnswer =
  | { readonly kind: 'json'; readonly body: unknown }
  | { readonly kind: 'notFound' }
  | { readonly kind: 'failed'; readonly reason: FailureReason };

/** The engine's GET-JSON helper, bound to the host's fetch and user agent. */
export type GetJson = (url: string) => Promise<JsonAnswer>;

/**
 * A postal-code provider. It reads one code (already validated and in the
 * country's normal form) through the engine's transport, and never throws.
 */
export interface PostalCodeProvider {
  /** A stable name, for logs and tests. */
  readonly name: string;
  lookup(postalCode: string, http: GetJson): Promise<ProviderOutcome>;
}

/** The address fields a country's lookup fills, in form order. */
export type AddressField = 'street' | 'neighborhood' | 'city' | 'state';

/** One country's entry in the registry. */
export interface PostalCountry {
  /** ISO 3166-1 alpha-2 code. */
  readonly code: string;
  /** The bare normal form of a typed code (what providers and the cache key read). */
  normalize(raw: string): string;
  /** True when the typed code has the country's complete shape. */
  isValid(raw: string): boolean;
  /** The display mask of a typed code, safe on every keystroke. */
  mask(raw: string): string;
  /** The address fields a lookup fills, in form order. */
  readonly fields: readonly AddressField[];
  /** The providers, in fallback order. */
  readonly providers: readonly PostalCodeProvider[];
}
