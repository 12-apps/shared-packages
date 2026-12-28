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

/**
 * What a control that is typed in, dragged or opens a list of its own says: a
 * bare one has no prop that tells it from a picture. The trigger keeps off it.
 */
export interface KeepsTouch {
  keepsItsTouch?: boolean;
}

/** One control's press, for a layer that lies over it. A group of options has none: which one is not known. */
export interface ControlPress {
  /** The part that is pressed, where the control's own ref is a wider box; else `null`. */
  node: () => View | null;
  /** Changes the control, as a finger on it does. */
  press: (event: GestureResponderEvent) => void;
}

/** Handed by a trigger, and by nobody else. */
export interface TakesControlPress {
  controlPress?: React.Ref<ControlPress>;
}

/** Hands the node to a ref. What it answers is the cleanup a ref may return, for the caller to return in its turn. */
export function giveTo<T>(ref: React.Ref<T> | undefined, node: T | null): void | (() => void) {
  if (typeof ref === 'function') return ref(node);
  if (ref) ref.current = node;
  return undefined;
}

/** One ref that keeps the node in `kept` and gives it to `also`, whose own cleanup runs, or which is given `null`, as if it stood alone. */
export function useKeptNode<T>(kept: React.RefObject<T | null>, also: React.Ref<T> | undefined): React.RefCallback<T> {
  return React.useCallback(
    (next: T | null) => {
      kept.current = next;
      const cleanup = giveTo(also, next);
      if (typeof cleanup !== 'function') return undefined;
      return () => {
        kept.current = null;
        cleanup();
      };
    },
    [kept, also],
  );
}

/** Tells the trigger, if any, of the control's press; of the part that is pressed too, where the control's own ref is not on it. */
export function useControlPress(handed: React.Ref<ControlPress> | undefined, press: ControlPress['press'], part?: React.RefObject<View | null>): void {
  React.useImperativeHandle(handed, () => ({ node: () => part?.current ?? null, press }));
}

/** The same for a control whose own ref is a wider box: one ref for the part that is pressed, which gives it to `also` too. */
export function useControlPressOn(also: React.Ref<View> | undefined, handed: React.Ref<ControlPress> | undefined, press: ControlPress['press']): React.RefCallback<View> {
  const part = React.useRef<View | null>(null);
  useControlPress(handed, press, part);
  return useKeptNode(part, also);
}
