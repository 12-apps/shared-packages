'use client';

import type { JSX } from 'react';

import { Box } from '@12-apps/ui/layout/Box';
import { RowButton } from '@12-apps/ui/layout/RowButton';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import type { NetworkRolesCopy } from './roles-copy';
import { canEditRole, peopleCount, ROLE_LEVELS, type RoleScope } from './roles-rules';
import type { NetworkRoleRecord } from './roles-types';
import type { NetworkRoleLevel } from './types';
import type { PlaceTree } from './tree';

/**
 * The three blocks of the Papéis tab (contract T-P1) and their rows (R-P1,
 * L-P1): the whole row opens the panel. An empty block is not shown.
 */

/** Below this width of the row, the counts go under the name (L-P1). */
const ROW_STACKS_BELOW = 520;
const ACTION_WIDTH = 56;

interface RolesListProps {
  roles: readonly NetworkRoleRecord[];
  tree: PlaceTree;
  scope: RoleScope;
  copy: NetworkRolesCopy;
  /** How many permissions there are, to tell a role with all of them. */
  catalogSize: number;
  onOpen: (roleId: string) => void;
  /** The blocks to show, in order; all three by default. */
  levels?: readonly NetworkRoleLevel[];
  /** The block a role is listed in; its level by default. */
  blockOf?: (role: NetworkRoleRecord) => NetworkRoleLevel;
}

/** "Sistema" or "Personalizado", with the store a one-store role belongs to. */
function kindLabel(props: RolesListProps, role: NetworkRoleRecord): string {
  const { row } = props.copy;
  const kind = role.system ? row.system : row.custom;
  const store = role.storeId === undefined ? undefined : props.tree.byId.get(role.storeId);
  return role.level === 'store' && store ? row.ofStore(kind, store.name) : kind;
}

function countsLabel(props: RolesListProps, role: NetworkRoleRecord): string {
  const { row } = props.copy;
  const all = role.permissions === '*' || role.permissions.length >= props.catalogSize;
  const permissions =
    role.permissions === '*' || all ? row.allPermissions : row.permissions(role.permissions.length);
  return row.summary(permissions, row.people(peopleCount(role)));
}

function RoleRow(props: RolesListProps & { role: NetworkRoleRecord }): JSX.Element {
  const { role, copy } = props;
  const action = canEditRole(role, props.scope) ? copy.row.edit : copy.row.view;
  return (
    <Box dataTestId={`network-role-${role.id}`} container="role-row">
      <RowButton
        aria-label={`${action} ${role.label}`}
        onClick={() => props.onOpen(role.id)}
        direction="row"
        align="center"
        gap={1}
        py={1.5}
        px={2}
        data-testid={`network-role-${role.id}-open`}
      >
        <Stack grow={1} minWidth={0}>
          <Box columns={2} gap={0.5} align="center" below={{ width: ROW_STACKS_BELOW, columns: 1 }}>
            <Stack minWidth={0}>
              <Text weight="semibold" truncate>
                {role.label}
              </Text>
              <Text variant="caption" fade={false} color="secondary">
                {kindLabel(props, role)}
              </Text>
            </Stack>
            <Text variant="caption" fade={false} color="secondary">
              {countsLabel(props, role)}
            </Text>
          </Box>
        </Stack>
        {/* One width for "Ver" and "Editar", so the counts line up down the block. */}
        <Box width={ACTION_WIDTH}>
          <Text weight="semibold" color="primary" align="end">
            {action}
          </Text>
        </Box>
      </RowButton>
    </Box>
  );
}

export function RolesList(props: RolesListProps): JSX.Element {
  return (
    <Stack gap={3}>
      {(props.levels ?? ROLE_LEVELS).map((level) => {
        const roles = props.roles.filter((role) => (props.blockOf?.(role) ?? role.level) === level);
        if (roles.length === 0) return null;
        const block = props.copy.blocks[level];
        return (
          <Box key={level} dataTestId={`network-roles-${level}`}>
            <Stack gap={1}>
              <Stack>
                <Text weight="semibold">{block.title}</Text>
                {block.hint && (
                  <Text variant="caption" fade={false} color="secondary">
                    {block.hint}
                  </Text>
                )}
              </Stack>
              <Box bordered radius="md">
                <Stack divider>
                  {roles.map((role) => (
                    <RoleRow key={role.id} {...props} role={role} />
                  ))}
                </Stack>
              </Box>
            </Stack>
          </Box>
        );
      })}
    </Stack>
  );
}
