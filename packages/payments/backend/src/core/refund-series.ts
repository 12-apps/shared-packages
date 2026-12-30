import type { ProviderFailureReporter } from './provider-failure';
import type { RefundRefusal } from './refund-retry';
import type { SeriesContext } from './refund-series-attempt';
import { firstAttempt, firstFailedAnswer } from './refund-series-first';
import { endSeries, findLive, openDueSeries, pressSeries, reopenByHand, runOneSeries, seriesView, settleSeriesByHand } from './refund-series-steps';
import { runDue } from './refund-series-sweep';
import type { RefundSeriesKey, RefundSeriesRow, RefundRetryStore } from './refund-series-store';
import type { RefundInput } from './refund-input';
import type { ChargeSnapshot, MerchantRef, RefundSnapshot } from './types';

/**
 * A store refund that a provider could not take yet, retried in the background
 * (FUT-4740). Attempt 1 is sent by the host's request (`firstAttempt`), or by
 * `runOne` once the host's own transaction reserved it (`openDue`); either way
 * its row and claim are stored before the provider is asked (FUT-8466). A "not yet" opens a series of 3 (T0, +5 min, +15 min), no
 * answer a series of 4 (T0, +30 s, +5 min, +15 min); every later attempt is
 * CLAIMED behind the series row's version, consults the charge, and only then
 * sends ONE cancel. A refusal for good, or the last attempt, leaves a pending
 * refund a person settles: "Tentar estornar de novo" (`press`, a new series),
 * or a hand act (`settleByHand`). The error tracker hears once per series.
 *
 * The host binds three things and nothing more: whether the money is still
 * owed through this series (`stillOwed`), what a failed attempt writes
 * (`attempted`) and what a refund writes (`refunded`).
 */

/** The gateway calls a retrier makes. */
export interface RefundRetrierGateway {
  refund(merchant: MerchantRef, provider: string, input: RefundInput): Promise<RefundSnapshot>;
  refreshCharge(
    merchant: MerchantRef,
    provider: string,
    providerChargeId: string,
    hints?: undefined,
    options?: { signal?: AbortSignal },
  ): Promise<Pick<ChargeSnapshot, 'status'> & Partial<ChargeSnapshot>>;
}

/** The host's half: its predicate and its two writes. */
export interface RefundRetrierHost {
  /** Is the money still owed through this series (I2)? False ends it with nothing sent. */
  stillOwed(row: RefundSeriesRow): Promise<boolean>;
  /** An attempt that did not refund: its trail entry. */
  attempted(row: RefundSeriesRow, refusal: RefundRefusal, error: unknown): Promise<void>;
  /** The money went back (a refund, or one adopted): ALWAYS recorded, whatever `stillOwed` says now (I11). */
  refunded(
    row: RefundSeriesRow,
    outcome: {
      snapshot: RefundSnapshot | null;
      adopted: boolean;
      /** An adopted refund: what the consult saw go back (the part's amount, or the charge's), null when unknown. */
      refundedCents?: number | null;
    },
  ): Promise<void>;
}

/** Money went back, and the store refused the write that closes its row (FUT-8466). */
export interface RefundStoreFailure extends Pick<RefundSeriesKey, 'merchant' | 'provider' | 'providerChargeId' | 'reference' | 'subject'> {
  /** What the store threw. */
  error: unknown;
}

export interface RefundRetrierDeps {
  gateway: RefundRetrierGateway;
  store: RefundRetryStore;
  host: RefundRetrierHost;
  now?: () => Date;
  /** The provider deadline of one attempt; the default is `REFUND_ATTEMPT_DEADLINE_MS` (90 s). */
  attemptMs?: number;
  onProviderFailure?: ProviderFailureReporter;
  /**
   * `firstAttempt` answered that the money is back, and its row could not be closed: our own store's error, never
   * the provider's. The refund stands and the sweep reads it back; the host's error tracker hears of it here. Not
   * awaited, and its own failure is contained.
   */
  onStoreFailure?: (failure: RefundStoreFailure) => void | Promise<void>;
}

/** What attempt 1 came to. */
export type FirstAttemptResult =
  /** The provider answered with a refund snapshot (its `status` says whether it took). */
  | { kind: 'REFUNDED'; snapshot: RefundSnapshot }
  /** The charge had nothing left to refund: the money is already back; what the charge shows, null when unread. */
  | { kind: 'ADOPTED'; refundedCents: number | null }
  /** A refusal for good: no series; the host releases its claim. */
  | { kind: 'REFUSED'; error: unknown }
  /**
   * "Not yet" or no answer: a series is open and its next attempt is due. A part may answer UNKNOWN with
   * nothing sent, because a sibling goes first or the provider could not be read (FUT-5306). `row` null:
   * no attempt will follow (a part with no answer, on a provider that reports no refunded total).
   */
  | { kind: 'NOT_YET' | 'UNKNOWN'; error: unknown; row: RefundSeriesRow | null };

