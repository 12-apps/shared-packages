import * as React from 'react';
import { Pressable } from 'react-native';

import { TOAST_CLOSE } from './toast-host.metrics';
import { Icon } from '../../../icons/Icon.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { Notice } from '../../../tokens/notice';

/** The button that sends a toast away: MUI's small `IconButton`, reached by a 44px touch. */
export function ToastCloseButton({ label, notice: { inks, controlWash }, testID, onPress }: {
  label: string;
  notice: Notice;
  testID: string;
  onPress: () => void;
}): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Pressable
      role="button"
      aria-label={label}
      testID={testID}
      hitSlop={TOAST_CLOSE.hitSlop}
      onPress={onPress}
      style={({ pressed }) => ({
        flexShrink: 0,
        padding: TOAST_CLOSE.padding,
        borderRadius: theme.radius.full,
        backgroundColor: pressed ? controlWash : 'transparent',
      })}
    >
      {({ pressed }) => <Icon name="Close" size={TOAST_CLOSE.icon} color={pressed ? inks.rest.control : inks.rest.close} />}
    </Pressable>
  );
}
