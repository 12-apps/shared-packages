import * as React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { bodyStyle, footStyle, surfaceLook } from './PickerSheet.look.native';
import { PickerSheetHead, PickerSheetList, PickerSheetSearch } from './PickerSheet.parts.native';
import { usePickerSheetState } from './PickerSheet.state';
import type { PickerSheetProps } from './PickerSheet.types';
import { claimFocus } from '../../../platform/focused-field.native';
import { HostlessModal } from '../../../platform/hostless-modal.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useKeyboardOverlap } from '../../../platform/keyboard-overlap.native';
import { usePageLock } from '../../../platform/page-lock.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { dialogBackdrop } from '../../feedback/Dialog/Dialog.look.native';
import { METRICS as CATEGORY_SELECT_METRICS } from '../CategorySelect/CategorySelect.metrics';

/** In a browser the page stands still from mount to unmount, so it is mounted while `open`, not while the sheet fades. */
function PageLock(): null {
  usePageLock();
  return null;
}

/**
 * THE NATIVE `PickerSheet`: a bottom sheet while the window is narrower than
 * `CategorySelect`'s sheet breakpoint and a centred dialog from it, behind the
 * web's API. The head, the search and the foot stay put; the list between them
 * scrolls in what the window and the soft keyboard leave. Picking calls
 * `onPick` and nothing else: the caller decides when to close.
 */
export function PickerSheet(props: PickerSheetProps): React.JSX.Element {
  const { open, onClose, title, foot, dataTestId = 'picker-sheet', animated = true } = props;
  const theme = useUiTheme();
  const sheet = useWindowDimensions().width < CATEGORY_SELECT_METRICS.sheetBreakpoint;
  const keyboard = useKeyboardOverlap();
  const state = usePickerSheetState(props);
  const baseId = React.useId();
  const listId = `${baseId}-list`;
  const rowId = (index: number): string => `${baseId}-row-${index}`;
  const look = surfaceLook(theme, sheet, keyboard.overlap);
  // A press and a back event stay here: `onClose` takes nothing.
  const close = (): void => onClose();

  return (
    // The Modal is the dialog: named by the title, as the web's paper is.
    <HostlessModal
      visible={open}
      transparent
      animationType={animated ? 'fade' : 'none'}
      onRequestClose={close}
      aria-label={title}
    >
      <View style={look.overlay} onLayout={keyboard.onLayout} onFocus={claimFocus}>
        {open ? <PageLock /> : null}
        <Pressable
          aria-hidden
          tabIndex={-1}
          testID={`${dataTestId}-backdrop`}
          onPress={close}
          style={[StyleSheet.absoluteFill, dialogBackdrop(false)]}
        />
        <View testID={dataTestId} style={look.paper}>
          <PickerSheetHead
            kicker={props.kicker}
            title={title}
            closeLabel={props.closeLabel}
            onClose={close}
            dataTestId={dataTestId}
          />
          <View style={bodyStyle(theme)}>
            <PickerSheetSearch
              state={state}
              placeholder={props.searchPlaceholder}
              label={props.searchLabel}
              listId={listId}
              rowId={rowId}
              dataTestId={dataTestId}
            />
            <PickerSheetList
              state={state}
              listId={listId}
              rowId={rowId}
              createLabel={props.createLabel}
              createMeta={props.createMeta}
              emptyText={props.emptyText}
              dataTestId={dataTestId}
            />
            {foot ? (
              <Text testID={`${dataTestId}-foot`} style={footStyle(theme)}>
                {foot}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    </HostlessModal>
  );
}

(PickerSheet as InlineLevel).inlineLevel = true;
