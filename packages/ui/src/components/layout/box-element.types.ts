import type { BoxProps as MuiBoxProps } from '@mui/material/Box/index.js';

import type { BoxBaseProps } from './Box/Box.base';

/** The elements a `Box` with a fixed element draws. */
export type BoxElement = 'button' | 'form' | 'input' | 'img';

/**
 * The props of a web `Box` fixed to one element: the neutral layout props, and
 * whatever MUI's `Box` takes as that element (`sx`, the element's own
 * attributes and events) that they do not already name. `component` is not
 * among them: the element is the component's own.
 *
 * Mapped to one object, never left an intersection: an inline `(event) => …`
 * then reads its event's type.
 */
type Flat<P> = { [K in keyof P]: P[K] };

export type BoxElementProps<E extends BoxElement> = Flat<
  BoxBaseProps & Omit<MuiBoxProps<E>, keyof BoxBaseProps | 'component' | 'ref'>
>;
