/**
 * The query string, read and written the same way on both renderers.
 *
 * React Native ships its own `URLSearchParams`, but its string parser splits a
 * pair on every `=` (so `a=b=c` loses `=c`) and reads a bare key as
 * `undefined`. The query is therefore parsed and formatted here, and the
 * global is only built from pairs (`new URLSearchParams([[k, v]])`). React
 * Native agrees with the web on pairs, and has `forEach`, `get` and `set`,
 * only from 0.80: 0.79's class takes a record only and throws "not
 * implemented" from its readers, so `useSearchParams` needs React Native 0.80+
 * (NATIVE-NOTES.md).
 */

/** What a search can be set from: a query string, params, a record (an array value repeats the key) or pairs. */
export type SearchParamsInit =
  | string
  | URLSearchParams
  | Readonly<Record<string, string | readonly string[]>>
  | ReadonlyArray<readonly [string, string]>;

type Pair = [string, string];

function decode(part: string): string {
  const spaced = part.replace(/\+/g, ' ');
  try {
    return decodeURIComponent(spaced);
  } catch {
    return spaced;
  }
}

/** `?a=1&b=x%20y` → `[['a', '1'], ['b', 'x y']]`. A pair splits on its first `=`; a bare key reads as `''`. */
export function parseSearch(search: string): Pair[] {
  const pairs: Pair[] = [];
  for (const chunk of search.replace(/^\?/, '').split('&')) {
    if (chunk === '') continue;
    const at = chunk.indexOf('=');
    pairs.push(at < 0 ? [decode(chunk), ''] : [decode(chunk.slice(0, at)), decode(chunk.slice(at + 1))]);
  }
  return pairs;
}

function recordPairs(record: Readonly<Record<string, string | readonly string[]>>): Pair[] {
  return Object.entries(record).flatMap(([key, value]): Pair[] =>
    typeof value === 'string' ? [[key, value]] : value.map((one): Pair => [key, one]),
  );
}

/** Every pair an init holds, in order. */
export function searchPairs(init: SearchParamsInit): Pair[] {
  if (typeof init === 'string') return parseSearch(init);
  if (init instanceof URLSearchParams) {
    const pairs: Pair[] = [];
    init.forEach((value, key) => pairs.push([key, value]));
    return pairs;
  }
  if (Array.isArray(init)) return init.map(([key, value]): Pair => [key, value]);
  return recordPairs(init as Readonly<Record<string, string | readonly string[]>>);
}

/** `[['a', '1'], ['b', 'x y']]` → `?a=1&b=x%20y`; no pairs → `''`. */
export function formatSearch(pairs: readonly (readonly [string, string])[]): string {
  if (pairs.length === 0) return '';
  return `?${pairs.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&')}`;
}

/** The params a search holds, as the platform's `URLSearchParams`. */
export function toSearchParams(search: string): URLSearchParams {
  return new URLSearchParams(parseSearch(search));
}
