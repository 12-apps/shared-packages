import * as React from 'react';
import { Animated, Platform, StyleSheet, TouchableWithoutFeedback, type GestureResponderEvent, type View } from 'react-native';

type Press = (event: GestureResponderEvent) => void;
type BoxProps = React.ComponentProps<typeof Animated.View>;

export interface LabelPresses {
  /** Left out, the box takes no touch: whatever is round the label hears it. */
  onPress?: Press;
  onPressIn?: Press;
  onLongPress?: Press;
}

export interface LabelBoxProps {
  presses: LabelPresses;
  box: BoxProps;
  boxRef: React.ForwardedRef<View>;
  children: React.ReactNode;
}

interface TouchedBoxProps extends Omit<LabelBoxProps, 'presses'> {
  takesPress: boolean;
}

/** Only the touch handlers of what `TouchableWithoutFeedback` clones onto its child: the box says the rest itself. */
const handlersOf = (handed: object): BoxProps =>
  Object.fromEntries(Object.entries(handed).filter(([name, value]) => name.startsWith('on') && typeof value === 'function'));

/** The ref is the touchable's own, which it reads nothing from; the caller's is `boxRef`. */
const TouchedBox = React.forwardRef<unknown, TouchedBoxProps>(({ takesPress, box, boxRef, children, ...handed }, _ref) => {
  const { style, ...rest } = box;
  const touch = takesPress ? { tabIndex: -1 as const, ...handlersOf(handed) } : null;
  return (
    <Animated.View ref={boxRef} {...touch} {...rest} style={takesPress ? [styles.touched, style] : style}>
      {children}
    </Animated.View>
  );
});
TouchedBox.displayName = 'TouchedBox';

/**
 * The label's one box, with a press or without: a `Pressable` in one case and a
 * plain view in the other would mount the children again when a press comes or
 * goes, and a field inside would lose what was typed. A `Pressable` in both
 * takes the touch even with no press, from whatever is round the label.
 */
export function LabelBox({ presses, box, boxRef, children }: LabelBoxProps): React.JSX.Element {
  const takesPress = presses.onPress !== undefined;
  return (
    <TouchableWithoutFeedback {...presses} hitSlop={box.hitSlop as React.ComponentProps<typeof TouchableWithoutFeedback>['hitSlop']}>
      <TouchedBox takesPress={takesPress} box={box} boxRef={boxRef}>{children}</TouchedBox>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  // A browser waits for a second tap to zoom otherwise.
  touched: Platform.OS === 'web' ? { touchAction: 'manipulation' } as object : {},
});
