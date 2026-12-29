import * as React from 'react';
import { Modal as RNModal, StyleSheet, View, useWindowDimensions } from 'react-native';

import { MODAL_DEFAULTS, isGlassModal } from './Modal.base';
import { modalBackdrop, modalContentPadding, modalLook, modalTextStyle } from './Modal.look.native';
import { MODAL_CONTENT_PADDING_UNITS, MODAL_PULSE } from './Modal.metrics';
import type { ModalContentProps, ModalProps } from './Modal.types.native';
import { Backdrop } from '../../../platform/backdrop.native';
import { claimFocus } from '../../../platform/focused-field.native';
import { panelTabWrap } from '../../../platform/panel-tab-wrap.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useKeyboardOverlap } from '../../../platform/keyboard-overlap.native';
import { PulseRing } from '../../../platform/pulse-ring.native';
import { OnPage } from '../../../platform/on-page.native';
import { OverlayScope } from '../../../platform/overlay-scope.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { FieldScrollView } from '../../../platform/scroll-scope.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { withDefaults } from '../../../utils/withDefaults';
import { PortalRoot, useModalPortals } from '../../utility/Portal/PortalHost.native';

type ResolvedProps = ModalProps & Required<Pick<ModalProps, keyof typeof MODAL_DEFAULTS>>;

/**
 * `onRequestClose` is not in the props' type, but a caller can still hand
 * React Native's own to the `Modal`; it is taken out so it is not spread over
 * the portals' handler.
 */
type PassedThrough = Omit<ModalProps, 'style'> & { onRequestClose?: () => void };

const styles = StyleSheet.create({
  /**
   * The web panel is `overflow-y: auto`; a `ScrollView` is React Native's.
   * It shrinks to its content and gives way once the panel hits its ceiling.
   */
  body: { flexGrow: 0, flexShrink: 1 },
  /**
   * The panel comes before the backdrop in the tree, so react-native-web's
   * focus trap, which focuses the first focusable node it meets, lands on the
   * panel as MUI's does; `zIndex` keeps it drawn above the backdrop.
   */
  panel: { zIndex: 1 },
});

/**
 * The native `Modal`: a panel over a scrim, on React Native's own `Modal`.
 *
 * The panel is the box the web draws with `panelSx`, sized and placed by the
 * same numbers (`Modal.metrics.ts`). `backdrop` is read and dropped, as on the
 * web, where `false` still renders MUI's backdrop (see NATIVE-NOTES.md).
 */
export function Modal(rawProps: ModalProps): React.JSX.Element {
  const {
    children, open, variant, size, backdrop: _backdrop, persistent, glass, gradient, glow, pulse,
    borderRadius, onClose, ...others
  } = withDefaults(rawProps, MODAL_DEFAULTS) as ResolvedProps;

  const theme = useUiTheme();
  const { width, height } = useWindowDimensions();
  const testID = resolveTestId(others, 'modal') ?? 'modal';
  const { style, onRequestClose: callerRequestClose, ...modalProps } = withoutTestIdProps(others) as PassedThrough &
    Pick<ModalProps, 'style'>;
  const isGlass = isGlassModal(variant, glass);

  // A persistent modal refuses the two routes out it did not ask for: the
  // backdrop and Escape / Android's Back (which `Modal` routes through
  // `onRequestClose`).
  const dismiss = persistent ? undefined : onClose;
  // A host of its own, as every library modal has: the app's host is under
  // this window, and one in the panel is only as tall as the panel. Back and
  // Escape close what a portal has open first, then the modal (FUT-8858).
  const portals = useModalPortals(callerRequestClose ?? dismiss);

  // Edge-to-edge leaves the window its full height under the keyboard, so the
  // overlay measures how much of it is covered and the panel gives that up.
  const keyboard = useKeyboardOverlap();
  const look = modalLook(
    theme,
    { variant, size, borderRadius, glass: isGlass, gradient, glow, pulse },
    { width, height, keyboardOverlap: keyboard.overlap },
  );

  return (
    <RNModal visible={open} transparent onRequestClose={portals.onRequestClose} {...modalProps}>
      <OverlayScope>
        <PortalRoot store={portals.store} onFocus={claimFocus}>
          <View style={look.overlay} onLayout={keyboard.onLayout}>
            <View tabIndex={-1} testID={testID} style={[look.panel, styles.panel, style]} {...panelTabWrap()}>
              {pulse ? (
                <PulseRing
                  color={theme.palette.primary.main}
                  radius={look.radius}
                  spread={MODAL_PULSE.spread}
                  durationMs={MODAL_PULSE.durationMs}
                  fadeAt={MODAL_PULSE.fadeAt}
                  opacity={MODAL_PULSE.alpha}
                  testID={`${testID}-pulse`}
                />
              ) : null}
              <FieldScrollView style={styles.body}>
                <OnPage>{renderTextChildren(children, modalTextStyle(theme))}</OnPage>
              </FieldScrollView>
            </View>
            <Backdrop testID={`${testID}-backdrop`} onPress={dismiss} style={modalBackdrop(isGlass)} />
          </View>
        </PortalRoot>
      </OverlayScope>
    </RNModal>
  );
}

Modal.displayName = 'Modal';
// The web's modal is portalled to the body: it draws nothing where it is written.
(Modal as InlineLevel).inlineLevel = true;

/** The inset body of a modal; `padding` is spacing units, or a CSS length. */
export function ModalContent(props: ModalContentProps): React.JSX.Element {
  const { children, padding, style, ...rest } = props;
  const theme = useUiTheme();
  const testID = resolveTestId(rest, 'modal-content');
  return (
    <View
      {...withoutTestIdProps(rest)}
      testID={testID}
      style={[{ padding: modalContentPadding(theme, padding, MODAL_CONTENT_PADDING_UNITS) }, style]}
    >
      {renderTextChildren(children, modalTextStyle(theme))}
    </View>
  );
}

ModalContent.displayName = 'ModalContent';
(ModalContent as InlineLevel).inlineLevel = false;
