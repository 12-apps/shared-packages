# Adopting @12-apps/tenant

Two halves, one factory each, one config object each. Nothing is optional.

```ts
// backend
import { createApiTenant } from '@12-apps/tenant/server';
import { mountTenant } from '@12-apps/tenant/hono';

const tenant = createApiTenant({ statuses, ids, copy, port }); // + tree, inheritance, slugs, lifecycle: each opt-in
mountTenant(app, tenant); // mounts nothing: hosts keep their own route modules

// frontend
import { createWebTenant } from '@12-apps/tenant/react';

const tenantUi = createWebTenant({ statuses, ids, copy });
```

Both keep a deep-frozen COPY of the data parts (statuses, ids, copy): your own
objects are never frozen, and changing them after startup changes nothing.
Both throw a `TenantConfigError` at startup when a piece is missing or bad. Its
`key` is the dotted path (`ids.refusals.gone`, `copy.locales.pt-BR.closeWarning`,
`port.timeZone`), and its message says what is wrong with it.

## 1.0 — the contract, the port and the tables

Adopting this release changes no behaviour: the factories validate and hand back
readings, and the two new tables are created empty and read by nothing.

### The status set

```ts
const statuses = {
  all: ['ACTIVE', 'CLOSING', 'CLOSED', 'SUSPENDED', 'PENDING'], // every value your row may hold
  active: 'ACTIVE',
  closing: 'CLOSING',
  closed: 'CLOSED',
  closableFrom: ['ACTIVE', 'SUSPENDED'], // the statuses a close may start from
};
```

`all` lists every status, not only the ones the package acts on: the package
leaves any other status alone and never assumes there are none. The three roles
must be distinct and listed in `all`. `closableFrom` is non-empty, listed in
`all`, and never names `closing` or `closed`; a close records the status it
started from (`prior_status`) and a reopen restores it.

### The ids

Pass the ids your clients and your audit trail already use; the package never
makes one up, and two acts in one group may not share an id.

```ts
const ids = {
  refusals: {
    closing, closed, readOnly, gone,                         // a closing or closed tenant keeps a request out
    reasonTooShort, nameMismatch, alreadyClosing, notActive, // a close refused
    closingBlocked, purged, notClosing,                      // ...and a reopen refused
    exportNeedsPerson, exportNotFound, exportExpired,        // the data export refused
  },
  audit: { closeScheduled, closeReopened, closePurged, afterCloseFailed, exportRequested, exportDownloaded },
  notifications: { closingScheduled, closingWeek, closingDay, reopened, exportReady }, // a failed export rides on exportReady
  permissions: { close },
};
```

### The copy packs

One pack per locale (`TenantCopyPack`), every key of `TENANT_COPY_SHAPE`, each
a whole sentence in your own vocabulary:

- **notices** (inbox and e-mail; the title is the subject): a title and a body
  for scheduled, a week left, a day left, reopened, export ready and export
  failed;
- **refusals**: one sentence per refusal code (`refusalBlocked(count)` writes
  its own plural);
- **the close page, the banner and the refusal screens**: titles, buttons,
  warnings and notes, with `blocker(kind, count)` and `shortcut(kind)` for your
  own blocker kinds;
- **the platform's view**: `platformCancelClosing`, `platformClosingNote`.

A `text` key is a non-empty string; a `sentence` key is a function that returns
the whole sentence from the values it is given (a name, a count, a day already
formatted for the locale in the tenant's time zone). `defaultLocale` must be one
of the packs; `copyFor(locale)` answers it when the asked locale has no pack.

```ts
const copy = { locales: { 'pt-BR': ptBR, 'en-US': enUS }, defaultLocale: 'pt-BR' };
```

### The tenant port (backend only)

```ts
const port: TenantPort<Status, Tx> = {
  bySlug: (slug) => …,                   // the CURRENT slug only: { id, slug, status, name? } | null
  byId: (id, tx) => …,                   // on tx when given: { id, slug, status, name? } | null
  setStatusIf: (id, from, to, tx) => …,  // compare-and-set ON tx: true only when the row moved
  clearProfile: (tx, id) => …,           // erase the row's profile, on tx
  timeZone: (id) => …,                   // IANA zone
};
```

- **Run every write on the `tx` you are given**, never on a client of your own.
  A close flips the status, recounts your blockers, writes its own row and the
  audit line in ONE transaction: a blocker found after the flip rolls the flip
  back only if the flip ran on that transaction.
- **`setStatusIf` is a real compare-and-set** (`UPDATE … SET status = $to WHERE
  id = $id AND status = $from` on `tx`, answering whether a row changed): the
  lifecycle relies on it to make each step happen once.
- **`byId` reads on `tx` when one is given**, so a refusal inside the
  transaction sees the status the transaction sees.
- **`bySlug` resolves the tenant's current slug only.** A former slug you keep
  is not answered here: kept slugs go through the slug port (below).

### The tenant tree (opt-in)

A tenant may sit under another (ownership only, any depth: a company above its
units, a unit above its venues). **The tree is optional.** A host with no tree
passes no `tree` and gets no `tenant.tree` (`createApiTenant` leaves the key
out); a host written for a release before the tree boots unchanged, since none
of the tree's methods is on the tenant port. A host that wants it passes its
own port as `tree`, and then all four members are required and checked at
startup (`TenantConfigError`, key `tree.<method>`):

```ts
const tree: TenantTreePort<Tx> = {
  treeNode: (id, tx) => …,          // on tx when given: { id, parentId, path } | null — one read
  treeAncestors: (id, tx) => …,     // on tx when given: the node and every node above it — one read
  treeDescendants: (id, tx) => …,   // on tx when given: the node and every node below it — one read
  moveSubtree: (move, tx) => …,     // a planned move ON tx — lock, then ONE rewrite; rows written
};
const tenant = createApiTenant({ ...config, port, tree });
```

Store three columns on your tenant row: the parent's id (NULL for a standalone
tenant), the **materialized path** and, if you want one, your own unit code.
The package computes and validates every path; you store it and apply what it
plans.

- **The path** is `/<root id>/…/<own id>/`; a standalone tenant's is
  `/<own id>/`, so backfilling an existing table makes every row a root.
  Ids must not contain `/`.
- **`treeAncestors(id)`**: ONE read of the rows whose ids are the segments of
  the tenant's own path (a primary-key read; nothing recurses).
- **`treeDescendants(id)`**: ONE read of the rows whose path starts with the
  tenant's own, served by an index on the path. With a byte-ordered collation
  (Postgres `COLLATE "C"`) the prefix is exactly the range
  `path >= p AND path < p-minus-its-last-"/" || '0'`.
- **`moveSubtree(move, tx)`**, on the caller's transaction:
  1. **Lock** every row of the subtree AND the new parent `FOR UPDATE`, in ONE
     global order that never changes (by id). Two crossing moves (A under B
     while B goes under A) then wait on each other instead of deadlocking.
  2. **Rewrite** in ONE statement: replace the prefix `move.fromPath` with
     `move.toPath` on every row under it and re-point the row `move.id` at
     `move.parentId`, ONLY while that row's path is still `fromPath` and the
     parent's is still `parentPath`. Answer the rows written; 0 tells the
     package the tree moved under its plan, and it refuses the move by name
     (`moved`).
- **A new unit reads its parent's path `FOR SHARE`** (an insert trigger, or
  your writer). With the move's lock above, an insert under a moving tenant
  either waits for the move and takes the moved path, or commits first and the
  move's rewrite (a later statement) moves it too. Without both locks a unit
  can keep a stale prefix, and a stale prefix names the wrong ancestors.
- **Hold the row to its path** in the database too: a path that names the row
  once and last, and is `/<own id>/` exactly when there is no parent, so no
  writer can store a cycle. Such a check does not hold the path's PREFIX to
  the parent's path; only the port's writes keep that true, so write the tree
  through them.

`tenant.tree` answers `parentOf`, `rootOf`, `ancestorsOf`, `descendantsOf` (one
port call each, at any depth; each takes your transaction optionally) and
`move(id, parentId, tx)`, which runs its reads and its write in your
transaction (required) and refuses a cycle (`TenantTreeError`, code `cycle`)
before anything is written.

A grant across a tree is your authorization's business, not the package's.
Keep it distinguishable from a grant on the parent tenant itself: a scope that
names "the tenants below X" must never be the same string as X's own. And
wherever you gather the holders of grants by scope, gather the WHOLE chain
above a tenant, not only its parent.

### Inheritance down the tree (opt-in, `@12-apps/tenant/inherit`, on top of the tree)

An **item** (anything the host keeps per place) has a **source**, the place it
was created at, and holds at the source and every place below it. Each of its
**fields** is followed or overridden per place: a place with no value of its
own follows the nearest value above it; a place that sets one overrides that
field only; `follow` drops the place's own value and it follows again.

**Switches** are yes/no rules with a default, set per place: the nearest place
on the path that sets one wins, so a group can make an exception to the rule
above it and a place inside the group an exception to the group's. A field may
be **gated** by a switch: a value below the source applies only while the
switch is on at the place that set it.

An own value is **kept, never deleted**, when it stops applying: its switch is
off, the item locks the field, or the item is no longer offered at the place.
The field then shows the value above it with `kept: { value, reason }`, and the
own value comes back by itself when it applies again.

```ts
const tenant = createApiTenant({
  ...config,
  tree,
  inheritance: {
    fields: ['title', 'amount'],                       // the host's field names
    switches: { changeAmount: true, changeTitle: false }, // each switch's default
    gates: { amount: 'changeAmount', title: 'changeTitle' }, // field -> switch
    port: {
      itemSource: (itemId, tx) => …, // { sourceId, offeredAt: ids | null (everywhere below), locked: fields } | null — one read; each id offers its whole subtree
      itemValues: (itemId, tx) => …, // every { placeId, field, value } of the item — one read
      switchesAt: (placeIds, tx) => …, // every { placeId, switchId, on } at those places — one read
      setValue: (itemId, placeId, field, value, tx) => …, // upsert ON tx
      dropValue: (itemId, placeId, field, tx) => …,       // delete ON tx; true when a row went
    },
  },
});
```

`inheritance` needs `tree` (`TenantConfigError`, key `inheritance`); every key
is checked at startup by name (`inheritance.port.setValue`,
`inheritance.gates.amount`). `tenant.inheritance` answers:

- `resolve(itemId, placeId)`: offered or not, and per field `value`, `from`
  (the place that set it), `following`, `inherited` (what it would follow) and
  any `kept` value;
- `switchesOf(placeId)`: each switch with the place that decided it (`null`:
  the default);
