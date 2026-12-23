import * as React from 'react';
import { ActivityIndicator, Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import type { AlertDialogButton } from './AlertDialog.base';
import { ALERT_DIALOG_ACTIONS, ALERT_DIALOG_BUTTON_HEIGHT, ALERT_DIALOG_NATIVE } from './AlertDialog.metrics';
import type { AlertDialogProps } from './AlertDialog.types.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { BUTTON_ICON_GAP_UNITS, BUTTON_SIZES } from '../../form/Button/Button.metrics';
import { Button } from '../../form/Button/Button.native';

/** What the spinner and its gap add to the button that is busy. */
export const spinnerRoom = (theme: UiTheme): number =>
  (Platform.OS === 'ios' ? ALERT_DIALOG_NATIVE.iosSpinnerPx : ALERT_DIALOG_ACTIONS.spinnerPx) + theme.spacing(BUTTON_ICON_GAP_UNITS);

/**
 * Half the gap between two stacked buttons, over and under each. A `rowGap`
 * would open under the empty line of `RowSlack` too, and Yoga swaps the top and
 * the bottom margin in a reversed row: only two equal halves hold their place.
 */
export const stackMargin = (theme: UiTheme): number => theme.spacing(ALERT_DIALOG_ACTIONS.rowGapUnits) / 2;

function LoadingSpinner({ testID }: { testID: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <ActivityIndicator
      // iOS draws two sizes only.
      size={Platform.OS === 'ios' ? 'small' : ALERT_DIALOG_ACTIONS.spinnerPx}
      color={theme.palette.action.disabled}
      testID={testID}
    />
  );
}

/**
 * The confirm of a pair that shares the row is as wide before the spinner comes
 * as with it: the spinner's room is split between its two sides, where a button
 * that fills its share shows nothing of it.
 */
const confirmStyle = (room: number, fills: boolean, busy: boolean): ViewStyle | undefined => {
  if (!busy && !fills) return undefined;
  // The spinner widens the shortest label too, so every label is wider by the same.
  const minWidth = ALERT_DIALOG_NATIVE.buttonMinWidth + room;
  return busy ? { minWidth } : { minWidth, paddingHorizontal: BUTTON_SIZES.md.paddingHorizontal + room / 2 };
};

interface FooterButtonProps {
  button: AlertDialogButton;
  /** The button drawn solid. */
  emphasis: AlertDialogButton;
  variant: AlertDialogProps['variant'];
  /** It fills its share of the row, or the whole of one it has to itself. */
  fills: boolean;
  disabled: boolean;
  /** Only the button that does the work says it is at it. */
  busy?: boolean;
  focus: Pick<React.ComponentProps<typeof Button>, 'onFocus' | 'onBlur'> & { ref: React.Ref<View> };
  onPress: () => void;
  testID: string;
  children: React.ReactNode;
}

export function FooterButton({
  button,
  emphasis,
  variant,
  fills,
  disabled,
  busy = false,
  focus,
  onPress,
  testID,
  children,
}: FooterButtonProps): React.JSX.Element {
  const theme = useUiTheme();
  const solid = button === 'confirm' && variant === 'destructive' ? 'danger' : 'primary';
  const look =
    button === emphasis ? ({ variant: 'solid', color: solid } as const) : ({ variant: 'outline', color: 'neutral' } as const);
  return (
    <View style={[styles.slot, { marginVertical: stackMargin(theme) }, fills ? styles.fills : null]}>
      <Button
        {...focus}
        {...look}
        minTapHeight={ALERT_DIALOG_BUTTON_HEIGHT}
        disabled={disabled}
        aria-busy={button === 'confirm' ? busy : undefined}
        icon={busy ? <LoadingSpinner testID={`${testID}-loading-spinner`} /> : undefined}
        style={button === 'confirm' ? confirmStyle(spinnerRoom(theme), fills, busy) : undefined}
        onPress={onPress}
        testID={`${testID}-${button}-button`}
      >
        {children}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  /** Never wider than the row, so a long label wraps inside its button. */
  slot: { flexShrink: 1, minWidth: 0, maxWidth: '100%' },
  fills: { flexGrow: 1 },
});
