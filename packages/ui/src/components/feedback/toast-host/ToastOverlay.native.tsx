import * as React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { HOSTED_TOAST_LAYER, TOAST_LAYER } from './toast-host.layer.native';
import { useKeyboardOverlapInWindow } from '../../../platform/keyboard-overlap.native';
import { OverlayScope } from '../../../platform/overlay-scope.native';
import { Portal } from '../../utility/Portal/Portal.native';
import type { PortalStore } from '../../utility/Portal/portal-store.native';

/** What is not free at each edge of the layer, in dp: the safe area, and at the bottom what the keyboard covers. */
export interface ToastEdges {
  top: number;
  right: number;
  bottom: number;
  left: number;
  /** The keyboard's overlap alone. It already contains the home indicator's inset. */
  keyboard: number;
}

/**
 * THE LAYER EVERY TOAST OF THIS LIBRARY IS DRAWN IN. Internal: `ToastHost`
 * (`feedback/Toast`, `feedback/Sonner`) and `feedback/ToastLayer` place their
 * toasts in it.
 *
 * It fills its parent and lets every touch through. `portal` names the host
 * that draws it, over what is written after it; `null` draws it in place.
 */
export function ToastOverlay({ portal, children }: {
  portal: PortalStore | null;
  children: (edges: ToastEdges) => React.ReactNode;
}): React.JSX.Element {
  const insets = React.useContext(SafeAreaInsetsContext);
  // The root view may start under a header, so the layer is measured in the window.
  const { overlap, onLayout, ref } = useKeyboardOverlapInWindow();
  const { top = 0, right = 0, bottom = 0, left = 0 } = insets ?? {};
  const layer = (
    <View ref={ref} style={portal?.ofModal ? styles.hosted : styles.layer} onLayout={onLayout}>
      <OverlayScope>{children({ top, right, bottom, left, keyboard: overlap })}</OverlayScope>
    </View>
  );
  return portal ? <Portal>{layer}</Portal> : layer;
}

const styles = StyleSheet.create({ layer: TOAST_LAYER, hosted: HOSTED_TOAST_LAYER });
