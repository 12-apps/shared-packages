import * as React from 'react';
import { Platform, type GestureResponderEvent, type View } from 'react-native';

import type { RulerDrag, RulerGrab, RulerHandlers, TrackBox } from './day-ruler-drag';
import { percentOf } from './day-ruler-model';
import type { RulerScale } from './DayRuler.keyboard';
import type { DayRulerBlock } from './DayRuler.types';
import { useRulerDrag } from './useRulerDrag';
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
  /** True once, for the click a mouse's drag leaves behind. */
  takeClick: () => boolean;
}

/** A touch counts from the page's corner and a box from the window's: the same but in a browser that has scrolled. */
const page = globalThis as { scrollX?: number };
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
  /** Whether a block is still on the ruler. */
  has: (blockId: string) => boolean;
}

/**
 * The ruler's one drag, from a mouse (the web's own, at once) or from a finger
 * (after a long press, where the host turned it on).
 */
export function useRulerGestures({ root, scale, handlers, touchOn, has }: RulerGesturesOptions): RulerGestures {
  const api = useRulerDrag(scale, handlers);
  const offset = React.useRef(0);
  const touch = useLongPressDrag<FingerGrab>({
    enabled: touchOn,
    surface: root,
    onHold: ({ grab, track, x: pageX }) => {
      const box = track.current?.getBoundingClientRect();
      if (!box) return;
      const x = inWindow(pageX);
      offset.current = endOffset(grab, x, box, scale);
      api.held.begin(grab, x + offset.current, box);
    },
    onMove: (point) => api.held.over(inWindow(point.x) + offset.current),
    onDrop: api.held.drop,
    onCancel: api.held.abort,
  });

  const { cancel, held, land } = touch;
  // The drag was abandoned under the finger, or a live host took its block away: there is nothing left to put anywhere.
  const gone = held && (api.drag === null || (api.drag.blockId !== undefined && !has(api.drag.blockId)));
  React.useEffect(() => {
    if (gone) cancel();
  }, [gone, cancel]);

  const landOn = (event: GestureResponderEvent, grab: RulerGrab, track: React.RefObject<View | null>): void =>
    land(event, { grab, track, x: (event.nativeEvent.touches?.[0] ?? event.nativeEvent).pageX });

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
    touch,
    touchOn,
    takeClick: api.takeClick,
  };
}
