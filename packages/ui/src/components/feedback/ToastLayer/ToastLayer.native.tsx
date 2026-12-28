import * as React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { TOAST_LAYER_EDGE_GAP } from './ToastLayer.metrics';
import type {
  ToastFrameProps,
  ToastLaneProps,
  ToastLayerProps,
  ToastSlotContentProps,
  ToastSlotProps,
} from './ToastLayer.types.native';
import type { AnnounceLevel } from '../../../platform/announce.native';
import { byWhatItHolds, type InlineLevel } from '../../../platform/inline-level';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { createPortalStore, PortalContext } from '../../utility/Portal/portal-store.native';
import { Portal } from '../../utility/Portal/Portal.native';
import { ToastOverlay, type ToastEdges } from '../toast-host/ToastOverlay.native';

/**
 * How far the toasts stand from the bottom. An open keyboard covers the bar the
 * `offset` clears, and the safe area with it: the lane clears whichever is taller.
 */
const bottomRoom = (edges: ToastEdges, offset: number): number =>
  TOAST_LAYER_EDGE_GAP + Math.max(edges.bottom + offset, edges.keyboard);

/** What the layer keeps clear over and under its toasts, for a card to count out of the window's height. */
export const LayerClearContext = React.createContext(2 * TOAST_LAYER_EDGE_GAP);

/**
 * Where toasts are drawn, over the page: centred, as wide as a phone and no
 * wider (`sm`), clear of the safe area. Every touch outside a card goes through.
 *
 * The nearest `PortalHost` draws it, over what is on the screen; with none it is
 * drawn where it is written, so write it in the root view, last.
 */
export function ToastLayer({ edge = 'top', offset = 0, testId, children }: ToastLayerProps): React.JSX.Element {
  const theme = useUiTheme();
  const portal = React.useContext(PortalContext);
  const top = edge === 'top';
  const placed = (edges: ToastEdges): ViewStyle => ({
    paddingLeft: TOAST_LAYER_EDGE_GAP + edges.left,
    paddingRight: TOAST_LAYER_EDGE_GAP + edges.right,
    paddingBottom: bottomRoom(edges, top ? 0 : offset),
    ...(top ? { top: 0, paddingTop: TOAST_LAYER_EDGE_GAP + edges.top } : null),
  });
  const clear = (edges: ToastEdges): number => TOAST_LAYER_EDGE_GAP + edges.top + bottomRoom(edges, top ? 0 : offset);
  return (
    <ToastOverlay portal={portal}>
      {(edges) => (
        <View style={[styles.edges, placed(edges)]}>
          <View
            testID={testId}
            style={[styles.column, top && styles.filling, { maxWidth: theme.breakpoints.sm, gap: theme.spacing(1) }]}
          >
            <LayerClearContext.Provider value={clear(edges)}>{children}</LayerClearContext.Provider>
          </View>
        </View>
      )}
    </ToastOverlay>
  );
}

(ToastLayer as InlineLevel).inlineLevel = true;

/**
 * The part of the top column that others draw into. It fills what the queue
 * leaves of the column, so a body with its own scroller gets a definite height
 * to scroll in. What is drawn in it reads the contexts of the slot, and the
 * theme of where it is written.
 */
export function ToastSlot({ onReady, testId }: ToastSlotProps): React.JSX.Element {
  const theme = useUiTheme();
  const [store] = React.useState(() => createPortalStore());
  const entries = React.useSyncExternalStore(store.subscribe, store.entries, store.entries);
  React.useEffect(() => {
    onReady(store);
    return () => onReady(null);
  }, [store, onReady]);
  return (
    <View testID={testId} style={[styles.slot, { gap: theme.spacing(1) }]}>
      {entries.map(([key, entry]) => (
        <UiThemeContext.Provider key={key} value={entry.theme}>
          {entry.node}
        </UiThemeContext.Provider>
      ))}
    </View>
  );
}

(ToastSlot as InlineLevel).inlineLevel = false;

/** Draws `children` in a slot from anywhere in the tree; they stay live where they are written. */
export function ToastSlotContent({ into, children }: ToastSlotContentProps): React.JSX.Element {
  return (
    <PortalContext.Provider value={into}>
      <Portal>{children}</Portal>
    </PortalContext.Provider>
  );
}

(ToastSlotContent as InlineLevel).inlineLevel = true;

/** One queue's toasts. Each `ToastFrame` in it announces itself: a device reads a new view by its own live region. */
export function ToastLane({ children }: ToastLaneProps): React.JSX.Element {
  const theme = useUiTheme();
  return <View style={[styles.lane, { gap: theme.spacing(1) }]}>{children}</View>;
}

(ToastLane as InlineLevel).inlineLevel = false;

/** How the card in a frame is announced on iOS, which has no live region. */
export const AnnounceLevelContext = React.createContext<AnnounceLevel>('polite');

/** One toast in the layer: its role, its announcement, and the pauses a finger, a pointer or the focus on it asks for. */
export function ToastFrame({ role, live, onPause, onResume, children }: ToastFrameProps): React.JSX.Element {
  const level = live ?? (role === 'alert' ? 'assertive' : 'polite');
  return (
    <View
      role={role}
      aria-live={level}
      onTouchStart={onPause}
      onTouchEnd={onResume}
      onTouchCancel={onResume}
      onPointerEnter={onPause}
      onPointerLeave={onResume}
      onFocus={onPause}
      onBlur={onResume}
      style={styles.frame}
    >
      <AnnounceLevelContext.Provider value={level}>{children}</AnnounceLevelContext.Provider>
    </View>
  );
}

(ToastFrame as InlineLevel).inlineLevel = byWhatItHolds;

const styles = StyleSheet.create({
  edges: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', pointerEvents: 'box-none' },
  column: { width: '100%', pointerEvents: 'box-none' },
  // A definite height, so the slot has a height to give.
  filling: { flex: 1 },
  slot: { flexGrow: 1, flexShrink: 1, minHeight: 0, pointerEvents: 'box-none' },
  lane: { flexShrink: 0, pointerEvents: 'box-none' },
  frame: { flexShrink: 0, pointerEvents: 'box-none' },
});
