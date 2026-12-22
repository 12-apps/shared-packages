import * as React from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
  type ModalProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { claimFocus } from './focused-field.native';
import { useKeyboardOverlap } from './keyboard-overlap.native';

/** The surface behind the paper: what it paints and the id it answers to. */
export interface ModalLayerBackdrop {
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export interface ModalLayerProps
  extends Omit<ModalProps, 'visible' | 'transparent' | 'onRequestClose' | 'children' | 'style' | 'testID'> {
  open: boolean;
  /**
   * Back, Escape and a press on the backdrop; leave it out to refuse all three.
   * Not `onDismiss`: that is `Modal`'s own, told once the modal is gone, and a
   * caller's comes through with the rest of `Modal`'s props.
   */
  onRequestDismiss?: () => void;
  /** `null` draws none, so only Back and Escape dismiss. */
  backdrop: ModalLayerBackdrop | null;
  /** Where the paper sits in the window. */
  layerStyle: StyleProp<ViewStyle>;
  /** The layer's inset while the keyboard covers `overlap` dp of it. */
  liftStyle: (overlap: number) => ViewStyle | null;
  /** The layer's own id, around the backdrop and the paper. */
  layerTestID?: string;
  /** The paper; a function is told how much of the layer the keyboard covers. */
  children: React.ReactNode | ((overlap: number) => React.ReactNode);
}

/**
 * THE MODAL EVERY OVERLAY WITH A PAPER STANDS ON (`Dialog`, `Drawer`).
 *
 * A transparent `Modal`, a backdrop filling it, and the paper over that.
 * Edge-to-edge defeats the `SOFT_INPUT_ADJUST_RESIZE` that `Modal` asks for, so
 * the window never shrinks for the keyboard and nothing else moves the paper:
 * the layer measures how much of it the keyboard covers and takes that off the
 * paper's room itself (FUT-3021).
 */
export function ModalLayer({
  open,
  onRequestDismiss,
  backdrop,
  layerStyle,
  liftStyle,
  layerTestID,
  children,
  ...modalProps
}: ModalLayerProps): React.JSX.Element {
  const keyboard = useKeyboardOverlap();
  return (
    <Modal visible={open} transparent onRequestClose={onRequestDismiss} {...modalProps}>
      <View
        testID={layerTestID}
        style={[layerStyle, liftStyle(keyboard.overlap)]}
        onLayout={keyboard.onLayout}
        // A field in here is not in whatever renders this layer, a drawer say.
        onFocus={claimFocus}
      >
        {backdrop ? (
          <Pressable
            aria-hidden
            tabIndex={-1}
            testID={backdrop.testID}
            onPress={onRequestDismiss}
            style={[StyleSheet.absoluteFill, backdrop.style]}
          />
        ) : null}
        {typeof children === 'function' ? children(keyboard.overlap) : children}
      </View>
    </Modal>
  );
}
