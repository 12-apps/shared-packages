import * as React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { dialogShapeOf, hasSpacingSlot, withDialogDefaults } from './Dialog.helpers';
import {
  dialogBackdrop,
  dialogKeyboardLift,
  dialogLook,
  dialogSheetGrip,
  padsBottom,
} from './Dialog.look.native';
import {
  DIALOG_BODY_PADDING_UNITS,
  DIALOG_PHONE_BELOW_PX,
  DIALOG_PULSE,
  DIALOG_SIDE_PANEL_FROM_PX,
} from './Dialog.metrics';
import type { DialogProps } from './Dialog.types.native';
import {
  DialogActions,
  DialogContent,
  DialogHeader,
  DialogTitledContext,
  dialogBodyTextStyle,
} from './DialogParts.native';
import { useKeyboardOverlap } from '../../../platform/keyboard-overlap.native';
import { PulseRing } from '../../../platform/pulse-ring.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { PortalRoot, useModalPortals } from '../../utility/Portal/PortalHost.native';

// The shared stories import all four names from `./Dialog`, which resolves here
// under Metro and in the native Storybook; the slots live in their own file to
// keep this one about the envelope, and are re-exported so that import works.
export { DialogActions, DialogContent, DialogHeader } from './DialogParts.native';

/**
 * The dialog body. Consumers that pass raw children (no `DialogContent`) would
 * render them flush against the paper edges — give them comfortable default
 * padding; `DialogContent`/`DialogActions` users keep managing their own.
 *
 * The web can also catch a slot passed through a COMPONENT boundary, with a
 * `:has()` selector that asks the DOM one step after React could. React Native
 * has no such selector, so only the element-type check runs here — see
 * NATIVE-NOTES.md.
 */
const styles = StyleSheet.create({
  /** Same sizing `DialogParts`' content slot uses, so a raw body behaves like one. */
  rawBody: { flexGrow: 1, flexShrink: 1 },
});

function bodyOf(theme: UiTheme, children: React.ReactNode, hasTitle: boolean): React.ReactNode {
  if (hasSpacingSlot(children, [DialogContent, DialogActions])) return children;
  const top = hasTitle ? DIALOG_BODY_PADDING_UNITS.topUnderTitle : DIALOG_BODY_PADDING_UNITS.top;
  // A `ScrollView`, not a `View`: MUI's paper is `overflow-y: auto`, so
  // overlong raw children scroll on the web. The native paper is `maxHeight:
  // '100%'` with its overflow hidden, so a plain wrapper clipped them with no
  // way to reach the rest. `DialogContent` already gets this treatment; raw
  // children were the one path that did not.
  return (
    <ScrollView
      style={styles.rawBody}
      contentContainerStyle={{
        paddingHorizontal: theme.spacing(DIALOG_BODY_PADDING_UNITS.horizontal),
        paddingBottom: theme.spacing(DIALOG_BODY_PADDING_UNITS.bottom),
        paddingTop: theme.spacing(top),
      }}
    >
      {renderTextChildren(children, dialogBodyTextStyle(theme))}
    </ScrollView>
  );
}

/**
 * Whether a `<DialogHeader>` arrived as a CHILD rather than through the `title`
 * prop.
 *
 * The web tightens a body under a title with
 * `.MuiDialogTitle-root + &.MuiDialogContent-root` — a CSS sibling selector, so
 * it fires however the title got there. Native reads a context instead, and the
 * context was set from the `title` prop alone, which is the composition nothing
 * uses: every story and `Dialog.md` write the header as a child, and those
 * bodies took the untitled 24px inset where the web gives them 12px.
 */
function hasHeaderChild(children: React.ReactNode): boolean {
  return React.Children.toArray(children).some(
    (child) => React.isValidElement(child) && child.type === DialogHeader,
  );
}

export function Dialog(rawProps: DialogProps): React.JSX.Element {
  const {
    children, open, variant, size, title, description, showCloseButton, closeLabel, backdrop: _backdrop,
    persistent, glass, gradient: _gradient, glow, pulse, borderRadius, onClose, ...others
  } = withDialogDefaults(rawProps);

  const theme = useUiTheme();
  // `side-panel` reads the window here, inside the package, as the web reads
  // its media query: the panel from 900px, the edge-to-edge sheet below it.
  const { width } = useWindowDimensions();
  const shape = dialogShapeOf(variant, width >= DIALOG_SIDE_PANEL_FROM_PX);
  const phone = width < DIALOG_PHONE_BELOW_PX;
  // Null with no provider above, which is no inset.
  const insets = React.useContext(SafeAreaInsetsContext);
  const testID = resolveTestId(others, 'dialog');
  const { style, ...modalProps } = withoutTestIdProps(others);

  // A persistent dialog refuses both routes out that are not a button: the
  // backdrop and Escape (which `Modal` routes through `onRequestClose`).
  const dismiss = persistent ? undefined : onClose;
  const portals = useModalPortals(dismiss);

  // Edge-to-edge defeats the `SOFT_INPUT_ADJUST_RESIZE` that `Modal` asks for,
  // so the window never shrinks for the keyboard and nothing else moves the
  // paper: the overlay measures how much of it the keyboard covers and takes
  // that off the paper's room itself (FUT-3021).
  const keyboard = useKeyboardOverlap();
  // The keyboard's overlap already covers the home indicator: never both.
  const safeBottom = padsBottom(style) ? undefined : Math.max(0, (insets?.bottom ?? 0) - keyboard.overlap);
  const look = dialogLook(theme, { variant: shape, size, borderRadius, glass, glow, pulse, phone, safeBottom });

  return (
    <Modal visible={open} transparent onRequestClose={portals.onRequestClose} {...modalProps}>
      <PortalRoot store={portals.store}>
        <View
          style={[look.overlay, dialogKeyboardLift(theme, shape, keyboard.overlap, phone)]}
          onLayout={keyboard.onLayout}
        >
          <Pressable
            aria-hidden
            tabIndex={-1}
            testID={`${testID}-backdrop`}
            onPress={dismiss}
            style={[StyleSheet.absoluteFill, dialogBackdrop(glass)]}
          />
          <View
            testID={testID}
            style={[look.paper, style]}
          >
            {shape === 'sheet' ? (
              <View aria-hidden testID={`${testID}-grip`} style={dialogSheetGrip(theme)} />
            ) : null}
            {pulse ? (
              <PulseRing
                color={theme.palette.primary.main}
                radius={look.radius}
                squareFoot={look.squareFoot}
                spread={DIALOG_PULSE.spread}
                durationMs={DIALOG_PULSE.durationMs}
                fadeAt={DIALOG_PULSE.fadeAt}
                opacity={DIALOG_PULSE.alpha}
                testID={`${testID}-pulse`}
              />
            ) : null}
            <DialogTitledContext.Provider value={Boolean(title) || hasHeaderChild(children)}>
              {title ? (
                <DialogHeader
                  title={title}
                  subtitle={description}
                  showCloseButton={showCloseButton}
                  closeLabel={closeLabel}
                  onClose={onClose}
                  dataTestId={testID}
                />
              ) : null}
              {bodyOf(theme, children, Boolean(title))}
            </DialogTitledContext.Provider>
          </View>
        </View>
      </PortalRoot>
    </Modal>
  );
}

Dialog.displayName = 'Dialog';
