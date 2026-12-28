import type {
  DisputeAlternative,
  DisputeAlternativeType,
  DisputeFailureCode,
  DisputeItem,
  DisputeOutcome,
  DisputeReason,
  MarketplaceDisputeDelegate,
} from "./dispute-port";
import type { EngineContext } from "./ports";

/**
 * The dispute table (`marketplace_disputes`, FUT-6099): one row per dispute,
 * read into the view a host draws. OPEN → SENDING (an answer claimed and
 * queued) → ANSWERED (the marketplace took it) → SETTLED (the marketplace
 * closed it). A failed send goes back to OPEN with its `failure` code.
 */

/** The wire name, `<namespace>.<blueprint>`. */
export const MARKETPLACE_DISPUTE_ANSWER_JOB = "marketplace.dispute-answer";

export type DisputeStatus = "OPEN" | "SENDING" | "ANSWERED" | "SETTLED";

/** The store's answer as kept, with when it was given. */
export interface DisputeAnswerView {
  kind: "ACCEPT" | "REJECT" | "ALTERNATIVE";
  reasonCode: string | null;
  alternativeId: string | null;
  amountCents: number | null;
  minutes: number | null;
  at: Date;
}

/** One dispute, as a host draws it. The engine writes no sentence: every word is the host's or the marketplace's. */
export interface MarketplaceDisputeView {
  /** The marketplace's id for the dispute: the key `answerDispute` takes. */
  disputeId: string;
  orderId: string;
  provider: string;
  externalOrderId: string;
  status: DisputeStatus;
  action: string;
  handshakeType: string | null;
  reason: string | null;
  message: string | null;
  evidenceUrls: string[];
  items: DisputeItem[];
  requestedAmountCents: number | null;
  expiresAt: Date | null;
  openedAt: Date;
  timeoutAction: string | null;
  alternatives: DisputeAlternative[];
  rejectReasons: DisputeReason[];
  /** The answer sent or being sent; null while none stands (a failed one is cleared). */
  answer: DisputeAnswerView | null;
  /** Why the last answer did not land; with ALREADY_ANSWERED the status is ANSWERED (someone answered first). */
  failure: DisputeFailureCode | null;
  settlement: { outcome: DisputeOutcome; at: Date; amountCents: number | null } | null;
}

/** A row as the delegate answers it. */
export interface DisputeRow {
  id: string;
  clientId: string;
  orderId: string;
  provider: string;
  externalOrderId: string;
  disputeId: string;
  status: string;
  action: string;
  handshakeType: string | null;
  reason: string | null;
  message: string | null;
  evidences: unknown;
  items: unknown;
  requestedAmountCents: number | null;
  expiresAt: Date | null;
  openedAt: Date;
  timeoutAction: string | null;
  alternatives: unknown;
  rejectReasons: unknown;
  acceptReasons: unknown;
  answer: string | null;
  answerReasonCode: string | null;
  answerAlternativeId: string | null;
  answerAmountCents: number | null;
  answerMinutes: number | null;
  answeredAt: Date | null;
  answerFailure: string | null;
  settlement: string | null;
  settledAt: Date | null;
  settledAmountCents: number | null;
}

/** The delegate, or null on a host that has not composed the table. */
export async function disputeTable(ctx: EngineContext): Promise<MarketplaceDisputeDelegate | null> {
  return (await ctx.ports.db()).marketplaceDispute ?? null;
}

function arrayOf<T>(value: unknown, keep: (entry: unknown) => entry is T): T[] {
  return Array.isArray(value) ? value.filter(keep) : [];
}

const isString = (entry: unknown): entry is string => typeof entry === "string";

const isReason = (entry: unknown): entry is DisputeReason =>
  typeof (entry as DisputeReason | null)?.code === "string" && typeof (entry as DisputeReason).description === "string";

const isItem = (entry: unknown): entry is DisputeItem => typeof (entry as DisputeItem | null)?.name === "string";

