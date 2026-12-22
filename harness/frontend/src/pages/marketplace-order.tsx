import { useMemo, useState, type JSX } from 'react';

import type { MarketplaceFactsWire } from '@12-apps/marketplace/react';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { ThemeProvider, createTheme } from '@12-apps/ui/mui/styles';
import { Text } from '@12-apps/ui/typography/Text';

import { web } from './marketplace-connections';

/**
 * FUT-7747's order block through the PUBLISHED `@12-apps/marketplace`, off the
 * adoption the connections page makes. Each part is drawn once, on the facts
 * that reach it: an acceptance the marketplace never took, a cancel it
 * refused, the reasons for the cancel dialog, and the fact rows with a long
 * note and a hand-over code that must not show. `?mode=dark` wraps the page in the dark
 * palette.
 */

const ORDER: MarketplaceFactsWire = {
  provider: 'NINETY_NINE_FOOD',
  name: '99Food',
  status: 'ACCEPTED',
  cancellation: null,
  cancellationReasonCode: null,
  confirmFailed: false,
  code: '7020',
  appUrl: 'https://marketplace.test/pedidos',
  reasons: [
    { code: '501', label: 'Problemas de sistema na loja, que impedem o preparo do pedido no horário prometido', itemUnavailable: false },
    { code: '503', label: 'Item indisponível', itemUnavailable: true },
  ],
  suggestedReason: '501',
  note: 'Sem cebola no lanche.\nTocar o interfone 42, o portão da rua fica fechado depois das 20h.',
  needCutlery: false,
  locator: '87654321'.repeat(9),
  pickupCode: '4417',
  // Not a field of the facts: what a host that passes the engine's code by mistake sends.
  ...{ handoverCode: { code: '9031', display: false } },
};

function Order(): JSX.Element {
  const { Notice, Facts, ReasonSelect, stepAction, cancelLabel, facts } = web.order;
  const [reason, setReason] = useState(ORDER.suggestedReason);
  const paid = facts({
    method: 'MARKETPLACE',
    marketplace: ORDER,
    marketplacePayment: { methods: [{ method: 'CREDIT', cardBrand: 'VISA' }] },
  }).marketplacePaidLabel;
  return (
    <Box gap={2} p={2} maxWidth={640} dataTestId="marketplace-order-page">
      <Notice facts={{ ...ORDER, confirmFailed: true }} />
      <Text size="sm" dataTestId="marketplace-harness-paid">{paid}</Text>
      <Facts facts={ORDER} />
      <Box dataTestId="marketplace-harness-step">
        <Text size="sm">{cancelLabel({ state: 'FAILED', name: ORDER.name })}</Text>
        {stepAction({ ...ORDER, cancellation: 'FAILED' }, 'cancelOnMarketplace', <Button variant="outline">{ONLY_HERE}</Button>)}
      </Box>
      <ReasonSelect facts={ORDER} value={reason} onChange={setReason} />
      <Text size="sm" dataTestId="marketplace-harness-reason">{`reason: ${reason}`}</Text>
    </Box>
  );
}

/** The host's own button, beside the package's. */
const ONLY_HERE = 'Cancelar só aqui';

export function MarketplaceOrderPage(): JSX.Element {
  const dark = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('mode') === 'dark';
  const theme = useMemo(() => (dark ? createTheme({ palette: { mode: 'dark' } }) : null), [dark]);
  return theme ? (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Order />
    </ThemeProvider>
  ) : (
    <Order />
  );
}
