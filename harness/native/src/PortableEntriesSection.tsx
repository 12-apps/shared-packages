import { loadRouteChunk } from '@12-apps/app-shell';
import { ApiError } from '@12-apps/app-shell/api';
import { openPlanCompare, subscribeToUpsell } from '@12-apps/entitlements/react/plan-compare';
import { reportWarning, setObservabilityContext } from '@12-apps/observability-frontend';
import { bindErrorReporter, reportError } from '@12-apps/observability-frontend/report';
import {
  basketSignature,
  HOSTED_ORDER_STORAGE_KEY,
  hostedCheckoutReturnPending,
  hostedOrderStorage,
  setHostedReturnUrl,
} from '@12-apps/payments-frontend/hosted-return';
import { EN_US_PAYMENT_LIST_COPY } from '@12-apps/payments-frontend/locales';
import { createRbacLabels } from '@12-apps/rbac/react/labels';
import { createWebTenantNetwork } from '@12-apps/tenant/network/react';
import { Button } from '@12-apps/ui/form/Button';
import { useUiTheme } from '@12-apps/ui/provider';
import { solveBrandPalette } from '@12-apps/ui/tokens/brand-palette';
import { getContrastRatio, resolveContrast } from '@12-apps/ui/tokens/color';
import { stackedOverlayZIndex } from '@12-apps/ui/tokens/layers';
import { Text } from '@12-apps/ui/typography/Text';
import { exportRows, REVEAL_GAP, revealDelta, withDefaults } from '@12-apps/ui/utils';
import * as React from 'react';

import { Section } from './Section';

/**
 * The portable non-UI entries a screen's helpers import (FUT-6996), resolved by
 * Metro through their `react-native` condition from the PUBLISHED tarballs:
 * the API error of `@12-apps/app-shell/api`, the label composer of
 * `@12-apps/rbac/react/labels`, the host-bound `reportError` of
 * `@12-apps/observability-frontend/report` and the channel-bound opener of
 * `@12-apps/entitlements/react/plan-compare`, and `loadRouteChunk` from the
 * `@12-apps/app-shell` root, whose native build settles with the loader instead
 * of reloading a document. The `@12-apps/observability-frontend` root (FUT-7231)
 * hands a warning to the same bound reporter, tagged and with its personal data
 * redacted. `@12-apps/ui/utils` (FUT-7868) answers the reveal
 * arithmetic and `withDefaults`, `@12-apps/ui/tokens/layers` lifts a
 * stacked overlay above the theme's modal layer, `@12-apps/ui/tokens/brand-palette`
 * solves a palette and paints the brand as typed (FUT-9367), and `@12-apps/ui/tokens/color`
 * (FUT-8227) measures black on white and answers the contrast a theme asks of
 * its text when it states none. `@12-apps/payments-frontend`
 * (FUT-7155) answers its copy packs from `./locales` and, from
 * `./hosted-return`, whether a buyer is coming back from a provider's page:
 * `false` until the button hands in the deep link a provider sends the buyer
 * back on, and the host reads the parked order from `hostedOrderStorage`. The
 * android export bundling them is the proof that none reaches a web-only
 * module; the spec reads what they answered on the react-native-web render.
 */
const labels = createRbacLabels({ roles: { OPERATOR: 'Operator' } });
const basket = { signature: basketSignature([]), ready: true };

export function PortableEntriesSection(): React.JSX.Element {
  const [reported, setReported] = React.useState('none');
  const [warned, setWarned] = React.useState('none');
  const [opened, setOpened] = React.useState('none');
  const [chunk, setChunk] = React.useState('none');
  const [returning, setReturning] = React.useState(() => hostedCheckoutReturnPending('shop', basket));
  const theme = useUiTheme();
  const filled = withDefaults({ gap: undefined as number | undefined }, { gap: REVEAL_GAP });

  React.useEffect(() => {
    void loadRouteChunk(() => Promise.resolve('loaded')).then(setChunk);
  }, []);

  React.useEffect(() => {
    setObservabilityContext({ tenant: 'harness' });
    bindErrorReporter((error, detail) => {
      if (detail?.level === 'warning') {
        setWarned(`${String(error)} ${JSON.stringify(detail)}`);
        return;
      }
      const status = error instanceof ApiError ? error.status : 'unknown';
      setReported(`${String(status)} ${String(detail?.operation ?? '')}`.trim());
    });
    const unsubscribe = subscribeToUpsell((prompt) => setOpened(`${prompt.feature}: ${prompt.compareKeys?.join(',') ?? ''}`));
    return () => {
      bindErrorReporter(null);
      unsubscribe();
    };
  }, []);

  return (
    <Section title="Portable entries" testID="section-portable-entries">
      <Text testID="entries-role-label">{labels.roleLabel('OPERATOR')}</Text>
      <Text testID="entries-role-fallback">{labels.roleLabel('CUSTOM')}</Text>
      <Text testID="entries-tenant-network">{typeof createWebTenantNetwork}</Text>
      <Button testID="entries-report" onPress={() => reportError(new ApiError(503, null), { operation: 'GET reports' })}>
        Report
      </Button>
      <Text testID="entries-reported">{reported}</Text>
      <Button testID="entries-warn" onPress={() => reportWarning('not saved', { order: 'o1', email: 'ana@example.com' })}>
        Warn
      </Button>
      <Text testID="entries-warned">{warned}</Text>
      <Button testID="entries-compare" onPress={() => openPlanCompare({ feature: 'reports.export', keys: ['reports.export'] })}>
        Compare
      </Button>
      <Text testID="entries-opened">{opened}</Text>
      <Text testID="entries-chunk">{chunk}</Text>
      <Text testID="entries-reveal">{`${String(revealDelta({ top: 550, bottom: 700 }, { top: 0, bottom: 600 }))} ${String(filled.gap)} ${typeof exportRows}`}</Text>
      <Text testID="entries-payments-copy">{EN_US_PAYMENT_LIST_COPY.payer('Ana', 'CNPJ')}</Text>
      <Text testID="entries-payments-return">{`${HOSTED_ORDER_STORAGE_KEY} ${String(returning)}`}</Text>
      <Button
        testID="entries-payments-open-link"
        onPress={() => {
          setHostedReturnUrl('harness://checkout?order_nsu=o1');
          setReturning(hostedCheckoutReturnPending('shop', basket));
        }}
      >
        Open the return link
      </Button>
      <Text testID="entries-payments-parked">{hostedOrderStorage.getItem(HOSTED_ORDER_STORAGE_KEY) ?? 'nothing parked'}</Text>
      <Text testID="entries-layer">{String(stackedOverlayZIndex(theme) - theme.zIndex.modal)}</Text>
      <Text testID="entries-brand-palette">{solveBrandPalette({ primary: '#1b263b', mode: 'light' }).primary.main}</Text>
      <Text testID="entries-contrast">{`${String(getContrastRatio('#000000', '#ffffff'))} ${String(resolveContrast().text)}`}</Text>
    </Section>
  );
}
