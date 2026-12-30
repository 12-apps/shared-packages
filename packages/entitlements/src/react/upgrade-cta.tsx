/**
 * The two pieces every SALE surface ends on — the line naming the plan, and
 * the press that asks for it — shared by the upsell prompt and the per-screen
 * plan comparison, so the `plan:request` gate is written once.
 *
 * PRICING copy stays out: these name the tier and file the lead; what a tier
 * costs is the plan screen's business, where the numbers arrive from the
 * host's billing.
 */
import { useState, type JSX } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';

import { createPlanApi } from './plan-api';
import type { ResolvedWebConfig } from './web-config';

/** What the ask is for: the tier, and the feature that prompted it, if any. */
interface UpgradeTarget {
  /** The tier to request — null renders nothing: there is nothing to sell. */
  requiredPlan: string | null;
  /** Filed beside the ask so a human knows which lock led to it. */
  feature?: string;
}

/** Where one ask stands: not sent, on its way, received, or refused. */
interface UpgradeAsk {
  sent: boolean;
  pending: boolean;
  error: Error | null;
}

export type UpgradeAskState = [ask: UpgradeAsk, setAsk: (next: UpgradeAsk) => void];

/** One ask, not sent yet. A surface that moves its button keeps this above it. */
export function useUpgradeAsk(): UpgradeAskState {
  return useState<UpgradeAsk>({ sent: false, pending: false, error: null });
}

/**
 * The ref of an answer to a press, a refusal with the button to try again: it
 * comes into view as it appears, where the button scrolls with the rows. It goes
 * on a box around the `Alert`, never on the `Alert`: that one enters smaller and
 * lifted, and the scroll would measure it there and stop short of its last line.
 * A device's view has no such call, and nothing there moves the page off the
 * answer: it takes the button's place.
 */
function showAnswer(node: object | null): void {
  if (node !== null && 'scrollIntoView' in node) {
    if (typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'nearest' });
  }
}

/**
 * The ask-for-the-plan action. Mirrors the plan page's gate: the WRITE requires
 * `plan:request` server-side, so a caller without it gets told which plan
 * unlocks the feature and to talk to whoever holds that permission — never a
 * button that answers 403.
 */
export function UpgradeCta({
  target,
  planName,
  config,
  ask: kept,
}: {
  target: UpgradeTarget;
  planName: string | null;
  config: ResolvedWebConfig;
  /** The ask a surface keeps itself; without it the button keeps its own. */
  ask?: UpgradeAskState;
}): JSX.Element | null {
  const own = useUpgradeAsk();
  const [state, setState] = kept ?? own;
  const copy = config.copy.upsell;
  const { requiredPlan, feature } = target;
  if (requiredPlan === null) return null;
  if (!config.canRequestPlanChange) {
    return (
      <Text align="start" size="sm" color="secondary" dataTestId="upsell-ask-admin">
        {copy.askAdmin}
      </Text>
    );
  }
  if (state.sent) {
    // Never the raw plan key, not even here: while the commercial name is
    // still loading, `requestReceived` gets null and drops the clause.
    return (
      <Box ref={showAnswer}>
        <Alert variant="info" data-testid="upsell-request-sent">
          {copy.requestReceived({ planName })}
        </Alert>
      </Box>
    );
  }
  const ask = (): void => {
    setState({ sent: false, pending: true, error: null });
    createPlanApi(config.apiBase, config.fetchImpl, config.copy.requestFailed)
      .requestPlanChange({ requestedPlan: requiredPlan, feature })
      .then(
        () => setState({ sent: true, pending: false, error: null }),
        (error: unknown) =>
          setState({
            sent: false,
            pending: false,
            error: error instanceof Error ? error : new Error(String(error)),
          }),
      );
  };
  return (
    <Box ref={state.error === null ? undefined : showAnswer} gap={1}>
      {state.error === null ? null : (
        <Alert variant="danger" data-testid="upsell-request-error">
          {state.error.message}
        </Alert>
      )}
      <Button size="sm" fullWidth wrapLabel disabled={state.pending} data-testid="upsell-cta" onClick={ask}>
        {copy.requestAction}
      </Button>
    </Box>
  );
}

/**
 * The pitch line — only once the catalog resolves the COMMERCIAL name: the
 * raw plan key must never face a customer, not even as a loading fallback,
 * and a null `requiredPlan` must never leave the pitch dangling around a
 * blank. The name slot is markup, so the sentence ships as prefix + suffix
 * around it, each half carrying its own spacing.
 */
export function PlanPitchLine({
  planName,
  config,
}: {
  planName: string | null;
  config: ResolvedWebConfig;
}): JSX.Element | null {
  if (planName === null) return null;
  const { prefix, suffix } = config.copy.upsell.planPitch;
  return (
    <Text align="start" dataTestId="upsell-plan-name">
      {prefix}
      <Text weight="bold">{planName}</Text>
      {suffix}
    </Text>
  );
}