- `set(itemId, placeId, field, value, tx)`: at the source, its own edit; below
  it, an override, refused (`TenantInheritanceError`) when the field is
  `locked`, the item is offered neither at that place nor anywhere below it
  (`not-offered`; a group's override reaches its offered places), or the gate
  is off (`forbidden`);
- `follow(itemId, placeId, field, tx)`: back to following;
- `preview(itemId, change)`: what a change would do at the source and every
  place below it, writing nothing. A change is a value (`{ kind: 'value' }`,
  `value: undefined` drops it), a switch (`{ kind: 'switch' }`, `on: undefined`
  drops the exception), the reach (`{ kind: 'offered', offeredAt }`) or the
  locks (`{ kind: 'locked', locked }`). It lists only the places where
  something happens: the item `added` or `removed`, switches flipped, and per
  field `moves` (a follower's value changes, or the edited place's own value),
  `notice` (an overriding place
  whose followed value changed: before, after and its own), `kept` and
  `restored`, with `counts` of each. Write the change yourself, then.

The package stores nothing and has no table for this: the values and switches
are your rows.

### Slug resolution (opt-in)

A tenant keeps every slug it ever held, so an old link still names it, and a
lookup is answered from process memory once resolved, until the database says
the tenant changed. **Optional**, like the tree: a host that passes no `slugs`
boots unchanged and gets no `tenant.slugs`. Nothing is added to the tenant
port. The package owns no slug table and no trigger.

```ts
import { createKeptMemory, createApiTenant } from '@12-apps/tenant/server';

// ONE memory per channel per process, made at module load.
const memory = createKeptMemory({
  channel: 'tenant_slug_changed',          // the channel your triggers NOTIFY on
  listen: (channel, handlers) => …,        // your LISTEN; resolves once connected
  onError: ({ phase, channel, error }) => …, // log it in your words: 'start' | 'dropped'
  backstopMs: 10 * 60 * 1000,              // trust a kept value this long with no notification
  retryMs: 30 * 1000,                      // pause before retrying a listener that failed to start
  maxScopes: 5_000,                        // addresses kept, oldest dropped first
  maxSlots: 256,                           // slots per address (slug resolution uses one)
  database: () => …,                       // optional: the database the listener hears
});
const slugs: TenantSlugPort<YourRecord> = {
  current: (slug, parent) => …,  // ONE read: the tenant whose current slug is `slug`
  former: (slug, parent) => …,   // ONE read: the tenant that held `slug` before, with its CURRENT slug
};
const tenant = createApiTenant({ ...config, port, slugs: { port: slugs, memory } });
await tenant.slugs?.resolve('north-wing');                         // a root
await tenant.slugs?.resolve('radiology', { parentPath: '/t1/' });  // a unit under t1
```

Every number is required (`TenantConfigError`, key `memory.<key>`); the port's
two members and the memory are checked at startup (`slugs.port.current`,
`slugs.port.former`, `slugs.memory.read`). A host that is not on
`createApiTenant` yet uses the same pieces standalone: `createSlugResolver(port)`
(the two reads), `createKeptSlugs(memory)` (the keeping) and
`createTenantSlugs({ port, memory })` (both).

- **The statement budget.** A kept address costs no statement; a miss on a
  current slug costs one (`current`); a former or unknown slug costs two
  (`current`, then `former`). An unknown slug is never kept, so a stream of
  made-up slugs cannot grow the memory.
- **Keys.** A root lookup keys on the slug alone, as every address did before
  the tree. A unit's slug is unique within its parent: the lookup names the
  parent's path, the port receives `{ id, path }` of the parent, and the key is
  the path plus the slug. A bad path throws `TenantTreeError`; a slug holding
  `/` is loaded every time and never kept.
- **Your triggers.** On every write that changes what a lookup answers (the
  slug, and every column your record carries), and on every write to your
  former-slug table, `pg_notify(<channel>, '*')` AFTER the write commits. Every
  process drops every kept address: these writes are rare. A payload naming
  one address drops only that one (the root's slug, or the unit's path plus
  slug).
- **Before any lookup under a parent**, the triggers must also fire on a change
  of the tenant's parent or path: a moved unit answers at its new parent only.
- **The memory's rules.** Nothing is kept while the listener is down (a
  disconnect and a reconnect each drop everything, since a notification sent
  meanwhile is lost); a load a notification overtakes is not kept; one load
  answers a burst of the same lookup; a read through a transaction (`via`)
  never starts the `LISTEN`, which on a single connection would wait for it.
  Make the database client before the first lookup when `listen` depends on it.
- **`resolve` or `remember`, never both for one slug.** They share one key and
  one slot: `resolve` keeps the port's record, `remember` keeps your own
  reading of the same address, so mixing them on a slug answers each with
  what the other kept. Pick one per slug (a host whose reading carries more
  than the port's record uses `remember` throughout).
- **One memory per channel per process**, shared by everything that reads
  under that channel. Two memories on one channel each open a listener.

### Lifecycle (opt-in): close, reopen, the sweep, the gates

Additive: a host that passes no `lifecycle` boots unchanged and gets no
`tenant.lifecycle`.

```ts
const tenant = createApiTenant({
  statuses, ids, copy, port, tree, // tree optional
  lifecycle: {
    graceDays: 30, reminderDays: { week: 7, day: 1 }, // integers, 0 < day < week < graceDays
    minReasonLength: 3, nameLocale: 'pt-BR', sweepBatch: 200,
    copy: { locales: { 'pt-BR': { noticePlatformScheduledTitle, noticePlatformScheduledBody,
      noticePlatformScheduledBodyNoReason, noticeReopenedRestoredTitle, noticeReopenedRestoredBody }, … } },
    db: { transaction: (run) => prisma.$transaction(run), table: (tx) => (tx ?? prisma).tenantClosing },
    blockers: { kinds: [{ kind: 'patients', path: 'ward' }, …], read: (tenantId, { now, tx }) => … },
    openDescendants: { kind: 'units', path: 'units' }, // REQUIRED with `tree`, refused without
    confirmDangerousAct: (request, { tenantId, by }) => …, // throws to refuse (a PIN check)
    afterClose: ({ tenant, node, now }) => …, // throws = failed: stamped, audited, retried by the sweep
    invalidate: (tenantId) => …,
    notify: (typeId, payload) => …,           // resolves true only once RECORDED
    onPurgeDue: (tenantId, { now }) => …,      // 'purged' | 'already' | 'skipped'; OR `purge` (the engine, below)
    audit: (tx, action, event) => …,           // on tx; action = ids.audit[event.act]
    locale: () => …, onError: (error, { act, tenantId }) => …,
    mirror,                                   // optional: an older table you are moving (below)
  },
});
```

- **Your port MUST return `name` from `bySlug` and `byId`** once the lifecycle
  is wired. `TenantRecord.name` stays optional for hosts without it; with it, a
  record that lacks a name is a programming error, thrown as a
  `TenantConfigError` on `port.byId` the first time the lifecycle needs it
  (never a notice with an empty name).
- **The lifecycle's own sentences are a copy extension**,
  `lifecycle.copy.locales.<tag>`, required for every tag of `copy.locales`
  and validated per key (`lifecycle.copy.locales.pt-BR.noticePlatformScheduledBody`):
  the platform close's title and body (with its reason, and
  `noticePlatformScheduledBodyNoReason` when the notice carries none), and
  `noticeReopenedRestored*`, which a reopen notice reads when it restored a
  status other than active (`payload.restored`): a tenant reopened to
  suspended is not live again, and its notice must not say so.
  The base pack (`TENANT_COPY_SHAPE`) is unchanged. `blocker(kind, count,
  detail?)` takes the blocker's optional `detail` (an amount and a date).
- **Two entries into one flow.** `close({ by: 'member', typedName, … })`
  starts from `statuses.active` only and checks the typed name in
  `nameLocale`; `close({ by: 'platform', … })` starts from any of
  `statuses.closableFrom`, asks no name, writes `requested_by_id` null (your
  audit line says who) and hands the reason to the scheduled notice
  (`payload.reason`, words from `noticePlatformScheduled*`). Both record
  `prior_status`; `reopen` restores it (or `active` when it is null or not a
  live status).
- **The order of a close**: `confirmDangerousAct`, the reason, the name, then
  ONE transaction (`setStatusIf`, your blockers read again ON `tx` plus the
  open-descendants count, the row replaced, `mirror.replaced`, `audit`). A
  blocker found there rolls the move back (409 `closingBlocked`, `details:
  { pending }`). After the commit, never inside it: `afterClose` (with the
  tenant's tree node, so a unit can skip its root's billing), `invalidate`,
  `notify`. A hook that throws goes to `onError` and never undoes the close.
- **Refusals** are `TenantLifecycleRefusal { kind, code, status, details }`,
  `code` from your `ids.refusals`, the message from `copyFor(locale())`. The
  statuses are fixed: 403 closing/readOnly/closed, 409 gone, alreadyClosing,
  notActive, closingBlocked, purged, notClosing, 422 reasonTooShort,
  nameMismatch.
- **Schedule `tenant.lifecycle.sweep(now)`** on your own job runner (hourly is
  plenty). Per row: skip a tenant no longer closing or closed; retry
  `afterClose` while it has not gone through; once due, `onPurgeDue` and stamp
  `purged_at` on `purged` or `already`; before that, send the reminder due,
  stamped only once `notify` answered true.
- **Statement budget.** `state()` reads nothing for a live tenant and one row
  for a gone one. `blockers()` and the close add ONE `treeDescendants` read
  when a tree is wired: with the lifecycle, that read MUST return each node's
  `status` (`TenantTreeNode.status`), or the blocker throws a
  `TenantConfigError` on `tree.treeDescendants`. The sweep reads one `byId`
  per row and stamps in a transaction of its own.
- **Stale rows heal.** A closing row whose tenant is neither closing nor
  closed (reopened by a release that wrote only your older table, say) is
  deleted by the sweep, conditionally on its `requestedAt`, with
  `mirror.deleted`, in one transaction. It takes no slot of `sweepBatch`:
  the sweep pages on (keyset on `purgeAt`, `tenantId`) until `sweepBatch`
  live tenants were swept or no row is left.
- **Gates**: `createTenantGates(tenant, { admin: { prefix, closingWrites },
  public: { prefix, families }, lookup, holdsClose, locale })` and
  `mountTenantGates(app, gates)` from `@12-apps/tenant/hono`. `lookup` is your
  kept slug lookup (the status rides it: an open tenant pays nothing more); a
  family's `fixedWords` are never looked up; `slugAfter` names words after
  which the next segment is the slug. The middlewares are typed structurally
  (`TenantGateMiddleware`), so they fit whatever Hono version you resolve.
- **Notice words without the hooks**: `createNoticeWords(tenant, { copy })`
  answers `noticeWords` alone, for a notification registry that renders the
  lifecycle's notices apart from the module that wires its hooks. It
  validates the extension as the lifecycle does, and a locale without one
  reads the default locale's.
- **`TenantTree.nodeOf` is optional on the type** (added in this minor, so a
  host typing a tree of its own keeps compiling); `createTenantTree` always
  provides it, and the lifecycle reads no node when it is absent.

#### Moving an older closing table (expand and contract)

Pass `mirror: { replaced, event, deleted }`: each runs on the package's own
transaction, so the two tables never disagree. `deleted(tx, tenantId, requestedAt?)`
hands you the deleted row's `requestedAt`: delete your old row only while it
is that same close, so a re-close your previous release wrote meanwhile
survives (absent when the package read no row: delete by tenant). Write each stamp where it is
still null, as the package does. Rows your PREVIOUS release wrote only into
the old table (during a rolling deploy) are not in `tenant_closings`: before
each sweep, catch them up with one upsert (`INSERT … SELECT … ON CONFLICT
(tenant_id) DO UPDATE`), and backfill once with a data-only migration.

