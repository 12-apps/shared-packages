// @vitest-environment jsdom
/**
 * The status pill's words read at 4.5:1 on its own ground (FUT-9323), amber
 * and green, by day and by night: outlined, the amber ones read 3.11:1 by day.
 */
import { Box } from '@12-apps/ui/layout/Box';
import { UiProvider } from '@12-apps/ui/provider';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TENANT_DOMAINS_COPY_SHAPE, createDomainsScreen, type TenantDomainItem, type TenantDomainsCopy } from '../domains/react';
import { statusContrast } from './status-chip-contrast';

afterEach(cleanup);

/** Every word names its key. */
const group = (shape: Record<string, 'text' | 'sentence'>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(shape).map(([key, kind]) => [key, kind === 'text' ? `«${key}»` : () => `«${key}»`]));

const PACK = {
  records: group(TENANT_DOMAINS_COPY_SHAPE.records),
  pair: group(TENANT_DOMAINS_COPY_SHAPE.pair),
  active: group(TENANT_DOMAINS_COPY_SHAPE.active),
  closeAlert: '«close»',
} as unknown as TenantDomainsCopy;

const { DomainsCard } = createDomainsScreen({
  copy: { locales: { 'x-test': PACK }, defaultLocale: 'x-test' },
  components: { ConfirmButton: () => null, Segmented: () => null },
});

const WAITING: TenantDomainItem = {
  id: 'one',
  hostname: 'shop.example.net',
  wwwHostname: null,
  principal: 'root',
  principalHostname: 'shop.example.net',
  status: 'PENDING',
  recordName: '_check.shop.example.net',
  dnsRecords: { verification: { type: 'TXT', name: '_check', fqdn: '_check.shop.example.net', values: ['tok-123'] }, pointing: [] },
  dnsPointsHere: null,
  canonical: false,
  archived: false,
  archivedAt: null,
  archivedBy: null,
  verifiedAt: null,
  createdAt: '2026-01-01T00:00:00Z',
};
const PILLS = [
  ['waiting', WAITING],
  ['active', { ...WAITING, status: 'ACTIVE', dnsPointsHere: true }],
] as const;

describe('the status pill', () => {
  for (const mode of ['light', 'dark'] as const)
    for (const [word, domain] of PILLS)
      it(`reads at 4.5:1 while ${word}, in ${mode}`, () => {
        render(
          <UiProvider theme={{ mode }}>
            <Box bg="paper" dataTestId="paper">
              <DomainsCard
                domains={[domain]}
                removed={[]}
                dnsTargets={[]}
                disabled={false}
                copy={PACK}
                writes={{ writes: { errors: [], isPending: () => false, dismiss: vi.fn() }, run: vi.fn(), remove: async () => undefined }}
              />
            </Box>
          </UiProvider>,
        );
        expect(statusContrast('paper')).toBeGreaterThanOrEqual(4.5);
      });
});
