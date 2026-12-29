import * as React from 'react';
import { StyleSheet, View } from 'react-native';

import { effectiveEmphasis, focusesCancel, inSlotOrder, type AlertDialogButton } from './AlertDialog.base';
import { ALERT_DIALOG_ACTIONS, ALERT_DIALOG_NATIVE } from './AlertDialog.metrics';
import type { AlertDialogProps } from './AlertDialog.types.native';
import { FooterButton, spinnerRoom, stackMargin } from './AlertDialogFooter.native.button';
import { EN_US_ALERT_DIALOG_LABELS } from '../../../copy/en-US/alert-dialog';
import { focusOn } from '../../../platform/focus.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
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
  /** Told which button opened with the focus, for the column to keep it in view. */
  opening: React.RefObject<View | null>;
}

/**
 * The focus, on the button that owns it, when the dialog opens. A button that
 * turns inactive while it holds the focus would drop it, in a browser, on the
 * page behind: the dialog takes it, as MUI's does.
 */
function useFooterFocus({ wanted, inactive, shown, focusDialog, opening }: FooterFocus) {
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
    opening.current = latest.current.inactive[wanted] ? null : (wanted === 'cancel' ? cancel : confirm).current;
    if (opening.current) focusOn(opening.current);
    else latest.current.focusDialog();
  }, [cancel, confirm, wanted, shown, opening]);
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

const openingButton = (
  initialFocus: AlertDialogProps['initialFocus'],
  emphasis: AlertDialogButton,
): AlertDialogButton => (focusesCancel(initialFocus, emphasis) ? 'cancel' : 'confirm');

type AlertDialogFooterProps = Pick<
  AlertDialogProps,
  'variant' | 'cancelText' | 'confirmText' | 'showCancel' | 'loading' | 'confirmDisabled' | 'initialFocus' | 'emphasis'
> &
  Pick<FooterFocus, 'shown' | 'focusDialog' | 'opening'> & {
    /** A phone's window, where a pair takes the whole row. */
    narrow: boolean;
    onCancel: () => void;
    onConfirm: () => void;
    testID: string;
  };

/** A pair shares the row on a phone, and when the cancel is the way it asks for. */
const pairGrows = (pair: boolean, narrow: boolean, emphasis: AlertDialogButton): boolean => pair && (narrow || emphasis === 'cancel');

/**
 * The last thing in a pair's row: nothing to see, a hair wide, its gap taken
 * back. The paper makes room for it, and it can drop to an empty line of its
 * own, so the pair never wraps for what the rounding to whole pixels took.
 */
function RowSlack(): React.JSX.Element {
  const theme = useUiTheme();
  return <View style={[styles.slack, { marginStart: -theme.spacing(ALERT_DIALOG_ACTIONS.columnGapUnits) }]} />;
}

interface FooterRowProps {
  pair: boolean;
  /** The spinner's room is in the confirm: it fills its share, or it has the spinner. */
  inside: boolean;
  testID: string;
  children: React.ReactNode;
}

/**
 * The layout alone says whether the pair stacks: it wraps. The spinner's room
 * is in the row from the first layout on, so the answer is the same as the
 * dialog opens, before `loading` and during it.
 */
function FooterRow({ pair, inside, testID, children }: FooterRowProps): React.JSX.Element {
  const theme = useUiTheme();
  // The buttons bring the rest of the padding over and under the row.
  const margin = stackMargin(theme);
  return (
    // The padding is outside the row: Yoga mirrors a reversed row's top and bottom.
    <View
      style={{
        paddingTop: theme.spacing(ALERT_DIALOG_ACTIONS.topUnits) - margin,
        paddingHorizontal: theme.spacing(ALERT_DIALOG_ACTIONS.sideUnits),
        paddingBottom: theme.spacing(ALERT_DIALOG_ACTIONS.bottomUnits) - margin,
      }}
    >
      <OptionSlotContext.Provider value={WRAPPING}>
        <View
          testID={`${testID}-actions`}
          style={[
            styles.row,
            {
              columnGap: theme.spacing(ALERT_DIALOG_ACTIONS.columnGapUnits),
              // Until the spinner comes: at the start of the row, where nothing shows it.
              paddingStart: inside ? 0 : spinnerRoom(theme),
            },
          ]}
        >
          {children}
          {pair ? <RowSlack /> : null}
        </View>
      </OptionSlotContext.Provider>
    </View>
  );
}

/**
 * The buttons, the emphasised one last: at the end of the row or, once it
 * stacks, on top. They come in the same order for the screen reader.
 */
export function AlertDialogFooter({
  variant,
  cancelText = EN_US_ALERT_DIALOG_LABELS.cancel,
  confirmText = EN_US_ALERT_DIALOG_LABELS.confirm,
  showCancel = true,
  loading = false,
  confirmDisabled = false,
  initialFocus,
  emphasis: asked,
  shown,
  focusDialog,
  opening,
  narrow,
  onCancel,
  onConfirm,
  testID,
}: AlertDialogFooterProps): React.JSX.Element {
  const emphasis = effectiveEmphasis(asked, showCancel);
  const inactive = { cancel: loading || !showCancel, confirm: confirmDisabled || loading };
  const wanted = openingButton(initialFocus, emphasis);
  const focusProps = useFooterFocus({ wanted, inactive, shown, focusDialog, opening });
  const fills = pairGrows(showCancel, narrow, emphasis);
  const shared = { emphasis, variant, fills, testID };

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
    <FooterRow pair={showCancel} inside={fills || loading} testID={testID}>
      {inSlotOrder(emphasis, cancel, confirm)}
    </FooterRow>
  );
}

const styles = StyleSheet.create({
  /** Too long for one line, the last button goes on top. */
  row: { flexDirection: 'row', flexWrap: 'wrap-reverse', justifyContent: 'flex-end' },
  slack: { width: ALERT_DIALOG_NATIVE.rowSlack, height: 0 },
});
