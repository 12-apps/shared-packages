import * as React from 'react';
import { Platform, Pressable, StyleSheet, TextInput, type GestureResponderEvent, type PressableProps, type View, type ViewStyle } from 'react-native';

import type { AnchorRect } from './anchor-placement';
import { useKeptNode, type ControlPress, type KeepsTouch, type PressOperated, type TakesControlPress } from './control-press';
import { focusOn, moveKeyboardFocus } from './focus.native';
import { oncePerPress } from './once-per-press';
import {
  asNoStop,
  isPressable,
  operatesItself,
  placeOnly,
  useUnmarkedOnWeb,
  type PressChildProps,
} from './press-holder.native';
import { takesNoPress, type NoPressRuled } from './takes-no-press';
import { isOwnControl, type TakesTooltipPress } from './tooltip-press';
import type { MeasurableNode } from './use-anchored-panel.native';

const styles = StyleSheet.create({
  hugging: { alignSelf: 'flex-start' },
  /** The empty space is no part of the trigger: what is behind it keeps its touch. In a browser this works from a sheet alone. */
  childOnly: { pointerEvents: 'box-none' },
});

type Handler = ((...args: unknown[]) => unknown) | undefined;

interface TriggerChildProps extends PressChildProps, TakesTooltipPress, TakesControlPress {
  href?: unknown;
  to?: unknown;
  value?: unknown;
  ref?: React.Ref<unknown>;
  'aria-expanded'?: boolean;
  collapsable?: boolean;
}

type TriggerChild = React.ReactElement<TriggerChildProps>;

export interface PressTriggerOptions {
  child: React.ReactElement;
  /** What the trigger opens is open. */
  open: boolean;
  /** `false`: the child keeps its place and its own press, and opens nothing. */
  active: boolean;
  /** Opens what is closed and closes what is open. */
  onToggle: () => void;
  testID: string | undefined;
  /** The id goes on the child, as a build that clones it writes it; else on the box round it. */
  namesChild: boolean;
  /** The box is as wide as the child, not as its column. */
  hugs: boolean;
  /** The empty space of the box beside the child opens too, as a block wrapper's does. */
  wholeBox: boolean;
}

export interface PressTrigger {
  element: React.JSX.Element;
  /** What a panel stands beside: the child where it can be measured, else the box round it. */
  anchor: React.RefObject<MeasurableNode | null>;
  /** The whole press, for a layer that lies over the trigger: the child's own, or its change, then the toggle. */
  press: (event: GestureResponderEvent) => void;
}

/** What the child is to the box round it. */
type Kind = 'inert' | 'control' | 'changed' | 'plain';

/** A child that takes a press itself: by a handler, a link's target, a role it declares, or the rule it turns itself off with. */
function takesItsPress(child: TriggerChild): boolean {
  const { href, to, role, accessibilityRole } = child.props;
  const { takesNoPressWith } = child.type as unknown as NoPressRuled<object>;
  const declared = [href, to, role, accessibilityRole, takesNoPressWith].some((said) => said !== undefined);
  return isPressable(child) || declared || child.type === (Pressable as unknown);
}

const CHANGED_ROLES: unknown[] = ['checkbox', 'radio', 'switch'];

/** A control that each press changes: it says so, holds a yes or no, or has the role of one that does. */
function changesByPress(child: TriggerChild): boolean {
  const { checked, defaultChecked, value, role, accessibilityRole } = child.props;
  // React Native's own `Switch` holds a boolean `value`.
  const held = checked !== undefined || defaultChecked !== undefined || typeof value === 'boolean';
  return (child.type as PressOperated).changesByPress === true || held || CHANGED_ROLES.includes(role ?? accessibilityRole);
}

/** A field, or a control with a touch of its own: it says so, whatever props it has. React Native's own field is known by name. */
function keepsItsTouch(child: TriggerChild): boolean {
  return (child.type as KeepsTouch).keepsItsTouch === true || child.type === (TextInput as unknown);
}

/** What is typed in, dragged or opens a list of its own is `inert`: the layer would take the page from under it. */
function kindOf(child: TriggerChild, active: boolean): Kind {
  if (!active || takesNoPress(child) || keepsItsTouch(child)) return 'inert';
  if (changesByPress(child)) return 'changed';
  if (operatesItself(child)) return 'inert';
  if (takesItsPress(child)) return 'control';
  // Its press shows in no prop, so there is none to add the toggle to.
  return isOwnControl(child) ? 'inert' : 'plain';
}

const idOf = (testID: string | undefined): object => (testID === undefined ? {} : { testID, 'data-testid': testID });

