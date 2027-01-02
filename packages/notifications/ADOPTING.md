# Adopting @12-apps/notifications

This package is a **plug-and-play notification plugin** (12-15): one library,
reusable across repositories, exposing standardized surfaces. A host repo only
*points* at these surfaces — when the library updates, every host updates with
**no app changes**. The contract is the one `@12-apps/report-builder`,
`@12-apps/rbac`, `@12-apps/entity-lifecycle` and `@12-apps/payments-*`
established.

What it gives a host: an **always-on in-app inbox** (bell, badge, slide-over,
mark-read, soft delete, cursor pager), **per-user × per-category channel
preferences** with an availability probe, and **email / SMS / WhatsApp /
web-push transports** with delivery records, failure isolation and a retry
sweep — endpoints and screens included.

## The standardized plugin surfaces

| Surface | Export | What the host does |
|---|---|---|
| **Core** | `@12-apps/notifications` | Nothing to wire — the framework-free, storage-free vocabulary both halves share: types, the generator registry, the preference policy, the phone rules, the copy table, the inbox wire shape. Safe in a browser. |
| **Server** | `@12-apps/notifications/server` | Call `createApiNotifications({ db, contacts, transports })` and mount the `routes` it returns — the nine inbox / preferences / push-subscription endpoints, with parsing, statuses and the `{ data }` envelope inside. It also returns `notify` (the emit front door), `notifyByPermission`, `dispatchDeliveries`, `drainPending` and the three stores. |
| **Hono** | `@12-apps/notifications/hono` | `const notifications = notificationsRouter({ ...serverConfig, resolveActor }); app.route('/api/account', notifications.router)`. A one-call mount; `hono` is an OPTIONAL peer, so importing the root, `/server` or `/react` never resolves it. |
| **React** | `@12-apps/notifications/react` | Call `createWebNotifications({ apiBase })`. `BellWithPanel` is the whole feature as one element; `BellButton` + `Panel` are the pair for a host that wants the chrome around them; `useBellBadge` + `Panel` for one that draws its own trigger; `page` is the preferences screen you route to. pt-BR product copy and the origin host's test ids ship inside. |
| **Toast** | `@12-apps/notifications/toast` + `/toast/react` | Mount `<ToastHost dismissLabel={…} moreLabel={(n) => …} />` once at the app root; raise with `toast(…)` from anywhere. A toast whose state the host owns renders `<Toast>` / `<ToastPortal>` and lands in the same column. Framework-free queue; the React half draws it top-centre on the inverse surface. A toast raised with `placement: 'bottom'` is drawn above the host's bottom bar instead: pass the bar's height as `<ToastHost bottomOffset="var(--bottom-bar-height, 0px)" …>`. A host rule that moves the top column targets `[data-ui-toast-column=""]`; the bottom lane's marker is `"bottom"`. On a React Native host the same imports draw the native build; `bottomOffset` is a number of dp there. |
| **Web Push** | `@12-apps/notifications/web-push` | `sender: vapidPushSender({ subject, publicKey, privateKey })` on the `WEB_PUSH` declaration. Its own subpath because it is the only piece that needs `web-push` — an OPTIONAL peer a host that never enables the channel never installs. |
| **Mail layout** | `@12-apps/notifications/email` | `renderEmail(document)` → `{ subject, html, text }`. Framework-free and dependency-free. Turn it on for the EMAIL transport by declaring `layout`; the copy packs are `@12-apps/notifications/email/locales`. |
| **Previews** | `@12-apps/notifications/email/previews` | The preview catalogue and its two route descriptors. `@12-apps/notifications/email/previews/hono` is the one-call mount; `.../previews/react` is the operator screen, for the web and React Native. A SECOND wiring manifest — see "The mail layout and its preview console". |
| **Prisma** | `prisma/notifications.prisma` + `prisma/migrations/*` | Run `pnpm --filter @12-apps/notifications prisma:sync -- <host schema dir>`: the partial is **COPIED** into the host's multi-file schema folder — never symlinked (a symlinked migration is silently skipped by Prisma; a symlinked partial dangles under `turbo prune`). Migrations are discovered structurally from the installed package's `prisma/migrations` by the host's plugin-migration sync. |

## Host wiring rules (the ones that bite)

1. **The host resolves WHO; the package resolves the rest.** `resolveActor`
   answers `{ userId }` or `null` (→ 401 before any handler runs). There is no
   tenant and no permission list on that actor, and both absences are the
   design: every endpoint here is SELF-scoped — a user reads and writes their
   own inbox — so the authorization is applied by scoping every query to
   `userId` rather than by a guard that could be forgotten. An admin view of
   someone else's inbox would be a different surface with a different actor.

