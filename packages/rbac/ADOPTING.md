# Adopting @12-apps/rbac

This package is a **plug-and-play authorization plugin** (12-13): one library,
reusable across repositories, exposing standardized surfaces. A host repo only
*points* at these surfaces — when the library updates, every host updates with
**no app changes**. The contract is the same one `@12-apps/report-builder` and
`@12-apps/payments-*` established.

## The standardized plugin surfaces

| Surface | Export | What the host does |
|---|---|---|
| **Core engine** | `@12-apps/rbac` | The framework-free PDP (`createRbac`), the contribution/composition API (`definePermissionContribution`, `composePermissions`), caveats, the governance validator (`validateGrant`) and the tenant-role-seed projection. The package declares the three permissions guarding its OWN surfaces (`RBAC_PERMISSIONS`) and ships no application catalog — you compose yours. |
| **Server** | `@12-apps/rbac/server` | Call `createApiRbac(config)` and mount the `routes` it returns — role CRUD, template overrides, `GET /permissions` and the whole team roster, with parsing, statuses, governance and the envelope inside. Also returns the **guard helpers** (`guards.requirePermission`, `getActorPermissions`, `visibleResources`, `listVisibility`), the grant governance and the stores, so every OTHER host surface authorizes through the same wiring. |
| **Hono** | `@12-apps/rbac/hono` | `const rbac = rbacRouter({ ...serverConfig, resolveActor }); app.route('/api/admin/:tenantSlug', rbac.router)`. A one-call mount; `hono` is an OPTIONAL peer, so importing the root or `/server` never resolves it. |
| **React** | `@12-apps/rbac/react` | Call `createWebRbac({ apiBase, catalog, copy })` and mount the `page` it returns (the roles + team screens behind the package's own tabs), or route `RolesScreen` / `TeamScreen` yourself — in which case `TeamScreen` takes `ownerRoles` as a REQUIRED prop (feed it `catalog.governance.ownerRoles`; it decides which rows hide "Desativar"/"Remover", and a default would show them on rows the server refuses). Pass the SAME catalog object the server mount got. `copy` is REQUIRED — every sentence the screens render is the host's; the origin host's pt-BR ships as the named `PT_BR_RBAC_WEB_COPY` pack. Built on the same `RbacProvider`/`useCan` context the package always shipped. |
| **React Native** | `@12-apps/rbac/react` | The same call and the same screens, through the `react-native` condition, with no router. Give `apiBase` an absolute address, a `transport` that carries your session, and `MemberScreen` its `userId`. Search and filters live in memory: see "React Native: the same admin screens" in the README. |
| **Coverage gate** | `@12-apps/rbac/coverage` | Your `rbac:coverage` script becomes a one-line call: `rbacCoverageCli({ appDir, exclusionsPath, rbacGuards, entitlementGuards })`. Name your OWN guard helpers — the gate greps your source for your identifiers, so there is no generic list to default to, and `rbacGuards: []` is REFUSED (an empty accept-list would make every file's verdict meaningless, and it used to make every file read as guarded). The CI workflow that shells out to the consumer's package script keeps working unchanged. |
| **Prisma** | `prisma/rbac.prisma` + `prisma/migrations/*` | Run `pnpm --filter @12-apps/rbac prisma:sync -- <host schema dir>` (or wire your own copy script): the partial is **COPIED** into the host's multi-file schema folder — never symlinked (a symlinked migration is silently skipped by Prisma; a symlinked partial dangles under `turbo prune`). Migrations are discovered structurally from the installed package's `prisma/migrations` by the host's plugin-migration sync. |

## Host wiring rules (the ones that bite)

0. **The host ASSEMBLES the catalog; the package contributes to it.** Each
   package that owns a guarded surface exports a contribution built with
   `definePermissionContribution(...)` declaring its own ids — including this
   one (`RBAC_PERMISSIONS`: `roles:manage`, `team:read`, `team:manage`). The
   host calls `composePermissions(...)`, binds its ROLE policy with
   `.withRoles({ roles, ownerRoles, leafOnlyRoles, platformOnlyRoles,
   roleLabels })`, and passes the ONE resulting `catalog` object to
   `createApiRbac` / `rbacRouter` / `createWebRbac`. No package imports a
   sibling to discover ids, and nothing registers itself globally —
   composition is an argument at one call site.

   **Do not annotate the contribution `: PermissionContribution`.** The
   factory's return type already IS that interface, carrying your ids as
   literals; the annotation widens them to `string`, and `PermissionOf`
   distributes over the sources, so ONE widened source collapses the whole
   catalog's union (`'a' | 'b' | string` *is* `string`) and every off-catalog
   permission type-checks again. The type argument is now mandatory for exactly
   this reason — write `satisfies PermissionContribution<string>` if you want
   the shape checked, since `satisfies` leaves the inferred literals in place:

   ```ts
   // ✗ silently erases every id in the composed catalog
   export const SHOP_PERMISSIONS: PermissionContribution = definePermissionContribution({…});
   // ✓ inferred — the literals survive
   export const SHOP_PERMISSIONS = definePermissionContribution({…});
   // ✓ checked, and the literals still survive
   export const SHOP_PERMISSIONS = definePermissionContribution({…}) satisfies PermissionContribution<string>;
   ```

   Two ids from two sources is an `RbacCatalogError`, in either order. So is an
   SoD counterpart nothing contributes, a spec and an `ids` list that name
   different sets (in EITHER direction), a role granting an unknown id, and a
   policy naming an unknown role. So is a spec that does not actually declare
   what its type says — no `kind`, or an `ownerMarker`/`separateFrom` that is
   not a boolean/list — which is what a catalog read from config or JSON can
   carry past the one place the compiler checked it. All at assembly, never
   during a decision.

1. **The host resolves WHO and WHERE; the package resolves WHAT THEY MAY DO.**
   `resolveActor` answers `{ tenantId, userId, isSuper }` — auth, tenant
   resolution and the platform allowlist are host vocabulary. Everything after
   that (memberships, roles, grants, governance) is read from the five tables
   the package owns. An impersonating host passes `permissionCeiling` (a set
   the resolved permissions are intersected with — it can only ever narrow)
   and forces `isSuper: false`.
2. **Identity crosses a directory port.** The roster needs an email and a name
   for a `user_id`; those live in the host's user table, so
   `directory.getUsers(ids)` hands them over by value. The roster's `q`
   keyword search needs `directory.searchUsers(q)`; omit it and the keyword is
   ignored (the filter simply doesn't narrow).
3. **Duck-typed DB, never a generated client.** `db` is a lazy provider of the
   structural `RbacDb` seam — a Prisma client satisfies it directly; the
   harness satisfies it with hand-written SQL. The argument shapes are CLOSED
   (documented in `src/server/db.ts`), so a non-Prisma host has a finite
   surface to fill.
4. **Billing stays outside.** The origin host's `POST /roles` entitlement gate
   (`team.custom_roles`) and the seat quota on member activation are answered
   in the host BEFORE the request reaches a descriptor. `resolveActor`
   receives no route identity, so a host gates by wrapping the mount per
   method+path — e.g. a tiny Hono middleware in front of the router:
   `app.on('POST', '/api/admin/:tenantSlug/roles', requireEntitlement(...))`
   registered before `app.route(...)`. The package must not learn about money.
5. **Invites are an optional port.** Accountless invites need a table and a
   signup hook this package does not own. Pass `invites: { invite,
   listPending, cancel }` to enable `POST /team` + invite rows in
   `GET /team/context`; without it those routes answer 501 and the packaged
   screen hides the affordance. The package reports `team.invite` /
   `team.invite_cancel` around the port calls; any richer trail of the port's
   own storage (acceptance at signup, expiry) is the port's to write.
   **`resend` is optional within it** (FUT-3165): give the port
   `resend(tenantId, inviteId)` and the roster offers "Reenviar convite" on a
   pending row (`invitesResendable` on the context says so); omit it and the
   entry never renders. The contract only the host can keep: scope by tenant
   AND pending (anything else is `not_found`), and write the new credential
   only once the mail has left, so `not_sent` leaves the previous link working.
   A resend reports `team.invite_resend`. It adds required keys an adopter
   composing its OWN copy must supply (the shipped packs carry all of them):
   `RbacMessages.inviteNotFound` and `inviteNotSent`; `RbacWebCopy`'s
   `teamScreen.inviteResentTitle`, `teamScreen.inviteResentBody` and
   `teamRowMenu.resendInvite`. A hand-written `RbacApiClient` (a test double)
   needs `resendInvite`.
6. **Audit is a sink, not a table.** Every write and every governance denial
   reports a `RbacAuditEntry` through `config.audit`, and the package FENCES
   every call — a throwing sink never turns the write (or a DENIAL) into a
   500. The flip side: the entry rides AFTER the transaction commits, so a
   crashed process can lose it. A host that needs an atomic, in-transaction
   trail keeps writing its own rows next to its data — the @12-apps/audit
   package (12-14) owns that seam.
7. **Route order is part of the surface.** `/team/context` and
   `/team/invites/:inviteId` are registered before `/team/:userId`; the Hono
   adapter mounts descriptors in array order. Another framework's adapter must
   preserve it.
8. **Seed roles at tenant creation.** Call `api.seedTenantRoles(tenantId)` in
   the host's tenant-creation transaction — idempotent (deterministic ids +
   `skipDuplicates`), derived from `config.tenantRoleSeeds`.
9. **Scope chains are config.** Flat tenants need nothing. An `org:` hierarchy
   passes `scopeParent` (synchronous) and `warmScope` (the async pre-load the
   sync walk reads from) — the origin host's client→org cache is the reference.
10. **Ownership moves under one lock.** Every `DELETE /team/:userId` and
    every revoke of an owner role decides INSIDE its own transaction, which opens with `lockTenantOwnership`: a read of the
    tenant's live owner-role rows, then a no-op UPDATE of each of them in id
    order (`kind` rewritten with its own value). Under READ COMMITTED a second
    such write waits for the first to commit, then reads what it wrote. An
    owner, for these rules, is an ACTIVE member whose `role` column names an
    owner role AND who holds a link to a live owner-role row. What that asks
    of the host:
    - A tenant with NO live owner-role row has nothing to lock: its writes run
      unserialised and the active column owners decide, as before this rule.
      Seed the owner roles per tenant (rule 8) to get the guarantee.
    - Once a tenant has an owner-role row, an owner who holds only the column
      (no link) counts as nobody: they cannot remove an owner or revoke their
      owner role, and they are not the owner who remains. Neither is a member who holds the
      link under a column naming another role. Before adopting, backfill a link
      to the owner-role row for every membership whose column names it.
    - Each of those writes updates the owner rows, so their `updated_at` moves
      and any host trigger on `roles` fires. Nothing in the package reads
      `updated_at`; a host trigger should skip a row whose values did not
      change.
    - A host path that moves ownership (a promotion is a move of ownership,
      and so is a transfer or a platform removal) calls
      `lockTenantOwnership(tx, tenantId, ownerRolesOf(config))` from `/server`
      as the FIRST write of its own transaction. Taken after the host has
      written a row, the lock can deadlock with a package write that holds it
      and waits on that row.
    - That transaction then calls NO package store method: the store opens its
      own transaction on another connection and waits on the host's lock,
      failing at the interactive-transaction timeout (Prisma's P2028), or
      hanging on a single-connection database such as PGlite.
    - A waiting write is bounded by that same timeout (5 s by default in
      Prisma), so a host transaction that holds the lock for longer turns the
      waiter into a 500. At REPEATABLE READ or SERIALIZABLE every revoke or
      removal that waits fails with a serialization error (40001) instead;
      these writes expect READ COMMITTED.
    - An invites port that grants an EXISTING account (`POST /team`) must
      never lower that member's owner role, and must decide that after
      `lockTenantOwnership` in the transaction that writes; or it runs the
      same rules itself.

11. **A condition of your own on a grant goes in `roleGrantCheck`.** Checked
    before the request reaches a descriptor, it lets two simultaneous grants
    both pass. The field has two steps:
    - `roleGrantCheck({ tenantId, userId, roleName })` runs once per grant,
      BEFORE the transaction. Answer `undefined` when this grant has no
      condition. Read here whatever needs a connection of your own: inside the
      transaction, on a single-connection database such as PGlite, that read
      waits on itself.
    - The `{ isolationLevel?, beforeWrite(tx, member) }` it answers runs INSIDE
      the transaction, once the member and the role were found and before the
      link is written. Throw to refuse: nothing is written or audited, and your
      error reaches your handler as thrown, with its own status. An unknown
      member or role is still a 404.
    - A check that COUNTS needs more than READ COMMITTED: ask for
      `isolationLevel: 'Serializable'` (every other write that changes the
      count must then be serializable too), or lock a row in `beforeWrite`.
      Under `Serializable` the loser of a race fails with 40001 (Prisma's
      P2034) and the package does not retry it. The callback only touches the
      database, so your `$transaction` binding may run it again: the check
      then counts the winner.
    - Your `RbacDb.$transaction` binding must forward its second argument.
      `(fn) => client.$transaction(...)` still type-checks and drops the
      level in silence.
    - The check covers this package's grant only. An invites port that grants
      an existing account writes on its own, and checks on its own.
    - A write that grants MANY store roles at once (the network save,
      `POST /network-team/accesses`, and `acceptNetworkInvite`) asks
      `roleGrantsCheck(grants, context?)` instead: ONCE per write, with every
      store role it newly gives, answering the same
      `{ isolationLevel?, beforeWrite(tx) }`. The network save hands
      `context = { places, memberships }`: the places exactly as your
      `network.places` answered them (by identity, so the extra columns your
      port selected ride along) and every membership at the network's stores,
      active or not, as the save read it. Count from them rather than reading
      them again; the invite's acceptance hands no context.
    - **`roleGrantsCheckIsolation`** (FUT-9038): set it (`'Serializable'`) when
      your network check COUNTS from that context. The save's reads of who
      holds what (memberships, links, `org:` grants, roles), its judging, the
      `roleGrantsCheck` call and the write then run in ONE transaction at that
      level, so the count and the write cannot be split by another save. It
      needs your chain transaction to bind `chainReads` (the chain's `role`,
      `roleAssignment` and `membershipRole` through `tx`, e.g. `{ role:
      tx.role, roleAssignment: tx.roleAssignment, membershipRole:
      tx.membershipRole }` on a Prisma transaction client): without it the
      save is refused with an error before it reads or writes anything. A
      binding that does not set the field needs no `chainReads`. What it
      costs:
      - every network save runs at that level while `roleGrantsCheck` is
        bound, not only the ones that grant;
      - under `Serializable` the loser of a race fails with 40001 (P2034) and
        the package does not retry it; the whole callback is re-runnable (it
        reads again), so your `$transaction` binding may retry it, or your
        handler answers the conflict;
      - `roleGrantsCheck` then runs INSIDE the transaction: read only the
        context, or through `tx` in `beforeWrite`. The tree and the viewer's
        permissions are read before it opens, but the judging calls
        `directory.getUsers` while it is open whenever a person new to the
        tree comes with only a revoke, on a save that is accepted as well as
        on one it refuses: on a single-connection database (PGlite, a pool of
        one) bind a directory that does not share that connection. The 422
        for a person whose user key does not exist names them after the
        rollback, outside the transaction;
      - the check's own `isolationLevel` is ignored on the save while the
        field is set (the invite's acceptance still uses it).

## The config, field by field

| Field | Required | Default | Notes |
|---|---|---|---|
| `db` | yes | — | lazy provider of the structural `RbacDb` seam (closed shapes in `src/server/db.ts`) |
| `catalog` | yes | — | `composePermissions(...).withRoles(...)` — the registry, the role templates, the governance catalog, the per-tenant seed rows and the label resolver, as ONE object |
| `directory` | yes | — | `getUsers(ids)`; optional `searchUsers(q)` (without it the roster's `q` is ignored) |
| `resolveActor` (hono) | yes | — | `{ tenantId, userId, isSuper }`; `null` → 401 |
| `assignableBaseRoles` | no | non-owner `roleTemplates` names | the system roles an invite may grant: ENFORCED on `POST /team` (its `role` and every system name in `customRoles`) before governance. `POST /team/:userId/roles` is judged by governance alone. It no longer guards a role swap — there is none (FUT-2440) |
| `customerRole` | **yes** | — | the membership excluded from the roster — `null` if this host has none, written out. No tenant role may be created with this name or renamed to it |
| `reservedRoleNames` | no | none | your other `memberships.role` values that are not templates (a tier for members with custom roles only, for example): refused with a 409 on create and rename. A role that already has the name keeps it and stays editable |
| `ownerRoles` | no | `catalog.governance.ownerRoles` | protected by the owner rules (disable, removal, revoke; see rule 10); set it only to NARROW that set |
| `gatePermissions` | no | `roles:manage` / `team:read` / `team:manage` | the permission ids gating each surface |
| `audit` | no | — | the fenced sink (see rule 6) |
| `roleGrantCheck` | no | every grant governance allows is written | your own condition on a grant, decided in its transaction (see rule 11) |
| `roleGrantsCheck` | no | every network save and acceptance governance allows is written | the same condition on a write that grants many store roles at once, handed what the save read (see rule 11) |
| `roleGrantsCheckIsolation` | no | the save reads, asks, then opens its transaction | the level of the network save's ONE transaction holding its reads, the check and the write; read only with `roleGrantsCheck` (see rule 11) |
| `invites` | no | — | the optional port (see rule 5) |
| `scopeParent` / `warmScope` | no | flat scopes | `org:` chains (see rule 9) |
| `scopeIsRoot` | with a `rootGrantOnly` permission and a `scopeParent` | only the global scope confers a root-only id | true only for a scope you KNOW has no parent (a fresh cache entry with no parent), never for an edge you have not read |
| `ownership` | no | none | entity-gate owner map for INSTANCE permissions |
| `expandAssignments` | no | identity | e.g. the origin host's sector → mesas expansion |
| `grants` | no | every decision reads the database | a host-kept copy of each subject's grants; pass `createEffectiveGrantsStore(...)` — see "Effective grants" below |
| `permissionsExtras` | no | `{}` | merged into `GET /permissions` (e.g. an entitlement snapshot) |
| `messages` | yes | — | every refusal the surface answers with — the host's words (pt-BR hosts pass `PT_BR_RBAC_MESSAGES` from `/server`), or `localeCopy(RBAC_MESSAGES)` to answer each caller in their own |
| `useLocale` (react) | no | none | your locale hook, so the permission and role LABELS follow the reader — see "If your readers do not share a language" |

**Three ROLE-NAME defaults were removed rather than translated**, because each
one failed OPEN when it was wrong for a host, and silently:

- `adminRoles ?? ['OWNER', 'ADMIN']` — a host spelling its tiers otherwise had
  every admin locked out (fails closed), and a host with a role that happens to
  be called `ADMIN` meaning something else had it let in. The field is now gone
  altogether: see "Who reaches the roster" below.
- `customerRole ?? 'CUSTOMER'` — the shell's staff gate then admitted every
  shopper, and the roster stopped excluding customers, so their names and
  e-mails appeared in a staff list.
- `ownerRoles ?? ['OWNER']` — a host whose owner role is `DIRECTOR` lost the
  last-owner invariant AND "only an owner removes an owner" outright.

`customerRole` is now REQUIRED. `ownerRoles` derives from the catalog the host
already composed (`catalog.governance.ownerRoles`), so the roster invariants
and the grant protection cannot name different sets by accident; pass
`ownerRoles` only to deliberately narrow it (the origin host protects grants for
`OWNER` + `SUPERADMIN` and runs the roster invariants on `OWNER` alone).

The remaining default (`gatePermissions`) is permission ids, not words, and a
second host overrides it in one line. `messages` stopped being a default with
the copy port: every sentence is the host's, and the origin host's ship only
as the named `PT_BR_RBAC_MESSAGES` pack. What
is NOT a default any more is the catalog: it used to be the origin host's, so a host
that passed its own registry to the server and said nothing to the browser got
a screen governed by a different application's policy. There is nothing to fall
back to now, and `catalog` is required on both halves.

**There is no platform-actor ROLE NAME.** The platform operator is an actor
the host resolved as `isSuper: true` with no `permissionCeiling`
(`platformActorOf`), and the flag alone is what recognises it: the package never
compares a membership role against a magic string, so a host may have a role
literally called `SUPERADMIN` meaning whatever it likes.

A caller with a `permissionCeiling` takes no owner role from anyone, even when
their own membership is an owner's: a removal and an owner-role revoke answer 403.

## Effective grants — one read per login, none after it

A person's whole RBAC is kept in `rbac_effective_grants` (migration
`20261029120000_rbac_effective_grants`, model `RbacEffectiveGrant`), one row
per person and scope (a tenant id, `GLOBAL` or `org:<id>`): the membership's
role and `active` flag, the role assignments with their permissions inline,
and every resource grant not yet ended, with its window.

- **The triggers decide nothing.** Every write to the five RBAC tables that can
  change a person's grants marks their row `stale` (inserting it stale when it
  is missing), bumps its `version` and calls
  `pg_notify('rbac_changed', <user id>)`. A role marks every row at its store; a
  template role or a `TRUNCATE` marks every row and notifies `*`. An UPDATE that
  moves no column the resolver reads (a membership's `updated_at`, a role's
  `published_version`) marks nothing.
- **The resolver recomputes.** `readEffectiveGrants` is one statement,
  `WHERE user_id = $1`. When a row is stale it runs `loadSubjectGrants` — the
  same rule the engine uses — and writes each row back only
  `WHERE version = <the version it read>`, so a change that commits during the
  recompute leaves the row stale for the next read. Three rules make that hold
  for every interleaving of requests:
  - every mark takes the next value of one sequence
    (`rbac_effective_grants_version_seq`), so a version is never seen twice,
    not even by a row deleted and created again;
  - the reader never deletes a row: a scope that now holds nothing is written
    back empty, under the same check;
  - the reader never inserts a row as current: a scope it did not read is
    inserted stale, for the next read to compute.
- **A computed row is trusted for 24 hours at most**
  (`EFFECTIVE_GRANT_MAX_AGE_MS`, `maxAgeMs` to change it). That is what bounds
  a mark that never came: a trigger disabled, a restore without triggers, a
  host table `derive` reads with no trigger of its own.
- **The table is complete.** The migration backfills a stale row for every
  person and scope holding anything, and every trigger inserts the row it
  marks, so a person with no rows holds nothing — answered by the same read.
- **Windows are judged by the clock**, on every question
  (`activeResourceIds`), never when the row was written: an expired grant is
  not honoured. The in-memory copy is also dropped at the next window boundary
  (`nextGrantBoundary`).

Wire it as the engine's `grants` port:

```ts
import { createEffectiveGrantsStore } from '@12-apps/rbac/server';

export const rbacGrants = createEffectiveGrantsStore({
  db: rbacDb,                                            // the same RbacDbProvider as config.db
  table: async () => (await getClient()).rbacEffectiveGrant,
  listen: (channel, handlers) => listenOnItsOwnConnection(channel, handlers),
  derive: async (subject, grants, now) => [],            // optional: host-derived resource grants
  onError: (message) => log.error(message),
});
// config.grants = rbacGrants; the audit role stamp: rbacGrants.membershipRole(userId, tenantId)
```

The store keeps each person in process memory after the first question, and
drops them on their notification, everyone on `*`, a listener drop or a
reconnect, and anyone at the backstop (10 minutes) or the next window boundary.
Nothing is kept while the listener is down — before it first starts, and from a
reported drop until the reconnect; a listener that cannot start is retried
after 30 seconds. A load a notification overtook is not kept. The backstop only
bounds one process's copy without a notification; a mark that never reached
the table is bounded by the 24-hour row age above.

**Derived grants.** `derive` adds resource grants computed from the host's OWN
tables while a person is recomputed (the origin host derives a waiter's tables
from the sectors their open shift covers). They are stored and windowed like
any other grant. The host's migration must mark the person stale from each
table `derive` reads, with the package's function:

```sql
CREATE TRIGGER shifts_rbac_grants_stale AFTER INSERT OR UPDATE OR DELETE ON shifts
  FOR EACH ROW EXECUTE FUNCTION my_mark_shift_owner();  -- calls rbac_grants_mark(user_id, client_id)
```

Otherwise a derived grant outlives its source until the 24-hour row age.
`rbac_grants_mark(user, scope)` and `rbac_grants_mark_scope(scope)` are the two
functions a host trigger may call.

**A host that already notifies `rbac_changed` from its own triggers** keeps
working through the upgrade (the payloads are the same) and drops its own
triggers once the package's are in.

## Phase B — adopting into a host that ALREADY has these tables (the origin host)

The package migration unconditionally `CREATE TABLE`s the five tables, so a
host whose schema already carries them must **baseline** it rather than run
it: after the plugin-migration sync copies
`20260812120000_add_rbac_tables` into the host's migrations folder, mark it
applied (`prisma migrate resolve --applied 20260812120000_add_rbac_tables`)
before the next `migrate deploy`. Then reconcile the deliberate deltas:

- **CHECK constraints are dropped.** The origin host's `memberships_role_check`
  and `roles_kind_check` are host vocabulary; the package enforces the base
  role in code (`assignableBaseRoles`) instead. Keep the host CHECKs — they
  are compatible with everything the package writes.
- **Two partial indexes are required.** `resource_assignments_active_unique_idx`
  and the `WHERE valid_to IS NULL` form of the `(user_id, resource_type)` read
  index ship in the package migration; the origin host already has both, so the
  baseline covers them.
- **`DELETE /roles/:id` archives** — the same behaviour the origin host's route has
  through entity-lifecycle, but WITHOUT drafts/versions/approvals (12-17). The
  host keeps its lifecycle routes mounted for those until 12-17 lands.
- **The permissions endpoint**: pass `permissionsExtras` to keep serving the
  entitlement snapshot beside the permission set (FUT-131's one-round-trip
  contract).

## The endpoints

Mounted under whatever prefix the host chooses (the origin host uses
`/api/admin/:tenantSlug`). Every gate is a PERMISSION (FUT-3661): there is no
admin tier any more, so a custom role holding `team:manage` invites and a role
holding only `team:read` opens the roster read-only. The membership tier is
still READ where the owner rules need it (removal, disable, revoke) and never
refuses on its own. A soft-disabled member ("Desativar") resolves no
permissions, so every gate refuses them.

| Method | Path | Gate | Answers |
|---|---|---|---|
| GET | `/roles` | `roles:manage` | `{ data, pagination }` — `q`, `kind_in` (comma-sep), `sort`, `page`/`pageSize` |
| POST | `/roles` | `roles:manage` + governance | `{ data: role }`, 409 duplicate/reserved name, 400 governance |
| PATCH | `/roles/:id` | `roles:manage` + governance | `{ data: role }`, 404 stale/foreign id |
| DELETE | `/roles/:id` | `roles:manage` | `{ data: { status: 'deleted' } }` — an ARCHIVE (`archived_at` stamped): grants stop at once, the row and its member links survive for a restore surface (12-17); repeat is 404 |
| PUT | `/roles/templates/:name` | `roles:manage` + curated governance | `{ data: role }` (copy-on-write override) |
| DELETE | `/roles/templates/:name` | `roles:manage` + curated governance | `{ data: { status: 'reset' } }` (idempotent) — governance judges the SEED the reset would write, so a resetter can never restore a permission they do not themselves hold |
| GET | `/permissions` | holds at least one permission here (or platform operator) | `{ data: { permissions, ...permissionsExtras } }` |
| GET | `/team` | `team:read` | `{ data, pagination }` — `q`, `role_in`, `status_in`, `sort`, paging |
| POST | `/team` | `team:manage` + invites port | `{ data: { status: 'added' \| 'invited' } }`, 501 without the port. Any number of roles: `role` (first system role, optional) + `customRoles` (every other role, system or custom); each system role must be in `assignableBaseRoles`; the port grants ALL of them additively |
| GET | `/team/context` | `team:read` | custom roles by member (each entry's own `customRoleNames` says which of its `roles` are the tenant's own, archived ones included; absent when a role row answers no `kind`), assignable roles, pending invites, `invitesEnabled`, `invitesResendable`, `customRoleNames` (the assignable roles that are the tenant's own; absent when a role row answers no `kind`, and the role dialog then reads a tier's name as held) |
| GET | `/team/:userId` | `team:read` | member detail, 404 reveals nothing; `customRoleNames` names which of its `customRoles` are the tenant's own, absent when a role row answers no `kind` |
| DELETE | `/team/:userId` | `team:manage` (owner rules inside) | `{ data: { status: 'removed' } }` — an owner's removal counts ACTIVE owners only, decided inside the write |
| PATCH | `/team/:userId/status` | `team:manage` | enable/disable; owner never disabled (TOCTOU-safe) |
| POST | `/team/:userId/roles` | `roles:manage` + governance | grant one more role — system or custom, any number per member (idempotent) |
| DELETE | `/team/:userId/roles/:role` | `roles:manage` | revoke (idempotent); an owner role the member holds follows the removal's owner rules |
| DELETE | `/team/invites/:inviteId` | `team:manage` + invites port | cancel a pending invite |
| POST | `/team/invites/:inviteId/resend` | `team:manage` + `invites.resend` | mail a pending invite a fresh link: `{ data: { status: 'resent', email } }`; 404 (`inviteNotFound`) when no longer pending, 502 (`inviteNotSent`) when the mail did not leave, 501 without `resend` |
| GET | `/network-team` | `team:read` at some place of the network (judged per place) | mounted only with the `network` and `levels` ports; `view=person` (default) or `view=place`: each access at its origin, the people from above a place counted, nearest first |
| POST | `/network-team/accesses` | `team:manage` at each place written (judged per place) | `{ validateOnly?, people: [{ userId, grant, revoke }] }`, one act: all or none (422 with a `path` per problem), see "The network team" below |
| GET | `/store-chain` | `team:read` at the store | mounted only with the `network` and `levels` ports; a store's Equipe and Papéis "Da rede": the store and the places above it, the network's roles and the store's own, who works here through an access above, who also works elsewhere, and whom to ask about a chain role; `null` for a store in no network. The host's endpoint adds its own gates (a flag, the root's plan); react's `createStoreChainPort(apiBase, transport)` reads it and writes a store's own role through `/roles` |


## The network team (FUT-8305)

Bind `network: { places, messages }` (the host's tree, `RbacNetworkPort`) next
to `levels` and two routes mount. An access is a role at a place: at a store it
is a membership link, at a group or the network root an `org:<id>` grant whose
role resolves by the chain rule (the live role at the place, else the root's).

- **One act.** A save is judged whole before anything is written, then written
  in one transaction with bulk statements: missing store memberships
  (`membership.createManyAndReturn`, skipDuplicates), the links, the `org:`
  grants, and the removals. One audit event per access changed; the enrolment
  has none. Bind `auditBatch(tx, entries)` and the save hands it every event
  inside its own transaction (one statement, e.g. `auditLog.createMany`, for
  any number of changes; a failed audit write rolls the save back). Unbound,
  the events go one by one through `audit` after the commit, one statement
  each.
- **The seam it needs (4.43).** The host db answers
  `membership.createManyAndReturn` (the enrolment returns its rows, so no
  read-back); the chain db's `membershipRole.findMany` takes
  `CHAIN_LINK_SELECT` with a store filter (`membership.clientId: { in }`) and a
  live-role filter (`role: { archivedAt: null }`), and its `role.findMany` takes
  a list of ids (`id: { in }`). Each is one statement: keep the selects flat, as
  a nested `{ relation: { select } }` is one statement per relation in Prisma.
- **Enrolment.** Giving a store access to a person with no membership at that
  store enrols them there. Taking their last store access off removes the link
  only; the membership stays (removal is `DELETE /team/:userId`). People who
  do not exist yet are invites, not this route.
- **A person's existence is the write's check (FUT-8306).** The save reads no user
  before it writes: a person the tree already holds has a user row, and a
  newcomer is checked by the user foreign key of the membership or grant the
  write inserts. The host's tables must keep those keys named
  `memberships_user_id_fkey` and `role_assignments_user_id_fkey` (Prisma's
  defaults); the violation (P2003 through the driver adapter) rolls the whole
  save back, and only then is `directory.getUsers` read, to answer 422
  `unknownPerson` at `people.<i>.userId`. Any other error reaches the host as
  it is. `validateOnly` with a newcomer runs the same write and rolls it back,
  so a check never answers ok for a person who does not exist.
  A membership a store deletes while a save links it fails the link's
  `membership_roles_membership_id_fkey`: the save rolls back and answers 409
  `staleTeam`. One the store disables meanwhile keeps the link, which grants
  nothing while the membership is inactive.
  A store access for a person whose membership there is disabled is refused
  (`memberDisabled`, the whole save 422s): turning them back on is the store's
  call, never a side effect of the network save.
- **Owner roles follow the store, no wider.** Nobody gives an owner role
  through the network team, owner or platform, at any level: it is refused
  exactly as `POST /team/:userId/roles` refuses it (`checkOwnerProtected`,
  `governance.ownerProtected`). Taking one off a store runs the store's own
  rules under its ownership lock (only a counted owner of that store or the
  platform, never the last owner); at the network root the last owner stays
  (`lastNetworkOwner`). Ownership moves remain the host's (see the owner lock
  above).

## A store joins, leaves or founds a network (FUT-8308)

Three functions, one per tree event. Each is a set of bulk statements, all or
nothing, and nobody's permissions at the store change: a person keeps every
link to the same role row, or gets a link to a copy with the same permissions.
They add no resolution rule and clear no cache (the RBAC triggers mark what
they touch).

**Run them in the transaction that moves the tree.** Each has an `…InTx(tx,
input)` form taking the host's chain transaction; the plain form opens one of
its own. A role move committed without its tree move strands the store's
people (R-P13 before the store sits under the root leaves its CUSTOM roles
out of reach), so the host does both in one transaction:

```ts
await prisma.$transaction(async (tx) => {
  await moveStoreUnder(tx, storeId, rootId);            // the host's tree
  const { renamed } = await rolesOnStoreJoinInTx(chainTx(tx), input);
  await remapRoleRows(tx, { renamed });                  // see the list below
});
```

**SYSTEM roles never move and are never renamed.** The owner role and every
ready tier role (the ones a host derives a member's tier from by exact name at
the store: `membership_tier`, a seat count, owner checks) stay at the store,
with their names and ids, in all three events. Only CUSTOM roles are renamed or
move up, and a leave's copies are CUSTOM and unlocked, so they bring no tier,
seat or ownership.

| function | what happens to the store's roles | statements |
|---|---|---|
| `rolesOnStoreJoin(db, { storeId, rootId, storeName, ownerRoles })` | the store's unlocked rows become `one_store` (a locked row, the owner role, is never written: the host's `roles_locked_guard` refuses any change to it, its level included); each CUSTOM one whose name a root `every_store` role uses (any case, changed or not) is renamed in place to `<role> (<storeName>)`, then `(<storeName> 2)`…, ids and links kept; SYSTEM, locked and owner roles keep their names | 3, or 4 with renames |
| `rolesOnStoreLeave(db, { storeId, rootId, networkName, ownerRoles })` | the store gets its own copy of each live root `every_store` role as it is that day, CUSTOM and unlocked, and its links move to the copies (management roles stay behind); no store row ever stands for a network role and nothing at the store is renamed: a copy keeps the network role's name unless a store row (archived ones included) holds it or it is an owner role's, then it is `<role> (<networkName>)`, then `(<networkName> 2)`…; the store's own roles keep their rows and its unlocked ones become `every_store` (a locked row keeps its level) | at most 8 |
| `rolesOnNetworkFromStore(db, { storeId, rootId })` | the store's CUSTOM, unlocked rows move to the new root whole, ids kept, as `every_store`; its SYSTEM and locked rows stay at the store, the unlocked ones as `one_store` (a locked row keeps its level); refused (`NETWORK_HAS_ROLES`) when the root holds a role | 3 |

- **Bind `renameRoles` (only a join that renames needs it).** The chain
  tx's optional `renameRoles(renames)` is one set-based statement,
  `UPDATE roles SET name = v.name FROM (VALUES …) AS v(id, name) WHERE roles.id = v.id`,
  returning the row count. Unbound, a join that has a role to rename is
  refused with `RbacRoleMoveError` code `RENAME_NOT_BOUND` before anything is
  written; a join with nothing to rename runs. A leave never renames.
- **A leave's `copies` holds every network → store pair** (`from`: the
  network role's id, `id` and `name`: the store's copy), one per live root
  `every_store` role, linked at the store or not. Remap every host row from
  it; no other pair exists.
- **Host rows the host remaps in the same transaction**, from the result:
  - pending invites that hold a role by name: a join's `renamed` (`from` →
    `to`) at the store, and an R-P13 move (the moved CUSTOM roles now belong to
    the root), or the invite resolves no role;
  - `ServiceCommissionShare (clientId, roleId)` at the store: after a leave,
    each row on a network role id moves to the copy's id (`copies`: `from` →
    `id`, every pair);
  - `ReportDefinition.visibilityRoles` at the store: the same names and ids,
    from `renamed` and `copies`.
- **People from above lose a store that leaves** when the host moves it out of
  the tree: their `org:` grants are judged against the tree at each resolve.
- **A store born inside a network** is still seeded its SYSTEM roles, the
  owner role included (its keeper is invited as owner by name); only the
  CUSTOM tenant roles are not seeded: it reaches the network's by the chain
  rule.
- **Not moved:** grants in `role_assignments` keyed by the store's role name
  (the package writes none at store scope); identical roles are renamed, not
  merged into the network's, since a role's host rows (its commission shares)
  would have to move with it.

## Minimal host (Hono)

```ts
import { rbacRouter } from '@12-apps/rbac/hono';
import { PT_BR_RBAC_MESSAGES } from '@12-apps/rbac/server';
import {
  composePermissions,
  RBAC_PERMISSIONS,
  type PermissionOf,
} from '@12-apps/rbac';
import { SHOP_PERMISSIONS, SHOP_ROLES } from './authz/permissions';

// Assembled ONCE, and shared with the React mount below.
export const CATALOG = composePermissions(
  RBAC_PERMISSIONS,        // this package's own roles/team surface
  SHOP_PERMISSIONS,        // your domain (and any other package's contribution)
).withRoles({
  roles: SHOP_ROLES,
  ownerRoles: ['OWNER'],
  // Both REQUIRED, `[]` included: each only ever REMOVES something, so an
  // omitted set and a stated empty one are indistinguishable at runtime.
  leafOnlyRoles: ['MANAGER'],
  platformOnlyRoles: [],
});
export type ShopPermission = PermissionOf<typeof CATALOG>;

const rbac = rbacRouter({
  db: async () => prisma,                    // structural RbacDb
  catalog: CATALOG,
  customerRole: null,                        // this host has no customer tier
  messages: PT_BR_RBAC_MESSAGES,             // required: the wire's sentences are yours
  directory: {
    getUsers: (ids) => users.byIds(ids),
    searchUsers: (q) => users.searchIds(q),
  },
  audit: (entry) => auditLog.write(entry).catch(() => undefined),
  resolveActor: async (c) => {
    const session = await readSession(c);
    if (!session) return null;
    const tenantId = await tenantIdBySlug(c.req.param('tenantSlug'));
    return { tenantId, userId: session.userId, isSuper: session.isSuper };
  },
});

app.route('/api/admin/:tenantSlug', rbac.router);
// rbac.guards / rbac.engine / rbac.seedTenantRoles are the same wiring for
// the rest of the host's surfaces.
```

## Minimal host (React)

```tsx
import { createWebRbac, PT_BR_RBAC_WEB_COPY } from '@12-apps/rbac/react';
import { CATALOG } from './authz/catalog';

const { page: RbacAdmin } = createWebRbac({
  apiBase: `/api/admin/${tenantSlug}`,
  catalog: CATALOG,   // the SAME object the server mount received
  // Required: the surface's sentences are the host's. The pack is the origin
  // host's exact copy, chosen here by name rather than inherited by silence.
  copy: PT_BR_RBAC_WEB_COPY,
});
// <RbacAdmin /> renders Papéis + Equipe; or take RolesScreen / TeamScreen
// individually and put them behind your own routes.
```

The catalog is shared rather than re-declared on purpose: the picker's groups,
its labels, its owner markers and its SoD pairs must be the ones the endpoints
enforce, and one assembly is the only arrangement in which they cannot drift.

## What deliberately did NOT move into the package

- **Entity-lifecycle wrapping of role writes** (drafts / versions / restore /
  approvals) — that surface belongs to `@12-apps/entity-lifecycle` (12-17).
  The package does plain CRUD with soft-delete-aware reads (`archived_at` is
  respected everywhere it grants).
- **Seat quotas and plan entitlements** — billing (host). One that a role
  grant must respect plugs into `roleGrantCheck`, and on the network's writes
  into `roleGrantsCheck` (rule 11).
- **Invite storage and the signup hook** — the optional invites port.
- **The impersonation machinery** — 12-24; the ceiling seam here is its
  attachment point. A `permissionCeiling` is authoritative: an actor carrying
  one is never the platform operator, in the guards, the shell's staff gate
  and the owner rules alike, even if the host forgot to force `isSuper` off.
- **The member PROFILE page** (`member-details-tab`, `member-role`,
  `member-since`, `member-last-login`, `member-custom-roles` in the origin host
  admin). `GET /team/:userId` returns all of its data; the screen itself did
  not move. Same for the loading/error/status test ids of the DataViews grids
  — the packaged screens render plain tables.

## The role swap is gone — `PATCH /team/:userId` (FUT-2440)

A member's roles are granted and revoked one at a time: `POST /team/:userId/roles`
and `DELETE /team/:userId/roles/:role`. There is no "set the member's role" write
any more. The swap that `PATCH /team/:userId { role }` ran unlinked the member's
HIGHEST role whatever else they held, so a member holding two roles lost the one
nobody asked to revoke. What went with it, and what a host does instead:

| removed | instead |
|---|---|
| the `PATCH /team/:userId` route (no descriptor, so no adapter mounts it) | `POST /team/:userId/roles` to add a role, `DELETE /team/:userId/roles/:role` to take one |
| `TeamStore.setMemberRole` | `grantCustomRoleToMember` / `revokeCustomRoleFromMember` |
| `RoleWireSchemas.setMemberRoleBody` | `grantMemberRoleBody` |
| the MCP tool `setMemberRole`, `setMemberRoleBodyOf` from `/mcp`, and `RbacMcpVocabulary.assignableRoles` (only that tool read it) | the `grantMemberRole` and `revokeMemberRole` tools |
| `RbacApiClient.setMemberRole` (`/react`) | `grantMemberRole` / `revokeMemberRole` |
| `RbacMessages.onlyOwnerDemotesOwner` | nothing: the owner rules on a revoke and a removal answer `onlyOwnerRemovesOwner` and `lastOwner`, unchanged |
| the `team.role_set` audit action | `team.role_grant` / `team.role_revoke`; a host keeps its label only for historic rows |

`assignableBaseRoles` stays, and now governs one write: the system roles an invite
(`POST /team`) grants.

## Migrating from 2.x to 3.0.0 — the catalog left the package

`@12-apps/rbac` **2.0.0 is on npm and still contains all of it**: one
application's permission catalog and role matrix (62 permission ids, eight role
templates, its governance, SoD pairs, leaf-only and platform-only role lists,
its tenant role seeds and its permission union), every one exported under the
origin host's own name — the 2.x tags' copy of this file spells the exact
export names out. **3.0.0** is the release that removes them — along with
`createWebRbac`'s habit of falling back to them — so a consumer pinned to
`2.0.0` bumps to `3.0.0` and rewrites the call sites below in the same change.
(The `1.x` this section used to name was wrong on both ends: the catalog
survived 2.0.0, and the removal ships as the NEXT major.)

