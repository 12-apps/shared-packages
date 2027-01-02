import * as React from 'react';
import {
  I18nManager,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type GestureResponderHandlers,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { useDragResponder, type DragOffset } from '../../../platform/drag-responder.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useOptionalSafeAreaInsets } from '../../../platform/safe-area.native';
import { splitTestId } from '../../../platform/test-id';
import { useDragFlag, useWebTouch } from '../../../platform/use-swipe.native';
import { useBreakpointUp } from '../../../provider/use-breakpoint.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { BoxButton } from '../../layout/BoxButton/BoxButton.native';
import type { DraggableBaseProps, DraggableDrop, DraggableSize } from './Draggable.base';
import {
  DRAGGABLE_SHADOW,
  DRAGGABLE_SHADOW_FILTER,
  drawnAt,
  dropAt,
  heldBy,
  lookOf,
  restingCorner,
  restingLeft,
  restingOf,
  restingTop,
  sizeOf,
  type PressedBox,
  type Resting,
} from './Draggable.metrics';

export type {
  DraggableBaseProps,
  DraggableDrop,
  DraggableGap,
  DraggableLook,
  DraggableSize,
  DraggableSpot,
  DraggableState,
} from './Draggable.base';

/** The native `Draggable`: the shared contract, nothing more. */
export type DraggableProps = DraggableBaseProps;

/** The screen inside its safe area, which every sum is counted on, and where that area starts. */
interface Ground {
  screen: DraggableSize;
  insets: EdgeInsets;
  /** `foot`, as a device reads it: a CSS length says nothing here. */
  foot: number;
  /** The side gap at this width. */
  gap: number;
}

function useGround({ foot, sideGap }: Resting): Ground {
  const { width, height } = useWindowDimensions();
  const insets = useOptionalSafeAreaInsets();
  const wide = useBreakpointUp('sm');
  return {
    screen: sizeOf(width - insets.left - insets.right, height - insets.top - insets.bottom),
    insets,
    foot: typeof foot === 'number' ? foot : 0,
    gap: wide ? sideGap.sm : sideGap.xs,
  };
}

/**
 * React Native may turn `left` into `right` where the language reads right to
 * left. A spot is physical, as a finger is, so that swap is undone here.
 */
function physical({ left, right, ...style }: ViewStyle): ViewStyle {
  const { isRTL, doLeftAndRightSwapInRTL } = I18nManager;
  return isRTL && doLeftAndRightSwapInRTL ? { ...style, left: right, right: left } : { ...style, left, right };
}

function across({ spot, size }: Resting, { screen, insets, gap }: Ground): ViewStyle {
  const edge = heldBy(spot.x);
  if (edge) return { [edge]: insets[edge] + gap };
  if (spot.x !== 'center') return { left: insets.left + restingLeft(spot.x, size.width, screen) };
  return { left: insets.left + screen.width / 2, transform: [{ translateX: '-50%' }] };
}

function down(resting: Resting, { screen, insets, foot }: Ground): ViewStyle {
  const top = restingTop(resting, foot, screen);
  return top === null ? { bottom: insets.bottom + foot } : { top: insets.top + top };
}

/** In a browser only: the hand, and a finger's drag that neither scrolls the page nor selects text. */
const handStyle = (dragging: boolean): ViewStyle =>
  (Platform.OS === 'web'
    ? { touchAction: 'none', userSelect: 'none', cursor: dragging ? 'grabbing' : 'grab' }
    : {}) as ViewStyle;

/** The shadow in the children's own shape. iOS draws no `drop-shadow` filter, and its own shadow has that shape. */
function shadowStyle(): ViewStyle {
  if (Platform.OS !== 'ios') return { filter: DRAGGABLE_SHADOW_FILTER };
  const { offsetX, offsetY, blurRadius, color } = DRAGGABLE_SHADOW;
  return {
    shadowColor: color,
    shadowOffset: sizeOf(offsetX, offsetY),
    shadowOpacity: 1,
    shadowRadius: blurRadius / 2,
  };
}

/** One finger's drag of the box: where it has it now, and what the view needs to be told. */
function useFingerDrag(onDrop: DraggableBaseProps['onDrop'], resting: Resting, ground: Ground) {
  const [drop, setDrop] = React.useState<DraggableDrop | null>(null);
  const drawn = React.useRef<DraggableSize>(resting.size);
  const pressed = React.useRef<PressedBox | null>(null);
  const flag = useDragFlag();
  const webRef = useWebTouch(flag);

  const dropFor = ({ dx, dy }: DragOffset): DraggableDrop | null =>
    pressed.current && dropAt(pressed.current, { dx, dy }, resting.margin, ground.screen);
  const rest = (): void => {
    flag.end();
    setDrop(null);
  };
  const handlers = useDragResponder({
    enabled: onDrop !== undefined,
    onStart: (offset) => {
      pressed.current = { ...restingCorner(resting, drawn.current, ground), ...drawn.current };
      flag.begin();
      setDrop(dropFor(offset));
    },
    onMove: (offset) => setDrop(dropFor(offset)),
    onEnd: (offset) => {
      const last = dropFor(offset);
      rest();
      if (last) onDrop?.(last);
    },
    onCancel: rest,
  });
  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent): void => {
    // Heard in the middle of a drag too, which keeps the box it pressed: a box
    // that grew then is laid out no more once it rests.
    drawn.current = sizeOf(layout.width, layout.height);
  };
  const listened: GestureResponderHandlers = {
    ...handlers,
    // A new press is its own: soon after a drag it may still be a tap.
    onStartShouldSetResponderCapture: (event) => {
      flag.clear();
      return handlers.onStartShouldSetResponderCapture?.(event) ?? false;
    },
  };
  return { drop, webRef, onLayout, handlers: listened };
}

