/**
 * Product name to barcode (GTIN), for things somebody else manufactured: a shop
 * registering a can of soda picks it from a list instead of typing thirteen
 * digits.
 *
 * Source: Open Food Facts. Free, keyless, open data (ODbL), and food and drink
 * only, so a shop selling anything else gets no candidates and types the number.
 *
 * Two endpoints, and they are not interchangeable:
 *
 * - `search.openfoodfacts.org`, the supported search service, for name to
 *   candidates. The legacy `cgi/search.pl` and the v2 `/search` on the main
 *   host answered 503 when this was written.
 * - `world.openfoodfacts.org/api/v2/product/{code}`, one product by code, to
 *   confirm a code that was typed or scanned.
 *
 * Brazil first, by a filter: the database is global, and an unfiltered search
 * answers with products of other countries, which carry DIFFERENT barcodes.
 *
 * Best-effort: a lookup never throws for a network problem, a timeout, a rate
 * limit or a malformed body. The answer is empty and the field stays typeable.
 */

import { withMemoryCache } from "@12-apps/shared-helpers/cache";

import { cleanText, fetchJson, type LookupFetch } from "./fetch-json";

/** How many candidates are worth showing. More is a scroll, not a choice. */
const MAX_CANDIDATES = 8;

/**
 * Open Food Facts' own cache window.
 *
 * A barcode is about as static as data gets — the whole premise of this feature
 * is that Coca-Cola's code has not moved in decades — so an hour is short
 * rather than long. It exists to spare the free service a burst while somebody
 * types, not to hold a value that might go stale.
 */
const CACHE_TTL_MS = 60 * 60 * 1000;

/** A candidate to pick. `name` is what a person recognises; `barcode` is the point. */
export interface GtinCandidate {
  /** A validated GTIN — never a raw `code` off the wire. */
  barcode: string;
  name: string;
  brand: string | null;
  /** "350 ml", "2l" — what tells two otherwise identical rows apart. */
  quantity: string | null;
}

/** `search.openfoodfacts.org` hit, as much of it as this file reads. */
interface SearchHit {
  code?: unknown;
  product_name?: unknown;
  brands?: unknown;
  quantity?: unknown;
}

interface SearchResponse {
  hits?: unknown;
}

/** `world.openfoodfacts.org/api/v2/product/{code}` payload, likewise. */
interface ProductResponse {
  status?: unknown;
  product?: SearchHit;
}

/**
 * `brands` arrives as a string on one endpoint and an array on the other.
 *
 * Not worth two interfaces: the field is decoration on a picker row, and the
 * only thing that must never vary is {@link GtinCandidate.barcode}.
 *
 * The search service sends taxonomy tags (`xx:nestle`), so the language in
 * front of one is dropped: a person would read it on the row.
 */
function readBrand(value: unknown): string | null {
  const brand = cleanText(Array.isArray(value) ? value[0] : value);
  return cleanText(brand?.replace(/^[a-z]{2,3}:/, ''));
}

/** A code as typed or received, as its valid GTIN, or `null`. */
type ReadGtin = (raw: string) => string | null;

/** What the host decides. */
interface GtinLookupConfig {
  /** The network for the name search and for the one-code read, apart so that a host can tell the two calls apart. */
  searchFetch: LookupFetch;
  productFetch: LookupFetch;
  /** Who is asking, as the provider's docs ask: a name and a contact URL. */
  userAgent: string;
  readGtin: ReadGtin;
}

interface GtinLookup {
  /** Candidates for a typed product name. Empty for no match AND for a provider that is down. */
  searchGtinByName(term: string): Promise<GtinCandidate[]>;
  /** What the database says a barcode is, or `null`. A second opinion, never authoritative. */
  describeGtin(rawCode: string): Promise<GtinCandidate | null>;
}

/**
 * One wire object → a candidate, or `null` for anything unusable.
 *
 * **The GTIN is re-validated here, not trusted.** Open Food Facts is
 * crowd-sourced, and it holds codes that are short, padded, or simply wrong.
 * Storing one would produce a product that can never be scanned and nobody
 * able to see why — so a hit whose code is not a real GTIN is dropped
 * rather than shown. The host's `readGtin` is the one its scanner and forms use,
 * which is what makes "it appeared in the list" mean "it will match".
 *
 * A nameless hit is dropped too: the whole interaction is picking the right one
 * by sight, and a row reading "—" cannot be picked correctly.
 */
