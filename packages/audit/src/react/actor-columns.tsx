/**
 * Who did what, as the trail's grid lays it out: the actor's column, the
 * merged "actor over action" column, the change cell's whole tokens, and the
 * saved views read through the merged column.
 *
 * Apart from `grid-config.tsx` so the grid's declarations stay readable; the
 * column list itself is still built there, in `auditColumns`.
 */
import type { JSX, ReactNode } from 'react';

import { Stack } from '@12-apps/ui/layout/Stack';
import { InlineText } from '@12-apps/ui/typography/InlineText';
import { KeepTogether } from '@12-apps/ui/typography/KeepTogether';
import { Text } from '@12-apps/ui/typography/Text';
import type {
  DataViewColumn,
  DataViewState,
  SavedViewSummary,
} from '@12-apps/ui/data-display/DataViews';

import type { AuditRow } from './grid-rows';
import { useHeldRole } from './held-roles';
import { DEFAULT_ACTOR_ACTION_HEADER } from './en-US';
import type { AuditLabels } from './labels';

/** The actor column's id. With {@link AuditColumnOptions.actorWithAction} it also carries the action. */
export const AUDIT_ACTOR_COLUMN = 'actor';

/** The action column's id, declared only while the action is a column of its own. */
export const AUDIT_ACTION_COLUMN = 'action';

/**
 * The table's width, in CSS px, from which the merged column takes its share
 * of the table (the role's hold has its own edge, {@link HOLD_ROLE_FROM}).
 *
 * A container query on the trail's own box, never the viewport: the table sits
 * beside a host's sidebar, so the screen's width says nothing about the
 * table's. Measured in the origin host at a 1280 screen: at a 16 px root, 974
 * px of table at its smallest type, 940 at the default and 906 at its largest;
 * at a 20 px root, 887 at the default and 848 at the largest, the narrowest
 * desktop table and so the bound the edge must stay under. At 1024 the table is
 * about 650 to 720. 800 sits between the two, so every desktop table gets the
 * share and a narrower one (or a phone) sizes the column as any text does.
 * The hold starts at 50rem, which is 800 px only at a 16 px root: at a 14 px
 * root it starts at 700 px, below this edge.
 *
 * CSS px, never rem, because a larger root font moves the two the opposite
 * way: the host's sidebar and padding grow with it, so the table gets narrower
 * in px, while a rem edge gets wider (50rem is 1000 px at a 20 px root). Keyed
 * in rem, the edge passed both 887 and 848 and switched the wide layout off on
 * desktop tables a host keyed in px still laid out wide.
 */
const AUDIT_WIDE_TABLE_PX = 800;

/**
 * The merged column's share of a wide table, set as the width of its cells.
 *
 * A share the table can give back, never a floor. A table lays a column with
 * a percentage width out at that share while there is room, and narrows it
 * down to its words' own minimum before it scrolls sideways. A floor on the
 * cell's content cannot narrow: once the other columns' minimums grow (a 20 px
 * root font), it pushes the table past its box. A long action or Change cannot
 * widen the column past its share either, so the action folds under the actor
 * as it did in the origin host's own two-line column of 30%, and every action
 * that held one line there holds it here.
 */
const ACTOR_ACTION_SHARE = '30%';

/**
 * The table's width, in design px, from which the actor's last name word is held to
 * " · ROLE" (see {@link actorLineParts}).
 *
 * It moves with the type (50rem), unlike {@link AUDIT_WIDE_TABLE_PX}, because the question is whether
 * the held piece's own text, which grows with the root font, fits the column
 * beside the others' minimums. Measured in the origin host at a 1280 screen:
 * at a 16 px root the table is 906 to 974 px (56.6 to 60.9rem) and holds it
 * with no row taller than without; at a 20 px root it is 848 to 926 px (42.4
 * to 46.3rem), and the held piece widened the column past the table's box.
 * 50rem (800 px at 16 px, 1000 px at 20 px) sits between them with about
 * 6.6rem (106 px) to spare below the narrowest 16 px table, so a classic
 * scrollbar (15 to 17 px) or a 110% zoom still holds it, and 3.7rem above the
 * widest 20 px one.
 */