const ALTERNATIVE_TYPES: ReadonlySet<DisputeAlternativeType> = new Set(["REFUND", "BENEFIT", "ADDITIONAL_TIME"]);

const isAlternative = (entry: unknown): entry is DisputeAlternative =>
  typeof (entry as DisputeAlternative | null)?.id === "string" &&
  ALTERNATIVE_TYPES.has((entry as DisputeAlternative).type);

/** The reasons kept on a row (rejection or acceptance). */
export function reasonsOf(value: unknown): DisputeReason[] {
  return arrayOf(value, isReason);
}

/** The alternatives kept on a row. */
export function alternativesOf(value: unknown): DisputeAlternative[] {
  return arrayOf(value, isAlternative);
}

function answerOf(row: DisputeRow): DisputeAnswerView | null {
  if (row.answer === null || row.answeredAt === null) return null;
  return {
    kind: row.answer as DisputeAnswerView["kind"],
    reasonCode: row.answerReasonCode,
    alternativeId: row.answerAlternativeId,
    amountCents: row.answerAmountCents,
    minutes: row.answerMinutes,
    at: row.answeredAt,
  };
}

function settlementOf(row: DisputeRow): MarketplaceDisputeView["settlement"] {
  if (row.settlement === null || row.settledAt === null) return null;
  return { outcome: row.settlement as DisputeOutcome, at: row.settledAt, amountCents: row.settledAmountCents };
}

/** A row as a host draws it. */
export function disputeView(row: DisputeRow): MarketplaceDisputeView {
  return {
    disputeId: row.disputeId,
    orderId: row.orderId,
    provider: row.provider,
    externalOrderId: row.externalOrderId,
    status: row.status as DisputeStatus,
    action: row.action,
    handshakeType: row.handshakeType,
    reason: row.reason,
    message: row.message,
    evidenceUrls: arrayOf(row.evidences, isString),
    items: arrayOf(row.items, isItem),
    requestedAmountCents: row.requestedAmountCents,
    expiresAt: row.expiresAt,
    openedAt: row.openedAt,
    timeoutAction: row.timeoutAction,
    alternatives: alternativesOf(row.alternatives),
    rejectReasons: reasonsOf(row.rejectReasons).map(({ code, description }) => ({ code, description })),
    answer: answerOf(row),
    failure: row.answerFailure as DisputeFailureCode | null,
    settlement: settlementOf(row),
  };
}

/** Still the board's: open, being answered, or answered and waiting on the marketplace. */
const LIVE: readonly DisputeStatus[] = ["OPEN", "SENDING", "ANSWERED"];

/**
 * The disputes a host reads, oldest first: of these orders, or, for a board,
 * every one still live plus those settled since `settledSince` (the shift).
 * One statement. Empty on a host that has not composed the table.
 */
export async function readDisputes(
  ctx: EngineContext,
  input: { clientId: string; orderIds?: readonly string[]; settledSince?: Date },
): Promise<MarketplaceDisputeView[]> {
  const table = await disputeTable(ctx);
  if (!table) return [];
  const live = input.settledSince
    ? { OR: [{ status: { in: [...LIVE] } }, { settledAt: { gte: input.settledSince } }] }
    : {};
  const rows = (await table.findMany({
    where: { clientId: input.clientId, ...(input.orderIds ? { orderId: { in: [...input.orderIds] } } : {}), ...live },
    orderBy: { openedAt: "asc" },
  })) as DisputeRow[];
  return rows.map(disputeView);
}

/** One dispute's row, by the marketplace's id, scoped to the store. */
export async function findDispute(
  table: MarketplaceDisputeDelegate,
  clientId: string,
  disputeId: string,
  orderId?: string,
): Promise<DisputeRow | null> {
  // With `orderId`, a dispute of another order is not found: never claimed, never sent.
  return (await table.findFirst({ where: { clientId, disputeId, ...(orderId === undefined ? {} : { orderId }) } })) as DisputeRow | null;
}
