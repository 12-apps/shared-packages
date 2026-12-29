import * as React from 'react';
import { Modal, View, type ModalProps, type StyleProp, type ViewStyle } from 'react-native';

import { Backdrop, KEEPS_ITS_CLICK } from './backdrop.native';
import { ShownLayerScope, useModalShownLayer } from './focus-on-show.native';
import { claimFocus } from './focused-field.native';
import { useKeyboardOverlap } from './keyboard-overlap.native';
import { OnPage } from './on-page.native';
import { OverlayScope } from './overlay-scope.native';
import { ReturnFocus } from './return-focus.native';
import { PortalRoot, useModalPortals } from '../components/utility/Portal/PortalHost.native';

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
  /**
   * Back and Escape alone, where they must not follow the backdrop: a
   * persistent overlay that still closes on them, as the web's does when it
   * puts Escape back itself. Left out, they follow `onRequestDismiss`.
   */
  onRequestBack?: () => void;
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
 *
 * The keyboard's focus goes back to what opened the layer (`ReturnFocus`).
 *
 * In a browser no click in it goes on to a `Pressable` the overlay is written in.
 *
 * It is a portal host too: a list opened in the paper is drawn over it, and
 * Back and Escape close that list before the layer.
 */
export function ModalLayer({
  open,
  onRequestDismiss,
  onRequestBack,
  backdrop,
  layerStyle,
  liftStyle,
  layerTestID,
  children,
  ...modalProps
}: ModalLayerProps): React.JSX.Element {
  const keyboard = useKeyboardOverlap();
  const portals = useModalPortals(onRequestBack ?? onRequestDismiss);
  // A field in here that asks for the focus as it mounts waits until the window can take it.
  const shown = useModalShownLayer(open, modalProps.onShow);
  return (
    <Modal
      visible={open}
      transparent
      onRequestClose={portals.onRequestClose}
      {...modalProps}
      onShow={shown.onShow}
      // On the `Modal` itself, which holds what its portals draw too: the `View` below holds the paper alone.
      {...KEEPS_ITS_CLICK}
    >
      <ReturnFocus />
      {/* A field in here is not in whatever renders this layer, a drawer say. */}
      <OverlayScope>
        <ShownLayerScope layer={shown.layer}>
          <PortalRoot store={portals.store} onFocus={claimFocus}>
            <View testID={layerTestID} style={[layerStyle, liftStyle(keyboard.overlap)]} onLayout={keyboard.onLayout}>
              {backdrop ? <Backdrop testID={backdrop.testID} onPress={onRequestDismiss} style={backdrop.style} /> : null}
              <OnPage>{typeof children === 'function' ? children(keyboard.overlap) : children}</OnPage>
            </View>
          </PortalRoot>
        </ShownLayerScope>
      </OverlayScope>
    </Modal>
  );
}
