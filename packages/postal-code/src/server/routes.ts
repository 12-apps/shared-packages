/**
 * The `http` capability's route descriptors: a lookup by postal code and a
 * search by street. "Descriptors answer, files guard": the host mounts them
 * behind its own session and permission guards and delegates; the package
 * names no store and no host.
 *
 * The wire shape, both routes:
 * - 200 `{ data: LookupResult }` / `{ data: StreetSearchResult }`, a failure
 *   included (`{ status: "failed", reason }`): a provider outage is an answer,
 *   not a server error. `limited` (a provider's or the host's budget refusal)
 *   is never folded into another reason.
 * - 422 `{ error, problems }` for params or a query outside the schema,
 *   before the handler asks anything. A malformed postal code is NOT a 422: it
 *   answers 200 `{ status: "notFound" }` with no provider call.
 *
 * The host's `allowed(request)` hook is its budget: it is asked only when an
 * answer would call a provider (a held answer, a malformed code, a search
 * that cannot be asked spend nothing), and its refusal answers
 * `{ status: "failed", reason: "limited" }`.
 */

import { z } from 'zod';

import type { PostalCodeLookup } from '../core/engine';
import type { PostalCodeStreetSearch } from '../core/street-search';
import type { LookupResult, StreetSearchResult } from '../core/types';

/** The request the routes read: structurally the host adapter's parsed request. */
export interface PostalCodeRequest<TActor = unknown> {
  readonly actor: TActor;
  readonly params: Record<string, string | undefined>;
  readonly query: Record<string, string | undefined>;
}

/** What a route answers. */
export interface PostalCodeResponse {
  readonly status: number;
  readonly body: unknown;
}

/** One route descriptor, structurally the wiring contract's route. */
export interface PostalCodeRoute<TActor = unknown> {
  readonly method: 'GET';
  /** Relative to the host's mount, in `:param` form. */
  readonly path: string;
  handle(request: PostalCodeRequest<TActor>): Promise<PostalCodeResponse>;
}

/** A town to search when none is typed. */
export interface FallbackTown {
  readonly city: string;
  readonly state: string;
}

/** The host's two hooks the routes call. */
export interface PostalCodeRouteHooks<TActor = unknown> {
  /**
   * Whether this request may call a provider (the host's budget). Asked only
   * when the answer is not free; `false` answers `failed` / `limited`.
   */
  allowed(request: PostalCodeRequest<TActor>): boolean | Promise<boolean>;
  /**
   * The town searched when the query does not type both `city` and `state`
   * (a store's own town, say), or `null` for none: a search with no town
   * answers no candidates and asks nothing.
   */
  fallbackTown(request: PostalCodeRequest<TActor>): FallbackTown | null | Promise<FallbackTown | null>;
}

/** The lookup route's path params. */
export const postalCodeLookupParams = z.strictObject({ postalCode: z.string().min(1) });

/**
 * The search route's query: a street of 3 to 160 characters, an optional
 * city of 3 to 80 and an optional state (trimmed, upper-cased, and one the
 * country's `isState` rule knows); no other key.
 */
export function streetSearchQueryFor(isState: (value: string) => boolean) {
  return z.strictObject({
    street: z.string().trim().min(3).max(160),
    city: z.string().trim().min(3).max(80).optional(),
    state: z
      .string()
      .trim()
      .transform((value) => value.toUpperCase())
      .refine(isState, 'not a state of this country')
      .optional(),
  });
}

/** The search route's query schema. */
export type StreetSearchQuerySchema = ReturnType<typeof streetSearchQueryFor>;

interface InputProblem {
  readonly path: string;
  readonly message: string;
}

/** Every problem of a refused parse; an unknown key is one problem per key, at its own path. */
function problemsOf(error: z.ZodError): InputProblem[] {
  return error.issues.flatMap((issue) => {
    const base = issue.path.map(String);
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({ path: [...base, key].join('.'), message: 'Unrecognized key' }));
    }
    return [{ path: base.join('.'), message: issue.message }];
  });
}

/** The 422 a refused input answers: the first problem as the sentence, all of them as the list. */
function invalid(error: z.ZodError, part: 'params' | 'query'): PostalCodeResponse {
  const problems = problemsOf(error);
  const first = problems[0];
  return {
    status: 422,
    body: { error: first ? `${first.path || part}: ${first.message}` : `invalid ${part}`, problems },
  };
}

const ok = (data: LookupResult | StreetSearchResult): PostalCodeResponse => ({ status: 200, body: { data } });

interface PostalCodeRouteParts<TActor> {
  readonly lookup: PostalCodeLookup;
  readonly search: PostalCodeStreetSearch;
  readonly query: StreetSearchQuerySchema;
  readonly hooks: PostalCodeRouteHooks<TActor>;
}

/**
 * The town a search asks: the typed one when both city and state are typed,
 * else the host's fallback. A blank town (a store with none, trimmed to "")
 * is no town, so the wire says null, never "".
 */
async function townToSearch(
  city: string | undefined,
  state: string | undefined,
  fallback: () => FallbackTown | null | Promise<FallbackTown | null>,
): Promise<FallbackTown | null> {
  if (city && state) return { city, state };
  const town = await fallback();
  if (town === null || town.city.trim() === '' || town.state.trim() === '') return null;
  return town;
}

/**
 * The two descriptors. The search's path is literal and the lookup's ends in
 * a parameter under another segment, so no router can take one for the other.
 */
export function createPostalCodeRoutes<TActor>(parts: PostalCodeRouteParts<TActor>): PostalCodeRoute<TActor>[] {
  const { lookup, search, hooks } = parts;
  return [
    {
      method: 'GET',
      path: '/postal-code/:postalCode',
      async handle(request) {
        const parsed = postalCodeLookupParams.safeParse({ postalCode: request.params.postalCode });
        if (!parsed.success) return invalid(parsed.error, 'params');
        const { postalCode } = parsed.data;
        if (!(await lookup.isFree(postalCode)) && !(await hooks.allowed(request))) {
          return ok({ status: 'failed', reason: 'limited' });
        }
        return ok(await lookup.lookup(postalCode));
      },
    },
    {
      method: 'GET',
      path: '/postal-code-search',
      async handle(request) {
        const parsed = parts.query.safeParse(request.query);
        if (!parsed.success) return invalid(parsed.error, 'query');
        const { street, city, state } = parsed.data;
        const town = await townToSearch(city, state, () => hooks.fallbackTown(request));
        if (town === null) return ok({ status: 'found', candidates: [], city: null, state: null });
        const asked = { street, city: town.city, state: town.state };
        if (!(await search.isFree(asked)) && !(await hooks.allowed(request))) {
          return ok({ status: 'failed', reason: 'limited', city: town.city.trim(), state: town.state.trim().toUpperCase() });
        }
        return ok(await search.search(asked));
      },
    },
  ];
}
