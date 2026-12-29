import type { BoxFormSendProps, BoxFormStackProps } from './BoxForm.base';
import type { FixedElementProps } from '../fixed-element.types';

/** The web `BoxForm`: every `Box` and `Stack` prop, `sx` included, and a `<form>`'s own attributes and events. */
export interface BoxFormProps extends FixedElementProps<'form'>, BoxFormStackProps, BoxFormSendProps {}
