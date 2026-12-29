'use client';

import CheckIcon from '@mui/icons-material/Check';
import ChevronDownIcon from '@mui/icons-material/KeyboardArrowDown';
import GridIcon from '@mui/icons-material/GridViewOutlined';
import ListIcon from '@mui/icons-material/FormatListBulletedRounded';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import ListItemIcon from '@mui/material/ListItemIcon/index.js';
import ListItemText from '@mui/material/ListItemText/index.js';
import Menu from '@mui/material/Menu/index.js';
import MenuItem from '@mui/material/MenuItem/index.js';
import Slider from '@mui/material/Slider/index.js';
// `SvgIconComponent` is declared inline in @mui/icons-material's barrel and has
// no module of its own, so the deep-import equivalent is its own definition:
// `type SvgIconComponent = typeof SvgIcon`.
import type SvgIcon from '@mui/material/SvgIcon/index.js';
import React, { useState } from 'react';

import type { ViewMode, ViewSelectorProps } from './ContentToolbar.types';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { fieldRadiusPx } from '../../../tokens/field-radius';
import { fieldHeight } from '../../../tokens/field-height';
import { sxRem } from '../../../tokens/relative';
import { OnPage } from '../../../platform/on-page';

interface ViewOption {
  value: ViewMode;
  label: string;
  icon: typeof SvgIcon;
}

const viewOptions = (gridViewLabel: string, listViewLabel: string): ViewOption[] => [
  { value: 'grid', label: gridViewLabel, icon: GridIcon },
  { value: 'list', label: listViewLabel, icon: ListIcon },
];

/**
 * View selector: a grid/list dropdown plus a card-size zoom slider (grid mode
 * only). Faithful MUI port of the reference toolbar's view control.
 */
export function ViewSelector({
  viewMode,
  onViewModeChange,
  zoom,
  onZoomChange,
  cardSizeLabel,
  gridViewLabel = EN_US_UI_LABELS.contentToolbar.gridView,
  listViewLabel = EN_US_UI_LABELS.contentToolbar.listView,
}: ViewSelectorProps): React.JSX.Element {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const open = Boolean(anchorEl);
  const options = viewOptions(gridViewLabel, listViewLabel);
  const activeOption = options.find((option) => option.value === viewMode) ?? options[0]!;
  const ActiveIcon = activeOption.icon;

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
      {viewMode === 'grid' && (
        <Box sx={{ width: sxRem(96), display: 'flex', alignItems: 'center' }}>
          <Slider
            data-testid="resize-card-slider"
            aria-label={cardSizeLabel}
            value={zoom[0] ?? 0}
            onChange={(_, value) => onZoomChange([value as number])}
            min={0}
            max={100}
            step={1}
            size="small"
          />
        </Box>
      )}

      <Button
        data-testid="view-mode-btn"
        variant="text"
        size="small"
        color="inherit"
        aria-label={activeOption.label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => setAnchorEl(event.currentTarget)}
        sx={{ minWidth: 0, height: fieldHeight, px: 1, gap: 1, borderRadius: fieldRadiusPx, color: 'text.secondary' }}
      >
        <ActiveIcon sx={{ fontSize: sxRem(16) }} />
        <ChevronDownIcon sx={{ fontSize: sxRem(14) }} />
      </Button>
      <OnPage>
        <Menu
          anchorEl={anchorEl}
          open={open}
          onClose={() => setAnchorEl(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{ paper: { sx: { minWidth: sxRem(180) } } }}
        >
          {options.map((option) => {
            const OptionIcon = option.icon;
            const selected = viewMode === option.value;
            return (
              <MenuItem
                key={option.value}
                data-testid={`view-mode-${option.value}`}
                onClick={() => {
                  onViewModeChange(option.value);
                  setAnchorEl(null);
                }}
                sx={{ gap: 1.5 }}
              >
                <ListItemText>{option.label}</ListItemText>
                <OptionIcon sx={{ fontSize: sxRem(16), color: 'text.secondary' }} />
                <ListItemIcon sx={{ minWidth: 'auto !important' }}>
                  <CheckIcon sx={{ fontSize: sxRem(16), color: selected ? 'text.primary' : 'transparent' }} />
                </ListItemIcon>
              </MenuItem>
            );
          })}
        </Menu>
      </OnPage>
    </Box>
  );
}
