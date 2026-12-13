/**
 * Who did what, as the trail's grid lays it out: the actor's column, the
 * merged "actor over action" column, the change cell's whole tokens, and the
 * saved views read through the merged column.
 *
 * Apart from `grid-config.tsx` so the grid's declarations stay readable; the
 * column list itself is still built there, in `auditColumns`.
 */
import type { JSX, ReactNode } from 'react';
import type { Theme } from '@12-apps/ui/mui/styles';

import { Box } from '@12-apps/ui/mui/Box';
import { Stack } from '@12-apps/ui/mui/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import { rem } from '@12-apps/ui/tokens';
import type {
  DataViewColumn,
  DataViewState,
  SavedViewSummary,
} from '@12-apps/ui/data-display/DataViews';

import type { AuditRow } from './grid-rows';
import { DEFAULT_ACTOR_ACTION_HEADER } from './en-US';
import type { AuditLabels } from './labels';

/** The actor column's id. With {@link AuditColumnOptions.actorWithAction} it also carries the action. */
export const AUDIT_ACTOR_COLUMN = 'actor';

/** The action column's id, declared only while the action is a column of its own. */
export const AUDIT_ACTION_COLUMN = 'action';

/**
 * The table's width, in design px (written as rem, so it follows the reader's
 * type size), from which the merged column holds its room and the actor's
 * role stays beside the name.
 *
 * A container query on the trail's own box, never the viewport: the table sits
 * beside a host's sidebar, so the screen's width says nothing about the
 * table's. Measured in the origin host at a 1280 screen: 974 px of table at its
 * smallest type, 940 at the default and 906 at its largest; at 1024 it is
 * about 650 to 720. 800 sits between the two, so every desktop table gets the
 * rule and a narrower one (or a phone) wraps as any text does.
 */
const AUDIT_WIDE_TABLE_PX = 800;

/** The container query for a desktop-wide table, in the theme's rem. */
const wideTable = (theme: Theme): string =>
  `@container (min-width: ${rem(theme, AUDIT_WIDE_TABLE_PX)})`;

/**
 * The merged column's floor on a wide table, as a share of the table's width.
 *
 * A floor, not a width: the column never gets less than this share, so a long
 * Alteração cannot take the room the action needs for its line, and it still
 * grows past it when the other columns leave room (a one-row search keeps the
 * whole "Name · ROLE" line). 30% of the table, less the cell's padding, is the
 * share the origin host's own two-line column had, so every action that held
 * one line there holds it here.
 */
const ACTOR_ACTION_SHARE_CQI = 30;
const CELL_PADDING_PX = 32;

/**
 * A line that wraps to the column and never widens it: on a wide table its
 * own length is left out of the column's sizing (`contain: inline-size`), so
 * the column is the floor below or the actor's line, and a long action or
 * "on behalf of" line folds under it as it did in a column of 30%.
 */
const followsTheColumn = (theme: Theme) => ({
  [wideTable(theme)]: { contain: 'inline-size' },
});

/** How the trail's columns are laid out. */
export interface AuditColumnOptions {
  /**
   * ONE column for who did what: the actor (and the "on behalf of" line) over
   * the action, under the actor's id and the header `labels.columnActorAction`.
   * Off by default, which keeps the two columns a host has today, cell for
   * cell.
   *
   * One column less is room the others need: on a desktop table the action
   * wraps under the actor instead of two narrow columns each folding their
   * words. A saved view that named the two columns opens with this one (see
   * {@link auditViewColumnsWithActorAction}).
   */
  actorWithAction?: boolean;
}

/**
 * The actor's "Name · ROLE" line, its last name word held to " · ROLE".
 *
 * On a wide table the role never drops alone under the name: the last word of
 * the name goes with it. Only that piece is held, never the whole line, so a
 * long name still wraps at its own spaces and cannot push the table sideways.
 * A label with no role ("System", a bare name) is drawn as it is.
 */
