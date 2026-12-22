import * as React from 'react';
import { Platform, Pressable, View, type PressableProps, type ViewStyle } from 'react-native';

/** Anything here is a touch of the box's own. */
const TOUCHES = ['onPress', 'onLongPress', 'onPressIn', 'onPressOut', 'onPressMove', 'onHoverIn', 'onHoverOut'] as const;

/** What react-native-web's `Pressable` adds to the box it draws, kept so the look does not move. */
const WEB_BOX = { cursor: 'pointer', touchAction: 'manipulation' } as ViewStyle;

/**
 * A `Pressable` while there is something to press for, a `View` otherwise. A
 * `Pressable` with no handler still takes the press, so nothing around it gets
 * it: a `Tooltip` over a plain chip never opened. A disabled box stays a
 * `Pressable`, which is what says so to a screen reader.
 */
export const PressBox = React.forwardRef<View, PressableProps>((props, ref) => {
  const { style, disabled, children, ...rest } = props;
  const given = props as Record<string, unknown>;
  if (disabled || TOUCHES.some((name) => Boolean(given[name]))) {
    return (
      <Pressable ref={ref} {...props}>
        {children}
      </Pressable>
    );
  }
  const idle = { pressed: false };
  const web = Platform.OS === 'web';
  return (
    <View
      ref={ref}
      // What a `Pressable` sets on a device by itself; react-native-web's takes neither.
      {...(web ? null : { accessible: true, focusable: true, collapsable: false })}
      {...rest}
      style={[web ? WEB_BOX : null, typeof style === 'function' ? style(idle) : style]}
    >
      {typeof children === 'function' ? children(idle) : children}
    </View>
  );
});

PressBox.displayName = 'PressBox';
