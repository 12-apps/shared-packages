import * as React from 'react';
import type { ViewStyle } from 'react-native';

import { NATIVE_SELECT_MIN_WIDTH, NATIVE_SELECT_SIZE, NATIVE_SELECT_TEST_ID } from './NativeSelect.metrics';
import type { NativeSelectProps } from './NativeSelect.types.native';
import type { KeepsTouch } from '../../../platform/control-press';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { Select } from '../Select/Select.native';

/**
 * A field that does not fill its line: its value is cut at the parent's edge,
 * as the web's `max-width` does. The floor is a device's: `Select`'s value adds
 * no width of its own there, and the field would be its arrow alone.
 */
const CONTENT_SIZED: ViewStyle = { minWidth: NATIVE_SELECT_MIN_WIDTH, maxWidth: '100%' };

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
      style={fullWidth ? undefined : CONTENT_SIZED}
      dataTestId={resolveTestId(ids, NATIVE_SELECT_TEST_ID)}
    />
  );
}

(NativeSelect as KeepsTouch).keepsItsTouch = true;
// The web's field is an `inline-flex` box: it shares its line unless it fills it.
(NativeSelect as InlineLevel).inlineLevel = ({ fullWidth }) => fullWidth === false;
