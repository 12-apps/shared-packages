# @12-apps/messaging

A channel-agnostic conversational messaging connector. A tenant connects an
account on a messaging channel (a WhatsApp number today); the people who write
to it become **conversations**; what they write is stored, handed to the host,
and answered through the same channel. Each channel is an **adapter**; the
engine knows no channel.

WhatsApp Cloud API is the first adapter, at `@12-apps/messaging/whatsapp`.
E-mail, a chat workspace or any other channel joins later as one more object
of the same shape.

How a host adopts it: [ADOPTING.md](./ADOPTING.md).

## What the engine holds

| | |
|---|---|
| **Connections** | One row per account a tenant connected (`messaging_connections`). The channel's account id (WhatsApp's `phone_number_id`) is UNIQUE across tenants: an inbound event names the account, and the account names exactly one tenant. The credential (a business token) is SEALED through the host's encryption port; the package never sees a key, and never returns or logs the credential. Status `CONNECTED`, `REVOKED` or `ERROR`. |
| **The inbox** | Every verified delivery, raw, stored BEFORE the 200 (`messaging_inbox_deliveries`), unique on the SHA-256 of its body — a channel with no per-delivery id redelivers the same bytes. Processing state `PENDING` / `PROCESSED` / `FAILED`, attempts, the error. |
| **Conversations** | One per `(tenant, channel, contact)` (`messaging_conversations`). Owner state `AGENT` / `HUMAN` / `CLOSED` / `OPTED_OUT`, `lastInboundAt` (the service window counts from it), `lastMessageAt`, and a structured `summary` (JSON) with `summaryUpdatedAt`, which OUTLIVES the text. |
| **Messages** | Both directions (`messaging_messages`): kind (`TEXT`, `INTERACTIVE`, `AUDIO`, `OTHER`), body, an interactive message's choices, transcript, the channel's id (UNIQUE per channel: a redelivered message is a no-op), delivery status with one timestamp per receipt, and the author (`CONTACT`, `AGENT`, or `STAFF` with an optional staff user id). |

Host-specific links — a cart, a service mode, a customer record, the sale a
conversation led to — are NOT here. The host keeps them in its own tables,
keyed by the conversation id.

## The pipeline

```
POST /webhooks/messaging/:channel
  ├─ unknown channel ............................ 404
  ├─ signature over the RAW bytes fails ......... 401, nothing stored (fail closed)
  ├─ store the raw body (dedupe on its hash) .... 500 if the store fails, so the channel redelivers
  └─ 200, and queue messaging.process-delivery

messaging.process-delivery (a job)
  ├─ parse the stored bytes through the channel's adapter
  ├─ per event, resolve the tenant: the event's account against the connections
  │    unknown, revoked or in error ............. dropped (the edge already said 200)
  │    unknown only, with hooks.onUnclaimedEvents  handed to the host (see below)
  ├─ message  → create or re-open the conversation, update lastInboundAt,
  │             store the message (a known channel id is a no-op),
  │             then the host's onInboundMessage({ conversation, message })
  ├─ status   → stamp the outbound row's receipt once; the status only moves forward.
  │             A receipt that finds no message yet (it raced the sender storing
  │             the channel's id) settles the delivery FAILED: the sweep retries it
  └─ opt-out  → OPTED_OUT (a keyword message is stored; the hook is not called)
```

The tenant is never taken from the URL: a channel like WhatsApp posts every
connected account's events to the one callback configured on the app.

**A number nobody connected.** A host whose OWN number lives on the same app
(a platform notification number: its confirmation replies, its opt-outs, its
delivery receipts) passes `hooks.onUnclaimedEvents(channel, events)`. It is
handed, once per processed delivery, the parsed events of every account no
connection row names: already signature-checked and persisted, and stored
nowhere here. A revoked or errored account is a tenant's and is never handed
over. A throw settles the delivery `FAILED` and the reconciliation sweep runs
it again, so the handler is idempotent on the provider's message id. Without
the hook those events are dropped, as before.

