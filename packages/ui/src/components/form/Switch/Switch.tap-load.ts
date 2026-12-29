import * as React from 'react';

type TapArea = typeof import('./Switch.tap').SwitchTapArea;

/** The touch area once its file has arrived, kept so that a later mount has it at once. */
let arrived: TapArea | null = null;
const waitingMounts = new Set<() => void>();

const onArrival = (listener: () => void): (() => void) => {
  waitingMounts.add(listener);
  return () => waitingMounts.delete(listener);
};

function arrive(area: TapArea): void {
  arrived = area;
  waitingMounts.forEach((listener) => listener());
}

/** The server never draws the area, so hydration may not either, even when the file is already here. */
const nothingYet = (): null => null;

/** The touch area, asked for when a switch with `tapSize` mounts: most switches never set it. */
export function useTapArea(wanted: boolean): TapArea | null {
  const area = React.useSyncExternalStore(onArrival, () => arrived, nothingYet);
  React.useEffect(() => {
    if (!wanted) return;
    import('./Switch.tap').then(
      ({ SwitchTapArea }) => arrive(SwitchTapArea),
      () => {
        // The switch goes on working at its own size, and the next mount asks again.
      },
    );
  }, [wanted]);
  return wanted ? area : null;
}