### The purge engine (opt-in, on top of the lifecycle)

Additive: a host that keeps `onPurgeDue` boots unchanged. A host that wants the
package to run its purge builds the engine and passes it as `lifecycle.purge`
**in place of** `onPurgeDue` (one of the two is required; both are refused).

```ts
import { createTenantPurge, type TenantPurgeConfig } from '@12-apps/tenant/server';

const purgeConfig: TenantPurgeConfig<Tx> = {
  keyColumns: ['org_id', 'scope'],                       // every column a row may name the tenant by
  models: { resolve: (model) => dmmfTable(model) },      // Prisma: `dbName ?? name`; null = unknown
  tables: [                                              // EVERY table holding a tenant key, ONE action, in erase order
    { model: 'Patient', key: { column: 'org_id' }, action: 'erase' },
    { model: 'Setting', key: { column: 'owner_ref', equals: { owner_kind: 'ORG' } }, action: 'erase' },
    { model: 'Staff', key: { column: 'org_id' }, action: 'keepAndStrip', law: 'a roster names its worker',
      strip: { set: '"active" = false', when: '"active"' },
      heldBy: { holders: [{ model: 'Roster', column: 'worker_id', matches: 'user_id' }],
                children: [{ model: 'StaffRole', column: 'staff_id', references: 'id' }] } },
    { model: 'ReportLine', key: { through: { model: 'Report', column: 'report_id', references: 'id', key: { column: 'org_id' } } },
      action: 'keepAndStrip', law: 'the refund', strip: { set: '"photo_key" = NULL', when: '"photo_key" IS NOT NULL' } },
    { model: 'Visit', key: { column: 'org_id' }, action: 'keep', law: 'medical record' },
    { table: 'monthly_rollup', action: 'keep', law: 'platform rule' }, // a raw table: only ever kept
  ],
  db: { transaction, execute: (sql, params, tx) => …, query: (sql, params, tx) => … }, // one statement each; autocommit with no tx
  revokeCredentials: (tx, tenantId) => …,  // idempotent: a resumed run calls it again
  collectImageKeys: (tenantId) => …,       // every object key the tenant's rows name (archived ones too)
  heldElsewhere: (tenantId, keys) => …,    // of these legacy keys, the ones ANOTHER tenant holds: ONE call per run
  beforeErase: [(tenantId, { now }) => …], // in order, outside any transaction; a throw stops the run
  zeroBalances: (tx, tenantId) => …,       // once per purge, by the run that stamped purged_at
  audit: (tx, action, event) => …,         // the purge's ONE line, on tx; event: TenantPurgeAuditEvent (its own type)
  mirrorClosing: (tx, tenantId, { purgedAt?, imageKeysOwed?, imagesErasedAt? }) => …, // your older table, until the contract release:
                                           // SET each field as given (imageKeysOwed is the whole list after the write, not keys to add)
  storage: { discard, members, state },    // `state` answers 'present' | 'absent' | 'unknown'
  parseKey: (key) => parseObjectKey(key, prefix), // @12-apps/storage's grammar, bound to your prefix
  unscopedKeys: 'accept',                  // as your storage mount chose it
  imageChunk: 25,
};
const purge = createTenantPurge(tenant, lifecycleConfig, purgeConfig);
// lifecycleConfig.purge = { run: (id, at) => purge.run(id, at), sweepImages: (now) => purge.sweepImages(now) }
```

- **Every piece is required** and validated at `createTenantPurge`
  (`TenantConfigError`, `purge.zeroBalances`, `purge.tables[3].model`…). A
  model that `models.resolve` does not know, a key column `keyColumns` does
  not list, a raw `table` on anything but `keep`, a table named twice, and an
  unresolvable `TenantClosing` (the package's own table, resolved the same
  way) are refused. The engine names no table or column of yours.
- **One run** (`purge.run(tenantId, { now })`, answering `purged`, `already`,
  `notClosing`, `notDue` or `descendantsPending`):
  0. with a tree, the descendants (ONE read) and, when all are closed, their
     closing rows (ONE read): a unit not purged answers `descendantsPending`
     before anything is written, so the parent stays closing, and
     restorable, until every unit below it is purged;
  1. one transaction: the status CAS closing → closed FIRST, the closing row
     read AFTER it (a reopen and a re-close landing before it are seen: a
     purge is never early; a row not due rolls the flip back), then
     `port.clearProfile` (only on the flip) and `revokeCredentials`. A CAS
     that moved nothing on a closed tenant is a run that stopped half way, and
     resumes;
  2. one transaction: the collected keys in the tenant's scope (legacy ones
     another tenant holds dropped) ADDED to `image_keys_owed`, mirrored;
  3. `beforeErase`, then the erase: per `erase` entry one `DELETE`, per
     `keepAndStrip` with `heldBy` one `DELETE` per child, the strip and one
     `DELETE` (`children + 2`), then every `keepAndStrip` without `heldBy`
     (one `UPDATE` each), autocommit, in order;
  4. one transaction: `purged_at` stamped where still null FIRST; a stamp that
     moved no row answers `already` and writes nothing else (two overlapping
     runs never zero twice); then `mirrorClosing`, `zeroBalances` and the
     purge config's own `audit` with `TenantPurgeAuditEvent`
     `{ act: 'closePurged', tenantId, purgeAt, erased }` (`erased`: the
     `erase` and held tables, in order). It is NOT a member of the
     lifecycle's `TenantAuditEvent`, so your exhaustive switch over that union
     keeps compiling;
  5. `invalidate`, quietly.
- **Strip SQL** is over the table's own columns: `$1` is the tenant id and
  `$2…` are `strip.values()` (each read when its statement runs, so once per
  strip statement per run; each MUST be referenced). A key's `equals` are bound after them, never spliced.
- **The image pass** (`purge.eraseOwedImages(id, { now, storage? })`, and
  `purge.sweepImages(now)`, which the lifecycle's sweep runs after its
  purges): only once `purged_at` committed; per chunk, `discard`, then
  `state` of every member; a key is dropped only when every member is
  `absent`. `unknown` keeps it owed and a throw stops the pass: the next
  sweep is the retry. One `UPDATE … EXCEPT` with the mirror; `images_erased_at`
  only on the emptying pass. Never throws: it answers the keys still owed,
  0 when none (or the tenant is not purged), and -1 when its closing row
  could not be read (reported to `onError`). The row is read by the engine's
  own `db.query`, so your lifecycle table adapter need not return the image
  columns.
- **With `lifecycle.purge` the sweep stamps nothing itself** and its result
  carries `imagesErased`; a failure of the pass's own lookup reaches
  `onError` as `{ act: 'purgeImagesLookup', tenantId: '' }` (no tenant).
  `reopen` now moves closing → active FIRST and reads the closing row INSIDE
  its transaction, after the move, handing `mirror.deleted` THAT row's
  `requestedAt`; a close that started from another live status (a platform
  close of a suspended tenant) takes a second move to it. A member's reopen
  costs what it did (move, read, delete, audit); the row is read for the
  refusal code only when the move failed.
- **Statement budget** (steps as numbered above): 0 = 1 read (+1 when every
  descendant is closed); 1 = 6 on a flip (CAS, row, `clearProfile`, your
  revocations), CAS + status + row + revocations on a resume, at most 3
  (+tree) on `already`/`notDue`/`notClosing`; 2 = your collect + your
  `heldElsewhere` (only with a legacy key) + 2, or your collect alone with no
  key; 3 = your hooks + the plan's statements; 4 = 3 + your `zeroBalances`; the
  image pass = 3 per tenant, plus one lookup per sweep.
- **Classification, in your tests**: `assertPurgeClassification(catalog,
  purgeConfig, { keyColumns, notATenantKey })` throws one error naming every
  finding: a table with a key column in no list, a configured table the
  catalogue lacks, a kept table a delete of an erased one reaches by cascade,
  directly or through tables of no tenant key, closed to a fixpoint
  (`child <- parent`, `(reached from <erased>)` when indirect; a held table
  may cascade into its own holders, never past them), and, with
  `restricts`, an erased child after the parent it restricts. Read the
  catalogue yourself (a schema scan, or `information_schema` and
  `pg_constraint` of the real database).
- **No migration**: the engine writes `purged_at`, `image_keys_owed` and
  `images_erased_at`, which 1.0's `tenant_closings` already has.

### The data export (opt-in, `@12-apps/tenant/export`, on top of the lifecycle)

Additive: a host that builds no export boots unchanged. The engine owns the
mechanism; the host owns what goes in the archive and where it lives.

| The engine | The host |
|---|---|
| the request (one PREPARING row per tenant and its audit line, in one transaction; a second press answers the running one) | the session check (`authorize`) and the route it mounts `request` / `download` on |
| the build job's handler: claim, heartbeat, retry cap, READY with a link capped at the closing's purge date, FAILED and told | registering `build` and `sweep` on its job queue (`enqueueBuild` names the job and its dedupe key) |
| the sweep's handler: requeue, fail, tell again, expire | the schedule and the lease around it |
| the download: 404, 410, the audit line, a `302` to the presigned link or the file streamed, never cached | the archive port: its bucket, prefix, ACL and presign lifetime |
| the streaming ZIP64 writer, CSV quoting, the BOM, formula neutralisation | the SECTIONS: every file of the archive, its columns, its masking (an identity number, say) |
| the notice's payload and words (`noticeExport*` of the base pack) | `notify`: its registry, its link, its e-mail |
| purge-safe deletion: rows first, then every archive under the prefix | adding `beforeErase` to the purge config's `beforeErase` list |

```ts
import { createTenantExport, type TenantExportConfig } from '@12-apps/tenant/export';

const exportConfig: TenantExportConfig<Tx> = {
  db: {
    transaction: (run) => prisma.$transaction(run),
    table: (tx) => (tx ?? prisma).tenantDataExport,               // the synced model's delegate, or an adapter
    isUniqueViolation: (error) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002',
  },
  sections: [                                                       // archive order; fixed names may not repeat
    { kind: 'file', name: 'catalogue.csv', data: ({ tenantId }) => catalogueCsv(tenantId) },   // bytes as given
    { kind: 'rows', name: ({ locale }) => words(locale).visits,      // a CSV, streamed page by page
      header: ({ locale }) => words(locale).visitHeaders,
      pages: (at) => visitPages(at) },                               // yields pages of cells; call nothing else
    { kind: 'files', files: (at) => documents(at) },                 // one file at a time; `at.beat()` between your pages
  ],
  archives: { key, putStream, presign, delete, deleteTenant },     // see below
  limits: { linkDays: 7, maxAttempts: 3, staleAfterMs: 15 * 60_000, beatEveryMs: 30_000, sweepBatch: 20 },
  copy: { locales: { 'pt-BR': { archiveFilename: (day) => `dados-${day}.zip` }, 'en-US': { … } } }, // every base tag
  archiveLocale: (tenantId) => 'pt-BR',                             // the language the archive is written in
  authorize: async (request, { slug, permission }) => ({ tenantId, actorUserId }), // throw your 401/403 to refuse
  enqueueBuild: (exportId, why) => buildJob.enqueue({ exportId }, { dedupeKey: … }), // why: { source: 'request' } | { source: 'sweep', attempts }
  notify: (typeId, payload) => …,                                   // true when RECORDED; only then is notified_at stamped
  audit: (tx, action, event) => …,                                  // event: TenantExportAuditEvent, its own type
  mirror: { created, updated, deleted },                            // optional: your older table, until the contract release
};
const exports = createTenantExport(tenant, lifecycleConfig, exportConfig);
// jobs:   handle: ({ exportId }) => exports.build(exportId)   ·   sweep: () => exports.sweep(new Date())
// routes: POST → jsonOk(await exports.request({ request, slug }), { status: 202 })
//         GET  → exports.download({ request, slug, exportId })  (a Response)
// purge:  purgeConfig.beforeErase = [exports.beforeErase, …]
```

