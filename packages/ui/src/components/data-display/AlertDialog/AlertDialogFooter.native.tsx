import * as React from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { effectiveEmphasis, focusesCancel, inSlotOrder, type AlertDialogButton } from './AlertDialog.base';
import { ALERT_DIALOG_ACTIONS, ALERT_DIALOG_BUTTON_HEIGHT } from './AlertDialog.metrics';
import type { AlertDialogProps } from './AlertDialog.types.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { focusOn } from '../../../platform/focus.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Button } from '../../form/Button/Button.native';
import { OptionSlotContext, type OptionSlot } from '../../layout/ChoiceRow/option-slot.native';

/** The buttons' labels take a second line rather than lose their end, as in a `ChoiceRow`. */
const WRAPPING: OptionSlot = {
  wrap: true,
  measure: false,
  register: () => () => undefined,
  report: () => undefined,
};

interface FooterFocus {
  /** Which button opens with the focus. */
  wanted: AlertDialogButton;
  /** The buttons that cannot hold the focus: off, or not drawn. */
  inactive: Record<AlertDialogButton, boolean>;
  /**
   * The window is up. Before that a device cannot move its screen reader, and
   * in a browser the modal has yet to note who had the focus, to give it back.
   */
  shown: boolean;
  /** Where the focus goes when no button can hold it. */
  focusDialog: () => void;
}

/**
 * The focus, on the button that owns it, when the dialog opens. A button that
 * turns inactive while it holds the focus would drop it, in a browser, on the
 * page behind: the dialog takes it, as MUI's does.
 */
function useFooterFocus({ wanted, inactive, shown, focusDialog }: FooterFocus) {
  const refs = { cancel: React.useRef<View>(null), confirm: React.useRef<View>(null) };
  const held = React.useRef<AlertDialogButton | null>(null);
  const latest = React.useRef({ inactive, focusDialog });
  React.useEffect(() => {
    latest.current = { inactive, focusDialog };
    if (!held.current || !inactive[held.current]) return;
    held.current = null;
    focusDialog();
  });
  const { cancel, confirm } = refs;
  React.useEffect(() => {
    if (!shown) return;
    if (latest.current.inactive[wanted]) latest.current.focusDialog();
    else focusOn((wanted === 'cancel' ? cancel : confirm).current);
  }, [cancel, confirm, wanted, shown]);
  return (button: AlertDialogButton) => ({
    ref: refs[button],
    onFocus: () => {
      held.current = button;
    },
    onBlur: () => {
      held.current = null;
    },
  });
}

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

const openingButton = (
  initialFocus: AlertDialogProps['initialFocus'],
  emphasis: AlertDialogButton,
): AlertDialogButton => (focusesCancel(initialFocus, emphasis) ? 'cancel' : 'confirm');

interface FooterButtonProps {
  button: AlertDialogButton;
  /** The button drawn solid. */
  emphasis: AlertDialogButton;
  variant: AlertDialogProps['variant'];
  /** A lone button keeps its own width. */
  grows: boolean;
  disabled: boolean;
  /** Only the button that does the work says it is at it. */
  busy?: boolean;
  focus: ReturnType<ReturnType<typeof useFooterFocus>>;
  onPress: () => void;
  testID: string;
  children: React.ReactNode;
}

function FooterButton({
  button,
  emphasis,
  variant,
  grows,
  disabled,
  busy,
  focus,
  onPress,
  testID,
  children,
}: FooterButtonProps): React.JSX.Element {
  const solid = button === 'confirm' && variant === 'destructive' ? 'danger' : 'primary';
  const look =
    button === emphasis ? ({ variant: 'solid', color: solid } as const) : ({ variant: 'outline', color: 'neutral' } as const);
  return (
    <View style={[styles.slot, grows ? styles.grown : null]}>
      <Button
        {...focus}
        {...look}
        minTapHeight={ALERT_DIALOG_BUTTON_HEIGHT}
        disabled={disabled}
        aria-busy={busy}
        icon={busy ? <LoadingSpinner testID={`${testID}-loading-spinner`} /> : undefined}
        onPress={onPress}
        testID={`${testID}-${button}-button`}
      >
        {children}
      </Button>
    </View>
  );
}

type AlertDialogFooterProps = Pick<
  AlertDialogProps,
  'variant' | 'cancelText' | 'confirmText' | 'showCancel' | 'loading' | 'confirmDisabled' | 'initialFocus' | 'emphasis'
> &
  Pick<FooterFocus, 'shown' | 'focusDialog'> & {
    /** A phone's window, where a pair takes the whole row. */
    narrow: boolean;
    onCancel: () => void;
    onConfirm: () => void;
    testID: string;
  };

/**
 * The buttons, the emphasised one last: at the end of the row or, once it
 * stacks, on top. They come in the same order for the screen reader.
 */
export function AlertDialogFooter({
  variant,
  cancelText = EN_US_UI_LABELS.alertDialog.cancel,
  confirmText = EN_US_UI_LABELS.alertDialog.confirm,
  showCancel = true,
  loading = false,
  confirmDisabled = false,
  initialFocus,
  emphasis: asked,
  shown,
  focusDialog,
  narrow,
  onCancel,
  onConfirm,
  testID,
}: AlertDialogFooterProps): React.JSX.Element {
  const theme = useUiTheme();
  const emphasis = effectiveEmphasis(asked, showCancel);
  const inactive = { cancel: loading || !showCancel, confirm: confirmDisabled || loading };
  const wanted = openingButton(initialFocus, emphasis);
  const focusProps = useFooterFocus({ wanted, inactive, shown, focusDialog });
  const shared = { emphasis, variant, grows: showCancel && (narrow || emphasis === 'cancel'), testID };

  const cancel = showCancel ? (
    <FooterButton
      key="cancel"
      button="cancel"
      {...shared}
      disabled={inactive.cancel}
      focus={focusProps('cancel')}
      onPress={onCancel}
    >
      {cancelText}
    </FooterButton>
  ) : null;
  const confirm = (
    <FooterButton
      key="confirm"
      button="confirm"
      {...shared}
      disabled={inactive.confirm}
      busy={loading}
      focus={focusProps('confirm')}
      onPress={onConfirm}
    >
      {confirmText}
    </FooterButton>
  );

  return (
    // The padding is outside the row: Yoga mirrors a reversed row's top and bottom.
    <View
      style={{
        paddingTop: theme.spacing(ALERT_DIALOG_ACTIONS.topUnits),
        paddingHorizontal: theme.spacing(ALERT_DIALOG_ACTIONS.sideUnits),
        paddingBottom: theme.spacing(ALERT_DIALOG_ACTIONS.bottomUnits),
      }}
    >
      <OptionSlotContext.Provider value={WRAPPING}>
        <View
          testID={`${testID}-actions`}
          style={[
            styles.row,
            {
              columnGap: theme.spacing(ALERT_DIALOG_ACTIONS.columnGapUnits),
              rowGap: theme.spacing(ALERT_DIALOG_ACTIONS.rowGapUnits),
            },
          ]}
        >
          {inSlotOrder(emphasis, cancel, confirm)}
        </View>
      </OptionSlotContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap-reverse', justifyContent: 'flex-end' },
  /** Never wider than the row, so a long label wraps inside its button. */
  slot: { flexShrink: 1, minWidth: 0, maxWidth: '100%' },
  grown: { flexGrow: 1 },
});
