import { entitlementsWebManifest } from '@12-apps/entitlements/manifest/web';
import {
  EN_US_ENTITLEMENTS_WEB_COPY,
  EntitlementsProvider,
  openPlanCompare,
  raiseUpsell,
  type ComparisonLine,
  type ComparisonTier,
  type OpenPlanRequest,
  type TenantPlanPayload,
} from '@12-apps/entitlements/react';
import { Button } from '@12-apps/ui/form/Button';
import { Stack } from '@12-apps/ui/layout/Stack';
import { NavigationProvider, type NavigationBinding } from '@12-apps/ui/navigation/Link';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

/**
 * The plan surface of `@12-apps/entitlements` as Metro resolves it from the
 * PUBLISHED tarball: `./react` and `./manifest/web` through their
 * `react-native` condition. The android export bundling them proves that no
 * MUI, emotion or react-dom comes along. The host is a lighthouse app: its
 * router, its plans, a server that takes the ask, and one that refuses it
 * under `&state=refused`.
 */
const line = (key: string, label: string, included: boolean, detail: string | null = null): ComparisonLine => ({ key, label, included, detail });

function tier(index: number, key: string, name: string, over: Partial<ComparisonTier> = {}): ComparisonTier {
  return {
    key,
    name,
    priceCents: index * 4900,
    price: `$${String(index * 49)}.00`,
    priceNote: index === 0 ? null : '/month',
    pitch: 'For keepers who watch more than one lamp',
    headline: index === 0 ? 'up to 5' : 'unlimited',
    headlineUnit: 'lamps',
    current: index === 0,
    upgrade: index > 0,
    recommended: index === 1,
    sections: [
      {
        title: 'Watch',
        lines: [
          line('watch.log', 'Digital watch log', true, index === 0 ? 'up to 30 days' : null),
          line('watch.relief', 'Relief schedule with swaps between keepers', index > 0, 'up to 12'),
          line('watch.export', 'Export the log', index > 1),
        ],
      },
    ],
    ...over,
  };
}

const PLAN: TenantPlanPayload = {
  planKey: 'keeper',
  name: 'Keeper',
  priceCents: 0,
  price: '$0.00',
  comparison: [tier(0, 'keeper', 'Keeper'), tier(1, 'station', 'Station'), tier(2, 'coast', 'Coast', { price: null, priceNote: null })],
  features: [
    { feature: 'watch.log', description: 'Digital watch log', enabled: true, note: '', reason: 'enabled', limit: null, used: null, requiredPlan: null, requiredPlanLabel: null },
    { feature: 'fog.horn', description: 'Automatic fog horn', enabled: false, note: 'You switched this off.', reason: 'disabled-by-tenant', limit: null, used: null, requiredPlan: null, requiredPlanLabel: null },
    { feature: 'watch.relief', description: 'Relief schedule', enabled: false, note: 'Not included', reason: 'not-entitled', limit: null, used: null, requiredPlan: 'station', requiredPlanLabel: 'Station' },
    { feature: 'watch.radio', description: 'Radiotelecommunications between keepers', enabled: false, note: 'Not included', reason: 'not-entitled', limit: null, used: null, requiredPlan: 'station', requiredPlanLabel: 'Station' },
    { feature: 'watch.roster', description: 'Interchangeability of keepers', enabled: true, note: '', reason: 'enabled', limit: 12, used: 3, requiredPlan: null, requiredPlanLabel: null },
  ],
};

function serverOf(refuses: boolean): typeof fetch {
  let request: OpenPlanRequest | null = null;
  return (input, init) => {
    const asks = init?.method === 'POST';
    if (asks && refuses) return Promise.resolve(Response.json({ error: 'The server is busy. Try again in a minute.' }, { status: 503 }));
    if (asks) {
      request = { id: 'ask-1', requestedPlanKey: 'station', createdAt: '2026-01-15T09:00:00.000Z' };
      return Promise.resolve(Response.json({ data: { request: { id: 'ask-1', status: 'open' }, created: true } }));
    }
    return Promise.resolve(Response.json({ data: String(input).endsWith('/plan') ? { plan: PLAN } : { request } }));
  };
}

const SNAPSHOT: React.ComponentProps<typeof EntitlementsProvider>['snapshot'] = {
  tenantId: 'lighthouse',
  planKey: 'keeper',
  status: 'active',
  features: { 'watch.relief': { feature: 'watch.relief', enabled: false, reason: 'not-entitled', limit: null, policy: 'disable', requiredPlan: 'station' } },
};

function surfaceOf(refuses: boolean) {
  const made = entitlementsWebManifest.surface.create({
    apiBase: '/api/lighthouse',
    fetchImpl: serverOf(refuses),
    canRequestPlanChange: true,
    copy: EN_US_ENTITLEMENTS_WEB_COPY,
    plansPath: '/plans',
    featuresPath: '/plans/features',
    switchLocation: () => ({ path: '/settings/horn', label: 'Settings' }),
  });
  return { ...made, Relief: made.withEntitlement('watch.relief', () => <Text>The relief schedule</Text>) };
}

const relief = { feature: 'watch.relief', requiredPlan: 'station', reason: 'not-entitled' } as const;

/** `screen` is `page`, `summary` or `locked`; `state=refused` has the server refuse the ask. */
export function EntitlementsView({ screen, state }: { screen: string; state: string | null }): React.JSX.Element {
  const [surface] = React.useState(() => surfaceOf(state === 'refused'));
  const [note, setNote] = React.useState('nothing yet');
  const [binding] = React.useState<NavigationBinding>(() => ({
    useNavigate: () => (to: string | number) => setNote(`went to ${String(to)}`),
    useLocation: () => ({ pathname: '/plans', search: '', hash: '', state: null, key: 'harness' }),
    useParams: () => ({}),
  }));
  const screens: Record<string, React.ComponentType> = { summary: surface.planSummary, locked: surface.Relief };
  const Shown = screens[screen] ?? surface.page;
  return (
    <NavigationProvider binding={binding}>
      <EntitlementsProvider snapshot={SNAPSHOT} onUpsell={() => raiseUpsell(relief)}>
        <Stack gap={2}>
          <Stack direction="row" gap={1} wrap>
            <Button size="sm" variant="outline" onClick={() => raiseUpsell(relief)} dataTestId="raise-upsell">
              Upsell
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => openPlanCompare({ feature: relief.feature, keys: ['watch.log', 'watch.relief', 'watch.export'] })}
              dataTestId="raise-compare"
            >
              Compare
            </Button>
          </Stack>
          <Text size="sm" testID="entitlements-note">
            {note}
          </Text>
          <Shown />
          <surface.UpsellHost />
        </Stack>
      </EntitlementsProvider>
    </NavigationProvider>
  );
}
