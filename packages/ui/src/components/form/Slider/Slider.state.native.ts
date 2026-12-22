import * as React from 'react';
import type { GestureResponderEvent, GestureResponderHandlers, View } from 'react-native';

import { TOUCH_TARGET } from './Slider.look.native';
import type { SliderChangeEvent, SliderProps } from './Slider.types.native';
import {
  keyTarget,
  placeThumb,
  sameValues,
  snap,
  stepFrom,
  thumbAt,
  type SliderRules,
} from './Slider.values';
import { useDragResponder, type DragOffset } from '../../../platform/drag-responder.native';
import { focusOn } from '../../../platform/focus-on.native';
import type { WebKeyEvent } from '../../../platform/web-keys';

/** The rail's drawn length; `onLayout` fills it in. */
export type RailLength = React.RefObject<number>;

type StateProps = Pick<
  SliderProps,
  'disabled' | 'name' | 'onChange' | 'onChangeCommitted' | 'onClick' | 'onPress'
>;

export interface SliderStateInput {
  props: StateProps;
  /** What is on screen: one ascending value per thumb. */
  values: number[];
  /** Whether the caller's value is a list, so changes are reported as one. */
  range: boolean;
  /** Whether the caller holds the value, and so may refuse a new one. */
  controlled: boolean;
  rules: SliderRules;
  vertical: boolean;
  length: RailLength;
  setValue: (value: number | number[]) => void;
}

export interface SliderState {
  /** The thumb under the finger, or -1. */
  dragged: number;
  /** For the area: the drag. */
  panHandlers: GestureResponderHandlers;
  /** For the surface that holds the rail and the thumbs: every touch is its own. */
  surfaceHandlers: GestureResponderHandlers;
  /** For each thumb: tells the surface that the finger landed on a thumb. */
  thumbHandlers: (index: number) => GestureResponderHandlers;
  onAdjust: (index: number, direction: 1 | -1) => void;
  onKey: (index: number, event: WebKeyEvent) => void;
  /** The focus has left a thumb. */
  onLeave: () => void;
  thumbRefs: React.RefObject<Array<View | null>>;
}

/**
 * The values the next step counts from. During a drag they are the drag's own,
 * which run ahead of the screen: a finger moves more often than React paints.
 * Outside one they are what the caller gave, even when it refused the last step.
 */
function useValues({ props, values, range, controlled, rules, setValue }: SliderStateInput): {
  current: React.RefObject<number[]>;
  beginDrag: () => void;
  move: (index: number, next: number) => number;
  commit: () => void;
} {
  const given = React.useRef(values);
  const current = React.useRef(values);
  const dragging = React.useRef(false);
  given.current = values;
  if (!dragging.current) current.current = values;

  const report = (): { event: SliderChangeEvent; value: number | number[] } => {
    const value = range ? current.current : (current.current[0] ?? rules.min);
    return { event: { target: { value, name: props.name } }, value };
  };

  return {
    current,
    beginDrag: () => {
      dragging.current = true;
    },
    move: (index, next) => {
      const placed = placeThumb(current.current, index, next, rules.disableSwap);
      if (sameValues(placed.values, current.current)) return placed.index;
      current.current = placed.values;
      const { event, value } = report();
      setValue(value);
      props.onChange?.(event, value, placed.index);
      return placed.index;
    },
    commit: () => {
      const { event, value } = report();
      dragging.current = false;
      if (controlled) current.current = given.current;
      props.onChangeCommitted?.(event, value);
    },
  };
}

type Values = ReturnType<typeof useValues>;

/** Where a finger landed, as an unrounded value, and whether that was on a thumb. */
interface Landing {
  at: number;
  onThumb: boolean;
}

/** What `distance` along the rail is worth. */
const worthOf = ({ rules, length }: SliderStateInput, distance: number): number =>
  length.current > 0 ? (distance / length.current) * (rules.max - rules.min) : 0;

