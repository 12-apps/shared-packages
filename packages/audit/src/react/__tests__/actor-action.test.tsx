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
import { StandaloneAuditTable, type AuditTableProps } from '../grid-table';
import { EN_US_AUDIT_LABELS } from '../en-US';
import {
  AUDIT_ACTION_COLUMN,
  AUDIT_ACTOR_COLUMN,
  actorLineParts,
  auditViewColumnsWithActorAction,
  auditViewsWithActorAction,
  changeContent,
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

/** A host's table whose rows open on a click, which wraps every cell's content. */
const ClickableRowsTable = (props: AuditTableProps): JSX.Element => (
  <StandaloneAuditTable {...props} viewsUnavailable="no views" onRowClick={() => undefined} />
);

/** The trail's body, as an embedding host mounts it, with the given saved views. */
function mountViewer(
  options: {
    actorWithAction?: boolean;
    views?: SavedViewSummary[];
    clickableRows?: boolean;
    entry?: Partial<AuditLogWire>;
  } = {},
) {
  const page: AuditLogPageWire = options.entry ? { ...PAGE, data: [{ ...ENTRY, ...options.entry }] } : PAGE;
  const { Viewer } = createWebAudit({
    apiBase: '/api/admin/beacon-authority',
    vocabulary: VOCABULARY,
    transport: options.entry
      ? { get: <T,>(url: string) => Promise.resolve((url.endsWith('/actors') ? { data: [] } : page) as T) }
      : transport,
    ...(options.actorWithAction === undefined ? {} : { actorWithAction: options.actorWithAction }),
    ...(options.clickableRows ? { table: ClickableRowsTable } : {}),
  });
  return render(
    <Host>
      <Viewer views={options.views ?? []} />
    </Host>,
  );
}

/** The CSS text of the Emotion rules for an element's generated class. */
function ruleFor(element: Element | null): string {
  const generated = [...(element?.classList ?? [])].filter((name) => name.startsWith('css-'));
  const css = [...document.querySelectorAll('style')].map((style) => style.textContent ?? '').join('\n');
  const blocks = css.split(/(?=@container|\n)/);
  return blocks.filter((block) => generated.some((name) => block.includes(`.${name}`))).join('\n');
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
    expect(auditViewColumnsWithActorAction(twoColumnIds())).toEqual([
      AUDIT_SORT_COLUMN,
      AUDIT_ACTOR_COLUMN,
      'resource',
      'resourceId',
      'change',
    ]);
  });

  it('keeps the pair where only the action was shown, never neither', () => {
    expect(auditViewColumnsWithActorAction([AUDIT_SORT_COLUMN, AUDIT_ACTION_COLUMN, 'change'])).toEqual([
      AUDIT_SORT_COLUMN,
      AUDIT_ACTOR_COLUMN,
      'change',
    ]);
  });

  it('keeps the place the action had when the reader put it first', () => {
    expect(auditViewColumnsWithActorAction([AUDIT_ACTION_COLUMN, AUDIT_SORT_COLUMN, AUDIT_ACTOR_COLUMN])).toEqual([
      AUDIT_ACTOR_COLUMN,
      AUDIT_SORT_COLUMN,
    ]);
  });

  it('leaves a list that hid both halves hiding them', () => {
    expect(auditViewColumnsWithActorAction([AUDIT_SORT_COLUMN, 'change'])).toEqual([AUDIT_SORT_COLUMN, 'change']);
  });

  it("reads a host's own id for the pair as the actor's", () => {
    expect(auditViewColumnsWithActorAction([AUDIT_SORT_COLUMN, 'actorAction', 'change'], ['actorAction'])).toEqual([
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

  it('places the pair by what the view shows, never ahead of Date for a hidden action', () => {
    const order = [AUDIT_ACTION_COLUMN, AUDIT_SORT_COLUMN, AUDIT_ACTOR_COLUMN, 'resource', 'resourceId', 'change'];
    const visible = [AUDIT_SORT_COLUMN, AUDIT_ACTOR_COLUMN, 'resource', 'resourceId', 'change'];
    const [mapped] = auditViewsWithActorAction([view('hidden-first', state(visible, order))]);
    expect(mapped?.state.order).toEqual(visible);
    expect(mapped?.state.visibleColumns).toEqual(visible);
  });

  it('keeps the first place when no member of the pair is shown', () => {
    expect(
      auditViewColumnsWithActorAction([AUDIT_ACTION_COLUMN, AUDIT_SORT_COLUMN, AUDIT_ACTOR_COLUMN], [], [AUDIT_SORT_COLUMN]),
    ).toEqual([AUDIT_ACTOR_COLUMN, AUDIT_SORT_COLUMN]);
  });

  it("maps a host's own id through the views helper too", () => {
    const stored = state([AUDIT_SORT_COLUMN, 'actorAction', 'change'], ['change', 'actorAction', AUDIT_SORT_COLUMN]);
    const [mapped] = auditViewsWithActorAction([view('host-id', stored)], ['actorAction']);
    expect(mapped?.state.visibleColumns).toEqual([AUDIT_SORT_COLUMN, AUDIT_ACTOR_COLUMN, 'change']);
    expect(mapped?.state.order).toEqual(['change', AUDIT_ACTOR_COLUMN, AUDIT_SORT_COLUMN]);
  });

  it('collapses an order that repeats the pair to one place', () => {
    expect(
      auditViewColumnsWithActorAction([AUDIT_ACTOR_COLUMN, AUDIT_ACTION_COLUMN, AUDIT_ACTOR_COLUMN, 'change']),
    ).toEqual([AUDIT_ACTOR_COLUMN, 'change']);
  });

  it('keeps the rest of a stored state as stored, list-shaped values included', () => {
    const pills = [['action', ['lamp.extinguish']]];
    const stored = { ...state([AUDIT_ACTION_COLUMN]), pills } as unknown as DataViewState;
    const [mapped] = auditViewsWithActorAction([view('wire', stored)]);
    expect((mapped?.state as unknown as { pills: unknown }).pills).toBe(pills);
    expect(mapped?.state.visibleColumns).toEqual([AUDIT_ACTOR_COLUMN]);
  });

  it('returns a view with no stored column list as it came', () => {
    const stored = view('legacy', { search: 'lamp' } as unknown as DataViewState);
    expect(auditViewsWithActorAction([stored])[0]).toBe(stored);
  });
});

describe('the actor line', () => {
  it('holds only the last name word to the role', () => {
    expect(actorLineParts('Ivy Relief · SUPERADMIN')).toEqual({ lead: 'Ivy ', held: 'Relief · SUPERADMIN' });
    expect(actorLineParts('Maria Aparecida dos Santos Albuquerque · FINANCIAL')).toEqual({
      lead: 'Maria Aparecida dos Santos ',
      held: 'Albuquerque · FINANCIAL',
    });
    expect(actorLineParts('Cher · OWNER')).toEqual({ lead: '', held: 'Cher · OWNER' });
    expect(actorLineParts('System')).toEqual({ lead: 'System', held: '' });
  });

  it('holds nothing when the last word and the role are longer than the column share', () => {
    // A member with no name is shown by their email (`name ?? email`): one
    // word, so the held piece was the whole line. At 1280 a 34-character email
    // held to its role scrolled the table 125 px (Confortável); 47-49
    // characters scrolled it 86-91 px (Normal).
    for (const label of [
      'contato@restaurantebomsabor.com.br · FINANCIAL',
      'gerente.loja@pizzaria.com · FINANCIAL',
      'Wolfeschlegelsteinhausenbergerdorff-Albuquerque · FINANCIAL',
      'Ana Carolina Souza-Vasconcelos · FINANCIAL',
    ]) {
      expect(actorLineParts(label)).toEqual({ lead: label, held: '' });
    }
    // 24 characters, the longest piece held.
    expect(actorLineParts('Ana Fernandes · PROPRIETÁRIO')).toEqual({
      lead: 'Ana ',
      held: 'Fernandes · PROPRIETÁRIO',
    });
  });
});

describe('the alteration line', () => {
  it('stays the plain string when there is nothing to hold', () => {
    expect(changeContent('')).toBe('');
    expect(changeContent('requestedBy: Ivy Relief')).toBe('requestedBy: Ivy Relief');
    expect(changeContent('note: asked again at night')).toBe('note: asked again at night');
  });

  it('holds a pair of up to 16 characters, and only the short hyphenated token of a longer one', () => {
    const held = (text: string): string[] => {
      const { container, unmount } = render(<>{changeContent(text)}</>);
      const nodes = [...container.querySelectorAll('[data-audit-keep-whole]')].map((node) => node.textContent ?? '');
      unmount();
      return nodes;
    };
    expect(held('state: LIT')).toEqual(['state: LIT']);
    expect(held('state: EXTINGUISHED')).toEqual([]);
    expect(held('beacon: north-pier')).toEqual(['north-pier']);
    expect(held('requestedBy: Ivy Relief · requestId: req-1')).toEqual(['requestId: req-1']);
    expect(held('note: asked again at north-pier')).toEqual(['north-pier']);
    expect(held('state: DARK · requestedBy: Ivy Relief')).toEqual(['state: DARK']);
  });

  it('keeps a short hyphenated token whole, and lets a long one break', () => {
    expect(keepsWhole('req-1')).toBe(true);
    expect(keepsWhole('north-pier')).toBe(true);
    expect(keepsWhole('north-pier-beacon')).toBe(false);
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

  it('holds the last name word to " · ROLE" only on a table 50rem wide', async () => {
    mountViewer({ actorWithAction: true });
    const actor = await screen.findByTestId('audit-log-actor-a1');
    const held = actor.querySelector('[data-audit-keep-whole]');
    expect(held?.textContent).toBe('Relief · SUPERADMIN');
    expect(actor.textContent).toBe('Ivy Relief · SUPERADMIN');
    expect(screen.getByTestId('audit-log-table-frame').contains(actor)).toBe(true);
    // jsdom does not lay out container queries, so the rule itself is read.
    // The held piece is text, so its edge is in rem: keyed at the 800 CSS px
    // wide edge, it held "removido · SUPERADMIN" on an 848 px table at a 20 px
    // root and pushed the table sideways where the host's own column fit.
    const rule = ruleFor(held);
    expect(rule).toMatch(/@container \(min-width: ?50rem\)\s*\{[^}]*white-space:\s*nowrap/);
    expect(rule).not.toMatch(/@container \(min-width: ?800px\)/);
  });

  it('lets a one-word 34-character email wrap inside the column of a wide table', async () => {
    mountViewer({ actorWithAction: true, entry: { actorName: 'contato@restaurantebomsabor.com.br', actorRole: 'FINANCIAL' } });
    const actor = await screen.findByTestId('audit-log-actor-a1');
    expect(actor.textContent).toBe('contato@restaurantebomsabor.com.br · FINANCIAL');
    // The breakable line is drawn, and nothing in it is held, so the role can
    // go to the next line as before the hold.
    const line = actor.querySelector('[data-audit-actor-line]');
    expect(line?.textContent).toBe('contato@restaurantebomsabor.com.br · FINANCIAL');
    expect(line?.children).toHaveLength(0);
    // jsdom lays out no table, so the rule is read: on the wide table, where
    // the column has its 30% share at 1280 in either density, a word longer
    // than the share breaks at its edge instead of widening the column past
    // the table's box (main scrolled 15 px with this email in Confortável).
    expect(ruleFor(line)).toMatch(/@container \(min-width: ?800px\)\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(ruleFor(line)).not.toMatch(/white-space:\s*nowrap/);
  });

  it('still holds a short last name word to its role inside the breakable line', async () => {
    mountViewer({ actorWithAction: true });
    const actor = await screen.findByTestId('audit-log-actor-a1');
    const line = actor.querySelector('[data-audit-actor-line]');
    const held = line?.querySelector('[data-audit-keep-whole]');
    expect(line?.textContent).toBe('Ivy Relief · SUPERADMIN');
    expect(held?.textContent).toBe('Relief · SUPERADMIN');
    expect(ruleFor(held ?? null)).toMatch(/@container \(min-width: ?50rem\)\s*\{[^}]*white-space:\s*nowrap/);
  });

  it('gives the merged column a 30% share of a wide table on its cell, never a floor', async () => {
    mountViewer({ actorWithAction: true });
    const cell = await screen.findByTestId('audit-log-actor-action-a1');
    const rule = ruleFor(cell);
    // jsdom lays out no table, so the rule is read. The share is the width of
    // the table cell that holds the column, which the table gives back before
    // it scrolls sideways; a min-width on the cell's content cannot shrink, so
    // once the other columns' own minimums grow (a 20 px root font) it forces
    // the table past its box. A max-width would cap the column, not share it.
    expect(rule).toMatch(/@container \(min-width: ?800px\)\s*\{\s*td:has\([^)]*\)\s*\{(?:[^}]*;)?\s*width:\s*30%/);
    expect(rule).not.toMatch(/[{;]\s*(min|max)-width:/);
  });

  it('reaches the cell with its share when a clickable row wraps the cell content', async () => {
    mountViewer({ actorWithAction: true, clickableRows: true });
    const stack = await screen.findByTestId('audit-log-actor-action-a1');
    const td = stack.closest('td');
    // The row click puts a box of its own between the cell and the stack.
    expect(stack.parentElement).not.toBe(td);
    const selector = /td:has\([^)]*\)/.exec(ruleFor(stack))?.[0] ?? '';
    expect(selector).not.toBe('');
    expect(td?.matches(selector)).toBe(true);
  });

  it('lets the action and "on behalf of" lines size the column by their words', async () => {
    mountViewer({ actorWithAction: true });
    const cell = await screen.findByTestId('audit-log-actor-action-a1');
    // A line left out of the column's sizing (`contain: inline-size`) let a
    // share column narrow below its longest word, so at a 20 px root the
    // action folded into more lines than the host's own column had.
    const lines = [cell, ...cell.querySelectorAll('*')];
    expect(lines.map(ruleFor).filter((rule) => /contain:|[{;]\s*min-width:/.test(rule))).toEqual([]);
  });

  it('keeps "req-1" as one piece of the alteration line', async () => {
    mountViewer({ actorWithAction: true });
    await screen.findByTestId('audit-log-actor-action-a1');
    const kept = [...document.querySelectorAll('td[data-col-id="change"] [data-audit-keep-whole]')];
    expect(kept.map((node) => node.textContent)).toEqual(['requestId: req-1']);
  });

  it('opens a default view saved with two columns with the pair once, where the action stood', async () => {
    // The reader put the action right after Date and the actor after Resource:
    // only the mapping moves the pair to the action's place.
    const order = [AUDIT_SORT_COLUMN, AUDIT_ACTION_COLUMN, 'resource', AUDIT_ACTOR_COLUMN, 'resourceId', 'change'];
    mountViewer({ actorWithAction: true, views: [view('two-columns', state(twoColumnIds(), order), true)] });
    await waitFor(() => expect(screen.getAllByTestId('audit-log-actor-action-a1')).toHaveLength(1));
    await waitFor(() => {
      const shown = headers();
      expect(shown.filter((text) => text === EN_US_AUDIT_LABELS.columnActorAction)).toHaveLength(1);
      expect(shown.indexOf(EN_US_AUDIT_LABELS.columnActorAction ?? '')).toBe(
        shown.indexOf(EN_US_AUDIT_LABELS.columnDate) + 1,
      );
    });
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

  it('leaves the change cell as the plain text without the option', async () => {
    mountViewer();
    await screen.findByTestId('audit-log-actor-a1');
    const change = document.querySelector('td[data-col-id="change"]');
    expect(change?.textContent).toBe('state: LIT → DARK · requestId: req-1');
    expect(change?.querySelector('[data-audit-keep-whole]')).toBeNull();
    expect(change?.querySelector('span')).toBeNull();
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
