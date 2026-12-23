import * as React from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps, type TextStyle } from 'react-native';

export interface PlaceholderFieldProps extends Omit<TextInputProps, 'style' | 'placeholderTextColor' | 'defaultValue'> {
  fieldRef: React.RefObject<TextInput | null>;
  /** The placeholder's colour. */
  placeholderInk: string;
  style: TextStyle;
}

/**
 * A ONE-LINE FIELD WHOSE PLACEHOLDER ENDS IN AN ELLIPSIS.
 *
 * React Native has no prop for how a `TextInput` ends a placeholder too long for
 * it: Android gets it as the `EditText`'s hint and iOS as an attributed string,
 * neither with a truncation set, and a browser cuts it at the edge. So the words
 * are drawn here, as a `Text` over the empty field, and a press goes through it.
 *
 * The field keeps its own `placeholder`, in no colour, and is named by it: the
 * drawn words are for the eye alone.
 */
export function PlaceholderField({
  fieldRef,
  placeholder,
  placeholderInk,
  value,
  onChangeText,
  style,
  ...field
}: PlaceholderFieldProps): React.JSX.Element {
  // What a field whose caller holds no `value` has in it.
  const [typed, setTyped] = React.useState('');
  const isEmpty = !(value ?? typed);
  return (
    <View style={styles.row}>
      <TextInput
        ref={fieldRef}
        aria-label={placeholder}
        {...field}
        value={value}
        onChangeText={(text) => {
          setTyped(text);
          onChangeText?.(text);
        }}
        placeholder={placeholder}
        placeholderTextColor="transparent"
        style={style}
      />
      {placeholder && isEmpty ? (
        <View aria-hidden style={styles.over}>
          <Text numberOfLines={1} ellipsizeMode="tail" style={[wordsStyle(style), { color: placeholderInk }]}>
            {placeholder}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** What of the field's style moves or shapes its words. */
const wordsStyle = ({
  fontFamily,
  fontSize,
  fontWeight,
  letterSpacing,
  includeFontPadding,
  opacity,
  paddingHorizontal,
}: TextStyle): TextStyle => ({
  fontFamily,
  fontSize,
  fontWeight,
  letterSpacing,
  includeFontPadding,
  opacity,
  paddingHorizontal,
});

const styles = StyleSheet.create({
  // A row, so the field keeps its own height and grows with the text scale.
  row: { flex: 1, minWidth: 0, flexDirection: 'row' },
  over: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', pointerEvents: 'none' },
});
