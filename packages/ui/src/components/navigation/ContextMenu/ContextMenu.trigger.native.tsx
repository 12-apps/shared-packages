import * as React from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  type GestureResponderEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { LONG_PRESS_DRIFT, LONG_PRESS_MS } from './ContextMenu.metrics';
import type { ContextMenuOpenEvent } from './ContextMenu.types.native';
import { plainText, renderTextChildren } from '../../../platform/text-children';

type Press = (...args: unknown[]) => void;
type TouchHandler = (event: GestureResponderEvent) => void;

interface ContextEvent {
  nativeEvent: object;
  preventDefault: () => void;
}

/** What the trigger's own element may already carry: each is kept, and called first. */
interface TriggerProps {
  ref?: React.Ref<View>;
  style?: unknown;
  onPress?: Press;
  onClick?: Press;
  onContextMenu?: (event: ContextEvent) => void;
  onTouchStart?: TouchHandler;
  onTouchMove?: TouchHandler;
  onTouchEnd?: TouchHandler;
  onTouchCancel?: TouchHandler;
  accessibilityActions?: readonly AccessibilityActionInfo[];
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
}

/** Android's own word for it, which TalkBack turns into "double-tap and hold". */
const LONG_PRESS_ACTION = 'longpress';

/** A finger or a mouse, in the window. A browser's `pageX` counts what the page has scrolled; a device has no `clientX`. */
function pointOf(nativeEvent: object): ContextMenuOpenEvent {
  const event = nativeEvent as { touches?: ArrayLike<object> };
  const at = (event.touches?.[0] ?? nativeEvent) as Partial<Record<'clientX' | 'clientY' | 'pageX' | 'pageY', number>>;
  return { x: at.clientX ?? at.pageX ?? 0, y: at.clientY ?? at.pageY ?? 0 };
}

/**
 * Keeps a `Pressable` off the keyboard's way. In a browser that is no `tabindex`
 * at all: react-native-web's focus trap puts Tab on the first element that
 * accepts the focus, and one at -1 does. Left out, a `Pressable` writes 0.
 */
export const NO_TAB_STOP = { tabIndex: Platform.OS === 'web' ? (null as unknown as undefined) : -1 } as const;

const claimed = new WeakSet<object>();

/**
 * Takes an event for the innermost menu: `false` when one inside has it. React
 * carries events out of the `Modal` too, so the open menu claims its own.
 */
export function claimForMenu({ nativeEvent }: { nativeEvent: object }): boolean {
  if (claimed.has(nativeEvent)) return false;
  claimed.add(nativeEvent);
  return true;
}

/** One finger's rest on the trigger, and whether the menu opened under it. */
interface Rest {
  timer: ReturnType<typeof setTimeout> | undefined;
  from: ContextMenuOpenEvent;
  down: boolean;
  opened: boolean;
}

/** The trigger writes it, and the open menu reads it: the finger that opened a menu does not close it. */
export function useRest(): Rest {
  return React.useRef<Rest>({ timer: undefined, from: { x: 0, y: 0 }, down: false, opened: false }).current;
}

interface TriggerOptions {
  open: boolean;
  disabled: boolean;
  onOpen: (at: ContextMenuOpenEvent) => void;
  onClose: () => void;
  trigger: React.RefObject<View | null>;
  rest: Rest;
}

/**
 * The gestures that open the menu. The finger is timed here and not by a
 * `Pressable`, so any trigger will do: a `Text`, a card, a row that has its own
 * press. A press that opened the menu is over: it presses nothing when it lifts.
 */
function useMenuGestures({ open, disabled, onOpen, onClose, trigger, rest }: TriggerOptions) {
  const openRef = React.useRef(onOpen);
  openRef.current = onOpen;
  // A trigger switched off or gone opens nothing under a finger already resting on it.
  React.useEffect(() => () => clearTimeout(rest.timer), [rest, disabled]);
  // Nor does a menu that closed go on swallowing presses, if its finger's lift never came.
  React.useEffect(() => {
    if (!open) rest.opened = false;
  }, [open, rest]);

  const show = (at: ContextMenuOpenEvent): void => {
    clearTimeout(rest.timer);
    rest.opened = rest.down;
    openRef.current(at);
  };
  return {
    swallows: () => rest.opened,
    start: (event: GestureResponderEvent): void => {
      clearTimeout(rest.timer);
      rest.opened = false;
      rest.down = true;
      if (!claimForMenu(event) || event.nativeEvent.touches.length > 1) return;
      const at = pointOf(event.nativeEvent);
      rest.from = at;
      rest.timer = setTimeout(() => show(at), LONG_PRESS_MS);
    },
    move: ({ nativeEvent }: GestureResponderEvent): void => {
      const { x, y } = pointOf(nativeEvent);
      if (Math.hypot(x - rest.from.x, y - rest.from.y) > LONG_PRESS_DRIFT) clearTimeout(rest.timer);
    },
    end: (event: GestureResponderEvent): void => {
      clearTimeout(rest.timer);
      rest.down = false;
      if (!rest.opened) return;
      // A browser sends a click after the finger lifts, to whatever is under it.
      event.preventDefault();
      // The press a device sends is in this same turn; a later one is a new press.
      setTimeout(() => {
        rest.opened = false;
      }, 0);
    },
    /** A right click, the menu key, or the long press of a browser on a touch screen. */
    context: (event: ContextEvent): void => {
      if (!claimForMenu(event)) return;
      event.preventDefault();
      if (rest.opened) return;
      if (open) return onClose();
      show(pointOf(event.nativeEvent));
    },
    /** A screen reader has no finger: the menu opens under the trigger. */
    action: (): void => {
      const node = trigger.current;
      if (node === null) return onOpen({ x: 0, y: 0 });
      node.measureInWindow((x, y, _width, height) => openRef.current({ x, y: y + height }));
    },
  };
}

