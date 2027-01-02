import Box from '@mui/material/Box/index.js';
import FormControl from '@mui/material/FormControl/index.js';
import MenuItem from '@mui/material/MenuItem/index.js';
import Select from '@mui/material/Select/index.js';
import Typography from '@mui/material/Typography/index.js';
import { styled } from '@mui/material/styles/index.js';
import type { FC } from 'react';
import React from 'react';

import { ITEMS_PER_PAGE_FONT, ITEMS_PER_PAGE_MIN_WIDTH, PAGE_INFO_FONT, scaleFor } from './Pagination.metrics';
import { asideInk } from './Pagination.paint';
import { asFieldSize, fieldTextFieldStyles } from '../../../tokens/field-height';
import { rem, sxRem } from '../../../tokens/relative';
import { RAISED_POPUP } from '../../../utils/raised-paper';

// Kept module-local: styled() components cannot be exported across a module
// boundary here without tripping TS2742.
const ItemsPerPageContainer = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
}));

const PageInfoContainer = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
}));

/** A word beside the pages, read on whatever the control stands on. */
const AsideWord = styled(Typography)(({ theme }) => ({ color: asideInk(theme) }));

export interface ItemsPerPageSelectProps {
  /** The label in front of the select. REQUIRED — it was `"Show:"`. */
  pageSizeLabel: string;
  value: number;
  options: number[];
  size: string;
  disabled: boolean;
  testId: string;
  onChange: (value: number) => void;
}

export const ItemsPerPageSelect: FC<ItemsPerPageSelectProps> = ({
  pageSizeLabel,
  value,
  options,
  size,
  disabled,
  testId,
  onChange,
}) => (
  <ItemsPerPageContainer>
    <AsideWord variant="body2">{pageSizeLabel}</AsideWord>
    <FormControl size="small" sx={(theme) => ({ minWidth: rem(theme, ITEMS_PER_PAGE_MIN_WIDTH), ...fieldTextFieldStyles(theme, asFieldSize(size)) })}>
      <Select
        value={value}
        onChange={(event) => onChange(event.target.value as number)}
        disabled={disabled}
        data-testid={testId}
        MenuProps={{ sx: RAISED_POPUP }}
        sx={{
          '& .MuiSelect-select': {
            fontSize: sxRem(scaleFor(size, ITEMS_PER_PAGE_FONT)),
          },
        }}
      >
        {options.map((option) => (
          <MenuItem key={option} value={option}>
            {option}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  </ItemsPerPageContainer>
);

export const PageInfo: FC<{ size: string; testId: string; children: React.ReactNode }> = ({
  size,
  testId,
  children,
}) => (
  <PageInfoContainer>
    <AsideWord
      variant="body2"
      sx={{ fontSize: sxRem(scaleFor(size, PAGE_INFO_FONT)) }}
      data-testid={testId}
    >
      {children}
    </AsideWord>
  </PageInfoContainer>
);
