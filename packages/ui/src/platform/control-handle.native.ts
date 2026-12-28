import type { View } from 'react-native';

import type { Field } from './focused-field.native';
import { focusOn } from './focus.native';

/**
 * What a control that is no text field hands out as its `inputRef`. `part` is
 * the view that takes the focus, `null` while none can: the focus lands on it,
 * and a form measures it to bring it into view.
 */
export const controlHandle = (part: () => View | null | undefined): Field & { focus: () => void } => ({
  focus: () => focusOn(part()),
  // Zeros are what a view that is gone answers.
  measureInWindow: (answer) => {
    const view = part();
    if (view) view.measureInWindow(answer);
    else answer(0, 0, 0, 0);
  },
});

/** The control itself when it can be measured: a caller's own `inputRef` may only take the focus. */
export const measurable = (control: object | null): Field | null =>
  control !== null && 'measureInWindow' in control ? (control as Field) : null;
