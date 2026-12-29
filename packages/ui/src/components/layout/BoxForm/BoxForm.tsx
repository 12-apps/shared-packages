import * as React from 'react';

import type { BoxFormProps } from './BoxForm.types';
import { fixedElement } from '../fixed-element';
import { withDividers } from '../Stack/with-dividers';

/** `onSend` in place of the browser's own send: the page stays. */
const sending =
  (onSend: () => void, onSubmit: BoxFormProps['onSubmit']): NonNullable<BoxFormProps['onSubmit']> =>
  (event) => {
    onSubmit?.(event);
    if (event.isDefaultPrevented()) return;
    event.preventDefault();
    onSend();
  };

/**
 * The layout `Box` as a `<form>`: nothing reset and no look added. It submits
 * as the browser does, so the `onSubmit` calls `event.preventDefault()`; `onSend` needs no event. For
 * fields with labels and errors, use `Form`.
 */
export const BoxForm = React.forwardRef<HTMLFormElement, BoxFormProps>(({ divider, children, onSend, ...props }, ref) =>
  fixedElement('form', { ...props, ...(onSend ? { onSubmit: sending(onSend, props.onSubmit) } : {}), children: withDividers(children, divider) }, ref),
);

BoxForm.displayName = 'BoxForm';
