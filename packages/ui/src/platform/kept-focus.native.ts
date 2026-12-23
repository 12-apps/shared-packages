import * as React from 'react';
import type { View } from 'react-native';

/** What a browser's element has and a device's host view has not. */
interface DrawnElement {
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
}

const asElement = (node: View | null): DrawnElement | null =>
  node !== null && 'setAttribute' in node ? (node as unknown as DrawnElement) : null;

/**
 * A `Pressable` that goes off under the focus and keeps it.
 *
 * A browser takes the focus from a button that becomes `disabled`, and
 * react-native-web writes `disabled` on every button that says `aria-disabled`,
 * through whichever prop. So in a browser the attribute goes on the element
 * itself; a device reads the prop. The caller passes no `disabled`, does nothing
 * on a press while `off`, and draws the disabled look.
 */
export function useKeptFocus(
  ref: React.ForwardedRef<View>,
  off: boolean,
): { ref: React.RefObject<View | null>; 'aria-disabled': true | undefined } {
  const own = React.useRef<View>(null);
  React.useImperativeHandle(ref, () => own.current as View, []);
  React.useLayoutEffect(() => {
    const element = asElement(own.current);
    if (off) element?.setAttribute('aria-disabled', 'true');
    else element?.removeAttribute('aria-disabled');
  }, [off]);
  return { ref: own, 'aria-disabled': off || undefined };
}
