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
      onFocus: (event: FocusEvent) => {
        if (event.target !== event.currentTarget) return;
        (controlRef.current as BrowserControl | null)?.focus?.({ preventScroll: true, focusVisible: false });
      },
    },
    look: { cursor: flips ? 'pointer' : 'auto' },
  };
  return { controlRef, target };
}
