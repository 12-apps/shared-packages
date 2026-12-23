import * as React from 'react';
import { Platform, type GestureResponderEvent, type View, type ViewProps } from 'react-native';

import type { RulerDrag, RulerGrab, RulerHandlers, TrackBox } from './day-ruler-drag';
import { percentOf } from './day-ruler-model';
import type { RulerScale } from './DayRuler.keyboard';
import type { DayRulerBlock } from './DayRuler.types';
import { useRulerDrag, type RulerDragApi } from './useRulerDrag';
import { useLongPressDrag, type LongPressDrag } from '../../../platform/long-press-drag.native';
import { mouseDown } from '../ScheduleGrid/useGridGestures.native';

const IS_WEB = Platform.OS === 'web';

/** What a finger rests on: the thing, and the track its hours are read from. */
interface FingerGrab {
  grab: RulerGrab;
  track: React.RefObject<View | null>;
  /** Where the finger is, in the page. */
  x: number;
}

/** What of a block is taken: its middle, or one of its ends. */
type BlockPart = 'move' | 'start' | 'end';

export interface RulerGestures {
  drag: RulerDrag | null;
  /** The props of a row's track that a mouse or a pen drags along to create. */
  createByMouse: (rowId: string) => object;
  /** The props of what a finger holds to create: the track in a browser, a layer under the blocks on a device. */
  createByFinger: (rowId: string, track: React.RefObject<View | null>) => object;
  blockByMouse: (rowId: string, block: DayRulerBlock, part: BlockPart) => object;
  blockByFinger: (rowId: string, block: DayRulerBlock, part: BlockPart, track: React.RefObject<View | null>) => object;
  /** A finger's drag; `held` while something is under it. */
  touch: LongPressDrag<FingerGrab>;
  /** Whether a finger can drag at all here. */
  touchOn: boolean;
  /** True for the click a mouse's drag leaves behind, and for the press of a finger whose drag was given up. */
  takeClick: () => boolean;
}

/** A touch counts from the page's corner and a box from the window's: the same but in a browser that has scrolled. */
const page = globalThis as { scrollX?: number; scrollY?: number };
const inWindow = (pageX: number): number => pageX - (page.scrollX ?? 0);

/**
 * How far the finger is from the end it took. The end follows the finger by
 * this much, so it does not jump under one that rested beside it.
 */
function endOffset({ mode, block }: RulerGrab, x: number, box: TrackBox, scale: RulerScale): number {
  if (!block || (mode !== 'start' && mode !== 'end')) return 0;
  return box.left + (percentOf(block[mode], scale.from, scale.to) / 100) * box.width - x;
}

interface RulerGesturesOptions {
  root: React.RefObject<View | null>;
  scale: RulerScale;
  handlers: RulerHandlers;
  touchOn: boolean;
  /** Whether what a drag holds is still on the ruler. */
  stands: (drag: RulerDrag) => boolean;
  open: (blockId: string) => void;
}

/** What a finger holds: the height of the row it took it from, and whether it is still there. */
interface Hold {
  top: number;
  bottom: number;
  under: boolean;
  /** It has not moved since. */
  still: boolean;
}

/** The bar a finger rests on takes the focus as a tap would give it: with no ring. */
function focusBar({ target }: GestureResponderEvent): void {
  const node = target as unknown as { closest?: (selector: string) => { focus: (options: { focusVisible: boolean }) => void } | null };
  node.closest?.('[role="button"]')?.focus({ focusVisible: false });
}

/** Hears a browser's finger lift from what it landed on: a bar's end leaves the page when the ruler turns read-only. */
function atLift({ target }: GestureResponderEvent, hear: (lift: { preventDefault: () => void }) => void): void {
  const node = target as unknown as { addEventListener: (type: string, listener: typeof hear, options: object) => void };
  node.addEventListener('touchend', hear, { once: true });
}

interface FingerDragOptions extends Pick<RulerGesturesOptions, 'root' | 'scale' | 'touchOn' | 'open'> {
  api: RulerDragApi;
}

