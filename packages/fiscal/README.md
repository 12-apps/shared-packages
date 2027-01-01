# @12-apps/fiscal

Brazilian consumption-tax machinery and fiscal documents for any host that
sells: the **IBS/CBS engine**, the neutral sale document, the fiscal service
over sped-nfe, and the **fiscal document module** that issues through it.

| subpath | what it is |
|---|---|
| `@12-apps/fiscal/engine` | `computeTax(input) → TaxBreakdown`: pure, no I/O, no clock, no defaults. Plus `computeTaxWithOracle` over an injected `OfficialCalculator` port, and `compareBreakdowns`. |
| `@12-apps/fiscal/tables/<file>.json` | Versioned rate tables — DATA, never code. The engine stamps the table's `version` on every result. |
| `@12-apps/fiscal/documents` | The fiscal document: its state machine, the emitter profile and issuing points, the ports a host implements (store, storage, cipher, sale source), the signing identity, the per-series number draw (`FISCAL_NEXT_NUMBER_SQL`), the engine-to-document line mapping and `createFiscalDocuments`, the service. |
| `@12-apps/fiscal/issuer` | The Issuer port and its first adapter, `createSidecarIssuer`, over the fiscal service's HTTP contract. |
| `@12-apps/fiscal/danfe` | The DANFE NFC-e as ESC/POS-ready lines for 58 and 80 mm; `./danfe/pt-BR` carries the Manual's own words. |
| `@12-apps/fiscal/http`, `/jobs`, `/notifications` | The wiring capabilities: the routes, the job blueprints, the notification blueprints over host copy. |
| `@12-apps/fiscal/manifest` | The `@12-apps/wiring` manifest: permissions, db, observability, `server: ["http", "jobs"]` (`./manifest/server`). |
| `@12-apps/fiscal/sale` | `SaleForDocument`, the neutral document shape: one sale, host-agnostic, as the fiscal service accepts it. Types only; its JSON schema is `@12-apps/fiscal/sidecar/schema/sale-for-document.schema.json`. |
| `@12-apps/fiscal/sidecar` | The fiscal service's wire contract: each endpoint's request and answer, and the error classes (`REJECTED`, `RETRYABLE`, `CONTINGENCY`, `AUTH`, `INVALID`). |
| `sidecar/` (folder) | The fiscal service itself: PHP over sped-nfe, stateless, with its `Dockerfile` (images pinned by digest). Issues, signs offline, transmits, cancels, looks up and inutilizes NF-e and NFC-e. See [sidecar/README.md](./sidecar/README.md). |

## The engine

```ts
import { computeTax } from "@12-apps/fiscal/engine";
import tables from "@12-apps/fiscal/tables/ibs-cbs-2026-12-26.json" with { type: "json" };

const breakdown = computeTax({
  lines: [
    {
      id: "item-1",
      valueCents: 3990, // what the buyer pays for the line, after its allocated discount
      quantity: 1, // qCom, at most four decimals
      foodAndDrink: true,
      taxClass: { cClassTrib: "200047", cstIbsCbs: "200", regimeEspecifico: "BARES_RESTAURANTES", reductionBp: 0 },
    },
  ],
  seller: { regime: "REGIME_REGULAR", regimeEffectiveFrom: "2026-01-01", restaurantRegime: true },
  destinationIbge: "3550308", // the establishment, or for a delivered good the place of delivery
  exclusions: { serviceCharge: null, retainedIntermediation: null },
  tables,
  supplyDate: "2026-11-20", // the local day of the supply, in the seller's clock
});
// breakdown.lines[i]: one NF-e item each — valueCents (vProd), taxBaseCents (vBC),
//   cbsRateBp/cbsCents, ibsUfRateBp/ibsUfCents, ibsMunRateBp/ibsMunCents, reductionBp,
//   taxCents, netValueCents (vProdLiq) and netUnitValue (vUnComLiq), the class snapshot
// breakdown: the sums, netValueCents (vProdLiqTot), gorjetaExcludedCents,
//   intermediationExcludedCents, treatment, informative, provisional, taxInsidePrice,
//   tablesVersion
```

Money is integer cents, rates integer basis points, dates `YYYY-MM-DD`. Any
value the engine cannot read — a missing object, an `undefined` where `null` is
required, a malformed table — is refused with a `FiscalEngineError` carrying a
`code`; nothing is defaulted.

