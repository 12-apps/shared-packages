import { Platform } from 'react-native';

import { joinIds } from './Select.aria';
import type { SelectProps } from './Select.types.native';
import { webAria } from '../../../platform/aria';

/** What a caller says about the control's name, which belongs on the trigger and not on the outer View. */
type CallerNaming = Pick<
  SelectProps,
  'aria-label' | 'accessibilityLabel' | 'aria-describedby' | 'accessibilityHint'
>;

/** A caller's props in two: what names the trigger, and what stays on the root View. */
export function splitNaming<P extends CallerNaming>(props: P): [CallerNaming, Omit<P, keyof CallerNaming>] {
  const {
    'aria-label': ariaLabel,
    accessibilityLabel,
    'aria-describedby': describedBy,
    accessibilityHint,
    ...rest
  } = props;
  return [{ 'aria-label': ariaLabel ?? accessibilityLabel, 'aria-describedby': describedBy, accessibilityHint }, rest];
}

interface TriggerNaming {
  caller: CallerNaming;
  label?: string;
  labelId: string;
  helperText?: string;
  helperId: string;
  /** The chosen option's label, or the placeholder: what the trigger shows. */
  display: string;
}

/**
 * The trigger's accessible name and description, as props to spread on it.
 *
 * In a browser it is the web's own: the caller's `aria-label` beats the visible
 * label (a labelledby always wins over a label, so it is left out), and the
 * description is the helper text's id followed by the caller's.
 *
 * On a device ids say nothing (iOS has no labelled-by, neither platform a
 * described-by), so the words are spoken: the name, then the chosen option as
 * the value, because a label replaces the text drawn inside the control, then
 * the helper text as the hint.
 */
export function triggerNaming(naming: TriggerNaming): object {
  const { caller, label, labelId, helperText, helperId, display } = naming;
  const ariaLabel = caller['aria-label'];

  if (Platform.OS === 'web') {
    const describedBy = joinIds(helperText === undefined ? undefined : helperId, caller['aria-describedby']);
    return {
      ...(ariaLabel === undefined ? {} : { 'aria-label': ariaLabel }),
      ...(ariaLabel === undefined && label !== undefined ? { 'aria-labelledby': labelId } : {}),
      ...webAria(describedBy === undefined ? {} : { 'aria-describedby': describedBy }),
    };
  }

  const name = ariaLabel ?? label;
  return {
    ...(name === undefined ? {} : { accessibilityLabel: name, accessibilityValue: { text: display } }),
    accessibilityHint: caller.accessibilityHint ?? helperText,
  };
}
