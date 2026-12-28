import * as React from 'react';
import { Animated, Easing, View, type LayoutChangeEvent, type TextStyle, type ViewStyle } from 'react-native';

import {
  COLLAPSIBLE_CONTENT_SPACE,
  COLLAPSIBLE_DISABLED_OPACITY,
  COLLAPSIBLE_DURATION_MS,
} from './Collapsible.metrics';
import { useToggleReport } from './Collapsible.toggle';
import type { CollapsibleContentProps, CollapsibleProps } from './Collapsible.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

/** MUI's `easeInOut`, the web's curve. */
const EASING = [0.4, 0, 0.2, 1] as const;

/** Out of reach of a touch and of the screen reader, while it closes. */
const UNREACHABLE = {
  'aria-hidden': true,
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

const reach = (shown: boolean) => (shown ? null : UNREACHABLE);

/** Whether the height is on its way to `shown`; `instant` changes never are. */
function useMotion(shown: boolean, duration: number): { moving: boolean; progress: Animated.Value } {
  const instant = duration <= 0;
  const [motion, setMotion] = React.useState({ shown, moving: false });
  const progress = React.useRef(new Animated.Value(shown ? 1 : 0)).current;
  // Decided during the render that changes `shown`, so no frame draws the end state first.
  if (motion.shown !== shown) setMotion({ shown, moving: !instant });
  const moving = motion.moving && !instant;

  React.useEffect(() => {
    if (!moving) {
      progress.setValue(shown ? 1 : 0);
      return undefined;
    }
    const timing = Animated.timing(progress, {
      toValue: shown ? 1 : 0,
      duration,
      easing: Easing.bezier(...EASING),
      // A height is layout: the native driver cannot animate it.
      useNativeDriver: false,
    });
    timing.start(({ finished }) => {
      if (finished) setMotion({ shown, moving: false });
    });
    return () => timing.stop();
  }, [duration, moving, progress, shown]);

  return { moving, progress };
}

/** `1` or less is a fraction of the parent; anything else is design px, as on the web. */
function ceiling(maxHeight: number | undefined): ViewStyle | null {
  if (!maxHeight) return null;
  return { maxHeight: maxHeight <= 1 ? `${maxHeight * 100}%` : maxHeight, overflow: 'hidden' };
}

/** A bare string is set as the web's body text. */
const textStyle = (theme: UiTheme): TextStyle => ({ ...muiTypeStyle(theme, 'body1'), color: theme.palette.text.primary });

/** The box the content sits in: its ceiling, and the moving, closed or disabled look. */
function boxStyle(shown: boolean, moving: boolean, disabled: boolean, maxHeight: number | undefined) {
  return [
    ceiling(maxHeight),
    disabled ? DISABLED : null,
    moving && !shown ? UNTOUCHABLE : null,
    shown || moving ? null : HIDDEN,
  ];
}

/**
 * The window that slides over the content, inside the box and its padding.
 * `scroll`, not `hidden`: Yoga squeezes content to the height of a box that only
 * hides, so a window still at 0 would measure 0. Both cut off what is outside.
 */
function slidingStyle(moving: boolean, progress: Animated.Value, measured: number) {
  if (!moving) return null;
  return { height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, measured] }), overflow: 'scroll' as const };
}

/**
 * The native `Collapsible`: controlled by `open`. It animates its height over
 * `duration`, or changes at once for a person who asked for less motion.
 * Closed content kept by `keepMounted` keeps its state and is out of layout,
 * so no touch, focus or screen reader finds it.
 */
export const Collapsible = React.forwardRef<View, CollapsibleProps>((props, ref) => {
  const {
    children,
    open,
    duration = COLLAPSIBLE_DURATION_MS,
    onToggle,
    disabled = false,
    keepMounted = false,
    maxHeight,
    id,
    style,
    ...others
  } = props;
  const shown = open && !disabled;
  const theme = useUiTheme();
  const reduced = useReducedMotion();
  const { moving, progress } = useMotion(shown, reduced || disabled ? 0 : duration);
  const [measured, setMeasured] = React.useState(0);

  useToggleReport(open, disabled, onToggle);

  // Every report counts, the hidden box's zero included: React Native reports only a change, so
  // content emptied while closed says nothing on reopening, and content still there reports again.
  const measure = React.useCallback((event: LayoutChangeEvent) => setMeasured(event.nativeEvent.layout.height), []);

  return (
    <View
      ref={ref}
      {...withoutTestIdProps(others)}
      testID={resolveTestId(others)}
      id={id}
      role="region"
      aria-expanded={shown}
      {...reach(shown)}
      style={[...boxStyle(shown, moving, disabled, maxHeight), style]}
    >
      <Animated.View style={slidingStyle(moving, progress, measured)}>
        <View onLayout={measure}>
          {keepMounted || shown || moving ? renderTextChildren(children, textStyle(theme)) : null}
        </View>
      </Animated.View>
    </View>
  );
});

Collapsible.displayName = 'Collapsible';
(Collapsible as InlineLevel).inlineLevel = false;

export const CollapsibleContent = React.forwardRef<View, CollapsibleContentProps>(
  ({ children, style, ...others }, ref) => {
    const theme = useUiTheme();
    return (
      <View ref={ref} {...others} style={[{ padding: theme.spacing(COLLAPSIBLE_CONTENT_SPACE) }, style]}>
        {renderTextChildren(children, textStyle(theme))}
      </View>
    );
  },
);

CollapsibleContent.displayName = 'CollapsibleContent';
(CollapsibleContent as InlineLevel).inlineLevel = false;

const HIDDEN: ViewStyle = { display: 'none' };
const UNTOUCHABLE: ViewStyle = { pointerEvents: 'none' };
const DISABLED: ViewStyle = { opacity: COLLAPSIBLE_DISABLED_OPACITY, pointerEvents: 'none' };
