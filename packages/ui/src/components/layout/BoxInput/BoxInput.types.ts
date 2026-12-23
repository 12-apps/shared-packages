import type { FixedElementProps } from '../fixed-element.types';

/** The web `BoxInput`: every `Box` prop, `sx` included, and an `<input>`'s own attributes and events. It holds no children. */
export type BoxInputProps = Omit<FixedElementProps<'input'>, 'children'>;
