'use client';

import type { JSX } from 'react';

import type { KindCardProps } from '@12-apps/ui/data-display/CardKit';
import { Chip } from '@12-apps/ui/data-display/Chip';
import { BaseCard } from '@12-apps/ui/data-display/DataViews';
import { Icon } from '@12-apps/ui/icons';
import BadgeOutlined from '@12-apps/ui/icons/glyphs/BadgeOutlined';
import { Box } from '@12-apps/ui/layout/Box';

import { RoleActionsMenu, type RoleMenuContext } from './role-actions-menu';
import { roleKindLabel, type RoleRow } from './role-grid-config';

/**
 * One role tile for the grid's card layout — the generic `BaseCard` envelope
 * plus the role's self-contained menu.
 */
export function RoleCard({
  row,
  selection,
  aspectRatio,
  context,
}: KindCardProps & { row: RoleRow; context: RoleMenuContext }): JSX.Element {
  const copy = context.copy.rolesTable;
  return (
    <BaseCard
      aspectRatio={aspectRatio ?? '4:3'}
      scale={selection.scale}
      selected={selection.selected}
      onToggleSelect={selection.onToggleSelect}
      testId={`role-card-${row.id}`}
      title={row.displayName}
      subtitle={row.displayDescription ?? copy.emptyValue}
      imageFallback={
        <Box opacity={0.35}>
          <Icon glyph={BadgeOutlined} size="px(40)" />
        </Box>
      }
      menu={<RoleActionsMenu row={row} context={context} />}
    >
      <Chip
        label={roleKindLabel(row, copy)}
        size="sm"
        variant={row.system ? 'outlined' : 'filled'}
        color={row.system ? 'neutral' : 'info'}
        dataTestId={`role-card-type-${row.id}`}
      />
    </BaseCard>
  );
}
