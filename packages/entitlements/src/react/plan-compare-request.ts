/**
 * What a screen asks the plan comparison for, and the call that asks it
 * (FUT-5062; moved here by FUT-6996).
 *
 * Plain TypeScript over the upsell channel, with no MUI: `openPlanCompare`
 * does not draw anything, it raises a prompt on `upsell-channel.ts`, and the
 * prompt host the app mounted (the web `UpsellHost`, or a native host's own,
 * through `subscribeToUpsell`) opens the comparison. That is what lets the
 * portable `@12-apps/entitlements/react/plan-compare` entry export it, while
 * `plan-compare-dialog.tsx` re-exports the very same function and type for
 * `@12-apps/entitlements/react`.
 */
import type { ReactNode } from 'react';

import type { CompareOfferMode, ComparisonRowRequest } from '../plan-wire';
import { keysOfRows } from './comparison-rows';
import { raiseUpsell } from './upsell-channel';

/** What every request carries, whichever way it names its rows. */
export interface PlanCompareBaseRequest {
  /**
   * The tier to offer. Omitted or null: the cheapest upgrade tier that
   * includes EVERY compared row. A tier that is not an upgrade (the tenant's
   * own, or a cheaper one) offers nothing.
   */
  plan?: string | null;
  /** The feature that prompted the ask, filed beside the request. */
  feature?: string;
  /** The dialog's title, in the screen's words. Default: the copy pack's. */
  title?: string | undefined;
  /** A sentence under the title, above the table, in the screen's words. */
  subtitle?: string | undefined;
  /** A note under the table, in the screen's words. */
  footnote?: string | undefined;
  /**
   * A picture beside the subtitle, above the table. The screen draws it (the
   * package names no brand artwork); it is decoration unless the node says
   * otherwise, so give it its own accessible name if it carries meaning.
   */
  illustration?: ReactNode;
  /**
   * What the footer offers. `'cheapest'` (default): one ask, for the tier
   * `plan` names or else the cheapest upgrade covering every row. `'each'`:
   * one "Conhecer o <plano>" per upgrade tier on sale, each linking the
   * plans page at that tier; `plan` is then ignored. Without a `plansPath`
   * there is nothing to link, so `'each'` falls back to `'cheapest'`.
   */
  offer?: CompareOfferMode | undefined;
}

/**
 * What a screen hands the comparison: the rows by `keys`, worded by the
 * host's plan catalogue, OR its own `rows`, worded in its own copy. One of
 * the two is required.
 */
export type PlanCompareRequest = PlanCompareBaseRequest &
  (
    | {
        /**
         * The rows to compare, by {@link ComparisonLine.key}. Keys no line
         * carries are ignored; when none matches, the dialog says so rather
         * than opening blank.
         */
        keys: readonly string[];
        rows?: undefined;
      }
    | {
        /**
         * The screen's OWN rows: each names the line that decides its marks
         * (`key`) and the `label` it shows. A key may repeat, one entitlement
         * gating several rows. Shown in the screen's order.
         */
        rows: readonly ComparisonRowRequest[];
        keys?: undefined;
      }
  );

/**
 * Open the comparison from anywhere — an event handler, a 402 interceptor —
 * through the upsell channel. The prompt host mounted in the layout renders
 * it. No-op until a host subscribes.
 */
export function openPlanCompare(request: PlanCompareRequest & { feature: string }): void {
  raiseUpsell({
    feature: request.feature,
    requiredPlan: request.plan ?? null,
    reason: 'not-entitled',
    compareKeys: request.rows === undefined ? (request.keys ?? []) : keysOfRows(request.rows),
    ...(request.title === undefined ? {} : { compareTitle: request.title }),
    ...(request.rows === undefined ? {} : { compareRows: request.rows }),
    ...(request.offer === undefined ? {} : { compareOffer: request.offer }),
    ...(request.subtitle === undefined ? {} : { compareSubtitle: request.subtitle }),
    ...(request.footnote === undefined ? {} : { compareFootnote: request.footnote }),
    ...(request.illustration === undefined ? {} : { compareIllustration: request.illustration }),
  });
}
