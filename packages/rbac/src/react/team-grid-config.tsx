import type { JSX, ReactNode } from 'react';

import { Chip } from '@12-apps/ui/data-display/Chip';
import type {
  DataViewColumn,
  DataViewQuery,
  DataViewSyncState,
  FilterFieldConfig,
} from '@12-apps/ui/data-display/DataViews';
import { Stack } from '@12-apps/ui/layout/Stack';
import type { ColorValue } from '@12-apps/ui/tokens';
import type { ExportColumn } from '@12-apps/ui/utils';

import type { TeamTableCopy } from './copy';
import { additionalRoleLabels, heldRoleLabels } from './held-roles';
import type { RbacLabels } from './labels';

/**
 * The roster grid's configuration — columns, filter facets, export columns and
 * the URL⇄query mapping — plus the per-row kebab. Pure config: the
 * `<DataViewsGrid>` render itself stays in `team-screen.tsx`.
 *
 * Everything here is parameterised by the host's copy and labels. That is not
 * ceremony: a facet's OPTION VALUES are wire values the backend parses
 * (`role_in=ADMIN`, `status_in=PENDING`) while its option LABELS are words a
 * person reads, and the origin host had them interleaved in one literal per
 * facet. Separating them is what lets the same grid serve a host that spells
 * `Ativo` and one that spells `Active` over the identical query string.
 */

/** A member's row status: enabled, soft-disabled, or a not-yet-accepted invite. */
export type MemberRowStatus = 'ENABLED' | 'DISABLED' | 'PENDING';

/**
 * A tenant staff member OR a pending accountless invite rendered as a roster
 * row. For a PENDING row `userId` is the synthetic `invite:<id>` key,
 * `inviteId` carries the real invite id (for cancel), and the role controls are
 * inert.
 */
export interface TeamRow extends Record<string, unknown> {
  userId: string;
  /** The base role, or the empty string for a host whose model has none. */
  role: string;
  email: string;
  name: string | null;
  /** Tenant custom roles this member holds, additive to their base role. */
  customRoles: string[];
  /**
   * EVERY role this person holds — the m:n, base included.
   *
   * This is the field to READ. `role` and `customRoles` describe how a
   * particular host's model is SHAPED, and a host whose people simply hold a
   * set of roles has no honest value for either: reducing two equal roles to
   * "one base plus a bag" picks a winner the model never named.
   *
   * The base's name appears twice when the tenant's own role of that name is
   * held too.
   */
  roles: string[];
  /**
   * The roles held beside the base that are the tenant's own, by name. Each
   * reads by that name, never by the word of a tier spelled the same. Absent
   * when the server does not say which roles are the tenant's own.
   */
  ownRoles?: readonly string[];
  status: MemberRowStatus;
  /** The pending-invite id for a PENDING row; null for real members. */
  inviteId: string | null;
}

/** The Chip colour token per row status (semantic, not per-theme literals). */
const STATUS_COLOR: Record<MemberRowStatus, ColorValue> = {
  ENABLED: 'success',
  DISABLED: 'danger',
  PENDING: 'warning',
};

/** The status labels in the fixed key order the facet and the cells share. */
function statusLabels(copy: TeamTableCopy): Record<MemberRowStatus, string> {
  return {
    ENABLED: copy.status.active,
    DISABLED: copy.status.disabled,
    PENDING: copy.status.pending,
  };
}

/**
 * The roster's filter facets: ONE unified roles multi-select over the base
 * SYSTEM roles plus the tenant's custom roles — matching a member on their base
 * role OR any custom role — and a status facet.
 *
 * @param systemRoles The assignable base roles, from the host's catalog. The
 * origin host hard-coded a seven-name `STAFF_ROLE_NAMES` array beside a catalog
 * that already listed them, which is a second source for the same fact.
 */
