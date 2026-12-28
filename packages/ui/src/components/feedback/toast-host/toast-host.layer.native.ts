import { StyleSheet, type ViewStyle } from 'react-native';

import { TOAST_HOST } from './toast-host.metrics';
import { HOSTED_LEVEL } from '../../utility/Portal/portal-store.native';

/**
 * Android draws a sibling with a higher `elevation` over a higher `zIndex`, so
 * a bottom bar or a floating button would cover the toasts. 24 is the highest
 * step of the Material scale, and at equal elevation `zIndex` decides. A view
 * with no background casts no shadow, so the layer must never be given one.
 */
const ANDROID_ELEVATION = 24;

/** The layer over the view the host is written in. Every touch goes through it. */
export const TOAST_LAYER: ViewStyle = {
  ...StyleSheet.absoluteFill,
  zIndex: TOAST_HOST.zIndex,
  elevation: ANDROID_ELEVATION,
  overflow: 'hidden',
  pointerEvents: 'box-none',
};

/**
 * The layer in a modal's own portal host, over the whole window. It is ordered
 * with what the host draws, and with no elevation: on Android that would put
 * the toasts over an open list.
 */
export const HOSTED_TOAST_LAYER: ViewStyle = { ...TOAST_LAYER, zIndex: HOSTED_LEVEL.toasts, elevation: 0 };
