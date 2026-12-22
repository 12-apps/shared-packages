import type { BoxElementProps } from '../box-element.types';

/** The web `BoxInput`: every `Box` prop, `sx` included, and an `<input>`'s own attributes and events. It holds no children. */
export type BoxInputProps = Omit<BoxElementProps<'input'>, 'children'>;
