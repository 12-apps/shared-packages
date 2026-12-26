import * as React from 'react';

import { belowApplies, NO_CONTAINER, withContainer, type ContainerWidths } from './box-below';

/**
 * The measured widths of the containers around a native box (see
 * `box-below.ts`). A box with `container` measures itself and provides its
 * width here; a box with `below` reads it. The web needs none of this: CSS
 * container queries ask the browser.
 */
const ContainerWidthsContext = React.createContext<ContainerWidths>(NO_CONTAINER);

export const useContainerWidths = (): ContainerWidths => React.useContext(ContainerWidthsContext);

/**
 * Whether a component's own `below` holds (`Text`, `Button`): the container it
 * names, or the nearest one, is measured and narrower than its width. Unset,
 * unmeasured or no container at all: it does not.
 */
export function useBelowHolds(below: { width: number; container?: string } | undefined): boolean {
  const widths = useContainerWidths();
  return below !== undefined && belowApplies({ width: below.width, container: below.container }, widths);
}

/** Hands the box's own width down as the nearest container, and under its name. */
export function ContainerScope({ name, width, children }: { name: string | undefined; width: number | null; children: React.ReactNode }) {
  const outer = useContainerWidths();
  const widths = React.useMemo(() => (name === undefined ? outer : withContainer(outer, name, width)), [outer, name, width]);
  if (name === undefined) return <>{children}</>;
  return <ContainerWidthsContext.Provider value={widths}>{children}</ContainerWidthsContext.Provider>;
}
