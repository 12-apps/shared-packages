# @12-apps/postal-code

Postal-code lookup: a typed code in, an address out, through free public
providers that are asked in order. The answer tells three things apart: the
address was **found**, the code **does not exist**, or the lookup **failed**
(the providers were down, slow or refusing). A failure is never remembered as
"this code does not exist".

It also searches by street: a street, a city and a state in, up to ten
postal codes out, ranked by how well each street matches the typed one.

The server half is the engines, the country registry (Brazil),
`createApiPostalCode` and the two route descriptors (the `http` capability).
The web half is `createWebPostalCode`: a field that masks the code, asks the
host's lookup, fills the address by an ownership rule and moves the cursor to
the number.

## Entry points

| import | what it holds |
|---|---|
| `@12-apps/postal-code` | types, the country registry, the BR providers, the memory cache, the engine and transport building blocks. No I/O. |
| `@12-apps/postal-code/server` | `createApiPostalCode`: the lookup, the street search and their route descriptors, bound to the host's fetch, user agent and hooks. |
| `@12-apps/postal-code/manifest` | the shared wiring manifest (declares `server: ['http']` and `web: ['surface']`). |
| `@12-apps/postal-code/manifest/server` | `postalCodeServerManifest`, whose `http.create` is `createApiPostalCode`. |
| `@12-apps/postal-code/manifest/web` | the web manifest: `surface` is `createWebPostalCode`. |
| `@12-apps/postal-code/react` | `createWebPostalCode`, the fill rule (`postalCodeFill`, `postalCodeUndo`) and the field's types. |
| `@12-apps/postal-code/react/storefront` | one component, `PostalCodeField`, for a storefront (see below). |

## Use

```ts
import { createApiPostalCode } from '@12-apps/postal-code/server';

const postalCode = createApiPostalCode({
  fetch: recordedFetch,          // the host's fetch port (see below)
  userAgent: 'MyApp/1.0 (+https://example.com/contact)',
  country: 'BR',
  allowed: (request) => budget.take(request.actor),     // the host's budget
  fallbackTown: (request) => storeTown(request.actor),  // or null
});

const result = await postalCode.lookup('01310-100');
if (result.status === 'found') fill(result.address);
else if (result.status === 'notFound') say('This postal code does not exist.');
else say('The lookup is unavailable right now; type the address.');
```

### Config

