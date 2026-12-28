/**
 * Forward geocoding of a Brazilian address: a typed address in, latitude and
 * longitude out.
 *
 * Provider: OpenStreetMap Nominatim, keyless. A CEP alone has no coordinates
 * (it names a postal range, not a point); the full street address does, which
 * is why the composed address is geocoded rather than the CEP.
 *
 * The host hands in the `fetch` and the User-Agent: Nominatim's usage policy
 * asks a caller that is not a browser to say who it is, and refuses one that
 * does not. There is deliberately no cache: the contract is "ask the provider
 * and answer", so a host that repeats itself memoizes its own calls.
 */

/** The address columns as typed in the form (any may be blank). */
export interface AddressParts {
  addressLine: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
}

/**
 * How close a point is to the door.
 *
 * `house` — the provider matched the building or the número itself.
 * `street` — it matched only the street, and its point is one somewhere ALONG
 * it (usually mid-segment): OpenStreetMap carries house numbers for few
 * Brazilian streets, so this is the common answer. A point like that is fine
 * for ordering stops by distance and wrong for sending a rider to the door.
 */
export type PointPrecision = "house" | "street";

/** A resolved point, in decimal degrees. */
export interface Coordinates {
  latitude: number;
  longitude: number;
  /** Absent only where a caller builds a point by hand (tests); read as `street`. */
  precision?: PointPrecision;
}

/** One Nominatim `jsonv2` row, as far as this module reads it. */
interface NominatimRow {
  lat?: string;
  lon?: string;
  addresstype?: string;
  type?: string;
  address?: { house_number?: string };
}

/** What Nominatim calls a match on the door rather than the street. */
const HOUSE_TYPES = new Set(["house", "building", "residential_building", "apartments", "detached"]);

const NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search";
/** The default deadline — what a form somebody is watching can afford to wait. */
const TIMEOUT_MS = 8_000;

/** The network as the geocoder uses it: the platform's `fetch`, or a host's wrapper around it. */
type GeocoderFetch = (
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<{ readonly ok: boolean; json(): Promise<unknown> }>;

/** What the host decides. */
interface GeocoderConfig {
  fetch: GeocoderFetch;
  /** Who is asking, as Nominatim's usage policy requires: a name and a contact URL. */
  userAgent: string;
}

/** Answers `null` for every miss: too little address, no match, a refusal, a failure or the deadline. */
type Geocoder = (parts: AddressParts, options?: { timeoutMs?: number }) => Promise<Coordinates | null>;

/**
 * Enough signal to geocode: a street line AND a city. Without both, Nominatim
 * would resolve to a city/region centroid (or nothing), which is worse than
 * leaving the coordinates for the owner's one-tap "usar minha localização".
 */
export function hasEnoughToGeocode(parts: AddressParts): boolean {
  return Boolean(parts.addressLine?.trim() && parts.city?.trim());
}

/** Compose the parts into one free-text query (forgiving of messy input). */
export function composeQuery(parts: AddressParts): string {
  const cityUf = [parts.city, parts.state]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join(" - ");
  return [parts.addressLine?.trim(), cityUf, parts.postalCode?.trim(), "Brasil"]
    .filter(Boolean)
    .join(", ");
}

/** `house` when the row matched the building or carries the número; `street` otherwise. */
export function precisionOf(row: NominatimRow): PointPrecision {
  if (row.address?.house_number?.trim()) return "house";
  return HOUSE_TYPES.has(row.addresstype ?? "") || HOUSE_TYPES.has(row.type ?? "") ? "house" : "street";
}

/** Parse Nominatim's string lat/lon into a validated {@link Coordinates}. */
function toCoordinates(row: NominatimRow | undefined): Coordinates | null {
  if (!row?.lat || !row?.lon) return null;
  const latitude = Number(row.lat);
  const longitude = Number(row.lon);
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90) return null;
  if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  return { latitude, longitude, precision: precisionOf(row) };
}

/**
 * A geocoder over the host's `fetch`. It never throws: a miss is ordinary, and
 * every caller has a way to go on without a point.
 *
 * `timeoutMs` is the caller's: a request somebody is blocked on passes
 * something shorter than the default {@link TIMEOUT_MS}.
 */
export function createGeocoder({ fetch: send, userAgent }: GeocoderConfig): Geocoder {
  return async (parts, { timeoutMs = TIMEOUT_MS } = {}) => {
    if (!hasEnoughToGeocode(parts)) return null;

    const params = new URLSearchParams({
      q: composeQuery(parts),
      format: "jsonv2",
      limit: "1",
      countrycodes: "br",
      // The address breakdown, for `house_number`: how {@link precisionOf}
      // tells a door from a street.
      addressdetails: "1",
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await send(`${NOMINATIM_SEARCH_URL}?${params.toString()}`, {
        headers: { "Accept-Language": "pt-BR", "User-Agent": userAgent },
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const rows = (await res.json()) as NominatimRow[];
      return toCoordinates(rows[0]);
    } catch {
      // Network error / timeout / malformed body: a miss, like any other.
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
}
