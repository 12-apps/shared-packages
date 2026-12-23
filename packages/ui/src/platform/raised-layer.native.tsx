import * as React from 'react';

/**
 * A LIST OPENED IN PLACE, OVER WHAT FOLLOWS A WRAPPER.
 *
 * A control that opens a list in place raises itself over its own siblings. A
 * View a component puts round it breaks that: react-native-web gives every View
 * `z-index: 0`, which keeps the control's z-index inside the View, so the list
 * is painted under the fields that follow and they take its taps. The control
 * says when its list is open, and the View raises itself for as long.
 */
type Raise = () => () => void;

const RaiseContext = React.createContext<Raise | null>(null);

/** For a control that opens a list or a layer in place: raises what holds it while `open`. */
export function useRaisesHolder(open: boolean): void {
  const raise = React.useContext(RaiseContext);
  React.useLayoutEffect(() => (open ? raise?.() : undefined), [open, raise]);
}

/**
 * For a component that puts a View round its child: whether that View is to be
 * raised, and the provider to draw the child in. A holder round this one is
 * raised with it.
 */
export function useHolderLayer(): { raised: boolean; raise: Raise } {
  const outer = React.useContext(RaiseContext);
  const [count, setCount] = React.useState(0);
  const raise = React.useCallback(() => {
    const lowerOuter = outer?.();
    setCount((now) => now + 1);
    return () => {
      setCount((now) => now - 1);
      lowerOuter?.();
    };
  }, [outer]);
  return { raised: count > 0, raise };
}

export const HolderLayer = RaiseContext.Provider;