type Gestures = ReturnType<typeof useMenuGestures>;

function both<E>(own: ((event: E) => void) | undefined, ours: (event: E) => void) {
  return (event: E): void => {
    own?.(event);
    ours(event);
  };
}

/** The element's own press, unless the menu has just opened under the same finger. */
function unlessOpened(press: Press | undefined, gestures: Gestures): Press | undefined {
  return press && ((...args) => (gestures.swallows() ? undefined : press(...args)));
}

/** Only a device's: a browser has the right click and the menu key, and an element of the page takes neither prop. */
function deviceProps(own: TriggerProps, gestures: Gestures, openLabel: string | undefined): object {
  if (Platform.OS === 'web') return {};
  // iOS says the action's `name` and never its `label`; Android knows this name and says the label with it.
  const name = Platform.OS === 'ios' && openLabel ? openLabel : LONG_PRESS_ACTION;
  return {
    accessibilityActions: [...(own.accessibilityActions ?? []), { name, ...(openLabel ? { label: openLabel } : {}) }],
    onAccessibilityAction: (event: AccessibilityActionEvent) =>
      event.nativeEvent.actionName === name ? gestures.action() : own.onAccessibilityAction?.(event),
    // A button inside the trigger loses its press once the menu is open.
    onMoveShouldSetResponderCapture: () => gestures.swallows(),
  };
}

function handlersFor(own: TriggerProps, gestures: Gestures, openLabel: string | undefined): object {
  const onPress = unlessOpened(own.onPress, gestures);
  const onClick = unlessOpened(own.onClick, gestures);
  return {
    onTouchStart: both(own.onTouchStart, gestures.start),
    onTouchMove: both(own.onTouchMove, gestures.move),
    onTouchEnd: both(own.onTouchEnd, gestures.end),
    onTouchCancel: both(own.onTouchCancel, gestures.end),
    onContextMenu: both(own.onContextMenu, gestures.context),
    ...(onPress && { onPress }),
    ...(onClick && { onClick }),
    ...deviceProps(own, gestures, openLabel),
  };
}

type PressableStyle = (state: unknown) => StyleProp<ViewStyle>;

/** The element's own style under the trigger's; a `Pressable`'s may be a function of its state. */
function styleOver(own: unknown, triggerStyle: StyleProp<ViewStyle>): unknown {
  if (typeof own === 'function') return (state: unknown) => [(own as PressableStyle)(state), triggerStyle];
  return StyleSheet.flatten([own as StyleProp<ViewStyle>, triggerStyle]);
}

export interface ContextTriggerProps extends TriggerOptions {
  children: React.ReactNode;
  openLabel?: string | undefined;
  triggerStyle?: StyleProp<ViewStyle>;
  /** For text that is not an element. */
  textStyle: TextStyle;
}

/** A single element takes the gestures itself, beside its own; anything else gets a box that does, as on the web. */
export function ContextTrigger(props: ContextTriggerProps): React.JSX.Element {
  const { children, disabled, openLabel, triggerStyle, textStyle, trigger } = props;
  const gestures = useMenuGestures(props);
  const element = React.isValidElement<TriggerProps>(children) && children.type !== React.Fragment ? children : null;
  const ownRef = element?.props.ref;
  const ref = React.useCallback(
    (node: View | null) => {
      trigger.current = node;
      if (typeof ownRef === 'function') return ownRef(node);
      if (ownRef) ownRef.current = node;
      return undefined;
    },
    [trigger, ownRef],
  );

  if (element === null) {
    return (
      <View
        ref={ref}
        accessible={plainText(children) !== null}
        style={triggerStyle}
        {...(disabled ? {} : handlersFor({}, gestures, openLabel))}
      >
        {renderTextChildren(children, textStyle)}
      </View>
    );
  }
  return React.cloneElement(element, {
    ref,
    ...(triggerStyle ? { style: styleOver(element.props.style, triggerStyle) } : {}),
    ...(disabled ? {} : handlersFor(element.props, gestures, openLabel)),
  });
}
