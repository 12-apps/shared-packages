import { defineAuditVocabulary, type AuditLogPageWire, type AuditLogWire } from '@12-apps/audit';
import { auditWebManifest } from '@12-apps/audit/manifest/web';
import type { AuditTransport } from '@12-apps/audit/react';
import { DataViewsCopyProvider } from '@12-apps/ui/data-display/DataViews';
import { EN_US_DATA_VIEWS_COPY } from '@12-apps/ui/en-US';
import * as React from 'react';
import { Dimensions } from 'react-native';

/**
 * The audit page of `@12-apps/audit`, breadcrumb to export, as Metro resolves it from the PUBLISHED tarball
 * (FUT-7309): one source for both platforms, drawn by `@12-apps/ui` alone. The
 * android export bundling it is the proof that no MUI, emotion or react-dom
 * comes along, and it takes the native twin of the one file that reads a
 * browser's layout. The names are the ones a merged "actor over action" column
 * has to lay out: a short one, an email, one longer than a phone,
 * and a long surname with a long role. The ids are a short one, one of 25
 * characters and one longer than any column.
 */
const entry = (index: number, actorName: string, actorRole: string, resourceId = `lamp-${String(index)}`): AuditLogWire => ({
  id: `trail-${String(index)}`,
  createdAt: `2026-12-14T1${String(index)}:00:00.000Z`,
  actorUserId: `user-${String(index)}`,
  actorName,
  actorRole,
  scope: 'tenant-a',
  onBehalfOfUserId: null,
  onBehalfOfName: null,
  action: 'lamp.extinguish',
  resourceType: 'lamp',
  resourceId,
  before: { state: 'LIT' },
  after: { state: 'DARK' },
  requestId: null,
});

/** 64 characters and no place to break. */
const LONG_ID = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';

const PAGE: AuditLogPageWire = {
  data: [
    entry(0, 'Ada Keeper', 'OWNER'),
    entry(1, 'relief.keeper@northernlighthouses.example', 'MANAGER'),
    entry(2, 'Luiza Wolfeschlegelsteinhausenbergerdorff', 'FINANCIAL', LONG_ID),
    entry(3, 'Kit Albuquerquezinha', 'ADMINISTRATOR', 'cmj4x0q7d0000s6qk3f9h2a7b'),
  ],
  pagination: { total: 4, page: 1, pageSize: 20, pageCount: 1, hasNextPage: false },
};

const transport: AuditTransport = {
  get: <T,>(url: string): Promise<T> =>
    Promise.resolve((url.endsWith('/actors') ? { data: [] } : PAGE) as T),
};

const { page: AuditPage } = auditWebManifest.surface.create({
  apiBase: '/api/audit',
  vocabulary: defineAuditVocabulary({
    actions: { 'lamp.extinguish': { label: 'Lamp extinguished' } },
    resources: { lamp: { label: 'Lamp', fields: ['state'] } },
  }),
  transport,
  actorWithAction: true,
});

/** `?fontScale=2`: the reader's text size as the layout reads it, which react-native-web fixes at 1. */
function useFontScale(fontScale: number | undefined): void {
  React.useState(() => fontScale && Object.assign(Dimensions.get('window'), { fontScale }));
}

export function AuditTrailView({ fontScale }: { fontScale?: number }): React.JSX.Element {
  useFontScale(fontScale);
  return (
    <DataViewsCopyProvider copy={EN_US_DATA_VIEWS_COPY}>
      <AuditPage breadcrumb={[{ label: 'Keepers' }]} views={[]} />
    </DataViewsCopyProvider>
  );
}
