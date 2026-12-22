import * as React from 'react';

import type { BoxFormProps } from './BoxForm.types';
import { fixedElement } from '../fixed-element';
import { withDividers } from '../Stack/with-dividers';

/**
 * The layout `Box` as a `<form>`: nothing reset and no look added. It submits
 * as the browser does, so the handler calls `event.preventDefault()`. For
 * fields with labels and errors, use `Form`.
 */
export const BoxForm = React.forwardRef<HTMLFormElement, BoxFormProps>(({ divider, children, ...props }, ref) =>
  fixedElement('form', { ...props, children: withDividers(children, divider) }, ref),
);

BoxForm.displayName = 'BoxForm';
