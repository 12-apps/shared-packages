import * as React from 'react';
import { Platform, type View } from 'react-native';

/** What a browser's element has and a device's host view has not. */
interface DrawnElement {
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
}

const asElement = (drawn: object | null): DrawnElement | null =>
  drawn !== null && 'setAttribute' in drawn ? (drawn as DrawnElement) : null;

/**
 * Says a control is off while it keeps the focus.
 *
 * A browser takes the focus from a button or a field that becomes `disabled`,
 * and react-native-web writes `disabled` on every one that says `aria-disabled`,
 * through whichever prop. So in a browser the attribute goes on the element
 * itself, and a device reads the prop this returns.
 */
export function useSaidOff(drawn: React.RefObject<object | null>, off: boolean): true | undefined {
  React.useLayoutEffect(() => {
    const element = off ? asElement(drawn.current) : null;
    element?.setAttribute('aria-disabled', 'true');
    return () => element?.removeAttribute('aria-disabled');
  }, [drawn, off]);
  return (off && Platform.OS !== 'web') || undefined;
}

/**
 * A `Pressable` that goes off under the focus and keeps it. The caller passes no
 * `disabled`, does nothing on a press while `off`, and draws the disabled look.
 */
export function useKeptFocus(
  ref: React.ForwardedRef<View>,
  off: boolean,
): { ref: React.RefObject<View | null>; 'aria-disabled': true | undefined } {
  const own = React.useRef<View>(null);
  React.useImperativeHandle(ref, () => own.current as View, []);
  return { ref: own, 'aria-disabled': useSaidOff(own, off) };
}