- **Cells.** A plain string is a value a person may have typed: the engine
  prefixes `'` to one that starts with `=`, `+`, `-`, `@`, a tab or a CR. A value
  you computed (an amount, a date, an id) goes as `{ raw }` and is only quoted.
  The default is the safe one: a cell you forget to mark is neutralised.
- **The archive port.** `key(tenantId, exportId)` is your key grammar (keep it,
  so rows copied from an older table still resolve); `putStream(key, body,
  size)` streams the built temp file; `presign(key, filename)` answers
  `{ kind: 'redirect', url }`, `{ kind: 'stream', body }` (local disk) or
  `{ kind: 'missing' }`; `delete(key)`; `deleteTenant(tenantId)` deletes by
  PREFIX (an archive a failed build stored and never recorded goes too) and
  throws when storage refuses, which stops the purge before it erases anything.
- **Reused from the tenant and the lifecycle.** The ids
  (`ids.audit.exportRequested`, `exportDownloaded`,
  `ids.notifications.exportReady`, `ids.permissions.close`,
  `ids.refusals.exportNeedsPerson`, `exportNotFound`, `exportExpired`,
  `closed`), the base copy's `noticeExport*` and `refusalExport*` sentences,
  `port.timeZone` (the clock the sections are written on), the lifecycle's
  closing table (the link's cap), `locale()` (the refusal's words) and
  `onError` (acts `exportBuild`, `exportNotify`).
- **Refusals** are `TenantExportRefusal { kind, code, status, message }`:
  `exportNeedsPerson` 403, `exportNotFound` 404, `exportExpired` 410, `closed`
  403. Map them onto your error envelope as you map `TenantLifecycleRefusal`.
- **One node.** An export covers the tenant it is asked for; the engine never
  reads the tree. A consolidated export across a network is not its job.
- **Classify the table.** `tenant_data_exports` carries `tenant_id`: list it in
  the purge config as `erase` (the `beforeErase` hook has already emptied it).
- Every key is required and checked at boot (`TenantConfigError`, the key
  named: `export.limits.linkDays`, `export.archives.presign`, …).

#### The origin host's mapping