**A deprecation shipment was the alternative and it was rejected**: keeping
those exports for one more minor would have kept the thing this release exists
to remove, on an unbounded timeline, for exactly one consumer — one that pins
EXACT versions and therefore cannot be surprised by a major. The pin is the
insulation; a `@deprecated` tag is not.

| 2.x | 3.0.0 |
| --- | --- |
| the host-branded permission catalog constant | your own `definePermissionContribution(...)`, composed with `RBAC_PERMISSIONS` |
| `DEFAULT_ROLE_TEMPLATES` | your own `RoleDef<P>[]`, passed to `.withRoles({ roles })` |
| the host-branded governance constant | `CATALOG.governance` |
| the host-branded SoD-pairs constant | `separateFrom` on the declaring permission |
| the host-branded leaf-only-roles list | `.withRoles({ leafOnlyRoles })` — now REQUIRED, `[]` included |
| the host-branded platform-only-roles list | `.withRoles({ platformOnlyRoles })` — now REQUIRED, `[]` included |
| the host-branded tenant-role-seeds factory | `CATALOG.tenantRoleSeeds` |
| the host-branded permission union type | `PermissionOf<typeof CATALOG>` (the type argument is not optional) |
| `CLIENT_CAPABILITIES` | a host constant — it was never a role assignment |
| `config.permissions` / `roleTemplates` / `governance` / `tenantRoleSeeds` | `config.catalog` |
| `createWebRbac({ apiBase })` | `createWebRbac({ apiBase, catalog, copy })` |
| `RbacLabelOverrides` (from `@12-apps/rbac/react`) | `RbacLabelVocabulary`, from the ROOT barrel `@12-apps/rbac` — see below |
| the host-branded guard-name lists | required `rbacGuards` / `entitlementGuards` options |
| `adminRoles` / `customerRole` defaults | `customerRole` is a REQUIRED config field (`null` for a host with no customer tier); `adminRoles` is gone — the roster asks `team:read` / `team:manage` |
| `DEFAULT_MESSAGES` and the screens' compiled-in pt-BR | REQUIRED `messages` (server) and `copy` (react); the origin host's words ship as the named `PT_BR_RBAC_MESSAGES` / `PT_BR_RBAC_WEB_COPY` packs |
| `ownerRoles` default `['OWNER']` | derived from `catalog.governance.ownerRoles`; pass it only to NARROW that set |
| `PermissionContribution` (bare) | `PermissionContribution<P>` — the `= string` default is gone; prefer no annotation at all |

