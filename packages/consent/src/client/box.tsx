import { useContext, type ComponentType, type JSX, type ReactNode } from "react";

import { Checkbox } from "@12-apps/ui/form/Checkbox";
import { Box } from "@12-apps/ui/layout/Box";
import { Text } from "@12-apps/ui/typography/Text";
import { QueryClientContext } from "@tanstack/react-query";

import type { ConsentTransport } from "./transport";
import { useConsentAsk, type StoreAsk } from "./use-consent-ask";

/**
 * `@12-apps/consent/box`: the consent box, and its checkout and sign-up
 * variants. A subpath of its own, so a host loads it after the page it sits in.
 */

export type { ConsentTransport } from "./transport";
export type { StoreAsk } from "./use-consent-ask";

export interface ConsentBoxCopy {
  /** The sentence beside the box, naming the store. The host keeps its wording id. */
  ask: (storeName: string) => string;
  /** The line under it. */
  askNote: string;
}

/** The host's shell around the box: its row's spacing, set as its other checkboxes are. No rule lives in it. */
export type ConsentRowSlot = ComponentType<{ testId: string; children: ReactNode }>;

interface BoxLook {
  copy: ConsentBoxCopy;
  Row: ConsentRowSlot;
}

interface Tick {
  ticked: boolean;
  onChange: (ticked: boolean) => void;
}

/**
 * Controlled by the form it sits in, which starts it UNTICKED and sends its
 * state with that form's own request (the order, the sign-up press): unticked
 * means nothing (never a revoke), and no tick outlives its form.
 */
export function MarketingConsentBox({ storeName, ticked, onChange, testId, copy, Row }: Tick & BoxLook & {
  storeName: string;
  testId: string;
}): JSX.Element {
  return (
    <Row testId={testId}>
      <Checkbox label={copy.ask(storeName)} checked={ticked} onChange={(_, next) => onChange(next)} data-testid={`${testId}-checkbox`} />
      <Box pl={4}>
        <Text variant="caption" color="secondary" data-testid={`${testId}-note`}>{copy.askNote}</Text>
      </Box>
    </Row>
  );
}

interface StoreBoxProps extends Tick, BoxLook {
  tenantSlug: string;
  transport: ConsentTransport;
  /** A hook, the same one for the component's whole life: read only where the box may be drawn. */
  useStoreAsk: (tenantSlug: string) => StoreAsk;
}

function StoreOrderConsent({ tenantSlug, transport, useStoreAsk, ...box }: StoreBoxProps): JSX.Element | null {
  const store = useStoreAsk(tenantSlug);
  const ask = useConsentAsk(transport, tenantSlug, store);
  if (!ask || store.name === undefined) return null;
  return (
    <Box mb={2}>
      <MarketingConsentBox {...box} storeName={store.name} testId="checkout-marketing-consent" />
    </Box>
  );
}

/**
 * The checkout's box: drawn only where the store asks and this buyer has not
 * consented there yet. The checkout holds the tick and sends it in THIS order's
 * body (`withMarketingConsent`); a new checkout starts unticked. A mount with
 * no query client (a bare flow in a test) draws nothing.
 */
export function OrderMarketingConsent(props: StoreBoxProps): JSX.Element | null {
  const client = useContext(QueryClientContext);
  if (!client) return null;
  return <StoreOrderConsent {...props} />;
}

type SignupBoxProps = StoreBoxProps & {
  /** The store the sign-up's own frame already looked up; none on a page that names no store. */
  storeName: string | undefined;
};

function StoreSignupConsent({ tenantSlug, transport, useStoreAsk, storeName, ...box }: StoreBoxProps & { storeName: string }): JSX.Element | null {
  const ask = useConsentAsk(transport, tenantSlug, useStoreAsk(tenantSlug));
  if (!ask) return null;
  return <MarketingConsentBox {...box} storeName={storeName} testId="signup-marketing-consent" />;
}

/**
 * The sign-up's box, for the store this sign-up returns to, only where it asks,
 * ABOVE the ways in: the tick counts only when made before the press. The page
 * holds its state and sends it with the press (`sendSignupTick`); a sign-up
 * that names no store draws nothing and reads nothing.
 */
export function SignupConsent({ storeName, ...props }: SignupBoxProps): JSX.Element | null {
  if (props.tenantSlug === "" || !storeName) return null;
  return <StoreSignupConsent {...props} storeName={storeName} />;
}
