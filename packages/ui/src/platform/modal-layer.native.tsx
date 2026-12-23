import * as React from 'react';
import { View, type ModalProps, type StyleProp, type ViewStyle } from 'react-native';

import { Backdrop } from './backdrop.native';
import { moveKeyboardFocus } from './focus.native';
import { claimFocus } from './focused-field.native';
import { useKeyboardOverlap } from './keyboard-overlap.native';
import { PageModal } from '../provider/PageTheme.native';
import { NoRefreshScope } from './refresh-scope.native';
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

/** The part of a browser `useReturnFocus` reads; React Native's own types have none of it. */
interface FocusDocument {
  activeElement: unknown;
  body: unknown;
  contains: (node: unknown) => boolean;
}

function browserDocument(): FocusDocument | null {
  const holder = globalThis as { document?: FocusDocument };
  return holder.document ?? null;
}

/**
 * Gives the keyboard's focus back to what had it when the layer opened.
 *
 * react-native-web's focus trap records the element to restore in its own
 * mount effect, which runs AFTER the paper's: a paper that focuses its title
 * on mount (the SequenceResolver) made the trap record that title, and closing
 * left focus on `<body>`. The opener is read here in a layout effect, before
 * any effect of the paper's, and given back once the modal is gone (`onDismiss`,
 * or the layer unmounting), only when focus fell to the page: a caller that
 * sent it somewhere on close keeps that. A device has no `document`: nothing
 * runs there.
 */
function useReturnFocus(open: boolean): () => void {
  const opener = React.useRef<unknown>(null);
  React.useLayoutEffect(() => {
    const doc = browserDocument();
    if (open && doc) opener.current = doc.activeElement;
  }, [open]);
  const giveBack = React.useCallback((): void => {
    const doc = browserDocument();
    const target = opener.current;
    opener.current = null;
    if (!doc || !target || target === doc.body || !doc.contains(target)) return;
    if (doc.activeElement && doc.activeElement !== doc.body) return;
    moveKeyboardFocus(target);
  }, []);
  React.useEffect(() => giveBack, [giveBack]);
  return giveBack;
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
  onDismiss,
  ...modalProps
}: ModalLayerProps): React.JSX.Element {
  const keyboard = useKeyboardOverlap();
  const portals = useModalPortals(onRequestBack ?? onRequestDismiss);
  const giveFocusBack = useReturnFocus(open);
  const dismissed = React.useCallback((): void => {
    giveFocusBack();
    onDismiss?.();
  }, [giveFocusBack, onDismiss]);
  return (
    <PageModal visible={open} transparent onRequestClose={portals.onRequestClose} onDismiss={dismissed} {...modalProps}>
      {/* A field in here is not in whatever renders this layer, a drawer say. */}
      <NoRefreshScope>
        <PortalRoot store={portals.store} onFocus={claimFocus}>
          <View testID={layerTestID} style={[layerStyle, liftStyle(keyboard.overlap)]} onLayout={keyboard.onLayout}>
            {backdrop ? <Backdrop testID={backdrop.testID} onPress={onRequestDismiss} style={backdrop.style} /> : null}
            {typeof children === 'function' ? children(keyboard.overlap) : children}
          </View>
        </PortalRoot>
      </NoRefreshScope>
    </PageModal>
  );
}