/** What `runOne` came to. */
export interface RunOneResult {
  /**
   * This call claimed the series and ran its attempt. False: nothing was asked by this call (another caller holds
   * the claim, the next attempt is not due, a sibling refund goes first, or there is no live series of the key).
   */
  ran: boolean;
  /**
   * The key's row after the call, settled or not. A `settledHow` of REFUNDED or ADOPTED with a `nextAt` is money
   * back that the host is still to be told of. Read by `settledAt`, `settledHow`, `refusal` and `exhausted`; null
   * when nothing is stored for this claim, or it was already over before the call.
   */
  row: RefundSeriesRow | null;
}

/** The series as a screen shows it. */
export interface RefundSeriesView {
  series: number;
  attempt: number;
  of: number;
  /** The next automatic attempt; null while one runs or when none will. */
  nextAt: string | null;
  exhausted: boolean;
  refusal: RefundRefusal | null;
  /** An attempt holds its claim now: no person's act may run (C27). */
  inFlight: boolean;
}

export interface RefundRetrier {
  firstAttempt(key: RefundSeriesKey, input?: Partial<Pick<RefundInput, 'reason'>>): Promise<FirstAttemptResult>;
  /**
   * Attempt 1 came back as a refund the provider marked FAILED (FUT-612): open
   * the series on the no-answer schedule and write the trail. Optional so a
   * hand-written retrier keeps type-checking; `createRefundRetrier` has it.
   */
  failedAnswer?(key: RefundSeriesKey): Promise<FirstAttemptResult>;
  /** The sweep: run at most `limit` attempts that are due and tell the hosts that may not know of a paid refund. Answers how many rows were looked at. */
  runDue(limit?: number): Promise<number>;
  /**
   * Run the ONE series of `key` now, with the claim, the read-back and the compare-and-set of `runDue` (FUT-8466):
   * from a job after the commit that reserved it with `openDue`, or in the request where the host has no queue.
   * What came of it reaches `host.refunded` and `host.attempted`, as from the sweep. Safe beside the sweep and
   * called twice: only the claim's holder asks. It never presses: a series out of attempts stays for a person.
   * Optional so a hand-written retrier keeps type-checking; `createRefundRetrier` has it.
   */
  runOne?(key: RefundSeriesKey): Promise<RunOneResult>;
  /**
   * "Tentar estornar de novo": a new series, attempt 1 now with a consult. A no-op while one runs, but for an
   * attempt whose process died holding its claim: that one is read back, and sent only when nothing landed (FUT-8801).
   * When the money is already back and the host still owes it (`stillOwed`), the host is told, and nothing is sent.
   */
  press(key: RefundSeriesKey): Promise<RefundSeriesView | null>;
  /**
   * A series whose attempt 1 is due now, for the sweep (a refund held before the retry existed). True as well when the
   * whole charge's money is already back under this claim: the host is told again (`refunded`), and nothing is sent
   * (FUT-8466). False when the charge has any other row. No provider call is made here.
   */
  openDue(key: RefundSeriesKey): Promise<boolean>;
  /** A person settled it: false while an attempt is in flight, or the money is back and the host is still to be told. */
  settleByHand(key: RefundSeriesKey): Promise<boolean>;
  /** The host's own write after `settleByHand` failed: the series reads pending again, nothing sent. */
  reopenByHand(key: RefundSeriesKey): Promise<void>;
  /** The pedido moved on (an undo): the series ends, whatever runs. */
  end(key: RefundSeriesKey): Promise<void>;
  /** The live (unsettled) series of this key, or null. */
  find(key: RefundSeriesKey): Promise<RefundSeriesRow | null>;
  viewOf(row: RefundSeriesRow | null): RefundSeriesView | null;
}

export function createRefundRetrier(deps: RefundRetrierDeps): RefundRetrier {
  const ctx: SeriesContext = { ...deps, clock: deps.now ?? (() => new Date()) };
  return {
    firstAttempt: (key, input) => firstAttempt(ctx, key, input),
    failedAnswer: (key) => firstFailedAnswer(ctx, key),
    runDue: (limit) => runDue(ctx, limit),
    runOne: (key) => runOneSeries(ctx, key),
    press: (key) => pressSeries(ctx, key),
    openDue: (key) => openDueSeries(ctx, key),
    reopenByHand: (key) => reopenByHand(ctx, key),
    settleByHand: (key) => settleSeriesByHand(ctx, key),
    end: (key) => endSeries(ctx, key),
    find: (key) => findLive(ctx, key),
    viewOf: (row) => seriesView(ctx, row),
  };
}