export function teamFields(
  systemRoles: readonly string[],
  customRoles: readonly string[],
  labels: RbacLabels,
  copy: TeamTableCopy,
): FilterFieldConfig<TeamRow>[] {
  const status = statusLabels(copy);
  return [
    {
      id: 'roles',
      label: copy.filters.roles,
      control: 'multiselect',
      searchEnabled: true,
      accessor: (row) => row.roles,
      options: [
        ...systemRoles.map((name) => ({ value: name, label: labels.roleLabel(name) })),
        ...customRoles.map((name) => ({ value: name, label: name })),
      ],
    },
    {
      id: 'status',
      label: copy.filters.status,
      control: 'multiselect',
      accessor: (row) => row.status,
      options: (Object.keys(status) as MemberRowStatus[]).map((key) => ({
        value: key,
        label: status[key],
      })),
    },
  ];
}

/** The list itself (emitted as REPEATED params), or undefined when empty. */
function listParam(values: string[] | undefined): string[] | undefined {
  return values && values.length > 0 ? values : undefined;
}

/**
 * Map the grid's query onto the roster's backend params. Omitted keys clear
 * their param from the URL rather than lingering as `?q=`.
 *
 * The two lists are REPEATED params (`?role_in=a&role_in=b`) rather than one
 * comma-joined value, because a custom role name is free-form and may contain a
 * comma — which would silently split one name into two filters.
 */
export function teamQueryToParams(
  query: DataViewQuery,
): Record<string, string | string[] | undefined> {
  const sort = query.sortBy[0];
  return {
    q: query.search || undefined,
    page: query.page > 1 ? String(query.page) : undefined,
    sort: sort && sort.dir ? `${sort.id}:${sort.dir}` : undefined,
    role_in: listParam(query.pills.roles),
    status_in: listParam(query.pills.status),
  };
}

/** The params the roster OWNS — everything else in the URL is somebody else's. */
const OWNED_PARAMS = ['q', 'page', 'sort', 'role_in', 'status_in'] as const;

/** The roster's query string for a URL, repeated keys preserved. */
export function teamSearch(params: URLSearchParams): string {
  const query = new URLSearchParams();
  for (const key of OWNED_PARAMS) {
    params
      .getAll(key)
      .filter(Boolean)
      .forEach((value) => query.append(key, value));
  }
  return query.toString();
}

/** The filter pills encoded in the URL. */
function teamPillsFromParams(params: URLSearchParams): Record<string, string[]> {
  const pills: Record<string, string[]> = {};
  const roles = params.getAll('role_in').filter(Boolean);
  if (roles.length > 0) pills.roles = roles;
  const status = params.getAll('status_in').filter(Boolean);
  if (status.length > 0) pills.status = status;
  return pills;
}

/**
 * Derive the URL-driven grid controls from the address bar, so a deep-linked
 * filtered roster is reflected on first render AND re-applied on later
 * same-route navigation (browser back/forward). Column visibility is not
 * URL-carried and is deliberately absent, so re-applying this never disturbs a
 * reader's hidden columns.
 */
export function teamSyncState(params: URLSearchParams): DataViewSyncState {
  const [sortField, sortDir] = (params.get('sort') ?? '').split(':');
  const sortBy: DataViewSyncState['sortBy'] =
    sortField && sortDir ? [{ id: sortField, dir: sortDir === 'desc' ? 'desc' : 'asc' }] : [];
  return { search: params.get('q') ?? '', pills: teamPillsFromParams(params), ranges: {}, sortBy };
}

export function teamExportColumns(
  labels: RbacLabels,
  copy: TeamTableCopy,
): ExportColumn<TeamRow>[] {
  const status = statusLabels(copy);
  return [
    { header: copy.exportHeaders.name, value: (row) => row.name ?? row.email },
    { header: copy.exportHeaders.email, value: (row) => row.email },
    { header: copy.exportHeaders.role, value: (row) => labels.roleLabel(row.role) },
    {
      header: copy.exportHeaders.customRoles,
      // Every role BUT the base, so a host with no base exports all of them
      // here rather than silently dropping the ones the bag never held.
      value: (row) => additionalRoleLabels(row, labels).join(', '),
    },
    { header: copy.exportHeaders.status, value: (row) => status[row.status] },
  ];
}

