# Adopting @12-apps/onboarding

A **plug-and-play guided-onboarding plugin** (12-23): one library holding both
halves of the feature — the screens a user walks through, and the endpoints that
remember where they stopped. A host repo only *points* at these surfaces; when
the library updates, every host updates with **no app changes**. Same contract
`@12-apps/report-builder` and `@12-apps/rbac` established.

## The standardized plugin surfaces

| Surface | Export | What the host does |
|---|---|---|
| **React** | `@12-apps/onboarding` | `<OnboardingProvider featureKey store initialState>` + `useOnboarding()` + `<GuidedSection>`. Nothing to wire beyond the store below. |
| **Store** | `@12-apps/onboarding` | `createOnboardingApiStore({ apiBase, featureKey })` — the `OnboardingStore` bound to the package's OWN endpoints, plus `fetchOnboardingState(...)` for the first paint. A host with different persistence still writes its own store; the seam is unchanged. |
| **Server** | `@12-apps/onboarding/server` | `createApiOnboarding({ db })` and mount the `routes` it returns — `GET`/`PATCH /onboarding/:featureKey`, with parsing, statuses, the three operations and the `{ data }` envelope inside. Also returns the `repository`, for host surfaces reading the same table (the cross-tenant reach-out list). |
| **Hono** | `@12-apps/onboarding/hono` | `const onboarding = onboardingRouter({ db, resolveActor }); app.route('/api/admin/:tenantSlug', onboarding.router)`. A one-call mount; `hono` is an OPTIONAL peer, so importing the root or `/server` never resolves it. |
| **Prisma** | `prisma/onboarding.prisma` + `prisma/migrations/*` | `pnpm --filter @12-apps/onboarding prisma:sync -- <host schema dir>`: the partial is **COPIED** into the host's multi-file schema folder — never symlinked (a symlinked migration is silently skipped by Prisma; a symlinked partial dangles under `turbo prune`). Migrations are discovered structurally from the installed package's `prisma/migrations` by the host's plugin-migration sync. |

## Host wiring rules (the ones that bite)

1. **The host resolves WHO and WHERE.** `resolveActor` answers
   `{ userId, clientId }`, and that pair IS the isolation: the row's identity is
   `(userId, clientId, featureKey)`, so there is no tenant parameter on the wire
   for a caller to tamper with. `userId` must be the host's **DB user id** —
   the origin host resolves it by email, because `session.user.id` is the OAuth `sub`
   and not a users row.
2. **Authorization stays outside.** The origin host gates these routes with
   `requireTenantAdminBySlug` before delegating; the package never learns what a
   tenant admin is. A `resolveActor` that throws is the host's refusal (403/402)
   and the adapter lets it through untouched — only `null` is the packaged 401.
3. **Declare your feature keys.** `featureKeys: ['ai_integration', 'payments']`
   makes an undeclared key a 404. Omit it and any key is accepted (the origin host's
   original behaviour), which means a typo mints its own row and reads back as
   "no progress" forever.
4. **`reset` is DEV-only, and the host decides what dev means.**
   `resetEnabled: () => process.env.APP_ENV !== 'production'`; the default is
   `NODE_ENV !== 'production'`. A refused reset is a 403 with the pt-BR copy and
   the row untouched — never a half-delete.
5. **Duck-typed DB, never a generated client.** `db` is a lazy provider of the
   structural `OnboardingPrisma` seam — a Prisma client satisfies it directly
   (one cast); the harness satisfies it with hand-written SQL. The four delegate
   shapes are CLOSED (documented in `src/repository.ts`), so a non-Prisma host
   has a finite surface to fill.
6. **`GET` answers `{ data: null }` before any progress**, not 404. That is what
   `OnboardingProvider`'s `initialState` takes, and a 404 would make a first
   visit indistinguishable from a broken mount.
7. **Every user-facing string is pt-BR and overridable** through `messages` —
   product copy, not developer text, so it is never "translated" while tidying.

## The config, field by field

