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
| `@12-apps/postal-code/react` | `createWebPostalCode` (the field, `PostalCodeCheck` and `usePostalCodeDoubt`), the fill rule (`postalCodeFill`, `postalCodeUndo`) and the types. |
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

- `lookup(raw)` resolves a masked or bare code to a `LookupResult`. Its
  `street` is the name alone: a range of numbers or kilometres a Brazilian
  provider writes after it ("Avenida Paulista - de 612 a 1510 - lado par",
  "- do km 8,000 ao km 9,999") is cut. A side ("lado par") with no such range
  before it is cut only after a name of Latin letters and single spaces;
  otherwise the street stays as the provider wrote it, and so does one that
  starts with a range or a side.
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

Every key but `focusNumber` and the staff keys (below) is required, and `createWebPostalCode` throws
when one is missing or empty, so a host finds out when it builds the field.

| key | what it is |
|---|---|
| `country` | a registry country (`'BR'`): its mask, its complete-code rule and its normal form. |
| `lookup(code)` | resolves a complete code, given in the country's normal form, to a `LookupResult`. A throw, a rejection or a malformed answer is read as `failed`. |
| `words` | every word the field shows: `label`, `placeholder`, `loading`, `found`, `notFound`, `failed`. The package carries no copy. |
| `testIdPrefix` | the form's test-id prefix. The input is `<prefix>-postal-code` (its test id, and its id unless the host passes a `name`); the field finds the form's street (`<prefix>-street`) and number (`<prefix>-number`) by it. |
| `focusNumber` | optional: moves the cursor to the number. Default: focus `[data-testid="<prefix>-number"]` and scroll it to the middle of the screen. |

### Field props

