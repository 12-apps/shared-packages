import * as React from 'react';
import { PanResponder, Platform, View, type AccessibilityActionEvent, type ViewStyle } from 'react-native';

import type { ResizeHandle } from './Resizable.base';
import { movedAxes, sidesOf, type Bounds, type Size } from './Resizable.geometry';
import { RESIZABLE, RESIZABLE_TOUCH } from './Resizable.metrics';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { webKeyDown, type WebKeyEvent } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

const STEP_ACTIONS = [{ name: 'increment' }, { name: 'decrement' }] as const;
const { area: AREA, markCentre: MARK_CENTRE } = RESIZABLE_TOUCH;

/** The touch area: outside the box, along its edge, or off its corner. */
function areaStyle(handle: ResizeHandle): ViewStyle {
  const { x, y } = sidesOf(handle);
  return {
    position: 'absolute',
    ...(x === null ? { left: 0, right: 0 } : { [x]: -AREA, width: AREA }),
    ...(y === null ? { top: 0, bottom: 0 } : { [y]: -AREA, height: AREA }),
  };
}

/** What is seen: the web's line along an edge, or its dot on a corner. */
function markStyle(handle: ResizeHandle): ViewStyle {
  const { x, y } = sidesOf(handle);
  const thickness = x !== null && y !== null ? RESIZABLE.dot : RESIZABLE.bar;
  // The mark is measured from the area's side that touches the box.
  const near = MARK_CENTRE - thickness / 2;
  return {
    position: 'absolute',
    ...(x === null ? { left: 0, right: 0 } : { [x === 'left' ? 'right' : 'left']: near, width: thickness }),
    ...(y === null ? { top: 0, bottom: 0 } : { [y === 'top' ? 'bottom' : 'top']: near, height: thickness }),
    ...(thickness === RESIZABLE.dot ? { borderRadius: thickness / 2 } : {}),
  };
}

/** In a browser the page would scroll, or select text, under the drag. */
function webStyle(handle: ResizeHandle): ViewStyle {
  if (Platform.OS !== 'web') return {};
  const { x, y } = sidesOf(handle);
  const corner = (x === 'left') === (y === 'top') ? 'nwse-resize' : 'nesw-resize';
  const cursor = y === null ? 'ew-resize' : x === null ? 'ns-resize' : corner;
  return { cursor, touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle;
}

/** Inside the area, which a parent may clip at its edge. */
const ringStyle = (outlineColor: string): ViewStyle => ({
  outlineStyle: 'solid',
  outlineWidth: RESIZABLE_TOUCH.focusRing,
  outlineOffset: -RESIZABLE_TOUCH.focusRing,
  outlineColor,
});

/** The size as a slider reads it: the axis the handle moves, and both spelled out for a corner. */
function valueProps(handle: ResizeHandle, size: Size, bounds: Bounds) {
  const moved = movedAxes(handle);
  const axis = moved.width ? 'width' : 'height';
  return {
    'aria-valuenow': Math.round(size[axis]),
    'aria-valuemin': bounds[axis].min,
    'aria-valuemax': bounds[axis].max,
    ...(moved.width && moved.height
      ? { 'aria-valuetext': `${Math.round(size.width)} × ${Math.round(size.height)}` }
      : {}),
  };
}

export interface ResizeHandleAreaProps {
  handle: ResizeHandle;
  label: string;
  size: Size;
  bounds: Bounds;
  testId: string;
  /** The finger landed: the drag is measured from the size the box has now. */
  onGrab: () => void;
  /** How far the finger is from where it landed. */
  onDrag: (handle: ResizeHandle, delta: { x: number; y: number }) => void;
  /** One screen-reader step: `1` makes the box larger, `-1` smaller. */
  onStep: (handle: ResizeHandle, direction: 1 | -1) => void;
  /** A key on the handle: whether it was an arrow that moves it. */
  onKey: (handle: ResizeHandle, key: string) => boolean;
}

/** An arrow alone: with a modifier held it is the browser's own shortcut. */
const isPlain = ({ altKey, ctrlKey, metaKey, shiftKey }: WebKeyEvent): boolean => !(altKey || ctrlKey || metaKey || shiftKey);

/**
 * One handle: a touch area of 44 dp with the web's hover mark in it.
 *
 * It takes the finger as it lands and does not give it back, so a scroller
 * around the box never takes over a drag. A drag the system cancels keeps the
 * size it had reached.
 */
export function ResizeHandleArea(props: ResizeHandleAreaProps): React.JSX.Element {
  const { handle, label, size, bounds, testId, onStep, onKey } = props;
  const { palette } = useUiTheme();
  const [active, setActive] = React.useState(false);
  const ring = useFocusRing();

  // Read during the drag, so a render never rebuilds the responder under the finger.
  const latest = React.useRef(props);
  React.useLayoutEffect(() => {
    latest.current = props;
  });

  const panHandlers = React.useMemo(() => {
    const letGo = (): void => setActive(false);
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        setActive(true);
        latest.current.onGrab();
      },
      onPanResponderMove: (_event, { dx, dy }) => latest.current.onDrag(latest.current.handle, { x: dx, y: dy }),
      onPanResponderRelease: letGo,
      onPanResponderTerminate: letGo,
    }).panHandlers;
  }, []);

  const step = ({ nativeEvent }: AccessibilityActionEvent): void => {
    if (nativeEvent.actionName === 'increment') onStep(handle, 1);
    else if (nativeEvent.actionName === 'decrement') onStep(handle, -1);
  };

  return (
    <View
      {...panHandlers}
      testID={testId}
      accessible
      // Not `role="slider"`: on iOS `role` wins and has no adjustable trait, so VoiceOver would offer no swipe up or down.
      accessibilityRole="adjustable"
      aria-label={label}
      {...valueProps(handle, size, bounds)}
      accessibilityActions={STEP_ACTIONS}
      onAccessibilityAction={step}
      tabIndex={0}
      {...ring.handlers}
      {...webKeyDown((event) => {
        if (isPlain(event) && onKey(handle, event.key)) event.preventDefault();
      })}
      style={[areaStyle(handle), webStyle(handle), ring.focused && ringStyle(palette.primary.main)]}
    >
      <View
        testID={`${testId}-mark`}
        style={[
          markStyle(handle),
          { backgroundColor: palette.primary.main, opacity: active ? RESIZABLE.activeOpacity : RESIZABLE.hoverOpacity },
        ]}
      />
    </View>
  );
}