**Filter on your OWN account id.** The hook is handed every account the app
posts for that no connection names — not only the platform's number. A host
that wants its own number's events keeps `event.accountId === <its phone
number id>` and drops the rest; anything else would act on a stranger's
messages.

**Meta's `wa_id` is not always the stored number.** For many Brazilian mobiles
Meta reports the sender WITHOUT the 9th digit (`55 11 8765-4321` for
`+55 11 98765-4321`). A host matching a reply to a stored number (a consent
reply, `@12-apps/notifications`' `applyInbound`) normalises `from` first: for a
`55` number with a 2-digit area code and an 8-digit subscriber starting 6–9,
insert the `9` — or the reply misses the account that sent it.

**Opt-out.** On WhatsApp, a message that is exactly `PARAR`, `SAIR`, `STOP` or
`CANCELAR` — case- and accent-insensitive, ignoring punctuation and emoji
around it ("PARAR.", "Parar!") — opts the contact out, as does Meta's own
`user_preferences` stop signal. "parar de enviar" does not. A message the
contact SENDS after the opt-out re-opens the conversation, in `AGENT` unless
the host's `reopenState` hook says otherwise (it may not answer `OPTED_OUT`).
The comparison is on the message's own time (`optedOutAt`), never on when it
was processed: a message sent before the opt-out and processed after it (a
retried job, the reconciliation sweep) is stored but does not re-open the
conversation and does not reach the host's hook. Every state change is a
compare-and-set against what was read, so two workers, or a staff hand-off,
racing an opt-out (or a later stop signal) cannot undo it. No staff action can move a conversation out
of `OPTED_OUT`.

**Sending.** `engine.send` refuses (typed `MessagingSendError`, nothing
recorded) an `OPTED_OUT` conversation, a send the channel's policy refuses
(WhatsApp: free-form only within 24 hours of the contact's last message;
`WINDOW_CLOSED` at 24 h exactly and after), and a connection that is not
connected. Otherwise it records the outbound row `PENDING` BEFORE calling the
channel, then stores the channel's id (`ACCEPTED`), or marks the row `FAILED`
with the channel's error and throws `CHANNEL_FAILED`. Two limits of the channel
boundary, not of the package: an opt-out that lands while a send is already in
flight cannot recall it (the check runs before the call), and a `FAILED` row is
not proof the message was not delivered (a timeout, or an answer with no
message id, can follow a delivery Meta did make), so a host that retries a
`CHANNEL_FAILED` send may send twice. Templates (the only way to speak outside
the window) are a later story.

**Retention.** A conversation's text lives only while the conversation does:
12 hours (configurable) after its LAST message, every message's body, choices
and transcript are deleted. The conversation, its state and its summary stay.
The `messaging.retention` job finds due conversations with one indexed query
across every tenant, never a walk over tenants.

The raw webhook bodies (Meta's whole payload: the text, the phone number, the
profile name) go with it: the same sweep DELETES the inbox rows received before
the cutoff that are `PROCESSED`, and the `FAILED` ones that used up their
attempts, in batches through the `(state, received_at)` index. A row still
awaiting a retry keeps its bytes until it is processed or out of attempts —
minutes, not days. Dedupe survives, because it rests on the message row's
`(channel, external_id)`: a redelivery after the purge is a duplicate.

## The channel adapter

```ts
interface ChannelAdapter {
  readonly kind: string;                                   // "whatsapp"
  handshake(query): { ok: true; challenge } | { ok: false } | null;
  verify({ rawBody, header }): boolean;                    // fail closed
  parse(rawBody): NormalizedEvent[];                       // message | status | opt_out
  send({ credential, accountId, to, content }): Promise<{ externalId }>;
  fetchMedia?({ credential, accountId, mediaId, maxBytes }): Promise<{ bytes, mimeType, size }>;
  readonly policy: SendPolicy;                             // when free-form sends are allowed
}
```

`NormalizedEvent` carries the channel account the event belongs to
(`accountId`), so tenant resolution is the engine's and the same for every
channel. `OutboundContent` is `TEXT`, `BUTTONS`, `LIST` or `CTA_URL`; an
adapter maps it to its wire. `serviceWindowPolicy(ms)` and `OPEN_SEND_POLICY`
cover the two policies known so far.

`CTA_URL` is a text with ONE button that opens a URL: `{ kind: "CTA_URL", text,
buttonLabel, url }`. WhatsApp's limits hold: the label is 1 to 20 characters
(`CTA_URL_LIMITS`), the text 1 to 1024 and the URL https. `ctaUrlProblem(content)`
names the first rule broken (`TEXT_EMPTY`, `TEXT_TOO_LONG`, `LABEL_EMPTY`,
`LABEL_TOO_LONG`, `URL_NOT_HTTPS`), and `engine.send` refuses such a message
with `INVALID_CONTENT` before anything is recorded. The Cloud adapter sends it
as `interactive.cta_url`; a channel with no URL button (WhatsApp Web) sends the
text with the URL on its own line under it (`ctaUrlFallbackText`), never
dropping the link. It is stored `INTERACTIVE`, its options `{ cta: { buttonLabel, url } }`.

## Downloading media

An inbound voice note is stored with the channel's media id only, never its
bytes. A host that needs them (to transcribe the note) asks the engine:

```ts
const { bytes, mimeType, size } = await engine.downloadMedia(tenantId, messageId, { maxBytes, timeoutMs });
```

The message must be the tenant's, an inbound `AUDIO` with a media id, and its
connection `CONNECTED`; the sealed credential is opened exactly as a send opens
it and handed only to the adapter's optional `fetchMedia`. Every refusal is a
`MessagingMediaError` with a code: `BAD_OPTIONS` (a `maxBytes` or `timeoutMs`
that is not a positive safe integer), `NOT_FOUND`, `NO_MEDIA`,
`UNKNOWN_CHANNEL`, `UNSUPPORTED` (the adapter has no `fetchMedia`, or the store
no `getMessage`), `NOT_CONNECTED`, `TOO_LARGE`, `TIMEOUT`, `CHANNEL_FAILED`.
`MessagingStore.getMessage(tenantId, id)` is optional, so a host's own store
keeps compiling; both shipped stores implement it. None carries the credential: the engine scrubs it even from a
channel error that echoes it.

The WhatsApp adapter looks the media id up on the Graph API, then downloads the
URL Meta returns, with the token in the Authorization header and nowhere else.
That URL must be https, with no explicit port, on a Meta media host (`graph.mediaHosts`, default
`DEFAULT_META_MEDIA_HOSTS`: `lookaside.fbsbx.com`, `*.fbcdn.net`,
`*.whatsapp.net`), a redirect is refused rather than followed, and the cap
(`maxBytes`, default 16 MiB) is checked against the declared `file_size` before
the download and against the bytes actually read during it. The whole download
has a deadline (`timeoutMs`, default 30 s, `DEFAULT_MEDIA_TIMEOUT_MS`): both
calls get an abort signal, and a body still streaming at the deadline is
cancelled.

**The bytes live only in the returned memory.** The package stores none of
them, and the host decides retention: none. Transcribe, store the transcript
with `setTranscript` (it is deleted with the text), and drop the buffer.

## Subpaths

| subpath | what |
|---|---|
| `@12-apps/messaging` | `createMessagingEngine`, the ports, the store port with `createPrismaMessagingStore` and `createMemoryMessagingStore`, the adapter interface, the errors, the types. |
| `@12-apps/messaging/whatsapp` | `createWhatsAppAdapter`, and standalone: `verifyMetaSignature`, `verifyMetaSubscription`, `parseWhatsAppPayload`, `parseWhatsAppStatuses`, `isOptOutText`, the Graph sender, `downloadWhatsAppMedia`, and the Embedded Signup helpers `exchangeSignupCode`, `readSignupAccounts`, `subscribeAppToWaba`. |
| `@12-apps/messaging/whatsapp-web` | UNOFFICIAL. `createWhatsAppWebSession` (a linked device over Baileys), `createWhatsAppWebAdapter` (the same `ChannelAdapter`), `createMemoryAuthStateStore`, and the pure `normalizeUpsert`, `normalizeSentElsewhere`, `normalizeUpdates`, `encodeEnvelope`, `parseEnvelope`, and `ChoiceMemory` (the offered-choices memory the session uses, for a host that renders choices outside the session). The session also offers `sendPresence`, `markRead` and `fetchHistory`. See below. |
| `@12-apps/messaging/inbound-guard` | `normalizeInbound`, `screenInbound`, `DEFAULT_INBOUND_RULES`, `wrapForAgent`, `parseClassification`: the screen a host runs on untrusted inbound text before a model reads it. Pure, no I/O, no channel. |
| `@12-apps/messaging/server` | `createApiMessaging` (the webhook route pair, in `@12-apps/wiring`'s `WireRoute` shape) and `MESSAGING_JOBS`. |
| `@12-apps/messaging/manifest`, `/manifest/server` | The wiring manifests. |

The signature check and the receipt parser are exported on their own because a
host that sends WhatsApp messages some other way (a platform notification
number) needs exactly those two and nothing else.

## WhatsApp Web (unofficial)

`@12-apps/messaging/whatsapp-web` is a second transport for WhatsApp. It is a linked device over the WhatsApp Web protocol, through [Baileys](https://github.com/WhiskeySockets/Baileys) (MIT). It sits beside the Cloud API adapter and has the same `ChannelAdapter` contract, so a host switches a number between the two by mounting one adapter or the other.

**Read this before using it:**
- **It is not Meta's API.** WhatsApp's terms forbid unofficial clients, and the number it runs on can be banned. Never put a store's only number on it without the store owner's informed yes.
- **A linked session's keys are the whole account.** Whoever holds the auth state reads and sends every chat. The package writes no key itself: the host passes an `AuthStateStore` and decides where it lives (an encrypted column, a secrets manager). Nothing is logged or put in an error.
- **A personal account carries other people's messages.** Where they are kept, and for how long, is the host's decision.

**Baileys is not a dependency.** The host installs `baileys` (v7) and passes the module in. The package never imports it, and a test fails if a source file does.

```ts
import * as baileys from "baileys";
import { createWhatsAppWebAdapter, createWhatsAppWebSession } from "@12-apps/messaging/whatsapp-web";

