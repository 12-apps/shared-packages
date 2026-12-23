import * as React from 'react';
import type { GestureResponderEvent, GestureResponderHandlers, NativeTouchEvent } from 'react-native';

import type { PlaneBox, PlanePoint } from './RegionMap.helpers';
import { latLngAt, pointWithin } from './RegionMap.pin';
import type { BoxSize } from './RegionMap.size.native';
import type { RegionMapCenter, RegionMapPin } from './RegionMap.types';
import { useDragResponder, type DragOffset } from '../../../platform/drag-responder.native';

interface PinDrag {
  pin: RegionMapPin;
  center: RegionMapCenter;
  view: PlaneBox;
  stage: BoxSize | null;
  /** The pin's box on the square, in dp: a finger lands inside it. */
  corner: PlanePoint;
}

/**
 * One finger moves the pin, its tip to the finger as on the web, clamped inside
 * the square. Every move is reported and none applied. A drag the system takes
 * rests where its last move was; one whose map goes away rests nowhere.
 */
export function usePinDrag(drag: PinDrag): GestureResponderHandlers {
  const live = React.useRef(drag);
  live.current = drag;
  const last = React.useRef<RegionMapCenter | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const { landed, landing } = useLanding(live);
  const mounted = React.useRef(true);
  // Before the responder's own effects: it cancels a drag as it goes away.
  React.useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const pointAt = ({ dx, dy }: DragOffset): RegionMapCenter | null => {
    const { center, view, stage } = live.current;
    if (!stage) return null;
    const finger = { x: (landing.current.x + dx) / stage.width, y: (landing.current.y + dy) / stage.height };
    return latLngAt(center, pointWithin(view, finger));
  };
  const move = (offset: DragOffset): void => {
    const at = pointAt(offset);
    if (!at) return;
    last.current = at;
    live.current.pin.onMove?.(at);
  };
  const rest = (at: RegionMapCenter | null): void => {
    if (!mounted.current) return;
    setDragging(false);
    if (at) live.current.pin.onDrop(at);
  };

  const handlers = useDragResponder({
    // A pin held in place mid-drag still follows the finger that has it.
    enabled: !drag.pin.disabled || dragging,
    onStart: (offset) => {
      setDragging(true);
      move(offset);
    },
    onMove: move,
    onEnd: (offset) => rest(pointAt(offset) ?? last.current),
    onCancel: () => rest(last.current),
  });
  return {
    ...handlers,
    onStartShouldSetResponderCapture: (event) => {
      landed(event);
      return handlers.onStartShouldSetResponderCapture?.(event) ?? false;
    },
  };
}

/** Where the finger that drags landed on the square, in dp: the first one, whatever lands after it. */
function useLanding(live: React.RefObject<PinDrag>): { landed: (event: GestureResponderEvent) => void; landing: React.RefObject<PlanePoint> } {
  const landing = React.useRef<PlanePoint>({ x: 0, y: 0 });
  const first = React.useRef<Pick<NativeTouchEvent, 'identifier' | 'target'> | null>(null);
  const landed = ({ nativeEvent }: GestureResponderEvent): void => {
    const touch = nativeEvent.changedTouches[0] ?? nativeEvent;
    const second = nativeEvent.touches.some(
      ({ identifier, target }) =>
        identifier !== touch.identifier && identifier === first.current?.identifier && target === first.current.target,
    );
    if (second) return;
    first.current = { identifier: touch.identifier, target: touch.target };
    const { corner } = live.current;
    landing.current = { x: corner.x + touch.locationX, y: corner.y + touch.locationY };
  };
  return { landed, landing };
}
