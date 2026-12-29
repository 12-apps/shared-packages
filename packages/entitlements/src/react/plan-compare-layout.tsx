/**
 * The plan comparison's two pure decisions — WHAT it offers and HOW it lays
 * the rows out — and the view that applies the second.
 *
 * ## The offer
 *
 * A screen may name the tier (`plan`); otherwise the offer is the first
 * upgrade tier, in the payload's cheapest-first order (see
 * `TenantPlanPayload.comparison`), that includes every compared row. When the
 * tenant's OWN tier already includes them all, there is nothing to sell on
 * this screen and the dialog says so instead.
 *
 * ## The layout is chosen by the width MEASURED, never by a breakpoint
 *
 * A breakpoint answered the wrong question: at 600 px the dialog was no
 * longer "phone", rendered the roomy table, and cut the offered tier's column
 * off a 490 px frame. The table is drawn only where its floors fit the frame
 * the dialog actually has; anywhere narrower, every row stacks. The floors grow
 * with the reader's text, so large text on a narrow screen stacks too. The table's
 * frame still scrolls sideways as a safety net — nothing is ever clipped.
 */
import type { JSX, ReactNode } from 'react';

import { Box } from '@12-apps/ui/layout/Box';
import { ScrollArea } from '@12-apps/ui/layout/ScrollArea';
import { useMeasure } from '@12-apps/ui/layout/WidthQuery';

import type { ComparisonLine, ComparisonTier } from '../plan-wire';
import {
  COMPACT_LABEL_MIN_PX,
  COMPACT_TIER_MIN_PX,
  ComparisonMatrix,
  FULL_LABEL_MIN_PX,
  type TierBadges,
} from './comparison-matrix';
import type { MatrixSection } from './comparison-rows';
import type { ComparisonTableCopy } from './copy';
import { StackedMatrix } from './stacked-matrix';
import { useTextScale } from './text-scale';

function linesOf(tier: ComparisonTier): ComparisonLine[] {
  return tier.sections.flatMap((section) => section.lines);
}

/** Whether a tier, already cut to the compared rows, includes every one of them. */
function coversAll(tier: ComparisonTier, rowCount: number): boolean {
  const lines = linesOf(tier);
  return lines.length === rowCount && lines.every((line) => line.included);
}

export interface CompareOffer {
  /** The tier the footer offers, or null for no sale. */
  tier: ComparisonTier | null;
  /** The tenant's own tier already includes every compared row. */
  covered: boolean;
}

/** Whether a tier marks every row of the matrix as included. */
function coversEveryRow(tier: ComparisonTier, sections: MatrixSection[]): boolean {
  return sections.every((section) =>
    section.rows.every((row) => row.cells.get(tier.key)?.included === true),
  );
}

/**
 * What the footer offers, from the already-filtered tiers. `rowCount` is how
 * many rows the matrix shows: a tier that leaves one out does not include
 * "every compared row", however its listed lines read.
 *
 * `sections` is given when the screen worded its OWN rows (`rows`): one
 * entitlement can then fill several rows, so the tier's lines no longer
 * count the rows and coverage is read off the matrix itself.
 */
export function compareOffer(
  tiers: ComparisonTier[],
  rowCount: number,
  plan: string | null | undefined,
  sections?: MatrixSection[],
): CompareOffer {
  const covers = (tier: ComparisonTier): boolean =>
    sections === undefined ? coversAll(tier, rowCount) : coversEveryRow(tier, sections);
  if (plan !== undefined && plan !== null) {
    return { tier: tiers.find((tier) => tier.key === plan && tier.upgrade) ?? null, covered: false };
  }
  if (rowCount === 0) return { tier: null, covered: false };
  const current = tiers.find((tier) => tier.current);
  if (current !== undefined && covers(current)) return { tier: null, covered: true };
  return { tier: tiers.find((tier) => tier.upgrade && covers(tier)) ?? null, covered: false };
}

export interface CompareOffers {
  /** Every upgrade tier in the payload, cheapest first: the ones on sale. */
  tiers: ComparisonTier[];
  /** The tenant's own tier already includes every compared row. */
  covered: boolean;
}

/**
 * The `offer: 'each'` reading: not the ONE tier that covers every row but
 * every upgrade tier the payload carries. The payload is already the tiers
 * on sale plus the tenant's own (the host's `comparison` builder), so "an
 * upgrade tier" is "a plan on sale that costs more": a plan off sale never
 * reaches here to be offered. Nothing is offered when the tenant's own tier
 * already includes every row.
 */