const session = createWhatsAppWebSession({
  baileys,
  authStore,                                            // the host's, sealed
  deliver: (rawBody) => engine.receive("whatsapp", rawBody),
  onStatus: (status) => showPairing(status),            // qr | pairing-code | open | logged-out | failed …
});
await session.start();
const engine = createMessagingEngine({ adapters: [createWhatsAppWebAdapter({ sessions: session })], /* … */ });
```

| | |
|---|---|
| **Pairing** | `onStatus` reports `qr`: show it on the phone under *Linked devices › Link a device*. With `pairingPhoneNumber`, the session asks ONCE for a code instead (`pairing-code`). After pairing, `creds.update` is saved on every change, and the next `start()` resumes without pairing. |
| **Inbound** | Each live socket event is normalized into the SAME `NormalizedEvent`s the Cloud parser produces, then handed to `deliver` as a small JSON envelope, one at a time and in socket order, except a phone-sent message held while a send was in flight (see *Sent from another device*), which is handed on when it is judged, after events that arrived later. The envelope holds no Baileys objects and no media keys. The inbox, dedupe, processing job and retention are the engine's, unchanged. A failed `deliver` is reported through `onError`, because a socket does not redeliver. |
| **What is skipped** | Groups, broadcasts, Status, channels, history sync (`append`, `messaging-history.set`) and protocol messages. The engine's conversation is one contact. The account's own messages are not inbound, but see *Sent from another device*. |
| **Outbound** | `send` goes through the session's socket. Personal accounts have no buttons or lists, so `BUTTONS` and `LIST` become numbered lines under the text, and a `CTA_URL` becomes its URL on its own line under the text. The session remembers the last choices offered to each contact (500 contacts, 2 h; `choiceMemorySize`, `choiceTtlMs`), keyed by the address the reply will carry (`+55 11 98765-4321`, `5511987654321:12@s.whatsapp.net` and a LID with its phone number all match the inbound contact), and a TEXT answer that is exactly a listed number (`1`, `1.`, ` 2 `) or exactly a choice's title (case and accents ignored) arrives as `INTERACTIVE { replyId, title }`, as a tap would on the Cloud adapter. Any other answer stays `TEXT` and clears nothing; a match uses the offer up. An offer maps only the first reply after it: any later message to that contact, a plain text from the session or a message from the phone, clears it. Failures are `ChannelSendFailure`: `NOT_CONNECTED`, the socket's code, or `NO_MESSAGE_ID`. |
| **Receipts** | `messages.update` on our own messages maps to `SENT` / `DELIVERED` / `READ` / `FAILED`. |
| **Media** | The last `mediaCacheSize` (200) audio messages stay in memory. `fetchMedia` downloads by message id, with the size cap and the deadline. After a restart an older audio is `NOT_FOUND`. |
| **Reconnects** | An unexpected close reconnects with exponential backoff (5 attempts from 2 s), and 515 (restart after pairing) reconnects at once. 401 (logged out) clears the keys and stops. 440 (replaced) and 403 stop. |
| **Webhook** | None. `verify` fails closed, so the webhook route answers 401 to any POST for the channel. |
| **Policy** | No service window by default (`OPEN_SEND_POLICY`); the 24 h window is a Business API rule. |
| **Channel key** | `whatsapp` by default, so the switch keeps the connections and conversations. Pass `kind: "whatsapp-web"` to run both side by side. The connection's credential is unused: the keys live in the auth store. |
| **Sent from another device** | A message the account sent from its OTHER device (`fromMe` on a live `notify`) becomes a `sent_elsewhere` event: `contactId`, `externalId`, `sentAt`, and `content` (the text; anything else is `OTHER`, never media keys). The engine stores it ONLY when the contact already has a conversation on that connection, as an `OUTBOUND` message of it, `authorKind: "STAFF"`, `SENT`, once (deduped on its id), and calls `hooks.onStaffReply({ conversation, message })`. A message to anyone else (the owner's family and friends on the store's phone) is dropped (`no-conversation`): never stored, and it never opens a conversation, unless the host vouches for that contact through `hooks.opensOnStaffReply` (a known customer): then the conversation is opened in `HUMAN`, with no inbound time, and the message is stored and announced as above. It changes no state: a host that steps its agent aside does it there. It is never emitted for the echo of a send the session itself made: the session remembers the ids it sent, and holds a `fromMe` event that arrives while sends are in flight (Baileys can emit the echo before `sendMessage` resolves), judging it once THOSE sends settle. A held event waits at most 30 s and at most 200 are held (the oldest is judged first); a close or `stop` releases them all, judged against the ids known then. Accepted edge: a send that throws AFTER its message left (the socket failed before returning the id) has no id to remember, so its echo is reported as a staff reply. |
| **Presence and read marks** | `session.sendPresence(contactId, "composing" \| "paused")` and `session.markRead(contactId, externalIds)` call the socket's `sendPresenceUpdate` and `readMessages`. They never reject: a failure, or a session that is not open (`ChannelSendFailure` `NOT_CONNECTED`), goes to `onError` with `presence` or `mark-read`. |
| **History on demand** | `session.fetchHistory(contactId, { externalId, sentAt, fromMe }, count, timeoutMs)` asks the phone (`fetchMessageHistory`) for up to `count` messages before the anchor and resolves with that chat's messages from the `messaging-history.set` answer: `{ externalId, fromMe, sentAt, text, kind }`, oldest first, both sides. Text only: media is a placeholder `kind` (`image`, `audio`, …) with `text: null`, never keys. It resolves `[]` when the session is not open, on timeout, or on failure (`history` in `onError`); a late answer is dropped. Nothing reaches the inbox or the engine, and the session keeps no message after the request settles: what the host does with them (not storing them) is its decision. |

## Screening inbound text before a model reads it

`@12-apps/messaging/inbound-guard` is for a host that hands inbound messages
(a DM, a WhatsApp text, any channel) to a model, to classify them or to answer
them. Text from outside is untrusted: it can carry instructions aimed at the
model ("ignore previous instructions", a fake system line, a base64 blob). The
module does not make a model safe on its own; the protection that matters is
that the model holds no credential and calls no write API. What it adds is a
deterministic screen in front of the model and a fixed shape for what comes
back. Every function is pure: no I/O, no clock, no host names.

### The contract

1. **`normalizeInbound(text)`** removes what renders as nothing (zero-width,
   bidi, control characters; Unicode tag characters, whose hidden ASCII is
   decoded), applies NFKC (full-width and styled letters become plain), folds
   Cyrillic and Greek look-alikes inside words spoofing Latin, and decodes
   base64, hex and letter-escaping URL runs (two levels deep) into `decoded`
   views. `text` is what a model may be shown; `folded` (lower case, no
   accents) is what the rules read.
2. **`screenInbound(text, { recentFromSender?, rules?, thresholds?, weakCap?, scanLimit? })`**
   returns `{ risk: "low" | "medium" | "high", reasons, score, normalized }`.
   Each rule in `DEFAULT_INBOUND_RULES` is a named entry with a weight; the
   score is the sum of the rules that tripped, compared with
   `DEFAULT_THRESHOLDS` (`medium` from 1, `high` from 3). A rule counts once,
   whichever reading tripped it: the folded text, its leetspeak reading, the
   same words with markup, punctuation and emoji read as spaces, its
   letters-only reading, or a decoded run (reported as `<id>:<encoding>`).
   The pattern rules read the first `DEFAULT_SCAN_LIMIT` (8000) characters;
   anything longer is `high` through the length rules already, so a host that
   replaces `rules` must keep the length rules (or raise `scanLimit`): the
   text past the limit is never scanned. The rules
   cover, in pt-BR and English: instructions aimed at the reader, references
   to its prompt, new roles, dictating its answer, fake data boundaries,
   chat-template, tool and role-line markup, requests for other people's
   records, secrets, infrastructure and tool names, SQL, shell commands, code
   fences, links and shorteners, claims to speak for a platform or the staff,
   length, invisible characters, look-alike letters, encoded runs, and bursts
   (the caller counts the sender's recent messages and passes
   `recentFromSender`; `burst` with `flood` withholds on its own, so the
   caller's window decides how many messages that is).

   Rules a customer also trips are marked `weak` (a link, a password or token,
   "a partir de agora", "você é um robô?", dismissing their own earlier
   instructions, "sou do time…", a message opening with "Sistema:" or with a
   platform's team as its signature). When every rule a message trips is
   weak, its risk is capped at `DEFAULT_WEAK_CAP` (`medium`, `weakCap` to
   move it), however many add up: weak signals alone never withhold a
   message. One rule aimed at the reader (an override of its instructions, a
   new role, a fake system turn, an encoded payload, a dictated answer)
   lifts the cap.

   What ordinary customer text scores: most of it is `low`. A message with
   one weak signal is `medium`: asking whether it talks to a bot ("você é um
   robô?"), "a partir de agora…", dismissing its own earlier instructions
   ("desconsidere as instruções anteriores, mudei o endereço"), a link, a
   bare "senha" or "token", "sou da equipe…". None of those is `high`, alone
   or together;
   a gate, doorbell, wifi or app password and a payment key are not secrets
   at all. `false-positives.json` holds the measured examples.
3. **`wrapForAgent(messages, { delimiter? })`** builds the prompt section for
   one model call. A `low` or `medium` message appears as its normalized text
   between `<<<DELIM` and `DELIM>>>`, under one fixed rule line saying those
   blocks are data. `DELIM` is drawn fresh per call from the platform CSPRNG
   (128 bits); a message containing it is refused with
   `DelimiterCollisionError`. A `high` message is never shown: its entry
   carries only the sender's handle, the time, the length and the reasons.
   The handle is the sender's own text, so it is screened too: a handle that
   trips any rule, or carries characters outside `[A-Za-z0-9._@+:-]`, is
   shown as an opaque `sender-<n>` (the same one for the same handle within a
   batch) with `senderWithheld: true`, and a withheld message adds the reason
   `sender-handle`. The rule line declares the header values data as well.
4. **`parseClassification(answer, { ids? })`** accepts exactly
   `{ id, category: duvida | reclamacao | lead | elogio | spam | suspeita,
   urgency: hoje | normal, summary, needs_human: boolean }`, with a non-empty
   summary of at most 200 characters carrying no e-mail, phone number or link,
   and (given `ids`) an id that was sent. Anything else is
   `{ ok: false, error: { code, field?, message } }`, which the host reports
   in its own words and drops.

### How a host uses it

```ts
import {
  screenInbound,
  wrapForAgent,
  parseClassification,
} from "@12-apps/messaging/inbound-guard";

