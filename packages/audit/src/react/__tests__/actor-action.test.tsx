// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import type { JSX, ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import {
  DataViewsCopyProvider,
  type DataViewState,
  type SavedViewSummary,
} from '@12-apps/ui/data-display/DataViews';
import { EN_US_DATA_VIEWS_COPY } from '@12-apps/ui/en-US';

import type { AuditLogPageWire, AuditLogWire } from '../../core/types';
import { defineAuditVocabulary } from '../../core/vocabulary';
import { createWebAudit } from '../create-web-audit';
import { EN_US_AUDIT_LABELS } from '../en-US';
import {
  AUDIT_ACTION_COLUMN,
  AUDIT_ACTOR_COLUMN,
  auditViewColumns,
  auditViewsWithActorAction,
  keepsWhole,
} from '../actor-columns';
import { AUDIT_SORT_COLUMN, auditColumns } from '../grid-config';
import { PT_BR_AUDIT_LABELS } from '../pt-BR';
import type { AuditTransport } from '../transport';

/**
 * The actor and the action as ONE column (`actorWithAction`, FUT-6907): its
 * declaration, the saved views written while they were two columns, and the
 * cells as a host's table draws them.
 */
const VOCABULARY = defineAuditVocabulary({
  actions: { 'lamp.extinguish': { label: 'Lamp extinguished' } },
  resources: { lamp: { label: 'Lamp', fields: ['state', 'requestId'] } },
});

const ENTRY: AuditLogWire = {
  id: 'a1',
  createdAt: '2026-08-01T15:04:00.000Z',
  actorUserId: 'u-relief',
  actorName: 'Ivy Relief',
  actorRole: 'SUPERADMIN',
  scope: 'client-1',
  onBehalfOfUserId: 'u-owner',
  onBehalfOfName: 'Ada Keeper',
  action: 'lamp.extinguish',
  resourceType: 'lamp',
  resourceId: 'lamp-1',
  before: { state: 'LIT' },
  after: { state: 'DARK', requestId: 'req-1' },
  requestId: null,
};

const PAGE: AuditLogPageWire = {
  data: [ENTRY],
  pagination: { total: 1, page: 1, pageSize: 20, pageCount: 1, hasNextPage: false },
};

const transport: AuditTransport = {
  get<T>(url: string): Promise<T> {
    return Promise.resolve((url.endsWith('/actors') ? { data: [] } : PAGE) as T);
  },
};

/** The ids every column list here starts from: the five a two-column view stored, plus Data. */
const twoColumnIds = (): string[] => [
  AUDIT_SORT_COLUMN,
  AUDIT_ACTOR_COLUMN,
  AUDIT_ACTION_COLUMN,
  'resource',
  'resourceId',
  'change',
];

const state = (visibleColumns: string[], order?: string[]): DataViewState => ({
  search: '',
  pills: {},
  ranges: {},
  sortBy: [],
  visibleColumns,
  ...(order ? { order } : {}),
});

const view = (id: string, viewState: DataViewState, isDefault = false): SavedViewSummary => ({
  id,
  name: id,
  description: null,
  state: viewState,
  shared: false,
  pinned: false,
  isDefault,
  isOwner: true,
});

const Host = ({ children }: { children: ReactNode }): JSX.Element => (
  <DataViewsCopyProvider copy={EN_US_DATA_VIEWS_COPY}>{children}</DataViewsCopyProvider>
);

/** The trail's body, as an embedding host mounts it, with the given saved views. */
function mountViewer(options: { actorWithAction?: boolean; views?: SavedViewSummary[] } = {}) {
  const { Viewer } = createWebAudit({
    apiBase: '/api/admin/beacon-authority',
    vocabulary: VOCABULARY,
    transport,
    ...(options.actorWithAction === undefined ? {} : { actorWithAction: options.actorWithAction }),
  });
  return render(
    <Host>
      <Viewer views={options.views ?? []} />
    </Host>,
  );
}

