/**
 * The comparison's footer when a screen asks for EVERY plan on sale
 * (`offer: 'each'`): one "Conhecer o <plano>" per upgrade tier, each opening
 * the plans page at that tier.
 *
 * ## One row, or one whole row each
 *
 * `ChoiceRow` decides it by measuring, not by a breakpoint: the label is a
 * font and a plan name the host chose. The actions sit side by side in equal
 * columns only while every label fits one line there; otherwise each takes the
 * whole row, one under the next (ADR 0184: never one of two on the line and
 * the other below). A label wider than even a whole row wraps inside its
 * button.
 *
 * ## Which one is solid
 *
 * One primary per row: the tier the host flags `recommended`, else the most
 * expensive offered (the last, in the payload's cheapest-first order). The
 * others are outlined.
 *
 * ## Where it goes
 *
 * `plansPath` with the tier's key as `?plan=<key>`. The host's plans screen is
 * the host's to route; this package's own plans page does not read `plan`
 * today, so the link lands on the plans page. It is a link, not a plan
 * request: "Conhecer" is looking, and the plan page owns asking.
 */
import type { JSX } from 'react';

import { ChoiceRow } from '@12-apps/ui/layout/ChoiceRow';
import { Link } from '@12-apps/ui/navigation/Link';

import type { ComparisonTier } from '../plan-wire';
import type { CompareOffers } from './plan-compare-layout';
import type { ResolvedWebConfig } from './web-config';

/** The plans page at one tier. Keeps a query the host's path already has. */
export function planPathAt(plansPath: string, tierKey: string): string {
  const separator = plansPath.includes('?') ? '&' : '?';
  return `${plansPath}${separator}plan=${encodeURIComponent(tierKey)}`;
}

/** The tier whose action is solid. */
function primaryTier(tiers: ComparisonTier[]): ComparisonTier | undefined {
  return tiers.find((tier) => tier.recommended) ?? tiers[tiers.length - 1];
}

/**
 * The per-plan actions. `plansPath` is passed in (already known non-null by
 * the caller) so this never links a page the host did not route. Nothing
 * offered (the tenant's tier covers every row, no row was compared, or no plan
 * is on sale) renders nothing here: the caller's own footer says so.
 */
export function EachPlanActions({
  offers,
  plansPath,
  config,
  onClose,
}: {
  offers: CompareOffers;
  plansPath: string;
  config: ResolvedWebConfig;
  onClose: () => void;
}): JSX.Element | null {
  const { tiers } = offers;
  if (tiers.length === 0) return null;
  const primary = primaryTier(tiers);
  const learn = config.copy.planCompare.learnPlan;
  return (
    <ChoiceRow oneLineWhenAllFit dataTestId="plan-compare-each">
      {tiers.map((tier) => {
        const label = learn?.({ planName: tier.name }) ?? tier.name;
        return (
          <Link
            key={tier.key}
            appearance="button"
            to={planPathAt(plansPath, tier.key)}
            onClick={onClose}
            variant={tier === primary ? 'solid' : 'outline'}
            size="sm"
            aria-label={label}
            data-testid={`plan-compare-learn-${tier.key}`}
          >
            {label}
          </Link>
        );
      })}
    </ChoiceRow>
  );
}
