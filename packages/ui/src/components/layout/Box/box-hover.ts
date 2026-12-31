import * as React from 'react';

import type { BoxBaseProps } from './Box.base';

/** The box's props while the pointer is over it: `hover`'s ground and border in place of its own, a wash given way to the ground. */
export const hoveredProps = <P extends BoxBaseProps>(props: P, { bg, borderColor } = props.hover ?? {}): P => ({
  ...props,
  bg: bg ?? props.bg,
  borderColor: borderColor ?? props.borderColor,
  tint: bg ? undefined : props.tint,
});

/** What both platforms say of a pointer; a phone sends none for a screen with no pointer. */
interface PointerSignal {
  nativeEvent: { pointerType?: string };
}
interface PointerHandlers {
  onPointerEnter?(event: PointerSignal): void;
  onPointerLeave?(event: PointerSignal): void;
}

/**
 * `hover` as a state the box holds, not a `:hover` rule: the ink of the words
 * inside is worked out from the ground, so both change on one signal. A finger
 * is no pointer that hovers: a tap never turns it on, so it is never left on.
 */
export function useHover<P extends BoxBaseProps>(props: P, own: PointerHandlers): [shown: P, pointer: PointerHandlers | undefined, lifted: boolean] {
  const [over, setOver] = React.useState(false);
  if (!props.hover) {
    if (over) setOver(false);
    return [props, undefined, false];
  }
  const hears = (name: keyof PointerHandlers, on: boolean) => (event: PointerSignal) => {
    setOver(on && event.nativeEvent.pointerType !== 'touch');
    own[name]?.(event);
  };
  const pointer = { onPointerEnter: hears('onPointerEnter', true), onPointerLeave: hears('onPointerLeave', false) };
  return [over ? hoveredProps(props) : props, pointer, over && props.hover.lift === true];
}
