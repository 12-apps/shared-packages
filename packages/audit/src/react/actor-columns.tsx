/**
 * Who did what, as the trail's grid lays it out: the actor's column, the
 * merged "actor over action" column, the change cell's whole tokens, and the
 * saved views read through the merged column.
 *
 * Apart from `grid-config.tsx` so the grid's declarations stay readable; the
 * column list itself is still built there, in `auditColumns`.
 */
import type { JSX } from 'react';

import { Box } from '@12-apps/ui/mui/Box';
import { Stack } from '@12-apps/ui/mui/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import type {
  DataViewColumn,
  DataViewState,
  SavedViewSummary,
} from '@12-apps/ui/data-display/DataViews';

import type { AuditRow } from './grid-rows';
import { DEFAULT_LABELS, type AuditLabels } from './labels';

/** The actor column's id. With {@link AuditColumnOptions.actorWithAction} it also carries the action. */
export const AUDIT_ACTOR_COLUMN = 'actor';

/** The action column's id, declared only while the action is a column of its own. */
export const AUDIT_ACTION_COLUMN = 'action';

/**
 * The table's width, in CSS px, from which the actor's "Name · ROLE" keeps to
 * one line when the action rides under it.
 *
 * A container query on the trail's own box, never the viewport: the table sits
 * beside a host's sidebar, so the screen's width says nothing about the
 * table's. Measured in the origin host at a 1280 screen: 974 px of table at its
 * smallest type, 940 at the default and 906 at its largest (848 with a 20 px
 * browser font); at 1024 it is about 650 to 720. 800 sits between the two, so
 * every desktop table keeps the pair on a line and a narrower one (or a phone)
 * lets it wrap rather than push the table sideways.
 */
export const AUDIT_WIDE_TABLE_PX = 800;

/** How the trail's columns are laid out. */
export interface AuditColumnOptions {
  /**
   * ONE column for who did what: the actor (and the "on behalf of" line) over
   * the action, under the actor's id and the header `labels.columnActorAction`.
   * Off by default, which keeps the two columns a host has today.
   *
   * One column less is room the others need: on a desktop table the
   * "Name · ROLE" line stays whole and the action wraps under it, instead of
   * two narrow columns each folding their words. A saved view that named the
   * two columns opens with this one (see {@link auditViewColumns}).
   */
  actorWithAction?: boolean;
}

/**
 * The ACTOR cell: the attribution pair, as two lines naming both people.
 *
 * A `cell` renderer rather than a plain accessor because this is the one column
 * whose value is two facts. Both are on the row already (see `grid-rows.ts`),
 * so the export reads them from the row, never from this cell.
 *
 * `keepWhole` holds "Name · ROLE" on one line on a desktop-wide table, so the
 * role never drops under the name while the table has the room. Below
 * {@link AUDIT_WIDE_TABLE_PX} it wraps as any text does, so a narrow table or a
 * phone never scrolls for it.
 */
function ActorCell({ row, keepWhole = false }: { row: AuditRow; keepWhole?: boolean }): JSX.Element {
  return (
    <Stack spacing={0.25}>
      <Text variant="body" as="span" data-testid={`audit-log-actor-${row.id}`}>
        {keepWhole ? (
          <Box
            component="span"
            data-audit-keep-whole=""
            sx={{ [`@container (min-width: ${AUDIT_WIDE_TABLE_PX}px)`]: { whiteSpace: 'nowrap' } }}
          >
            {row.actorLabel}
          </Box>
        ) : (
          row.actorLabel
        )}
      </Text>
      {row.onBehalfOfLabel ? (
        <Text variant="caption" as="span" data-testid={`audit-log-on-behalf-of-${row.id}`}>
          {row.onBehalfOfLabel}
        </Text>
      ) : null}
    </Stack>
  );
}

/** The actor over the action: one column, the actor's pair first, the action under it. */
function ActorActionCell({ row }: { row: AuditRow }): JSX.Element {
  return (
    <Stack spacing={0.25} data-testid={`audit-log-actor-action-${row.id}`}>
      <ActorCell row={row} keepWhole />
      {/* The cell's own type, as the action column has it: the action is the
          second line, so it stays the smaller one under the actor's pair. */}
      <Box component="span" data-testid={`audit-log-action-${row.id}`}>
        {row.actionLabel}
      </Box>
    </Stack>
  );
}