### What a host passes as a line's value

Always **the price the buyer pays for the line** (all units, after the line's
share of an unconditional discount). The engine decides from the rate table
whether the tax is inside it:

- **A period with `taxInsidePrice: false` (2026, January and February 2027).** The value is the base:
  `vBC = value`, each tax is `vBC × rate`, and `netValueCents` /
  `netUnitValue` are `null` — the tax is not part of `vProd` yet.
- **A period with `taxInsidePrice: true` (2027 on, where the IBS/CBS compose
  `vProd`).** The value is tax-inclusive. The engine takes the taxes out: `vBC`
  is the largest whole-cent base whose rounded taxes, added back, fit inside
  the value; each tax is rounded on that `vBC`; `netValueCents` (`vProdLiq`) is
  the value less the taxes, so `vProdLiq + Σ tax = vProd` to the cent; and
  `netUnitValue` (`vUnComLiq`, reais with ten decimals) times the quantity is
  within the layout's ±0,01 of `vProdLiq` (rule I11c-20). The price never
  changes; the tax is a share of it.

### The rules it applies (LC 214/2025)

- **Rates by the date of the supply**, from the table's period covering it:
  2026 CBS 0.9% and IBS 0.1% (arts. 343, 346), informative (art. 348 §1);
  2027–2028 IBS 0.05% state + 0.05% municipal (art. 344); later years the
  reference rates the table carries. A period whose figures are not yet law is
  `status: "ESTIMATE"` and stamps its results `provisional: true`.
- **Destination** (art. 11 I): a state's or municipality's own rate where the
  table lists one (`byUf`, `byMunicipality`), the reference rate elsewhere.
- **Regimes** (art. 41): regime regular and the Simples híbrido → `FULL`;
  Simples inside the DAS → `INFORMATIVE`, carrying the figures a regime store
  would show and no amount "por fora"; MEI and não contribuinte → `NONE`, zero
  and not informative. In 2026 and in January and February 2027 the rates are
  not applied to Simples optants (art. 348 III "c"; joint notice CGIBS/RFB of
  23 Dec 2026), read from the period's `appliesToSimplesNacional`; the Simples
  híbrido follows `appliesToSimplesIbsCbsRegular` when the period sets it.
- **Bares e restaurantes**: in a store with `restaurantRegime`, a line whose
  class is `BARES_RESTAURANTES` (prepared food, non-alcoholic drinks prepared
  on the premises — art. 273; official class 200047) takes the table's 40%
  reduction (art. 275); alcohol and resale carry `regimeEspecifico: null` and
  the full rate (art. 273 §2). Outside the special regime a class's own
  `reductionBp` applies (a cesta-básica zero rate is a 100% reduction).
- **Exclusions**, restaurant regime only (art. 274 par. único), each
  **segregated as its own item** with no tax (RCBS art. 399 §2; without the
  segregation the base is the full value, §4), under the table's
  `exclusionClasses`:
  - the service charge, when passed in full to the staff AND at most 15% of
    the food and drink (I): one item, class 410019. Above 15%, or kept by the
    store, nothing is excluded — the WHOLE charge is a taxed item under the
    class the host passes. There is no partial exclusion.
  - what a platform retained for delivery and intermediation (II): one item,
    class 410020, passed as `retainedIntermediation` and NOT inside any line's
    value. No goods line's base moves for it. Outside the restaurant regime it
    is refused: there the amount belongs in the lines.
- **Rounding**: per item, per tax, to whole cents, **half-even** — what the
  official calculator does (R$ 5,00 × 0,9% = 0,045 → 0,04), never a floor; the
  reduction applies to the rate before the product is rounded, and every order
  figure is the sum of its rounded items. The effective rate (`pAliqEfet`) is
  not output: the product is computed exactly from the nominal rate and the
  reduction, which equals `vBC × pAliqEfet` for any whole-percent reduction —
  every reduction in the official table (V0066) is one: 30, 40, 50, 60, 70, 80
  or 100%.

### The oracle mode

