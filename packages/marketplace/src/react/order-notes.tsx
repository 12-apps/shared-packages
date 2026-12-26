import type { JSX, ReactNode } from 'react';

import { Box } from '@12-apps/ui/layout/Box';

import type { MarketplaceFactsWire } from './order-types';
import { FailureAlert, OpenAddress, ReasonField } from './platform';
import type { MarketplaceWebConfig } from './web-config';

interface Bound {
  config: MarketplaceWebConfig;
}

/**
 * The marketplace never took the store's acceptance: an error alert that says
 * so, with its one way out, opening the marketplace, in a new tab, UNDER the
 * sentence and on one line. The store's own cancel is not drawn here: while it
 * waits and after it failed, the order's next step IS that state and carries
 * the button ({@link BoundStepAction}), so one act has one place.
 */
export function BoundOrderNotice({ config, facts }: Bound & { facts: MarketplaceFactsWire | null | undefined }): JSX.Element | null {
  const copy = config.useCopy().order;
  if (!facts?.confirmFailed || facts.cancellation !== null) return null;
  return (
    <FailureAlert
      testId={config.order.testIds.notice}
      message={copy.notConfirmed(facts.name)}
      action={<OpenInMarketplace config={config} facts={facts} />}
    />
  );
}

/**
 * Opens the marketplace: the screen's primary colour (one colour for "act";
 * the failure is the alert's or the step's own tone), at least 40px tall on a
 * phone, its label on one line. Nothing for facts with no address.
 */
function OpenInMarketplace({ config, facts }: Bound & { facts: MarketplaceFactsWire }): JSX.Element | null {
  const copy = config.useCopy().order;
  if (!facts.appUrl) return null;
  return (
    <OpenAddress address={facts.appUrl} label={copy.openIn(facts.name)} testId={config.order.testIds.open} onFailed={config.reportError} />
  );
}

/**
 * The next step's ways out when the store's cancel did not go through on the
 * marketplace: opening the marketplace, the primary, and, on an order still
 * open here (`cancelOnMarketplace`), the host's `cancelHere`, the secondary.
 */
export function boundStepAction(
  config: MarketplaceWebConfig,
  facts: MarketplaceFactsWire | null | undefined,
  kind: string,
  cancelHere?: ReactNode,
): JSX.Element | undefined {
  if (!facts || facts.cancellation !== 'FAILED') return undefined;
  if (kind !== 'canceled' && kind !== 'cancelOnMarketplace') return undefined;
  return (
    <Box direction="row" wrap gap={1}>
      <OpenInMarketplace config={config} facts={facts} />
      {kind === 'cancelOnMarketplace' ? cancelHere : null}
    </Box>
  );
}

export interface MarketplaceReasonSelectProps {
  facts: MarketplaceFactsWire;
  value: string | null;
  onChange: (code: string) => void;
}

/**
 * The cancel dialog's marketplace reasons, beside the store's own reason and
 * never in its place. The dialog's sentence says the cancellation is asked of
 * the marketplace. The words are the marketplace's own, so a reason can be
 * longer than the field: each wraps whole in the open list.
 */
export function BoundReasonSelect({ config, facts, value, onChange }: Bound & MarketplaceReasonSelectProps): JSX.Element {
  const copy = config.useCopy().order;
  return (
    <ReasonField
      label={copy.reason(facts.name)}
      value={value ?? ''}
      onChange={onChange}
      options={facts.reasons.map((reason) => ({ value: reason.code, label: reason.label }))}
      testId={config.order.testIds.reason}
    />
  );
}
