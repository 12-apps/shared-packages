/**
 * `createWebEntitlements(config)` — the frontend half of the surface, as one
 * factory over config.
 *
 * What the host keeps is exactly what it knows and the package cannot: where
 * the API half is mounted (`apiBase`), whether THIS caller holds
 * `plan:request` (a resolved RBAC answer), where each tenant switch lives in
 * the host's own routes, which link primitive its router uses, and every
 * sentence the screens render (`copy` — required, like the server half's
 * `messages`). Everything else — the plan screen, the pricing cards, the
 * page lock, the upgrade prompt, the wire parsing — is the package's.
 *
 * Money boundary: the surface RENDERS pricing the API half already formatted
 * from host billing data. It never computes a price and never mounts a
 * checkout — the one write it can perform files a lead for a human.
 */
import type { ComponentType, JSX } from 'react';

import { BoxLink } from '@12-apps/ui/layout/BoxLink';

import type { EntitlementsWebCopy, ResolvedEntitlementsWebCopy } from './copy';
import { EN_US_ENTITLEMENTS_WEB_COPY } from './en-US';
import type { EntitlementsLinkProps, ResolvedWebConfig, WebEntitlementsConfig } from './web-config';
import { linkTarget } from './link-target';
import { PlanCompareDialog, type PlanCompareProps } from './plan-compare-dialog';
import { PlanFeaturesScreen, PlanScreen, PlanSummary, PlansScreen } from './plan-page';
import { UpsellPromptHost } from './upsell-host';
import { UpgradeButton, type UpgradeButtonProps } from './upgrade-button';
import { createWithEntitlement, type EntitlementGate } from './with-entitlement';

type AnchorProps = Omit<EntitlementsLinkProps, 'to'> &
  ReturnType<typeof linkTarget> & { underline: 'always' };

/** Typed by the host contract, a browser's anchor: a device gives `onClick` its own press event. */
const Anchor = BoxLink as ComponentType<AnchorProps>;

/**
 * The default link: an underlined anchor that keeps every prop it is given. A
 * browser loads the address; a device goes there through the host's router.
 */
function PlainAnchor({ to, children, ...rest }: EntitlementsLinkProps): JSX.Element {
  return (
    <Anchor underline="always" {...linkTarget(to)} {...rest}>
      {children}
    </Anchor>
  );
}

export interface WebEntitlements {
  /**
   * The whole plan surface on ONE screen: pricing cards, the full matrix and
   * the tenant's live status. Kept for hosts that route it that way; a host
   * with the room to split it wants the three below instead, which is what
   * `plansPage` + `featuresPage` + `planSummary` are for.
   */
  page: ComponentType;
  /** The CATALOG alone — cards, matrix and the ask flow. Route it at /plans. */
  plansPage: ComponentType;
  /** The AUDIT alone — what is on for this tenant, and why it is off. */
  featuresPage: ComponentType;
  /**
   * The surface as it belongs on an ACCOUNT page: the current plan in one
   * line, and links into the two above. Reads the same payload, so the
   * features link carries how many rows the audit would show.
   */
  planSummary: ComponentType;
  /** Mount ONCE in the layout: the upgrade prompt every trigger lands on. */
  UpsellHost: ComponentType;
  /**
   * A screen's own rows side by side across the tiers on sale, the tenant's
   * tier marked, ending on the upgrade ask (FUT-5062). Controlled; to open it
   * from anywhere without rendering it, call `openPlanCompare` and let
   * {@link UpsellHost} render it.
   */
  PlanCompare: ComponentType<PlanCompareProps>;
  /**
   * The way out of a refused request, for a host to render beside the refusal
   * it shows: opens {@link UpsellHost} for a plan denial, renders nothing for
   * anything else. Labelled from this surface's copy.
   */
  UpgradeButton: ComponentType<UpgradeButtonProps>;
  /** The page gate. Wrap a routed page's export; pairs with a server guard. */
  withEntitlement: EntitlementGate;
}

