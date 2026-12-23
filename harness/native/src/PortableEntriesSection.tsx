import { loadRouteChunk } from '@12-apps/app-shell';
import { ApiError } from '@12-apps/app-shell/api';
import { openPlanCompare, subscribeToUpsell } from '@12-apps/entitlements/react/plan-compare';
import { bindErrorReporter, reportError } from '@12-apps/observability-frontend/report';
import { createRbacLabels } from '@12-apps/rbac/react/labels';
import { Button } from '@12-apps/ui/form/Button';
import { useUiTheme } from '@12-apps/ui/provider';
import { inkFor, paintFill } from '@12-apps/ui/tokens/ink-for';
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
 * of reloading a document. `@12-apps/ui/utils` (FUT-7868) answers the reveal
 * arithmetic and `withDefaults`, and `@12-apps/ui/tokens/layers` lifts a
 * stacked overlay above the theme's modal layer. `@12-apps/ui/tokens/ink-for`
 * (FUT-8225) answers a readable ink and a fill with its ink. The android export bundling them
 * is the proof that none reaches a web-only module; the spec reads what they
 * answered on the react-native-web render.
 */
const labels = createRbacLabels({ roles: { OPERATOR: 'Operator' } });

export function PortableEntriesSection(): React.JSX.Element {
  const [reported, setReported] = React.useState('none');
  const [opened, setOpened] = React.useState('none');
  const [chunk, setChunk] = React.useState('none');
  const theme = useUiTheme();
  const filled = withDefaults({ gap: undefined as number | undefined }, { gap: REVEAL_GAP });

  React.useEffect(() => {
    void loadRouteChunk(() => Promise.resolve('loaded')).then(setChunk);
  }, []);

  React.useEffect(() => {
    bindErrorReporter((error, detail) => {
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
      <Button testID="entries-report" onPress={() => reportError(new ApiError(503, null), { operation: 'GET reports' })}>
        Report
      </Button>
      <Text testID="entries-reported">{reported}</Text>
      <Button testID="entries-compare" onPress={() => openPlanCompare({ feature: 'reports.export', keys: ['reports.export'] })}>
        Compare
      </Button>
      <Text testID="entries-opened">{opened}</Text>
      <Text testID="entries-chunk">{chunk}</Text>
      <Text testID="entries-reveal">{`${String(revealDelta({ top: 550, bottom: 700 }, { top: 0, bottom: 600 }))} ${String(filled.gap)} ${typeof exportRows}`}</Text>
      <Text testID="entries-layer">{String(stackedOverlayZIndex(theme) - theme.zIndex.modal)}</Text>
      <Text testID="entries-ink">{`${inkFor(theme, { ink: '#999999', on: ['#ffffff'] })} ${paintFill(theme, { fill: '#ffd400' }).ink}`}</Text>
    </Section>
  );
}
