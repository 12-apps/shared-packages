import LocationIcon from '@mui/icons-material/LocationOn';
import Box from '@mui/material/Box/index.js';
import { alpha, styled } from '@mui/material/styles/index.js';
import type { FC, HTMLAttributes } from 'react';
import React from 'react';

import { ADDRESS_OPTION_TEXT, ADDRESS_OPTION_UNITS } from './AddressAutocomplete.metrics';
import { addressOptionLines } from './AddressAutocomplete.rules';
import type { AddressOptionValue } from './AddressAutocomplete.types';
import { tintOf } from '../../../tokens/declared-role';
import { rem } from '../../../tokens/relative';

// Module-local: styled() components cannot be exported across a module boundary
// here without tripping TS2742.
const SuggestionItem = styled(Box)(({ theme }) => ({
  padding: theme.spacing(ADDRESS_OPTION_UNITS.padding),
  display: 'flex',
  alignItems: 'flex-start',
  gap: theme.spacing(ADDRESS_OPTION_UNITS.gap),
  cursor: 'pointer',
  transition: theme.transitions.create(['background-color']),
  '&:hover': {
    backgroundColor: alpha(tintOf(theme.palette.primary), 0.08),
  },
}));

const LocationIconWrapper = styled(Box)(({ theme }) => ({
  marginTop: theme.spacing(ADDRESS_OPTION_UNITS.overIcon),
  color: theme.palette.text.secondary,
}));

const AddressText = styled(Box)(({ theme }) => ({
  flex: 1,
  '& .primary': {
    fontSize: rem(theme, ADDRESS_OPTION_TEXT.primary),
    fontWeight: ADDRESS_OPTION_TEXT.primaryWeight,
    color: theme.palette.text.primary,
    marginBottom: theme.spacing(ADDRESS_OPTION_UNITS.underPrimary),
  },
  '& .secondary': {
    fontSize: rem(theme, ADDRESS_OPTION_TEXT.secondary),
    color: theme.palette.text.secondary,
  },
}));

export interface AddressOptionProps {
  optionProps: HTMLAttributes<HTMLLIElement>;
  option: AddressOptionValue;
  index: number;
}

export const AddressOption: FC<AddressOptionProps> = ({ optionProps, option, index }) => {
  const { primary, secondary } = addressOptionLines(option);
  const testId = typeof option === 'string' ? 'address-suggestion-text' : 'address-prediction-text';

  return (
    <li {...optionProps} data-testid={`address-suggestion-${index}`}>
      <SuggestionItem>
        <LocationIconWrapper>
          <LocationIcon fontSize="small" />
        </LocationIconWrapper>
        <AddressText data-testid={testId}>
          <div className="primary">{primary}</div>
          <div className="secondary">{secondary}</div>
        </AddressText>
      </SuggestionItem>
    </li>
  );
};
