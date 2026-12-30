# @12-apps/app-shell

The shell several SPAs of one product share, as an installable package: the typed
API client and its `ApiError`, the MUI theme built from a tenant's brand seed, the
session, the route error boundary, route-level code splitting that survives a
deploy, the terms/privacy consent gate — and the small backend surface that gate
needs.

```bash
pnpm add @12-apps/app-shell
```

Adoption contract, the required knobs and the sharp edges: **[ADOPTING.md](./ADOPTING.md)**.

`WebAppShellConfig.theme` (and `createAppTheme` directly) also takes a `density`
— `'compact' | 'normal' | 'comfortable'` or a raw factor, mirroring
`@12-apps/ui`'s own `UiThemeOptions.density`. Setting it moves the type scale,
the spacing unit and the field height together, carries density's own MUI
component overrides, and sets `theme.density`. It also changes how a host's own
`theme.components` merges with the factory's: with no density, a host's entry
for a component REPLACES the whole entry; with one, the two merge by SLOT
instead (`defaultProps` shallow-merged, `variants` concatenated) — see
`AppThemeOptions.density`'s own docblock and [ADOPTING.md](./ADOPTING.md) before
combining a density with your own component overrides.

**`density` alone does nothing — pass `densityTheme` too.** This package refers
to the density IMPLEMENTATION only by type, so a host that never sets a density
never ships its modules on the first paint. A host that wants density imports
the implementation itself and passes both:

```ts
import { densityThemeOptions } from '@12-apps/ui/tokens';

createAppTheme('light', { density: 'compact', densityTheme: densityThemeOptions });
```

`density` with no `densityTheme` builds the no-density theme and
`console.warn`s once, in development, naming the missing option.

## Why it is a package

Three SPAs cannot share nothing, so they share a private package — and a private
package is one nobody else can install. This one was 5218 LOC of exactly the things
every multi-tenant product needs in a browser, and its subsystems have been going
out to their own packages one at a time (`@12-apps/realtime`,
`@12-apps/notifications`, `@12-apps/observability-frontend`, `@12-apps/auth`). What
remained is the shell itself, and it is what all of them mount inside.

## The two halves

```ts
const shell        = createWebAppShell({ /* config */ });   // browser
const { routes }   = createApiAppShell({ /* config */ });    // backend
```

`shell.Provider` around your routes is the whole browser wiring — the route error
boundary is **inside** it, so `onCrash` is reached without you mounting anything.
Place a second boundary below your own chrome if you want a crashed page to keep the
sidebar; the nearest one catches, so nothing doubles.