`computeTaxWithOracle(input, calculator)` takes the same input and asks an
`OfficialCalculator` port for each taxed item's rates, reduction and taxes; the
regime, the exclusions and the bases stay the engine's (in a tax-inside-price
period the base is taken out with the table's rates, since the calculator
takes a base). A host points the port at the official calculator's HTTP API.
The package's suite replays REAL recorded calculator answers for 2026
(`src/engine/__tests__/fixtures/calculator/`, version and date in
`recording.json`) and asserts `compareBreakdowns` finds nothing. The
calculator has no rates for 2027 and later yet, so those years' goldens are
the engine's own estimates, marked `provisional`.

## The fiscal documents

```ts
import { createFiscalDocuments, createPrismaFiscalStore, createSigningIdentities } from "@12-apps/fiscal/documents";
import { createSidecarIssuer } from "@12-apps/fiscal/issuer";

const documents = createFiscalDocuments({
  store: createPrismaFiscalStore({ prisma }), // the package's own store: the host passes its Prisma client

  issuer: createSidecarIssuer({ baseUrl: "http://fiscal-sidecar:8080", fetch, timeoutMs: 90_000 }),
  signing: createSigningIdentities({ cipher }),
  cipher,                // the host's { encrypt, decrypt }: certificate, password and CSC at rest
  readCertificate,       // the host's: an A1's expiry, or a throw when it does not open
  storage,               // where the XMLs live
  sales,                 // SaleSource: the host's sale as a SaleDraft (`documentLines` maps the engine's breakdown;
                         // a line's `simplesActivity` and `simplesIbsCbs`, NT 2026.005, are the host's or are not written)
  notify,                // the host's notifier (never throws)
  now: () => new Date(),
  utcOffset: (ownerId, at) => "-03:00",
  reasons: { contingency, inutilization, substitution }, // host words SEFAZ receives, 15–255 chars
  staleAfterMs: 5 * 60_000,          // the base of the backoff
  nfceOnlineToleranceMs: 5 * 60_000, // SEFAZ's late-dhEmi limit (704), the state's
  newId: () => crypto.randomUUID(),
});
await documents.issue({ ownerId, subjectId, issuingPointId, model: "NFCE" });
// A counter whose paper cannot wait gives the send an online deadline: unanswered by then
// (or answered with no answer), the NFC-e goes offline on the point's contingency series.
await documents.issue({ ownerId, subjectId, issuingPointId, model: "NFCE", onlineDeadlineMs: 10_000 });
// A note already waiting online, taken offline now: this document, and only while it still waits.
await documents.takeOffline({ ownerId, documentId });
```

**One document is one number.** The state machine (`transition`) is pure:

```
PENDING ─SUBMIT→ SUBMITTED ─AUTHORIZE→ AUTHORIZED ─CANCEL→ CANCELLED
                     ├─DENY→ DENIED   ├─REJECT→ REJECTED   └─RETRY→ SUBMITTED
PENDING | SUBMITTED ─REPLACE→ REPLACED
PENDING ─SIGN_OFFLINE→ CONTINGENCY ─AUTHORIZE | DENY | REJECT | RETRY→ …
REJECTED (contingency) ─RESIGN→ CONTINGENCY   └─GIVE_UP→ ABANDONED
```

Every step yields an event carrying the fiscal service's raw answer, with any
secret-named key scrubbed. `CANCELLED` is reached only from `AUTHORIZED`, and
nothing leaves `REJECTED`, `DENIED`, `REPLACED` or `CANCELLED` for `AUTHORIZED`,
and nothing at all leaves `ABANDONED` (a property suite walks random sequences).

