# `@12-apps/observability-frontend`

Browser error reporting on Sentry — reading what production actually said, on
the side of the wire nobody can attach a debugger to.

It has a server-side counterpart, `@12-apps/observability-backend`. They are two
packages rather than one because they share no code at all, only environment
variables — one side is `@sentry/node` plus `winston-transport`, the other is
`@sentry/react` plus React, and a single package would put a Winston transport
in every SPA's dependency tree and React in every server's:

| package | contents |
| --- | --- |
| `@12-apps/observability-backend` | a Winston transport that forwards `error`/`warn` on `@sentry/node`, a PII scrub that redacts by key at any depth, and a flush for a deliberate exit |
| `@12-apps/observability-frontend` | deferred init behind a **served** DSN on `@sentry/react`, the noise rules that keep a deploy from filing one issue per open tab, a stricter PII scrub, a route error boundary, a self-check page, and the Vite source-map upload plugin |

They are independent — either runs without the other — but they deliberately
share `SENTRY_ENVIRONMENT` and `SENTRY_RELEASE`, so a browser event and the 500
behind it land in the same environment under the same build.

Both are host-agnostic: no fetch wrapper, no router assumptions, no product
copy, no tenant vocabulary. Everything they cannot know — what a routine API
error looks like, what a crashed page should render, where the config lives —
arrives through a named seam the host fills in. See [the seams](#the-seams).

They were extracted from a working application rather than designed in the
abstract, so the reasoning below cites the failures they came from. What stays
in the consuming repo is deployment fact rather than library behaviour: which
Sentry project each app reports to, and how the upload token reaches
`docker build`.

## Entry points

| import | what it is | pulls in |
|---|---|---|
| `@12-apps/observability-frontend` | init, the pre-init buffer, context tags, `beforeSend`, `reportRouteCrash` / `reportWarning` / `reportError`; with a `react-native` condition whose build has the same names and reports to the reporter the host bound (see [Reporting from every device](#reporting-from-every-device)) | `@sentry/react` on the web; React alone on native |
| `@12-apps/observability-frontend/report` | `reportError` alone, plus `bindErrorReporter` and the `ErrorReporter` / `ReportDetail` types, with a `react-native` condition: on the web it IS the root's `reportError` (the Sentry path); the native build calls the reporter the host bound and does nothing until one is bound (see [Reporting from every device](#reporting-from-every-device)) | nothing on native; the root entry on the web |
| `@12-apps/observability-frontend/react` | `createRouteErrorBoundary`, `createObservabilityPage`; with a `react-native` condition whose build has `createRouteErrorBoundary` alone (see [A route that crashes in an app](#a-route-that-crashes-in-an-app)) | + React, `react-router-dom`; React alone on native |
| `@12-apps/observability-frontend/self-check` | the self-check page itself | + `@12-apps/ui` |
| `@12-apps/observability-frontend/vite` | the two build plugins: source-map upload, and emitting the worker reporter | `@sentry/vite-plugin` (build only) |
| `@12-apps/observability-frontend/service-worker` | the worker reporter, as a classic script | nothing — self-contained IIFE |

That split is not cosmetic. The root entry is framework-free, so a worker
or a non-React host can report without React arriving through a barrel it did
not ask for. And the page is reachable only through its own subpath or the
dynamic `import()` inside the route factory — naming it in the `react` barrel
would pull a diagnostic nobody opens into every app's entry chunk.

**Three of these ship in different formats, and none of it is preference.**
What LOADS the code decides what the code must be:

| entry | loaded by | so it ships as |
|---|---|---|
| `.` / `/report` / `/react` / `/self-check` | the consumer's bundler (Metro for the native builds of `.` and `/report`) | TypeScript source |
| `/vite` | **Node** (Vite bundles a config but leaves bare specifiers external) | compiled ESM |
| `/service-worker` | **`importScripts()`** | a classic script (IIFE) |

Node refuses to strip types below `node_modules`, and `importScripts` cannot
load an ES module at all — so both of those would fail in every consumer, on
the first build after publishing, while working perfectly as a workspace
sibling where pnpm's symlink puts the realpath outside `node_modules`.

## Wiring an app

### 1. Start it, before the first render, without awaiting it

```ts
// main.tsx
import { startObservability } from "@12-apps/observability-frontend";

void startObservability("storefront");
```

The two halves have opposite timing needs, and the single call gets both right.
Installing the global handlers (`window.onerror`, `unhandledrejection`) is
synchronous and must precede the first render, or a throw during boot is lost.
Fetching the DSN is a network round-trip and must **not** gate first paint — an
app that waits on error reporting to draw has made reporting the outage. So the
handlers go in immediately and buffer into memory; the buffer drains once the
SDK is up, or is dropped if reporting turns out to be off.

### 2. Configure the error boundary once, mount it everywhere

```tsx
// route-error-boundary.tsx
import { createRouteErrorBoundary } from "@12-apps/observability-frontend/react";

export const RouteErrorBoundary = createRouteErrorBoundary({
  fallback: ({ error, reload }) => (
    <ErrorState message={error.message} onRetry={reload} />
  ),
});
```

```tsx
// the layout, around the routed outlet
<RouteErrorBoundary resetKey={location.key}>
  <Outlet />
</RouteErrorBoundary>
```

**Why the boundary is in an observability package at all.** `window.onerror`
never sees a render crash — React catches the throw and re-throws it out of
band — so an app with global handlers but no boundary reports *nothing* for the
one failure mode that blanks the screen. They are two halves of the same
guarantee, and shipping them apart is how one ends up missing.

Two things to get right:

- **`resetKey` is the routed location.** Without it the boundary latches: error
  state is component state, and React keeps rendering the fallback until
  something clears it, so every later navigation shows the failure of a page the
  user already left. It deliberately does *not* clear on an unrelated re-render
   — that would remount a deterministically-crashing page in a loop.
- **Build it at module scope.** A boundary rebuilt per render is a new component
  type each time, so React unmounts and remounts everything below it whenever
  the parent renders.

The fallback gets `reload` and `reset`. Prefer `reload`: the usual cause of a
crashed page is a chunk that stopped existing at the last deploy, and
re-rendering the same tree cannot fetch a file that is gone.

### 3. Mount the self-check route

```tsx
import { createObservabilityPage } from "@12-apps/observability-frontend/react";

const observabilityRoute = createObservabilityPage({
  boundary: (children) => (
    <RouteErrorBoundary resetKey="self-check">{children}</RouteErrorBoundary>
  ),
});

// …then interpolate it, do not render it:
<Routes>{observabilityRoute}</Routes>
```

It returns a `<Route>` rather than exporting a component because `<Routes>`
reads its children with `createRoutesFromChildren` instead of rendering them —
a component that *returns* a `<Route>` is ignored in silence.

Pass the app's **own** boundary. The page's render-crash button only proves
something if the boundary a real page crash would hit is the one that catches
it; a boundary the package supplied would test the package.

### 4. Upload source maps at build time

```ts
// vite.config.ts
import { sentrySourcemaps } from "@12-apps/observability-frontend/vite";

plugins: [react(), sentrySourcemaps({ project: "my-frontend" })],
```

Falsy — so Vite skips it — unless `SENTRY_AUTH_TOKEN` and `SENTRY_ORG` are both
set, which keeps local and PR builds working with no secret. It uploads and then
deletes the `.map` files, so the `dist` that reaches the web server has none.

### 5. Report from the service worker

A service worker is a separate global scope: the page's `window.onerror`, its
`unhandledrejection` handler and its route boundary see **nothing** a worker
throws. An app can have all of the above wired up and still be blind to the
code that decides whether a deploy bricks an installed PWA.

Two lines in the worker, one plugin in the build:

```ts
// vite.config.ts
import { observabilityServiceWorkerAsset } from "@12-apps/observability-frontend/vite";

plugins: [react(), observabilityServiceWorkerAsset()],
```

```js
// public/sw.js — the first two lines
importScripts("/observability-sw.js");
observability.installWorkerReporter({ app: "storefront" });
```

The plugin emits the reporter into `dist` for production and serves the same
path from `node_modules` in development — a worker that 404s on its first line
is a worker nobody can debug, and `public/` is copied verbatim by the build, so
writing it there would mean committing a build artifact.

That wires two global handlers: a throw in a handler arrives as `error`, and a
rejected promise handed to `waitUntil`/`respondWith` arrives as
`unhandledrejection`. Failures a worker swallows ON PURPOSE reach neither — the
`catch(() => undefined)` that stops a failed install leaving a page with no
worker at all — so report those by hand where they matter:

```js
caches.open(SHELL_CACHE)
  .then((cache) => cache.add(SHELL_URL))
  .catch((error) => observability.reportWorkerError(error, { handler: "install" }));
```

Every event is tagged `source: service-worker`, because a worker failure and a
render crash want different people looking.

**What it will not report:** a failed request. Offline is a worker's normal
weather and every caching strategy is built around `fetch` rejecting, so
`Load failed` / `Failed to fetch` / `NetworkError…` are dropped before any I/O.
There is also a cap of 5 events per worker INSTANCE — a handler failing in a
loop fires hundreds of times a second — and the slot is claimed *before* the
first `await`, since a counter incremented after the send would let every call
in a tick past the check and cap nothing at all.

**Stacks arrive as text, not frames.** A worker script is served verbatim and
unminified, so `sw.js:118` in the raw stack is already the answer; hand-writing
a per-browser stack parser inside the code that reports failures is a second
surface to get wrong.

## Reporting a caught error

A `catch` that turns an unexpected failure into a friendly line on screen (a
5xx, a request that never got an answer, a throw from a dependency) leaves no
trace on its own: nothing reaches the global handlers and no boundary sees it.
Report it before wording it:

```ts
import { reportError } from "@12-apps/observability-frontend";

reportError(failure, { operation: "PUT orders", status: 502 });
```

It sends at `error` level, with the detail scrubbed and attached as data, and is
held like a warning until the SDK is up. An expected outcome the code decided
itself (a validation refusal, a missing permission) is not reported. For a
problem that did not throw, use `reportWarning`.

### Reporting from every device

The root entry, `/react` and `/report` each have a `react-native` build, and all
three report to the one reporter the host binds. A module that only reports a caught error
(a screen's data helper) imports the smaller one:

```ts
import { reportError } from "@12-apps/observability-frontend/report";
```

On the web that is the root's very `reportError`, so nothing changes. Under
the `react-native` condition it calls the reporter the host bound, and does
nothing until one is bound. A native host binds its own once, at boot:

```ts
import { bindErrorReporter } from "@12-apps/observability-frontend/report";

bindErrorReporter((error, detail) => nativeSentry.captureException(error, { extra: detail }));
```

The port is shared by both builds. A web host that binds a reporter takes over
the root's `reportError` too, and `bindErrorReporter(null)` restores the Sentry
path. Through `/report`, a bound reporter gets the detail exactly as the caller
gave it, so a host reporter that sends anything off the device scrubs it first.

The root's native build has every name of the web's, with the same types, and
does the web's `beforeSend` work before the reporter is called: the noise rules
with the host's `setErrorClassifiers`, then the [PII](#pii) scrub. What arrives
is no more than the web's event carries:

- **an error** has its class, name, message and stack, and the errors it links
  (`cause`, an `AggregateError`'s `errors`; five at most, the Sentry SDK's
  limit), and React Native's `framesToPop` when it is a number. Its other
  properties (an HTTP error's `body`, `status` or `url`) are taken off, so what
  a report needs from them goes in the detail. One that carries nothing but its
  text arrives as itself; any other arrives as a copy, and a getter of its class
  that reads a removed property finds nothing or throws. The same error reported
  again arrives as the same object, with what the original holds by then, so the
  mark a reporter left on it is still there (a frozen error takes no mark, and
  goes out each time). A message, stack or name that is an object becomes `"[not
  text]"`;
- **a detail, or a thrown object**, has its personal fields redacted by key, each
  `url` in it cut to its path, and `"[truncated]"` for an object more than six
  levels down.

A value that throws when it is read becomes `"[unreadable]"` and the report still
goes out. What the reporter itself throws reaches the caller, as on the web.

**What stays the reporter's duty.** Redaction is by key, as on the web, so a
message, a stack, a component stack and a value under a key [PII](#pii) does not
list arrive as written. A reporter that keeps the original error by another road
must not send its properties.

One reporter takes all three kinds of report, told apart by the detail:

| call | first argument | what the detail gains |
|---|---|---|
| `reportError(error, detail)` | the error | `level: "error"` |
| `reportWarning(message, detail)` | the message, a string | `level: "warning"` |
| `reportRouteCrash(error, componentStack)` | the error | `level: "error"`, `componentStack`, and `tags["error.source"]` = `"route-boundary"` |

`tags` also carries what `setObservabilityContext` set, under the web's tag
names. `level` and `tags` are the package's: a caller's own keys of those names
are replaced.

Until a reporter is bound a report is **dropped**, as one made before
`startObservability` is on the web; bind it before the first render. The context
is kept either way. `startObservability` fetches nothing and installs no global
handler there: the host's native SDK owns both. Only `/self-check` stays web-only.

### A route that crashes in an app

`createRouteErrorBoundary` comes from `/react` on every device, with the same
config, props and fallback. It draws nothing itself, so write the fallback from
pieces that draw on every device and one source serves both. Two things differ
under the `react-native` condition:

- **A crash goes to the reporter the host bound**, scrubbed, with the tag
  `error.source: route-boundary` and the component stack. `onCrash` still wins
  when the host names one.
- **`reload` mounts the route again.** An app has no document to load again, so
  the fallback's "try again" clears the crash and starts the route over from its
  first state. On the web it reloads the page, as before.

On every device, a reporter that throws does not take the screen down: the
boundary prints that error to the console and keeps the fallback on screen.

`createObservabilityPage` is not in the native build: its page proves the browser
SDK is live in a deployed bundle, and an app has neither.

## The self-check page

Every app that mounts it gets `/__observabilidade`: a status panel reading the
**live** SDK (initialised?, DSN with the key masked, environment, release) and
three buttons, one per reporting path.

| button | path exercised |
|---|---|
| Quebrar no render | throw during render → boundary → `reportRouteCrash` |
| Erro no handler | throw in a callback → `window.onerror` → global handler |
| Enviar warning | `reportWarning` directly, no error involved |

**Why a page and not another test.** Every part of this pipeline is unit-tested
and all of it can still be dead in production, because what breaks is never a
component — it is the PAIRING of two of them, and each half looks correct alone.
The case that motivated it: for two deploys one SPA uploaded its source maps to
a sibling's Sentry project. Builds were green, uploads succeeded, the config
endpoint answered 200, and symbolication was broken the whole time. Nothing in
CI could have said so.

Read it like this: an empty DSN in the panel means the variable never reached
the process and no button will send anything; otherwise the event should appear
within seconds, and **its stack must name a `.tsx` file and line**. A minified
frame means the maps are not paired with this release, which is the failure the
page exists to surface.

It sits outside the auth gate deliberately — the moment you most want telemetry
is when the app is broken, and "the app is broken" often includes login. That is
safe: the ingest DSN is write-only and ships in every bundle, so anyone wanting
to burn the quota can already POST to Sentry without this page. A 3s per-tab
throttle keeps a leaning finger from becoming a flood, and every event it
produces is tagged `self-check` so they filter and delete as a group.

## The seams

Six, and each exists because getting it wrong is silent.

| seam | how the host fills it | what it costs to skip |
|---|---|---|
| **app name** | `startObservability(app)`; typed as `string` here, narrow it to a union in the host | nothing, but the union is what makes a typo in `main.tsx` a compile error |
| **config endpoint** | `startObservability(app, { endpoint })`; defaults to `/api/observability-config` | — |
| **noise classifiers** | `setErrorClassifiers({ isIgnorableResponse, isStaleChunk })` | the host's routine 4xx and its own chunk-loader errors become issues |
| **span text rule** | `setSpanTextScrubber(text => …)`, before `startObservability` | on a host whose paths name a tenant, every Web Vitals span carries the tenant in its page name and URL |
| **crash fallback** | `createRouteErrorBoundary({ fallback, onCrash })` | — |
| **self-check boundary + lazy wrapper** | `createObservabilityPage({ boundary, lazyComponent })` | the crash button tests a boundary no real page uses |

One line that is deliberately **not** a seam: the stale-chunk **wordings**.
Chrome, Safari and Vite each phrase a dead chunk differently, and pushing that
list across the host boundary means dropping one browser's noise while reporting
another's — the same non-bug filed once per Safari user and never once per
Chrome user. Browser wording is browser knowledge, so it stays here in
`noise.ts`; the host's `isStaleChunk` **stacks on top**, for loaders that throw a
typed error instead of a recognisable message.

## It is OFF unless a DSN arrives

No DSN, no SDK, no network. Dev, CI and every test run stay offline — which is
also what stops a suite filling the issue tracker with its own deliberate
failures.

### Why the DSN is served rather than baked in

A Vite SPA is a static bundle. `import.meta.env` is inlined at build time, so a
`VITE_SENTRY_DSN` is frozen at `docker build` and a rotation becomes a rebuild —
and with a bundle served by a web server with no Node process, there is nothing
in production to read `process.env` on its behalf either.

So the browser asks `GET /api/observability-config?app=<app>` on boot. Reading
env through a *dynamic* key on the server reports the runtime configuration
rather than build-time-inlined empties. The endpoint is public and
unauthenticated on purpose: an ingest DSN is write-only and ships in a bundle
every visitor downloads, and it has to answer before a session exists, because
the errors most worth catching are on the login screen and the first paint.

The cost is that the SDK starts a round-trip late, which the synchronous
handlers plus the buffer pay for. The only window left uncovered is "the browser
could not fetch the entry bundle at all", which no in-page reporter catches.

## Field Web Vitals — only when the config serves a rate

The config endpoint may also answer `tracesSampleRate`, a number from 0 to 1.
Absent means 0, so an older backend keeps errors on and performance off; a
present but malformed value rejects the whole config rather than guessing.

With a rate above 0:

- **Every span leaves through `beforeSendSpan`.** `traceLifecycle: "stream"` is
  a client option, not a per-integration one. Streamed spans never reach
  `beforeSendTransaction`, so that one hook, wrapped in `withStreamedSpan`, is
  where the PII rules below run for spans, as `beforeSend` is for errors. It is
  installed on the live client options together with the vitals, before the
  integrations that make spans, so the scrub is not on the critical path either.
- **The vitals integrations load after `load`.** `webVitalsIntegration` and
  `spanStreamingIntegration` come in through a dynamic import once the page has
  loaded. Measuring the first paint must not delay it. The host's bundler has to
  keep that chunk lazy: a `manualChunks` rule that pulls every `@sentry` module
  into one eager chunk pulls these in too.
- **A span names a page three ways:** its `name`, the `sentry.transaction` and
  `sentry.segment.name` attributes, and any `*.url` attribute a vital points at.
  URLs go through `scrubUrl()` first. Then the host's `setSpanTextScrubber` rule
  runs on the names and on each URL's PATH (never its origin). This package
  cannot know which path segment names a tenant, so it defaults to no rule.

## Noise — what must never become an issue

A reporter that shouts on every deploy is muted in its first week, and a muted
reporter still bills. All of it happens in one `beforeSend`, so it applies to
events the SDK's own instrumentation raises as well as to hand-captured ones.

1. **Stale chunks after a deploy.** Every hashed filename dies with the deploy
   that produced it, so every tab opened beforehand asks for a chunk that is
   gone. Dropped everywhere *except* at the route boundary: a host loader that
   reloads once has already swallowed the first failure, so a chunk error that
   reaches the boundary survived that recovery and is worth a look.
2. **A routine non-5xx answer.** Whatever the host's fetch layer throws for a
   `400` looks exactly like a crash. `isIgnorableResponse` is how it says
   otherwise; a 5xx still passes.
3. **Code that is not ours.** `ResizeObserver loop …`, the opaque cross-origin
   `Script error.` (no stack, no file — it groups everything unrelated under one
   heading), and stacks pointing into browser extensions.

## PII

An SPA's exposure is ordinary rather than exceptional: a checkout screen holds
the payer's name, e-mail, tax id and card fields in React state and in the DOM,
within reach of any automatic breadcrumb. A URL is evidence by itself.

1. **`scrub()`** redacts by KEY at any depth, normalising case and separators so
   `taxId` / `tax_id` / `TaxID` are one entry. By key rather than by value shape:
   a Brazilian CPF is eleven digits, and so are plenty of ids worth keeping.
   Order ids, charge ids and amounts survive on purpose — a scrub that eats them
   leaves every event undiagnosable.
2. **`scrubUrl()`** keeps the path and drops the query string, the fragment and
   the user and password. The path is what makes an event triageable; the query
   string is where tokens and a `?next=` e-mail end up. The web build reads the
   address with the browser's `URL`. The `react-native` build cuts the text itself
   (`src/bare-address.ts`): React Native's own class leaves a query or a password
   in what it calls the origin and path.
3. **`sendDefaultPii: false`**, held off regardless of DSN, so request bodies,
   cookies and IPs never ride along.
4. **No Session Replay.** A replay of a checkout crash is a recording of
   someone's card. Turning it on is a separate decision that needs masking
   configured first.

`setObservabilityContext` takes a narrow object rather than a user, so the tags
stay to the set that makes an event triageable without identifying anyone. It
writes only the keys actually passed — independent components set context from
different places, and if both wrote every key the later effect would silently
overwrite the earlier one in an order neither controls.

## Tests

```bash
pnpm --filter "@12-apps/observability-*" test
```

They run on jsdom with `@sentry/react` mocked, so nothing reaches the network.