2. **`contacts` is not optional, and it is not the `users` table.** A transport
   needs an address: `getContact(userId) → { email, phone } | null`. The origin host's
   router read `users.email` / `users.phone` directly, which is the one thing in
   the pipeline that was always the host's — a package cannot know the shape of
   an identity table, and a host with phone VERIFICATION wants to answer the
   question differently:

   ```ts
   contacts: {
     async getContact(userId) {
       const user = await prisma.user.findUnique({
         where: { id: userId },
         select: { email: true, phone: true, phoneVerifiedAt: true },
       });
       if (!user) return null;
       // Only a VERIFIED phone is a destination — the whole reason this is a seam.
       return { email: user.email, phone: user.phoneVerifiedAt ? user.phone : null };
     },
   }
   ```

   `getContact` may also answer `locale` — the recipient's own language. It
   belongs here rather than on the event because it is a fact about the PERSON,
   not about what happened, and this package has no user table to read it from.
   Supplying it is what makes a bilingual generator mean anything: a
   notification is stored as rendered TEXT, so the language is fixed when the
   row is written, and the router asks for it at exactly that moment. Omit the
   field, or answer `null`, and every generator falls back to its own default
   exactly as before — which is the honest answer for a host that stores no
   per-user language yet.

   The tag is the RECIPIENT's, never the request's. The person who triggers a
   notification is routinely not the person who reads it, so resolving from
   `Accept-Language` would word the notice for the wrong human.

   Returning `null` means "no such recipient", and `notify` throws
   `UnknownNotificationRecipientError` on it. That is deliberate: a
   notification addressed to nobody is a caller bug, never a silent drop.

   The same answer at DISPATCH time — the account was deleted between the emit
   and the send — marks that notification's delivery rows `DEAD` rather than
   leaving them QUEUED, because a QUEUED row nobody can be reached at is a row
   every sweep picks up forever. So `getContact` must return `null` only for
   "there is no such person", never for a transient failure: **throw** on a
   database error and the sweep will retry.

