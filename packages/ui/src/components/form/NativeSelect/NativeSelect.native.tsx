import * as React from 'react';

import { NATIVE_SELECT_SIZE, NATIVE_SELECT_TEST_ID } from './NativeSelect.metrics';
import type { NativeSelectProps } from './NativeSelect.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { Select } from '../Select/Select.native';

/** The web's `NativeSelect` on a device: the library's native `Select`, which has the list, the keys and Android's Back. */
export function NativeSelect({
  'aria-label': ariaLabel,
  options,
  value,
  onChange,
  size = NATIVE_SELECT_SIZE,
  fullWidth = true,
  disabled = false,
  ...ids
}: NativeSelectProps): React.JSX.Element {
  return (
    <Select
      aria-label={ariaLabel}
      options={[...options]}
      value={value}
      onChange={(event) => onChange(String(event.target.value))}
      size={size}
      fullWidth={fullWidth}
      disabled={disabled}
      dataTestId={resolveTestId(ids, NATIVE_SELECT_TEST_ID)}
    />
  );
}

// The web's field is an `inline-flex` box: it shares its line unless it fills it.
(NativeSelect as InlineLevel).inlineLevel = ({ fullWidth }) => fullWidth === false;