const HOLD_ROLE_FROM = 800;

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
 * The actor's "Name · ROLE" line, split where the role is held: the lead, the
 * name's last word, and " · ROLE".
 *
 * On a table wide enough for it (`HOLD_ROLE_FROM`) the role never drops alone
 * under the name: the last word of the name goes with it. Only that piece is
 * held, never the whole line, so a long name still wraps at its own spaces.
 * A label with no role ("System", a bare name) has no word and no role, and is
 * drawn as it is.
 */
export function actorLineParts(label: string): { lead: string; word: string; role: string } {
  const role = label.lastIndexOf(' · ');
  if (role < 0) return { lead: label, word: '', role: '' };
  const name = label.slice(0, role);
  const lastWord = name.lastIndexOf(' ') + 1;
  return { lead: name.slice(0, lastWord), word: name.slice(lastWord), role: label.slice(role) };
}

/** How many of the last word's characters a released piece keeps with the role. */
const HELD_TAIL_CHARS = 3;

/**
 * The last word split into the part a released line may break inside and the
 * tail that stays with " · ROLE", by character, never inside a surrogate pair.
 */
export function heldWordParts(word: string): { head: string; tail: string } {
  const chars = [...word];
  if (chars.length <= HELD_TAIL_CHARS) return { head: '', tail: word };
  const head = chars.slice(0, -HELD_TAIL_CHARS).join('');
  return { head, tail: word.slice(head.length) };
}

/** The room between an actor's lines, in spacing steps (2 px). */
const ACTOR_LINES_GAP = 0.25;

/** A cell's lines wrap inside their column on a device, where a cell is a row; in a web cell this changes nothing. */
const IN_COLUMN = { shrink: 1 } as const;

/** A device's actor line: only "· ROLE" is held, so the line breaks before the role and never inside it. */
function RoleHeldLine({ id, name, role }: { id: string; name: string; role: string }): JSX.Element {
  return (
    <Text variant="body" as="span" dataTestId={`audit-log-actor-${id}`}>
      {`${name} `}
      <KeepTogether held={role.length <= KEEP_WHOLE_MAX}>{role}</KeepTogether>
    </Text>
  );
}

/**
 * The actor's line with its role held (see {@link actorLineParts}).
 *
 * Released (the laid-out table has no room for the hold, `held-roles.ts`), the
 * name may break inside a word at the column's edge, the way an email or a long
 * surname has to. Only the word's head wraps: its tail and the role stay one
 * piece, so the role is never split and never alone on a line.
 */
function HeldActorLine({ row }: { row: AuditRow }): JSX.Element {
  const { released, roleAlone, lineRef } = useHeldRole();
  const { lead, word, role } = actorLineParts(row.actorLabel);
  if (roleAlone) return <RoleHeldLine id={row.id} name={lead + word} role={role.trimStart()} />;
  const { head, tail } = heldWordParts(word);
  return (
    <Text ref={lineRef} variant="body" as="span" wrapAnywhere={released} dataTestId={`audit-log-actor-${row.id}`}>
      {lead}
      <KeepTogether from={HOLD_ROLE_FROM} held={!released}>
        {head}
        <Text variant="body" as="span" noWrap={released}>
          <KeepTogether from={HOLD_ROLE_FROM} held={!released}>
            {tail}
            {role}
          </KeepTogether>
        </Text>
      </KeepTogether>
    </Text>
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
    <Text variant="caption" as="span" dataTestId={`audit-log-on-behalf-of-${row.id}`}>
      {row.onBehalfOfLabel}
    </Text>
  ) : null;
  return (
    <Stack gap={ACTOR_LINES_GAP} {...(keepRole ? null : IN_COLUMN)}>
      {keepRole && actorLineParts(row.actorLabel).role ? (
        <HeldActorLine row={row} />
      ) : (
        <Text variant="body" as="span" dataTestId={`audit-log-actor-${row.id}`}>
          {row.actorLabel}
        </Text>
      )}
      {caption}
    </Stack>
  );
}

