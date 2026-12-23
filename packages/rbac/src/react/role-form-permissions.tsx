import { useState, type JSX } from 'react';

import { Checkbox } from '@12-apps/ui/form/Checkbox';
import { Box } from '@12-apps/ui/mui/Box';
import { Stack } from '@12-apps/ui/mui/Stack';

import type { GovernanceCatalog } from '../governance';
import type { PermissionRegistry } from '../core/types';

import type { RoleFormCopy } from './copy';
import { sodCounterpart, type RbacLabels } from './labels';

/** The role form's permission checkboxes and the set they compose. */

export type FormPermissions = Pick<PermissionRegistry<string>, 'list' | 'kind'>;
export type FormGovernance = Pick<GovernanceCatalog, 'ownerPermissions' | 'sodPairs'>;
/** The permissions the reader holds, `'*'` for all of them. */
export type Grantable = readonly string[] | '*';

/** Whether the reader may tick this one: they hold it, or the role already has it. */
function mayToggle(
  grantable: Grantable,
  selected: ReadonlySet<string>,
  permission: string,
): boolean {
  return grantable === '*' || selected.has(permission) || grantable.includes(permission);
}

/**
 * The conflict-free set a domain's "select all" grants: every permission
 * except owner-markers, and — for an SoD pair — only one side, respecting the
 * current selection, so bulk-selecting can never compose a set the server
 * would reject.
 */
function selectableTargets(
  permissions: string[],
  selected: ReadonlySet<string>,
  ownerMarkers: ReadonlySet<string>,
  governance: FormGovernance,
  sodExempt: boolean,
): string[] {
  const target: string[] = [];
  for (const permission of permissions) {
    if (ownerMarkers.has(permission)) continue;
    if (!sodExempt) {
      const counterpart = sodCounterpart(governance, permission);
      if (
        counterpart !== undefined &&
        (selected.has(counterpart) || target.includes(counterpart))
      ) {
        continue;
      }
    }
    target.push(permission);
  }
  return target;
}

export interface PermissionGroupProps {
  domain: string;
  domainPermissions: string[];
  permissions: FormPermissions;
  governance: FormGovernance;
  labels: RbacLabels;
  copy: RoleFormCopy;
  selected: ReadonlySet<string>;
  ownerMarkers: ReadonlySet<string>;
  template: boolean;
  busy: boolean;
  grantable: Grantable;
  onToggle: (permission: string, next: boolean) => void;
  onToggleMany: (list: string[], next: boolean) => void;
}

/** A domain's permission checkboxes under a group-level "select all" toggle. */
export function PermissionGroup(props: PermissionGroupProps): JSX.Element {
  const { domain, domainPermissions, selected, ownerMarkers, template, busy } = props;
  const target = selectableTargets(
    domainPermissions,
    selected,
    ownerMarkers,
    props.governance,
    template,
  ).filter((permission) => mayToggle(props.grantable, selected, permission));
  // With nothing to toggle here, the box still says what the role holds.
  const shown = target.length > 0 ? target : domainPermissions;
  const chosen = shown.filter((permission) => selected.has(permission));
  const allChosen = shown.length > 0 && chosen.length === shown.length;
  const someChosen = chosen.length > 0 && !allChosen;
  return (
    <Box sx={{ mb: 1.5 }}>
      <Checkbox
        label={props.labels.domainLabel(domain)}
        checked={allChosen}
        indeterminate={someChosen}
        disabled={busy || target.length === 0}
        data-testid={`perm-group-${domain}`}
        onChange={(_event, next) => props.onToggleMany(target, next)}
      />
      <Stack sx={{ pl: 3 }}>
        {domainPermissions.map((permission) => (
          <PermissionRow key={permission} permission={permission} {...props} />
        ))}
      </Stack>
    </Box>
  );
}

/** One permission checkbox with its class/instance badge. */
function PermissionRow(
  props: PermissionGroupProps & { permission: string },
): JSX.Element {
  const { permission, selected, ownerMarkers, template, busy } = props;
  const counterpart = template ? undefined : sodCounterpart(props.governance, permission);
  const sodBlocked =
    counterpart !== undefined && selected.has(counterpart) && !selected.has(permission);
  const ownerBlocked =
    ownerMarkers.has(permission) && !selected.has(permission) && !template;
  const kind = props.permissions.kind(permission);
  return (
    <Checkbox
      label={`${props.labels.permissionActionLabel(permission)} · ${props.copy.kinds[kind]}`}
      checked={selected.has(permission)}
      disabled={
        busy || sodBlocked || ownerBlocked || !mayToggle(props.grantable, selected, permission)
      }
      data-testid={`perm-${permission}`}
      onChange={(_event, next) => props.onToggle(permission, next)}
    />
  );
}

/** The composed-set state and its two toggles, shared by group and row. */
export function useSelection(initial: readonly string[]): {
  selected: Set<string>;
  toggle: (permission: string, next: boolean) => void;
  toggleMany: (list: string[], next: boolean) => void;
} {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initial));
  const apply = (list: readonly string[], next: boolean): void => {
    setSelected((prev) => {
      const set = new Set(prev);
      for (const permission of list) {
        if (next) set.add(permission);
        else set.delete(permission);
      }
      return set;
    });
  };
  return {
    selected,
    toggle: (permission, next) => apply([permission], next),
    toggleMany: apply,
  };
}
