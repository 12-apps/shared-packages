'use client';

import React from 'react';

import { fieldHeight } from '../../../tokens/field-height';
import { sxRem } from '../../../tokens/relative';
import { Button } from '../Button';
import { useFormContext } from './FormContext';
import type { SubmitButtonProps } from './total-form.base';

export type { SubmitButtonProps } from './total-form.base';

/**
 * Submit control wired to {@link useFormContext}. Wraps the existing `@12-apps/ui`
 * `Button` as a `type="submit"` button (testid `total-form-submit`) and
 * reflects the form's `submitting` state via `loading`/`disabled`. While the
 * form is held (`useFormHold`) it is held too — `Button` holds every
 * `type="submit"` — and `progress` draws what it is waiting for.
 *
 * It matches the form field height and never wraps its label, so it aligns with
 * an adjacent input on the same row (and stays full-width when the row stacks).
 */
export function SubmitButton({
  children,
  dataTestId = 'total-form-submit',
  disabled = false,
  describedBy,
  progress,
}: SubmitButtonProps): React.ReactElement {
  const { submitting } = useFormContext();

  return (
    <Button
      type="submit"
      dataTestId={dataTestId}
      loading={submitting}
      disabled={submitting || disabled}
      aria-describedby={describedBy}
      progress={progress}
      // `Button` replaces (not merges) its size styles with this `sx`, so restate
      // the md padding/font here alongside the theme's field height — the height
      // every input on the form stands at — and no-wrap alignment.
      sx={{ height: fieldHeight, px: 2, fontSize: sxRem(16), flexShrink: 0, whiteSpace: 'nowrap' }}
    >
      {children}
    </Button>
  );
}
