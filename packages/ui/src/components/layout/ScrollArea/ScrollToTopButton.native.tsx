import * as React from 'react';
import { Animated, Easing, Platform, Pressable, type ViewStyle } from 'react-native';

import { SCROLL_AREA, SCROLL_TO_TOP } from './ScrollArea.metrics';
import { Icon } from '../../../icons/Icon.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha, blend } from '../../../tokens/color';
import { contrastText } from '../../../tokens/ink-over';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { solidRole } from '../../../tokens/palette-role';
import type { UiTheme } from '../../../tokens/theme';

/** MUI's `Zoom`: grown in and shrunk away, or simply there for a person who asked for less motion. */
function useZoom(visible: boolean, reduced: boolean) {
  const [progress] = React.useState(() => new Animated.Value(visible ? 1 : 0));
  const [leaving, setLeaving] = React.useState(false);
  const [was, setWas] = React.useState(visible);
  if (was !== visible) {
    setWas(visible);
    setLeaving(!visible);
  }

  React.useEffect(() => {
    const toValue = visible ? 1 : 0;
    if (reduced) {
      progress.setValue(toValue);
      setLeaving(false);
      return undefined;
    }
    const motion = Animated.timing(progress, {
      toValue,
      duration: visible ? SCROLL_TO_TOP.enterMs : SCROLL_TO_TOP.leaveMs,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: Platform.OS !== 'web',
    });
    motion.start(({ finished }) => {
      // Only the way out ends a leave: said by the way in, React may keep it for later and cut the next leave short.
      if (finished && !visible) setLeaving(false);
    });
    return () => motion.stop();
  }, [visible, reduced, progress]);

  return { progress, drawn: visible || leaving };
}

function buttonLook(theme: UiTheme, glass: boolean, pressed: boolean, focused: boolean): ViewStyle {
  const { main } = theme.palette.primary;
  const role = solidRole(theme, theme.palette.primary);
  const solid = pressed ? role.hover : role.main;
  return {
    width: SCROLL_TO_TOP.size,
    height: SCROLL_TO_TOP.size,
    borderRadius: SCROLL_TO_TOP.size / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass ? alpha(main, pressed ? SCROLL_AREA.glass.hover : SCROLL_AREA.glass.rest) : solid,
    boxShadow: ELEVATION_SHADOWS[6],
    ...(focused
      ? { outlineStyle: 'solid', outlineWidth: SCROLL_AREA.focusRing.width, outlineOffset: SCROLL_AREA.focusRing.width, outlineColor: main }
      : null),
  };
}

/** The arrow's ink: the palette's over the solid colour, and over glass the one the page behind it asks for. */
const arrowInk = (theme: UiTheme, glass: boolean): string => {
  const { background, primary } = theme.palette;
  return glass
    ? contrastText(blend(background.default, primary.main, SCROLL_AREA.glass.rest), theme.contrast.large)
    : solidRole(theme, primary).contrastText;
};

export interface ScrollToTopButtonProps {
  visible: boolean;
  glass: boolean;
  label: string;
  /** How far the button sits from the area's end. */
  bottom: number;
  testId: string;
  /** Whether the button shows a keyboard's focus, which goes when the button does. */
  onPress: (byKeyboard: boolean) => void;
}

export function ScrollToTopButton({
  visible, glass, label, bottom, testId, onPress,
}: ScrollToTopButtonProps): React.JSX.Element | null {
  const theme = useUiTheme();
  const reduced = useReducedMotion();
  const { progress, drawn } = useZoom(visible, reduced);
  const { focused, handlers } = useFocusRing();
  if (!drawn) return null;

  return (
    <Animated.View style={{ position: 'absolute', right: SCROLL_AREA.buttonInset, bottom, transform: [{ scale: progress }] }}>
      <Pressable
        role="button"
        aria-label={label}
        testID={testId}
        hitSlop={SCROLL_TO_TOP.hitSlop}
        onPress={() => onPress(focused)}
        {...handlers}
        style={({ pressed }) => buttonLook(theme, glass, pressed, focused)}
      >
        <Icon name="KeyboardArrowUp" color={arrowInk(theme, glass)} />
      </Pressable>
    </Animated.View>
  );
}
