import * as React from 'react';

import { Box } from './Box/Box';
import type { BoxElement } from './box-element.types';

/** `Box` draws whatever `component` names; its public props are the `div`'s. */
const AnyBox = Box as unknown as React.ComponentType<object>;

/**
 * The layout `Box` drawn as one element. `component` is written last, so no
 * spread of the caller's can change the element.
 */
export function boxElement<E extends BoxElement>(element: E, props: object, ref: React.Ref<HTMLElementTagNameMap[E]>): React.JSX.Element {
  return <AnyBox {...props} {...{ ref, component: element }} />;
}