const headers = (): string[] =>
  screen.getAllByRole('columnheader').map((cell) => cell.textContent?.trim() ?? '');

describe('the columns, with and without the merged one', () => {
  it('keeps two columns when the host does not ask for one', () => {
    expect(auditColumns(EN_US_AUDIT_LABELS).map((column) => column.id)).toEqual(twoColumnIds());
  });

  it('declares the pair under the actor id, with no action column', () => {
    const columns = auditColumns(EN_US_AUDIT_LABELS, { actorWithAction: true });
    expect(columns.map((column) => column.id)).toEqual(
      twoColumnIds().filter((id) => id !== AUDIT_ACTION_COLUMN),
    );
    const merged = columns.find((column) => column.id === AUDIT_ACTOR_COLUMN);
    expect(merged?.header).toBe(EN_US_AUDIT_LABELS.columnActorAction);
    expect(merged?.enableSort).toBe(false);
  });

  it("titles it in the host's words", () => {
    const merged = auditColumns(PT_BR_AUDIT_LABELS, { actorWithAction: true })[1];
    expect(merged?.header).toBe(PT_BR_AUDIT_LABELS.columnActorAction);
  });

  it('falls back to the package words for a pack written before the label existed', () => {
    const older = { ...PT_BR_AUDIT_LABELS };
    delete older.columnActorAction;
    expect(auditColumns(older, { actorWithAction: true })[1]?.header).toBe(
      EN_US_AUDIT_LABELS.columnActorAction,
    );
  });
});

describe('a stored column list, read by the merged column', () => {
  it('turns actor and action into the actor once, at its place', () => {
    expect(auditViewColumns(twoColumnIds())).toEqual([
      AUDIT_SORT_COLUMN,
      AUDIT_ACTOR_COLUMN,
      'resource',
      'resourceId',
      'change',
    ]);
  });

  it('keeps the pair where only the action was shown, never neither', () => {
    expect(auditViewColumns([AUDIT_SORT_COLUMN, AUDIT_ACTION_COLUMN, 'change'])).toEqual([
      AUDIT_SORT_COLUMN,
      AUDIT_ACTOR_COLUMN,
      'change',
    ]);
  });

  it('keeps the place the action had when the reader put it first', () => {
    expect(auditViewColumns([AUDIT_ACTION_COLUMN, AUDIT_SORT_COLUMN, AUDIT_ACTOR_COLUMN])).toEqual([
      AUDIT_ACTOR_COLUMN,
      AUDIT_SORT_COLUMN,
    ]);
  });

  it('leaves a list that hid both halves hiding them', () => {
    expect(auditViewColumns([AUDIT_SORT_COLUMN, 'change'])).toEqual([AUDIT_SORT_COLUMN, 'change']);
  });

  it("reads a host's own id for the pair as the actor's", () => {
    expect(auditViewColumns([AUDIT_SORT_COLUMN, 'actorAction', 'change'], ['actorAction'])).toEqual([
      AUDIT_SORT_COLUMN,
      AUDIT_ACTOR_COLUMN,
      'change',
    ]);
  });

  it('maps both the visible columns and the order of every view', () => {
    const [mapped] = auditViewsWithActorAction([view('old', state(twoColumnIds(), twoColumnIds()))]);
    const expected = twoColumnIds().filter((id) => id !== AUDIT_ACTION_COLUMN);
    expect(mapped?.state.visibleColumns).toEqual(expected);
    expect(mapped?.state.order).toEqual(expected);
  });

  it('returns a view with no stored column list as it came', () => {
    const stored = view('legacy', { search: 'lamp' } as unknown as DataViewState);
    expect(auditViewsWithActorAction([stored])[0]).toBe(stored);
  });
});

