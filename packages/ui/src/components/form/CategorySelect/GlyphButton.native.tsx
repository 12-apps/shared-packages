import * as React from 'react';
import { Pressable, View, type Insets, type StyleProp, type ViewStyle } from 'react-native';

import type { PressState } from './CategorySelect.look.native';
import { useFocusRing } from '../../../platform/focus-ring.native';

interface GlyphButtonProps {
  label: string;
  onPress: () => void;
  testID: string;
  disabled?: boolean;
  /** The box a finger presses, over whatever it lies on. */
  style: StyleProp<ViewStyle>;
  /** The small box the glyph is drawn in, at the web's size. */
  picture: (state: PressState) => ViewStyle;
  hitSlop?: Insets;
  children: React.ReactNode;
}

/** A small mark (×, a chevron) inside a box large enough for a finger. */
export function GlyphButton({ label, onPress, style, picture, children, ...rest }: GlyphButtonProps): React.JSX.Element {
  const { focused, handlers } = useFocusRing();
  return (
    <Pressable role="button" aria-label={label} onPress={onPress} style={style} {...handlers} {...rest}>
      {({ pressed }) => <View style={picture({ pressed, focused })}>{children}</View>}
    </Pressable>
  );
}