function toCandidate(hit: SearchHit, readGtin: ReadGtin): GtinCandidate | null {
  const name = cleanText(hit.product_name);
  if (name === null) return null;
  const raw = typeof hit.code === 'string' ? hit.code : null;
  const barcode = raw === null ? null : readGtin(raw);
  if (barcode === null) return null;
  return { barcode, name, brand: readBrand(hit.brands), quantity: cleanText(hit.quantity) };
}

/** The fields worth asking for. Anything else is bytes nobody reads. */
const FIELDS = 'code,product_name,brands,quantity';

/**
 * The words of a typed name, without what the provider reads as query syntax.
 *
 * The service parses `q` as a Lucene expression (asked live): a `:`
 * names a field, a bracket or a quote has to close, a leading `-` excludes and
 * a lone `*` is refused, each a 400 or a wrong list. So a word starts with a
 * letter or a digit and keeps inside it only what a product name writes.
 * Lower case is what leaves AND, OR and NOT as words rather than operators.
 */
function searchableWords(term: string): string {
  const words = term.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}%.,'-]*[\p{L}\p{M}\p{N}%])?/gu);
  return words?.join(' ') ?? '';
}

/**
 * Candidates for a typed product name, sold in Brazil.
 *
 * The country filter rides in the query string rather than as its own
 * parameter because that is the shape the service takes. URL encoding does not
 * protect it: the service parses the decoded text, so `words` has to come from
 * {@link searchableWords}.
 */
async function searchOnce({ searchFetch, userAgent, readGtin }: GtinLookupConfig, words: string): Promise<GtinCandidate[]> {
  const query = new URLSearchParams({
    q: `${words} countries:"en:brazil"`,
    page_size: String(MAX_CANDIDATES),
    fields: FIELDS,
  });
  const body = await fetchJson<SearchResponse>(searchFetch, `https://search.openfoodfacts.org/search?${query.toString()}`, userAgent);
  if (!body || !Array.isArray(body.hits)) return [];
  return body.hits
    .map((hit) => toCandidate((hit ?? {}) as SearchHit, readGtin))
    .filter((candidate): candidate is GtinCandidate => candidate !== null);
}

/** One product by its code. */
async function describeOnce({ productFetch, userAgent, readGtin }: GtinLookupConfig, barcode: string): Promise<GtinCandidate | null> {
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${FIELDS}`;
  const body = await fetchJson<ProductResponse>(productFetch, url, userAgent);
  if (!body || body.status !== 1 || !body.product) return null;
  return toCandidate(body.product, readGtin);
}

/** A lookup over the host's ports, with its own caches: build it once per process. */
export function createGtinLookup(config: GtinLookupConfig): GtinLookup {
  // Misses are cached too, on purpose: a name the database has never heard of,
  // or an outage, is typed again a keystroke later, and every one of those is a
  // request to a free service. A code it does not hold is the commonest answer
  // for a shop that sells anything but groceries.
  const cachedSearch = withMemoryCache<[string], string, GtinCandidate[]>({
    getKey: (words) => words,
    fetcher: (words) => searchOnce(config, words),
    ttlMs: CACHE_TTL_MS,
    shouldCacheEmpty: true,
  });
  const cachedDescribe = withMemoryCache<[string], string, GtinCandidate | null>({
    getKey: (barcode) => barcode,
    fetcher: (barcode) => describeOnce(config, barcode),
    ttlMs: CACHE_TTL_MS,
    shouldCacheEmpty: true,
  });
  return {
    async searchGtinByName(term) {
      const words = searchableWords(term);
      if (words.length < 2) return [];
      return (await cachedSearch(words)) ?? [];
    },
    async describeGtin(rawCode) {
      const barcode = config.readGtin(rawCode);
      if (barcode === null) return null;
      return (await cachedDescribe(barcode)) ?? null;
    },
  };
}