3. **A channel is ON because it is DECLARED, not because an env var is set.**
   One entry per channel, and a channel with no entry reports
   `supports() === false` — no delivery row, nothing fake-sent:

   ```ts
   transports: [
     { channel: 'EMAIL', driver: 'resend', apiKey: env.RESEND_API_KEY, from: env.MAIL_FROM, appUrl },
     { channel: 'SMS', driver: 'twilio', accountSid, authToken, from, defaultCountryCode: '55' },
     { channel: 'WHATSAPP', driver: 'meta', accessToken, phoneNumberId, templateName,
       defaultCountryCode: '55' },
     { channel: 'WEB_PUSH', driver: 'vapid', publicKey, sender: vapidPushSender({ … }) },
   ]
   ```

   **A second vendor is one more entry**, either a built-in driver key or one of
   the host's own through `drivers` — and **zero** host code either way. An
   unknown driver key throws at MOUNT rather than at the first send: a typo'd
   vendor that silently disabled a channel is the failure this seam removes.

   Two things the phone channels REQUIRE, and one they warn about:

   - **`defaultCountryCode` is mandatory** on `SMS` and `WHATSAPP`. It used to
     default to `55` (the first host's market), which for a US adopter turned
     `4155552671` into `+554155552671` — a plausible Brazilian mobile — and sent a
     stranger the customer's order details. There is no country a published
     package can assume, so it assumes none and the omission is a compile error.
   - A number that will not normalize to E.164 makes the channel unavailable for
     that recipient (no delivery row, nothing sent) rather than being mangled.
   - Declaring `WHATSAPP` with **no `templateName`** logs a warning at mount:
     free-form text is only accepted inside Meta's 24-hour customer-service
     window, which cannot be tracked from here, so a host that emits
     business-initiated notifications that way has every send rejected.

4. **Duck-typed DB, never a generated client.** `db` is a lazy provider of the
   structural `NotificationsDb` seam over the four owned tables — a Prisma
   client satisfies it directly (`$transaction` included); the harness satisfies
   it with hand-written SQL. The argument shapes are CLOSED (documented in
   `src/server/db.ts`), so a non-Prisma host has a finite surface to fill.

5. **`categories` is product vocabulary, and REQUIRED.** There is no default:
   the host declares its own taxonomy, and the preferences screen
   renders whatever the api half was given — the taxonomy travels on the
   `GET /notification-preferences` payload, so the two halves cannot disagree
   about it. The packaged migration deliberately puts **no CHECK** on
   `notifications.category` for this reason; a host that wants one adds it.

6. **`generators` are registered from the OUTSIDE, and stay the host's.** A
   generator maps a domain event to `{ title, body, link, data }`, and the
   events are exactly what does not port: `order.paid`, `stock.low` and
   `short-payment` are the origin host's, not any host's. Pass them in `generators`,
   or call `registerGenerator` for a module imported later. The generator's
   `category` is what the router gates fan-out on.

   `generate` takes an optional second argument, `{ locale }` — the recipient's
   language, from `getContact`. Reach for it when your readers do not share one:

   ```ts
   const orderPaid = {
     type: 'order.paid',
     category: 'orders',
     // Resolved HERE, per notice — never where the generator is built.
     generate: (payload, context) => resolveCopy(ORDER_PAID_COPY, context ?? {}).of(payload),
   };
   ```

   Resolving where the generator is BUILT is the mistake this parameter exists
   to prevent: generators are registered once, at boot, so a table chosen there
   words every notification the process will ever write in a single language —
   and a host with one audience cannot tell the difference. A one-parameter
   `generate` stays valid and unchanged.

7. **Billing stays outside, and its gate is `channelPolicy`.** The money logic
   is the host's — this package never learns what a plan is. What it owns is
   *where the answer is asked for*: `(clientId, channels) => channels`, awaited
   per emit. A tenant-scoped emit keeps only the channels the plan covers, so a
   revoked transport **degrades** to the remaining ones rather than dropping the
   notification. A platform emit (no `clientId`) is never filtered.

   A policy that THROWS degrades to the **free** channels — the intersection of
   what the other gates allowed with e-mail + web push — and not to everything.
   The half of that which is "an extra notification beats a silent one" is why it
   does not fail closed: the dunning e-mail this system carries is how payment
   gets collected. But that argument only ever covered the free channels. Failing
   fully open billed the host for SMS and WhatsApp on a transient entitlements
   error, which are the two channels that cost money per message and the exact
   two its own gate was about to refuse.

   **One event's own channels: `emitChannelFilter`.** The plan gate sees a
   tenant and a type's `channels` sees a type; neither sees the event. When one
   emit must skip a channel because of WHAT it is about (an order already being
   told on another path, say), pass `emitChannelFilter(event, channels)`. It is
   handed the event (type, recipient, payload) and the channels that survived
   preferences, transports and the plan gate, and answers the ones this emit
   keeps. It only narrows (its answer is intersected with its input), it runs
   for platform emits too, and a throw degrades to the free channels exactly as
   a failed plan gate does. The inbox record is written either way.

8. **Dispatch is detached by default; hand it a queue in production.**
   `scheduleDispatch(notificationId)` puts the send on the host's worker
   (`@12-apps/jobs`, BullMQ, anything). The delivery rows are the durable
   record, so a queue that is unavailable costs latency, never a notification —
   and `drainPending()` on a cron re-dispatches FAILED rows and QUEUED/SENDING
   strays. `notify(event, { sync: true })` always sends in-process, which is what
   a test or a worker about to exit needs.

   **`drainPending` needs no lease, and you may run it on every instance.** Every
   send is CLAIMED first — one conditional `UPDATE` moves the row `QUEUED →
   SENDING` and the sender proceeds only if it moved exactly one row — so two
   sweeps, two cron runners, or the two app containers a zero-downtime rollout
   briefly runs cannot both send the same delivery. Three consequences worth
   knowing:

   - `drainPending(olderThanMs, take)` is BOUNDED (default 200 rows). A run
     cannot outlive its own interval and pile up behind itself.
   - Staleness is judged on `updated_at`, so a row the sweep just re-queued is
     not stale again on the next tick.
   - Nothing is retried forever: each claim spends one of `maxDeliveryAttempts`
     (default 5) and the last failure writes `DEAD`, which no sweep selects
     again. Without a ceiling a permanently invalid destination is a billed
     provider call on every sweep for the life of the row.

   `notify` opens **its own transaction** and a host cannot enlist in it (a
   Prisma `TransactionClient` has no `$transaction` to nest). So **call `notify`
   after your own transaction commits** — called from inside one, it commits an
   inbox row and dispatches an e-mail for a payment that then rolls back.

9. **`onCommitted` is where a realtime bus hangs.** The inbox row is written
   inside this package, and the bus that should announce it is a dependency this
   package must not gain. The listener fires AFTER the transaction — never inside
   it, or a subscriber would re-read and not find the row it was told about — and
   a listener that throws is logged, never propagated: the row is committed, and
   an observer must not turn a delivered notification into a 500. Pair it with
   `subscribe` on the web config, and the badge is pushed instead of polled.

10. **`notifyByPermission` needs `audience`, and it is your engine.** "Tell
    whoever can act on this" is resolved against the host's real authorization
    engine through two queries — `listCandidates(tenantId)` and
    `getPermissions(userId, tenantId)`. The package owns the fold: the **AND**
    (not OR — pair the permission that HANDLES the thing with the one that gates
    the SURFACE it links to, and every addressee is someone that surface's own
    guard will serve), the dedup, the refusal of an empty permission list, the
    per-recipient isolation — of BOTH host queries, so a candidate whose
    `getPermissions` throws is skipped as `audience-error` and the rest are still
    notified — and the log line that tells "nobody holds it" apart from "every
    dispatch failed". Two rules for your implementation:

    - `listCandidates` must be **bounded to people who hold a role**. The origin host's
      requires a role grant, which keeps a store's storefront BUYERS out of a loop
      that resolves permissions one user at a time.
    - `getPermissions` must be **scoped to the tenant**. Unioning a user's grants
      across tenants notifies someone about a store whose money they have no
      authority over, and no upstream `where` can save it — that user is already
      a candidate.

    Configure no `audience` and the method rejects loudly rather than resolving
    to "nobody", because the alternative is a money alert nobody gets.

11. **Mount order.** Nothing in this surface is shaped `/:id`, so it captures no
    host route. The reverse is not free: a host route shaped
    `/notifications/:id` under the same prefix, registered first, captures
    `GET /notifications/unread-count`. Mount `notifications.router` before any
    such route.

12. **The service worker is the host's.** `enableWebPush` registers `/sw.js` by
    default (`webPush.swPath` overrides it) and the file itself lives in the
    host's public directory — path-routed SPAs each control their own scope. On
    iOS there is no browser-level Web Push at all, so pass
    `webPush.needsInstallFirst` + `webPush.installHint` and the screen shows the
    one instruction that leads somewhere instead of an "Ativar" button that asks
    no permission and creates no subscription.

    One property of the packaged screen worth knowing, because it explains a
    request you will see: a push **endpoint is per browser PROFILE, not per
    user**, so on a shared machine the second person to click *Ativar* re-owns
    the row and the first person's subscription is gone. Re-owning is the safer
    of the two designs — one row per `(userId, endpoint)` would push A's
    notifications to a browser now used by B, encrypted to B's keys, which
    decrypt — so the screen instead stops trusting the browser alone: it reads
    `GET /push-subscriptions?endpoint=…` and shows *Ativar* again whenever the
    server no longer has that endpoint under the caller. That also recovers the
    404/410 prune case. A re-own is logged (both user ids, never the endpoint).

13. **These endpoints are cookie-authenticated WRITES. CSRF is yours.** Eight of
    the nine change state, and `resolveActor` typically reads a session cookie —
    so the host, not this package, owns the cross-site question. In the origin host it
    is fully mitigated by the Auth.js cookie's `SameSite=Lax`; a host
    authenticating with `SameSite=None`, or one whose `resolveActor` trusts a
    header a proxy sets, inherits an unguarded write surface. The one that matters
    most is `POST /push-subscriptions`: a cross-site request riding the victim's
    cookie can register the ATTACKER's endpoint and keys under the victim's
    account, after which the attacker's browser receives the victim's
    notifications and can decrypt them. So: **enforce `SameSite` on the session
    cookie, or check a CSRF token in `resolveActor`.**

    What the package does do is refuse to parse a body whose `Content-Type` is
    not JSON. `text/plain`, `multipart/form-data` and
    `application/x-www-form-urlencoded` are the three types a cross-site `fetch`
    or a plain `<form>` can send with no preflight; refusing them means such a
    request must earn a preflight the browser will then deny. That is a speed
    bump, not the defence — it does not help a host whose cookie is
    `SameSite=None` and whose attacker can send `application/json`.

14. **One person, several apps: narrow by STORE and by SIDE.** A host that
    installs more than one app per person — one per store's origin, or a
    customer app beside a staff app — answers each with only its own rows.
    Both scopes are set by `resolveActor`, from whatever tells the host which app
    is asking (its hostname, its route, a header its own app sends). Neither can
    WIDEN anything: each only narrows a read that is already the caller's own,
    so the worst a forged value can do is hide or re-sort the caller's own rows:

    | actor field | narrows | a row with `NULL` there |
    |---|---|---|
    | `scopeClientId` | inbox, badge, "mark all read"; stamps a push subscription's `client_id` | is platform-wide, and every store sees it |
    | `scopeSide` | the same, by `notifications.side`; stamps `push_subscriptions.side` | is unclassified, and every side sees it |
    | `pushSide` | only the stamp: `null` registers a browser that receives EVERY side | — |

    A notification's side comes from `sideOf(type)` on the server config, in
    your vocabulary (`customer`, `staff`); a type it does not name stays
    unclassified. The push fan-out applies both rules: a subscription receives
    a notification when its store and its side each either match or are
    `NULL`. A host that sets neither sees no change at all — which is also what
    every row written before these columns existed reads as.

    A host with a HAND-WRITTEN database adapter (rule 4) has one more thing to
    carry: `side` is a new column on both tables and a new field on the rows,
    the create/upsert arguments and `TransportRecipient`, and the push `where`
    gains an `AND` key for the side rule beside the store rule's `OR`. Left
    out, the adapter fails to COMPILE on the new required fields; the one silent
    gap is a `where` mapper that drops the `AND` key, which pushes every side
    (never another store's). A Prisma client needs no code — the shapes pass
    straight through — but it does need the column: sync the partial and the
    migration, regenerate and migrate BEFORE the bumped package serves traffic,
    or every emit throws on the unknown `side` argument.

15. **Attention pushes: the level is the DEVICE's, so the app sends it.** A
    notification whose `data` carries `attention` (`ATTENTION_DATA_KEY`) set
    to `calm`, `late` or `spent` reaches only the devices whose
    `push_subscriptions.attention_push` level wants it (README, "Attention
    pushes, filtered per device"). Three things are the host's:

    - **The column.** Additive (`20261002130000_push_attention_level`, NULL =
      every attention push): sync the partial and the migration, regenerate
      and migrate BEFORE the bumped package serves a request that sends a
      level. A host that never sends one writes nothing to the column.
    - **The level, on every subscribe.** `POST /push-subscriptions` with
      `attentionPush` — at subscribe time and on every change. Absent keeps
      the stored level; a re-owned endpoint (another user, same browser) falls
      back to NULL unless the request names one.
    - **The open app.** Rule 12's service worker skips `showNotification` when
      one of its clients is visible: the person is already looking at the
      button, which has its own sound.

    A HAND-WRITTEN adapter (rule 4) carries `attentionPush` on the row and the
    upsert arguments. Two silent gaps: an update that writes `null` when the
    argument is ABSENT wipes every device's choice on re-subscribe, and a
    `WebPushSubscriptionSource.list` that drops the field makes every device
    read as "all".

16. **Paid channels: consent, opt-out, caps and receipts are opt-in, and the
    words are yours.** None of the four changes anything until configured.

    - **The schema first.** `20261116190000_paid_channel_consent` is additive
      (two nullable columns, two tables, a widened status CHECK): sync,
      regenerate and migrate BEFORE the bumped package serves a request. A
      HAND-WRITTEN adapter (rule 4) fills `notificationChannelConsent` and
      `notificationSendCounter` — and every conditional write there must be ONE
      statement whose WHERE is the precondition (`count < cap`, `askedAt IS
      NULL`, `code_attempts < max`, the resend slot): a read-then-write passes
      the cap under concurrency. Add the FK `user_id → users(id) ON DELETE
      CASCADE` in your own migration, as for the other tables.
    - **`requireConsent` + `consent`.** `methods` (per channel: `REPLY` where
      the channel carries replies, `CODE` where it cannot), `confirmKeywords`
      and `optOutKeywords` (whole-reply words, folded; the mount refuses empty
      lists — the package ships no language), `defaultCountryCode`, and
      `message(input)`: the confirmation's words, with `input.code` for a code
      and `input.firstName` when your `contacts.getContact` answers one.
      `requireConsent` decides where a confirmation is NEEDED; an opt-out is
      honoured on every paid channel as soon as `consent` is configured, in
      `requireConsent` or not (a number that said stop gets nothing more there).
    - **The WhatsApp confirmation is a TEMPLATE.** Outside the 24 h window Meta
      accepts only approved templates, and the confirmation (a question with a
      reply button) is not your generic alert template. Register it with Meta
      and answer it from `consent.whatsAppTemplate(input)` as `{ name,
      language?, bodyParameters, quickReplyPayloads? }`; the reply button's
      TITLE (fixed in the template) arrives as the reply's text, so make it one
      of your `confirmKeywords`. Only the confirmations the engine builds carry
      their own template; a notification's `data` cannot name one. Body
      parameters are sent without newlines or tabs (Meta rejects them).
    - **The inbound route is yours.** Verify and parse (Meta: `@12-apps/messaging`,
      whose `hooks.onUnclaimedEvents` hands you the events of EVERY account no
      connection names on a shared app — keep only those whose `accountId` is
      YOUR number's; Twilio: `verifyTwilioSignature` + `parseTwilioCallback`).
      Normalise Meta's `wa_id` before passing it as `from`: for many Brazilian
      mobiles it lacks the 9th digit, and an exact match against the stored
      `+55…9…` number would miss the SIM or SAIR. Then
      call `api.consent.applyInbound({ channel, from, text | optOut, at,
      externalId })` for a reply and `api.applyDeliveryReceipt(...)` for a
      status. Retry a receipt that answered `applied: false` later: it may have
      raced its own SENT write — but never one that answered `reason:
      'not-tracked'`: that is a confirmation message's receipt, final. Pass
      Twilio's callback URL to `parseTwilioCallback(params, { url })` and Meta's
      `biz_opaque_callback_data` through `confirmationOfWhatsAppStatus`, and hand
      the result on as the receipt's `confirmation`.
    - **A phone change** calls `api.consent.forgetDestination(userId)`. Even
      without it a changed number is unconfirmed (every check compares the
      stored number with the current one), but the call clears the stale rows.
    - **Numbers already receiving** before you turned consent on:
      `api.consent.grandfather([{ userId, channel }])` keeps them receiving, and
      `api.consent.askGrandfathered({ take })`, from a job, asks each one once.
      A permanent delivery failure on a grandfathered number drops it.
    - **`caps`** takes RESOLVERS (`perRecipientDaily()`,
      `perTenantMonthly(tenantId)`, `timeZoneOf(tenantId)`), read per emit, a
      required `timeZone`, and `onTenantCapReached(tenantId, period)`. A
      resolver that throws, or a counter statement that fails, drops the paid
      channels of that emit; the inbox row and the free channels are still
      written. A seam without `notificationSendCounter` is reported at mount.
    - **A GUEST — a phone with no account — is told with `api.notifyGuest({
      type, recipient: { phone, clientId, locale? }, payload })`.** Your call is
      the consent decision (the person asked, in person, to be told on this
      phone about this one thing), so what a guest may get is narrower than an
      account: only the paid phone channels the TYPE declares in `channels`
      (required; a type that declares none is refused), none in
      `requireConsent` (a guest cannot confirm), the store's `channelPolicy`,
      never past a STOP the number gave (any account's, or the guest's own:
      an inbound opt-out or a provider refusal of the number records a guest
      row by number), and within `caps` — the day counted on
      `guest:<E.164>`, the store's month as usual. Preferences and
      `emitChannelFilter` are not consulted (a guest has none, and your hook
      reads an account). The row has no `userId` and the number in
      `recipientPhone`: it is in nobody's inbox, `onCommitted` is not told, and
      a transport sees `recipient.guest === true` with `userId: ''`. It needs
      `consent` configured, and rejects otherwise. Schema: migration
      `20261126160000_guest_phone_recipient` (expand-only) makes both
      `user_id` columns nullable; a NULL passes your `user_id → users` FK.
    - **Two more routes** (`/phone-confirmation/resend`, `/phone-confirmation/code`)
      are mounted when `consent` is configured; they are cookie-authenticated
      writes like the rest (rule 13).

## The minimum host

```ts
// server
import { notificationsRouter } from '@12-apps/notifications/hono';
import { vapidPushSender } from '@12-apps/notifications/web-push';

const notifications = notificationsRouter({
  db: getPrismaClient,
  contacts: { getContact: (id) => loadContact(id) },
  transports: [{ channel: 'EMAIL', driver: 'resend', apiKey, from, appUrl }],
  generators: [orderPaidGenerator],
  resolveActor: async (c) => {
    const session = await auth(c);
    return session ? { userId: session.user.id } : null;
  },
});
app.route('/api/account', notifications.router);

// frontend
import { createWebNotifications } from '@12-apps/notifications/react';

const notifications = createWebNotifications({ apiBase: '/api/account' });
// header:  <notifications.BellWithPanel onNavigate={navigate} />
// route:   <Route path="/account/notifications" element={<notifications.page />} />
```

## Adopting the schema

```bash
# 1. the partial, COPIED into the host's schema folder
pnpm --filter @12-apps/notifications prisma:sync -- packages/prisma/prisma/schema

# 2. the migrations, discovered structurally by the host's plugin sync
pnpm --filter @12-apps/prisma prisma:sync-plugins

# 3. drift is a red CI step, not a surprise at deploy time
pnpm --filter @12-apps/notifications prisma:sync:check
```

The migration is **replay-safe per column**, because the first adopters already
have these tables: `CREATE TABLE IF NOT EXISTS` is followed by one
`ADD COLUMN IF NOT EXISTS` per column, and the CHECKs are guarded by a
`pg_constraint` lookup. `CREATE TABLE IF NOT EXISTS` alone is the trap it
avoids — it skips the whole table, so a host whose table predates a column
silently never gets that column, and the failure surfaces later as a
missing-column error in production.

Two statements are deliberately NOT existence-guarded, because they must
**converge** rather than be skipped:

- the delivery `status` CHECK is `DROP CONSTRAINT IF EXISTS` + `ADD`. The value
  set widened (`SENDING`, `DEAD`), so an adopter holding a constraint under that
  name holds the old three — and a guard would keep it, rejecting the claim's own
  `SENDING` write at runtime with a CHECK older than the claim;
- the sweep's index moved from `(status, created_at)` to `(status, updated_at)`,
  so the old one is dropped and the new one created.

Both are idempotent, which is the property replay safety actually needs.

The `attempts` column is new too; an adopting host gets it at `0`, which is the
correct starting point ("no claim spent yet").

There are **no foreign keys into host tables**: `user_id` and `client_id` are
by-value scalars. Add your own in a host migration — `ON DELETE CASCADE` on
both is the recommendation, so a deleted account takes its inbox with it.

## The mail layout and its preview console

Both are optional and independent of everything above: the layout is a pure
function, and the console declares no `db`, so adopting either touches no schema.

### 1. Turning the layout on for the EMAIL transport

Add `layout` to the driver declaration. Without it you keep the previous
rendering byte for byte — this is opt-in because `brand` and `chrome` are
REQUIRED with no default, so making them mandatory would break every host
already declaring EMAIL, at runtime, on the first send.

```ts
import { PT_BR_EMAIL_CHROME } from '@12-apps/notifications/email/locales';

{ channel: 'EMAIL', driver: 'resend', apiKey, from, linkLabel: 'Ver detalhes',
  layout: { brand: 'Loja Exemplo', chrome: PT_BR_EMAIL_CHROME, locale: 'pt-BR' } }
```

`theme` may be omitted; the layout ships a neutral grey-on-white palette. That
one asymmetry is deliberate and argued in `src/email/theme.ts`: a wrong-language
default is invisible until a customer complains, where a missing theme is
visible in the first preview.

For a host whose recipients do not share a language, resolve `chrome` per
message rather than at the mount — a mail's language is the RECIPIENT's, not the
request's.

### 2. YOU gate the console. The routes only ask

`emailPreviewRoutes` declares `kind: 'authenticated'` on both descriptors — the
wiring contract's word for "behind the host's session resolution and its RBAC".
It names no permission id, because the ids are yours. **So the descriptor asks
for a gate; it cannot supply one.**

The surface publishes your whole transactional-mail inventory and the exact
wording and link shape of your verification and password-reset mails — the
reference somebody writing a convincing phishing mail for your product would
want. Mount it behind whichever gate you already use for platform staff:

```ts
import { emailPreviewsRouter } from '@12-apps/notifications/email/previews/hono';

app.use('/api/platform/email-previews/*', requirePlatformOperator);
app.route('/api/platform/email-previews', emailPreviewsRouter(previews).router);
```

`allow` on the config is there for a host that would rather state the refusal
once in the config than mount middleware around the router. Either is fine;
neither is optional.

### 3. Declare the SOURCES — and expect to be asked repeatedly

A package cannot know that you send a "your quota is exhausted" notice, let
alone what data it renders from. So you declare sources, and each is asked
**per request**:

```ts
const previews = {
  sources: [authMailSource(), notificationMailSource()],
  locales: ['pt-BR', 'en-US'],
  defaultLocale: 'pt-BR',
};
```

Per request rather than once at the mount, because domain modules typically
register their messages as an import side effect. A catalogue built once lists
whatever happened to be imported first — which looks exactly like a product that
sends fewer mails than it does.

Ids must be unique across every source; a duplicate THROWS, because the
alternative is one message unreachable and the other ambiguous, silently.

### 4. `coverage` is optional, and worth writing

A catalogue that quietly omits a message looks exactly like a product that does
not send it. Report what you cannot show — a message with no sample data, or
sample data for a message that no longer exists — and the screen renders it as a
warning strip. Pair it with a unit test asserting `missing` is empty, and a mail
added without a sample becomes a red test naming the type rather than a gap
nobody sees.

### 5. Adopt it as the SECOND manifest

`@12-apps/notifications-email-previews` is a separate manifest from the same
package, so a host mounts the inbox and declines the console (or vice versa) in
writing rather than silently getting both behind one gate:

```ts
host.adoptServer({
  manifest: notificationEmailPreviewsManifest,
  server: notificationEmailPreviewsServerManifest,
  bindings: { http: { mountPath: '/api/platform/email-previews', config: previews } },
});
```

The web half binds `{ apiBase, copy }`, with `copy` a pack passed by name —
`EN_US_EMAIL_PREVIEW_COPY` or `PT_BR_EMAIL_PREVIEW_COPY` from
`@12-apps/notifications/email/previews/react`.

**Your frame scrolls the page.** The page draws no scroll container of its own:
mount it inside the part of your shell that scrolls (on a device, `Screen` from
`@12-apps/ui/layout/Screen`). On the web, beside the
message, the list stays put while you read. On a device it does not: it scrolls
away with the page. So does it on both where there is no room for both columns
(under about 704 px) and the message goes below the list.

**On React Native** the same import gives the same page. Four things are yours:

- `react-native-svg` (15.0.0 or later), a native module you install. It draws
  the icons of `@12-apps/ui`, and Metro cannot bundle the page without it.
- `react-native-webview` (13.3.0 or later), a native module you install. The
  mail is drawn by `HtmlFrame` from `@12-apps/ui`, which needs it, and Metro
  cannot bundle the page without it. Keep the `@12-apps/ui` this package brings, or a
  later one: an older `HtmlFrame` cannot draw the Mobile width.
- `UiProvider` from `@12-apps/ui/provider` around the page, for the theme.
- An absolute `apiBase` (`https://…/api/platform/email-previews`): a device has
  no origin for `/api/…` to be relative to.

**Where the choice is kept.** On the web the open message and its language are
`?id=` and `?locale=` in the address, so a link opens the same mail, and the
hash and your other parameters are left alone. With no address, as on a device,
the page keeps both itself: they last while the page is mounted and start again
when it is mounted anew.

### 6. Nothing can be sent from the console

It holds no driver, no transport and no address, and `render` is pure by the
contract `EmailPreviewMessage` states. The one mistake a preview surface must be
incapable of — putting a sample in somebody's inbox — is not reachable from that
code at all, rather than merely not done.

## Live activities (optional)

The panel's second kind of entry: ONGOING STATE, pinned above the inbox list.
Off unless you configure it, and off means *nothing rendered* — no section, no
heading, no reserved space. `README.md` carries the argument and the full shape;
this is the adoption contract.

**You supply two things and this package owns the rest.**

```ts
createWebNotifications({
  …,
  liveActivities: {
    useActivities: ({ active }) => useMyLiveThings({ enabled: active }),
    messages: { sectionTitle, openActivity, updated },
  },
});
```

1. **Where they come from.** A HOOK, not a fetcher and not a factory-time
   subscribe — the answer almost always lives in React context (your tenant,
   your session, your query client), which is the same reason
   `NotificationsSignalHook` exists one seam over. `active` is `false` while the
   panel is shut; pass it to your query's `enabled`. Ignoring it is correct and
   merely costs money — but that money is now real: the BELL calls this hook
   too, and the bell is mounted for as long as your app is. There is no
   "unopened inbox is free" any more. A host answering with a poll polls for
   every signed-in reader on every screen; answer from a pushed cache if you
   can.
2. **Three sentences**, in their own pack rather than on
   `NotificationMessages` — live activities are opt-in, and requiring copy for a
   section you never render is the tax that gets a required-config change
   reverted instead of adopted.

Optional: `renderIcon` (the mark on the left of the default card) and
`renderCard` (your own BODY for an activity the default card cannot draw —
return `null` for the rest). With `renderCard` the link, its name, the live
announcement, the seen record and the clock (`context.now`) stay ours; your node
must be presentational. `README.md` › *A card of your own shape* has the
contract.

**Two rules that are ours, not yours:**

- A live activity DOES count on the bell, and it is not counted as unread. The
  badge's number is `unread + live`, and its TONE says which: `primary` when
  something has happened, `neutral` when the only thing there has already been
  looked at. That distinction is the answer to the original objection — a number
  no amount of reading can clear — which is why the tone exists at all.
- **An inbox notification about a subject you also report as live is counted
  TWICE on the bell** — once as the unread row, once as the activity. That is
  not a reason to stop sending them: the section below tells you to tag them
  with `LIVE_SUBJECT_KEY` precisely so the phone collapses them, and the row is
  still the record the reader re-reads later. It is a reason to decide which
  surface owns the COUNT before you turn live activities on, because this
  package does not decide it for you yet.

  Answering it means the server saying which unread rows name which subject.
  That was built and pulled, on contract grounds rather than arithmetic ones:
  the extra field breaks an adopter that publishes this response as a closed
  schema, and every host pays the read — including one with no live activities
  at all. The way through is an opt-in the surface asks for. See the docblock on
  `src/react/bell-badge.ts` for the full account.
- It leaves when your hook stops returning it. There is no dismiss, no read and
  no delete — the subject finishing is the only exit, which is what stops the
  section becoming a second inbox.

**On a phone**, put the activity's id on the notifications you already send
about the same subject:

```ts
import { LIVE_SUBJECT_KEY } from '@12-apps/notifications';   // the root entry

data: { [LIVE_SUBJECT_KEY]: `order:${orderId}` }
```

(`LiveActivity` itself comes from either entry — the root or `./react` — so the
hook and the type it returns are one import line.)

**If you draw your own bell**, take `useBellBadge` from the factory rather than
`useUnreadCount`:

```ts
const { count, hasNew } = notifications.useBellBadge({ enabled: signedIn });
```

`useUnreadCount` counts inbox rows and knows nothing about what is happening
right now, so a host rendering it in its own chrome gets a bell showing NOTHING
while a pinned entry sits inside the panel it opens. `useBellBadge` is the hook
this package's own bell uses, so the two cannot disagree — `hasNew` is the
`primary`/`neutral` decision above, said in a way your chrome can paint however
it likes. It counts what that bell counts, double count included.

It returns a new object each render, like any hook returning a literal. Reading
`count` and `hasNew` straight into your JSX — what the bells above do — needs
nothing; putting the object itself in a dependency array or through
`React.memo` wants a `useMemo` on your side.

Without `liveActivities` configured it is `useUnreadCount` plus
`hasNew: count > 0`.

`formatWebPush` turns it into `tag` on the push payload; your service worker
passes `tag` to `showNotification` and the tray keeps ONE entry per subject
instead of one per stage. The worker is still yours (rule 12) — a worker that
ignores `tag` behaves exactly as it does today.

## Actions on a row (optional)

A row is one stretched link: tapping it opens the notification's target. When a
notification asks for a decision, pass `renderActions` and the host's own
controls are drawn on the row:

```tsx
createWebNotifications({
  // ...
  renderActions: (notification) =>
    notification.type === 'request.pending' ? (
      <>
        <Button onClick={() => accept(notification)}>{copy.accept}</Button>
        <Button onClick={() => decline(notification)}>{copy.decline}</Button>
      </>
    ) : null,
});
```

- `null` or `undefined` (or a boolean) for a notification draws the row exactly
  as it was; with no `renderActions` at all, nothing changes in the DOM.
- The controls sit BESIDE the link, never inside it: they are real controls, in
  the tab order after the link and the delete control, unlike `renderCard`'s
  body, which must be presentational. A click on one never opens the link.
- An action does not mark the row read (opening it does). Call `store.markRead`
  from your handler if it should.
- Layout is ours: the controls start from the left, side by side when they fit
  and each across the row when the row is narrower than 15rem (a container
  query, never the viewport), and a control is held to a 40 px floor below 600 px
  of row width. Pass the controls as direct children of one fragment (or an
  array) so each is one flex item.
- Called during the row's render, once per row per render: return an element,
  keep hooks in the component it names, and do not throw. The words on the
  controls are yours.

### The attention list

The same slot exists on the attention button's list (the "+N" popover): set
`renderActions` on a kind's view.

```tsx
attentionView<SeatRequest>({
  // icon, describe, renderSheet ...
  renderActions: ({ item, close }) => (
    <>
      <Button onClick={() => { decline(item); close(); }}>{copy.decline}</Button>
      <Button onClick={() => { accept(item); close(); }}>{copy.accept}</Button>
    </>
  ),
});
```

- Same contract as the inbox slot: `null`, `undefined` or a boolean draws the
  row exactly as it was, and `renderSheet` / `onOpen` stay the row's own.
- The controls are drawn under the row's own button, never inside it, after it
  in tab order; an action never opens the row. `close` shuts the list.
- The layout rules are the same container queries (left start, each across the
  row under 15rem, a 40 px floor under 600 px of row width).
- **The head item.** The dock button is one target and cannot hold controls, so
  while the head's kind returns actions the list also holds the head as its
  first row, and tapping the dock button opens that list instead of the item
  (the head's own row, in the list, opens it). That is the one-tap path for a
  lone pending item, and an item keeps its actions when it becomes the head,
  because the answer is read for the head on every render. A head whose kind
  returns nothing behaves exactly as before: the button opens the item and the
  list holds only the others. `renderActions` is therefore called once more per
  render for the head to ask this, so keep it pure.
- Optional `messages.pendingTitle` words the list's heading while it holds the
  head ("Waiting" rather than "Also waiting"); omitted, `othersTitle` is used.

## On React Native

`@12-apps/notifications/react` and `/manifest/web` declare a `react-native`
condition: the bell, the panel, the live cards and the preferences screen are one
source, drawn by the native pieces of `@12-apps/ui`. What a device host adds:

```tsx
export const notifications = createWebNotifications({
  apiBase: 'https://api.example.com/account', // absolute: a device has no origin
  transport,                                  // or its own, with the session it holds
  messages,
  webPush: { devicePermission },              // optional, below
});

<UiProvider>
  <StorageProvider binding={storage}>
    <PortalHost>{app}</PortalHost>
  </StorageProvider>
</UiProvider>
```

- `StorageProvider` (`@12-apps/ui/utility/Storage`) keeps which live activities
  were seen. Without it they are remembered until the app closes.
- `PortalHost` (`@12-apps/ui/utility/Portal`) is where the panel opens.
- `webPush.devicePermission({ ask })` answers `granted`, `denied` or
  `undetermined` for the device's own push. It is called with `ask: false` when
  the preferences screen mounts, and must then only read; with `ask: true` when
  the reader presses the button, and may then prompt. Register the push token
  with your server yourself: this package sends to browsers only. Without the
  function the card is not drawn.
- The browser's push functions (`enableWebPush` and the three beside it) are not
  exported there, and the client behind them is not bundled.
- A device ties no description to a link, so the body of `renderCard` stays in
  the screen reader's order there, after the card's link.
- The 40 px floor of `renderActions` is a web rule: nothing on a device can
  restyle your control, so give each its size (`tapSize` or `minTapHeight` on
  ui's `Button`).
- `@12-apps/notifications/attention/react` has a native build too: the same
  button, dock, folded tab, list and settings. Mount `AttentionHost` in the app's
  ROOT view, beside the scroller and never inside it, under the `PortalHost` its
  list opens at. `bottom` is a number of dp there (a CSS length counts as 0), and
  the bottom safe area is added to it. Hand in `sounds.play` and `storage`
  (README, "On a phone"). `unlockAttentionAudio` is not exported.

## What does NOT come with it

- **The events.** Generators are host code (see rule 6).
- **A queue.** `scheduleDispatch` is a seam, not an implementation.
- **A plan model.** `channelPolicy` answers; it does not decide.
- **An authorization engine.** `audience` answers; it does not decide.
- **A service worker.** The file is the host's (rule 12) — including the four
  lines that read `tag` off a live push.
- **Anything to BE live about.** `useActivities` is a seam; this package has no
  idea what is happening in your product, which is the point.
- **The mail INVENTORY.** The preview console renders what you declare as
  sources; it cannot discover what your product sends.
- **A brand, a palette or a sentence.** The layout requires the first, defaults
  only the second, and ships the third as packs you pass by name.
