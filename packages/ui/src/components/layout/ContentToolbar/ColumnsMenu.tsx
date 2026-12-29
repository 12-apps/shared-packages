'use client';

import ColumnsIcon from '@mui/icons-material/ViewColumnRounded';
import Box from '@mui/material/Box/index.js';
import Checkbox from '@mui/material/Checkbox/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import ListSubheader from '@mui/material/ListSubheader/index.js';
import Menu from '@mui/material/Menu/index.js';
import MenuItem from '@mui/material/MenuItem/index.js';
import React, { useState } from 'react';

import type { ColumnVisibilityOption, ColumnsMenuProps } from './ContentToolbar.types';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { fieldRadiusPx } from '../../../tokens/field-radius';
import { fieldHeight } from '../../../tokens/field-height';
import { sxRem } from '../../../tokens/relative';
import { OnPage } from '../../../platform/on-page';

/** One column checkbox row; toggling never closes the menu. */
function ColumnRow({
  option,
  onToggle,
  testId,
}: {
  option: ColumnVisibilityOption;
  onToggle: (id: string, visible: boolean) => void;
  testId?: string;
}): React.JSX.Element {
  return (
    <MenuItem
      data-testid={testId}
      onClick={() => onToggle(option.id, !option.visible)}
      disabled={option.locked}
      sx={{ gap: 1 }}
    >
      <Checkbox
        checked={option.visible}
        size="small"
        disableRipple
        sx={{ p: 0, pointerEvents: 'none' }}
        tabIndex={-1}
      />
      <Box component="span" sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        {option.label}
      </Box>
    </MenuItem>
  );
}

/**
 * Stateless column-visibility selector: a neutral icon button (matching
 * {@link FilterTrigger}/{@link SortByDropdown}) opening a checkbox list of the
 * hideable columns. Purely presentational — the caller owns the visibility state
 * and is notified via `onToggle`. The menu stays open while toggling so several
 * columns can be flipped at once.
 */
export function ColumnsMenu({
  columns,
  onToggle,
  title = EN_US_UI_LABELS.columnsMenu.title,
  ariaLabel = EN_US_UI_LABELS.columnsMenu.toggle,
  'data-testid': testId,
}: ColumnsMenuProps): React.JSX.Element {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const open = Boolean(anchorEl);
  const close = (): void => setAnchorEl(null);

  return (
    <>
      <IconButton
        size="small"
        data-testid={testId}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => setAnchorEl(event.currentTarget)}
        sx={{
          width: fieldHeight,
          height: fieldHeight,
          borderRadius: fieldRadiusPx,
          color: 'text.secondary',
          bgcolor: open ? 'action.selected' : 'transparent',
        }}
      >
        <ColumnsIcon sx={{ fontSize: sxRem(16) }} />
      </IconButton>
      <OnPage>
        <Menu
          anchorEl={anchorEl}
          open={open}
          onClose={close}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{ paper: { sx: { minWidth: sxRem(200) } } }}
        >
          <ListSubheader sx={{ px: 1.5, py: 0.75, fontSize: sxRem(12), fontWeight: 600, color: 'text.primary', lineHeight: 1.5 }}>
            {title}
          </ListSubheader>
          {columns.map((option) => (
            <ColumnRow
              key={option.id}
              option={option}
              onToggle={onToggle}
              testId={testId ? `${testId}-${option.id}` : undefined}
            />
          ))}
        </Menu>
      </OnPage>
    </>
  );
}