| Subpath | What is in it |
|---|---|
| `.` | Framework-free: `apiFetch` / `ApiError`, `restResult`, `joinApiPath` / `stripTrailingSlashes`, the WCAG brand-palette correction, pt-BR money and duration formatters, the stale-chunk recovery, the consent wire. Runs on web **and** React Native: the `react-native` condition names a build with the same exports whose recovery reloads nothing (`loadRouteChunk` hands back what the loader settles with; the two reload helpers do nothing, so `reloadOntoCurrentBuild` is not a restart on native). |
| `./api` | The API client alone — `apiFetch` / `ApiError`, `restResult`, `joinApiPath` / `stripTrailingSlashes` — for a screen that runs on web **and** React Native (`react-native` condition). Same `ApiError` class as `.`. |
| `./react` | `createWebAppShell` — the provider tower (boundary included), the theme, `lazyRoute`, the consent gate, `useDeviceDetection`, `useServerDataViews`, and the collapsible nav's persisted state (`useCollapsedSections`, `useSidebarRail`). Native (`react-native` condition): `createNativeAppShell` in the factory's place, and the same names for the rest, less `useDeviceDetection` — see [The shell of an app](#the-shell-of-an-app). |
| `./react/lazy-route` | `lazyRoute` alone, for a screen that runs on web **and** React Native. Web: the stale-chunk recovery `./react` ships. Native (`react-native` condition): React's `lazy` — Metro ships one bundle, so there is no chunk to go stale and no document to reload. |
| `./react/server-data-views` | `useServerDataViews` with `useListSearch` and `ListSearchProvider`, for a list that runs on web **and** React Native. Web: the hook `./react` ships, over the browser's address. Native (`react-native` condition): the same query string, kept in memory by the nearest `ListSearchProvider`. |
| `./server` | `createApiAppShell` — the consent status/accept descriptors, framework-neutral. |
| `./hono` | The forty-line adapter. `hono` is an optional peer. |
| `./vite` | `appShellOptimizeDeps()` — the dependency pre-bundling preset. Compiled, and it has to be. |

## The shell of an app

On React Native `@12-apps/app-shell/react` resolves to its own build. The factory
there is `createNativeAppShell`, and it exists only there:

```tsx
import { createNativeAppShell } from '@12-apps/app-shell/react';

const shell = createNativeAppShell({
  brand: { name: 'Acme Storefront' },
  onCrash: reportCrash,
  messages,
  queryClient,
  apiBase: 'https://acme.example/api',
  consent: {
    termsHref: 'https://acme.example/terms',
    privacyHref: 'https://acme.example/privacy',
  },
  theme: { override: { primary: tenant.color } },
  openSignIn, forgetSignIn, fetchImpl,
});

export const App = () => (
  <StorageProvider binding={store}>
    <shell.Provider>
      <Navigation />
    </shell.Provider>
  </StorageProvider>
);
```

`shell.Provider` is the browser's tower in the same order: query client, theme, crash
screen, session, your `wrap`, consent gate, app. It mounts no router: your navigation
is `children`.

- **Every address is absolute, and has no default.** The browser completes `/api` and
  `/terms` with the address of the page. An app has no page, so there the same paths
  reach no server and open nothing. `apiBase`, `consent.termsHref` and
  `consent.privacyHref` are required by type, and `createNativeAppShell` throws at once,
  naming the key, for anything that is not `http(s)://…`. The auth endpoints follow
  `apiBase` (`{apiBase}/auth`, then `/email`) unless you name them.
- **`fetchImpl` carries all of it**: the session, the e-mail flow, the consent gate and
  `shell.api.fetch`. React Native's `fetch` ignores `credentials`, so a sign-in kept
  outside the cookie jar adds its header here.
- **`openSignIn` and `forgetSignIn`** are `createSessionAuth`'s, for a provider sign-in
  that leaves the app and comes back.
- **The theme** is `@12-apps/ui`'s, from the same palette rules as the web's: one seed is
  one colour on both. `components` and `densityTheme` hold MUI's half and are not options
  here; `density` alone applies.
- **A list** drawn with `useServerDataViews` needs `ListSearchProvider` above it, from
  `./react/server-data-views`: the search has no address bar to live in.
- **The nav's memory** (`useCollapsedSections`, `useSidebarRail`) is kept in the store
  `StorageProvider` (`@12-apps/ui/utility/Storage`) binds. With none it lasts until the
  app is closed. Load the store BEFORE rendering the shell: it is read once, and a later
  toggle overwrites what was not read. On the web it stays in `localStorage` whatever is
  bound.

## Two clients, and the split is by CALLER

`apiFetch` **throws** `ApiError` on a non-2xx. `restResult` **returns**
`{ ok: false, error, fieldErrors?, status? }`. Both speak the `{ data }` /
`{ error, issues }` envelope every `createApi*` package answers in, so a screen
can mix them without a second adapter.

Reach for `apiFetch` for reads and for anything whose failure is somebody else's
to handle — a query, a prefetch, a background refresh. Reach for `restResult`
for a write a human is waiting on: a submit has two ordinary outcomes, one of
which is "the server refused it and named the fields", so writing that as a
throw costs every handler a `try`/`catch` whose catch is the main path.

`status` is deliberately ABSENT on a network failure. That is the only thing
separating "the server said no" from "nothing answered" — one is a message to
show, the other is a retry — and it is what lets a concurrent surface tell a 403
("not yours", say so beside the button) from a 409 ("somebody was faster",
refresh).

`restResult(path, method, body, fallbacks)` words the two failures that carry no
sentence from the server. `fallbacks.status(n)` is the `error` of a refusal
whose body has none; `fallbacks.network` is the `error` of a call nothing
answered — any thrown call, as of 5.14.1, so the browser's own "Failed to fetch"
never reaches the screen. The default is `EN_US_REST_RESULT_FALLBACKS`
(`HTTP ${n}`, `'network error'`); a pt-BR host passes
`PT_BR_REST_RESULT_FALLBACKS`, and `REST_RESULT_FALLBACKS` keys both by tag.

```ts
import { PT_BR_REST_RESULT_FALLBACKS, restResult } from '@12-apps/app-shell';

const result = await restResult('/api/items', 'POST', draft, PT_BR_REST_RESULT_FALLBACKS);
// offline → { ok: false, error: 'Falha de conexão' }   (no `status`)
```

## `useServerDataViews` — the URL is the query

A `DataViewsGrid` in server mode filters and sorts nothing itself: it EMITS a
`DataViewQuery` and the host fetches. This hook is the router-driven answer —
it maps that query into search params and replaces them, and the page's query
hook, keyed on those params, re-fetches. Keeping the state in the URL is most of
what separates an admin list somebody can work in from one they fight: it makes
a filtered view linkable, reloadable and back-button-able.

```ts
const server = useServerDataViews({
  totalCount, page, pageSize,
  toParams: (query) => ({ q: query.search || undefined, type: query.pills.type }),
});
```

Two behaviours are load-bearing and are pinned by cases rather than left to
comments:

- **Only free text debounces.** A filter chip or a page number leaves the search
  unchanged and applies synchronously; a click that waited 250ms feels broken.
- **It merges against the LIVE URL**, not the router's functional snapshot. A
  debounced search commits from a timer scheduled before an interleaving write
  by another owner of the URL (a row click writing `?view=`), and the router's
  snapshot can lag it — so the row selection would vanish a moment after the
  operator made it.

The basename is read from the ROUTER (`useHref('/')`), not from the bundler's
configured base. Those are two sources for one fact that agree only while they
are configured identically, and reading the bundler's would make the module
unloadable outside it.

### A list that is drawn on every device

Import from `@12-apps/app-shell/react/server-data-views`, read the page and the
filters with `useListSearch`, and put `ListSearchProvider` around the screen:

```tsx
import {
  ListSearchProvider,
  useListSearch,
  useServerDataViews,
} from '@12-apps/app-shell/react/server-data-views';

function Coupons() {
  const [search, setSearch] = useListSearch(); // what the query hook is keyed on
  const server = useServerDataViews({ totalCount, page, pageSize, toParams });
  // …
}

export const CouponsScreen = () => (
  <ListSearchProvider>
    <Coupons />
  </ListSearchProvider>
);
```

On the web the provider draws its children and nothing else, and the other two are
the router's search params and the hook above. An app has no address bar, so there
the provider holds the search. What that means on a device:

- **One provider per list.** Two lists under one provider would write each other's
  search and page.
- **The filters last as long as the provider is mounted.** Put it above whatever
  goes away while the rows load.
- **With no provider, both hooks throw** and name what is missing. A list that kept
  no filter would look like a server that ignores them.
- **Change the params `setSearch` hands your function, and return them.** React
  Native's `new URLSearchParams(other)` loses every param and adds a junk one.

## Three things worth knowing before you read the code

**`ApiError` is load-bearing for another published package.**
`@12-apps/entitlements`' upsell channel decides whether a rejection is a plan
denial by reading `status` and `body` off one of these. The three fields are pinned
by a test for that reason.

**Nothing here reports success it cannot back.** The consent endpoint propagates a
failed write as a 500 rather than answering 204, because a 204 over a failed write
tells the user they accepted while every guard keeps refusing them. `onCrash`,
`isCurrent`, `consent` and `brand.name` are required rather than defaulted, because
each of their plausible defaults fails silently in exactly the direction nobody
checks — and the boundary `onCrash` is reported from is mounted rather than
documented, for the same reason.

**A colour a tenant TYPED is not a colour you can paint.** A brand hex is chosen to
look good on a sign, not to be legible as 14px text on a white card: one real seeded
tenant's `#7ED957` renders its prices at 1.76:1 against a 4.5:1 floor. The palette
keeps the hue and moves only the lightness, so the tenant recognises their colour and
cannot pick an unreadable one.

## The consent story, in one paragraph

`POST /consent/terms` could always FIX a user whose acceptance had gone stale.
Nothing could TELL them, so nobody ever called it: bumping the terms version turned
every previously-consented user into a pending one silently — still signed in,
avatar and cart intact — and the first thing they heard was a bare
`401 {"error":"Unauthorized"}` at the payment step, with a retry that could never
succeed. `GET /consent/status` is the missing half and the gate is what renders it,
which is why both halves are in one package: the two ends agreeing on a path is the
whole feature.

The gate asks once per page load, and again when someone else signs in without one: a
password in the browser, any sign-in in an app. A sign-out closes it. It follows the
shell's own session, so mount `TermsConsentGate` under `Provider` or `SessionProvider`;
outside them it asks on mount only.

## Tests

```bash
pnpm test          # the package's own suites
```

The consumer proof lives in `harness/` at the repo root: a page driving the real
`createWebAppShell` against a real `createApiAppShell` mount, both installed from
packed tarballs.