| field | required | what it is |
|---|---|---|
| `fetch` | yes | The transport port, `fetch`-shaped: `(url, { headers, signal }) => Promise<{ ok, status, json() }>`. The package never calls the platform `fetch`: the host hands the fetch its integration log records, so every provider call is logged by the host. |
| `userAgent` | yes | Sent as is on every provider call. There is no default: the package has no name of its own to give a provider. An empty value throws at construction. |
| `country` | yes | A registry country code (`'BR'`). An unknown code throws at construction. |
| `allowed` | yes | `(request) => boolean \| Promise<boolean>`: whether a route request may call a provider (the host's budget). Asked only when the answer is not free; `false` answers `failed` / `limited`. Missing throws at construction. |
| `fallbackTown` | yes | `(request) => { city, state } \| null` (sync or async): the town a street search uses when the query does not type both city and state (the host's store town, say). `null`, or a town with a blank city or state, answers `found` with no candidates and a null `city` and `state`. Missing throws at construction. |
| `cache` | no | A `PostalCodeCache` (`get(key)` / `set(key, answer)`, each sync or async). Default: an in-memory cache per instance, 24 hours per entry, at most 5,000 entries. |
| `searchCache` | no | A `StreetSearchCache` for the street search, same port. Default: in memory, same limits. |
| `providers` | no | Replaces the country's lookup providers, in fallback order. |

It returns `{ lookup, searchByStreet, isFree, searchQuery, routes }`:

- `lookup(raw)` resolves a masked or bare code to a `LookupResult`.
- `searchByStreet({ street, city, state })` resolves to a `StreetSearchResult`.
- `isFree(raw | search)` says whether the call would answer without asking any
  provider: the code is malformed, the search cannot be asked (a part under
  three letters, an unknown state), or the answer is held in the cache. A host
  that meters provider calls skips the meter for these.
- `searchQuery` is the zod schema of the search route's query.
- `routes` are the two descriptors below.

Each provider attempt has 4 seconds (`ATTEMPT_TIMEOUT_MS`); past it the
attempt is a `timeout` failure and the next provider is asked. The limit holds
even when the host's fetch ignores the abort signal: the attempt stops waiting
at 4 seconds, for the headers and for the body alike.

## Routes

`routes` holds two `GET` descriptors (`{ method, path, handle }`, the wiring
contract's route shape), mounted by the host behind its own guards:

| path | input | answers |
|---|---|---|
| `/postal-code/:postalCode` | the code, masked or bare | `{ data: LookupResult }` |
| `/postal-code-search` | query `street` (3-160), `city` (3-80), `state` (the country's rule), the last two optional | `{ data: StreetSearchResult }` |

- Every answer the lookup or the search gives is HTTP 200, a failure included:
  a provider outage is an answer, not a server error.
- Params or a query outside the schema (an unknown key included) answer 422
  `{ error, problems }` before anything is asked. A malformed postal code is
  not a 422: it answers 200 `notFound`.
- A search that does not type both city and state searches `fallbackTown`.
- When the answer would call a provider and `allowed` says no, the route
  answers 200 `{ status: 'failed', reason: 'limited' }`.

## The web field

```tsx
import { createWebPostalCode } from '@12-apps/postal-code/react';

const { PostalCodeField } = createWebPostalCode({
  country: 'BR',
  // The bare code (eight digits for Brazil) in, a LookupResult out: usually a
  // call to the host's own lookup route.
  lookup: (code) => fetch(`/api/postal-code/${code}`).then((r) => r.json()),
  words: {
    label: 'Postal code',
    placeholder: '00000-000',
    loading: 'Looking the address up',
    found: 'Address filled from the postal code',
    notFound: 'No address for this postal code',
    failed: 'Could not look it up now: type the address',
  },
  testIdPrefix: 'place',
});

<PostalCodeField
  address={draft}                          // { postalCode, street, neighborhood, city, state, number }
  onAddressChange={(patch, source) => setDraft((d) => ({ ...d, ...patch }))}
  size="sm"                                // optional: the form's Input size
/>;
```

### Web config

Every key but `focusNumber` is required, and `createWebPostalCode` throws
when one is missing or empty, so a host finds out when it builds the field.

| key | what it is |
|---|---|
| `country` | a registry country (`'BR'`): its mask, its complete-code rule and its normal form. |
| `lookup(code)` | resolves a complete code, given in the country's normal form, to a `LookupResult`. A throw, a rejection or a malformed answer is read as `failed`. |
| `words` | every word the field shows: `label`, `placeholder`, `loading`, `found`, `notFound`, `failed`. The package carries no copy. |
| `testIdPrefix` | the form's test-id prefix. The input is `<prefix>-postal-code`; the field finds the form's street (`<prefix>-street`) and number (`<prefix>-number`) by it. |
| `focusNumber` | optional: moves the cursor to the number. Default: focus `[data-testid="<prefix>-number"]` and scroll it to the middle of the screen. |

### Field props

`address`, `onAddressChange(patch, source)` (required); `size`, `disabled`,
`error` (the host's own message: the status line is silent while it shows),
`autoComplete` (default `postal-code`; `off` for somebody else's address),
`passwordManagers` (`ignore` marks the input for password managers to skip) and
`debounceMs` (default 500).

`source` says where a change came from: `typed` (a keystroke; the patch holds
`postalCode`, masked), `typed-lookup` (an answer for a code the person typed)
or `lookup` (any other answer, or an undo).

### Status

The status line is a polite live region (`<prefix>-postal-code-status`); its
line carries the test id `<prefix>-postal-code-<status>`.

| status | when | what the form gets |
|---|---|---|
| `idle` | the code is incomplete | nothing shown |
| `loading` | the lookup runs | `words.loading`, the input busy |
| `found` | an address came back | the fill below, `words.found` |
| `notFound` | no provider knows the code | the previous answer taken back, `words.notFound` |
| `failed` | no provider could be asked | the previous answer taken back, nothing filled, `words.failed`. It stays for that code; retyping the code returns to `idle` and asks again. |

An answer for a code the person has since changed never lands, and the same
code is not asked twice while it stays in the field.

### The fill rule

A field (street, neighborhood, city, state) is written when it is empty or
still holds what the last answer put there. A value the person typed is
replaced only when they typed the postal code: a new code is a new address. The
lookup run on mount for a saved address, and one for an address the host swaps
in, never touch what was typed. A field the answer has no value for is cleared
if the previous answer had filled it, and kept if the person typed it. The
number and the complement are never written. The rule is exported as
`postalCodeFill` and `postalCodeUndo` for a host that draws its own field.

A field the person edited after the lookup was sent is never overwritten by
its answer (`postalCodeFill`'s `keep` option), even when they typed the code.

After an answer writes the street while the number is empty, the cursor moves
to the number a frame later, unless the person has moved to another field (the
postal code and the street do not count as moving on) or edited any address
field while the lookup was on its way.

### Storefront

```tsx
import { PostalCodeField } from '@12-apps/postal-code/react/storefront';

<PostalCodeField country="BR" lookup={lookup} words={words} testIdPrefix="checkout"
  address={address} onAddressChange={change} />;
```

The same field, with the config as props and the fill and status built in. The
entry loads the field's own modules, `react`, `@12-apps/forms-core` and two
`@12-apps/ui` form entries; never `createWebPostalCode`, `@12-apps/wiring` or a
provider (a test walks its import graph).

## The result

```ts
type LookupResult =
  | { status: 'found'; address: PostalAddress }
  | { status: 'notFound' }
  | { status: 'failed'; reason: 'timeout' | 'http' | 'network' | 'limited' };

interface PostalAddress {
  postalCode: string;           // the bare normal form, e.g. '01310100'
  street: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;         // validated by the country's rule, else null
}
```

`null` in an address field means the provider had no value. A hit with no
street (a range placeholder, common for a small town's single code) is still
`found`: it fills the city and the state.

## Outcome rules

Per provider call:

| the provider answered | outcome |
|---|---|
| 2xx with a body carrying the code | `found` |
| 404, a 2xx body with no code, or ViaCEP's 200 `{ "erro": true }` | `notFound` |
| 429 | `failed` (`limited`) |
| any other non-2xx, or a 2xx whose body is not JSON | `failed` (`http`) |
| no answer within the attempt's time | `failed` (`timeout`) |
| the request was rejected (DNS, reset, refused) | `failed` (`network`) |

Across providers, asked in order:

- **found** as soon as one provider finds the code; later ones are not asked;
- else **notFound** when at least one provider said so;
- else **failed**, with the first provider's failure reason.

A malformed code answers `notFound` with no provider call.

## Street search

```ts
type StreetSearchResult =
  | { status: 'found'; candidates: PostalCodeCandidate[]; city: string | null; state: string | null }
  | { status: 'failed'; reason: FailureReason; city: string | null; state: string | null };

interface PostalCodeCandidate {
  postalCode: string;            // bare, e.g. '01310100'
  street: string;
  stretch: string | null;        // the part of the street the code covers, e.g. 'lado par'
  neighborhood: string | null;
  city: string;
  state: string;
}
```

`city` and `state` say which town was searched (the typed one or the
fallback), so a screen can name it. Brazil searches ViaCEP's address search;
the candidates are ranked by street (the typed street's kind and name, accents
and abbreviations aside) and at most ten (`MAX_CANDIDATES`) are kept. A
failure is asked once more unless it is `limited`. ViaCEP answers a street it
does not know with 200 `[]`, so a 404 on the search is a failure (`http`),
never an empty list. A search that cannot be asked answers `found` with no
candidates and calls nothing.

## Caching

- `found` is cached.
- `notFound` is cached only when **no** provider failed. When one said "not
  found" and another failed, the one that failed might have known the code, so
  the next lookup asks again.
- `failed` is never cached: the next lookup asks again.
- A street search's `found` is cached, an empty one included; its failure is
  not.
- A cache that throws or rejects is not an error: a failed `get` is a miss and
  a failed `set` is skipped, so the answer still comes.
- The in-memory cache holds at most 5,000 entries by default (`maxEntries`);
  past it the oldest entry is dropped.

The cache key is `<country>:<bare code>`, so `01310-100` and `01310100` share
one entry. Concurrent lookups of one code share one provider round.

The in-memory default is a deliberate small port rather than the shared
helpers' cache: that one memoizes a fetcher (and its barrel brings a Redis
client), where this engine needs a get/set store it can skip writing to.

## Country registry

`POSTAL_COUNTRIES` holds one entry per country:

```ts
interface PostalCountry {
  code: string;                         // ISO 3166-1 alpha-2
  normalize(raw: string): string;       // the bare form providers and the cache read
  isValid(raw: string): boolean;        // the complete shape
  mask(raw: string): string;            // the display mask, safe on every keystroke
  fields: AddressField[];               // the address fields a lookup fills, in form order
  providers: PostalCodeProvider[];      // in fallback order
  streetSearch?: StreetSearchProvider;  // a search by street, when the country has one
}
```

Brazil (`BR`): eight digits masked `#####-###` (the rules come from
`@12-apps/forms-core`), the fields street, neighborhood, city and state, and
the providers BrasilAPI (`brasilApiProvider`) then ViaCEP (`viaCepProvider`).
The provider constants carry the services' proper names.

## Provider interface

```ts
interface PostalCodeProvider {
  name: string;
  lookup(postalCode: string, http: GetJson): Promise<ProviderOutcome>;
}
```

A provider receives the code already validated and normalized, and a `GetJson`
bound to the host's fetch, user agent and time limit. `GetJson` has already
sorted the transport answer into `json`, `notFound` or `failed`; the provider
only reads the body and maps it to a `PostalAddress`. A provider should not
throw: an unexpected throw is not swallowed, it reaches the caller.

## Adding a country

1. Add `src/countries/<code>/` with its providers and its `PostalCountry`
   entry (normalize, isValid, mask, fields, providers).
2. Add the entry to `POSTAL_COUNTRIES` in `src/countries/index.ts`.
3. Test its providers' outcome mapping and its rules next to the BR ones.

The engine, the cache and the transport do not change.

## Publishing

The first publish of a new package is a manual step (`scripts/first-publish.mjs`
with an npm token), after which npm's Trusted Publisher is set for the package
so the release workflow publishes it from then on.