| Field | Required | Default | Notes |
|---|---|---|---|
| `db` | yes | — | lazy provider of the structural `OnboardingPrisma` seam |
| `featureKeys` | no | any key accepted | an undeclared key is 404 (see rule 3) |
| `resetEnabled` | no | `NODE_ENV !== 'production'` | the DEV-only reset gate |
| `dataSchemas` | no | any JSON object per key | `{ [featureKey]: schema }` — a `save` whose `data` a key's schema refuses is the 400 `invalidOperation`, and the schema's output is what is merged; any object with a zod-style `safeParse` (see [Closed step data](#closed-step-data-opt-in)) |
| `messages` | no | pt-BR product copy | every user-facing string |
| `resolveActor` (hono) | yes | — | `{ userId, clientId }`; `null` → 401 |
| `unauthenticatedMessage` (hono) | no | `Não autenticado.` | the 401 body |

## The endpoints

Mounted under whatever prefix the host chooses (the origin host uses
`/api/admin/:tenantSlug`). Bodies are the house `{ data }` envelope.

| Method | Path | Answers |
|---|---|---|
| GET | `/onboarding/:featureKey` | `{ data: snapshot \| null }` — the caller's progress |
| PATCH | `/onboarding/:featureKey` | `{ data: snapshot }` for `{ op: 'save', status?, step?, data? }` (data is shallow-MERGED), `{ op: 'dismiss' }`, `{ op: 'reset' }`; 400 on an unknown op or a bad field, 403 on a refused reset, 404 on an undeclared feature |

## Closed step data (opt-in)

A step's `data` is open by default (`Record<string, unknown>`). A host whose rule is that
every request input is closed at every depth — no non-strict object, no `z.unknown()`, no
record keyed by any string — states each guided feature's `data` once and hands the same
map to the server and to its own route validator:

```ts
import { onboardingPatchBodyOf } from '@12-apps/onboarding/schemas';
import { z } from 'zod';

const dataSchemas = {
  // `.partial()`: data is shallow-merged, so a save carries only what changed.
  ai_integration: z.strictObject({ selectedHost: z.string() }).partial(),
  // A collection the host used to key by e-mail is a LIST of keyed entries:
  // a record keyed by any string is an open place.
  team_setup: z
    .strictObject({ invites: z.array(z.strictObject({ email: z.string(), phone: z.string().nullable() })) })
    .partial(),
  // A first-visit flag carries no data at all.
  config_store: z.strictObject({}),
};

createApiOnboarding({ db, messages, featureKeys, dataSchemas }); // the package refuses per key
export const onboardingBody = onboardingPatchBodyOf(dataSchemas); // the host route's body schema
```

`onboardingPatchBodyOf` is the discriminated union `{ op: 'save', status?, step?, data? }` |
`{ op: 'dismiss' }` | `{ op: 'reset' }`, every member strict. The body cannot know which
feature it is for (the key is in the path), so `data` accepts any declared feature's shape
and the server's per-key check narrows it to the right one. The body is closed exactly when
every schema in the map is.

**Stored rows are never re-validated.** Only the incoming patch is checked, so progress
saved before a schema existed — or under an old shape — still reads back as stored. A host
that changes a field's shape (a record keyed by e-mail becoming a list) writes the new field
from then on and keeps reading the old one until its rows are rewritten; dropping the old
reader is its own later release.

Opt-in throughout: without `dataSchemas` every key takes any JSON object, as before, and a
key missing from the map stays open.

## Minimal host (Hono)

```ts
import { onboardingRouter } from '@12-apps/onboarding/hono';
import type { OnboardingPrisma } from '@12-apps/onboarding/server';

const onboarding = onboardingRouter({
  db: async () => (await getPrismaClient()) as unknown as OnboardingPrisma,
  featureKeys: ['ai_integration', 'payments'],
  resolveActor: async (c) => {
    const { tenantId, grant } = await requireTenantAdminBySlug(c.req.param('tenantSlug'));
    const userId = grant.userId || (await requireSessionUser()).userId;
    return { userId, clientId: tenantId };
  },
});

app.route('/api/admin/:tenantSlug', onboarding.router);
```

## Minimal host (React)

```tsx
import {
  OnboardingProvider,
  createOnboardingApiStore,
  fetchOnboardingState,
} from '@12-apps/onboarding';

const apiBase = `/api/admin/${tenantSlug}`;
const store = createOnboardingApiStore({ apiBase, featureKey: 'ai_integration' });
const initialState = await fetchOnboardingState({ apiBase, featureKey: 'ai_integration' });

<OnboardingProvider featureKey="ai_integration" store={store} initialState={initialState}>
  <GuidedSection … />
</OnboardingProvider>
```

## Phase B — adopting into a host that ALREADY has the table (the origin host)

**Nothing to baseline.** Every statement in the package migration is guarded
(`CREATE TABLE IF NOT EXISTS`, `CREATE [UNIQUE] INDEX IF NOT EXISTS`, and a
conrelid-scoped `DO` block for the status CHECK, which has no `IF NOT EXISTS`
form), so applying it to a host that already has `onboarding_states` changes
nothing and exits 0 — no `prisma migrate resolve --applied` step, and no risk of
a green deploy that skipped a schema change. The columns, defaults, indexes and
the CHECK are the origin host's `20260715180000_add_onboarding_state_mcp_connection`
verbatim.

Two deliberate deltas to reconcile:

- **The FKs to `users` / `clients` are not in the package migration.** They are
  host vocabulary — this package cannot know the name of a host's user or tenant
  table. The origin host keeps its own `ON DELETE CASCADE` constraints; they are
  compatible with everything the package writes.
- **`mcp_connections` is not here.** The origin host's migration created both tables;
  the MCP half belongs to `@12-apps/mcp` and ships in its folder (12-23).

Then delete the host's own copies: the two route files, the onboarding schema
module, the repository binding, and `apps/admin/src/shared/onboarding-store.ts`
(replaced by `createOnboardingApiStore`).

## What deliberately did NOT move into the package

- **The superadmin funnel** (`GET /api/platform/onboarding`) — a cross-tenant,
  paginated platform view whose auth and pagination conventions are the host's.
  `repository.listOnboardingByStatus` is the per-tenant half it is built on.
- **Which features are guided, and their steps** — `GuidedStep[]` is content the
  host composes; the package renders it.
- **Server actions.** The origin host had both an action pair and these routes; only
  the REST surface moved, because an action is a framework's calling convention
  rather than part of this contract.

## Resumable tutorial journeys

Use the existing Wiring bindings. Supply the catalog to the server manifest's
`http.create` config (or to `onboardingRouter`). The host resolves the actor
and gates access. Register only journeys available to that audience.

```ts
const journeys = [{
  id: 'workspace-intro',
  version: 1,
  steps: [
    { id: 'overview', page: 'home' },
    { id: 'preferences', page: 'settings' },
  ],
}];
const api = onboardingServerManifest.http.create({ db, messages, journeys });
const surface = onboardingWebManifest.surface.create({
  apiBase, featureKey: 'workspace-intro', fetchImpl,
});
```

The web binding exposes a JourneyButton component alongside Provider and Section.
Create the surface once per authenticated scope. Mount it above page transitions.
The host supplies localized copy, target identifiers and navigation. Keep the
catalog and localized steps derived from the same stable IDs.

```tsx
<surface.JourneyButton
  id="workspace-intro"
  scope={JSON.stringify([tenantId, userId])}
  steps={[
    { id: 'overview', target: '#overview', title: t.overview, content: t.summary },
    { id: 'preferences', target: '#preferences', title: t.settings, content: t.help },
  ]}
  copy={{ ...tutorialCopy, start: t.start, resume: t.resume, retry: t.retry, skip: t.pause }}
  onError={reportError}
  prepare={async ({ page, id }) => {
    await navigateAndWaitForTarget(page, id);
  }}
/>
```

Use the UI release with TutorialOverlay.onNavigate and hasTutorialTarget.
The button defaults to the bound featureKey. A single binding can also launch
other registered journeys via the id prop. The optional prepare
callback may open a panel or navigate and must resolve when the target is ready.
Reject it on failure. On the web a missing selector also offers retry.
The required onError callback receives read, navigation, preparation and acknowledgement errors, even after unmount.
The overlay uses its skip control and Escape to pause. Closing the app leaves
an active checkpoint. Either state offers resume. Completion hides the launcher.
No tutorial runs automatically. A one-step journey works for a feature announcement.

### HTTP contract

When journeys are registered, mount two additional descriptors at
`/onboarding/journeys/:journeyId`. The Hono adapter mounts both automatically.

- GET returns `{ data: JourneyProgress }` with ordered step and page IDs,
  zero-based current index, status, version and distinct visitedPages.
- PATCH accepts `{ op, version, step }`. Send the current step ID
  from GET. For seen, the client can also echo expectedPages. The database
  must match the entire prior list, active status and step before the update.
  Operations are start, resume, seen, pause, previous, next, restart
  and complete. The response has the same shape as GET. The client saves the
  destination before opening it and acknowledges seen when the card is displayed.
  Restart moves an active tour to its first step and retains page history.
- Unknown IDs return 404, malformed or illegal transitions 400 and stale
  step/version pairs 409. Reload on conflict. Use one active controller per
  journey. A stale conditional write returns 409. The journey delegate requires
  Prisma createMany with skipDuplicates and updateMany with JSON equality.

Each version uses the package-owned OnboardingState under
`journey:<id>:<version>`, isolated by user and tenant. Reserve that prefix.
No additional migration is required for hosts already using this model.
Increment version for changed step semantics or a new announcement. Prior
versions remain stored. Hosts without journeys retain their original routes.

## Automatic tutorials per page

Opt in by registering `pageTutorials: [{ id: 'orders', version: 1, steps: ['queue', 'search'] }]`
in the server manifest's HTTP config. Expose its GET and PATCH descriptors at
`/onboarding/pages/:pageId` under the host's authenticated mount. Hono does this automatically.
The same conditional writes as journeys are required. Use the authenticated actor for both
routes, enforce the host's access policy and keep user or tenant identifiers out of the body.

The web manifest's bound `PageTutorial` takes the page ID (defaults to the binding's
feature key), version, scope (change on identity or tenant changes), localized TutorialSteps,
copy, onError and onMenuChange. Render it for the page lifetime, with a child function
that puts its controls inside the account menu. Keep the owner outside the conditional
menu. Use the host's own menu trigger and open state. After a skip, open that menu
and show its localized hint, resume control and acknowledgement button. Closing the
overlay via Escape has the same effect. Reset asks for confirmation, including after
completion. For delayed targets supply prepare(stepId). Publish the server catalog and
the matching localized steps together. Never attach a real submission to a teaching step.

A first visit automatically opens the entire current list. The first visible card stores
that list and its cursor. Subsequent entries offer resume without interrupting work.
Only IDs outside that original list and not yet acknowledged are announced, in catalog
order. An announcement is acknowledged on display, even without a click. Remaining
announcements survive dismissal. A reset enrolls the page in the current list and clears
its seen history. A new version invalidates stale clients but preserves progress. Keep
IDs stable across reordering and copy edits. A removed cursor falls back to the first
remaining step. Page keys are independent of legacy versioned multi-page journeys.
Use a new page ID for an unrelated tutorial.

GET returns page state including revision, status, current step, main steps, seen IDs
the full catalog, a paused announcement if present and pending updates. PATCH accepts exactly version, revision, op and step. The bound
client uses seen for a displayed main step, notice for the first pending update and
pause, resume, reset or complete for controls. The replay operation combines a reset
and its first visible step. After completion, pauseNotice and finishNotice manage the
dismissed announcement independently of the finished main tutorial. A stale write returns 409. Retry reads
current state. Detection happens on mount or a new version prop, without polling.
A host with a custom store and no apiBase must supply a pageClient.
