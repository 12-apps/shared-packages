import * as React from 'react';
import { PanResponder, type GestureResponderHandlers, type PanResponderGestureState } from 'react-native';

import { onGlobe } from './mapPosition.native';
import type { LatLng } from './MapPreview.types';
import { dragFrom } from './mapState';

/** How far a finger may slide and still be a tap. */
const TAP_SLOP = 8;

interface Offset {
  x: number;
  y: number;
}

interface MapGestureOptions {
  interactive: boolean;
  /** Whether a tap says anything to the host. */
  tappable: boolean;
  markerPosition: LatLng;
  panOffset: Offset;
  onTap: () => void;
  onDrag: (position: LatLng) => void;
  onPan: (offset: Offset) => void;
}

interface Gesture {
  kind: 'tap' | 'drag' | 'pan';
  /** Where the finger, the marker and the ground were when this kind began. */
  dx: number;
  dy: number;
  marker: LatLng;
  pan: Offset;
}

const slid = (state: PanResponderGestureState): boolean => Math.hypot(state.dx, state.dy) > TAP_SLOP;

/** One finger drags the marker, two pan the ground; a gesture that became a pan stays one until it ends. */
function kindOf(gesture: Gesture, state: PanResponderGestureState): Gesture['kind'] {
  if (gesture.kind === 'pan' || state.numberActiveTouches > 1) return 'pan';
  return gesture.kind === 'drag' || slid(state) ? 'drag' : 'tap';
}

function follow(gesture: Gesture, state: PanResponderGestureState, options: MapGestureOptions): Gesture {
  const kind = kindOf(gesture, state);
  const current: Gesture =
    kind === 'pan' && gesture.kind !== 'pan'
      ? { kind, dx: state.dx, dy: state.dy, marker: options.markerPosition, pan: options.panOffset }
      : { ...gesture, kind };
  if (!options.interactive) return current;
  const dx = state.dx - current.dx;
  const dy = state.dy - current.dy;
  if (kind === 'drag') options.onDrag(onGlobe(dragFrom(current.marker, dx, dy)));
  if (kind === 'pan') options.onPan({ x: current.pan.x + dx, y: current.pan.y + dy });
  return current;
}

/**
 * The web's pointer, by touch. A map that is not interactive gives every slide
 * back to the page; one that is keeps the finger it was touched with.
 */
export function useMapGestures(options: MapGestureOptions): {
  dragging: boolean;
  handlers: GestureResponderHandlers;
} {
  const [dragging, setDragging] = React.useState(false);
  const latest = React.useRef(options);
  latest.current = options;

  const responder = React.useMemo(() => {
    let gesture: Gesture | null = null;
    const finish = (): void => {
      gesture = null;
      setDragging(false);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.interactive || latest.current.tappable,
      // A drag that begins on a marker the host can press is still a drag of the map.
      onMoveShouldSetPanResponder: (_event, state) => latest.current.interactive && slid(state),
      onPanResponderGrant: () => {
        const { markerPosition, panOffset } = latest.current;
        gesture = { kind: 'tap', dx: 0, dy: 0, marker: markerPosition, pan: panOffset };
      },
      onPanResponderMove: (_event, state) => {
        if (!gesture) return;
        gesture = follow(gesture, state, latest.current);
        setDragging(gesture.kind !== 'tap');
      },
      onPanResponderRelease: () => {
        const tapped = gesture?.kind === 'tap';
        finish();
        if (tapped) latest.current.onTap();
      },
      onPanResponderTerminate: finish,
      onPanResponderTerminationRequest: () => !latest.current.interactive,
      onShouldBlockNativeResponder: () => latest.current.interactive,
    });
  }, []);

  return { dragging, handlers: responder.panHandlers };
}