describe('the alteration line', () => {
  it('keeps a short hyphenated token whole, and lets a long one break', () => {
    expect(keepsWhole('req-1')).toBe(true);
    expect(keepsWhole('e2e-waiter')).toBe(true);
    expect(keepsWhole('approvedRequestId:')).toBe(false);
    expect(keepsWhole('2f0c1a52-9e6d-4b8a-8f1e-0a7c3d2b9e41')).toBe(false);
    expect(keepsWhole('-')).toBe(false);
  });
});

describe('the merged column on screen', () => {
  it('draws the actor pair over the action in one cell, under one header', async () => {
    mountViewer({ actorWithAction: true });
    const cell = await screen.findByTestId('audit-log-actor-action-a1');
    expect(within(cell).getByTestId('audit-log-actor-a1').textContent).toBe('Ivy Relief · SUPERADMIN');
    expect(within(cell).getByTestId('audit-log-on-behalf-of-a1').textContent).toContain('Ada Keeper');
    expect(within(cell).getByTestId('audit-log-action-a1').textContent).toBe('Lamp extinguished');
    const shown = headers();
    expect(shown).toContain(EN_US_AUDIT_LABELS.columnActorAction);
    expect(shown).not.toContain(EN_US_AUDIT_LABELS.columnAction);
    expect(shown).not.toContain(EN_US_AUDIT_LABELS.columnActor);
  });

  it('holds "Name · ROLE" whole inside a size container the table is measured by', async () => {
    mountViewer({ actorWithAction: true });
    const actor = await screen.findByTestId('audit-log-actor-a1');
    expect(actor.querySelector('[data-audit-keep-whole]')?.textContent).toBe('Ivy Relief · SUPERADMIN');
    expect(screen.getByTestId('audit-log-table-frame').contains(actor)).toBe(true);
  });

  it('keeps "req-1" as one piece of the alteration line', async () => {
    mountViewer({ actorWithAction: true });
    await screen.findByTestId('audit-log-actor-action-a1');
    const kept = [...document.querySelectorAll('td[data-col-id="change"] [data-audit-keep-whole]')];
    expect(kept.map((node) => node.textContent)).toEqual(['req-1']);
  });

  it('opens a default view saved with two columns showing the pair once', async () => {
    mountViewer({ actorWithAction: true, views: [view('two-columns', state(twoColumnIds()), true)] });
    await waitFor(() => expect(screen.getAllByTestId('audit-log-actor-action-a1')).toHaveLength(1));
    expect(headers().filter((text) => text === EN_US_AUDIT_LABELS.columnActorAction)).toHaveLength(1);
  });

  it('opens a default view that showed only the action with the pair, not neither', async () => {
    const onlyAction = state([AUDIT_SORT_COLUMN, AUDIT_ACTION_COLUMN, 'resource', 'resourceId', 'change']);
    mountViewer({ actorWithAction: true, views: [view('action-only', onlyAction, true)] });
    await waitFor(() => expect(screen.getAllByTestId('audit-log-actor-action-a1')).toHaveLength(1));
  });

  it('keeps a view that hid both halves hiding the pair', async () => {
    const neither = state([AUDIT_SORT_COLUMN, 'resource', 'resourceId', 'change']);
    mountViewer({ actorWithAction: true, views: [view('neither', neither, true)] });
    await screen.findByTestId('audit-log-grid');
    await waitFor(() => {
      expect(headers()).toContain(EN_US_AUDIT_LABELS.columnChange);
      expect(screen.queryByTestId('audit-log-actor-action-a1')).toBeNull();
    });
  });

  it('draws two columns and no frame by default', async () => {
    mountViewer();
    await screen.findByTestId('audit-log-actor-a1');
    expect(headers()).toEqual(expect.arrayContaining([EN_US_AUDIT_LABELS.columnActor, EN_US_AUDIT_LABELS.columnAction]));
    await waitFor(() => {
      expect(screen.queryByTestId('audit-log-actor-action-a1')).toBeNull();
      expect(screen.queryByTestId('audit-log-table-frame')).toBeNull();
    });
  });
});