- **The counters are the package's, and so is their store.**
  `createPrismaFiscalStore({ prisma })` runs over the host's Prisma client
  (raw SQL on the package's migration); a host keeps no counter and writes no
  numbering transaction. A counter is keyed by the issuer's CNPJ, the model
  and the series, as SEFAZ numbers (one CNPJ can serve several owners); a
  series belongs to one issuing point. A number is drawn in the same
  transaction as the document's insert (`FISCAL_NEXT_NUMBER_SQL`), so a failed
  write gives it back.
- **A store may change its CNPJ (FUT-5084).** `saveProfile` with another CNPJ
  is decided and written in one transaction, which no number is drawn in the
  middle of. While the old CNPJ owes anything, in either environment, it is
  refused with `ISSUER_CHANGE_PENDING` and nothing changes; `error.pending`
  (and `pending` in the HTTP body) lists every run of numbers as `{ kind,
  environment, model, series, issuingPointId, from, to, blockId, holder }`:

  | `kind` | what it is | what settles it |
  |---|---|---|
  | `NOTE_IN_FLIGHT` | SEFAZ's answer is not in | the sweep |
  | `OFFLINE_NOTE_NOT_SENT` | signed offline, not authorised: to be sent, or not handed in by the register | the transmission pass, `recordSigned`; for a closed block whose computer is gone, `confirmBlockLost` |
  | `NUMBER_TO_VOID` | a skipped number not voided yet | the sweep, `voidKnownGaps` (one released block at once, with `blockId`) |
  | `UNKNOWN_NUMBERS` | an abandoned block's numbers nobody can account for | `confirmBlockLost`: a person confirms the computer is gone |
  | `BLOCK_OPEN` | a register still holds the block | `closeBlock`, or `releaseBlock` once the register gave it up |

  Once allowed, every series of the store's points has a counter under the new
  CNPJ in both environments: from 1, or where it stood if the store had that
  CNPJ before. A series another point holds there refuses the change
  (`SERIES_TAKEN`). The certificate is dropped, and so is the CSC unless a new
  one came whole with the change. Each document keeps the `issuerCnpj` it was
  issued under; what still needs that CNPJ's signature (`cancel`,
  `linkPayment`, a resend) answers `ISSUER_CHANGED` until the store changes
  back. A save based on a CNPJ that moved meanwhile is a `CONFLICT`.
  `issue` and `reserveBlock` throw `ISSUER_CHANGED` when the CNPJ changed
  after they read the profile: nothing was numbered, so the caller asks again
  and gets the new CNPJ.
  An offline note SEFAZ rejected, whose correction changes the total or the
  buyer, cannot be resent (`resendContingency` cannot change them): the store
  gives it up with `giveUpContingency` and issues the sale again (FUT-9466).
  **An offline note SEFAZ rejected does not hold the change (FUT-9146).** It
  stays `REJECTED` with SEFAZ's code under the old `issuerCnpj`, its number
  never voided; the host lists it as a problem to resolve, with or without a
  change of CNPJ. Signed again by `resendContingency` before the change, it is
  to be sent again and holds the change (`OFFLINE_NOTE_NOT_SENT`) until SEFAZ
  authorises it. Once the CNPJ changed, `resendContingency` on it answers
  `ISSUER_CHANGED` and leaves it as it was, also when the CNPJ changed while
  the note was being signed: the write that puts it back to be sent holds the
  owner's profile like a new number does.
- **`nextNumbers(ownerId)`** answers every series of the current CNPJ, in both
  environments, with its next number and whether it `started`.
  `setFirstNumbers({ ownerId, issuingPointId, online?, contingency? })` sets
  where a series starts, until a document or a block has used it in the
  profile's environment (`TRANSITION_REFUSED`). A host store without
  `IssuerCounterStore` answers `NOT_SUPPORTED` from these two only.
- **One live document per subject.** The partial unique index
  `fiscal_documents_live_subject_key` refuses a second live document for an
  (owner, subject, model); `issue()` answers the existing one when a
  concurrent call won.
- **Going offline is a second document, in one transaction.** When the
  service answers `CONTINGENCY` for an NFC-e at a point with a contingency
  series — or the sweep finds an online NFC-e past `nfceOnlineToleranceMs`,
  which SEFAZ would refuse as late — the sale is numbered on that series AND
  the online document is `REPLACED` in the same transaction, before anything
  is signed. Signing follows (`tpEmis = 9`); the `transmit-contingency` job
  sends it, and warns at 20 hours (the deadline is 24). Offline, the paper is
  ONE copy, the consumer's.
