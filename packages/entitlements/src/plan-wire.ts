/**
 * The wire shapes the plan surface serves and the SPA renders — types and pure
 * parsers only, importable from BOTH entries (`./server` builds them, `./react`
 * renders them). One module, so the two halves of the contract cannot drift.
 *
 * Money appears here only as DISPLAY DATA a host's billing already computed
 * (`priceCents`, a formatted `price` string, the interval it recurs on). The
 * package stores no price, computes no charge, words no currency and owns no
 * billing model — the plan, the subscription and the plan-change lead are the
 * HOST's tables, reached through ports.
 */

import type { EntitlementReason } from './core/types';

/**
 * The reasons a tenant can be shown (`not-supported` rows are dropped).
 * DERIVED from the engine's own union — never hand-written — so adding a
 * reason to `EntitlementReason` fails typecheck at `featureNotes` (the
 * required messages port, and every pack of it) instead of blanking a note
 * at runtime.
 */
export type TenantFeatureReason = Exclude<EntitlementReason, 'not-supported'>;

/** One capability as the TENANT should read it. */
export interface TenantFeatureView {
  feature: string;
  description: string | null;
  enabled: boolean;
  /** Why it reads the way it does, phrased for a customer. */
  note: string;
  /**
   * Branch on this, never on `note`: `disabled-by-tenant` is the only denial
   * the tenant fixes themselves, and it is the row that earns a link to the
   * settings screen holding the switch.
   */
  reason: TenantFeatureReason;
  limit: number | 'unlimited' | null;
  /** Live usage, when the feature is a quota the server measured. */
  used: number | null;
  /** The cheapest tier that would turn this on — only when upgrading helps. */
  requiredPlan: string | null;
  /** That tier's COMMERCIAL name — the raw key must never face a customer. */
  requiredPlanLabel: string | null;
}

/**
 * The plan-holder whose plan covers this tenant — a store network's root, for
 * a unit that runs on the network's plan rather than one of its own. Named by
 * its display name only: the package draws the sentence, the host decides who
 * covers whom.
 */
export interface CoveringPlanHolder {
  name: string;
}

/** The whole answer to "what am I on, and what do I get". */
export interface TenantPlanView {
  planKey: string;
  name: string;
  priceCents: number | null;
  /** Already formatted by the host's `formatPrice`, or null when unpriced. */
  price: string | null;
  /**
   * Who pays for this plan when the tenant does not — absent or null when the
   * tenant holds its plan itself. Optional, so a host that predates it keeps
   * compiling and its screen reads exactly as before. A covered tenant pays no
   * price of its own, so the plan line words none even if one arrives.
   */
  coveredBy?: CoveringPlanHolder | null;
  features: TenantFeatureView[];
}

/** One line on a pricing card. */
export interface ComparisonLine {
  /**
   * The row's STABLE identity — typically the feature key the line describes
   * (`chat.assistant`), the same in every tier and in every language.
   *
   * Optional, so a host that predates it keeps compiling and rendering. It is
   * what a screen names when it opens the plan comparison for its own rows
   * (`PlanCompareDialog`'s `keys`): filtering by the translated `label` would
   * break the first time the copy changed or a second language shipped, so a
   * line WITHOUT a key simply cannot be picked that way. It also joins a row
   * across tiers that word the label differently.
   */
  key?: string;
  label: string;
  included: boolean;
  /** `"até 100"` / `"ilimitado"`, or null for a plain on/off capability. */
  detail: string | null;
}

/**
 * One row a SCREEN asks the plan comparison to draw: a stable
 * {@link ComparisonLine.key} naming which tier line decides the marks, and the
 * label the screen words itself, in its own copy. The same key may appear on
 * several rows: a single entitlement can gate several things the screen says
 * separately ("e-mail", "credit", "one tap").
 */
export interface ComparisonRowRequest {
  key: string;
  label: string;
}

/** What the comparison's footer asks for: one plan, or every plan on sale. */
export type CompareOfferMode = 'cheapest' | 'each';

/** A titled block within a card. */
export interface ComparisonSection {
  title: string;
  lines: ComparisonLine[];
}

/** One pricing card — a tier as a tenant compares it. */
export interface ComparisonTier {
  key: string;
  name: string;
  priceCents: number | null;
  price: string | null;
  /**
   * What rides beside the price — the billing INTERVAL, worded by the host
   * ("/mês", "per year", "one-off"), or null for a tier where none applies.
   *
   * Required, because the card used to print a hardcoded "/mês": an interval
   * is a property of a charge, and this package neither makes charges nor
   * knows how often the host's recur.
   */
  priceNote: string | null;
  /** What this tier is FOR — the question a feature list cannot answer. */
  pitch: string;
  headline: string;
  headlineUnit: string;
  current: boolean;
  /** Costs more than the tenant's tier, so it can be asked for. */
  upgrade: boolean;
  recommended: boolean;
  sections: ComparisonSection[];
}

