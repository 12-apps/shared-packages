/**
 * One end of a numeric range, on the native `Input`: typed the way Brazilians
 * write numbers, with the web field's parse, format and text rule
 * (`data-views-number-text`), so `50,00` filters fifty on both. Why the field
 * parses pt-BR itself, and why its keypad is `decimal`, is told at the top of
 * `data-views-number-input.tsx`.
 */
import * as React from 'react';
import { useWindowDimensions } from 'react-native';

import { useNumberBoundText, type NumberBoundInputProps } from './data-views-number-text';
import type { InlineLevel } from '../../../platform/inline-level';
import { Input } from '../../form/Input/Input.native';
import { Box } from '../../layout/Box/Box.native';

/** The web field's own width, in design px. */
const FIELD_WIDTH = 140;

/** A numeric bound field. The BOUND stays a plain `number`, as on the web. */
export function NumberBoundInput({
  label,
  value,
  unit,
  onChange,
  testId,
  fill = false,
}: NumberBoundInputProps): React.JSX.Element {
  const { fontScale } = useWindowDimensions();
  const { text, enter, leave } = useNumberBoundText(value, onChange);

  const field = (
    <Input
      testID={testId}
      size="sm"
      label={label}
      value={text}
      onChangeText={enter}
      onBlur={leave}
      // `decimal`, never `numeric`: the iOS numeric pad has no comma.
      inputMode="decimal"
      // Autofill's strip would cover the keypad to offer what `ALLOWED` drops.
      autoComplete="off"
      autoCorrect={false}
      startAdornment={unit}
    />
  );
  if (fill) return field;
  // The text grows with the reader's font size, so the box does, as the web's rem does;
  // it shrinks when a min and a max side by side are wider than a narrow phone.
  return (
    <Box width={FIELD_WIDTH * fontScale} maxWidth="100%" shrink={1} minWidth={0}>
      {field}
    </Box>
  );
}
(NumberBoundInput as InlineLevel).inlineLevel = ({ fill }) => fill !== true;