/**
 * Both the drag's own ref and the caller's. The drag's stays the same callback:
 * called again, it would hear its box leave and let go of a drag halfway, and a
 * caller's ref written in place is a new one at every render.
 */
function useBothRefs(own: React.RefCallback<View>, given: React.ForwardedRef<View>): React.RefCallback<View> {
  const box = React.useRef<View | null>(null);
  React.useImperativeHandle<View | null, View | null>(given, () => box.current, []);
  return React.useCallback(
    (view: View | null) => {
      box.current = view;
      own(view);
    },
    [own],
  );
}

/** The caller's `data-*` attributes, which only react-native-web has a use for. */
const dataSetOf = (props: object): object => ({
  dataSet: Object.fromEntries(
    Object.entries(props)
      .filter(([name]) => name.startsWith('data-'))
      .map(([name, value]) => [name.slice('data-'.length), value]),
  ),
});

/** Whether a press between the controls goes to the page: never on a box that is the control. */
const passesThrough = ({ pressThrough, onPress }: DraggableBaseProps): boolean => pressThrough === true && onPress === undefined;

function useBoxStyle(props: DraggableBaseProps, resting: Resting, ground: Ground, drop: DraggableDrop | null): ViewStyle[] {
  const theme = useUiTheme();
  const corner = drop && drawnAt(drop, props.draggedSize, resting.margin);
  const place = corner
    ? { left: ground.insets.left + corner.left, top: ground.insets.top + corner.top }
    : { ...across(resting, ground), ...down(resting, ground) };
  return [
    { position: 'absolute', zIndex: props.zIndex ?? theme.zIndex.drawer, alignItems: 'center' },
    passesThrough(props) ? styles.pressThrough : {},
    { flexDirection: props.direction ?? 'row', gap: props.gap ?? 0 },
    physical(place),
    props.onDrop ? handStyle(drop !== null) : {},
    props.lifted && drop ? shadowStyle() : {},
  ];
}

/** The box that is itself a button: what it shows is laid out inside it, and the hand is over it. */
const Control = React.forwardRef<View, { props: DraggableBaseProps; dragging: boolean; children: React.ReactNode }>(
  function Control({ props, dragging, children }, ref) {
    const { testId, rest } = splitTestId(props);
    const { direction = 'row', gap = 0, onPress, onDrop, look } = props;
    const drawn = lookOf(look, dragging);
    return (
      <BoxButton
        ref={ref}
        type="button"
        {...drawn}
        {...dataSetOf({ ...drawn, ...rest })}
        testID={testId}
        aria-label={props['aria-label']}
        aria-expanded={props['aria-expanded']}
        onPress={() => onPress?.()}
        style={[styles.control, { flexDirection: direction, gap }, onDrop ? handStyle(dragging) : {}]}
      >
        {children}
      </BoxButton>
    );
  },
);

/**
 * The native `Draggable`: absolute in the view it is written in, which is the
 * screen's ROOT view, beside the scroller and never inside it. It is placed
 * inside the safe area, and `onDrop` counts the box and the screen from there.
 *
 * A finger that travels past the responder's slop drags the box and cancels the
 * press under it; one that does not is a tap of whatever it landed on.
 *
 * With `onPress` the view that is dragged holds one `BoxButton`, which takes the
 * name, the look, the ids and the ref: a `Pressable` has a responder of its own,
 * and one view cannot have two.
 */
export const Draggable = React.forwardRef<View, DraggableProps>(function Draggable(props, ref) {
  const { testId, rest } = splitTestId(props);
  const { onDrop, children } = props;
  const resting = restingOf(props);
  const ground = useGround(resting);
  const { drop, webRef, onLayout, handlers } = useFingerDrag(onDrop, resting, ground);
  const style = useBoxStyle(props, resting, ground, drop);
  const dragging = drop !== null;
  const drawn = typeof children === 'function' ? children({ dragging }) : children;
  const control = props.onPress !== undefined;
  const boxRef = useBothRefs(webRef, control ? null : ref);
  return (
    <View ref={boxRef} {...(control ? {} : { ...dataSetOf(rest), testID: testId })} {...handlers} onLayout={onLayout} style={style}>
      {control ? (
        <Control ref={ref} props={props} dragging={dragging}>
          {drawn}
        </Control>
      ) : (
        drawn
      )}
    </View>
  );
});

// Laid over the page, out of the flow (`position: fixed` on the web): it takes no line of an inline form.
(Draggable as InlineLevel).inlineLevel = true;

// A created style: react-native-web writes an inline one as it is, and a browser knows no `box-none`.
const styles = StyleSheet.create({
  pressThrough: { pointerEvents: 'box-none' },
  control: { alignItems: 'center', justifyContent: 'center' },
});