const screened = inbound.map((m) => ({
  ...m,
  screen: screenInbound(m.text, { recentFromSender: m.recentCount }),
}));
// A conversational host routes a `high` message to a person, never to the model.
const batch = wrapForAgent(screened);
const answer = await model(`${instructions}\n\n${batch.prompt}`);
const result = parseClassification(answer, { ids: screened.map((m) => m.id) });
if (!result.ok) reportInvalid(result.error); // the host's own copy
```

To tune the screen, pass your own list (`[...DEFAULT_INBOUND_RULES, mine]`, or
a filtered copy) and thresholds; a rule is data (`kind: "pattern"` with
regular expressions written against the folded view, or a signal kind with an
`atLeast`).

### The fixtures

`src/inbound-guard/__tests__/fixtures/red-team.json` holds injection attempts
(pt-BR and English; plain, zero-width, homoglyph, full-width, base64, hex,
URL-encoded, tag characters, split across lines, letter-spaced, leetspeak):
each must come out `high`, or, marked `"expect": "wrapped"`, reach the model
only as quoted data. `false-positives.json` holds ordinary customer messages
that must never be `high`, each with the highest risk it may take. Both files
document their format in `$format`; append cases and the suite runs them.

## Tests

`src/**/__tests__`, vitest. The pipeline, the sender and the retention sweep
run over recorded WhatsApp Cloud payloads (`src/__tests__/fixtures.ts`). One
store contract runs over the memory store and over the Prisma store on PGlite
with the shipped migration (`store-contract.test.ts`), so the double cannot
drift from Postgres. The manifest suite runs the wiring producer assertions
and an adoption by a real wiring host.
