import * as React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { CardFloorContext } from './toast-room.core';
import { TOAST_LAYER_EDGE_GAP, TOAST_SLOT_SHRINK } from './ToastLayer.metrics';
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

/** In the lane over the bar the newest toast is the last one: with no room for all, the others leave at the top. */
const NewestLastContext = React.createContext(false);

/** A toast with the screen to itself gives way as far as it has to; beside others, down to its card's floor. */
const AloneContext = React.createContext(true);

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
    paddingTop: TOAST_LAYER_EDGE_GAP + edges.top,
    // The lane is as tall as its content, and never taller than the screen.
    ...(top ? { top: 0 } : { maxHeight: '100%' }),
  });
  return (
    <ToastOverlay portal={portal}>
      {(edges) => (
        <View style={[styles.edges, placed(edges)]}>
          <View
            testID={testId}
            style={[styles.column, top && styles.filling, { maxWidth: theme.breakpoints.sm, gap: theme.spacing(1) }]}
          >
            <NewestLastContext.Provider value={!top}>{children}</NewestLastContext.Provider>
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
 * to scroll in; on a short screen it gives way first, all of it, before the
 * queue. What is drawn in it reads the contexts of the slot, and the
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
      <AloneContext.Provider value={entries.length < 2}>
        {entries.map(([key, entry]) => (
          <UiThemeContext.Provider key={key} value={entry.theme}>
            {entry.node}
          </UiThemeContext.Provider>
        ))}
      </AloneContext.Provider>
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
  const newestLast = React.useContext(NewestLastContext);
  return (
    <View style={[styles.lane, newestLast && styles.newestLast, { gap: theme.spacing(1) }]}>
      <AloneContext.Provider value={React.Children.toArray(children).length < 2}>{children}</AloneContext.Provider>
    </View>
  );
}

(ToastLane as InlineLevel).inlineLevel = false;

/** How the card in a frame is announced on iOS, which has no live region. */
export const AnnounceLevelContext = React.createContext<AnnounceLevel>('polite');

/** One toast in the layer: its role, its announcement, and the pauses a finger, a pointer or the focus on it asks for. */
export function ToastFrame({ role, live, onPause, onResume, children }: ToastFrameProps): React.JSX.Element {
  const [floor, setFloor] = React.useState(0);
  const alone = React.useContext(AloneContext);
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
      style={[styles.frame, floor > 0 && { flexShrink: 1, minHeight: alone ? 0 : floor }]}
    >
      <CardFloorContext.Provider value={setFloor}>
        <AnnounceLevelContext.Provider value={level}>{children}</AnnounceLevelContext.Provider>
      </CardFloorContext.Provider>
    </View>
  );
}

(ToastFrame as InlineLevel).inlineLevel = byWhatItHolds;

const styles = StyleSheet.create({
  edges: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', pointerEvents: 'box-none' },
  column: { width: '100%', flexShrink: 1, minHeight: 0, pointerEvents: 'box-none' },
  // A definite height, so the slot has a height to give.
  filling: { flex: 1 },
  slot: { flexGrow: 1, flexShrink: TOAST_SLOT_SHRINK, minHeight: 0, pointerEvents: 'box-none' },
  lane: { flexShrink: 1, minHeight: 0, pointerEvents: 'box-none' },
  newestLast: { justifyContent: 'flex-end' },
  frame: { flexShrink: 0, pointerEvents: 'box-none' },
});