/**
 * Check the host's wiring, or throw naming the field.
 *
 * Three fields, and every one used to be silently defaulted. `apiBase` has no
 * defensible default at all: an empty one makes every request go to `/plan` at
 * the app's own origin, which is a 404 rendered as "could not load your plan" —
 * a wiring mistake wearing a network error's clothes. `canRequestPlanChange`
 * and `copy` are required on the type; this is the runtime half, for a host
 * on plain JS.
 */
function assertWebConfig(config: WebEntitlementsConfig): void {
  if (typeof config.apiBase !== 'string' || config.apiBase.trim() === '') {
    throw new Error(
      'createWebEntitlements: `apiBase` is empty. Pass the mount the API half answers ' +
        'at — the same base the host handed entitlementsRouter.',
    );
  }
  if (typeof config.canRequestPlanChange !== 'boolean') {
    throw new Error(
      'createWebEntitlements: `canRequestPlanChange` is required. Pass the resolved ' +
        'answer for whether this caller holds `plan:request`; there is no safe guess.',
    );
  }
  if (config.copy === undefined || config.copy === null) {
    throw new Error(
      'createWebEntitlements: `copy` is required. Every sentence these screens render ' +
        "is the host's — pass PT_BR_ENTITLEMENTS_WEB_COPY for the original copy, or " +
        'your own.',
    );
  }
}

/**
 * Fill the copy blocks a host may omit. `planCompare` arrived after hosts had
 * written their own copy objects; the package resolves no active locale (the
 * host chooses a pack by hand), so the fallback is the en-US pack's block.
 */
function resolveCopy(copy: EntitlementsWebCopy): ResolvedEntitlementsWebCopy {
  return {
    ...copy,
    planCompare: {
      ...EN_US_ENTITLEMENTS_WEB_COPY.planCompare,
      ...copy.planCompare,
      // An explicit `undefined` must not erase the fallback the spread laid down.
      learnPlan: copy.planCompare?.learnPlan ?? EN_US_ENTITLEMENTS_WEB_COPY.planCompare.learnPlan,
    },
  };
}

export function createWebEntitlements(config: WebEntitlementsConfig): WebEntitlements {
  assertWebConfig(config);
  const resolved: ResolvedWebConfig = {
    apiBase: config.apiBase,
    fetchImpl: config.fetchImpl ?? ((...args) => fetch(...args)),
    canRequestPlanChange: config.canRequestPlanChange,
    copy: resolveCopy(config.copy),
    switchLocation: config.switchLocation ?? (() => null),
    plansPath: config.plansPath ?? null,
    featuresPath: config.featuresPath ?? null,
    LinkComponent: config.LinkComponent ?? PlainAnchor,
  };

  function Page(): JSX.Element {
    return <PlanScreen config={resolved} />;
  }
  Page.displayName = 'EntitlementsPlanPage';

  function Plans(): JSX.Element {
    return <PlansScreen config={resolved} />;
  }
  Plans.displayName = 'EntitlementsPlansPage';

  function Features(): JSX.Element {
    return <PlanFeaturesScreen config={resolved} />;
  }
  Features.displayName = 'EntitlementsPlanFeaturesPage';

  function Summary(): JSX.Element {
    return <PlanSummary config={resolved} />;
  }
  Summary.displayName = 'EntitlementsPlanSummary';

  function Host(): JSX.Element | null {
    return <UpsellPromptHost config={resolved} />;
  }
  Host.displayName = 'EntitlementsUpsellHost';

  function Compare(props: PlanCompareProps): JSX.Element | null {
    return <PlanCompareDialog {...props} config={resolved} />;
  }
  Compare.displayName = 'EntitlementsPlanCompare';

  function Upgrade(props: UpgradeButtonProps): JSX.Element | null {
    return <UpgradeButton {...props} label={resolved.copy.upsell.upgradeAction} />;
  }
  Upgrade.displayName = 'EntitlementsUpgradeButton';

  return {
    page: Page,
    plansPage: Plans,
    featuresPage: Features,
    planSummary: Summary,
    UpsellHost: Host,
    PlanCompare: Compare,
    UpgradeButton: Upgrade,
    withEntitlement: createWithEntitlement(config.copy.pageLock),
  };
}
