import * as React from 'react';

import type { BoxInputProps } from './BoxInput.types';
import { fixedElement } from '../fixed-element';

/**
 * The layout `Box` as an `<input>` of any `type`: the browser's own control,
 * with nothing reset, no label and no look added. For a labelled text field,
 * use `Input`.
 */
export const BoxInput: React.ForwardRefExoticComponent<BoxInputProps & React.RefAttributes<HTMLInputElement>> = React.forwardRef(
  (props: BoxInputProps, ref: React.Ref<HTMLInputElement>) => fixedElement('input', props, ref),
);

BoxInput.displayName = 'BoxInput';
