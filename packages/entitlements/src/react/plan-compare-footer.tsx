/**
 * The comparison's footer: the one ask (`'cheapest'`), or one action per plan on
 * sale (`'each'`, `plan-compare-each.tsx`), always ending where there is
 * nothing else to offer on the all-plans link.
 */
import type { JSX } from 'react';

import { Box } from '@12-apps/ui/layout/Box';
import { Link } from '@12-apps/ui/navigation/Link';
import { Text } from '@12-apps/ui/typography/Text';

import { EachPlanActions } from './plan-compare-each';
import type { CompareOffer, CompareOffers } from './plan-compare-layout';
import { PlanPitchLine, UpgradeCta, type UpgradeAskState } from './upgrade-cta';
import type { ResolvedWebConfig } from './web-config';

/** A 16 px line of text is not a target. */
const LINK_HIT_PX = 40;

/** The all-plans link, on the host's router when the app binds one (`NavigationProvider`). */
function AllPlansLink({
  config,
  onClose,
}: {
  config: ResolvedWebConfig;
  onClose: () => void;
}): JSX.Element | null {
  if (config.plansPath === null) return null;
  return (
    <Box
      direction="row"
      align="center"
      minHeight={LINK_HIT_PX}
      dataTestId="plan-compare-all-plans-target"
    >
      <Text size="sm">
        <Link
          to={config.plansPath}
          onClick={onClose}
          minTapHeight={LINK_HIT_PX}
          data-testid="plan-compare-all-plans"
        >
          {config.copy.upsell.allPlansLink}
        </Link>
      </Text>
    </Box>
  );
}

/** The one ask: for the offered tier, then the all-plans link. */
function SingleAskFooter({
  offer,
  feature,
  ask,
  config,
  onClose,
}: {
  offer: CompareOffer;
  feature: string | undefined;
  ask: UpgradeAskState;
  config: ResolvedWebConfig;
  onClose: () => void;
}): JSX.Element {
  const offered = offer.tier;
  const requiredPlan = offered?.key ?? null;
  const target = feature === undefined ? { requiredPlan } : { requiredPlan, feature };
  return (
    <Box gap={1} width="100%" dataTestId="plan-compare-footer">
      {offer.covered ? (
        <Text align="start" dataTestId="plan-compare-already-included">
          {config.copy.planCompare.alreadyIncluded}
        </Text>
      ) : null}
      <PlanPitchLine planName={offered?.name ?? null} config={config} />
      <UpgradeCta target={target} planName={offered?.name ?? null} config={config} ask={ask} />
      <AllPlansLink config={config} onClose={onClose} />
    </Box>
  );
}

export function CompareFooter({
  offer,
  each,
  feature,
  ask,
  config,
  onClose,
}: {
  offer: CompareOffer;
  each: CompareOffers | null;
  feature: string | undefined;
  /** Kept by the dialog: the footer moves when the reader's text grows. */
  ask: UpgradeAskState;
  config: ResolvedWebConfig;
  onClose: () => void;
}): JSX.Element {
  if (each !== null && config.plansPath !== null && each.tiers.length > 0) {
    return (
      <EachPlanActions
        offers={each}
        plansPath={config.plansPath}
        config={config}
        onClose={onClose}
      />
    );
  }
  return (
    <SingleAskFooter offer={offer} feature={feature} ask={ask} config={config} onClose={onClose} />
  );
}
