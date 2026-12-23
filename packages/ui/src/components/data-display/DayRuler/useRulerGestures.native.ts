import * as React from 'react';
import { Platform, type GestureResponderEvent, type View, type ViewProps } from 'react-native';

import type { RulerDrag, RulerGrab, RulerHandlers, TrackBox } from './day-ruler-drag';
import { percentOf } from './day-ruler-model';
import type { RulerScale } from './DayRuler.keyboard';
import type { DayRulerBlock } from './DayRuler.types';
import { useRulerDrag, type RulerDragApi } from './useRulerDrag';
import { DRAG_SLOP } from '../../../platform/drag-responder.native';
import { useLongPressDrag, type LongPressDrag, type TouchPoint } from '../../../platform/long-press-drag.native';
import { mouseDown } from '../ScheduleGrid/useGridGestures.native';

const IS_WEB = Platform.OS === 'web';

/** What a finger rests on: the thing, and the track its hours are read from. */
interface FingerGrab {
  grab: RulerGrab;
  track: React.RefObject<View | null>;
  /** The view it landed on: the bar, one of its ends, or empty track. */
  view: View;
  /** Where the finger landed, in the page. */
  at: TouchPoint;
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
  /** True for the click a mouse's drag leaves behind, and for a press that comes with the lift of a finger that held. */
  takeClick: () => boolean;
}

/** A touch counts from the page's corner and a box from the window's: the same but in a browser that has scrolled. */
const page = globalThis as { scrollX?: number; scrollY?: number };
const inWindow = ({ x, y }: TouchPoint): TouchPoint => ({ x: x - (page.scrollX ?? 0), y: y - (page.scrollY ?? 0) });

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

/** What of a hold its lift is read by. */
interface Hold {
  /** How far past the track's height its lift may be: a bar's press reaches further than the bar, and a finger shakes. */
  past: number;
  /** It has not moved since. */
  still: boolean;
}

const pastTrack = ({ top, height }: { top: number; height: number }, y: number): number => Math.max(top - y, y - top - height, 0);

/** The bar a finger held takes the focus as a tap would give it: with no ring. */
function focusBar(view: View): void {
  const node = view as unknown as { closest: (selector: string) => { focus: (options: { focusVisible: boolean }) => void } | null };
  node.closest('[role="button"]')?.focus({ focusVisible: false });
}

interface FingerDragOptions extends Pick<RulerGesturesOptions, 'root' | 'scale' | 'touchOn' | 'open'> {
  api: RulerDragApi;
}

/** The ruler's drag as a finger's long press begins, moves and ends it. */
function useFingerDrag({ root, scale, touchOn, open, api }: FingerDragOptions) {
  const offset = React.useRef(0);
  const hold = React.useRef<Hold>({ past: 0, still: true });
  /**
   * This finger held something. The hook takes the press of what is held or was let go of, up to the lift; left to this
   * one are a press that comes after the lift, and a hold that ended because the ruler stopped taking drags.
   */
  const spent = React.useRef(false);
  const touch = useLongPressDrag<FingerGrab>({
    enabled: touchOn,
    surface: root,
    onHold: ({ grab, track, at }) => {
      spent.current = true;
      const box = track.current?.getBoundingClientRect();
      if (!box) return;
      const { x, y } = inWindow(at);
      offset.current = endOffset(grab, x, box, scale);
      hold.current = { past: pastTrack(box, y) + DRAG_SLOP, still: true };
      api.held.begin(grab, x + offset.current, box);
    },
    onMove: (point) => {
      hold.current.still = false;
      api.held.over(inWindow(point).x + offset.current);
    },
    // Empty track is created on, as by a mouse's click. A tap opens the bar that was HELD, not what came on top of it:
    // on its row as that stands now, and either never moved or its middle drifted within its own hours.
    onDrop: (point, { track, view }) => {
      const id = api.drag?.blockId;
      const dragged = api.held.drop();
      const box = track.current?.getBoundingClientRect();
      if (id === undefined || !box || pastTrack(box, inWindow(point).y) > hold.current.past) return;
      if (dragged && !hold.current.still) return;
      if (IS_WEB) focusBar(view);
      open(id);
    },
    onCancel: api.held.abort,
  });

  const { cancel, held } = touch;
  // The drag was abandoned under the finger: there is nothing left to put anywhere.
  const gone = held && api.drag === null;
  React.useEffect(() => {
    if (gone) cancel();
  }, [gone, cancel]);
  return { touch, spent };
}

/**
 * The ruler's one drag, from a mouse (the web's own, at once) or from a finger
 * (after a long press, where the host turned it on).
 */
export function useRulerGestures({ root, scale, handlers, touchOn, stands, open }: RulerGesturesOptions): RulerGestures {
  const api = useRulerDrag(scale, handlers, stands);
  const { touch, spent } = useFingerDrag({ root, scale, touchOn, open, api });

  const landOn = (event: GestureResponderEvent, grab: RulerGrab, track: React.RefObject<View | null>): void => {
    const { pageX: x, pageY: y } = event.nativeEvent.touches?.[0] ?? event.nativeEvent;
    touch.land(event, { grab, track, view: event.currentTarget as View, at: { x, y } });
  };

  const { onTouchStart, onTouchEnd, onTouchCancel } = touch.surfaceProps;
  const surfaceProps: ViewProps = {
    ...touch.surfaceProps,
    onTouchStart: (event) => {
      if (event.nativeEvent.touches.length === 1) spent.current = false;
      onTouchStart?.(event);
    },
    onTouchEnd: (event) => {
      // The hook refuses the click of its own holds; this one, of a hold that ended because the ruler stopped taking drags.
      if (IS_WEB && spent.current && event.cancelable) event.preventDefault();
      // A device's press comes with the lift, before it or after: the next one is a tap, or a screen reader's.
      if (event.nativeEvent.touches.length === 0) setTimeout(() => (spent.current = false), 0);
      onTouchEnd?.(event);
    },
    onTouchCancel: (event) => {
      // Taken by the system: no lift and no press will come.
      spent.current = false;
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
    // A browser's lift is refused above: a press that still comes there with nothing held is a key's or a mouse's.
    takeClick: () => touch.takesPress() || api.takeClick() || (!IS_WEB && spent.current),
  };
}
