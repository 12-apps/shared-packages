import * as React from 'react';

import type { PartPaint } from '../tokens/page-around';

/** What React keeps on a `forwardRef` or a `memo` for itself: the wrapper has its own. */
const REACTS_OWN = ['$$typeof', 'render', 'type', 'compare'];

type PropsOf<C> = C extends React.ElementType ? React.ComponentProps<C> : object;

type Stand = (props: PartPaint & { children: React.ReactNode }) => React.JSX.Element;

/**
 * The one body behind both renderers' `asPage`, which each give their own `OnPage`. A component whose whole root is its own
 * paper stands on the page wherever it is put: inside a filled `Box` all of it, its own hooks included, reads the page's inks.
 * `paint` says from the props what it paints where that is no paper ({@link PartPaint}). It keeps the component's type, name,
 * ref and what it says of itself (`inlineLevel`). A part where one piece alone paints a paper reads `backOnPage` there instead.
 */
export const standingIn = (OnPage: Stand) => <C extends object>(component: C, paint?: (props: PropsOf<C>) => PartPaint): C & { displayName?: string } => {
  const Part = component as React.ComponentType<{ ref?: React.Ref<unknown> }>;
  const Standing = React.forwardRef<unknown, object>((props, ref) => (
    <OnPage {...paint?.(props as PropsOf<C>)}>
      <Part {...props} {...(ref !== null && { ref })} />
    </OnPage>
  ));
  const said = Object.fromEntries(Object.entries(component).filter(([key]) => !REACTS_OWN.includes(key)));
  return Object.assign(Standing, said, { displayName: Part.displayName ?? Part.name }) as unknown as C & { displayName?: string };
};