export function compareOffers(
  tiers: ComparisonTier[],
  rowCount: number,
  sections: MatrixSection[],
): CompareOffers {
  const current = tiers.find((tier) => tier.current);
  const covered = rowCount > 0 && current !== undefined && coversEveryRow(current, sections);
  // No rows: nothing was compared, so there is nothing to look at a plan FOR.
  // Said by the empty sentence and the all-plans link, as `'cheapest'` does.
  const offered = covered || rowCount === 0 ? [] : tiers.filter((tier) => tier.upgrade);
  return { tiers: offered, covered };
}

type CompareLayout = 'table' | 'stacked';

/**
 * The table where its floors fit, else stacked. An UNMEASURED width (null:
 * no layout pass yet, or no layout engine at all) reads as the table — a
 * browser measures before the first paint, so only a test ever sees it.
 */
export function matrixLayoutFor(
  width: number | null,
  tierCount: number,
  textScale = 1,
): CompareLayout {
  if (width === null) return 'table';
  const floors = (COMPACT_LABEL_MIN_PX + tierCount * COMPACT_TIER_MIN_PX) * textScale;
  // +2 for the frame's border.
  return width >= floors + 2 ? 'table' : 'stacked';
}

/** The most of its frame the `Table` lets a held column take. */
const HELD_SHARE = 1 / 2;

/**
 * The plan page's table scrolls sideways, so at normal text it is a table at
 * any width. With large text it stacks where the held label column would be
 * narrower than its floor, and so would break the feature names inside words.
 */
export function fullMatrixLayoutFor(width: number | null, textScale: number): CompareLayout {
  if (width === null || textScale <= 1) return 'table';
  return width * HELD_SHARE >= FULL_LABEL_MIN_PX * textScale ? 'table' : 'stacked';
}

/** A zero width is "no layout engine" (a test DOM), not a real frame. */
export function knownWidth(width: number | null): number | null {
  return width !== null && width > 0 ? width : null;
}

/** Sub-pixel rounding between two measures of the same line is not a scroll. */
const ROUNDING_PX = 1;

/**
 * The stacked rows' frame. Its content is as wide as the frame, or as its
 * longest tier names need: only then does it scroll sideways, as a named
 * region a keyboard reaches. A frame that holds everything is no tab stop.
 * The rows are told the frame's width, to keep their lines of words in view.
 */
export function StackedFrame({
  label,
  children,
}: {
  label: string;
  children: (visibleWidth: number | null) => ReactNode;
}): JSX.Element {
  const frame = useMeasure();
  const content = useMeasure();
  const frameWidth = knownWidth(frame.width);
  const contentWidth = knownWidth(content.width);
  const scrolls =
    frameWidth !== null && contentWidth !== null && contentWidth > frameWidth + ROUNDING_PX;
  const rows = (
    <Box {...content.measureProps} minWidth="min-content">
      {children(frameWidth)}
    </Box>
  );
  return (
    <Box bordered radius="lg" overflow="hidden">
      <Box {...frame.measureProps}>
        {scrolls ? (
          <ScrollArea regionLabel={label} orientation="horizontal">
            {rows}
          </ScrollArea>
        ) : (
          rows
        )}
      </Box>
    </Box>
  );
}

/** The compared rows, laid out for the width the dialog has. */
export function CompareMatrixView({
  tiers,
  sections,
  copy,
  badges,
  width,
  label = copy.featureColumn,
}: {
  tiers: ComparisonTier[];
  sections: MatrixSection[];
  copy: ComparisonTableCopy;
  badges: TierBadges;
  width: number | null;
  /** What the frame is called where it scrolls sideways: the dialog's title. */
  label?: string;
}): JSX.Element {
  const sectionTitles = sections.length > 1;
  const { scale, ruler } = useTextScale();
  // Never clipped: whichever layout, a frame that cannot hold its content scrolls.
  return (
    <Box position="relative">
      {ruler}
      {matrixLayoutFor(width, tiers.length, scale) === 'stacked' ? (
        <StackedFrame label={label}>
          {(visibleWidth) => (
            <StackedMatrix
              tiers={tiers}
              sections={sections}
              copy={copy}
              badges={badges}
              sectionTitles={sectionTitles}
              visibleWidth={visibleWidth}
            />
          )}
        </StackedFrame>
      ) : (
        <Box bordered radius="lg" overflow="hidden">
          <ComparisonMatrix
            tiers={tiers}
            sections={sections}
            copy={copy}
            density="compact"
            badges={badges}
            sectionTitles={sectionTitles}
            dataTestId="plan-compare-table"
          />
        </Box>
      )}
    </Box>
  );
}