/**
 * The actor over the action: one column, the actor's pair first, the action
 * under it in the cell's own type, as a column with no renderer has it.
 */
function ActorActionCell({ row }: { row: AuditRow }): JSX.Element {
  return (
    <Stack gap={ACTOR_LINES_GAP} {...IN_COLUMN} dataTestId={`audit-log-actor-action-${row.id}`}>
      <ActorCell row={row} keepRole />
      <InlineText dataTestId={`audit-log-action-${row.id}`}>{row.actionLabel}</InlineText>
    </Stack>
  );
}

/**
 * The longest piece of the change line held on one line: a token with a hyphen
 * ("req-1", "north-pier") or a short " · " part ("state: LIT").
 *
 * A hyphen and a space are break opportunities, so a narrow Change column
 * could leave "req-" over "1", or "state:" over "LIT", one word per line. A
 * held piece can widen the column only up to its own length, and this cap
 * keeps that close to the longest word a change line already holds unbroken
 * ("requestedBy:", "2026-12-12T06"), so the columns beside it keep their room
 * on the pages measured; a longer one (a UUID, an ISO stamp, a sentence, a
 * longer pair) keeps its breaks.
 */
const KEEP_WHOLE_MAX = 16;

/**
 * The characters a column of ids, actions or changes has room for on a device,
 * at the reader's own text size: every piece held on one line fits, as those
 * columns draw in the cell's own type, the one the room is counted in. A
 * browser's table widens a column to its words by itself and ignores this.
 */
export const AUDIT_WORD_CHARS = KEEP_WHOLE_MAX;

/**
 * The same for the actor's column. Not the letter count of the longest held
 * role ("· " and 14 letters, {@link KEEP_WHOLE_MAX}): the room is counted at
 * 0.6 em of the grid cell's own type, 13 px, while the actor's line is drawn at
 * the body size, 16 px, and a role is in capitals, wider than 0.6 em. The same
 * room holds a surname of 16 letters.
 */
const AUDIT_ACTOR_CHARS = 23;

/** A short token with a hyphen inside it, which the change cell keeps on one line. */
export function keepsWhole(token: string): boolean {
  return token.length <= KEEP_WHOLE_MAX && /\S-\S/.test(token);
}

/** A short "field: value" pair (one " · " part of the line), held on one line. */
function keepsPair(part: string): boolean {
  return part.length <= KEEP_WHOLE_MAX && /\S\s\S/.test(part);
}

/** One " · " part of the change line, held whole or with its short hyphenated tokens held. */
function changePart(part: string, key: number): ReactNode {
  if (keepsPair(part)) return <KeepTogether key={key}>{part}</KeepTogether>;
  if (!part.split(/\s+/).some(keepsWhole)) return part;
  return part
    .split(/(\s+)/)
    .map((token, index) =>
      keepsWhole(token) ? <KeepTogether key={`${key}-${index}`}>{token}</KeepTogether> : token,
    );
}

/**
 * The Change cell's content with the merged column: the diff line, its
 * short pairs and short hyphenated tokens held whole.
 *
 * A line with nothing to hold comes back as the plain string (and an empty one
 * as ""), exactly what the grid would draw from the accessor.
 */
export function changeContent(text: string): ReactNode {
  const parts = text.split(/( · )/);
  const held = (part: string): boolean => keepsPair(part) || part.split(/\s+/).some(keepsWhole);
  if (!parts.some(held)) return text;
  return <InlineText>{parts.map((part, index) => changePart(part, index))}</InlineText>;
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
    minChars: AUDIT_ACTOR_CHARS,
    widthFrom: { from: `px(${AUDIT_WIDE_TABLE_PX})`, size: ACTOR_ACTION_SHARE },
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
    minChars: AUDIT_ACTOR_CHARS,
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
