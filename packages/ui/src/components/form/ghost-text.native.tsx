import * as React from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

export interface GhostTextProps {
  value: string;
  /** What completes it. */
  ghost: string;
  /** The field's own type, in the ghost's ink. */
  style: TextStyle;
  /** Where the field's text is; all of the parent when not said. */
  place?: StyleProp<ViewStyle>;
}

/**
 * The completion of what is typed in a field, drawn over it: a clear copy of
 * the value pushes it to where the value ends.
 */
export function GhostText({ value, ghost, style, place = StyleSheet.absoluteFill }: GhostTextProps): React.JSX.Element {
  return (
    <View aria-hidden style={[place, styles.ghost]}>
      <Text numberOfLines={1} ellipsizeMode="clip" style={[style, WEB_CUT_WITHOUT_MARK]}>
        <Text style={styles.clear}>{value}</Text>
        {ghost}
      </Text>
    </View>
  );
}

/**
 * react-native-web draws an ellipsis on every one-line text, `ellipsizeMode`
 * or not, and here it would lie over the typed text. React Native has no such
 * style; a device ignores it and cuts by `ellipsizeMode="clip"`.
 */
const WEB_CUT_WITHOUT_MARK: object = { textOverflow: 'clip' };

const styles = StyleSheet.create({
  ghost: { justifyContent: 'center', overflow: 'hidden', pointerEvents: 'none' },
  clear: { color: 'transparent' },
});
