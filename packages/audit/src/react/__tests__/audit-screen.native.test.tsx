import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DataViewsCopyProvider } from '@12-apps/ui/data-display/DataViews';
import { EN_US_DATA_VIEWS_COPY } from '@12-apps/ui/en-US';
import { NavigationProvider, type NavigationBinding } from '@12-apps/ui/navigation/Link';
import { UiProvider } from '@12-apps/ui/provider';
import { PortalHost } from '@12-apps/ui/utility/Portal';

import type { AuditLogPageWire, AuditLogWire } from '../../core/types';
import { defineAuditVocabulary } from '../../core/vocabulary';
import { createWebAudit } from '../create-web-audit';
import { EN_US_AUDIT_LABELS } from '../en-US';
import type { AuditTransport } from '../transport';

/** The whole page as an app's bundler takes it: the trail under its breadcrumb, title, summary and export. */
const ENTRY: AuditLogWire = {
  id: 'a1',
  createdAt: '2026-08-01T15:04:00.000Z',
  actorUserId: 'u-relief',
  actorName: 'Ivy Relief',
  actorRole: 'SUPERADMIN',
  scope: 'client-1',
  onBehalfOfUserId: null,
  onBehalfOfName: null,
  action: 'lamp.extinguish',
  resourceType: 'lamp',
  resourceId: 'lamp-1',
  before: { state: 'LIT' },
  after: { state: 'DARK' },
  requestId: null,
};

const TRAIL: AuditLogPageWire = {
  data: [ENTRY],
  pagination: { total: 1, page: 1, pageSize: 20, pageCount: 1, hasNextPage: false },
};

const share = vi.fn<(file: { title: string; text: string }) => Promise<void>>(() => Promise.resolve());
const navigate = vi.fn();
const HERE = { pathname: '/audit', search: '', hash: '' };
const router: NavigationBinding = { useNavigate: () => navigate, useLocation: () => HERE, useParams: () => ({}) };

function mount(trail: () => Promise<AuditLogPageWire>) {
  const transport: AuditTransport = {
    get: <T,>(url: string) => (url.endsWith('/actors') ? Promise.resolve({ data: [] }) : trail()) as Promise<T>,
  };
  const { page: Page } = createWebAudit({
    apiBase: '/api/audit',
    vocabulary: defineAuditVocabulary({
      actions: { 'lamp.extinguish': { label: 'Lamp extinguished' } },
      resources: { lamp: { label: 'Lamp', fields: ['state'] } },
    }),
    transport,
  });
  const breadcrumb: ComponentProps<typeof Page>['breadcrumb'] = [{ label: 'Keepers', href: '/keepers' }];
  return render(
    <UiProvider>
      <NavigationProvider binding={router}>
        <PortalHost>
          <DataViewsCopyProvider copy={EN_US_DATA_VIEWS_COPY}>
            <Page breadcrumb={breadcrumb} views={[]} />
          </DataViewsCopyProvider>
        </PortalHost>
      </NavigationProvider>
    </UiProvider>,
  );
}

describe('the audit page under React Native', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', Object.assign(Object.create(window.navigator) as Navigator, { share }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('stands the trail under its title and its way back', async () => {
    mount(() => Promise.resolve(TRAIL));
    expect(await screen.findByTestId('audit-log-actor-a1')).toBeTruthy();
    expect(screen.getByRole('heading', { name: EN_US_AUDIT_LABELS.title })).toBeTruthy();
    const way = within(screen.getByTestId('audit-log-dashboard-breadcrumb'));
    expect(way.getByText(EN_US_AUDIT_LABELS.title)).toBeTruthy();
    fireEvent.click(way.getByText('Keepers'));
    expect(navigate).toHaveBeenCalledWith('/keepers');
  });

  it('explains itself when asked', async () => {
    mount(() => Promise.resolve(TRAIL));
    await screen.findByTestId('audit-log-actor-a1');
    expect(screen.queryAllByText(EN_US_AUDIT_LABELS.about)).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: EN_US_AUDIT_LABELS.aboutTitle }));
    expect(await screen.findByText(EN_US_AUDIT_LABELS.about)).toBeTruthy();
  });

  it('hands the picked format of the whole trail to the share sheet', async () => {
    mount(() => Promise.resolve(TRAIL));
    await screen.findByTestId('audit-log-actor-a1');
    fireEvent.click(screen.getByTestId('audit-log-dashboard-export-trigger'));
    fireEvent.click(await screen.findByTestId('audit-log-dashboard-export-json'));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const [file] = share.mock.lastCall ?? [];
    expect(file?.title).toBe('audit-trail.json');
    expect(file?.text).toContain('Ivy Relief');
    expect(screen.queryAllByTestId('audit-log-export-notice')).toHaveLength(0);
  });

  it('says so when the export could not read the trail', async () => {
    const trail = vi.fn(() => Promise.resolve(TRAIL));
    mount(trail);
    await screen.findByTestId('audit-log-actor-a1');
    trail.mockRejectedValue(new Error('down'));
    fireEvent.click(screen.getByTestId('audit-log-dashboard-export-trigger'));
    fireEvent.click(await screen.findByTestId('audit-log-dashboard-export-csv'));
    expect((await screen.findByTestId('audit-log-export-notice')).textContent).toBe(EN_US_AUDIT_LABELS.requestFailed);
    expect(share).not.toHaveBeenCalled();
  });
});
