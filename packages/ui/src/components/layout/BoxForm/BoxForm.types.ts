import type { BoxFormStackProps } from './BoxForm.base';
import type { BoxElementProps } from '../box-element.types';

/** The web `BoxForm`: every `Box` and `Stack` prop, `sx` included, and a `<form>`'s own attributes and events. */
export interface BoxFormProps extends BoxElementProps<'form'>, BoxFormStackProps {}