- **`takeOffline({ ownerId, documentId })` moves one document.** An online
  NFC-e still PENDING or SUBMITTED, with no protocol, at a point with a
  contingency series is replaced as above and its contingency note is
  answered. Any other document is answered as it is, with no call to the
  issuer and no number drawn: a rejected one waits for a person, a replaced
  one is answered REPLACED (not its twin). A document that moves during the
  call is read again: if it stopped waiting it is answered as it now is, which
  is not an error; if it still waits (it was sent, or a send went unanswered)
  the replace is tried again, three times in all, and then `CONFLICT` is
  thrown with no number drawn. The note's age is not looked at. A note that would move, of an owner whose
  `documentPolicy` is not `ISSUED_HERE`, is refused with `NOT_ISSUABLE`.
  `issue` numbers a sale that has no live document and this never does: for a
  note already read, call this and not `issue` with a deadline of 0.
- **Every number SEFAZ never used is settled.** `numberVoid` says what is
  owed: a lookup first when a send went unanswered (`outcomeUnknown` is
  sticky until a definitive answer or a lookup clears it — the package
  computes every access key, so a lookup is always possible), the NFC-e
  cancel BY SUBSTITUTION (event 110112, naming the contingency twin) when
  SEFAZ authorised it after all, an inutilization otherwise; `DENIED` when
  the lookup finds it denied (the denial spent it).
- **A rejected contingency NFC-e is never voided.** The buyer holds its
  DANFE: it stays `REJECTED` with SEFAZ's code, the store corrects the sale,
  and `resendContingency` signs it again under the same series, number and
  key code (`POST …/resend`), with the corrected sale's totals. A correction
  that changes the total or the buyer's document — what the DANFE the buyer
  holds prints and its QR encodes — is refused (`RESEND_CHANGES_PRINTED_FIELDS`):
  that sale needs a new note, issued by a person.
- **A rejected contingency NFC-e may be given up (FUT-9466).**
  `giveUpContingency({ ownerId, documentId })` closes it as `ABANDONED`, a
  final status (in `FINAL_STATUSES`) through an event `GIVE_UP`: it is no
  longer the subject's live document (`isLive` is false), so `issue` numbers a
  new one for the sale. Its number is never voided (`numberVoid` stays null,
  the sweep never settles it) and its block counts it as used, never as a
  gap. Only a rejected contingency NFC-e is given up; anything else, an online
  rejection among them, is `TRANSITION_REFUSED`. A second call answers the
  `ABANDONED` document unchanged and writes no second event. The migration
  `20261229120000_fiscal_contingency_give_up` widens the status and event
  kind checks and leaves `ABANDONED` rows out of the one-live-document index;
  every row an earlier release writes still passes.
- **A buyer's return is an NF-e of entry.** An NFC-e has no return purpose,
  so the return is a model-55 document with `purpose: "RETURN"`,
  `operation: "IN"` (`tpNF` 0) and the NFC-e's key in `referencedDocuments`
  (`NFref/refNFe`). Before a number is drawn, `issue()` refuses a return on an
  NFC-e (`RETURN_ON_NFCE`), a return quoting nothing
  (`RETURN_NEEDS_REFERENCE`), an NFC-e of entry, an NFC-e quoting any document
  (SEFAZ would reject it with 708 and burn the number) and a reference that is
  not an access key (`INVALID_INPUT`). The host sets CFOP 1202 (within the
  state) or 2202 (between states) on every line, and a single `NO_PAYMENT`
  payment; the package checks neither. `isValidAccessKey` checks a typed key: 44
  characters, the CNPJ inside it alphanumeric or not, the modulo-11 check
  digit. A sale without the two fields is issued exactly as before.
- **Cancel, or the return when it is too late.** `cancelOrReturn({ ownerId,
  documentId, reason, returnPointId })` cancels an authorised document; when
  SEFAZ refuses the cancel as late (`LATE_CANCEL_CODES`, cStat 501) it issues
  the buyer's return instead, an NF-e of entry on the NF-e point
  `returnPointId`, from the sale the host's `SaleSource` answers for the
  document's subject with `model: "NFE"` — which must quote the document's
  key, or it is refused before a number is drawn. The document stays
  AUTHORIZED beside its return. It answers `CANCELLED`, `RETURNED` (the
  return may still be SUBMITTED; the sweep settles it like any document) or
  `REFUSED` (the issuer refused the cancel for another reason; nothing
  changed); a document that is not AUTHORIZED throws `TRANSITION_REFUSED`, and
  a late NF-e (not an NFC-e) throws `RETURN_OF_NFCE_ONLY`. It is idempotent: a
  document already cancelled, or already answered by a live return, is
  answered with no call to the issuer.
