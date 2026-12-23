import * as React from 'react';
import { Modal as RNModal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { MODAL_DEFAULTS, isGlassModal } from './Modal.base';
import { useEscapeUntilShown } from './Modal.escape.native';
import { modalBackdrop, modalContentPadding, modalLook, modalTextStyle } from './Modal.look.native';
import { MODAL_CONTENT_PADDING_UNITS, MODAL_PULSE } from './Modal.metrics';
import type { ModalContentProps, ModalProps } from './Modal.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useKeyboardOverlap } from '../../../platform/keyboard-overlap.native';
import { PulseRing } from '../../../platform/pulse-ring.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { withDefaults } from '../../../utils/withDefaults';

type ResolvedProps = ModalProps & Required<Pick<ModalProps, keyof typeof MODAL_DEFAULTS>>;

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

/** The props that name the dialog; the panel carries them until the modal is shown. */
const DIALOG_NAME_PROPS = ['aria-label', 'aria-labelledby', 'aria-describedby'] as const;
type DialogNameProps = Partial<Record<(typeof DIALOG_NAME_PROPS)[number], string>>;

function dialogNameProps(props: object): DialogNameProps {
  const named: DialogNameProps = {};
  for (const key of DIALOG_NAME_PROPS) {
    const value: unknown = (props as Record<string, unknown>)[key];
    if (typeof value === 'string') named[key] = value;
  }
  return named;
}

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
  const { style, onShow, ...modalProps } = withoutTestIdProps(others);
  const isGlass = isGlassModal(variant, glass);

  // react-native-web makes React Native's `Modal` the dialog only once it is
  // shown (`onShow`, one commit after mount). Until then the panel is the
  // dialog, with the same name, so the dialog exists from the first render
  // and there is never more than one.
  const [shown, setShown] = React.useState(false);
  React.useEffect(() => {
    if (!open) setShown(false);
  }, [open]);
  const handleShow = React.useCallback(
    (event: Parameters<NonNullable<typeof onShow>>[0]) => {
      setShown(true);
      onShow?.(event);
    },
    [onShow],
  );
  const panelDialog = shown ? null : { role: 'dialog' as const, 'aria-modal': true, ...dialogNameProps(modalProps) };

  // A persistent modal refuses the two routes out it did not ask for: the
  // backdrop and Escape / Android's Back (which `Modal` routes through
  // `onRequestClose`).
  const dismiss = persistent ? undefined : onClose;
  // The panel is the dialog before react-native-web listens for Escape: this
  // takes the key until then (FUT-8469).
  useEscapeUntilShown(open, shown, dismiss);

  // Edge-to-edge leaves the window its full height under the keyboard, so the
  // overlay measures how much of it is covered and the panel gives that up.
  const keyboard = useKeyboardOverlap();
  const look = modalLook(
    theme,
    { variant, size, borderRadius, glass: isGlass, gradient, glow, pulse },
    { width, height, keyboardOverlap: keyboard.overlap },
  );

  return (
    <RNModal visible={open} transparent onRequestClose={dismiss} {...modalProps} onShow={handleShow}>
      <View style={look.overlay} onLayout={keyboard.onLayout}>
        <View {...panelDialog} tabIndex={-1} testID={testID} style={[look.panel, styles.panel, style]}>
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
          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
            {renderTextChildren(children, modalTextStyle(theme))}
          </ScrollView>
        </View>
        <Pressable
          aria-hidden
          tabIndex={-1}
          testID={`${testID}-backdrop`}
          onPress={dismiss}
          style={[StyleSheet.absoluteFill, modalBackdrop(isGlass)]}
        />
      </View>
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
