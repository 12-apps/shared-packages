import SearchIcon from '@mui/icons-material/Search';
import Box from '@mui/material/Box/index.js';
import InputAdornment from '@mui/material/InputAdornment/index.js';
import TextField from '@mui/material/TextField/index.js';
import { styled } from '@mui/material/styles/index.js';
import type { FC } from 'react';
import React from 'react';

import { mapPanes } from './MapPreview.ink';
import { COMPASS, SEARCH_MAX_WIDTH } from './MapPreview.metrics';
import { clearOfControls } from './mapSurface';
import { OnPage } from '../../../platform/on-page';
import { fieldRadius } from '../../../tokens/field-radius';
import { fieldControlStyles } from '../../../tokens/field-height';
import { rem } from '../../../tokens/relative';

// Kept module-local: styled() components cannot be exported across a module
// boundary here without tripping TS2742.
//
// Centred where the map is wide. On a narrow one it ends beside the compass and
// the controls, so it covers neither.
const SearchBar = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'besideControls',
})<{ besideControls: boolean }>(({ theme, besideControls }) => {
  const edge = theme.spacing(2);
  const gap = theme.spacing(1);
  const centred = `50% - ${rem(theme, SEARCH_MAX_WIDTH / 2)}`;

  return {
    position: 'absolute',
    top: edge,
    left: `max(calc(${edge} + ${rem(theme, COMPASS.size)} + ${gap}), ${centred})`,
    right: `max(${besideControls ? clearOfControls(theme) : edge}, ${centred})`,
    zIndex: 2,
  };
});

const SearchField = styled(TextField)(({ theme }) => ({
  ...fieldControlStyles(theme),
  '& .MuiOutlinedInput-root': {
    background: mapPanes(theme).solid,
    backdropFilter: `blur(${rem(theme, 10)})`,
    WebkitBackdropFilter: `blur(${rem(theme, 10)})`,
    borderRadius: fieldRadius(theme),
    '& fieldset': {
      borderColor: mapPanes(theme).edge,
    },
  },
}));

const offClass = (off: boolean) => (off ? 'Mui-disabled' : undefined);

export interface MapSearchBarProps {
  /** The field's accessible name — it renders no visible label. REQUIRED. */
  label: string;
  value: string;
  placeholder: string;
  isSearching: boolean;
  /** Whether the controls stand at the end of the field's row. */
  besideControls: boolean;
  onChange: (value: string) => void;
  onSubmit: (event: React.KeyboardEvent<HTMLInputElement>) => void;
}

export const MapSearchBar: FC<MapSearchBarProps> = ({
  label,
  value,
  placeholder,
  isSearching,
  besideControls,
  onChange,
  onSubmit,
}) => (
  <OnPage>
    <SearchBar data-testid="map-search" besideControls={besideControls}>
      <SearchField
        fullWidth
        size="small"
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyPress={onSubmit}
        // Not `disabled` while it looks: a browser takes the focus from a disabled
        // field. MUI's class gives it that look.
        inputProps={{
          readOnly: isSearching,
          'aria-busy': isSearching,
          'aria-disabled': isSearching || undefined,
          className: offClass(isSearching),
        }}
        InputProps={{
          className: offClass(isSearching),
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" sx={{ opacity: isSearching ? 0.5 : 1 }} />
            </InputAdornment>
          ),
        }}
        aria-label={label}
      />
    </SearchBar>
  </OnPage>
);
