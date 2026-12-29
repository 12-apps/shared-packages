/**
 * The per-screen plan comparison (FUT-5062): a popup that sets ONE screen's
 * features side by side across the tiers on sale, marks the tenant's own, and
 * ends on the same ask the upsell prompt makes.
 *
 * A plan-locked screen knows which rows it is about — a chat card is about
 * its three chat lines, not the thirty the plan page holds — so it names them
 * by {@link ComparisonLine.key} and this cuts the payload the plan page
 * already reads down to those rows. Same payload, same marks, and the table
 * is the plan page's own `ComparisonMatrix`: the dialog cannot disagree with
 * the plan page about what a tier includes.
 *
 * ## Opening it
 *
 * - `entitlements.PlanCompare` — a controlled component the host renders
 *   (`open`, `onClose`, `keys`).
 * - `openPlanCompare({ feature, keys | rows, plan, title, offer })` — from anywhere, through the
 *   upsell channel: the prompt host already mounted in the layout opens this
 *   dialog for a plan-gap prompt that carries `compareKeys`.
 *
 * ## Fitting a phone
 *
 * Below 600 px the CHROME is the library's inset bottom
 * sheet with dense padding. The matrix's layout is chosen separately, by the
 * width it measured (`plan-compare-layout.tsx`): a table where it fits,
 * stacked rows where it does not. The footer — the plan line and the ask —
 * sits in the dialog's actions slot, pinned under the scrolling rows, so the
 * one action is on screen at 320 px without a scroll. For a reader with large
 * text it scrolls after the rows instead: pinned, it would take their room.
 */
import type { JSX } from 'react';

import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';
import { Dialog, DialogActions, DialogContent } from '@12-apps/ui/feedback/Dialog';
import { Box } from '@12-apps/ui/layout/Box';
import { useCompact } from '@12-apps/ui/layout/useCompact';
import { useMeasure } from '@12-apps/ui/layout/WidthQuery';
import { Text } from '@12-apps/ui/typography/Text';

import type { ComparisonRowRequest, ComparisonTier } from '../plan-wire';
import { matrixForRequest } from './comparison-rows';
import { createPlanApi, useRead } from './plan-api';
import { CompareFooter } from './plan-compare-footer';
import { CompareFootnote, CompareIntro } from './plan-compare-intro';
import { compareOffer, compareOffers, CompareMatrixView, knownWidth } from './plan-compare-layout';
import { useTextScale } from './text-scale';
import { useUpgradeAsk } from './upgrade-cta';
import type { ResolvedWebConfig } from './web-config';

// The request and its opener live in a module that draws nothing, so the portable
// `./react/plan-compare` entry can export them (FUT-6996); re-exported here so
// `./react` keeps exporting the very same opener and type.
import type { PlanCompareBaseRequest } from './plan-compare-request';
export { openPlanCompare, type PlanCompareRequest } from './plan-compare-request';

/**
 * The controlled component's props. Looser than {@link PlanCompareRequest} on
 * purpose: a component is rendered from state, with props merged from several
 * places, and a union does not survive a spread. `keys` or `rows` is still what
 * it reads (rows win; neither shows the empty sentence); `openPlanCompare`,
 * the call a screen writes by hand, is the strict one.
 */
export interface PlanCompareProps extends PlanCompareBaseRequest {
  open: boolean;
  onClose: () => void;
  keys?: readonly string[] | undefined;
  rows?: readonly ComparisonRowRequest[] | undefined;
}

/** What the dialog reads: either way of naming rows, neither required here. */
type PlanCompareRead = Omit<PlanCompareProps, 'open' | 'onClose'>;

/**
 * The words over the tier columns, and the one tier marked as the offer. When
 * every tier gets its own ask, no tier is THE recommendation: the actions name
 * them all.
 */
function badgesFor(
  config: ResolvedWebConfig,
  offer: ReturnType<typeof compareOffer>,
  asksEach: boolean,
) {
  const { currentBadge, offeredBadge } = config.copy.planCompare;
  return {
    currentLabel: currentBadge,
    offeredKey: asksEach && config.plansPath !== null ? null : (offer.tier?.key ?? null),
    offeredLabel: offeredBadge,
  };
}

/**
 * The loaded body, as the dialog's two slots: the rows (or their empty
 * sentence) scroll in the content, and the footer, then the screen's footnote
 * (table, then action, then note, as the approved frame orders them), is
 * pinned in the actions. With large text the footer ends the content instead:
 * whole button names wrap there, and would leave the rows almost no room.
 */
