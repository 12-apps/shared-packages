import * as React from 'react';
import { View, type ViewStyle } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import type { DrawerAnchor, DrawerPaperStyle } from './Drawer.base';
import { DRAWER_PAPER_SHADOW } from './Drawer.metrics';
import type { DrawerLength } from './Drawer.types.native';
import { ModalLayer } from '../../../platform/modal-layer.native';
import { useOptionalSafeAreaInsets } from '../../../platform/safe-area.native';
import { usePageTheme } from '../../../provider/PageTheme.native';
import { dialogBackdrop, dialogKeyboardLift } from '../../feedback/Dialog/Dialog.look.native';

/** `scrim` darkens the page, `clear` only takes the press, `none` leaves nothing there. */
export type EdgePanelBackdrop = 'scrim' | 'clear' | 'none';

export interface EdgePanelProps {
  open: boolean;
  onClose: () => void;
  anchor: DrawerAnchor;
  /** Read by a `left`/`right` panel; a `top`/`bottom` one spans the window. */
  width?: DrawerLength;
  /** Read by a `top`/`bottom` panel; a `left`/`right` one spans the window. */
  height?: DrawerLength;
  backdrop?: EdgePanelBackdrop;
  paperStyle?: DrawerPaperStyle;
  /** Painted over the paper's own colour and shadow. */
  surface?: ViewStyle;
  /** The layer's id; the paper and the backdrop derive `-paper` and `-backdrop`. */
  testID: string;
  /** The paper's accessible name: React Native's `Modal` forwards none to the device. */
  'aria-label'?: string;
  'aria-labelledby'?: string;
  children: React.ReactNode;
}

const LENGTH = /^(-?\d*\.?\d+)(%|px|[dsl]?v[hw])$/;

/**
 * A drawer length as React Native draws it. A viewport unit becomes the same
 * share of the layer, which fills the window less its insets and the keyboard.
 * A number of 1 or less is a fraction, as the web reads it.
 */
export function edgePanelLength(value: DrawerLength | undefined): number | `${number}%` | undefined {
  if (typeof value === 'number') return value <= 1 && value !== 0 ? `${value * 100}%` : value;
  const [, amount, unit] = LENGTH.exec(value ?? '') ?? [];
  if (amount === undefined) return undefined;
  return unit === 'px' ? Number(amount) : `${Number(amount)}%`;
}

/** A number here is always design px, as `paperStyle` reads it on the web. */
function paperLimit(value: DrawerPaperStyle['maxWidth']): number | `${number}%` | undefined {
  return typeof value === 'number' ? value : edgePanelLength(value);
}

/**
 * `paperStyle` in React Native's terms: only its limits need converting. One
 * that cannot be read leaves the paper's own limit, the whole layer.
 */
function paperShape({ maxWidth, maxHeight, ...corners }: DrawerPaperStyle, spansWidth: boolean): ViewStyle {
  return {
    ...corners,
    maxHeight: paperLimit(maxHeight) ?? '100%',
    maxWidth: paperLimit(maxWidth) ?? '100%',
    ...(maxWidth !== undefined && spansWidth ? { alignSelf: 'center' } : null),
  };
}

/**
 * Where the panel sits, and the inset of the edge it does NOT touch, which the
 * layer keeps. The layer's main axis is the one the panel's own length runs
 * along, so `flexShrink` holds it to the layer whatever limit a caller sets.
 */
function layerStyle(anchor: DrawerAnchor, insets: EdgeInsets): ViewStyle {
  switch (anchor) {
    case 'left':
      return { flex: 1, flexDirection: 'row', justifyContent: 'flex-start' };
    case 'right':
      return { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' };
    case 'top':
      return { flex: 1, justifyContent: 'flex-start', paddingBottom: insets.bottom };
    default:
      return { flex: 1, justifyContent: 'flex-end', paddingTop: insets.top };
  }
}

/** The paper reaches the window's edges; its content starts inside the insets there. */
function safeAreaPadding(anchor: DrawerAnchor, insets: EdgeInsets, keyboard: number): ViewStyle {
  // The keyboard covers the home indicator, so the inset counts only for what is left of it.
  const bottom = Math.max(0, insets.bottom - keyboard);
  return {
    paddingTop: anchor === 'bottom' ? 0 : insets.top,
    paddingBottom: anchor === 'top' ? 0 : bottom,
    paddingLeft: anchor === 'right' ? 0 : insets.left,
    paddingRight: anchor === 'left' ? 0 : insets.right,
  };
}

function paperSize(anchor: DrawerAnchor, width?: DrawerLength, height?: DrawerLength): ViewStyle {
  return anchor === 'left' || anchor === 'right'
    ? { width: edgePanelLength(width), height: '100%' }
    : { width: '100%', height: edgePanelLength(height) };
}

/**
 * A PANEL STANDING ON ONE EDGE OF THE WINDOW — internal, never exported.
 *
 * The frame a native `Drawer` is, and any other surface that slides from an
 * edge: the shared `ModalLayer` (backdrop, Back, Escape, keyboard lift), the
 * paper against its edge, and the safe area. It draws no chrome and adds no
 * scroller: its children fill the paper as a column.
 */
export function EdgePanel({
  open,
  onClose,
  anchor,
  width,
  height,
  backdrop = 'scrim',
  paperStyle,
  surface,
  testID,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  children,
}: EdgePanelProps): React.JSX.Element {
  const theme = usePageTheme();
  const insets = useOptionalSafeAreaInsets();
  const named = Boolean(ariaLabel ?? ariaLabelledBy);
  const paper: ViewStyle = {
    flexShrink: 1,
    overflow: 'hidden',
    backgroundColor: theme.palette.background.paper,
    boxShadow: DRAWER_PAPER_SHADOW,
    ...paperSize(anchor, width, height),
    ...surface,
    ...paperShape(paperStyle ?? {}, anchor === 'top' || anchor === 'bottom'),
  };

  return (
    <ModalLayer
      open={open}
      onRequestDismiss={() => onClose()}
      backdrop={
        backdrop === 'none'
          ? null
          : { testID: `${testID}-backdrop`, style: backdrop === 'scrim' ? dialogBackdrop(false) : null }
      }
      layerStyle={layerStyle(anchor, insets)}
      liftStyle={(overlap) => dialogKeyboardLift(theme, 'drawer', overlap)}
      layerTestID={testID}
    >
      {(overlap) => (
        <View
          testID={`${testID}-paper`}
          role={named ? 'group' : undefined}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          style={[paper, safeAreaPadding(anchor, insets, overlap)]}
        >
          {children}
        </View>
      )}
    </ModalLayer>
  );
}
