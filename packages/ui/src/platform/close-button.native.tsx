import * as React from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '../icons/Icon.native';
import { useUiTheme } from '../provider/use-ui-theme.native';

/** MUI's default `IconButton`: 8 px around a 24 px glyph, 12 px into the edge it closes. */
const CLOSE_BUTTON = { padding: 8, iconSize: 24, edgeOffset: -12 } as const;

export interface CloseButtonProps {
  onPress: () => void;
  testID: string;
  label: string;
  /** The glyph's colour; `IconButton`'s own resting colour when omitted. */
  color?: string;
  /** `IconButton edge="end"`: the glyph, not its padding, lines up with the row's end. */
  edgeEnd?: boolean;
}

/** The X in an overlay's header (`Dialog`, `Drawer`). */
export function CloseButton({ onPress, testID, label, color, edgeEnd = false }: CloseButtonProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Pressable
      role="button"
      aria-label={label}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.close,
        edgeEnd ? styles.edgeEnd : null,
        pressed ? { backgroundColor: theme.palette.action.hover } : null,
      ]}
    >
      <Icon name="Close" size={CLOSE_BUTTON.iconSize} color={color ?? theme.palette.action.active} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  close: {
    padding: CLOSE_BUTTON.padding,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  edgeEnd: { marginRight: CLOSE_BUTTON.edgeOffset },
});
