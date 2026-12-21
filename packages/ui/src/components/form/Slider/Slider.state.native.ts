import * as React from 'react';
import type { GestureResponderEvent, GestureResponderHandlers, View } from 'react-native';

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
  /** For the surface behind the thumbs: a tap moves the nearest thumb there. */
  surfaceHandlers: GestureResponderHandlers;
  /** For each thumb: a touch on it drags it without a jump, and a tap leaves it. */
  thumbHandlers: (index: number) => GestureResponderHandlers;
  onAdjust: (index: number, direction: 1 | -1) => void;
  onKey: (index: number, event: WebKeyEvent) => void;
  thumbRefs: React.RefObject<Array<View | null>>;
}

/**
 * The values a gesture works on. They follow the screen, and run ahead of it
 * between two renders: a finger moves more often than React paints.
 */
function useValues({ props, values, range, rules, setValue }: SliderStateInput): {
  current: React.RefObject<number[]>;
  move: (index: number, next: number) => number;
  commit: () => void;
} {
  const current = React.useRef(values);
  current.current = values;

  const report = (): { event: SliderChangeEvent; value: number | number[] } => {
    const value = range ? current.current : (current.current[0] ?? rules.min);
    return { event: { target: { value, name: props.name } }, value };
  };

  return {
    current,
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
      props.onChangeCommitted?.(event, value);
    },
  };
}

type Values = ReturnType<typeof useValues>;

/** The finger: a drag over the area, a tap on its surface, a touch on a thumb. */
function useTouch(
  { props, rules, vertical, length }: SliderStateInput,
  { current, move, commit }: Values,
): Pick<SliderState, 'dragged' | 'panHandlers' | 'surfaceHandlers' | 'thumbHandlers'> {
  const { disabled = false } = props;
  const { min, max } = rules;

  const [dragged, setDragged] = React.useState(-1);
  /** The unrounded value the touch began at, and the thumb it moves. */
  const touch = React.useRef({ from: min, thumb: 0 });

  /** The value under a finger that has moved by `offset`; up is more on a vertical slider. */
  const under = ({ dx, dy }: DragOffset): number => {
    const share = length.current > 0 ? (vertical ? -dy : dx) / length.current : 0;
    return touch.current.from + share * (max - min);
  };
  const follow = (offset: DragOffset): void => {
    const thumb = move(touch.current.thumb, snap(under(offset), rules));
    touch.current.thumb = thumb;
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
      touch.current.thumb = thumbAt(current.current, touch.current.from, direction);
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

  const press = (event: GestureResponderEvent): void => {
    props.onClick?.(event);
    props.onPress?.(event);
  };

  return {
    dragged: disabled ? -1 : dragged,
    panHandlers,
    surfaceHandlers: {
      onStartShouldSetResponder: (event) => {
        if (disabled) return false;
        const { locationX, locationY } = event.nativeEvent;
        const along = vertical ? length.current - locationY : locationX;
        touch.current.from = length.current > 0 ? min + (along / length.current) * (max - min) : min;
        return true;
      },
      onResponderRelease: (event) => {
        const { from } = touch.current;
        if (length.current > 0) {
          move(thumbAt(current.current, from), snap(from, rules));
          commit();
        }
        press(event);
      },
    },
    thumbHandlers: (index) => ({
      onStartShouldSetResponder: () => {
        if (disabled) return false;
        touch.current.from = current.current[index] ?? min;
        return true;
      },
      onResponderRelease: press,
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

  return {
    ...touch,
    thumbRefs,
    onAdjust: (index, direction) => {
      if (disabled) return;
      move(index, stepFrom(current.current[index] ?? rules.min, direction, rules));
      commit();
    },
    onKey: (index, event) => {
      const value = current.current[index] ?? rules.min;
      const next = disabled ? null : keyTarget(event.key, event.shiftKey ?? false, value, rules);
      if (next === null) return;
      event.preventDefault();
      const moved = move(index, next);
      // A thumb that passed its neighbour took the neighbour's place, so the
      // focus goes with the value the user is holding.
      if (moved !== index) thumbRefs.current[moved]?.focus();
      commit();
    },
  };
}