**The label type also changed SUBPATH, not just name.** `RbacLabelOverrides`
was exported from `@12-apps/rbac/react`; `RbacLabelVocabulary` is exported from
the root barrel only (`src/react/index.ts` exports no vocabulary type). A
consumer that follows the rename literally and leaves the import path alone
gets a compile error the table would not have predicted:

```ts
- import type { RbacLabelOverrides } from '@12-apps/rbac/react';
+ import type { RbacLabelVocabulary } from '@12-apps/rbac';
```

The pt-BR label dictionaries left with the catalog too: the words `Produtos`,
`Mesas`, `Cozinha` and `Comprador` describe a restaurant, not authorization.
The label COMPOSER stayed, unchanged in behaviour — labels are still built from
a permission's colon-separated segments, and an unlabelled segment still falls
back to its raw text, so a permission nobody has translated renders
untranslated rather than disappearing. Ship your vocabulary in your
contribution's `labels`, and your role names in `.withRoles({ roleLabels })`.
This package keeps only its own two domains (`Papéis`, `Equipe`).

### If your readers do not share a language

**The invite NOTICE too.** `createTeamInvitedBlueprint` takes a table or a
resolver, and calls it inside `generate` — at the moment the recipient is
known, never when you build the blueprint. `TEAM_INVITED_COPY` in `/server` is
the pt-BR/en-US pair; hand it over as `localeCopy(TEAM_INVITED_COPY)`.

