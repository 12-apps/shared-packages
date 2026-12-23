import SearchIcon from '@mui/icons-material/Search';
import Box from '@mui/material/Box/index.js';
import InputAdornment from '@mui/material/InputAdornment/index.js';
import TextField from '@mui/material/TextField/index.js';
import { alpha, styled } from '@mui/material/styles/index.js';
import type { FC } from 'react';
import React from 'react';

import { SEARCH_MAX_WIDTH } from './MapPreview.metrics';
import { fieldRadius } from '../../../tokens/field-radius';
import { fieldControlStyles } from '../../../tokens/field-height';
import { rem } from '../../../tokens/relative';

// Kept module-local: styled() components cannot be exported across a module
// boundary here without tripping TS2742.
const SearchBar = styled(Box)(({ theme }) => ({
  position: 'absolute',
  top: theme.spacing(2),
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 2,
  width: '90%',
  maxWidth: rem(theme, SEARCH_MAX_WIDTH),
}));

const SearchField = styled(TextField)(({ theme }) => ({
  ...fieldControlStyles(theme),
  '& .MuiOutlinedInput-root': {
    background: alpha(theme.palette.background.paper, 0.95),
    backdropFilter: `blur(${rem(theme, 10)})`,
    WebkitBackdropFilter: `blur(${rem(theme, 10)})`,
    borderRadius: fieldRadius(theme),
    '& fieldset': {
      borderColor: alpha(theme.palette.divider, 0.2),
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
  onChange: (value: string) => void;
  onSubmit: (event: React.KeyboardEvent<HTMLInputElement>) => void;
}

export const MapSearchBar: FC<MapSearchBarProps> = ({
  label,
  value,
  placeholder,
  isSearching,
  onChange,
  onSubmit,
}) => (
  <SearchBar data-testid="map-search">
    <SearchField
      fullWidth
      size="small"
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyPress={onSubmit}
      // Not `disabled` while it looks: a browser takes the focus from a disabled
      // field. MUI's class gives it that look.
      inputProps={{ readOnly: isSearching, 'aria-busy': isSearching, className: offClass(isSearching) }}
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
);
