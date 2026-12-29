/**
 * Where every toast is drawn: ONE fixed column at the top of the screen,
 * centred, as wide as a phone and no wider (`sm`), 12px off the top edge and
 * the safe area. A host mounts `ToastHost` once at its root; everything raised
 * with `toast(…)` and every `<Toast>` / `<ToastPortal>` anywhere below lands in
 * it, in the same place and the same look.
 *
 * This file decides what is drawn and in which order; how it is drawn (the
 * column over the page, the card, the pauses, the announcement) is
 * `@12-apps/ui/feedback/ToastLayer`, on the web and on a device alike.
 *
 * Two lanes inside it, in this order:
 *  1. the queue (`toast(…)`): newest first, at most `max` drawn; the rest wait
 *     their turn with their clocks stopped, and a quiet line says how many;
 *  2. the SLOT: what hosts render declaratively — a receipt whose button greys
 *     out while its write is in flight is state the host owns, so it is drawn
 *     where the host renders it and portalled here. The slot fills what the
 *     queue leaves of the column, so a host body with its own scroller gets a
 *     definite height to scroll in.
 *
 * A queued toast raised with `placement: 'bottom'` is the one exception: it is
 * drawn in a second, narrower lane docked above the screen's bottom bar, next
 * to the tap that raised it. The host says how tall that bar is
 * (`bottomOffset`: px, or on the web any CSS length — a variable its bar
 * publishes follows the bar as it grows or shrinks). Every other toast stays in
 * the top column.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type JSX,
  type ReactNode,
} from 'react';

import {
  ToastFrame,
  ToastLane,
  ToastLayer,
  ToastNote,
  ToastSlot,
  type ToastLayerOffset,
  type ToastSlotHandle,
} from '@12-apps/ui/feedback/ToastLayer';

import { defaultToastStore, type ToastAction, type ToastItem, type ToastStore } from '../core';

import { ToastCard } from './toast-card';
import { useToastClock } from './use-toast-clock';

/** How many queued toasts are drawn at once. */
export const TOAST_MAX_VISIBLE = 3;

interface ToastViewportValue {
  /** What `ToastPortal` renders into — `null` until the host has mounted it. */
  slot: ToastSlotHandle | null;
  dismissLabel: string;
}

const ToastViewportContext = createContext<ToastViewportValue | null>(null);

/**
 * The mounted host, for a portal that is NOT inside it.
 *
 * The context answers for what the host wraps. A host may also be mounted as
 * a SIBLING — the storefront loads it lazily, off its critical path, after the
 * first render — so the host also registers here, and a portal outside it
 * finds it all the same. One host per page is the contract: the last one
 * mounted answers, and two at once leave a portal outside both answered by
 * whichever registered last (or, after it unmounts, by none).
 */
let registered: ToastViewportValue | null = null;
const registryListeners = new Set<() => void>();

function register(value: ToastViewportValue | null): void {
  registered = value;
  for (const listener of [...registryListeners]) listener();
}

function subscribeRegistry(listener: () => void): () => void {
  registryListeners.add(listener);
  return () => registryListeners.delete(listener);
}

const readRegistry = (): ToastViewportValue | null => registered;

/** The host's slot and words — the enclosing host's, else the mounted one's, else `null`. */
export function useToastViewport(): ToastViewportValue | null {
  const enclosing = useContext(ToastViewportContext);
  const mounted = useSyncExternalStore(subscribeRegistry, readRegistry, () => null);
  return enclosing ?? mounted;
}

export interface ToastHostProps {
  /** The close button's accessible name, for every toast. REQUIRED — the package ships no copy. */
  dismissLabel: string;
  /** The quiet line under the stack naming how many wait their turn ("+2 more"). REQUIRED. */
  moreLabel: (count: number) => string;
  /** The queue to draw. Defaults to the process-wide one `toast(…)` raises into. */
  store?: ToastStore;
  /** How many queued toasts are drawn at once, in each lane. */
  max?: number;
  /**
   * How far above the bottom safe area the bottom lane sits: the height of the
   * host's bottom bar, in px, or on the web as a CSS length
   * (`'var(--bar-height, 0px)'`). Defaults to 0. Only toasts raised with `placement: 'bottom'` use it.
   */
  bottomOffset?: ToastLayerOffset;
  children?: ReactNode;
}

function QueuedToast({
  item,
  store,
  dismissLabel,
}: {
  item: ToastItem;
  store: ToastStore;
  dismissLabel: string;
}): JSX.Element {
  const { pause, resume } = useToastClock(item.duration, item.revision, () => store.dismiss(item.id, 'timeout'));
  const onAction = useCallback(
    (action: ToastAction) => {
      action.onClick();
      if (!action.keepOpen) store.dismiss(item.id, 'action');
    },
    [store, item.id],
  );
  return (
    <ToastFrame
      // An error is news that must interrupt; everything else waits its turn
      // in the column's polite region.
      role={item.severity === 'error' || item.assertive ? 'alert' : undefined}
      onPause={pause}
      onResume={resume}
    >
      <ToastCard
        message={item.message}
        severity={item.severity}
        title={item.title}
        actions={item.actions}
        dismissible={item.dismissible}
        dismissLabel={dismissLabel}
        testId={item.testId}
        onAction={onAction}
        onClose={() => store.dismiss(item.id, 'close')}
      />
    </ToastFrame>
  );
}

/** One lane's queued toasts, then how many wait their turn. */
function QueueLane({
  items,
  store,
  dismissLabel,
  moreLabel,
  waiting,
}: {
  items: readonly ToastItem[];
  store: ToastStore;
  dismissLabel: string;
  moreLabel: (count: number) => string;
  waiting: number;
}): JSX.Element {
  return (
    <ToastLane>
      {items.map((item) => (
        <QueuedToast key={item.id} item={item} store={store} dismissLabel={dismissLabel} />
      ))}
      {waiting > 0 && <ToastNote testId="toast-more">{moreLabel(waiting)}</ToastNote>}
    </ToastLane>
  );
}

export function ToastHost({
  dismissLabel,
  moreLabel,
  store = defaultToastStore,
  max = TOAST_MAX_VISIBLE,
  bottomOffset = 0,
  children,
}: ToastHostProps): JSX.Element {
  const items = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const [slot, setSlot] = useState<ToastSlotHandle | null>(null);
  const value = useMemo(() => ({ slot, dismissLabel }), [slot, dismissLabel]);
  useEffect(() => {
    register(value);
    return () => {
      if (registered === value) register(null);
    };
  }, [value]);
  const top = items.filter((item) => item.placement !== 'bottom');
  const bottom = items.filter((item) => item.placement === 'bottom');
  // Newest first: the toast nearest the top edge is the answer to the last tap.
  const visible = top.slice(-max).reverse();
  // Newest last: the toast nearest the bar is the answer to the last tap.
  const visibleBottom = bottom.slice(-max);

  return (
    <ToastViewportContext.Provider value={value}>
      {children}
      <ToastLayer testId="toast-viewport">
        <QueueLane
          items={visible}
          store={store}
          dismissLabel={dismissLabel}
          moreLabel={moreLabel}
          waiting={top.length - visible.length}
        />
        <ToastSlot onReady={setSlot} testId="toast-slot" />
      </ToastLayer>
      <ToastLayer edge="bottom" offset={bottomOffset} testId="toast-viewport-bottom">
        <QueueLane
          items={visibleBottom}
          store={store}
          dismissLabel={dismissLabel}
          moreLabel={moreLabel}
          waiting={bottom.length - visibleBottom.length}
        />
      </ToastLayer>
    </ToastViewportContext.Provider>
  );
}