The reader is the INVITEE, not the administrator who sent the invite, so the
tag arrives on the blueprint's context — off the recipient — rather than from
anything ambient. Your notifications runtime supplies it (`@12-apps/notifications`
reads it from `getContact`); pass nothing and the blueprint answers with its
default exactly as before.

### If your readers do not share a language

All three of those fields — a contribution's `labels`, the policy's
`roleLabels`, and the policy's `roleDescriptions` — take a vocabulary **or a
resolver**: `localeCopy(MY_LABELS)` from `@12-apps/i18n`, or any
`(ctx) => vocabulary`. The words are wholly yours, so the pt-BR/en-US pair lives
beside them; this package ships a pack only for the two segments it owns, and
those ride `RbacWebCopy.permissionLabels`.

`roleDescriptions` is the newest and the one that needs a word of its own,
because a `RoleDef` already carries a `description`. That one is what
`tenantRoleSeeds` WRITES into each tenant's row, so it is fixed at seed time in
whichever language your matrix is written in, and it is what a tenant replaces
when they override a seeded role. `roleDescriptions` is read per reader instead,
and the roles list prefers it only while the stored row still says what the seed
said — so a store that wrote its own sentence keeps it, in every language.
Omitting the field changes nothing: the list falls back to the stored
description.

That is why `GET /roles` answers with two pairs. `name`/`description` are the
STORED values and stay what a write is keyed on; `displayName`/`displayDescription`
are the same row resolved for the request's own locale, and are what the grid,
its search box and its name sort all operate on. A host serving that endpoint
itself may omit the display pair, and the screens fall back to the stored one.

