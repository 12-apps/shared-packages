import {
  createWebFeatureFlags,
  EN_US_FEATURE_FLAGS_COPY,
  type FeatureFlagsApiClient,
  type GrantsPage,
} from '@12-apps/feature-flags/react';
import * as React from 'react';

import { Section } from './Section';

type Grant = GrantsPage['items'][number];

const PER_PAGE = 5;

/** Words with no space or hyphen to break at: a key as hosts write them, and one longer than any phone line. */
const LONG_KEY = 'extended_reporting_preview_release_v2';
const LONG_WORD = 'unbroken'.repeat(9);
const LONG_ADDRESS = `${'unbroken'.repeat(5)}@harness.dev`;

function grant(userId: string, over: Partial<Grant> = {}): Grant {
  return {
    userId,
    email: `${userId}@harness.dev`,
    name: null,
    flagKey: 'new-dashboard',
    enabled: true,
    note: null,
    grantedBy: 'root@harness.dev',
    updatedAt: '2026-08-20T12:00:00.000Z',
    ...over,
  };
}

/** The host's client, over memory: writes land, and an unknown address is refused. */
function memoryApi(): FeatureFlagsApiClient {
  let grants: Grant[] = [
    grant('ana', { name: 'Ana Souza', note: 'First tester, asked for the weekly comparison' }),
    grant('a-very-long-address-that-has-to-wrap-on-a-phone', { enabled: false }),
    grant('u-3', { email: null }),
    ...Array.from({ length: 4 }, (_, index) => grant(`tester-${index + 1}`)),
  ];
  const long = grant('long', {
    email: LONG_ADDRESS,
    name: LONG_WORD,
    flagKey: LONG_KEY,
    note: LONG_WORD,
    grantedBy: LONG_ADDRESS,
  });
  const of = (key: string): Grant[] => {
    if (key === LONG_KEY) return [long];
    return key === 'new-dashboard' ? grants : [];
  };
  const tally = (key: string): { grantCount: number; enabledCount: number } => ({
    grantCount: of(key).length,
    enabledCount: of(key).filter((row) => row.enabled).length,
  });
  return {
    listFlags: async () => ({
      flags: [
        { key: 'new-dashboard', label: 'New dashboard', description: 'Sales at a glance', ...tally('new-dashboard') },
        { key: 'offline-mode', label: 'Offline mode', description: null, ...tally('offline-mode') },
        { key: LONG_KEY, label: LONG_WORD, description: LONG_WORD, ...tally(LONG_KEY) },
        { key: LONG_WORD, label: 'Long key', description: null, ...tally(LONG_WORD) },
      ],
      orphans: [
        { flagKey: 'retired-flag', grantCount: 2 },
        { flagKey: LONG_WORD, grantCount: 1 },
      ],
    }),
    listGrants: async (key, page) => ({
      items: of(key).slice((page - 1) * PER_PAGE, page * PER_PAGE),
      page,
      perPage: PER_PAGE,
      total: of(key).length,
    }),
    grantByEmail: async (key, input) => {
      if (input.email.startsWith('nobody@')) throw new Error('No account uses this email.');
      const added = grant(input.email.split('@')[0] ?? '', { flagKey: key, note: input.note ?? null });
      grants = [added, ...grants];
      return { grant: added };
    },
    setGrant: async (_key, userId, input) => {
      grants = grants.map((row) => (row.userId === userId ? { ...row, enabled: input.enabled ?? row.enabled } : row));
      return { grant: grants.find((row) => row.userId === userId) ?? grant(userId) };
    },
    revoke: async (_key, userId) => {
      grants = grants.filter((row) => row.userId !== userId);
    },
  };
}

const { page: FeatureFlagsPage } = createWebFeatureFlags({ api: memoryApi(), copy: EN_US_FEATURE_FLAGS_COPY });

/** The native management screen of `@12-apps/feature-flags/react`, mounted as a host mounts it. */
export function FeatureFlagsSection(): React.JSX.Element {
  return (
    <Section title="Feature flags" testID="section-feature-flags">
      <FeatureFlagsPage />
    </Section>
  );
}