`address`, `onAddressChange(patch, source)` (required); `size`, `disabled`,
`error` (the host's own message: the status line is silent while it shows),
`autoComplete` (default `postal-code`; `off` for somebody else's address),
`name` (the input's `name`, default `postalCode`),
`passwordManagers` (`ignore` marks the input for password managers to skip),
`debounceMs` (default 500), `labelPlacement` and `statusReserveLines` (below).

| layout prop | default | what it changes |
|---|---|---|
| `labelPlacement` | `'inside'`: the outlined box's own label, in a notch of its border | `'above'` draws the label over the box as the form's label (`@12-apps/ui`'s `FormLabel`, its `htmlFor` the input's id), so the field lines up with a form whose other fields carry their label above. The box then has no label and no notch; the host's `error` colours the label, and a required staff field's label (`staffWords.requiredLabel`) is the one drawn. |
| `statusReserveLines` | the shopper field keeps one blank line while idle; a staff field keeps the height of the tallest line it can show | the number of lines the status slot keeps, idle or not (a whole number, 0 or more; anything else throws). `1` keeps one line; a shorter line never shrinks the slot, and a longer line (a `notFound` or `failed` that wraps in a narrow column) grows the slot, so the fields below move by that line's extra height only when it shows. A staff field that asks for its code (required, or no on-request step) also keeps its help line's height in every state, ticked "no postal code" and the host's error included, so the slot never drops below it. `0` keeps no blank line: the shopper field then holds nothing while idle, and a staff field that asks for its code holds only its help line's height. |

A form whose fields carry their label above, in a narrow column, passes both:

```tsx
<PostalCodeField address={address} onAddressChange={onAddressChange} labelPlacement="above" statusReserveLines={1} />
```

A staff form that holds another person's address (an order taken for a
customer, say) passes all three, to cut down on the browser offering the
attendant's own saved address in the customer's field:

```tsx
<PostalCodeField
  address={address}
  onAddressChange={onAddressChange}
  name="third-party-a"
  autoComplete="off"
  passwordManagers="ignore"
/>
```

Chrome ignores `autoComplete="off"` and classifies a field from its `name`, its
`id` and its label. The recipe removes the name and id signals: the name is an
opaque slot with no address word in it (`postalCode`, or a name holding
`postal`, `zip`, `cep` or `street`, reads as a postal code), and with a `name`
the input's id follows it (`<prefix>-<name>`) instead of `<prefix>-postal-code`;
its test id stays `<prefix>-postal-code`. `passwordManagers="ignore"` marks the
input for LastPass, 1Password and Bitwarden. The label is the host's copy and
stays as it is, so Chrome can still classify the field from it (a label such as
"Postal code" still reads as one): the recipe reduces autofill on the field, it
does not prevent it.

`source` says where a change came from: `typed` (a keystroke; the patch holds
`postalCode`, masked), `typed-lookup` (an answer for a code the person typed)
or `lookup` (any other answer, or an undo); a staff field adds `street-search`
(a pick or a fill from the street search) and `no-postal-code` (the box).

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

### Staff: a required code and the street search

A staff screen may need the code (for example, a courier that cannot carry
a door without one). The host decides when; the field adds the required
block under itself:

- a line that says why the code is asked, or what the street search is doing;
- the street search (`streetSearch: 'auto'`): once a street (3+ characters)
  and a town or a neighbourhood sit still for `SETTLE_MS` (600 ms) while the
  code is empty, the street's codes are asked through `searchByStreet`;
- the codes found, one row each, picked by a click, Enter or Space;
- "no postal code" (`allowNoPostalCode`), with an inline warning while ticked.

```tsx
const { PostalCodeField } = createWebPostalCode({
  ...config,                      // country, lookup, words, testIdPrefix
  searchByStreet: (query) => fetch(`/api/postal-code-search?${new URLSearchParams({ ...query })}`).then((r) => r.json()),
  report: (error, context) => logger.error(error, context),
  staffWords,                     // every word of the block, below
});

<PostalCodeField
  address={draft}
  onAddressChange={change}
  required={courierNeedsIt}
  allowNoPostalCode
  noPostalCode={choice}           // NoPostalCodeChoice | null, kept by the form
  onNoPostalCodeChange={setChoice}
  marks={{ 'data-keyboard-stop': 'address' }}
/>;
```

| config key | what it is |
|---|---|
| `searchByStreet(query)` | optional: `{ street, city?, state? }` (the town only with its state; on request, the step's Cidade and UF) to a `StreetSearchResult`, usually the host's call to `/postal-code-search`. With it, `report` and `staffWords` are required. |
| `streetSearch` | `'auto'` (default): the search runs by itself. `'onRequest'`: it never runs by itself; the field draws the "A pedido" step instead (below) and the step's words become required. |
| `report(error, context)` | the host's error port. Called once per failed search (a throw, a malformed answer, a `failed` answer), with a package-made `Error` and `{ level: 'error', operation: 'searchByStreet', reason, status? }`. The address is never in either. A `limited` refusal is not reported. A port that throws does not break the form. |
| `staffWords` | every word the block shows: `requiredLabel`, `help`, `searching`, `filled`, `pickPostalCode`, `noPostalCode`, `noPostalCodeWarning`, `searchFailed`, `limited`. Required by a `required` field. With `streetSearch: 'onRequest'` the step's words are required too (below). |

| prop | what it is |
|---|---|
| `required` | the host requires the code now: the label becomes `staffWords.requiredLabel` and the block shows. Off, the field is the shopper's field. |
| `allowNoPostalCode` | draws "no postal code". Needs `onNoPostalCodeChange`. Ticking empties the code and keeps it; unticking gives it back; while ticked the field is disabled and nothing is searched. |
| `noPostalCode`, `onNoPostalCodeChange(choice)` | the box as the form keeps it. The code's own change still goes through `onAddressChange`, with source `no-postal-code`. |
| `marks` | `data-*` attributes put on each row and on the box, for a host whose keyboard walks marked controls. |
| `isPhone` | `false` by default. With `streetSearch: 'onRequest'`, the step opens as a bottom `Sheet` on a phone and as an inline panel under the field otherwise; the host decides what a phone is. |
| `onFocusNumber` | moves the cursor to the number after a pick or a fill, in place of `config.focusNumber`; a host that keeps the cursor still on a phone passes its own rule. |
| `bottomInset()` | the height the host pins over the bottom of the form's scroller: the listed codes are scrolled clear of it. |

#### Staff: the search on request (`streetSearch: 'onRequest'`)

"A pedido": nothing is searched while the form is filled. The field draws a
button under the field (`staffWords.dontKnowPostalCode`) that opens the step:

- a title (`searchTitle`) and a close button (`close`);
- Rua, then Cidade and UF on one row (`street`, `town`, `state`, the UF
  narrow and two characters long), all prefilled from the form, focus on Rua;
- Buscar (`search`; Enter in any of the three runs it), a street under 3
  characters is not searched; the line below says `searching`, `none`,
  `searchFailed` or `limited`;
- the query is the step's own Rua, Cidade and UF: `{ street, city, state }`.
  The town goes only with a valid UF (the country's own state rule, the one
  the search route checks, so `S` or `XX` is never sent). A Cidade with no
  valid UF is left out, the street is searched alone, and under Cidade and UF
  the step says `stateNeeded` (read with the UF field) until a valid UF is
  typed or Cidade is emptied;
- the codes found (`pick`, then one row each, the same row as above); a single
  code is taken by itself, unless the search left a typed Cidade out: then it
  is listed, since it may be in another town, and the step stays open with
  `stateNeeded`;
- "Registrar sem CEP" (`noPostalCode`), with the host's `marks`.

A pick fills the code, street, neighbourhood, town and state (the step's
Cidade and UF when the code has none of its own), closes the step,
shows `filledFromStreet` and moves the cursor to the number. "Registrar sem
CEP" empties and disables the code and shows `noPostalCodeOn`; the
button then reads `typePostalCode` and gives back an empty, editable code with
the cursor on it. Closing the inline panel (its button, Escape, or "Registrar
sem CEP") puts the cursor back on the trigger. An answer that lands
after the code was typed, or after the field is gone, is dropped. The trigger
is a text button on its own line under the field, always drawn (disabled with
the field), so it shows its word whole at any length and the form never moves
when the step opens or closes. Escape in the inline panel closes only the panel,
never a host dialog around it. A failed search is reported once, in a danger
alert that reads at 4.5:1 on the dark sheet; `limited` reports nothing.
The status line keeps the one-slot rule: the form never moves. The step words
are the optional keys of `staffWords` (`PostalCodeSearchStepWords`):
`dontKnowPostalCode`, `searchTitle`, `close`, `street`, `town`, `search`,
`pick`, `none`, `filledFromStreet`, `noPostalCodeOn`, `typePostalCode`. A
config with the mode and any of them missing or blank is refused. Two more
may be left out, and default to pt-BR: `state` (the UF field's label, "UF")
and `stateNeeded` (the hint for a town with no UF, "Preencha a UF para buscar
nesta cidade."); given blank, they are refused too. Test ids:
`searchStepTestIds(prefix)` (`stateCode` and `stateNeeded` for the UF field
and its hint).

What the search does with an answer:

| answer | the form |
|---|---|
| one code of the typed street (the whole name, not a tail) in the typed neighbourhood | filled, with `staffWords.filled`; source `street-search` |
| several codes, or one that may not be the door | listed under `staffWords.pickPostalCode`; nothing is filled until a pick |
| none | the help line stays |
| `limited` | `staffWords.limited`, nothing reported |
| a failure | `staffWords.searchFailed` (shown even under the host's `error`), reported once |

The lookup's line and the search's share ONE line under the code, the
search's first (it says where the code came from). That line is as tall as
the tallest line it can show at the current width, so the form below never
moves as the lines come and go, and no blank line sits around the one shown.
With `statusReserveLines`, the line keeps that many lines instead, plus the
height of the help line when the field asks for its code (it may wrap past the
count, and the slot never shrinks under it), and a longer line grows it.

A pick (or a fill) writes the masked code, and the town, state and
neighbourhood where they differ from the typed ones; a candidate with no
neighbourhood keeps the typed one. A code typed while the search was out is
never overwritten. A row reads `code · street (stretch) · neighbourhood ·
town/state`, the code in bold; a stretch already in parentheses gets one
pair, an empty `()` none.

For the form's own submit rule: `postalCodeRequiredProblem(address, rule,
{ missing, doubted? }, country)` returns the field to mark with the host's
sentence (or `null`), `postalCodeRequiredMet` the same as a boolean,
`noPostalCodeTicked` and `tickNoPostalCode` the box. A BR code counts as
present only with exactly 8 digits: 9 or more, raw or masked, is `missing`.
A host with the CEP doubt
passes the doubted code as `rule.doubt`: that code counts as none (the address
is saved without it, `withoutDoubtedPostalCode(address, doubt)`), and is marked
with `doubted` when the host gave it, else `missing`. With no `doubt` the rule
is unchanged. `candidateLine`, `candidatePatch`,
`addressQuestion` and `requiredBlockTestIds(prefix)` (`<prefix>-cep-required`,
`-cep-line`, `-cep-candidates`, `-cep-pick-<code>`, `-no-cep`,
`-no-cep-warning`) are exported for a host that draws its own block. None of
this is on the storefront entry.

### Staff: the CEP doubt

A code and a street that disagree ("01310-100" beside "Rua Dom Pedro II"):
`PostalCodeCheck` draws the doubt, and `usePostalCodeDoubt` asks it. The check
lives in the HOST's flow, never in the warning (which unmounts when the person
moves on), so the host holds its quote and its save while `pending`.

```tsx
const { PostalCodeCheck, usePostalCodeDoubt } = createWebPostalCode({
  ...config,                      // country, lookup, words, testIdPrefix, searchByStreet, report, staffWords
  checkWords,                     // the doubt's words, below
  doubtCheck: 'live',             // or 'onSave'; absent is 'live'
});

const doubt = usePostalCodeDoubt({ address: draft, armed: streetOrBairroTyped });

<PostalCodeCheck address={draft} onAddressChange={change} doubt={doubt} />;
```

The host also draws the code itself in the warning colour while the doubt shows
(live) or the save is held (onSave): pass `tone="warning"` to `PostalCodeField`
when `doubt.named !== null`. It is not announced as invalid, and `error` wins
when both are set.

The answer line keeps the height of its tallest word, so a host should keep each word to one line at its narrowest width.

With `doubt` absent nothing is drawn and no search is asked. The check compares
the code's own street and town (the lookup's answer) with the typed ones: the
street by its NAME alone (a "Rua" beside an "Avenida" of the same name raises no
doubt), the town and state as typed; only what both sides name is compared.
Nothing is changed for the person until they answer. A code that is not whole
asks nothing.

| config key | what it is |
|---|---|
| `doubtCheck` | `'live'` (default): the lookup runs once the address settles, and the warning shows while the form is filled. `'onSave'`: nothing runs while the form is filled; the host's save asks. |
| `checkWords` | `mismatch(code, street, town)`, `saveDoubt(code, street)` (functions returning the line), and `findPostalCode`, `clearPostalCode`, `otherStreets`, `notFound` (strings). Required by `usePostalCodeDoubt`, with `searchByStreet`, `report` and `staffWords`. |

`live` draws a warning with the code's street and town and two answers:
`findPostalCode` asks `searchByStreet` for the typed street (the typed street's
own codes first, the same-named streets of another kind under `otherStreets`;
a pick writes the code and, by its town key, the town, state and bairro where
they differ: a candidate with no bairro keeps the typed one), and
`clearPostalCode` erases only the code (source `cleared`).

What the search answers shows under the buttons, one line each:

| answer | the line |
|---|---|
| out | `staffWords.searching` |
| none | `checkWords.notFound` |
| `limited` | `staffWords.limited`, nothing reported |
| a failure (`failed`, a throw, a malformed answer) | `staffWords.searchFailed`, reported once through `report` (operation, reason, status; never the address). Fills nothing, lists nothing, and the doubt stays: the code stays required and "no postal code" stays the way out. |

An answer is kept for the question it answered (code, street, town, state): a
changed address or a typed code drops it, and a failure is never read as
"nothing found".

`onSave` draws nothing while the form is filled. At the host's save:

```ts
if ((await doubt.confirmSave()) === 'hold') return; // the warning shows under the code
save(address);                                      // the second save goes through
```

The first save with a code of another street answers `'hold'`, and
`checkWords.saveDoubt(code, street)` shows under the code, with no buttons and
no error alert. The second save answers `'go'`, with the code as typed. Nothing
is stored and nothing is reported. Changing the code, the street, the town or
the state, or ticking "no postal code" (which empties the code), asks again.
A code whose lookup found nothing or failed is never held.

`postalCodeCheckTestIds(prefix)` names `<prefix>-cep-doubt`,
`-cep-save-doubt`, `-cep-find`, `-cep-clear`, `-cep-found-<searching|none|limited|failed>`,
`-cep-candidates`, `-cep-other-streets` and `-cep-pick-<code>`. The doubt is
drawn from `@12-apps/ui` `form/*`, `data-display/Alert` and `layout/*` alone.
None of this is on the storefront entry.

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