/**
 * The unified roles cell.
 *
 * Where the host's model HAS a base role, it is the filled chip and the
 * additive ones are outlined beside it — the hierarchy is real and the cell
 * shows it. Where it has none, every role is drawn the same, because inventing
 * a primary among equals would state a rank the model does not have.
 *
 * A PENDING invite shows only the role it WILL grant on signup, outlined — it
 * is not active yet, and a filled chip would say it was.
 */
function RolesCell({ row, labels }: { row: TeamRow; labels: RbacLabels }): JSX.Element {
  const pending = row.status === 'PENDING';
  const base = row.role === '' ? null : row.role;
  const rest = additionalRoleLabels(row, labels);
  return (
    <Stack direction="row" wrap gap={0.5}>
      {base !== null && (
        <Chip
          label={labels.roleLabel(base)}
          size="sm"
          variant={pending ? 'outlined' : 'filled'}
          color={pending ? 'neutral' : 'primary'}
        />
      )}
      {/* Two roles can read the same, so the label alone is no key. */}
      {rest.map((label, index) => (
        <Chip
          key={`${index}-${label}`}
          label={label}
          size="sm"
          variant="outlined"
          color="neutral"
        />
      ))}
    </Stack>
  );
}

/** The status chip, with a semantic colour rather than a per-status literal, in a row so every renderer centres it. */
function StatusCell({ row, copy }: { row: TeamRow; copy: TeamTableCopy }): JSX.Element {
  return (
    <Stack direction="row">
      <Chip
        label={statusLabels(copy)[row.status]}
        size="sm"
        variant="outlined"
        color={STATUS_COLOR[row.status]}
        data-testid={`status-${row.userId}`}
      />
    </Stack>
  );
}

/** The read-only roster columns; every mutation lives in the ⋮ kebab. */
/**
 * A column this package does not know how to build.
 *
 * The roster shows identity, roles and status because every adopter has those.
 * A host may hold a fact about a person that is just as load-bearing and
 * entirely its own — who granted each of their roles, say — and without a seam
 * its only options are to lose it or to stop using this screen.
 */
export interface TeamExtraColumn {
  id: string;
  header: string;
  /** The text the grid sorts, searches and exports on. */
  accessor: (row: TeamRow) => string;
  /** How the cell draws, when text is not enough. */
  cell?: (row: TeamRow) => ReactNode;
}

export function teamColumns(
  labels: RbacLabels,
  copy: TeamTableCopy,
  extra: readonly TeamExtraColumn[] = [],
): DataViewColumn<TeamRow>[] {
  const host: DataViewColumn<TeamRow>[] = extra.map((column) => ({
    id: column.id,
    header: column.header,
    enableSort: false,
    accessor: column.accessor,
    ...(column.cell ? { cell: ({ row }: { row: TeamRow }) => column.cell?.(row) } : {}),
  }));
  return [
    {
      id: 'name',
      header: copy.headers.name,
      accessor: (row) => row.name ?? row.email,
      searchable: true,
      minWidth: 200, // at 390 names stacked one word per line (ADR 0074 U1, FUT-3144)
    },
    { id: 'email', header: copy.headers.email, accessor: 'email', searchable: true },
    {
      id: 'customRoles',
      header: copy.headers.roles,
      enableSort: false,
      accessor: (row) => heldRoleLabels(row, labels).join(', '),
      cell: ({ row }) => <RolesCell row={row} labels={labels} />,
    },
    {
      id: 'status',
      header: copy.headers.status,
      enableSort: false,
      accessor: (row) => statusLabels(copy)[row.status],
      cell: ({ row }) => <StatusCell row={row} copy={copy} />,
    },
    // After the package's own, so a host column never displaces the identity
    // and status a reader scans for first.
    ...host,
  ];
}

// The ⋮ menu moved to its own module at the 400-line ceiling; re-exported so
// every import path is unchanged.
export { buildTeamRowActions, type TeamRowActionHandlers } from './team-row-actions';