The resolver is **not** called when you compose. It travels through the merge
and is asked where a label is about to be rendered, because a catalog is
composed once per PROCESS — your `CATALOG` is a module-scope singleton your API
routes and your screens both import, so composing IS boot. Read it through the
accessor, never off the field:

```ts
import { labelsOf } from '@12-apps/rbac';
import { createRbacLabels } from '@12-apps/rbac/react';

const labels = createRbacLabels(labelsOf(CATALOG, locale));
```

`catalog.labels` is a function; reaching it as a value is a runtime
`TypeError`, not a compile error, which is why the accessor exists.

For the packaged screens, pass `useLocale` to `createWebRbac` — your own hook
(`useLocale` from `@12-apps/i18n/react` is one line). It is a hook rather than a
tag because the surface is built once, in a `useMemo` keyed on the tenant: its
members are component TYPES, so a tag would be the language that was true when
the tenant was last switched. Omit it and the screens render exactly the words
your catalog contributed, as before.

The ids and the specs are untouched by any of this, deliberately. An id is a
value the wire carries and `kind` decides whether the entity gate runs after
RBAC — a vocabulary that could translate either would make authorization itself
depend on who is reading.

Nothing about the DB changes: the five owned tables, their migrations and the
`roles.permissions` string codec are untouched, so 3.0.0 is a code migration
with no data migration behind it.