- **An authorised document always has its XML.** A lookup that finds a
  SUBMITTED document authorised joins the signed XML the service returned to
  the lookup's `protNFe`; without both, the document stays SUBMITTED (its
  protocol kept, so it never goes offline) and the sweep sends the same call
  again, which the service settles with the XML. A REPLACED number that was
  ever SUBMITTED is always looked up before it is voided.
- **Nothing is retried silently.** Each failed step counts (`failures`) and
  backs off (`nextAttemptAt`, doubling to 64 × `staleAfterMs`); the queues
  are ordered by the next attempt, so a failing row never pins their head. A
  refusal SEFAZ will repeat (241, 256, 501, a certificate refused), or
  `MAX_FAILURES` in a row, hands the document to a person (`attention`, the
  `fiscal.document-needs-attention` notification); `POST …/release` gives it
  back to the sweep.
- **What the classes mean here.** `REJECTED`, `INVALID` and `INTERNAL` reject
  (the same call fails again); `RETRYABLE`, `AUTH` and a `CONTINGENCY` with no
  offline path retry, with the same number and key code.
- **Who signs** is the profile's `signingIdentity`: `STORE_CERTIFICATE` (the
  store's A1, decrypted for one call) or `PLATFORM`, declared and answering
  `NOT_SUPPORTED` until FUT-2229 q4 says how the platform signs.
- **Secrets** are encrypted through the host's cipher on arrival, decrypted by
  the signing identity for one call, and never stored in clear, logged,
  answered or put in an error. The CSC's id and token are saved together or
  not at all.

### Contingency blocks: a register that signs offline (FUT-4717)

A register that may lose the server signs its NFC-e itself, on a block of its
point's contingency series reserved in advance, and hands the signed XMLs in
when it is back. The service is the `ContingencyBlockSource`; both of the
package's stores keep the blocks (`ContingencyBlockStore`, tables
`fiscal_contingency_blocks` and `fiscal_contingency_voids`); a host store
without them answers `NOT_SUPPORTED` from these methods only.

- `reserveBlock({ ownerId, issuingPointId, holder, size? })` → `{ id, series,
  from, to, holder, fate, … }`. `holder` is the host's opaque id of the
  register's install; `size` defaults to 50 (`DEFAULT_CONTINGENCY_BLOCK_SIZE`).
  One `UPDATE … next_number = next_number + size` on the series' counter, the
  row `issueOffline` draws from: the server's own contingency never numbers
  inside a block.
- `recordSigned({ ownerId, subjectId, signedXml, holder, sale? })` → the
  subject's `CONTINGENCY` document: series, number, `cNF`, key, `dhEmi`,
  `dhCont`/`xJust`, the total and the buyer READ FROM THE XML, the rest of the
  sale from `sale` or the host's `SaleSource`; the XML stored like a
  server-signed one; due for the next transmission pass at once. Refused as
  `CONTINGENCY_XML_REFUSED` (nothing recorded): another CNPJ or environment,
  not model 65, not `tpEmis = 9`, a key whose check digit or fields are
  wrong, no signature, a number outside every block of that holder, a key
  recorded for another subject, a number recorded under another key.
  Idempotent on the key. A subject with a live NFC-e is `SUBJECT_HAS_DOCUMENT`.
  `sale` is a `SaleDraft` or a function returning one (FUT-7112): the function
  is called at most once, after the checks that need no sale (the XML, the
  profile, the replay, the holder's block, a number recorded under another
  key), so a note those refuse or replay never builds its sale
  (`sale: () => readTheSale(subjectId)` for a host whose sale costs reads).
  The total and buyer checks come after it, as do the insert's own refusals
  (`SUBJECT_HAS_DOCUMENT`, a concurrent upload under another key).
- The note is transmitted by `transmitContingency` from its stored XML,
  never rebuilt from the sale; rejected, it stays live with its number for
  `resendContingency`, like every contingency NFC-e.
- `closeBlock({ ownerId, holder, series, from, sequenceUsed })`: the holder is
  done; `sequenceUsed` is the highest number it used (`from - 1`: none).
  `abandonBlocks({ ownerId, holder })`: the install is gone.
