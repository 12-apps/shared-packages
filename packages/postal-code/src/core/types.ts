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

/** A street in a town: what a street search asks. */
export interface StreetSearch {
  /** The street as typed, kind and all ("Rua Dom Pedro II"). */
  readonly street: string;
  /** The town. */
  readonly city: string;
  /** The state or region code. */
  readonly state: string;
}

/** One postal code of a street, as a picker lists it. `null` = the provider had no value. */
export interface PostalCodeCandidate {
  /** The country's bare normal form. */
  readonly postalCode: string;
  readonly street: string | null;
  /** The stretch of the street the code covers when it has several ("de 1 a 610 - lado par"), or `null`. */
  readonly stretch: string | null;
  readonly neighborhood: string | null;
  readonly city: string | null;
  readonly state: string | null;
}

/**
 * The street search's answer. `city` and `state` name the town that was
 * searched (`null` only when there was no town to search). An empty list is
 * `found` with no candidates; a provider that could not answer is `failed`,
 * never an empty list, and `limited` (a provider's or the host's budget
 * refusal) stays its own reason.
 */
export type StreetSearchResult =
  | {
      readonly status: 'found';
      readonly candidates: readonly PostalCodeCandidate[];
      readonly city: string | null;
      readonly state: string | null;
    }
  | {
      readonly status: 'failed';
      readonly reason: FailureReason;
      readonly city: string | null;
      readonly state: string | null;
    };

/** What a street-search provider hands back for one search. */
export type StreetSearchOutcome =
  | { readonly status: 'found'; readonly candidates: readonly PostalCodeCandidate[] }
  | { readonly status: 'failed'; readonly reason: FailureReason };

/**
 * A street-search provider: a street in a town to the postal codes it has.
 * Like a lookup provider it calls through the engine's transport and never
 * throws; it also owns how its country reads a street (the query, the cache
 * key, the ranking), because that reading is language-bound.
 */
export interface StreetSearchProvider {
  /** A stable name, for logs and tests. */
  readonly name: string;
  /** Whether a typed state (trimmed, upper-cased) is one of the country's. */
  isState(value: string): boolean;
  /**
   * The search as the provider is asked it (the street's query form, the
   * town trimmed, the state upper-cased), or `null` when the provider cannot
   * be asked it at all (a part too short, an unknown state).
   */
  prepare(search: StreetSearch): StreetSearch | null;
  /** The cache key of a prepared search: two spellings of one search share it. */
  keyOf(prepared: StreetSearch): string;
  /** Ask the provider. Each code once, in the provider's own order. */
  search(prepared: StreetSearch, http: GetJson): Promise<StreetSearchOutcome>;
  /** The candidates with the typed street's own first; stable within each half. */
  rank(candidates: readonly PostalCodeCandidate[], typedStreet: string): PostalCodeCandidate[];
}

/**
 * A country's format: what a field needs to mask, validate and read a typed
 * code, without the providers (so a browser bundle carries no lookup code).
 */
export interface PostalFormat {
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
}

/** One country's entry in the registry: its format, and its providers. */
export interface PostalCountry extends PostalFormat {
  /** The providers, in fallback order. */
  readonly providers: readonly PostalCodeProvider[];
  /** The street search, when the country has one; without it a search answers no candidates and asks nothing. */
  readonly streetSearch?: StreetSearchProvider;
}
