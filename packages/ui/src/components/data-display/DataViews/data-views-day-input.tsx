'use client';

/**
 * A day bound as a MASKED `dd/mm/aaaa` text field, replacing `<input type="date">`.
 *
 * The native control is three separate segments wearing one box. Typing a date
 * means filling a segment, being jumped to the next, and starting over — and
 * which segment comes first is the BROWSER's locale, not ours, so the same
 * field reads `dd/mm/aaaa` for one merchant and `mm/dd/yyyy` for the next with
 * nothing in our code saying which. There is no way to type a date as one
 * continuous run of digits, which is how people actually type dates.
 *
 * A mask gives that back: eight digits straight through, separators inserted as
 * you go, backspace walking back through them.
 *
 * Measured, driving both controls in Chromium with the same eight keystrokes
 * (`01072026`, one `keydown` at a time):
 *
 *   native  →  field ends EMPTY, no filter applied, 0 requests
 *   masked  →  field reads `01/07/2026`, filter applied, 1 request
 *
 * The native result is the whole complaint: you type a date and nothing lands.
 *
 * The second half of the fix is WHEN the bound is written. A partially-typed
 * year is itself a valid date — `2026` passes through `0002`, `0020`, `0202` on
 * the way — so committing on every keystroke would send the grid off to fetch
 * years nobody meant. A bound is written only once the text is a WHOLE, real
 * date, which is what keeps the run above at one request rather than four.
 */
import TextField from '@mui/material/TextField/index.js';
import React, { useId } from 'react';
import { focusedLabelStyles } from '../../form/focused-label';
import { fieldTextFieldStyles } from '../../../tokens/field-height';
import { sxRem } from '../../../tokens/relative';

import { useDayText } from './data-views-day-text';

export { isImpossibleDay, isoToMasked, maskDate, maskedToIso, readDayText } from './data-views-day-text';

/**
 * What has to land on the `<input>` itself rather than on the `TextField`.
 *
 * Anything `TextField` does not recognise is spread onto its root `FormControl`
 * div. `inputMode` went up there once: the attribute sat on a non-editable
 * wrapper, meant nothing, and the phone went on offering the letter keyboard
 * for a field that only takes digits (the `dd/mm/aaaa` hint under a QWERTY
 * layout). Only the `<input>` this reaches decides which keypad opens — and the
 * same is true of `aria-describedby`, which on the wrapper points at a
 * description no screen reader will read out for the field.
 *
 * `numeric` and not `tel`: both raise a keypad, but the phone one is a dialler
 * with `+ * #` on it — keys that cannot occur in a date. A paste carrying
 * separators still lands, because the MASK is what filters the text; the keypad
 * only narrows what a thumb can reach for.
 *
 * Autofill off for the same reason: the browser's saved-value strip covers the
 * keypad to suggest names and addresses, none of which are a date, and none of
 * which the mask would keep.
 */
function dayInputProps(testId: string, describedBy: readonly (string | undefined)[]) {
  const ids = describedBy.filter(Boolean).join(' ');
  return {
    'data-testid': testId,
    maxLength: 10,
    inputMode: 'numeric' as const,
    autoComplete: 'off',
    ...(ids ? { 'aria-describedby': ids } : {}),
  };
}

/** Props of {@link DayBoundInput}. */
interface DayBoundInputProps {
  label: string;
  /** The applied bound, `AAAA-MM-DD`, or undefined when this end is open. */
  value: string | undefined;
  onChange: (bound: string | undefined) => void;
  testId: string;
  /**
   * Paint the field as rejected. It only ever writes a real day by itself, so
   * this is for a caller judging the PAIR: a window whose end precedes its
   * start is two valid days and one impossible period, and the field it was
   * typed into is the only place to say which half is being complained about.
   */
  error?: boolean;
  /** Id of the element carrying that complaint, so it is read WITH the field. */
  describedBy?: string;
  /**
   * The day mask, which IS the placeholder — so the expected ORDER is on
   * screen before the first keystroke rather than discovered by getting it
   * wrong. `dd/mm/aaaa` is one locale's order and one locale's letters.
   *
   * A PROP rather than a context read: this field has two callers, and only
   * one of them is inside DataViews. `DateRangePicker` mounts it standalone
   * with its own message table, so a context read here throws for every host
   * of that picker — which is exactly what it did.
   */
  mask: string;
  /**
   * Said under the field when its eight digits name no day (`31/02/2026`); the
   * field is then marked invalid and KEEPS the text on blur, so the reader sees
   * what was refused instead of the old value quietly coming back (FUT-4144).
   *
   * Opt-in, because the field ships no words of its own: without it an
   * impossible day is still never written, and blur still snaps back.
   */
  invalidMessage?: string;
  /**
   * Take the width of the box it sits in rather than its own 165px. Set where
   * the pair stands over the range calendar, so the two boxes span the
   * calendar's width instead of leaving a gap beside them (FUT-4144).
   */
  fill?: boolean;
  /** Shown, never editable. Default: false. */
  disabled?: boolean;
}

/**
 * One end of a day window. The BOUND stays `AAAA-MM-DD` — the form the backend's
 * inclusive day comparison already speaks, and the form the chip label reads —
 * so only the typing surface changes.
 */
export function DayBoundInput({
  label,
  value,
  onChange,
  testId,
  error = false,
  describedBy,
  mask,
  invalidMessage,
  fill = false,
  disabled = false,
}: DayBoundInputProps): React.JSX.Element {
  const id = useId();
  const { text, impossible, enter, paste, leave } = useDayText(
    value ?? '',
    mask,
    onChange,
    invalidMessage !== undefined,
  );

  return (
    <TextField
      size="small"
      type="text"
      id={id}
      label={label}
      error={error || impossible}
      helperText={impossible ? invalidMessage : undefined}
      placeholder={mask}
      disabled={disabled}
      value={text}
      onChange={(event) => enter(event.target.value)}
      onPaste={(event) => {
        if (paste(event.clipboardData.getData('text'))) event.preventDefault();
      }}
      onBlur={leave}
      // The placeholder occupies the space an un-shrunk label would render into.
      InputLabelProps={{ shrink: true }}
      inputProps={dayInputProps(testId, [impossible ? `${id}-helper-text` : undefined, describedBy])}
      fullWidth={fill}
      sx={[{ width: fill ? '100%' : sxRem(165) }, fieldTextFieldStyles, (theme) => focusedLabelStyles(theme)]}
    />
  );
}
