import * as React from 'react';
import { Pressable, type GestureResponderEvent, type PressableProps, type View } from 'react-native';

import type { AnchorRect } from './anchor-placement';
import { focusOn } from './focus.native';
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
import type { TakesTooltipPress } from './tooltip-press';
import type { MeasurableNode } from './use-anchored-panel.native';

type Handler = ((...args: unknown[]) => void) | undefined;

interface TriggerChildProps extends PressChildProps, TakesTooltipPress {
  href?: unknown;
  to?: unknown;
  ref?: React.Ref<unknown>;
  'aria-expanded'?: boolean;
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
}

export interface PressTrigger {
  element: React.JSX.Element;
  /** What a panel stands beside: the child where it can be measured, else the box round it. */
  anchor: React.RefObject<MeasurableNode | null>;
  /** The whole press, for a layer that lies over the trigger: the child's own, then the toggle. */
  press: (event: GestureResponderEvent) => void;
}

/** What the child is to the box round it. */
type Kind = 'inert' | 'control' | 'operated' | 'plain';

/** A child that takes a press itself: by a handler, a link's target, a role it declares, or the rule it turns itself off with. */
function takesItsPress(child: TriggerChild): boolean {
  const { href, to, role, accessibilityRole } = child.props;
  const { takesNoPressWith } = child.type as unknown as NoPressRuled<object>;
  const declared = [href, to, role, accessibilityRole, takesNoPressWith].some((said) => said !== undefined);
  return isPressable(child) || declared || child.type === (Pressable as unknown);
}

function kindOf(child: TriggerChild, active: boolean): Kind {
  if (!active || takesNoPress(child)) return 'inert';
  if (operatesItself(child)) return 'operated';
  return takesItsPress(child) ? 'control' : 'plain';
}

const idOf = (testID: string | undefined): object => (testID === undefined ? {} : { testID, 'data-testid': testID });

function giveTo(ref: React.Ref<unknown> | undefined, node: unknown): void {
  if (typeof ref === 'function') ref(node);
  else if (ref) ref.current = node;
}

const noop = (): void => undefined;

/** The handlers and marks the child is given, by what it is. */
function dress(child: TriggerChild, kind: Kind, open: boolean, toggle: () => void): Partial<TriggerChildProps> {
  if (kind === 'plain') return { tooltipPress: { onPress: toggle, onLongPress: noop } };
  if (kind !== 'control') return {};
  const after =
    (own: unknown) =>
    (...args: unknown[]): void => {
      (own as Handler)?.(...args);
      toggle();
    };
  return { onClick: after(child.props.onClick), onPress: after(child.props.onPress), 'aria-expanded': open };
}

/** The box: a button for a child that is none, a touch target round a control, the place alone when nothing opens. */
function boxProps(kind: Kind, open: boolean): PressableProps {
  if (kind === 'inert') return placeOnly();
  return kind === 'plain' ? { role: 'button', 'aria-expanded': open } : asNoStop();
}

/** Focus goes back once the layer is gone and its `Modal` has restored its own, a tick behind its unmount. */
function useFocusBack(open: boolean, node: () => View | null): void {
  const wasOpen = React.useRef(false);
  const target = React.useRef(node);
  target.current = node;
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
 * The caller hands over any element. One box round it takes the press in every
 * case, and a control inside it is given the same press beside its own: whichever
 * of the two the platform gives the touch to answers, once. The layer opens as
 * the finger is lifted, so no finger is still down over what opened under it.
 */
export function usePressTrigger(options: PressTriggerOptions): PressTrigger {
  const { open, active, onToggle, testID, namesChild, hugs } = options;
  const child = options.child as TriggerChild;
  const [box, setBox] = React.useState<View | null>(null);
  const inner = React.useRef<(MeasurableNode & View) | null>(null);
  const latest = React.useRef(onToggle);
  latest.current = onToggle;
  const toggle = React.useMemo(() => oncePerPress(() => latest.current()), []);

  const kind = kindOf(child, active);
  useUnmarkedOnWeb(box, kind === 'inert');

  const own = child.props.ref;
  const ref = React.useCallback(
    (node: unknown) => {
      inner.current = node as (MeasurableNode & View) | null;
      giveTo(own, node);
    },
    [own],
  );
  const node = (): View | null => (inner.current?.measureInWindow ? inner.current : box);
  useFocusBack(open, node);

  const idOnChild = namesChild && kind !== 'plain';
  return {
    element: (
      <Pressable
        ref={setBox}
        {...boxProps(kind, open)}
        {...(kind !== 'inert' && { onPress: toggle })}
        {...(!idOnChild && { testID })}
        style={hugs ? { alignSelf: 'flex-start' } : undefined}
      >
        {React.cloneElement(child, { ...dress(child, kind, open, toggle), ...(idOnChild && idOf(testID)), ref })}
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
