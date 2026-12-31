// @vitest-environment jsdom
import { act, render, screen, waitFor, within } from '@testing-library/react';
import type { JSX, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
  heldWordParts,
  auditViewColumnsWithActorAction,
  auditViewsWithActorAction,
  changeContent,
  keepsWhole,
} from '../actor-columns';
import { AUDIT_SORT_COLUMN, auditColumns } from '../grid-config';
import { PT_BR_AUDIT_LABELS } from '../pt-BR';
import { releaseHeldLines, type HeldLine } from '../release-held';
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

/** The pieces held on one line inside `root`, outer ones first: a held piece is as wide as its words. */
const heldPieces = (root: Element | null | undefined): Element[] =>
  [...(root?.querySelectorAll('span') ?? [])].filter((node) => /[{;]\s*width:\s*max-content/.test(ruleFor(node)));

/** The same hold, on a table 50rem wide and over only. */
const HELD_FROM_50REM = /@container \((?:width >=|min-width:) ?50rem\)\s*\{[^}]*[{;]\s*width:\s*max-content/;

/** The pieces inside `root` that never wrap, however narrow the table is. */
const unbreakable = (root: Element): (string | null)[] =>
  [...root.querySelectorAll('span')].filter((node) => /white-space:\s*nowrap/.test(ruleFor(node))).map((node) => node.textContent);

/** The width rule a wide table (800 CSS px) gives this table cell. */
const shareOf = (td: Element | null): string =>
  ruleFor(td)
    .split('\n')
    .filter((block) => /@container \((?:width >=|min-width:) ?800px\)/.test(block))
    .join('\n');

/** The observers the mounted viewer started, told by hand: jsdom lays nothing out, so it resizes nothing. */
const resized = new Set<() => void>();

class ManualResizeObserver implements ResizeObserver {
  readonly #tell: () => void;
  constructor(callback: ResizeObserverCallback) {
    this.#tell = () => callback([], this);
  }
  observe(): void {
    resized.add(this.#tell);
  }
  unobserve(): void {
    resized.delete(this.#tell);
  }
  disconnect(): void {
    resized.delete(this.#tell);
  }
}
vi.stubGlobal('ResizeObserver', ManualResizeObserver);

// The viewer measures on the next frame: the tests draw that frame themselves.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
});
afterEach(() => {
  vi.useRealTimers();
  resized.clear();
});

/**
 * Lays the mounted table out by hand, `room` px of box and one held piece of
 * `pieceWidth`: the table is as wide as its other columns (600 px) plus the
 * piece while it is held.
 */
function layOutTable(room: number, pieceWidth: number) {
  const frame = screen.getByTestId('audit-log-table-frame');
  const table = within(frame).getByRole('table');
  const piece = heldPieces(table)[0] as HTMLElement;
  // The hold is a container rule, which jsdom does not apply: this table is wide enough for it.
  piece.style.display = 'inline-block';
  piece.getBoundingClientRect = () => ({ width: pieceWidth }) as DOMRect;
  table.getBoundingClientRect = () => ({ width: 600 + (heldPieces(table).includes(piece) ? pieceWidth : 0) }) as DOMRect;
  return {
    /** The table changed size: the viewer measures it on the next frame. */
    measure(next = room): void {
      frame.getBoundingClientRect = () => ({ width: next }) as DOMRect;
      act(() => {
        for (const tell of resized) tell();
        vi.advanceTimersToNextFrame();
      });
    },
  };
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
  it('splits the line into the lead, the last name word and " · ROLE"', () => {
    expect(actorLineParts('Ivy Relief · SUPERADMIN')).toEqual({ lead: 'Ivy ', word: 'Relief', role: ' · SUPERADMIN' });
    expect(actorLineParts('Maria Aparecida dos Santos Albuquerque · FINANCIAL')).toEqual({
      lead: 'Maria Aparecida dos Santos ',
      word: 'Albuquerque',
      role: ' · FINANCIAL',
    });
    expect(actorLineParts('Cher · OWNER')).toEqual({ lead: '', word: 'Cher', role: ' · OWNER' });
    expect(actorLineParts('System')).toEqual({ lead: 'System', word: '', role: '' });
  });

  it('holds every last word, however long, as the hold always did', () => {
    // No cap on the piece's length: a cap let go of pieces that fit (a
    // hyphenated surname, a 25-character email) and dropped the role alone
    // under them. Whether a piece fits is the laid-out table's question
    // (releaseHeldLines), never the label's.
    for (const [label, word] of [
      ['Ana Carolina Souza-Vasconcelos · FINANCIAL', 'Souza-Vasconcelos'],
      ['gerente.loja@pizzaria.com · MANAGER', 'gerente.loja@pizzaria.com'],
      ['contato@restaurantebomsabor.com.br · FINANCIAL', 'contato@restaurantebomsabor.com.br'],
      ['Luiza Wolfeschlegelsteinhausenbergerdorff · FINANCIAL', 'Wolfeschlegelsteinhausenbergerdorff'],
    ]) {
      expect(actorLineParts(label ?? '').word).toBe(word);
    }
  });

  it('keeps the word\'s last three characters with the role, never half a surrogate pair', () => {
    expect(heldWordParts('Souza-Vasconcelos')).toEqual({ head: 'Souza-Vasconce', tail: 'los' });
    expect(heldWordParts('Ana')).toEqual({ head: '', tail: 'Ana' });
    expect(heldWordParts('Li')).toEqual({ head: '', tail: 'Li' });
    // Three code points: the woman, the joiner and the cook, never one half of a pair.
    expect(heldWordParts('Chef\u{1F469}\u200D\u{1F373}')).toEqual({ head: 'Chef', tail: '\u{1F469}\u200D\u{1F373}' });
    expect(heldWordParts('Zoë😀😀')).toEqual({ head: 'Zo', tail: 'ë😀😀' });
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
      const nodes = heldPieces(container).map((node) => node.textContent ?? '');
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
    const held = heldPieces(actor)[0] ?? null;
    expect(held?.textContent).toBe('Relief · SUPERADMIN');
    expect(actor.textContent).toBe('Ivy Relief · SUPERADMIN');
    expect(screen.getByTestId('audit-log-table-frame').contains(actor)).toBe(true);
    // jsdom does not lay out container queries, so the rule itself is read.
    // The held piece is text, so its edge is in rem: keyed at the 800 CSS px
    // wide edge, it held "removido · SUPERADMIN" on an 848 px table at a 20 px
    // root and pushed the table sideways where the host's own column fit.
    const rule = ruleFor(held);
    expect(rule).toMatch(HELD_FROM_50REM);
    expect(rule).not.toMatch(/@container \((?:width >=|min-width:) ?800px\)/);
  });

  it('draws a one-word 34-character email held to its role, ready to break inside the word', async () => {
    mountViewer({ actorWithAction: true, entry: { actorName: 'contato@restaurantebomsabor.com.br', actorRole: 'FINANCIAL' } });
    const actor = await screen.findByTestId('audit-log-actor-a1');
    const [held] = heldPieces(actor);
    expect(actor.textContent).toBe('contato@restaurantebomsabor.com.br · FINANCIAL');
    // Held as on main: the whole word and the role, one piece.
    expect(held?.textContent).toBe('contato@restaurantebomsabor.com.br · FINANCIAL');
    expect(ruleFor(held ?? null)).toMatch(HELD_FROM_50REM);
    // Nothing is released until the laid-out table says it does not fit.
    expect(unbreakable(actor)).toEqual([]);
    expect(ruleFor(actor)).not.toMatch(/overflow-wrap:\s*anywhere/);
    // Released, the line may break inside a word and the word's head wraps,
    // while its last three characters stay with " · FINANCIAL" in one piece.
    const laidOut = layOutTable(906, 382);
    laidOut.measure();
    expect(heldPieces(actor)).toEqual([]);
    expect(unbreakable(actor)).toEqual(['.br · FINANCIAL']);
    expect(ruleFor(actor)).toMatch(/overflow-wrap:\s*anywhere/);
    expect(actor.textContent).toBe('contato@restaurantebomsabor.com.br · FINANCIAL');
  });

  it('draws a short last name word held to its role, its head unbroken until released', async () => {
    mountViewer({ actorWithAction: true });
    const actor = await screen.findByTestId('audit-log-actor-a1');
    const [held] = heldPieces(actor);
    expect(actor.textContent).toBe('Ivy Relief · SUPERADMIN');
    expect(held?.textContent).toBe('Relief · SUPERADMIN');
    expect(unbreakable(actor)).toEqual([]);
    expect(ruleFor(held ?? null)).toMatch(HELD_FROM_50REM);
    layOutTable(906, 382).measure();
    expect(unbreakable(actor)).toEqual(['ief · SUPERADMIN']);
  });

  it('releases and holds again on the same elements, as the table loses and gains room', async () => {
    mountViewer({ actorWithAction: true });
    const actor = await screen.findByTestId('audit-log-actor-a1');
    const [held] = heldPieces(actor);
    const laidOut = layOutTable(1066, 382);
    laidOut.measure();
    expect(heldPieces(actor)[0]).toBe(held);
    laidOut.measure(906);
    expect(heldPieces(actor)).toEqual([]);
    expect(actor.contains(held ?? null)).toBe(true);
    laidOut.measure(1066);
    expect(heldPieces(actor)[0]).toBe(held);
  });

  it('draws a label with no role as plain text, as before', async () => {
    mountViewer({ actorWithAction: true, entry: { actorName: null, actorRole: null, actorUserId: null } });
    const cell = await screen.findByTestId('audit-log-actor-a1');
    expect(cell.textContent).toBe('System');
    // Text alone: no line, no held piece.
    expect(cell.children).toHaveLength(0);
  });

  it('gives the merged column a 30% share of a wide table on its cell, never a floor', async () => {
    mountViewer({ actorWithAction: true });
    const stack = await screen.findByTestId('audit-log-actor-action-a1');
    const rule = shareOf(stack.closest('td'));
    // jsdom lays out no table, so the rule is read. The share is the width of
    // the table cell that holds the column, which the table gives back before
    // it scrolls sideways; a min-width on the cell's content cannot shrink, so
    // once the other columns' own minimums grow (a 20 px root font) it forces
    // the table past its box. A max-width would cap the column, not share it.
    expect(rule).toMatch(/[{;]\s*width:\s*30%/);
    expect(rule).not.toMatch(/[{;]\s*(min|max)-width:/);
  });

  it('reaches the cell with its share when a clickable row wraps the cell content', async () => {
    mountViewer({ actorWithAction: true, clickableRows: true });
    const stack = await screen.findByTestId('audit-log-actor-action-a1');
    const td = stack.closest('td');
    // The row click puts a box of its own between the cell and the stack.
    expect(stack.parentElement).not.toBe(td);
    expect(shareOf(td)).toMatch(/[{;]\s*width:\s*30%/);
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
    const kept = heldPieces(document.querySelector('td[data-col-id="change"]'));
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
    expect(heldPieces(change)).toEqual([]);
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

describe('releasing the holds a table cannot fit', () => {
  /**
   * A table's lines, laid out by hand: the table is as wide as its fixed
   * columns plus the widest piece still held, as a table sizes a column from
   * its longest unbreakable piece.
   */
  function layout(frameWidth: number, pieces: { width: number; holds?: boolean }[]) {
    const released = pieces.map(() => false);
    const lines: HeldLine[] = pieces.map(({ width, holds = true }, at) => ({
      width: () => (holds ? width : null),
      release: (next) => {
        released[at] = next;
      },
    }));
    const overflows = (room: number) => (): boolean => {
      const held = pieces.filter((piece, at) => (piece.holds ?? true) && !released[at]);
      return 600 + Math.max(0, ...held.map((piece) => piece.width)) > room;
    };
    const measure = (room = frameWidth): void => releaseHeldLines(overflows(room), lines);
    return { measure, released };
  }

  it('holds every piece while the table fits', () => {
    const { measure, released } = layout(940, [{ width: 300 }, { width: 340 }]);
    measure();
    expect(released).toEqual([false, false]);
  });

  it('lets go of the widest pieces first, and only until the table fits', () => {
    // 906 px of frame: 600 of other columns leaves 306 for the widest held piece.
    const { measure, released } = layout(906, [{ width: 250 }, { width: 382 }, { width: 339 }, { width: 300 }]);
    measure();
    expect(released).toEqual([false, true, true, false]);
  });

  it('holds them all again once the table has room', () => {
    const { measure, released } = layout(906, [{ width: 250 }, { width: 382 }]);
    measure();
    expect(released).toEqual([false, true]);
    measure(1066);
    expect(released).toEqual([false, false]);
  });

  it('leaves a piece that is not holding (a table under 50rem) as it is', () => {
    const { measure, released } = layout(700, [{ width: 382, holds: false }]);
    measure();
    expect(released).toEqual([false]);
  });

  it('never lets go of a piece that is not holding, in a table that cannot fit at all', () => {
    const { measure, released } = layout(590, [{ width: 382, holds: false }, { width: 150 }]);
    measure();
    expect(released).toEqual([false, true]);
  });
});