/** The plan screen's whole payload: the tenant's status AND the comparison. */
export interface TenantPlanPayload extends TenantPlanView {
  /**
   * The tiers on sale, ORDERED CHEAPEST FIRST — the order the host's
   * `comparison` builder emits. `ComparisonTier` carries no rank of its own, so
   * the surface reads this order as the ladder: the matrix places rows by the
   * cheapest tier that mentions them, and the plan comparison's default offer
   * is the FIRST upgrade tier that includes every compared row.
   */
  comparison: ComparisonTier[];
}

/** The tenant's open plan-change request, or null when nobody has asked. */
export interface OpenPlanRequest {
  id: string;
  requestedPlanKey: string;
  createdAt: string;
}

/**
 * What the POST answers with — deliberately NOT the full open request: the
 * write's contract is `{ id, status }`, and the read next door is where the
 * details live.
 */
export interface FiledPlanRequest {
  id: string;
  status: string;
}

/** `POST plan/request` — the ask, as the client sends it. */
export interface PlanChangeRequestBody {
  requestedPlan: string;
  /** The feature whose denial prompted the ask, when one did. */
  feature?: string;
  note?: string;
}

// ---------------------------------------------------------------------------
// The 402 body, parsed — the reactive half of the upsell surface
// ---------------------------------------------------------------------------

/**
 * Why a surface is locked. Mirrors the entitlement reasons the wire can carry,
 * plus `quota-exceeded` (a 402 whose decision reason is `enabled` — the
 * feature is owned, its ceiling is spent). Upsell copy branches on this, and
 * ONLY the plan-gap reasons may render an upgrade CTA.
 */
export type UpsellReason =
  | 'not-entitled'
  | 'quota-exceeded'
  | 'restricted'
  | 'suspended'
  | 'disabled-by-tenant';

/** What a raised upsell tells the prompt surface. */
export interface UpsellPrompt {
  feature: string;
  /** The cheapest plan that would grant it — null when no upgrade fixes it. */
  requiredPlan: string | null;
  reason: UpsellReason;
  /** Present for `quota-exceeded` only. */
  quota?: { used: number; limit: number | 'unlimited' | null };
  /**
   * The comparison rows a SCREEN wants shown side by side, by
   * {@link ComparisonLine.key}. When present on a plan-gap prompt, the host
   * opens the per-screen plan comparison instead of the plain prompt. Never
   * set from a 402 body — a screen raises it (`openPlanCompare`).
   */
  compareKeys?: readonly string[];
  /** The comparison's title, in the screen's own words (`PlanCompareRequest.title`). */
  compareTitle?: string;
  /** A sentence under the title (`PlanCompareRequest.subtitle`). */
  compareSubtitle?: string;
  /** A note under the table (`PlanCompareRequest.footnote`). */
  compareFootnote?: string;
  /** The screen's own labelled rows (`PlanCompareRequest.rows`). */
  compareRows?: readonly ComparisonRowRequest[];
  /** `'each'`: one action per offered upgrade plan (`PlanCompareRequest.offer`). */
  compareOffer?: CompareOfferMode;
}

/** The machine half of the 402 body (see `server/wire.ts`, the producer). */
interface PaymentRequiredBody {
  code?: unknown;
  feature?: unknown;
  reason?: unknown;
  requiredPlan?: unknown;
  used?: unknown;
  limit?: unknown;
}

const ENTITLEMENT_REASONS: readonly UpsellReason[] = [
  'not-entitled',
  'restricted',
  'suspended',
];

function entitlementReasonOf(raw: unknown): UpsellReason {
  const match = ENTITLEMENT_REASONS.find((reason) => reason === raw);
  // An unrecognized reason on a genuine 402 still IS a plan denial — the
  // upgrade-pitch branch is the safe default for the status.
  return match ?? 'not-entitled';
}

function quotaOf(body: PaymentRequiredBody): UpsellPrompt['quota'] {
  const limit =
    typeof body.limit === 'number' || body.limit === 'unlimited' ? body.limit : null;
  return { used: typeof body.used === 'number' ? body.used : 0, limit };
}

/**
 * Map a failed request to an upsell prompt, or `null` for everything that is
 * not a plan denial. Deliberately parses the 402 BODY rather than consulting a
 * (possibly stale) snapshot — the body is self-sufficient. Only status 402
 * with the two entitlement codes qualifies: `disabled-by-tenant` arrives as a
 * 409 and `not-supported` as a 404, and neither is something to sell.
 */
export function upsellPromptFromPaymentRequired(
  status: number,
  rawBody: unknown,
): UpsellPrompt | null {
  if (status !== 402) return null;
  const body = (rawBody ?? {}) as PaymentRequiredBody;
  if (typeof body.feature !== 'string' || body.feature === '') return null;
  if (body.code !== 'entitlement_required' && body.code !== 'quota_exceeded') return null;

  const requiredPlan = typeof body.requiredPlan === 'string' ? body.requiredPlan : null;
  if (body.code === 'quota_exceeded') {
    return { feature: body.feature, requiredPlan, reason: 'quota-exceeded', quota: quotaOf(body) };
  }
  return { feature: body.feature, requiredPlan, reason: entitlementReasonOf(body.reason) };
}