/** A drag over the area, from where the finger landed. */
function useDrag(
  input: SliderStateInput,
  { current, beginDrag, move, commit }: Values,
  landing: React.RefObject<Landing | null>,
): Pick<SliderState, 'dragged' | 'panHandlers'> {
  const { props, rules, vertical } = input;
  const { disabled = false } = props;
  const [dragged, setDragged] = React.useState(-1);
  /** The thumb being dragged, and the unrounded value it was dragged from. */
  const held = React.useRef({ from: rules.min, thumb: 0 });

  /** The value under a finger that has moved by `offset`; up is more on a vertical slider. */
  const under = ({ dx, dy }: DragOffset): number => held.current.from + worthOf(input, vertical ? -dy : dx);
  const follow = (offset: DragOffset): void => {
    const thumb = move(held.current.thumb, snap(under(offset), rules));
    held.current.thumb = thumb;
    setDragged(thumb);
  };
  const finish = (): void => {
    setDragged(-1);
    commit();
  };

  const panHandlers = useDragResponder({
    enabled: !disabled,
    axis: vertical ? 'y' : 'x',
    onStart: (offset) => {
      const direction = vertical ? -offset.dy : offset.dx;
      const { at, onThumb } = landing.current ?? { at: rules.min, onThumb: false };
      const thumb = thumbAt(current.current, at, direction);
      // A thumb is dragged from where it is, so one taken off its middle does not jump.
      held.current = { from: onThumb ? (current.current[thumb] ?? at) : at, thumb };
      beginDrag();
      follow(offset);
    },
    onMove: follow,
    onEnd: (offset) => {
      follow(offset);
      finish();
    },
    // The thumb stays where the finger left it, so that is the value reported.
    onCancel: finish,
  });

  return { dragged: disabled ? -1 : dragged, panHandlers };
}

/** The finger: a drag over the area, a tap on the rail, a touch on a thumb. */
function useTouch(
  input: SliderStateInput,
  values: Values,
): Pick<SliderState, 'dragged' | 'panHandlers' | 'surfaceHandlers' | 'thumbHandlers'> {
  const { props, rules, vertical, length } = input;
  const { disabled = false } = props;
  const { min } = rules;
  const { current, move, commit } = values;
  const landing = React.useRef<Landing | null>(null);
  const drag = useDrag(input, values, landing);

  const press = (event: GestureResponderEvent): void => {
    props.onClick?.(event);
    props.onPress?.(event);
  };

  return {
    ...drag,
    // One view takes every touch, so a mouse that leaves the thumb between two
    // moves is still over the view that took it, and the nearest thumb is chosen
    // by where the finger is and not by which of two thumbs is drawn on top.
    surfaceHandlers: {
      onStartShouldSetResponderCapture: () => {
        landing.current = null;
        return false;
      },
      onStartShouldSetResponder: ({ nativeEvent: { locationX, locationY } }) => {
        if (disabled) return false;
        const along = vertical ? length.current - locationY : locationX;
        landing.current ??= { at: min + worthOf(input, along), onThumb: false };
        return true;
      },
      onResponderRelease: (event) => {
        if (landing.current && !landing.current.onThumb && length.current > 0) {
          const { at } = landing.current;
          move(thumbAt(current.current, at), snap(at, rules));
          commit();
        }
        press(event);
      },
    },
    thumbHandlers: (index) => ({
      // Asked before the surface is. A device measures the touch from the view
      // under the finger, so only the thumb can say where on itself it landed.
      onStartShouldSetResponder: ({ nativeEvent: { locationX, locationY } }) => {
        const offMiddle = vertical ? TOUCH_TARGET / 2 - locationY : locationX - TOUCH_TARGET / 2;
        landing.current = { at: (current.current[index] ?? min) + worthOf(input, offMiddle), onThumb: true };
        return false;
      },
    }),
  };
}

/** Everything that moves a thumb: a drag, a tap, a key, an accessibility action. */
export function useSliderState(input: SliderStateInput): SliderState {
  const { rules } = input;
  const { disabled = false } = input.props;
  const values = useValues(input);
  const { current, move, commit } = values;
  const touch = useTouch(input, values);
  const thumbRefs = React.useRef<Array<View | null>>([]);
  /** A step that passed the other thumb and waits for the values to follow. */
  const carried = React.useRef<{ index: number; from: number[]; to: number[] } | null>(null);

  /** Moves the thumb the user is on, and stays with it when it changes places. */
  const step = (index: number, next: number): void => {
    const from = current.current;
    const moved = move(index, next);
    const to = current.current;
    carried.current = moved === index || sameValues(from, to) ? null : { index: moved, from, to };
    commit();
  };

  // The caller answers in this render, in a later one, or never. Its answer is
  // the first change of the values: the focus follows them to the new thumb when
  // they are the ones asked for, and stays where it is when they are not.
  const { values: shown } = input;
  React.useEffect(() => {
    const target = carried.current;
    if (!target || sameValues(shown, target.from)) return;
    carried.current = null;
    if (sameValues(shown, target.to)) focusOn(thumbRefs.current[target.index]);
  }, [shown]);

  return {
    ...touch,
    thumbRefs,
    onAdjust: (index, direction) => {
      if (!disabled) step(index, stepFrom(current.current[index] ?? rules.min, direction, rules));
    },
    onKey: (index, event) => {
      const value = current.current[index] ?? rules.min;
      const next = disabled ? null : keyTarget(event.key, event.shiftKey ?? false, value, rules);
      if (next === null) return;
      event.preventDefault();
      step(index, next);
    },
    onLeave: () => {
      carried.current = null;
    },
  };
}