function PlanCompareBody({
  tiers,
  request,
  config,
  dense,
  onClose,
}: {
  tiers: ComparisonTier[];
  request: PlanCompareRead;
  config: ResolvedWebConfig;
  dense: boolean;
  onClose: () => void;
}): JSX.Element {
  const { measureProps, width } = useMeasure();
  const { scale, ruler } = useTextScale();
  const ask = useUpgradeAsk();
  const { selected, sections } = matrixForRequest(tiers, request);
  const rowCount = sections.reduce((sum, section) => sum + section.rows.length, 0);
  const offer = compareOffer(
    selected,
    rowCount,
    request.plan,
    request.rows === undefined ? undefined : sections,
  );
  const each = request.offer === 'each' ? compareOffers(selected, rowCount, sections) : null;
  const copy = config.copy;
  const badges = badgesFor(config, offer, each !== null);
  const footer = (
    <Box width="100%">
      <CompareFooter
        offer={offer}
        each={each}
        feature={request.feature}
        ask={ask}
        config={config}
        onClose={onClose}
      />
      <CompareFootnote footnote={request.footnote} />
    </Box>
  );
  const pinned = scale === 1;
  return (
    <>
      <DialogContent dense={dense}>
        <CompareIntro
          subtitle={request.subtitle}
          illustration={request.illustration}
          gap={dense ? 1 : 2}
        />
        <Box {...measureProps} dataTestId="plan-compare">
          {rowCount === 0 ? (
            <Text align="start" color="secondary" dataTestId="plan-compare-empty">
              {copy.planCompare.empty}
            </Text>
          ) : (
            <CompareMatrixView
              tiers={selected}
              sections={sections}
              copy={copy.comparisonTable}
              badges={badges}
              width={knownWidth(width)}
              label={titleOf(request.title, copy.planCompare.title)}
            />
          )}
        </Box>
        <Box position="relative">{ruler}</Box>
        {pinned ? null : <Box mt={2}>{footer}</Box>}
      </DialogContent>
      {pinned ? <DialogActions alignment="left">{footer}</DialogActions> : null}
    </>
  );
}

function PlanCompareLoader({
  request,
  config,
  dense,
  onClose,
}: {
  request: PlanCompareRead;
  config: ResolvedWebConfig;
  dense: boolean;
  onClose: () => void;
}): JSX.Element {
  const planRead = useRead(() =>
    createPlanApi(config.apiBase, config.fetchImpl, config.copy.requestFailed).getPlan(),
  );
  if (planRead.pending) {
    return (
      <DialogContent dense={dense}>
        <LoadingState dataTestId="plan-compare-loading" />
      </DialogContent>
    );
  }
  if (planRead.error !== null || planRead.data === null) {
    return (
      <DialogContent dense={dense}>
        <ErrorState
          title={config.copy.planPage.loadFailedTitle}
          message={planRead.error?.message ?? ''}
          onRetry={planRead.reload}
          retryLabel={config.copy.planCompare.retry}
          dataTestId="plan-compare-error"
        />
      </DialogContent>
    );
  }
  return (
    <PlanCompareBody
      tiers={planRead.data.plan.comparison}
      request={request}
      config={config}
      dense={dense}
      onClose={onClose}
    />
  );
}

/** One identity per request: a new request is a new dialog, not a reused "sent" state. */
function requestKey(request: PlanCompareRead): string {
  return JSON.stringify([
    request.keys ?? null,
    request.rows ?? null,
    request.title ?? null,
    request.subtitle ?? null,
    request.footnote ?? null,
    request.offer ?? null,
    request.plan ?? null,
    request.feature ?? null,
  ]);
}

/** The screen's title, or the pack's when none (or only blanks) was given. */
function titleOf(requested: string | undefined, fallback: string): string {
  return requested !== undefined && requested.trim() !== '' ? requested : fallback;
}

/** Under this window width the dialog is a bottom sheet. */
const PHONE_BELOW_PX = 600;

/**
 * The dialog. Reads the plan payload only while open — the loader unmounts
 * with it, so every opening shows the current answer.
 */
export function PlanCompareDialog({
  open,
  onClose,
  config,
  ...request
}: PlanCompareProps & { config: ResolvedWebConfig }): JSX.Element | null {
  const phone = useCompact(PHONE_BELOW_PX);
  if (!open) return null;
  return (
    <Dialog
      open
      size="sm"
      variant={phone ? 'bottom-sheet' : 'default'}
      title={titleOf(request.title, config.copy.planCompare.title)}
      closeLabel={config.copy.planCompare.closeLabel}
      onClose={onClose}
      dataTestId="plan-compare-modal"
    >
      <PlanCompareLoader
        key={requestKey(request)}
        request={request}
        config={config}
        dense={phone}
        onClose={onClose}
      />
    </Dialog>
  );
}