/** The handlers and marks the child is given, by what it is. */
function dress(
  child: TriggerChild,
  kind: Kind,
  open: boolean,
  toggle: () => void,
  controlPress: React.Ref<ControlPress>,
): Partial<TriggerChildProps> {
  // A `View` with nothing to draw has no node on a device to be touched, unless it is kept.
  if (kind === 'plain') return { tooltipPress: { onPress: toggle }, collapsable: false };
  if (kind === 'inert') return {};
  const { onClick, onPress, onChange, onValueChange } = child.props;
  const after =
    (own: unknown) =>
    (...args: unknown[]): unknown => {
      const result = (own as Handler)?.(...args);
      toggle();
      return result;
    };
  const pressed = { onClick: after(onClick), onPress: after(onPress), 'aria-expanded': open };
  if (kind === 'control') return pressed;
  // A key changes it with no press to tell of, so the change itself opens too.
  if ((child.type as PressOperated).changesByPress) return { ...pressed, onChange: after(onChange), controlPress };
  // A host's own is given only the handlers it has, since it may go by which one is there.
  return { ...pressed, ...(onChange !== undefined && { onChange: after(onChange) }), ...(onValueChange !== undefined && { onValueChange: after(onValueChange) }) };
}

/** The box: a button for a child that is none, a touch target round a control, the place alone when nothing opens. */
function boxProps(kind: Kind, wholeBox: boolean, open: boolean, toggle: () => void): PressableProps {
  // What is changed by a press answers it alone; a box that heard more would open from beside it.
  if (kind === 'inert' || (kind === 'changed' && !wholeBox)) return placeOnly();
  // VoiceOver presses the middle of what it reads, which may be the empty space.
  if (kind === 'plain') return { role: 'button', 'aria-expanded': open, onPress: toggle, onAccessibilityTap: toggle };
  return { ...asNoStop(), onPress: toggle };
}

/**
 * Focus goes back once the layer is gone. In a browser the `Modal` gives back, at
 * its own time, what had the focus as it opened, so the target has it by then: a
 * tap on a child that is no stop leaves the focus on that child.
 */
function useFocusBack(open: boolean, node: () => View | null): void {
  const wasOpen = React.useRef(false);
  const target = React.useRef(node);
  target.current = node;
  React.useLayoutEffect(() => {
    if (open && Platform.OS === 'web') moveKeyboardFocus(target.current(), { preventScroll: true });
  }, [open]);
  React.useEffect(() => {
    const closed = wasOpen.current && !open;
    wasOpen.current = open;
    if (!closed) return undefined;
    const timer = setTimeout(() => focusOn(target.current()), 0);
    return () => clearTimeout(timer);
  }, [open]);
}

/**
 * THE TRIGGER OF A LAYER THAT A PRESS OPENS (`HoverCard`, `InteractiveTooltip`).
 *
 * The caller hands over any element. One box round it hears a press on it, and a
 * control inside is given the same press beside its own, or beside its change:
 * whichever the platform gives the touch to answers, once. The layer opens as the
 * finger is lifted, so no finger is still down over what opened under it.
 */
export function usePressTrigger(options: PressTriggerOptions): PressTrigger {
  const { open, active, onToggle, testID, namesChild, hugs, wholeBox } = options;
  const child = options.child as TriggerChild;
  const [box, setBox] = React.useState<View | null>(null);
  const inner = React.useRef<(MeasurableNode & View) | null>(null);
  const control = React.useRef<ControlPress | null>(null);
  const latest = React.useRef(onToggle);
  latest.current = onToggle;
  const toggle = React.useMemo(() => oncePerPress(() => latest.current()), []);

  const kind = kindOf(child, active);
  const boxed = boxProps(kind, wholeBox, open, toggle);
  useUnmarkedOnWeb(box, boxed.disabled === true);

  const ref = useKeptNode(inner, child.props.ref as React.Ref<MeasurableNode & View> | undefined);
  const node = (): View | null => control.current?.node() ?? (inner.current?.measureInWindow ? inner.current : box);
  // Of a child with no press of its own the box is the button, and the child no stop.
  useFocusBack(open, () => (kind === 'plain' ? box : node()));

  const idOnChild = namesChild && kind !== 'plain';
  return {
    element: (
      <Pressable
        ref={setBox}
        {...boxed}
        {...(!idOnChild && { testID })}
        style={[boxed.style as ViewStyle, hugs && styles.hugging, !wholeBox && styles.childOnly]}
      >
        {React.cloneElement(child, { ...dress(child, kind, open, toggle, control), ...(idOnChild && idOf(testID)), ref })}
      </Pressable>
    ),
    anchor: {
      get current() {
        return node();
      },
    },
    press: (event) => {
      if (kind === 'control') {
        (child.props.onClick as Handler)?.(event);
        (child.props.onPress as Handler)?.(event);
      }
      if (kind === 'changed') control.current?.press(event);
      toggle();
    },
  };
}

export interface PressOpen {
  open: boolean;
  toggle: () => void;
  close: () => void;
}

/** Open or closed by presses, each change told once. */
export function usePressOpen(onOpen: (() => void) | undefined, onClose: (() => void) | undefined): PressOpen {
  const [open, setOpen] = React.useState(false);
  const change = (next: boolean): void => {
    setOpen(next);
    (next ? onOpen : onClose)?.();
  };
  return { open, toggle: () => change(!open), close: () => change(false) };
}

/** Whether a press at `x`, `y` in the window falls on the anchor. */
export function isOn({ x, y, width, height }: AnchorRect, at: { x: number; y: number }): boolean {
  return at.x >= x && at.x <= x + width && at.y >= y && at.y <= y + height;
}
