import type { JSX } from 'react';

import { defineAuditVocabulary, type AuditLogPageWire, type AuditLogWire } from '@12-apps/audit';
import { auditManifest } from '@12-apps/audit/manifest';
import { auditWebManifest } from '@12-apps/audit/manifest/web';
import { createWebAudit, type AuditTransport } from '@12-apps/audit/react';
import { Box } from '@12-apps/ui/mui/Box';

import { webWiringHost } from '../wiring-web';

/**
 * The whole wiring a frontend host performs for @12-apps/audit.
 *
 * Everything the viewer IS — the filter bar, the pills, the day bounds, the actor
 * picker, the trail, the diff summary, the pagination, and the impersonation PAIR
 * — lives inside the package. This file names where the API is mounted and what
 * this application's own actions, resources and words are; that is the only part
 * genuinely the host's.
 *
 * The vocabulary is DECLARED here rather than imported from the package. It used
 * to be the package's own default, so this page rendered another product's
 * filter bar in another product's language and nothing said so. It is the same
 * shape the backend harness declares (`harness/backend/src/audit-host.ts`); a
 * real host would import one module from a shared layer, which the two harness
 * apps deliberately do not have — they are separate installs of the tarball,
 * which is the arrangement under test.
 *
 * There is no `transport`, also deliberately: the package's default is
 * same-origin `fetch`, Vite proxies `/api` to `harness/backend`, and so every
 * click below crosses a real socket into the package's own Hono router over a
 * real Postgres — the arrangement a real consumer has. The backend's actor seam
 * answers headerless requests as the seeded owner, which is who an admin screen
 * assumes is driving it.
 */
const AUDIT_VOCABULARY = defineAuditVocabulary({
  actions: {
    'lamp.extinguish': { label: 'Lamp extinguished' },
    'lamp.relight': { label: 'Lamp relit' },
    'supply.deliver': { label: 'Supply run delivered' },
    'keeper.assign': { label: 'Keeper assigned' },
  },
  resources: {
    lamp: { label: 'Lamp', fields: ['state', 'lumens', 'characteristic'] },
    supply: { label: 'Supply run', fields: ['crates', 'vessel', 'status'] },
    keeper: { label: 'Keeper', fields: ['watch', 'previousWatch', 'note'] },
  },
});

/**
 * Adopted through `@12-apps/wiring/consumer`, not by calling the factory.
 *
 * The manifest carries an AREA this page could never have stated for itself:
 * one admin route and its nav row, both gated on `AUDIT_READ_PERMISSION` — the
 * id the package's own core exports, so the suggestion cannot drift from the
 * gate its server half enforces. Calling `createWebAudit` directly leaves that
 * declaration on the floor, which is the drift this package wrote the estate's
 * definitive argument against.
 */
const { surface } = webWiringHost.adoptWeb({
  manifest: auditManifest,
  web: auditWebManifest,
  bindings: {
    surface: { config: { apiBase: '/api/admin/tenant-a', vocabulary: AUDIT_VOCABULARY } },
  },
});

const { page: AuditLogSurface } = surface as { page: () => JSX.Element };

/**
 * The merged "actor over action" column's LAYOUT, at a table width and a type
 * size a spec names: `#/audit-log?table=906&type=14.3`.
 *
 * Its rows come from a fixed transport rather than the backend, and that is
 * the subject rather than a shortcut: what is under test is how the published
 * column lays out names a host really has (an email for a member with no name,
 * a hyphenated surname, a name longer than the column), and the backend's seed
 * holds none of them. The table width and the type size are the two things a
 * host's screen decides (its sidebar, its reader's type size), so the page
 * takes them as given. Measured in the origin host at a 1280 screen: a 940 px
 * table at 13 px type ("Normal") and a 906 px one at 14.3 px ("Confortável").
 */
const LAYOUT_NAMES: readonly (readonly [string, string])[] = [
  ['contato@restaurantebomsabor.com.br', 'FINANCIAL'],
  ['gerente.loja@pizzaria.com', 'MANAGER'],
  ['Beatriz Albuquerquezinha', 'MANAGER'],
  ['Ana Carolina Souza-Vasconcelos', 'FINANCIAL'],
  ['Luiza Wolfeschlegelsteinhausenbergerdorff', 'FINANCIAL'],
  ['Luiza Wolfeschlegelsteinhausenbergerdorff-Ramos', 'FINANCIAL'],
  ['Maria Aparecida dos Santos Ferreira de Albuquer', 'FINANCIAL'],
  ['Ana Lima', 'OWNER'],
];

const LAYOUT_VOCABULARY = defineAuditVocabulary({
  actions: { 'order.cancel': { label: 'Order cancelled' } },
  resources: { order: { label: 'Order', fields: ['status'] } },
});

const LAYOUT_PAGE: AuditLogPageWire = {
  data: LAYOUT_NAMES.map(
    ([actorName, actorRole], index): AuditLogWire => ({
      id: `layout-${index}`,
      createdAt: `2026-12-14T1${index}:00:00.000Z`,
      actorUserId: `layout-user-${index}`,
      actorName,
      actorRole,
      scope: 'tenant-a',
      onBehalfOfUserId: null,
      onBehalfOfName: null,
      action: 'order.cancel',
      resourceType: 'order',
      // A host's ids are what its database mints: one unbroken word, like the
      // origin host's cuids, which is part of what the other columns need.
      resourceId: `cmj4x0q7d000${index}s6qk3f9h2a7b`,
      before: { status: 'PENDING' },
      after: { status: 'CANCELLED' },
      requestId: null,
    }),
  ),
  pagination: { total: LAYOUT_NAMES.length, page: 1, pageSize: 20, pageCount: 1, hasNextPage: false },
};

const layoutTransport: AuditTransport = {
  get<T>(url: string): Promise<T> {
    return Promise.resolve((url.endsWith('/actors') ? { data: [] } : LAYOUT_PAGE) as T);
  },
};

const { Viewer: LayoutViewer } = createWebAudit({
  apiBase: '/api/admin/tenant-a',
  vocabulary: LAYOUT_VOCABULARY,
  transport: layoutTransport,
  actorWithAction: true,
});

/** The `table` and `type` the hash asks for, or null for the live trail. */
function layoutAsked(): { table: number; type: number } | null {
  const query = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const table = Number(query.get('table'));
  const type = Number(query.get('type'));
  return table > 0 && type > 0 ? { table, type } : null;
}

function ActorActionLayout({ table, type }: { table: number; type: number }): JSX.Element {
  return (
    <Box
      data-testid="audit-layout-frame"
      // The host's type size reaches every cell, as a reader's type size does.
      sx={{ width: `${table}px`, '& td, & td *': { fontSize: `${type}px` } }}
    >
      <LayoutViewer views={[]} />
    </Box>
  );
}

export function AuditLogPage(): JSX.Element {
  const layout = layoutAsked();
  return layout ? <ActorActionLayout {...layout} /> : <AuditLogSurface />;
}
