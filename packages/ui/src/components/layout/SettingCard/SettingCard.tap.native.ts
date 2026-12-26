import * as React from 'react';
import type { FocusEvent, PressableProps, View, ViewStyle } from 'react-native';

import type { useAsyncSwitch } from './SettingCard.save';
import { webClick } from '../../../platform/aria';

/** Keeps a touch on a control beside the title its own, even one a disabled control there does not take. */
export const OWN_TOUCH = {
  onStartShouldSetResponder: () => true,
  ...webClick((event: { stopPropagation: () => void }) => event.stopPropagation()),
};

/** What a surface that flips the switch when touched is given. */
export interface TapTarget {
  props: Pick<PressableProps, 'accessible' | 'tabIndex' | 'onPress' | 'onFocus' | 'onPressIn' | 'onLongPress'>;
  /** The pointer says a surface flips only while a tap on it can. */
  look: ViewStyle;
}

interface BrowserControl {
  focus?: (options: { preventScroll: boolean; focusVisible: boolean }) => void;
}

/** The part of a browser read here; React Native's own types have none of it. */
interface BrowserWindow {
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}
interface BrowserSurface {
  ownerDocument: { activeElement: unknown };
}

/** What ends a press of the mouse: its button comes up, or the browser takes the press for its own. */
const PRESS_ENDS = ['mouseup', 'contextmenu', 'dragend', 'blur'];

/**
 * Hands the focus a browser gives the surface on to the switch, with no ring.
 *
 * During a press of the mouse it waits for the end: react-native-web gives a
 * press up as its surface loses the focus, and a hold then opened no hint and
 * flipped the setting as it was let go. It listens on `window`, which hears the
 * release after react-native-web, on `document`, has.
 */
function useFocusHandOver(controlRef: React.RefObject<View | null>): object {
  const letGo = React.useRef<(() => void) | null>(null);
  React.useEffect(() => () => letGo.current?.(), []);
  const handOver = (): void => (controlRef.current as BrowserControl | null)?.focus?.({ preventScroll: true, focusVisible: false });
  return {
    onMouseDown: ({ currentTarget }: { currentTarget: BrowserSurface }) => {
      const page = globalThis as unknown as BrowserWindow;
      const stop = (): void => {
        PRESS_ENDS.forEach((type) => page.removeEventListener(type, end));
        letGo.current = null;
      };
      const end = (): void => {
        stop();
        if (currentTarget.ownerDocument.activeElement === currentTarget) handOver();
      };
      letGo.current?.();
      letGo.current = stop;
      PRESS_ENDS.forEach((type) => page.addEventListener(type, end));
    },
    onFocus: (event: FocusEvent) => {
      if (event.target === event.currentTarget && !letGo.current) handOver();
    },
    // The surface has the focus while the mouse is down on it, and a key must not flip the switch from there.
    onKeyDownCapture: (event: { key: string; target: unknown; currentTarget: unknown; stopPropagation: () => void }) => {
      if (event.key === 'Enter' && event.target === event.currentTarget) event.stopPropagation();
    },
  };
}

/**
 * The surface round the switch that flips it: a toggle's row, a group's title.
 *
 * It is a touch and no more: no role, no stop for a keyboard or a screen
 * reader, which meet the switch alone. A browser still focuses it on a mouse
 * press, and a key would then act on a surface with no name, so that focus is
 * handed to the switch, with no ring, as the web's own row does. A device never
 * focuses it.
 */
export function useTapTarget(state: ReturnType<typeof useAsyncSwitch>, inactive: boolean) {
  const controlRef = React.useRef<View>(null);
  const flips = !inactive && !state.saving;
  const target: TapTarget = {
    props: {
      accessible: false,
      tabIndex: -1,
      onPress: flips ? () => void state.flip(!state.shown) : undefined,
      ...useFocusHandOver(controlRef),
    },
    look: { cursor: flips ? 'pointer' : 'auto' },
  };
  return { controlRef, target };
}
