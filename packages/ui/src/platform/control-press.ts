import * as React from 'react';
import type { GestureResponderEvent, View } from 'react-native';

/**
 * WHAT A CONTROL THAT A PRESS CHANGES SAYS TO THE TRIGGER ROUND IT
 * (`Switch`, `Checkbox`, `Toggle`, `RadioGroup`, `ToggleGroup`).
 *
 * `onChange` alone does not tell such a control from a field that is typed in or
 * a slider that is dragged, so the control says it itself, as it does with
 * `takesNoPressWith`: a plain property, the same in every build.
 */
export interface PressOperated {
  changesByPress?: boolean;
}

/** One control's press, for a layer that lies over it. A group of options has none: which one is not known. */
export interface ControlPress {
  /** The part that is pressed, where the control's own ref is a wider box. */
  node: () => View | null;
  /** Changes the control, as a finger on it does. */
  press: (event: GestureResponderEvent) => void;
}

/** Handed by a trigger, and by nobody else. */
export interface TakesControlPress {
  controlPress?: React.Ref<ControlPress>;
}

export function giveTo<T>(ref: React.Ref<T> | undefined, node: T | null): void {
  if (typeof ref === 'function') ref(node);
  else if (ref) ref.current = node;
}

/** Tells the trigger, if any, of the control's press. The ref goes on the part that is pressed, and on to `also`. */
export function useControlPress(
  handed: React.Ref<ControlPress> | undefined,
  press: ControlPress['press'],
  also: React.Ref<View> | undefined,
): React.RefCallback<View> {
  const node = React.useRef<View | null>(null);
  React.useImperativeHandle(handed, () => ({ node: () => node.current, press }));
  return React.useCallback(
    (next: View | null) => {
      node.current = next;
      giveTo(also, next);
    },
    [also],
  );
}