export function actorLineParts(label: string): { lead: string; held: string } {
  const role = label.lastIndexOf(' · ');
  if (role < 0) return { lead: label, held: '' };
  const name = label.slice(0, role);
  const lastWord = name.lastIndexOf(' ') + 1;
  return { lead: name.slice(0, lastWord), held: label.slice(lastWord) };
}

function ActorLine({ label }: { label: string }): JSX.Element {
  const { lead, held } = actorLineParts(label);
  if (!held) return <>{label}</>;
  return (
    <>
      {lead}
      <Box
        component="span"
        data-audit-keep-whole=""
        sx={(theme) => ({ [wideTable(theme)]: { whiteSpace: 'nowrap' } })}
      >
        {held}
      </Box>
    </>
  );
}

/**
 * The ACTOR cell: the attribution pair, as two lines naming both people.
 *
 * A `cell` renderer rather than a plain accessor because this is the one column
 * whose value is two facts. Both are on the row already (see `grid-rows.ts`),
 * so the export reads them from the row, never from this cell.
 *
 * `keepRole` holds the role to the name's last word on a wide table (see
 * {@link actorLineParts}); the two-column layout draws the line as it always
 * did.
 */
function ActorCell({ row, keepRole = false }: { row: AuditRow; keepRole?: boolean }): JSX.Element {
  const caption = row.onBehalfOfLabel ? (
    <Text variant="caption" as="span" data-testid={`audit-log-on-behalf-of-${row.id}`}>
      {row.onBehalfOfLabel}
    </Text>
  ) : null;
  return (
    <Stack spacing={0.25}>
      <Text variant="body" as="span" data-testid={`audit-log-actor-${row.id}`}>
        {keepRole ? <ActorLine label={row.actorLabel} /> : row.actorLabel}
      </Text>
      {row.onBehalfOfLabel && keepRole ? (
        // A flex box, so the wrapper adds no line of the cell's own type
        // around the smaller caption.
        <Box component="span" sx={(theme) => ({ display: 'flex', ...followsTheColumn(theme) })}>
          {caption}
        </Box>
      ) : (
        caption
      )}
    </Stack>
  );
}

/** The actor over the action: one column, the actor's pair first, the action under it. */
function ActorActionCell({ row }: { row: AuditRow }): JSX.Element {
  return (
    <Stack
      spacing={0.25}
      data-testid={`audit-log-actor-action-${row.id}`}
      data-audit-actor-action-floor=""
      sx={(theme) => ({
        [wideTable(theme)]: {
          minWidth: `calc(${ACTOR_ACTION_SHARE_CQI}cqi - ${rem(theme, CELL_PADDING_PX)})`,
        },
      })}
    >
      <ActorCell row={row} keepRole />
      {/* The cell's own type, as the action column has it: the action is the
          second line, so it stays the smaller one under the actor's pair. */}
      <Box component="span" data-testid={`audit-log-action-${row.id}`} sx={followsTheColumn}>
        {row.actionLabel}
      </Box>
    </Stack>
  );
}

/**
 * The longest token of the change line held whole at a hyphen: "req-1",
 * "e2e-waiter", a slug.
 *
 * A hyphen and a space are break opportunities, so a narrow Alteração could
 * leave "req-" over "1", or "status:" over "PAID", one word per line. A piece
 * this short always fits a column's line, so it is held together, and the
 * table gives the column the room for it; a longer one (a UUID, an ISO stamp,
 * a sentence) keeps its breaks, or it would push the table sideways.
 */
const KEEP_WHOLE_MAX = 16;

/**
 * The longest " · " part of the change line held whole: a short "field: value"
 * pair ("status: PAID", "approverName: 1a099fca"). About 160 px at the
 * largest type, under the narrowest Alteração a wide table gives.
 */
const KEEP_PAIR_MAX = 24;

/** A short token with a hyphen inside it, which the change cell keeps on one line. */
export function keepsWhole(token: string): boolean {
  return token.length <= KEEP_WHOLE_MAX && /\S-\S/.test(token);
}

