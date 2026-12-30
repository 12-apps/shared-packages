import type { TextFieldProps } from '@mui/material/TextField/index.js';
import TextField from '@mui/material/TextField/index.js';
import { styled } from '@mui/material/styles/index.js';
import type { FC } from 'react';
import React from 'react';

import type { AddressAutocompleteProps } from './AddressAutocomplete.types';

import { fieldTextFieldStyles } from '../../../tokens/field-height';
import { FIELD_LABEL_SLOTS, FROSTED_LABEL_SLOTS } from '../FieldLabel';
import { fieldWordStyles, frostedFieldStyles } from '../frosted-field';

// Kept module-local on purpose: the inferred type of a styled() component cannot
// be named across a module boundary here (TS2742), so the plain component below
// is what the rest of the folder imports.
const GlassTextField = styled(TextField)(({ theme }) => [frostedFieldStyles(theme), ...fieldWordStyles(theme, 'frosted')]);

/** The plain variants: MUI's own field, on the theme's field radius. */
const FieldTextField = styled(TextField)(({ theme, variant }) => [fieldTextFieldStyles(theme), ...fieldWordStyles(theme, variant)]);

export type AddressTextFieldProps = Omit<TextFieldProps, 'variant'> & {
  addressVariant: AddressAutocompleteProps['variant'];
};

// 'glass' is not a MUI variant: it renders the outlined field with the frosted
// treatment on top.
export const AddressTextField: FC<AddressTextFieldProps> = ({ addressVariant, slots, ...props }) => {
  return addressVariant === 'glass' ? (
    <GlassTextField variant="outlined" {...props} slots={{ ...FROSTED_LABEL_SLOTS, ...slots }} />
  ) : (
    <FieldTextField variant={addressVariant} {...props} slots={{ ...FIELD_LABEL_SLOTS, ...slots }} />
  );
};
