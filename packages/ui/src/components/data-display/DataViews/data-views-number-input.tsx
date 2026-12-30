'use client';

/**
 * A numeric bound typed the way Brazilians write numbers, replacing
 * `<input type="number">`.
 *
 * The native control parses in the BROWSER's locale, and it does not fail
 * loudly when the text does not match — it drops what it cannot read and keeps
 * the rest. Typing `50,00` into it, measured in Chromium:
 *
 *     digitado "50,00"  ->  campo "5000"   ->  filtro R$ 5.000
 *     digitado "17,50"  ->  campo "1750"   ->  filtro R$ 1.750
 *     digitado "50.00"  ->  campo "500"    ->  filtro R$ 500
 *
 * The comma is deleted and the digits close ranks, so the merchant asks for
 * fifty reais and gets a filter a HUNDRED times larger. The list empties, the
 * chip reads `Valor: ≥ R$ 5000`, and nothing on screen connects that to the
 * `50,00` they typed. It reads as "the value filter is broken", which is how it
 * was reported.
 *
 * So the field parses pt-BR itself: `,` is the decimal separator and `.` groups
 * thousands, which is what `R$ 1.234,56` means to the person reading it. A
 * plain `50` still works, and so does `50.00` — a dot with exactly two digits
 * after it is far more likely to be a decimal typed on a numeric keypad than a
 * thousands group, and reading it as `5000` is the very failure this replaces.
 *
 * WHICH KEYPAD, and where the request has to be made. `inputMode` goes on the
 * `<input>`, via `inputProps` — set on the `TextField` it rides the spread onto
 * the root `FormControl` div, an element nothing types into, so the attribute
 * has no effect and a phone goes on offering letters for a field that accepts
 * none of them. It is `decimal` rather than `numeric` because the numeric pad
 * has no comma on iOS, and the comma is the separator this field exists to
 * accept — `numeric` here would reopen the bug above from the other side, with
 * `17,50` untypeable rather than misread. Autofill is off alongside it: its
 * saved-value strip covers the keypad to offer names and addresses, none of
 * which survive `ALLOWED` anyway.
 */
import Box from '@mui/material/Box/index.js';
import TextField from '@mui/material/TextField/index.js';
import type React from 'react';
import { focusedLabelStyles } from '../../form/focused-label';
import { fieldTextFieldStyles } from '../../../tokens/field-height';
import { sxRem } from '../../../tokens/relative';
import {
  type NumberBoundInputProps,
  formatPtBrNumber,
  parsePtBrNumber,
  useNumberBoundText,
} from './data-views-number-text';

// The parse, the format and the text rule are one implementation both renderers read (ADR 0497).
export { formatPtBrNumber, parsePtBrNumber };

/**
 * One end of a numeric range. The BOUND stays a plain `number` — nothing
 * downstream learns that the typing surface changed.
 */
export function NumberBoundInput({
  label,
  value,
  unit,
  onChange,
  testId,
  fill = false,
}: NumberBoundInputProps): React.JSX.Element {
  const { text, enter, leave } = useNumberBoundText(value, onChange);

  return (
    <TextField
      size="small"
      type="text"
      label={label}
      value={text}
      onChange={(event) => enter(event.target.value)}
      // Blur tidies, it does not rewrite: see `useNumberBoundText`.
      onBlur={leave}
      InputLabelProps={{ shrink: true }}
      // `inputMode` belongs on the `<input>`, never on the TextField — see the
      // keypad note at the top of this file for what goes wrong up there.
      inputProps={{ 'data-testid': testId, inputMode: 'decimal', autoComplete: 'off' }}
      InputProps={
        unit
          ? {
              startAdornment: (
                <Box component="span" sx={{ mr: 0.5, color: 'text.secondary' }}>
                  {unit}
                </Box>
              ),
            }
          : undefined
      }
      fullWidth={fill}
      sx={[{ width: fill ? '100%' : sxRem(140) }, fieldTextFieldStyles, (theme) => focusedLabelStyles(theme)]}
    />
  );
}
