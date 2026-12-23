import * as React from 'react';
import { useWindowDimensions } from 'react-native';

import { useDayText } from './data-views-day-text';
import { webAria } from '../../../platform/aria';
import { Input } from '../../form/Input/Input.native';

/** What a whole masked day holds: eight digits and two separators. */
const DAY_LENGTH = 10;
/** The web field's own width, in design px. */
const FIELD_WIDTH = 165;
const ISO_ALONE = /^\s*\d{4}-\d{2}-\d{2}\s*$/;
const ISO_WITHIN = /\d{4}-\d{2}-\d{2}/;

/** Whether `raw` is `current` with something put into it, and nothing taken out. */
function isInsertion(current: string, raw: string): boolean {
  if (raw.length <= current.length) return false;
  let start = 0;
  while (start < current.length && raw[start] === current[start]) start += 1;
  return raw.endsWith(current.slice(start));
}

/**
 * What a change of the field's text asks for, or `null` to keep what it holds.
 *
 * React Native has no paste event and its `maxLength` cuts a pasted text before
 * anyone reads it, so both rules of the web's field are read off the text: a
 * whole ISO day put into the field REPLACES what it held, and a full field takes
 * no more characters.
 */
export function readEdit(current: string, raw: string): string | null {
  // A mask may itself spell an ISO day: then only what was put in counts.
  if (ISO_WITHIN.test(current)) {
    const added = raw.startsWith(current) ? raw.slice(current.length) : raw;
    if (raw.length > current.length && ISO_ALONE.test(added)) return added;
  } else {
    const pasted = ISO_WITHIN.exec(raw)?.[0];
    if (pasted !== undefined) return pasted;
  }
  if (current.length >= DAY_LENGTH && isInsertion(current, raw)) return null;
  return raw.trim().slice(0, DAY_LENGTH);
}

/** Props of {@link DayBoundInput}: the web field's, and what a device speaks. */
export interface DayBoundInputProps {
  label: string;
  /** The applied bound, `AAAA-MM-DD`, or undefined when this end is open. */
  value: string | undefined;
  onChange: (bound: string | undefined) => void;
  testId: string;
  /** Paint the field as rejected: a caller judging the PAIR says so here. */
  error?: boolean;
  /** Id of the element carrying that complaint, which only a browser follows. */
  describedBy?: string;
  /** The complaint itself, spoken with the field on a device, where no id is followed. */
  hint?: string;
  /** The day mask, which IS the placeholder. */
  mask: string;
  /** Said under the field when its eight digits name no day, which then keeps its text. */
  invalidMessage?: string;
  /** Take the width of the box it sits in rather than its own. */
  fill?: boolean;
  /** Shown, never editable. Default: false. */
  disabled?: boolean;
}

/**
 * One end of a day window, on the native `Input`: the web field's mask, parser
 * and commit rule (`data-views-day-text`), so a day means the same on both.
 */
export function DayBoundInput({
  label,
  value,
  onChange,
  testId,
  error = false,
  describedBy,
  hint,
  mask,
  invalidMessage,
  fill = false,
  disabled = false,
}: DayBoundInputProps): React.JSX.Element {
  const { fontScale } = useWindowDimensions();
  const { text, impossible, enter, leave } = useDayText(value ?? '', mask, onChange, invalidMessage !== undefined);

  return (
    <Input
      testID={testId}
      size="sm"
      label={label}
      error={error || impossible}
      helperText={impossible ? invalidMessage : undefined}
      placeholder={mask}
      disabled={disabled}
      value={text}
      inputMode="numeric"
      autoComplete="off"
      autoCorrect={false}
      onChangeText={(raw) => {
        const edit = readEdit(text, raw);
        if (edit !== null) enter(edit);
      }}
      onBlur={leave}
      accessibilityHint={impossible ? invalidMessage : hint}
      {...webAria({ 'aria-describedby': describedBy })}
      fullWidth={fill}
      // The text grows with the reader's font size, so the box does, as the web's rem does.
      style={fill ? undefined : { width: FIELD_WIDTH * fontScale, maxWidth: '100%' }}
    />
  );
}