/**
 * The longest token kept whole at a hyphen: "req-1", "e2e-waiter", a slug.
 *
 * A hyphen is a break opportunity, so a column wrapping "approvedRequestId:
 * req-1" could leave "req-" on one line and "1" on the next. A token this
 * short always fits a column's line, so it is held together; a longer one (a
 * UUID, an ISO stamp) keeps its break, or it would push the table sideways.
 */
const KEEP_WHOLE_MAX = 16;

/** A short token with a hyphen inside it, which the change cell keeps on one line. */
export function keepsWhole(token: string): boolean {
  return token.length <= KEEP_WHOLE_MAX && /\S-\S/.test(token);
}

/** The ALTERATION cell: the diff line, its short hyphenated tokens held whole. */
export function ChangeCell({ text }: { text: string }): JSX.Element {
  return (
    <>
      {text.split(/(\s+)/).map((part, index) =>
        keepsWhole(part) ? (
          <Box component="span" key={index} data-audit-keep-whole="" sx={{ whiteSpace: 'nowrap' }}>
            {part}
          </Box>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** The merged column: the actor's id, so a saved view that showed the actor shows the pair. */
export function actorActionColumn(labels: AuditLabels): DataViewColumn<AuditRow> {
  return {
    id: AUDIT_ACTOR_COLUMN,
    header: labels.columnActorAction ?? DEFAULT_LABELS.columnActorAction ?? labels.columnActor,
    enableSort: false,
    // The column's text, for a client-side grid's search and for a host that
    // reads a column's value. This grid runs in server mode, where the search is
    // the endpoint's `q` and the export is `auditExportColumns`: neither reads
    // this, and both keep the actor, the subject and the action apart.
    accessor: (row) => [row.actorLabel, row.onBehalfOfLabel, row.actionLabel].filter(Boolean).join(' '),
    searchable: true,
    cell: ({ row }) => <ActorActionCell row={row} />,
  };
}

/** The actor alone, as its own column. */
export function actorColumn(labels: AuditLabels): DataViewColumn<AuditRow> {
  return {
    id: AUDIT_ACTOR_COLUMN,
    header: labels.columnActor,
    enableSort: false,
    // Both halves of the pair, so a client-side grid's search reaches "who did
    // the screen claim to be" too (server mode searches through `q`).
    accessor: (row) =>
      row.onBehalfOfLabel ? `${row.actorLabel} ${row.onBehalfOfLabel}` : row.actorLabel,
    searchable: true,
    cell: ({ row }) => <ActorCell row={row} />,
  };
}

/**
 * A stored column list, as the merged column reads it: the action's id becomes
 * the actor's, at its first place, never twice.
 *
 * A saved view stores the ids it showed (`visibleColumns`) and their order, and
 * the grid hides every hideable column a view does not name. A view saved with
 * two columns names `actor` and `action`; one that hid the actor names only
 * `action`. Read as they are, the first would show the pair once and the second
 * would show neither the actor nor the action. Each id in `aliases` is read as
 * the actor's too, for a host that stored the pair under an id of its own.
 */
export function auditViewColumns(
  ids: readonly string[],
  aliases: readonly string[] = [],
): string[] {
  const merged = new Set([AUDIT_ACTION_COLUMN, ...aliases]);
  const out: string[] = [];
  for (const id of ids) {
    const next = merged.has(id) ? AUDIT_ACTOR_COLUMN : id;
    if (!out.includes(next)) out.push(next);
  }
  return out;
}

/** A list of ids from stored JSON, or nothing when it is not one. */
const idList = (value: unknown): string[] | undefined =>
  Array.isArray(value) && value.every((id) => typeof id === 'string') ? value : undefined;

/**
 * The saved views as the merged column reads them: each view's visible columns
 * and order through {@link auditViewColumns}. A view whose stored state is not
 * that shape is returned as it came: the grid's own coercion answers for it.
 */
export function auditViewsWithActorAction(
  views: readonly SavedViewSummary[],
  aliases: readonly string[] = [],
): SavedViewSummary[] {
  return views.map((view) => {
    const state = view.state as Partial<DataViewState> | null | undefined;
    const visible = idList(state?.visibleColumns);
    const order = idList(state?.order);
    if (!state || (!visible && !order)) return view;
    return {
      ...view,
      state: {
        ...(state as DataViewState),
        ...(visible ? { visibleColumns: auditViewColumns(visible, aliases) } : {}),
        ...(order ? { order: auditViewColumns(order, aliases) } : {}),
      },
    };
  });
}