| The origin host today | the export config |
|---|---|
| `store_data_exports` | `tenant_data_exports` (same columns, `client_id` → `tenant_id`); `mirror` dual-writes the old table until TP9 |
| `archive-storage.ts` (`archiveKey`, `putArchiveFile`, `openArchive`, `deleteArchive`, `deleteStoreArchives`) | `archives.key`, `putStream`, `presign`, `delete`, `deleteTenant` (the S3 and local code, unchanged) |
| `build.ts`: `cardapio.csv`, `pedidos.csv`, `clientes.csv`, `notas-fiscais/…` | four `sections`: a `file`, two `rows` (cells from `orderCells` / `customerCells`, `maskCpf` kept there, computed cells as `{ raw }`), a `files` |
| `export-copy.*` `files.archive` | `copy.locales[tag].archiveFilename: (day) => \`dados-da-loja-${day}.zip\`` |
| `storeCopy` (DEFAULT_LOCALE) | `archiveLocale: () => DEFAULT_LOCALE` |
| `client.timezone` | the tenant port's `timeZone` |
| `LINK_DAYS`, `MAX_ATTEMPTS`, `STALE_BUILD_MS`, `BEAT_MS`, `SWEEP_LIMIT` | `limits: { linkDays: 7, maxAttempts: 3, staleAfterMs: 900_000, beatEveryMs: 30_000, sweepBatch: 20 }` |
| `store_closing.export_requested` / `_downloaded` | `ids.audit.exportRequested` / `exportDownloaded` (already in 1.0's config) |
| `store.export_ready`, `notifyStoreExportReady` | `ids.notifications.exportReady`; `notify` keeps the generator and `storeExportLink` |
| `requireTenantPermissionBySlug(slug, "config:close")`, `getActorUserId()` | `authorize` |
| `storeExportBuildJob.enqueue`, `store-export:${id}` / `:${attempts}` | `enqueueBuild` with `why.source` |
| `EXPORT_NEEDS_PERSON`, `EXPORT_NOT_FOUND`, `EXPORT_EXPIRED`, `STORE_CLOSED` | `ids.refusals.*` (already in 1.0's config) |
| `purgeStoreExports` in the purge's hooks | `exports.beforeErase` in `beforeErase` |

### Custom domains (opt-in)

A tenant claims a hostname, proves it owns the zone with a TXT record, points
the name here, and is then served on it, with a certificate the TLS ask
allows. **Optional**, like the tree and slugs: a host that passes no `domains`
boots unchanged and gets no `tenant.domains`. Nothing is added to the tenant
port, and **the domain table stays yours**: the package maps no table, names
no column and ships no migration.

```ts
import { createApiTenant } from '@12-apps/tenant/server';
import { resolveTxt, resolve4, resolve6 } from 'node:dns/promises';

const tenant = createApiTenant({
  ...config,
  port,
  domains: {
    port: domainPort,           // TenantDomainPort<Tx>: your rows, every member required
    quota: domainQuota,         // TenantDomainQuota<Tx>: your plan
    dns: {
      // YOUR resolver, as lambdas, so your tests' mock of the DNS module applies.
      resolver: { txt: (n) => resolveTxt(n), ipv4: (n) => resolve4(n), ipv6: (n) => resolve6(n) },
      dnsTargets: () => readTargetsFromEnv(), // read on EVERY call; [] = unknown
      recordPrefix: '_yourapp-verify',        // one DNS label
      // Optional: an edge (a CDN's custom hostnames) serving every non-apex name.
      // edgeTarget: () => readEdgeHostnameFromEnv(), // a hostname; null = no edge
    },
    tls: {
      servable: async (hostname) => …,        // { tenantId } of an ACTIVE domain of a live tenant, or null
      entitled: async (tenantId) => …,        // the plan carries custom domains now
    },
  },
});
await tenant.domains?.run({ tenantId, actorId, via: 'panel' }, { operations: [{ operation: 'add', hostname: 'acme.com' }] });
await tenant.domains?.ask('acme.com'); // 'allow' | 'unknown' | 'unentitled'
```

Every member is checked at startup, named: `domains`, `domains.port.<member>`,
`domains.quota.<member>`, `domains.dns.resolver.txt|ipv4|ipv6` (and
`domains.dns.resolver.cname` when given), `domains.dns.dnsTargets`,
`domains.dns.edgeTarget` (when given), `domains.dns.recordPrefix`,
`domains.tls.servable|entitled`. A host not on `createApiTenant` yet uses the
pieces standalone, each checking its own: `createDnsChecks(dns)`,
`createTenantDomains({ port, quota, dns: checks })`, `createTlsAsk(tls)`.

- **The answer is copy-free.** `run` answers `{ ok: true, results, domains }`
  (each result's `domainId` in `domains`, read once after the write) or
  `{ ok: false, problems }`, each problem a KIND (`nameTaken`, `planLimit`,
  `invalidHostname` with the typed `input`, …). You map each kind to your wire
  code, your sentence and your status; the package makes up no id and no word.
- **The TXT answer has three states.** `dns.ownership(hostname, token)`
  answers `found` (a TXT record at the verification name equals the token,
  chunks joined, trimmed), `absent` (a definite answer: the resolver's
  `ENOTFOUND` or `ENODATA` code, no TXT data, or records none of which match)
  or `unknown` (a timeout, `ESERVFAIL`, a refusal, a connection error, any
  other throw: mapped by the error's `code`, never its message).
  `ownsRecord` stays, as `ownership(...) === 'found'`. `recordCheck`'s
  outcome carries it as `txt` beside `verified` (`verified === (txt ===
  'found')`), so a host that counts misses counts only `absent` and leaves its
  count alone on `unknown`. Each `verify` result carries `txt` as a
  `TxtPresence`: the same answer with `found` read as `present`. A checks
  object you build by hand with no `ownership` still works: its `ownsRecord`
  `false` reads as `unknown`, never `absent`.
- **The statement budget.** `rows` once and `holders` once to plan;
  `mayVerify` only when the call has a verify, `reserve` only when it claims or
  restores; then ONE transaction: `holders` on `tx`, `used` on `tx` when the
  limit is a number, the writes in call order, an `audit` per removal and
  restore; then `rows` once for the answer. A port member that adds a read is a
  defect. A problem found while planning writes nothing and asks no DNS;
  `validateOnly` asks no DNS either.
- **SERIALIZABLE, and `failure`.** `transaction` must run at serializable
  isolation: it is what turns two concurrent claims into one winner. `failure`
  classifies what the transaction threw: `'retry'` a serializable conflict
  (nothing was written), `'taken'` a unique-index violation on a hostname,
  `null` anything else, which the engine rethrows. Never answer `null` with a
  guess.
- **The token is yours.** `claim` mints the verification token and it must be
  unguessable (a random UUID or better): it is what proves ownership. A zone
  apex is claimed WITH its `www.` (one domain, one token, one quota unit).
- **`archive` makes the domain unservable, not only archived**: a release that
  cannot read your archive column (a rollback) must still never serve it. Set
  the status your servable lookup refuses in the same write. `restore` brings
  it back unverified, with the same token.
- **The resolver must be yours.** The package imports no DNS module; it calls
  the three functions you pass, so a test that mocks your DNS module mocks
  every lookup. Pass lambdas (`(n) => resolveTxt(n)`) rather than the
  functions themselves, so a mock that leaves one out fails only the test that
  calls it.
- **An edge, optionally.** A host that serves custom names through an edge
  (a CDN's custom hostnames, whose registration is the host's own call) passes
  `dns.edgeTarget`, the edge's hostname, and gives `createDomainDns`'s
  `recordsOf` the same value as its third argument. Every name that is not a
  zone apex (a pair's `www.`, a subdomain) is then told ONE CNAME to the edge;
  the apex, where most providers refuse a CNAME, keeps its A/AAAA records to
  `dnsTargets`, and the host keeps serving it (a redirect to `www.` is the
  host's: answer such a pair's principal as `www.` once `www.` points to it,
  and keep the stored choice until then, so a root that serves never redirects
  to a `www.` that does not reach the host). The screen offers no principal
  choice for a pair whose `www.` pointing record is a CNAME AND whose `www.`
  points here (send each name's answer in the item's optional `names`; without
  it, the pair's folded `dnsPointsHere === true` stands for it); until then the
  stored choice is what is served, so the choice stays offered. The optional
  `pair.edgePrincipalPending(www)` line says `www.` will be the main address
  once both names point here, only while the pair is pending (a verify checks
  the names again; nothing re-checks an active one): under the choice, or in
  its place once `www.` points here. A pack without it shows no line. A long
  name in the choice breaks inside its part (the choice sits in a box with an
  inherited `overflow-wrap: anywhere`), so the host's segmented widget needs no
  wrapping of its own. `pointsHere` accepts, for such a name, its CNAME to the edge, the
  edge's addresses (a provider that flattens the CNAME) or still the deploy's
  own; pass `resolver.cname` (`(n) => resolveCname(n)`) to check the CNAME
  itself, else the check is by address. No edge: everything is as before.
- **The TLS ask denies by default.** `ask` answers `allow` only when the name
  is servable AND the tenant is entitled, so a downgrade stops renewal, not
  just serving. Map `allow` to 200 and anything else to a refusal.
- **The records.** `createDomainDns({ recordPrefix })` from
  `@12-apps/tenant/domains` builds what a tenant publishes (one TXT at the
  root, a pointing record per name and type); import it where both the screen
  and the server read it, so the prefix lives once.
- **The screen** (`@12-apps/tenant/domains/react`):
  `createDomainsScreen({ copy: { locales, defaultLocale }, components: { ConfirmButton, Segmented } })`
  checks every pack and both widgets at startup
  (`domainsScreen.copy.locales.<tag>.records.<key>`,
  `domainsScreen.components.ConfirmButton`). Each pack is
  `{ records, pair, closeAlert }` (`TENANT_DOMAINS_COPY_SHAPE`): the two groups
  stay apart because both say "remove" in different words. `DomainsCard`
  takes this render's resolved pack and your writes (`{ writes: { errors,
  isPending, dismiss }, run, remove }`, one write per domain, `remove`
  rejecting with the refusal so the confirmation stays open); the test ids are
  the ones a journey reads (`domains-card`, `domain-row`, `domain-verify`,
  `domain-remove`, `domains-error`, `domain-restore`, …). An optional `emptyState` draws your
  own empty state (keep its `domains-empty` test id) in place of the
  package's, for tooling that reads your JSX, such as a search index.
  A refused verify of a domain taken down is told in `active.takenDownVerifyRate`
  and `active.takenDownPlanNote`, both optional: `verifyRate` and `planNote` are
  for a domain that is up and may say so. Without them that row shows the
  refusal's own `message`, so write it true for both. The answer you give
  `settled` is shown while the row agrees with it, and ends when the row moves
  on by itself.
- **The screen on a device.** A React Native app imports the same
  `@12-apps/tenant/domains/react`: its `react-native` export condition gives
  the device entry, with the same factory, copy and test ids. Your
  `ConfirmButton` and `Segmented` are then your device's own. The copy button
  writes the phone's clipboard; where it cannot, it selects the value.

### The closing screens (opt-in, `@12-apps/tenant/lifecycle/react`)

The screens a person sees around the lifecycle. They ship the structure and
the behaviour; the words, codes, paths, widgets and data are yours, every one
required (`TenantConfigError`, key `closingScreens.<piece>` or
`platformArchive.<piece>`). No copy ships with the package.

**The pack.** One `TenantLifecycleCopy` per locale: your lifecycle pack
(`TENANT_COPY_SHAPE`) plus the screens' own keys,
`TENANT_LIFECYCLE_SCREENS_COPY_SHAPE`: `reopenedSuspended`,
`notClosableTitle`, `notClosableBody`, `closeLabel` (a dialog's or panel's
close button) and the platform's `platform*` keys. They are a separate shape
on purpose: the backend never reads them, so `createApiTenant` keeps accepting
the pack it accepted before. Four platform sentences answer a
`TenantEmphasis` (`{ before, bold, after }`): `platformFactEmail`,
`platformFactPurge`, `platformArchived(facts)` (`facts.byPlatform` false and
`actor` null when the owner archived it) and `platformPurgeFact`.

**The owner's half.**

```ts
const closing = createClosingScreens({
  statuses: { active, closing, closed },
  copy: { locales, defaultLocale },
  refusals: { closing, closed, readOnly },            // your 403 body codes
  paths: { app: '/app/', api: '/api/app/', closePage: 'settings/close' },
  hooks: {
    useClosingView, useClosingState, useRequestExport, useClose, useReopen, // react-query results fit
    useHoldsClose, usePathname, usePin,
  },
  components: { PinFields, UndoNote, Link, Frame },  // your PIN fields, undo note, router link, page frame
  errorAnswer: (error) => (error instanceof ApiError ? error : null), // { status, body, message } | null
  toast,                                              // a @12-apps/notifications toaster fits
  navigate: (path) => window.location.assign(path),   // the read-only toast's way out, the gone screen's switch
  shortDay: (iso) => …,                               // the page's and banner's short day, in your zone
  testIdWord: 'shop',                                 // close-<word>-dialog, <word>-gone-screen, …
  nameLocale: 'pt-BR',                                // the typed name compared as your server compares it
});
// closing.ClosePage({ slug, copy }), closing.ClosingBanner({ slug, copy }),
// closing.TenantGoneScreen({ refusal, otherSlugs, onSignOut, copy }),
// closing.closingRefusalOf, interceptReadOnly, watchReadOnlyWrites, switchTarget, closePagePath
```

- **The writes are yours, and so is the re-read.** `useClose` and `useReopen`
  invalidate what your app shows on success; `useReopen` answers the status it
  restored, and the toast says `reopened` only when it is `active`, else
  `reopenedSuspended`.
- **The close page** is open → pending / data / close; neither open nor gone →
  one notice (its title `reopenedSuspended`, with focus, right after a reopen
  that restored a suspension); closing → since / until, the reopen and the
  unnumbered data card; closed → one notice. `Frame` wraps the loaded page
  with `eligible` true only while open.
- **The test ids** a journey reads keep their names: `close-pending`,
  `close-blocker-<kind>(-go)`, `close-data(-export|-preparing|-failed)`,
  `close-act`, `close-missing`, `close-<word>-open|dialog|reason|name|undo|error`,
  `close-closing(-heading)`, `close-reopen`, `close-not-closable`,
  `close-closed`, `closing-banner(-read-only|-error|-reopen)`,
  `<word>-gone-screen`, `<word>-read-only-toast`, `<word>-reopened-toast`.
- **On a device.** A React Native app imports the same
  `@12-apps/tenant/lifecycle/react`: its `react-native` export condition gives
  the device entry, with the same factories, config, copy and test ids. Your
  `Overlay`, `Link` and widgets are then your device's own. A device has no
  address, so give `currentPath: () => string` for the read-only toast's way to
  the close page; left out, the toast shows with no way out.
- **The readers.** `closingRefusalOf(error)` answers `'closing' | 'closed' |
  'readOnly' | null` from a 403's body; pass `'closing' | 'closed'` to
  `TenantGoneScreen`. Call `interceptReadOnly` from your query client's global
  error hook and `watchReadOnlyWrites` once at boot: it watches non-GET
  answers under `paths.api` and reads a clone.

**The platform's half.**

```ts
const archive = createPlatformArchive({
  statuses: { active, closing, closed, closableFrom },
  copy: { locales, defaultLocale },
  components: { PinFields, UndoNote, Overlay },
  toast,
});
// archive.ArchivePanel({ open, name, purgeDay, purgeShortDay, blockers, pin, copy, onConfirm, onClose })
// archive.ArchiveCard({ status, copy, blockers, purgeDay, archived, canArchive, canRestore, onArchive, onRestore })
```

- **`Overlay` is your shell**: a right side panel on a computer (your rule's
  width; 400 px where ADR 0369 applies) and a bottom sheet on a phone. The
  package fills it with the title row, a body that is the only scroller (the
  PIN field is never cut by the actions) and the actions pinned to the bottom,
  so the shell's content area must be a flex column of bounded height. Its veil
  and Escape call `onClose`, which the panel ignores while the act is with the
  server, and it returns focus to its opener.
- **One component, two entries.** Your menu item and the card's
  `onArchive` open the same `ArchivePanel`. `onConfirm(reason)` sends the
  archive and re-reads; it rejects with the refusal, which the panel shows
  inside itself. On success the panel raises `platformArchivedToast(name)`
  and calls `onClose`.
- **`blockers`** is a read (`{ data, isPending, isError, error, refetch }`),
  shown read-only; any blocker holds the confirm with `missing(n)` beside it.
  The PIN is the presser's, for this tenant: pass your hook's answer as `pin`.
- **The card** shows while the status is in `closableFrom` (open) or is
  `closing` (archived: `archived` facts, the deletion day, `onRestore` for
  your own restore confirmation); any other status draws nothing. Its entry
  is never disabled: the panel says what is missing.
- **Focus survives the turn-over.** When the card's status turns (archived
  after your re-read, open again after a restore) the entry that was pressed
  is gone, so the card sends focus to its new state's first line or action
  (`archive-archived`, `archive-open`, else the card), also when your overlay
  or restore dialog drops focus to `<body>` as it closes just after. The
  close page does the same for a reopen to the open tenant (`close-pending`).
- Test ids: `archive-panel`, `archive-panel-body`, `archive-close`,
  `archive-pending(-none|-hint|-loading)`, `archive-blocker-<kind>`,
  `archive-reason`, `archive-undo`, `archive-error`, `archive-confirm`,
  `archive-back`, `archive-missing`, `archive-card`, `archive-open`,
  `archive-archived`, `archive-purge`, `archive-restore`.

### The network (opt-in, `@12-apps/tenant/network`)

A host that runs several units as one network adopts this half through the
wiring consumer, never by hand: `@12-apps/tenant/manifest/server` binds the
routes to `http`, `@12-apps/tenant/manifest/web` binds the screen to `surface`.
The routes read and write your places through the port below, and check every
act at the place it touches. The screen draws the tree with its group panels
(below).

```ts
// backend: the http binding's config
import { tenantManifest } from '@12-apps/tenant/manifest';
import { tenantServerManifest } from '@12-apps/tenant/manifest/server';

// `host` is your createWiringHost(...) from '@12-apps/wiring/consumer'
host.adoptServer({
  manifest: tenantManifest,
  server: tenantServerManifest,
  bindings: {
    http: {
      mountPath: '/api/admin/:tenantSlug',
      config: {
        isEnabled: (actor) => flags.isOn('network', actor), // your flag, closed by default
        // WHERE the caller holds each permission: your roles, resolved to places
        access: (actor) => rbac.grantsOf(actor), // [{ placeId, permissions: ['tenant:network:read', …] }]
        places: placesPort, // your TenantPlacesPort (below)
        transaction: (work) => db.$transaction((tx) => work(tx)), // every write runs in ONE of yours
        hooks, // optional: the createTenantPlaces hooks
        treeLimit: 500, // optional: the most places one tree read answers
        logger,
      },
    },
  },
});

// frontend: the surface binding's config
import { tenantWebManifest } from '@12-apps/tenant/manifest/web';

webHost.adoptWeb({
  manifest: tenantManifest,
  web: tenantWebManifest,
  bindings: {
    surface: {
      config: {
        isEnabled: () => flags.isOn('network'),
        copy, // every word the screen shows: TenantNetworkCopy, below
        client, // your calls to the routes: TenantNetworkClient, below
        notify: (message) => toast.success(message), // your own toast
        addressFor: ({ name, parent }) => yourAddress(name, parent), // a new group's address
        onError: (error, context) => logger.error(context, error), // your error reporter
      },
    },
  },
});
```

- **Access at a place.** `access(actor)` answers the caller's grants, each a
  place id and the permissions held there. A grant covers its place and every
  place below it, never a place above or beside it: a manager of one group
  reaches that group and its units, nothing else. `access` is read once per
  request, after the flag. A malformed answer (not an array, a grant without a
  string `placeId` or a `permissions` array) is your bug: logged and answered 500.
- **One network per act.** A move must stay inside the network the place is
  in, even when the caller manages both networks: the destination is checked
  to share the place's root before anything is moved (`other-network`, 403).
- **Routes.**
  - `GET /network/tree` (permission `tenant:network:read`) answers
    `{ data: { places, truncated } }`: every place below the caller's read
    grants, merged without repeats, shallowest first, each as
    `{ id, parentId, kind, name, address, code, canManage }`. At most
    `treeLimit` places (500 by default) are answered; the cut keeps the
    shallowest, so the answer stays connected, and `truncated` says it was cut.
  - `POST /network/places/bulk` (permission `tenant:network:places:manage`)
    takes `{ rows, validateOnly?: boolean }`, at most 100 rows, the one write
    for creating and changing places (no single-item route). A row without
    `id` creates (`kind`, `parentId`, `name`, `address`, `code?`,
    `contactEmail?`; a `network` row is refused, a network is yours to create);
    a row with `id` patches (`name`, `code`, `parentId`: renamed, recoded and
    moved in that order). All rows run in ONE of your transactions: any refusal
    rolls every row back, and `validateOnly: true` plans every row and writes
    nothing. It answers `{ data: { validateOnly, results: [{ index, id, action }] } }`,
    `action` one of `created`, `updated`, `unchanged`.
  - `DELETE /network/places/:id` (manage) deletes a group and answers
    `{ data: { deleted: [ids] } }`. A group holding groups answers 409
    `confirm-required` with `ids`, every place the delete would remove; call
    again with `?confirm=true`.
  - `GET /network/address?parentId=&address=&exceptId=` (manage) answers
    `{ data: { address, free } }` from your `addressTaken`; `exceptId` frees a
    place's own address.
- **Refusals.** Each carries `problems: [{ path, code, message }]`, the path
  naming the field (`rows[2].parentId` in a bulk write). A bulk write answers
  422 `{ error: 'invalid-rows', problems }` with every row's problems, or 403
  `forbidden` when any of them is about access. One place: `forbidden` and
  `other-network` are 403 `forbidden`; `unknown-place` 404 `not-found`;
  `code-taken`, `address-taken`, `has-units`, `confirm-required` and `moved`
  409 `conflict`; the rest (`invalid`, `kind`, `not-a-group`, `cycle`,
  `invalid-id`) 422 `invalid`. A body the route cannot read (no `rows` array,
  over 100 rows, an unknown key) is 422 `{ error: 'invalid-body', problems }`.
- **Refusal order.** A closed flag answers 404 `{ error: 'not-found' }` before
  any permission is asked, so a host without the feature sees no route. A
  caller who holds the route's permission at no place gets 403
  `{ error: 'forbidden' }` before any place is read. A host callback that
  throws is logged (`tenant: <METHOD path> failed`) and answered 500
  `{ error: 'internal' }`.
- **Under concurrency.** Each write reads the places it checks inside the same
  transaction it writes in. What holds when two acts race is your schema: the
  parent foreign key (required, below), the unique index on the code per
  parent and on the address, and your `moveSubtree` guard. A race lost on a
  unique index throws from your port; the package then re-reads the code
  (with no transaction, so it sees the winner) and the address (on the act's
  transaction) and answers `code-taken` / `address-taken` on that row. A
  re-read that finds nothing, or fails, rethrows: a 500. On Postgres the
  failed write aborts the transaction, so the address re-read fails there and
  an address race still answers 500; a code race answers the refusal.
- **Permissions.** The manifest declares the two ids (`TENANT_NETWORK_READ`,
  `TENANT_NETWORK_MANAGE`, `kind: 'class'`) with no labels: your permission
  registry names them in your language and grants them to your roles, at places.
- **`can` (deprecated).** A 1.11 config with `can(actor, permission)` and no
  `places` still starts and answers the 1.11 stubs (an empty tree with
  `truncated: false`, a bulk write with no results). `can` answers yes or no
  with no place, so it cannot guard real places: with `places`, `access` is
  required. When both are given, `access` wins and `can` is never asked.
- **The screen.** `NetworkScreen` renders nothing while `isEnabled()` is false,
  else a section (test id `tenant-network`) with your `copy.heading` as its h1
  and the network's tree under it (below).
- **Config errors.** `TenantConfigError` keys `network`, `network.isEnabled`,
  `network.access` (neither `access` nor `can`, or `places` without `access`),
  `network.places` (`transaction` without `places`), `network.transaction`
  (`places` without `transaction`), `network.treeLimit` (not a positive
  integer), `network.logger`, `network.logger.error`, and every
  `places.<method>` of the port; on the web half `network.notify`,
  `network.addressFor`, `network.onError`, `network.client`,
  `network.client.<method>` and `network.copy.<key>`
  (`network.copy.refusals.lost`).

#### The screen: the tree and its panels (`createWebTenantNetwork`)

The config fields this version requires (`client`, `notify`, `addressFor`,
`onError` and the full `copy`) are not a breaking change: the earlier
`createWebTenantNetwork` skeleton (a heading behind a flag) was never adopted
by a host, so no existing call loses its config, and this ships as a minor.

The screen reads the tree once (`client.readTree()`), draws it at any depth
(the network, its groups with how many units each holds, its units with their
address and code) and changes it in place after each write, with no re-read.
Where the caller manages a place (`canManage` on the place) it offers
"edit"; where it manages any place to hold one, "new group". A caller who only
reads sees the tree and no action.

- **New group**, **edit group** and **edit network** are side panels (from
  900px at the right edge, a bottom sheet below). Each write is ONE
  `client.writePlaces({ rows: [row] })`: a create row
  `{ kind: 'group', parentId, name, address: addressFor(...) }`, or a patch row
  `{ id, name?, parentId? }` with only what changed (nothing changed: no call).
  "Where it sits" offers only the network and groups the caller manages, in
  the place's own network, never the group itself nor anything inside it.
- **A caller granted on a group.** The read answers only what is at or below
  each grant, so a grant on a group draws that group as a top row. Its places
  are edited, moved and created in exactly as inside a network, within that
  group; the group itself offers its name and its delete but no "where it
  sits" (its parent is not in the tree).
- **Focus.** Closing a panel returns focus to the control that opened it.
  After a delete (that control is gone), focus lands on the "edit" of the row
  the group sat in, else on "new group", else on the heading.
- **Live (`live`, optional).** A host that hears other sessions' writes to
  the network on its own channel gives
  `live: { subscribe(apply) { …; return unsubscribe } }`. The screen
  subscribes once, hands every `TenantNetworkLiveEvent` to the tree it holds
  and never re-reads for one; panels, focus and folded rows are kept. With no
  `live` the screen is as before. The events:
  - `{ kind: 'place', place, created? }`: a place as it is now (no
    `canManage`). What the event alone cannot tell is never guessed: the
    screen applies what is certain and reads the tree again quietly. A held
    place takes its name and code; a place whose parent did not change is
    only renamed. Moved under a held parent that manages, it and everything
    below it manage; under a held read-only parent, each keeps its own manage
    (it may be the caller's own grant) and the screen reads again. Moved
    under a parent the screen does not hold, a place whose old parent was
    held leaves with everything below it and the screen reads again (a grant
    of its own brings it back as a top); one whose old parent was not held
    (a top the caller reads by its own grant) stays, and the screen reads
    again. A place not held under a held parent is added with its parent's
    manage: send `created: true` when the event is its creation; without it
    the place came into reach by a move (with places below it that no event
    carries), and the screen also reads again.
  - `{ kind: 'deleted', ids }`: the places a delete removed; those below them
    go too.
  - `{ kind: 'resync' }`: the channel came back after a gap. The screen reads
    once, quietly: the tree stays on screen and a failed read keeps it.

  Every quiet read asked for is decided against the places the event was
  applied to, and starts once no read is on its way: an event that lands
  during the first read (or a retry) waits for its answer and is applied over
  it.

  Send the caller's own writes too: the echo of a write the screen already
  applied changes nothing, and the echo of a create that lands before the
  write's answer is drawn once. An event for a place the caller does not read
  is dropped. An open panel whose place leaves closes; only when focus went
  with it does focus go where a delete sends it.
- **Delete.** A group with a unit anywhere inside it cannot be deleted: the
  panel says `copy.deleteBlocked`. Any other group, a leaf included, is deleted
  only after the in-panel dangerous-action confirmation
  (`deleteQuestion(name)`, `deleteBody(name, groups)` naming the empty groups
  that go with it, `deleteIrreversible`), then
  `client.deletePlace(id, { confirm: true })`; cancelling sends nothing.
- **Refusals** are drawn where they belong: a `name` or `address` problem under
  the name, a `parentId` problem (or a move refused for a taken address or
  code) under "where it sits", anything else on the panel. A client that
  rejects (no answer came) shows `copy.refusals.lost`, and the panel keeps what
  was typed. The rejection is never swallowed: it reaches `onError(error, context)`
  first, with `context` one of `tenant-network.read`, `.create-group`,
  `.edit-group`, `.delete-group` or `.edit-network` (and the units' own,
  below).
- **After a write** the screen calls `notify` with `copy.done.created`,
  `moved` (the parent changed), `saved` or `deleted`.

```ts
// Each method answers what the route answered; it rejects only when no answer came.
interface TenantNetworkClient {
  readTree(): Promise<TenantNetworkAnswer<TenantNetworkTree>>;
  writePlaces(body: TenantNetworkWriteBody): Promise<TenantNetworkAnswer<TenantNetworkWriteResult>>;
  deletePlace(id: string, options: { confirm: true }): Promise<TenantNetworkAnswer<TenantNetworkDeleteResult>>;
  // Required only with `units` (below): GET /network/address, answering { address, free }.
  checkAddress?(query: { parentId: string; address: string; exceptId?: string }): Promise<TenantNetworkAnswer<TenantNetworkAddressCheck>>;
}
type TenantNetworkAnswer<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; problems: TenantNetworkProblem[] };
```

`TenantNetworkCopy` holds every word: plain strings, plus `unitCount(n)`,
`toggle(name)`, `editLabel(name)`, `atNetwork(name)`, `deleteQuestion(name)`
and `deleteBody(name, groups)` that write their own plurals, `refusals` (one
sentence per refusal) and `done` (one per act). The package carries none.

#### The journeys ship with the package (`@12-apps/tenant/e2e`)

Seven scenarios for the network screen run against your host: create a group
and a unit, refuse a taken address, move a unit, delete a group of empty
groups (asked first, then cancelled or confirmed), and offer no delete for a
group that holds a unit. They read the screen's own test ids and the names the
run typed, so they carry none of your words. Mount the screen with `units`.

A new release may add a scenario, and it runs on your next version bump. The
peers `@playwright/test` and `playwright-bdd` are optional: install them only
where the journeys run.

```ts
// <your app>/tests/e2e/steps/network-world.ts, inside your `steps` glob
import { defineTenantNetworkWorld } from '@12-apps/tenant/e2e';

defineTenantNetworkWorld({
  signInAsManager, // back to the seeded network, as somebody who manages all of it
  openNetworkScreen, // your route to the screen, waiting for the tree
  fixtures: {
    newName: (prefix) => `${prefix} ${Date.now()}`,
    move: { unitId, groupId }, // a unit, and a group that does not hold it
    emptyGroup: { id, innerIds: [innerId] }, // no unit inside; at least one group
    groupWithUnitId,
  },
});
```

```ts
// playwright.config.ts
import {
  tenantNetworkFeatures,
  tenantNetworkFeaturesRoot,
  tenantNetworkSteps,
} from '@12-apps/tenant/e2e';

defineBddConfig({
  features: tenantNetworkFeatures,
  featuresRoot: tenantNetworkFeaturesRoot,
  steps: [tenantNetworkSteps, 'tests/e2e/steps/**/*.ts'],
});
```

The wiring manifest declares the `e2e` capability, so a host that assembles
`tenantManifest` must answer for it: bind it with your `featuresRoot` where the
journeys run, or decline it in writing (`e2e: { declined: '<why>' }`) where
they cannot, as a server host does. Otherwise the assembly fails at boot.

#### The units: add a unit and edit a unit (opt-in, `units`)

Give `units` and the screen also adds units (your host's word for a leaf
place, in your copy) and edits them; leave it out and it stays a tree of
groups (a unit row has no "edit", the toolbar no "add unit"). It is optional,
so adding it is a minor.

```ts
createWebTenantNetwork({
  …,
  client, // now with checkAddress, required when units is given
  units: {
    copy: unitCopy, // TenantNetworkUnitCopy, below
    addressFor: ({ name, parent }) => `${yourPrefix}-${slug(name)}`, // the address proposed from the name
    normalizeAddress: (typed) => yourSlugWhileTyping(typed), // what is typed, made an address as it is typed
    finalizeAddress: (typed) => yourSlug(typed), // the typed address as it is checked and written
  },
});
```

- **Add a unit** (toolbar, next to "new group") is a side panel: the unit's
  name, its address after `copy.addressPrefix` (proposed by
  `units.addressFor` until the person types one, then `normalizeAddress` of
  what they type), where it sits, and an optional e-mail of who looks after
  it. Once the typing pauses (350 ms), the screen asks
  `client.checkAddress({ parentId, address })` (your call to
  `GET /network/address`) and says `addressFree(address)` (a `role="status"`
  line) or `addressTaken(address)` under the field. Only the last question's
  answer is drawn: an older one arriving after it is dropped. The check is
  advisory: a refused or failed check says nothing and never blocks the save
  (a throw reaches `onError` with `tenant-network.check-address`). An empty
  name or address, an address the check found taken, or an e-mail that is not
  one is refused at its field with nothing sent. The write is ONE create row
  `{ kind: 'unit', parentId, name, address, contactEmail? }` (`contactEmail`
  only when given; what it triggers is your after-create hook's). The new
  unit is born the way your host makes it: the package sends nothing else.
- **The address's two forms.** The field shows `normalizeAddress(typed)`,
  which may keep what the next word needs (`lourdes ` shown as `lourdes-`).
  What is checked, named in `addressFree` / `addressTaken`, and written in the
  create row is `finalizeAddress(typed)`, the final form (`lourdes`): take off
  there whatever `normalizeAddress` keeps only for typing. A proposed address
  (from `addressFor`) is used as it is, so return it final.
- **Edit a unit** (a unit row's "edit") shows its address, its code
  (`code`, `codeHint`) and where it sits with `unitMoveHint`. The patch row
  is `{ id, code?, parentId? }` with only what changed (a cleared code is
  `null`; nothing changed: no call). The address is not edited, so the patch
  never carries one.
- **Refusals**: each at its field (`name`, `address` naming the address,
  `contactEmail` at the e-mail, `code`). On a move, a taken address
  (`moveAddressTaken`), a code in use when the code was not changed, and a
  bad parent are drawn under "where it sits". A rejected write shows
  `copy.refusals.lost` and reaches `onError` with
  `tenant-network.create-unit` or `.edit-unit`.
- **After a write** `notify` gets `unitCopy.unitCreated`, or the shared
  `done.saved` / `done.moved`.
- **Config errors.** `network.units`, `network.units.addressFor`,
  `network.units.normalizeAddress`, `network.units.finalizeAddress`,
  `network.units.copy.<key>` and `network.client.checkAddress`.

`TenantNetworkUnitCopy` holds the unit words: plain strings plus
`addressFree(address)` and `addressTaken(address)`. The test ids are
`tenant-network-new-unit-open`, `tenant-network-new-unit`,
`tenant-network-create-unit`, `tenant-network-edit-unit`,
`tenant-network-panel-address` and `tenant-network-address-free`.

#### The switcher: go to another place (opt-in, `switcher`)

Give `switcher` and the surface also returns `Switcher`, the button for your
top bar that takes the person to another place: a group, a unit, or a place
of theirs outside any network. Leave it out and `Switcher` is `undefined`. It
is optional, so adding it is a minor; the manifest does not change.

```tsx
const { NetworkScreen, Switcher } = createWebTenantNetwork({
  …,
  switcher: { copy: switcherCopy }, // TenantNetworkSwitcherCopy, below
});

<Switcher
  current={{ id, name }} // where the person is: the button shows its name, its row is marked
  recent={recentIds} // the ids opened last, newest first: keep them with rememberPlace(recent, id)
  outside={[{ id, name }]} // places the person has outside any network (optional)
  figures={{ [id]: 'R$ 4.210' }} // a short figure at a row's end (optional)
  onChoose={({ id, name, kind, outside }) => goTo(id)} // where to go, and which section, is yours
  onAdd={() => openAdd()} // the add action at the end (optional)
  onOpenChange={(open) => holdPrompts(open)} // told on each open and close (optional)
  trigger="auto" // 'auto' (default) | 'named' | 'icon': the button's shape (optional)
  icon="Home" // an @12-apps/ui IconName: the place's mark (optional)
  iconGlyph={StorefrontOutlined} // an imported @12-apps/ui glyph for the mark, over `icon` (optional)
  size={HEADER_CONTROL} // the trigger's height and glyph size, with its xxs rung (optional; this is the default)
  nameSuffix=" · copy" // drawn after the name, never cut: only the name gives way (optional)
  label="Store A · copy" // the whole place, for the tooltip and copy.open(label) (optional)
/>;
```

- **Reads** through the same `client.readTree` as the screen, once when it
  mounts. A 403 means the person has no network. With no network place and
  one place outside or none, it renders nothing (also while that read is on
  its way, so nothing flashes); `isEnabled()` false renders nothing too.
- **A failed read** (an error or no answer) also renders nothing for that
  person (one place outside or none), so an outage never gives a one-place
  person a control that only says the read failed. The trade-off: someone in
  a network whose read failed, with one place outside or none, has no
  switcher until the page mounts it again (the read runs once, at mount). With
  two or more places outside the button shows and the failure is said inside
  it, with `retry`; once open it stays while the retry reads.
- **The button** shows the current place's name and a chevron, the name
  cut with an ellipsis past 220 px so a long name never pushes your bar's
  other controls; `icon`, when given, comes before it. Below 640 px wide
  (`trigger="auto"`, the default) it is only the icon (yours, or a neutral
  one) and the chevron. `trigger="named"` keeps the name at every width;
  below 640 px it is a phone's line under your brand: bare text, with no box,
  inline padding or `icon`, the name a caption, so the whole name shows where
  your bar has room for it (FUT-3819, FUT-9279; needs `@12-apps/ui` 6.246.0).
  `trigger="icon"` is the icon at every width. In every shape the whole name
  is the button's tooltip, and its
  accessible name is `copy.open(name)`. `nameSuffix` is drawn right after
  the name (its spaces kept) and never cut: past 220 px only the name gives
  way, so a suffix that tells two places apart stays in view, on a 320 px
  phone too, where the name is cut first (the owner, 2026-12-29). `label` names
  the place for the tooltip and `copy.open(label)` when the button shows a
  shorter name; absent, it is the name followed by the suffix.
- **Its size** is one value: `size` holds the button's height and its glyphs'
  size (the chevron and the mark), in design px, and the same pair for the
  narrowest phones (`xxs`, up to `HEADER_CONTROL_XXS_MAX_WIDTH`, 374 px). Pass
  the bar's own, `HEADER_CONTROL` from `@12-apps/ui/form/HeaderButton`, so the
  button and its neighbours follow it; absent, the button uses that same token
  (44 with 22 px glyphs, 40 with 20 px at xxs). The height is a floor
  (`minTapHeight`). `iconGlyph` (an import from `@12-apps/ui/icons/glyphs/`,
  such as `StorefrontOutlined`) is drawn where `icon` would be, and wins over
  it. Needs `@12-apps/ui` 6.239.0 or later: its Input `onSubmit` is how the
  search's Enter (the return key on a device) goes to the first hit.
- **`onOpenChange(open)`** is called with `true` when the switcher opens and
  `false` when it closes (never at mount). It is also called with `false` when the switcher
  unmounts while open, for example when a choice remounts your bar. Hold your one-time prompts (a
  trial pop-up) while it is open, so none opens over it.
- **Opens** under the button as a popover 340 wide and at most the screen's
  height less 240 px high (only its list scrolls); below 600 px wide, as a sheet from the bottom. Titled
  `copy.title` with the network copy's `close`. Escape, the veil and "close"
  close it and change nothing; focus goes back to the button.
- **Inside**: the search (`copy.search`, focused) finds groups and units at
  any depth and the places outside, accents and case aside; each hit shows
  its path under the network joined by " · ", and Enter (the return key on
  a device) goes to the first.
  Nothing found says `copy.nothingFound`. With no search: `copy.recent` (the
  first three of `recent` the person can still reach), `copy.network` (the
  tree, the network's rows in sight and every group closed, with the network
  copy's `unitCount` and `toggle`), and `copy.outside`. With 3 units or fewer
  the whole tree is open and the recent places are left out.
- **Choosing** a row closes the switcher and calls `onChoose`; the current
  place only closes it. A failed read shows the network copy's `readFailed`
  (or `refusals.lost`, after `onError` with `tenant-network.switcher.read`)
  with `retry`, inside the switcher.
- **Config errors.** `network.switcher` and `network.switcher.copy.<key>`.
- **On a device.** A React Native app imports the same
  `@12-apps/tenant/network/react`: its `react-native` export condition gives
  the device entry, with the same `createWebTenantNetwork`, config and types,
  whose surface is the switcher alone (no `NetworkScreen`: the tree and its
  panels are the web's, so a host that mounts one fails to type-check). The
  switcher is drawn by `@12-apps/ui`'s native components: a phone-wide window
  shows the icon shape (`trigger="auto"`), the sheet opens from the bottom,
  the search takes the caret as it opens and the return key goes to the first
  hit.

`TenantNetworkSwitcherCopy` holds `title`, `search`, `nothingFound`,
`recent`, `network`, `outside`, `add`, `open(currentName)` (the button's
name) and `choose(name)` (a row's name). The test ids are `switcher-trigger`,
`switcher-trigger-name`, `switcher-trigger-mark` (the icon-only shape),
`switcher-trigger-glyph` (the `icon` or `iconGlyph` before the name),
`switcher-trigger-chevron`,
`switcher-trigger-suffix` (the `nameSuffix`),
`switcher`, `switcher-search`, `switcher-list`, `switcher-row-<id>`, `switcher-toggle-<id>`,
`switcher-hit-<id>`, `switcher-recent-<id>`, `switcher-outside-<id>`,
`switcher-add` and `switcher-close`.

#### The places: port and rules (`createTenantPlaces`)

The network's places are your tenant rows, read and written through
`TenantPlacesPort`, which EXTENDS `TenantTreePort` (the four tree members keep
their meaning; a host that binds only the tree is unchanged). Every member is
required, checked at startup (`TenantConfigError`, key `places.<method>`):

```ts
import { createTenantPlaces, type TenantPlacesPort } from '@12-apps/tenant/network';

const placesPort: TenantPlacesPort<Tx> = {
  ...tree,                                   // treeNode, treeAncestors, treeDescendants, moveSubtree
  place: (id, tx) => …,                      // { id, parentId, path, kind, name, address, code } | null — one read
  placesBelow: (id, tx) => …,                // the place and everything below it — ONE prefix read
  placeChildren: (parentId, tx) => …,        // the places directly under it — one read
  addressTaken: (address, { parentId, exceptId }, tx) => …, // YOUR scope: the platform, or the parent
  createPlace: (draft, tx) => …,             // ONE row at `${draft.parentPath ?? '/'}${newId}/`; answer it
  renamePlace: (id, name, tx) => …,          // rows written
  setPlaceCode: (id, code, tx) => …,         // rows written; null clears
  deletePlaces: (ids, tx) => …,              // ONE statement over every id; rows deleted
};
const places = createTenantPlaces(placesPort, { hooks }); // hooks optional, each optional
```

- **Kinds.** `network` (always a root), `group` (under a network or a
  group) and `unit` (under a network, a group or another unit, at any depth:
  a hotel and its own restaurants; a group never sits below a unit, and
  nothing sits below a unit that stands alone as a root). The ids never reach a
  person: you name each kind in your own words.
- **Transactions.** `create`, `rename`, `setCode`, `move` and `delete` take
  your `tx`, required, and hand it to every port call and hook of the act.
  Every refusal is thrown before the first write; anything thrown (a refusal,
  your hook) leaves your transaction to roll the act back.
- **Hooks** (`TenantConfigError` `places.hooks.<name>` when one is not a
  function): `beforeCreate({ draft, contactEmail })`,
  `afterCreate({ place, contactEmail })` (the optional e-mail of who looks
  after a new place: the package sends nothing), `beforeMove` and
  `afterMove({ place, fromParentId, toParentId, rows })` (`place` as it is
  after the move: write your audit line on it), `beforeDelete({ place, places })`.
  A hook that throws undoes the act.
- **Refusals** (`TenantPlaceError`, `code` and `field`): `invalid` (an empty
  `name` or `address`, an unknown `kind`, a `code` that is not a string),
  `unknown-place`, `kind` (`parentId`: a place where its kind cannot sit),
  `code-taken` (`code`: a sibling has it, whatever the capitals, on create,
  set-code and move), `address-taken` (`address`: your `addressTaken` said so,
  on create and move), `not-a-group` (only a group is deleted), `has-units` (a
  unit anywhere below the group), `confirm-required` (the group holds empty
  groups: a dangerous act, asked first; `error.ids` names every place the
  delete would remove; call again with `{ confirm: true }` and all of them go
  in ONE `deletePlaces`). A move keeps the tree's `cycle` and `moved`
  (`TenantTreeError`). Your unique index on the code and the address is still
  what holds under two concurrent acts.
- **Concurrent acts on the tree: the parent foreign key is required.** A
  delete is planned from one read, so a place another transaction creates
  below the group before the delete runs must stop it: `deletePlaces` deletes
  NOTHING when a place outside `ids` has its parent among them. Give the
  parent column a foreign key with `ON DELETE NO ACTION` (or `RESTRICT`): it
  checks the latest rows and waits on the parent row's lock, so the statement
  throws even when the other transaction has not committed yet. A
  `NOT EXISTS` guard on the children in the same statement does NOT replace
  it: under READ COMMITTED it reads a snapshot with no lock, misses a child
  inserted by a transaction still open, and deletes every row. A `NOT EXISTS`
  guard may sit on top of the key, never instead of it. `delete` turns
  any count other than `ids.length` into `moved` and your transaction rolls
  back. The same foreign key makes `createPlace` throw when its parent was
  deleted since the plan.

#### The overview frame (`createWebTenantOverview`, `@12-apps/tenant/network/overview`)

A network's overview: a figures row, the table of the open place (the network
or a group) and the notices that need attention, grouped by unit. The frame
READS NOTHING: you pass the data as props and pass it again when it changes
(an event applied, a refetch); it re-renders with the groups the person opened
still open and "more" still expanded. What the caller may see is your filter:
the frame shows what it gets.

```tsx
const { NetworkOverview } = createWebTenantOverview({
  isEnabled: () => flags.overview,
  copy,                     // TenantOverviewCopy: every word
  figures: [                // the figures row, in order; the first leads
    { key: 'sales', label: '…', column: '…', format: (total) => money(total) },
    { key: 'open', label: '…', format: (total, units) => `${total} / ${units}` },
  ],
  urgency: ['late', 'closed', 'till', 'sold-out'], // notice kinds, most urgent first
});

<NetworkOverview
  read={{ state: 'ready', places, values, notices }} // or { state: 'loading' } / { state: 'failed', onRetry? }
  placeId={openId}          // a network or group; absent or unknown: the one top, or every top
  onOpenPlace={(id) => …}   // a group's name, a path step; null: the view of every top
  onOpenUnit={(id) => …}    // a unit's name
  onSeeNotice={(notice) => …}
/>
```

- **Places** are the network read's own `TenantNetworkTreePlace` rows.
  **Values** are `{ [unitId]: { [figureKey]: number } }`; a place's figure is
  the sum over every unit under it, at any depth (a missing or non-finite
  number counts 0, and a unit with none shows `copy.noFigure`). `format(total,
  units)` gets the sum and how many units it covers, so "11 of 12" is yours.
  A figure with a `column` is also a column of the table.
- **What opens.** `placeId` when it is a network or group in the places;
  else the one top. A caller with several tops (a grant at two groups) or
  units only at the top sees every top, as the network screen's tree draws
  them: each top a row, the figures and notices summed over all of them,
  `copy.title` and no path. Opening one of several tops reads as a group,
  and its path starts with a step back to that view: `copy.title`, which
  calls `onOpenPlace(null)` (drop your `placeId`).
- **The table.** At the network (or every top) the first column is
  `copy.placesColumn`, at a group the group's name. The first group among
  the table's rows starts open; each group has a toggle (`copy.toggle(name)`, `aria-expanded`) and its
  unit count (`copy.unitCount(n)`, hidden below 720px).
- **The title.** `copy.title` at the network; at a group its name, and under
  it the path from the top (`copy.pathLabel`), every step but the last a link
  to `onOpenPlace`. When the person opens a place from the frame (a group's
  name or a path step), the frame moves the focus to its title once your new
  `placeId` arrives; a `placeId` you change on your own leaves the focus alone.
- **Notices** are `{ id, placeId, kind, title, detail? }`, every word yours.
  Only the units under the open place are listed, each once, ordered by their
  most urgent notice (`urgency`; an unlisted kind last, ties in tree order),
  and inside a unit the same way. Seven or more units: the first five, then
  `copy.more(n)` shows the rest in place and moves the focus to the first
  unit it revealed. None: `copy.nothingPending`. Each
  notice has `copy.see` (accessible name `copy.seeLabel(title, unit)`).
- **Layout.** From 720px two columns (figures and table, then the notices);
  below, one column with the notices first.
- **States.** `loading`, `failed` (a retry only when you pass `onRetry`) and
  empty (no network or group in the places, or none of its units) use
  `copy.loading`, `copy.failed`/`copy.retry` and `copy.emptyTitle`/`emptyBody`.
- **On a device.** A React Native app imports the same
  `@12-apps/tenant/network/overview`: its `react-native` export condition
  gives the device entry, with the same factory, config, props and test ids.
  A phone-wide window draws the one-column layout.
- **Config errors** name the key: `overview.isEnabled`, `overview.copy.<key>`,
  `overview.figures[i].<key|label|column|format>`, `overview.urgency`.
- **Test ids**: `tenant-overview`, `-title`, `-path`, `-path-<id>`,
  `-figure-<key>`, `-table`, `-places-column`, `-row-<id>`, `-toggle-<id>`,
  `-open-<id>`, `-count-<id>`, `-cell-<id>-<key>`, `-attention`, `-nothing`,
  `-notices`, `-notices-<unitId>`, `-notice-<id>`, `-see-<id>`, `-more`,
  `-loading`, `-error`, `-empty` (each prefixed `tenant-overview`).

### The schema and the migration

- Copy the partial into your schema folder with
  `pnpm --filter @12-apps/tenant prisma:sync` (`prisma:sync:check` fails on
  drift). It is COPIED, never symlinked.
- The migration (`prisma/migrations/20261126120000_tenant_closings_and_exports`)
  is discovered from the installed package like every other `@12-apps/*`
  migration. It is additive: two new tables, no foreign key into yours.
- Moving existing closing or export rows into these tables is your own
  expand-and-contract: copy and dual-write from the release that first writes
  them, and drop your old tables only in a later release.
- **The tables have no foreign key, so nothing cascades.** A host that
  hard-deletes a tenant row deletes that tenant's `tenant_closings` and
  `tenant_data_exports` rows itself (or adds its own FK in a host migration).
