import { useRef, useState, type JSX, type ReactNode, type RefObject } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Button } from '@12-apps/ui/form/Button';
import { Select } from '@12-apps/ui/form/Select';
import { Box } from '@12-apps/ui/layout/Box';

import type { MarketplaceFactsWire } from './order-types';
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
    <Alert severity="error" dataTestId={config.order.testIds.notice}>
      <Box direction="column" align="start" gap={1}>
        <Box component="span">{copy.notConfirmed(facts.name)}</Box>
        <OpenInMarketplace config={config} facts={facts} />
      </Box>
    </Alert>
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
    <Button
      component="a"
      size="md"
      variant="solid"
      color="primary"
      href={facts.appUrl}
      target="_blank"
      rel="noopener noreferrer"
      dataTestId={config.order.testIds.open}
      minTapHeight={40}
      sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
    >
      {copy.openIn(facts.name)}
    </Button>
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

/**
 * The open reason menu. A marketplace's own list carries its own words, so a
 * reason can be longer than the field: each option wraps whole, inside the
 * field's width and the screen, so the person reads every word of what is sent
 * to the marketplace. The closed field keeps its ellipsis.
 */
function useReasonMenu(): { ref: RefObject<HTMLDivElement | null>; onOpen: () => void; MenuProps: object } {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  const cap = width === null ? 'calc(100vw - 32px)' : `min(${width}px, calc(100vw - 32px))`;
  return {
    ref,
    onOpen: () => setWidth(ref.current?.getBoundingClientRect().width ?? null),
    MenuProps: { slotProps: { paper: { sx: { maxWidth: cap, '& .MuiMenuItem-root': { whiteSpace: 'normal', overflowWrap: 'anywhere' } } } } },
  };
}

export interface MarketplaceReasonSelectProps {
  facts: MarketplaceFactsWire;
  value: string | null;
  onChange: (code: string) => void;
}

/**
 * The cancel dialog's marketplace reasons, beside the store's own reason and
 * never in its place. The dialog's sentence says the cancellation is asked of
 * the marketplace.
 */
export function BoundReasonSelect({ config, facts, value, onChange }: Bound & MarketplaceReasonSelectProps): JSX.Element {
  const copy = config.useCopy().order;
  const menu = useReasonMenu();
  return (
    <Box ref={menu.ref}>
      <Select
        label={copy.reason(facts.name)}
        fullWidth
        size="sm"
        value={value ?? ''}
        onChange={(event) => onChange(String(event.target.value))}
        options={facts.reasons.map((reason) => ({ value: reason.code, label: reason.label }))}
        data-testid={config.order.testIds.reason}
        // A long reason ends in an ellipsis before the arrow, never cut under it (320px).
        sx={{ '& .MuiSelect-select': { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }}
        onOpen={menu.onOpen}
        MenuProps={menu.MenuProps}
        required
      />
    </Box>
  );
}
