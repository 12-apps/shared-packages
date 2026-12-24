import * as React from 'react';

import { useFormContext } from './FormContext';
import type { SubmitButtonProps } from './total-form.base';
import { webAria } from '../../../platform/aria';
import { useLabelledBy } from '../../../platform/field-focus.native';
import type { InlineLevel } from '../../../platform/inline-level';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { Button } from '../Button/Button.native';

/**
 * The native `SubmitButton`: the native `Button` at its default size, which is
 * the field height. A label too long for its line wraps, where the web's stays
 * on one: a device's button ends such a label in an ellipsis.
 */
export function SubmitButton({ children, dataTestId = 'total-form-submit', disabled = false, describedBy, progress }: SubmitButtonProps): React.JSX.Element {
  const { submitting } = useFormContext();
  const { hint } = useLabelledBy({ id: undefined, describedBy, focus: undefined });
  return (
    <Button
      type="submit"
      dataTestId={dataTestId}
      loading={submitting}
      disabled={submitting || disabled}
      progress={progress}
      wrapLabel
      accessibilityHint={hint}
      {...webAria(describedBy === undefined ? {} : { 'aria-describedby': describedBy })}
    >
      {children}
    </Button>
  );
}

(SubmitButton as NoPressRuled<SubmitButtonProps>).takesNoPressWith = ({ disabled, progress }) => Boolean(disabled || progress);
(SubmitButton as NoPressRuled<SubmitButtonProps>).readsWhenOffAs = ({ progress }) => (progress ? { 'aria-busy': true } : {});
(SubmitButton as InlineLevel).inlineLevel = true;
