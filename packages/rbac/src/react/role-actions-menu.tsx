'use client';

import { useState, type JSX, type ReactNode } from 'react';

import {
  CardKebab,
  useCardActions,
  useRowConfirm,
  type RowConfirm,
} from '@12-apps/ui/data-display/CardKit';
import type { DropdownMenuItem } from '@12-apps/ui/navigation/DropdownMenu';

import type { GovernanceCatalog } from '../governance';
import type { PermissionRegistry } from '../core/types';

import type { RbacApiClient } from './api';
import { useCan } from './context';
import type { RbacWebCopy } from './copy';
import type { RbacLabels } from './labels';
import { RoleFormDialog } from './role-form-dialog';
import { useRoleWrite } from './use-role-write';
import type { RoleRow } from './role-grid-config';

/**
 * A role's self-contained ⋮ menu: it owns its edit popup, its reset confirm and
 * its delete write, and drives BOTH the table row and the card so the two can
 * never offer different actions for the same role.
 *
 * Renders nothing at all when the actor cannot manage roles, rather than a
 * kebab that opens onto an empty list.
 */

export interface RoleMenuContext {
  api: RbacApiClient;
  permissions: Pick<PermissionRegistry<string>, 'list' | 'kind'>;
  governance: Pick<GovernanceCatalog, 'ownerPermissions' | 'sodPairs'>;
  labels: RbacLabels;
  copy: RbacWebCopy;
  managePermission: string;
  /**
   * The version-history affordance for ONE tenant-composed role, when the host
   * has a lifecycle surface to offer.
   *
   * A slot rather than a dependency: version history is `@12-apps/entity-lifecycle`'s,
   * it is wired per host, and a role catalog that hard-required it would oblige
   * every adopter to mount a second package to render a menu. Absent, the entry
   * simply is not there — which is the honest state for a host with no history.
   */
  renderVersionHistory?: (input: {
    role: RoleRow;
    onClose: () => void;
    onRestored: () => void;
  }) => ReactNode;
}

/**
 * The conditional entries: edit (editable rows), history (custom only — a
 * seeded row is RESET, never versioned), reset (a drifted seeded row), delete
 * (custom only).
 */
function roleMenuItems(
  row: RoleRow,
  copy: RbacWebCopy,
  hasHistory: boolean,
  handlers: { edit: () => void; history: () => void; reset: () => void; remove: () => void },
): DropdownMenuItem[] {
  const words = copy.rolesTable;
  // The test id is derived from the entry's stable id, never its label — see
  // `TeamActionsMenu` for why.
  const entry = (id: string, label: string, onClick: () => void): DropdownMenuItem => ({
    id,
    label,
    onClick,
    dataTestId: `role-action-${id}`,
  });
  const items: DropdownMenuItem[] = [];
  if (row.editable) items.push(entry('edit', words.editAction, handlers.edit));
  if (row.kind === 'custom' && hasHistory) {
    items.push(entry('history', words.historyAction, handlers.history));
  }
  if (row.kind === 'template' && row.overridden) {
    items.push(entry('reset', words.resetAction, handlers.reset));
  }
  if (row.kind === 'custom') {
    items.push({ ...entry('delete', words.deleteAction, handlers.remove), color: 'danger' });
  }
  return items;
}

/**
 * One destructive role write behind its confirm step. Both entries take the
 * same shape, so they take the same hook — the difference is which call and
 * which words, and nothing else.
 */
function useRoleConfirm(
  row: RoleRow,
  context: RoleMenuContext,
  kind: 'delete' | 'reset',
): RowConfirm<RoleRow> {
  const { api, copy } = context;
  const { onRefresh, notifyError } = useCardActions();
  const words = kind === 'delete' ? copy.rolesList.deleteConfirm : copy.rolesList.resetConfirm;
  return useRowConfirm<RoleRow>({
    write: async () => {
      const result = kind === 'delete' ? await api.deleteRole(row.id) : await api.resetTemplate(row.name);
      if (!result.ok) {
        notifyError(result.error);
        // Throwing holds the popup open carrying the reason.
        throw new Error(result.error);
      }
      onRefresh();
    },
    describe: () => ({
      title: words.title,
      // What the person is looking at, not what the request above is keyed on —
      // `api.resetTemplate(row.name)` a few lines up still sends the identity.
      entityName: row.displayName,
      description: words.body,
      confirmText: words.confirmLabel,
    }),
    errorText: kind === 'delete' ? copy.rolesTable.deleteFailed : copy.rolesTable.resetFailed,
    copy: copy.confirmAction,
    dataTestId: `role-${kind}-confirm`,
  });
}