/** A short "field: value" pair (one " · " part of the line), held on one line. */
function keepsPair(part: string): boolean {
  return part.length <= KEEP_PAIR_MAX && /\S\s\S/.test(part);
}

const Held = ({ children }: { children: string }): JSX.Element => (
  <Box component="span" data-audit-keep-whole="" sx={{ whiteSpace: 'nowrap' }}>
    {children}
  </Box>
);

/** One " · " part of the change line, held whole or with its short hyphenated tokens held. */
function changePart(part: string, key: number): ReactNode {
  if (keepsPair(part)) return <Held key={key}>{part}</Held>;
  if (!part.split(/\s+/).some(keepsWhole)) return part;
  return part
    .split(/(\s+)/)
    .map((token, index) => (keepsWhole(token) ? <Held key={`${key}-${index}`}>{token}</Held> : token));
}

/**
 * The ALTERATION cell's content with the merged column: the diff line, its
 * short pairs and short hyphenated tokens held whole.
 *
 * A line with nothing to hold comes back as the plain string (and an empty one
 * as ""), exactly what the grid would draw from the accessor.
 */
export function changeContent(text: string): ReactNode {
  const parts = text.split(/( · )/);
  const held = (part: string): boolean => keepsPair(part) || part.split(/\s+/).some(keepsWhole);
  if (!parts.some(held)) return text;
  return <>{parts.map((part, index) => changePart(part, index))}</>;
}

/** The merged column: the actor's id, so a saved view that showed the actor shows the pair. */
export function actorActionColumn(labels: AuditLabels): DataViewColumn<AuditRow> {
  return {
    id: AUDIT_ACTOR_COLUMN,
    header: labels.columnActorAction ?? DEFAULT_ACTOR_ACTION_HEADER,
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
 * the actor's, once.
 *
 * A saved view stores the ids it showed (`visibleColumns`) and their order, and
 * the grid hides every hideable column a view does not name. A view saved with
 * two columns names `actor` and `action`; one that hid the actor names only
 * `action`. Read as they are, the first would show the pair once and the second
 * would show neither the actor nor the action. Each id in `aliases` is read as
 * the actor's too, for a host that stored the pair under an id of its own.
 *
 * The pair takes the place of the first of those ids the view SHOWS (`shown`,
 * the view's visible list; every id when it is not given), so an order that
 * put a hidden action first never moves the pair ahead of the columns the
 * reader sees before it. With none of them shown, the first one's place.
 */
export function auditViewColumnsWithActorAction(
  ids: readonly string[],
  aliases: readonly string[] = [],
  shown?: readonly string[],
): string[] {
  const merged = new Set([AUDIT_ACTOR_COLUMN, AUDIT_ACTION_COLUMN, ...aliases]);
  const members = ids.filter((id) => merged.has(id));
  const anchor = members.find((id) => !shown || shown.includes(id)) ?? members[0];
  const out: string[] = [];
  for (const id of ids) {
    const next = !merged.has(id) ? id : id === anchor ? AUDIT_ACTOR_COLUMN : null;
    if (next !== null && !out.includes(next)) out.push(next);
  }
  return out;
}

/** A list of ids from stored JSON, or nothing when it is not one. */
const idList = (value: unknown): string[] | undefined =>
  Array.isArray(value) && value.every((id) => typeof id === 'string') ? value : undefined;

/**
 * The saved views as the merged column reads them: each view's visible columns
 * and order through {@link auditViewColumnsWithActorAction}, the order placed by
 * what the view shows. Everything else in a view's state is kept as stored; a
 * view with neither list is returned as it came, for the grid's own coercion.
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
        ...(visible ? { visibleColumns: auditViewColumnsWithActorAction(visible, aliases) } : {}),
        ...(order ? { order: auditViewColumnsWithActorAction(order, aliases, visible) } : {}),
      },
    };
  });
}