/** The ruler's drag as a finger's long press begins, moves and ends it. */
function useFingerDrag({ root, scale, touchOn, open, api }: FingerDragOptions) {
  const offset = React.useRef(0);
  const hold = React.useRef<Hold | null>(null);
  /** The drag was given up under a finger that is still down: its lift opens nothing. */
  const abandoned = React.useRef(false);
  const touch = useLongPressDrag<FingerGrab>({
    enabled: touchOn,
    surface: root,
    onHold: ({ grab, track, x: pageX }) => {
      const box = track.current?.getBoundingClientRect();
      if (!box) return;
      const x = inWindow(pageX);
      offset.current = endOffset(grab, x, box, scale);
      hold.current = { top: box.top, bottom: box.top + box.height, under: true, still: true };
      api.held.begin(grab, x + offset.current, box);
    },
    onMove: (point) => {
      const y = point.y - (page.scrollY ?? 0);
      const { current } = hold;
      if (current) hold.current = { ...current, under: y >= current.top && y <= current.bottom, still: false };
      api.held.over(inWindow(point.x) + offset.current);
    },
    // A block that drifted within its own hours is pressed, as with a mouse; no click comes after a finger's drag.
    onDrop: () => {
      const { drag } = api;
      const under = hold.current?.under;
      hold.current = null;
      if (!api.held.drop() && drag?.mode === 'move' && drag.blockId !== undefined && under) open(drag.blockId);
    },
    onCancel: () => {
      abandoned.current = hold.current?.still ?? false;
      hold.current = null;
      api.held.abort();
    },
  });

  const { cancel, held } = touch;
  // The drag was abandoned under the finger: there is nothing left to put anywhere.
  const gone = held && api.drag === null;
  React.useEffect(() => {
    if (gone) cancel();
  }, [gone, cancel]);
  return { touch, hold, abandoned };
}

/**
 * The ruler's one drag, from a mouse (the web's own, at once) or from a finger
 * (after a long press, where the host turned it on).
 */
export function useRulerGestures({ root, scale, handlers, touchOn, stands, open }: RulerGesturesOptions): RulerGestures {
  const api = useRulerDrag(scale, handlers, stands);
  const { touch, hold, abandoned } = useFingerDrag({ root, scale, touchOn, open, api });

  const landOn = (event: GestureResponderEvent, grab: RulerGrab, track: React.RefObject<View | null>): void =>
    touch.land(event, { grab, track, x: (event.nativeEvent.touches?.[0] ?? event.nativeEvent).pageX });

  /**
   * Lifted where it held: the hook has nothing to drop. Empty track is created
   * on, as by a mouse's click. A browser's click would go to what is there NOW
   * (the bar just made, or one a live host put there): the bar held is opened
   * instead. A device presses the bar it held by itself.
   */
  const liftInPlace = (event: GestureResponderEvent): void => {
    const { drag } = api;
    if (!hold.current?.still || !drag) return;
    hold.current = null;
    if (IS_WEB) event.preventDefault();
    if (drag.blockId === undefined) api.held.drop();
    else if (IS_WEB) {
      focusBar(event);
      open(drag.blockId);
    }
  };
  // Heard on the surface: it is there whatever the ruler still allows when the finger lifts.
  const { onTouchStart, onTouchEnd, onTouchCancel } = touch.surfaceProps;
  const surfaceProps: ViewProps = {
    ...touch.surfaceProps,
    onTouchStart: (event) => {
      if (event.nativeEvent.touches.length === 1) abandoned.current = false;
      if (IS_WEB) atLift(event, (lift) => abandoned.current && lift.preventDefault());
      onTouchStart?.(event);
    },
    onTouchEnd: (event) => {
      liftInPlace(event);
      onTouchEnd?.(event);
    },
    onTouchCancel: (event) => {
      hold.current = null;
      onTouchCancel?.(event);
    },
  };

  return {
    drag: api.drag,
    createByMouse: (rowId) => mouseDown((event) => api.startCreate(event, rowId)),
    createByFinger: (rowId, track) =>
      touchOn
        ? {
            onTouchStart: (event: GestureResponderEvent) => {
              // In a browser the track hears its blocks' touches too, and a block that cannot move is no empty stretch.
              if (!IS_WEB || event.target === event.currentTarget) landOn(event, { mode: 'create', rowId }, track);
            },
          }
        : {},
    blockByMouse: (rowId, block, part) => mouseDown((event) => api.startBlock(event, rowId, block, part)),
    blockByFinger: (rowId, block, part, track) =>
      touchOn ? { onTouchStart: (event: GestureResponderEvent) => landOn(event, { mode: part, rowId, block }, track) } : {},
    touch: { ...touch, surfaceProps },
    touchOn,
    takeClick: () => {
      if (api.takeClick()) return true;
      // A browser's lift was refused already: its next press is a new one, a key's or a mouse's.
      const givenUp = !IS_WEB && abandoned.current;
      abandoned.current = false;
      return givenUp;
    },
  };
}