/**
 * What the edit dialog opens on.
 *
 * A tenant's own role opens on what is stored: those are the tenant's words.
 *
 * A seeded (system) role opens on what the READER sees on the grid beside this
 * menu, never on its catalog key or its stored catalog sentence (FUT-6432: the
 * Gerente override showed "MANAGER" and an English description to a pt-BR
 * owner). The name field is locked in that mode, and the write below sends
 * `row.name`, the key `overrideTemplate` and `resetTemplate` are called with,
 * so showing the displayed name changes nothing that is saved.
 *
 * The description is the owner's call (2026-12-08): it opens in the reader's
 * language, so saving the dialog writes the override in that language. The
 * catalog has no per-language storage for a tenant override yet; until an
 * entity holds one sentence per language for a row, that is the accepted
 * trade-off.
 */
function formDefaults(row: RoleRow): {
  name: string;
  description: string | null;
  permissions: string[];
} {
  return {
    name: row.system ? row.displayName : row.name,
    description: row.system ? row.displayDescription : row.description,
    permissions: row.permissions === '*' ? [] : [...row.permissions],
  };
}

/**
 * The reader's menu: one entry, opening the role form locked.
 *
 * Its own component because what a role CARRIES is the question the catalog
 * grid cannot answer — it shows a count — so a caller who may see the catalog
 * but not edit it still needs somewhere to read the permissions. Both words
 * are optional config, and without them this renders nothing at all, which is
 * exactly what a reader got before this existed.
 */
function ReadOnlyRoleMenu({
  row,
  context,
}: {
  row: RoleRow;
  context: RoleMenuContext;
}): JSX.Element | null {
  const { copy } = context;
  const [open, setOpen] = useState(false);
  const label = copy.rolesTable.viewAction;
  const title = copy.rolesList.dialogTitles.view;
  if (label === undefined || title === undefined) return null;
  return (
    <>
      <CardKebab
        menuLabel={copy.menuLabel}
        items={[
          { id: 'view', label, onClick: () => setOpen(true), dataTestId: 'role-action-view' },
        ]}
        dataTestId={`role-actions-${row.id}`}
      />
      <RoleFormDialog
        open={open}
        readOnly
        title={title(row.displayName)}
        context={context}
        initial={formDefaults(row)}
        template={row.system}
        busy={false}
        error={null}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

export function RoleActionsMenu({
  row,
  context,
}: {
  row: RoleRow;
  context: RoleMenuContext;
}): JSX.Element | null {
  const { copy } = context;
  const { onRefresh } = useCardActions();
  const canManage = useCan()(context.managePermission);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Declared above the `canManage` gate: a hook cannot sit behind a return.
  const remove = useRoleConfirm(row, context, 'delete');
  const reset = useRoleConfirm(row, context, 'reset');
  // A seeded role is OVERRIDDEN by name; a tenant's own is updated by id. Two
  // endpoints, because they mean two different things to the catalog — and that
  // choice is the ONLY thing this differs from the create flow in.
  const edit = useRoleWrite(
    (value) =>
      row.system
        ? context.api.overrideTemplate(row.name, {
            description: value.description,
            permissions: value.permissions,
          })
        : context.api.updateRole(row.id, value),
    onRefresh,
  );

  if (!canManage) return <ReadOnlyRoleMenu row={row} context={context} />;

  const items = roleMenuItems(row, copy, Boolean(context.renderVersionHistory), {
    edit: edit.start,
    history: () => setHistoryOpen(true),
    reset: () => reset.request([row]),
    remove: () => remove.request([row]),
  });
  if (items.length === 0) return null;

  return (
    <>
      <CardKebab
        menuLabel={copy.menuLabel}
        items={items}
        dataTestId={`role-actions-${row.id}`}
      />
      {remove.dialog}
      {reset.dialog}
      <RoleFormDialog
        open={edit.open}
        // A SEEDED role is overridden rather than freely edited, and the two
        // are different acts — the title says which one this is.
        title={
          row.system
            ? copy.rolesList.dialogTitles.override(row.displayName)
            : copy.rolesList.dialogTitles.edit(row.displayName)
        }
        context={context}
        initial={formDefaults(row)}
        template={row.system}
        busy={edit.busy}
        error={edit.error}
        onClose={edit.close}
        onSubmit={(value) => void edit.submit(value)}
      />
      {historyOpen &&
        context.renderVersionHistory?.({
          role: row,
          onClose: () => setHistoryOpen(false),
          onRestored: onRefresh,
        })}
    </>
  );
}
