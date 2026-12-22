import * as React from 'react';

import type { BoxButtonProps } from './BoxButton.types';
import { fixedElement } from '../fixed-element';

/**
 * The layout `Box` as a `<button>`: the browser's own button, with nothing
 * reset and no look added. Without a `type` it submits its form, as any
 * `<button>` does. For a list row that is one button, use `RowButton`.
 */
export const BoxButton: React.ForwardRefExoticComponent<BoxButtonProps & React.RefAttributes<HTMLButtonElement>> = React.forwardRef(
  (props: BoxButtonProps, ref: React.Ref<HTMLButtonElement>) => fixedElement('button', props, ref),
);

BoxButton.displayName = 'BoxButton';
