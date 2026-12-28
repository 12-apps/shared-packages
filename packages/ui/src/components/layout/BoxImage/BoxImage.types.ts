import type { FixedElementProps } from '../fixed-element.types';

/** The web `BoxImage`: every `Box` prop, `sx` included, and an `<img>`'s own attributes and events. It holds no children. */
export type BoxImageProps = Omit<FixedElementProps<'img'>, 'children'>;
