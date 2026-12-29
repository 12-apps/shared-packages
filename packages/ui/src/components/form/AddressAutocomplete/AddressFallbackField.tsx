import Alert from '@mui/material/Alert/index.js';
import Box from '@mui/material/Box/index.js';
import CircularProgress from '@mui/material/CircularProgress/index.js';
import InputAdornment from '@mui/material/InputAdornment/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import type { FC, ReactNode } from 'react';
import React from 'react';

import type { AddressAutocompleteProps } from './AddressAutocomplete.types';
import { AddressTextField } from './AddressTextField';

import { rem } from '../../../tokens/relative';
import { alertEdge } from '../../../utils/raised-paper';

export interface AddressFallbackFieldProps {
  copy: AddressAutocompleteProps['copy'];
  variant: AddressAutocompleteProps['variant'];
  label?: string;
  placeholder?: string;
  icon?: ReactNode;
  floating: boolean;
  fullWidth: boolean;
  mapsError: string | null;
}

// Stands in for the Autocomplete before Google Maps is usable: a disabled field
// that either spins or explains why it never loaded.
export const AddressFallbackField: FC<AddressFallbackFieldProps> = ({
  copy,
  variant,
  label,
  placeholder,
  icon,
  floating,
  fullWidth,
  mapsError,
}) => {
  const theme = useTheme();
  const startAdornment = icon ? <InputAdornment position="start">{icon}</InputAdornment> : undefined;

  if (!mapsError) {
    return (
      <AddressTextField
        addressVariant={variant}
        label={floating ? undefined : label}
        placeholder={copy.loadingMaps}
        disabled
        fullWidth={fullWidth}
        InputProps={{
          startAdornment,
          endAdornment: <CircularProgress color="inherit" size={rem(theme, 20)} />,
        }}
      />
    );
  }

  return (
    <Box>
      <AddressTextField
        addressVariant={variant}
        label={floating ? undefined : label}
        placeholder={placeholder}
        error
        disabled
        fullWidth={fullWidth}
        helperText={mapsError}
        InputProps={{ startAdornment }}
      />
      <Alert severity="error" sx={[{ mt: 1 }, alertEdge('error')]}>
        {copy.mapsLoadFailed}
      </Alert>
    </Box>
  );
};
