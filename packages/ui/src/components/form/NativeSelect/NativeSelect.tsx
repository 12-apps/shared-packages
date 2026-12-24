import MuiSelect from '@mui/material/Select/index.js';
import { styled } from '@mui/material/styles/index.js';
import type { JSX } from 'react';

import { NATIVE_SELECT_MIN_HEIGHT, NATIVE_SELECT_SIZE, NATIVE_SELECT_TEST_ID } from './NativeSelect.metrics';
import type { NativeSelectProps } from './NativeSelect.types';
import { resolveTestId } from '../../../platform/test-id';
import { OnPageTheme } from '../../../provider/PageTheme';
import { rem } from '../../../tokens/relative';

const Field = styled(MuiSelect<string>)(({ theme }) => ({
  minWidth: 0,
  maxWidth: '100%',
  backgroundColor: theme.palette.background.paper,
  '& select': {
    boxSizing: 'border-box',
    // MUI's own height counts the text alone, so in a border box it would leave the padding no room for it.
    height: 'auto',
    minHeight: rem(theme, NATIVE_SELECT_MIN_HEIGHT),
    // A value too long for the field ends in an ellipsis, not in the middle of a letter.
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
}));

/** The browser's own select. See NativeSelect.md. */
export function NativeSelect({
  'aria-label': ariaLabel,
  options,
  value,
  onChange,
  size = NATIVE_SELECT_SIZE,
  fullWidth = true,
  disabled = false,
  ...ids
}: NativeSelectProps): JSX.Element {
  return (
    <OnPageTheme>
      <Field
        native
        size={size === 'sm' ? 'small' : 'medium'}
        fullWidth={fullWidth}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value as string)}
        inputProps={{ 'aria-label': ariaLabel, 'data-testid': resolveTestId(ids, NATIVE_SELECT_TEST_ID) }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </Field>
    </OnPageTheme>
  );
}