- `confirmBlockLost({ ownerId, blockId, confirmedBy })`: a person of the store
  confirms that the computer of a block is gone for good: an ABANDONED block,
  or a CLOSED one with numbers never handed in (an OPEN block, or a CLOSED one
  with nothing unknown: `TRANSITION_REFUSED`). The block keeps who and when,
  the first time only, and its unknown numbers no longer refuse a change of
  CNPJ. It voids nothing: they stay in `listUnknownRanges`, and a later
  `releaseBlock` cannot lower the block to make them voidable. Its KNOWN gaps
  still refuse the change (`NUMBER_TO_VOID`) until they are voided, first, with
  `voidKnownGaps({ before, ownerId })`, `before` being later than the block's
  `reservedAt`: that call voids the known gaps of every block of the owner
  reserved before it, not of this one only. Who may confirm is the host's to check. If the
  computer comes back **before** the change, its note is recorded and sent as
  usual, and the change waits for it; **after** the change, `recordSigned`
  refuses it (`CONTINGENCY_XML_REFUSED`: no certificate of that CNPJ is left to
  send it with) and writes nothing. The host then keeps the sale and issues its
  note with `issue`, under the new CNPJ; the receipt the buyer holds will never
  exist at SEFAZ.
- `releaseBlock({ ownerId, holder, blockId, sequenceUsed, nothingToCome? })`:
  the holder gave the block up for good, so its unused numbers may be voided
  at once with `voidKnownGaps({ ownerId, blockId })`. **The holder erases its
  copy of the block first, and only then says so.** The package cannot see
  that: voided while the holder can still sign, a number may end up both
  voided and on a buyer's receipt. A block closed by a plain `closeBlock` has
  no `releasedAt`: `voidKnownGaps({ ownerId, blockId })` refuses it
  (`TRANSITION_REFUSED`), and it is left to the periodic pass. The call names
  the block by its id, because the same series and numbers exist again under
  another CNPJ, and a repeat answers the same block. `nothingToCome` says the holder has no signed note left to
  hand in: the block closes at the highest number recorded. A number outside
  the block is refused (`INVALID_INPUT`), never adjusted to fit.
- `listKnownGaps({ before })`, `listUnknownRanges({})` and
  `voidKnownGaps({ before })` (the monthly job: one `inutilize` per range,
  once; a failure is reported and retried on the next pass). With `{ ownerId,
  blockId }` it voids one released block's gaps, whenever it was reserved, and
  touches no other block; `listKnownGaps({ released: true })` names what such
  a call is still owed, for the host's daily retry. Each range is read again
  just before it is voided. KNOWN: below the highest number the holder handed in, and above what a closed block's holder
  said it used. UNKNOWN (flagged, never voided): between the highest handed
  in and what it said it used, and everything above the highest handed in of
  an abandoned block. A block with nothing left to account for is settled.

## NFS-e (the Sistema Nacional NFS-e)

`createSidecarNfseIssuer(config)` (`@12-apps/fiscal/issuer`, the same config
as `createSidecarIssuer`) answers an `NfseIssuer`, a port of its own beside
`Issuer`, which it does not change. It speaks to the sidecar's `/nfse/issue`,
`/nfse/lookup` and `/nfse/cancel`, which talk to the Sefin Nacional API over
mTLS.

**`FiscalDocumentModel` gained `"NFSE"`** (and `FISCAL_DOCUMENT_MODELS` lists
it): a host that switches over it exhaustively, or keys a
`Record<FiscalDocumentModel, …>` by it, must handle the NFS-e. Everything
that goes to SEFAZ (the document service, the `Issuer` calls, the routes,
issuing points and notifications) takes `SefazDocumentModel`
(`"NFE" | "NFCE"`, listed in `SEFAZ_DOCUMENT_MODELS`), so an NFS-e can never
be handed to a SEFAZ path.

The `NfseIssuer` calls:

- `issue({ environment, signing, dps })`: `dps` is an `NfseDps` (series,
  number, provider with its Simples Nacional fields, taker, service, value,
  ISSQN, IBS/CBS). The service builds the DPS of NT 009 v1.02, signs it with
  `signing.certificate`, sends it and answers `AUTHORIZED` with the 50-character
  `accessKey`, the NFS-e XML, the `representative` Sefin recorded when a
  representative issued it (`emitRepres`) and `danfseHtml`, the DANFSe as one
  self-contained A4 HTML page.
- `lookup({ environment, signing, accessKey })` or `{ …, dpsId }`:
  `AUTHORIZED`, `CANCELLED` (with the event) or `NOT_FOUND`.
- `cancel({ environment, signing, accessKey, reasonCode, reason })`: event
  101101, `CANCELLED`.

Failures use the same `{ ok: false, error }` classes. The DPS series and
number are the host's, drawn once and kept, and **a retry resends the
IDENTICAL `dps`**, `issuedAt` included: a retried issue answers the same NFS-e
because Sefin's E0014 is settled by looking the DPS up and comparing its
signature's digest, which covers every field. A retry that recomputes
`issuedAt` (or changes anything else) under the same series and number is
answered `REJECTED`, "a DIFFERENT DPS", for the host's own NFS-e. There is no
contingency: a DPS that cannot reach Sefin is `RETRYABLE`. Whose certificate
signs (the provider's own A1, held encrypted by the host) and which NFS-e a
host issues are the host's; the package keeps no NFS-e record, issuing point
or counter. The sidecar's README has the DPS field by field, the Simples
Nacional fields an ME sets, and the library decision.

## The DANFE NFC-e

`renderDanfeNfce({ xml, paperWidth: 58 | 80, labels })` reads the authorised
XML (or the signed XML of a document issued offline, which prints the
"EMITIDA EM CONTINGÊNCIA" variant) and answers lines in the Manual do DANFE
NFC-e's divisions I–VIII: the issuer, the title, every item, the totals and
payments, the fiscal message and the key, the consumer, the number and
protocol, and the QR code (a line carrying `qrCode`, for the host to
rasterise). Each line is `{ text, align, emphasis }`, the shape
`@12-apps/thermal-printing` encodes, at 32 or 48 columns.

A register that signs on its own block (FUT-4717) prints the signed XML it
holds, before any authorisation: `contingencyBox: true` frames the
"EMITIDA EM CONTINGÊNCIA" / "Pendente de autorização" notice between two `=`
rules (off by default, so every other paper is unchanged). The QR code is the
one the fiscal service built from the CSC when it signed. The `./danfe` entry
reaches no store, database or network module, so it runs in a desktop
renderer as it does on a server.

## The manifest

`@12-apps/fiscal/manifest` declares the permissions `fiscal:read`,
`fiscal:manage`, `fiscal:issue` and `fiscal:cancel`, here and nowhere else;
the Prisma partial `prisma/fiscal.prisma` and its migrations; the `fiscal`
observability namespace; and `server: ["http", "jobs"]`:

| route (under the host's mount) | permission |
|---|---|
| `GET /fiscal/profile`, `GET /fiscal/issuing-points` | `fiscal:read` |
| `PUT /fiscal/profile`, `PUT /fiscal/profile/certificate`, `POST /fiscal/issuing-points` | `fiscal:manage` |
| `POST /fiscal/documents` | `fiscal:issue` |
| `GET /fiscal/documents/:documentId`, `POST …/lookup`, `GET …/danfe?paper=58\|80` (AUTHORIZED or CONTINGENCY only; 409 otherwise) | `fiscal:read` |
| `POST /fiscal/documents/:documentId/cancel` | `fiscal:cancel` |
| `POST /fiscal/documents/:documentId/resend` (a rejected contingency NFC-e), `POST …/release` (back from a person) | `fiscal:issue` |

The jobs are `fiscal.sweep` and `fiscal.transmit-contingency` (every five
minutes, a 30-minute lease and a batch sized so the worst run ends inside it) and `fiscal.certificate-expiry` (daily, telling owners on the
30th, 15th, 7th, 3rd and last day, and daily once expired). The alerts (certificate expiring, document rejected)
and the other two (needs attention, contingency deadline) ship as
`createFiscalNotificationBlueprints(copy)`, over the host's words. The
settings screen and the documents list (`web: ["surface"]`) come with their
screen tickets; `.wiring-conformance.json` argues each capability not
declared.

The RBAC bullet of the host's tax docs (which still places the four
permissions in the host's catalog) is corrected in the host's pull request that
bumps `@12-apps/fiscal`, not here.
