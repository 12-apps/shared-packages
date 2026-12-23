import * as React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type PressableProps,
  type ViewStyle,
} from 'react-native';

import { closeDelay, tooltipLook } from './Tooltip.look.native';
import { TOOLTIP_MAX_WIDTH } from './Tooltip.metrics';
import type { TooltipProps } from './Tooltip.types.native';
import { byWhatItHolds, type InlineLevel } from '../../../platform/inline-level';
import { useLabelledBy } from '../../../platform/field-focus.native';
import { describingText, describingTextIsHint, ownHint } from '../../../platform/own-hint';
import { HolderLayer, useHolderLayer } from '../../../platform/raised-layer.native';
import { coversPointer, readsWhenOffAs, takesNoPress } from '../../../platform/takes-no-press';
import { resolveTestId } from '../../../platform/test-id';
import { takesTooltipPressOff, type TakesTooltipPress } from '../../../platform/tooltip-press';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { useAnchorRect } from '../../../platform/use-anchored-panel.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Portal } from '../../utility/Portal/Portal.native';
import { useEscapeKey } from '../../utility/TopLayer/TopLayer.native';
import { Popover } from '../Popover/Popover.native';

type Press = (event: GestureResponderEvent) => void;

/** What the tooltip reads from its child and adds to it. */
interface ChildProps extends TakesTooltipPress {
  disabled?: boolean;
  loading?: boolean;
  onClick?: unknown;
  onPress?: unknown;
  onChange?: unknown;
  onValueChange?: unknown;
  onChangeText?: unknown;
  onComplete?: unknown;
  checked?: unknown;
  defaultChecked?: unknown;
  defaultValue?: unknown;
  onPressIn?: Press;
  onLongPress?: Press;
  accessibilityHint?: string;
  'aria-describedby'?: string;
  testID?: string;
  'data-testid'?: string;
  role?: PressableProps['role'];
  accessibilityRole?: PressableProps['accessibilityRole'];
  'aria-label'?: string;
  accessibilityLabel?: string;
  'aria-selected'?: boolean;
  'aria-pressed'?: PressableProps['aria-checked'];
  'aria-expanded'?: boolean;
  accessibilityValue?: PressableProps['accessibilityValue'];
}

/** One bubble at a time: the open one's way to close, so the next can use it. */
const openTooltip: { close: (() => void) | null } = { close: null };

const isEmptyTitle = (title: React.ReactNode): boolean =>
  title === null || title === undefined || title === false || title === '';

/** Open or closed, and every way it closes by itself. */
function useBubble(title: React.ReactNode): { open: boolean; show: () => void; hide: () => void; toggle: () => void } {
  const [open, setOpen] = React.useState(false);
  const show = React.useCallback(() => setOpen(true), []);
  const hide = React.useCallback(() => setOpen(false), []);
  const toggle = React.useCallback(() => setOpen((now) => !now), []);
  const delay = closeDelay(title);
  // Closed, not only hidden: an open state would keep Back and come back with the next title.
  if (open && isEmptyTitle(title)) setOpen(false);

  React.useEffect(() => {
    if (!open) return undefined;
    openTooltip.close?.();
    openTooltip.close = hide;
    const timer = setTimeout(hide, delay);
    return () => {
      clearTimeout(timer);
      if (openTooltip.close === hide) openTooltip.close = null;
    };
  }, [open, delay, hide]);

  // react-native-web has no Back button and logs an error for a subscription.
  useEscapeKey(hide, { active: open && Platform.OS !== 'web' });
  return { open, show, hide, toggle };
}

/** A child with a tap of its own keeps it; the tooltip takes its long press. */
const isPressable = (child: React.ReactElement<ChildProps>): boolean => {
  const { onClick, onPress, onLongPress } = child.props;
  const reachable = !takesNoPress(child) && !coversPointer(child);
  return reachable && [onClick, onPress, onLongPress].some((handler) => handler !== undefined);
};

/**
 * A child operated in its own right, told by its props, so a control added later
 * or a host's own needs no list: a change handler, or a held value. `value` and
 * `selected` are not read: a `StatCard` or a `Chip` shows one and is no control.
 */
const operatesItself = (child: React.ReactElement<ChildProps>): boolean => {
  const { onChange, onValueChange, onChangeText, onComplete, checked, defaultChecked, defaultValue } = child.props;
  const own = [onChange, onValueChange, onChangeText, onComplete, checked, defaultChecked, defaultValue];
  return !takesNoPress(child) && own.some((prop) => prop !== undefined);
};

/**
 * Around such a child the wrapper is neither a tab stop nor one accessibility
 * element, which on a device would cover the control inside it. It keeps the
 * tap and the long press.
 */
function asNoStop(): PressableProps {
  if (Platform.OS !== 'web') return { accessible: false, focusable: false };
  return { accessible: false, tabIndex: null as unknown as undefined };
}

/**
 * The wrapper while it only holds the child's place: no press of its own, no tab
 * stop, nothing read. `disabled` is what keeps it from claiming a touch, so the
 * pressable around it keeps its tap and its long press.
 */
function placeOnly(): PressableProps {
  if (Platform.OS !== 'web') return { accessible: false, focusable: false, disabled: true };
  // `null`, so react-native-web writes no `tabindex` at all.
  return { accessible: false, disabled: true, tabIndex: null as unknown as undefined, style: { cursor: 'auto' } };
}

/**
 * react-native-web also marks a disabled wrapper `aria-disabled`, which a screen
 * reader takes to cover the child inside it, and no prop says otherwise: the
 * attribute comes off the element itself.
 */
function useUnmarkedOnWeb(node: View | null, placing: boolean): void {
  React.useLayoutEffect(() => {
    if (placing && Platform.OS === 'web') (node as unknown as { removeAttribute(name: string): void } | null)?.removeAttribute('aria-disabled');
  });
}

/** A pressable child as given, plus the long press that opens the bubble. */
function withLongPress(
  child: React.ReactElement<ChildProps>,
  { show, hide }: ReturnType<typeof useBubble>,
  hint: string | undefined,
  testID: string | undefined,
): React.ReactElement<ChildProps> {
  const own = child.props;
  return React.cloneElement(child, {
    onPressIn: (event: GestureResponderEvent) => {
      hide();
      own.onPressIn?.(event);
    },
    onLongPress: (event: GestureResponderEvent) => {
      show();
      own.onLongPress?.(event);
    },
    accessibilityHint: hint,
    ...(testID !== undefined && { testID, 'data-testid': testID }),
  });
}

/** The states and the value the child element itself is given, as a `BoxButton` is. */
function givenState(props: ChildProps): PressableProps {
  const { 'aria-selected': selected, 'aria-pressed': pressed, 'aria-expanded': expanded, accessibilityValue } = props;
  return defined({
    'aria-selected': selected ?? (typeof pressed === 'boolean' ? pressed : undefined),
    'aria-expanded': expanded,
    accessibilityValue,
  });
}

/** A state nobody gave is left off the wrapper, not handed to it empty. */
function defined(state: PressableProps): PressableProps {
  return Object.fromEntries(Object.entries(state).filter(([, value]) => value !== undefined));
}

/**
 * The role, state and value: what the child element is given, else what its
 * component rules, else a button.
 */
function offRole(child: React.ReactElement<ChildProps>): PressableProps {
  const { role, accessibilityRole } = child.props;
  const { role: ruledRole, ...ruled } = readsWhenOffAs(child) ?? {};
  const state = { ...defined(ruled), ...givenState(child.props) };
  if (accessibilityRole !== undefined) return { ...state, accessibilityRole, role };
  return { ...state, role: role ?? ruledRole ?? 'button' };
}

/**
 * What the wrapper of a control that is off is read as. iOS and Android read the
 * wrapper in place of what is inside it, so it carries the control's role (a
 * button unless it declares or rules another) and checked state, its name, that
 * it is disabled and whether it is loading. react-native-web reads the control itself and draws a `button`
 * role as a `<button>`, which would remount the child: there the wrapper is no
 * tab stop.
 */
function asOffControl(child: React.ReactElement<ChildProps>): PressableProps {
  if (!takesNoPress(child)) return {};
  if (Platform.OS === 'web') return { tabIndex: null as unknown as undefined };
  const { loading, ...named } = child.props;
  return {
    ...offRole(child),
    // `aria-disabled`, not `disabled`: the wrapper still takes the tap that opens the bubble.
    'aria-disabled': true,
    ...(loading === true && { 'aria-busy': true }),
    'aria-label': named['aria-label'] ?? named.accessibilityLabel,
  };
}

/**
 * A child with no press of its own, handed the one that opens the bubble: a
 * `Chip` or an `Avatar` takes the touch even so, and the wrapper never hears it.
 * One that is off lets the wrapper hear it, unless it says it does not.
 */
function withBubblePress(child: React.ReactElement<ChildProps>, { toggle, show }: ReturnType<typeof useBubble>): React.ReactElement<ChildProps> {
  if (takesNoPress(child) && !takesTooltipPressOff(child)) return child;
  return React.cloneElement(child, { tooltipPress: { onPress: toggle, onLongPress: show } });
}

/**
 * The child as the wrapper draws it: told the hint when the wrapper is no stop,
 * given the long press when it takes its own, else the press it may need.
 */
function shownChild(
  child: React.ReactElement<ChildProps>,
  { active, takesPress, noStop }: { active: boolean; takesPress: boolean; noStop: boolean },
  bubble: ReturnType<typeof useBubble>,
  hint: string | undefined,
  testID: string | undefined,
): React.ReactElement<ChildProps> {
  // A child that is its own stop is told the hint: the wrapper around it is not read.
  if (noStop) return React.cloneElement(child, { accessibilityHint: hint });
  if (takesPress) return withBubblePress(child, bubble);
  return active ? withLongPress(child, bubble, hint, testID) : child;
}

/**
 * Over a control that is off, so that a press on its label reaches the wrapper:
 * on react-native-web a disabled `<button>` lets nothing inside it be pressed.
 */
function Cover({ testID }: { testID: string | undefined }): React.JSX.Element {
  return <View testID={testID} style={StyleSheet.absoluteFill} />;
}

interface TriggerProps {
  child: React.ReactElement<ChildProps>;
  /** `false` with an empty title: the child is only held in its place. */
  active: boolean;
  hint: string | undefined;
  testID: string | undefined;
  coverTestID: string | undefined;
  bubble: ReturnType<typeof useBubble>;
  node: View | null;
  onNode: (node: View | null) => void;
}

/**
 * One `Pressable` around the child in every state, so a title or a `disabled`
 * that changes never remounts it. It is the press target itself only for a child
 * with no press of its own, and a stop only for one that does not operate itself.
 * It is raised while a list is open inside it.
 */
function Trigger({ child, active, hint, testID, coverTestID, bubble, node, onNode }: TriggerProps): React.JSX.Element {
  const takesPress = active && !isPressable(child);
  // A child that covers itself keeps its keyboard press, so it is the stop, not the wrapper.
  const noStop = takesPress && (operatesItself(child) || coversPointer(child));
  // No name of its own: the child's is what is read, then the hint.
  const wrapper: PressableProps & { testID?: string } = takesPress
    ? {
        ...(noStop ? asNoStop() : asOffControl(child)),
        onPress: bubble.toggle,
        onLongPress: bubble.show,
        accessibilityHint: hint,
        testID,
      }
    : placeOnly();
  useUnmarkedOnWeb(node, !takesPress);
  const theme = useUiTheme();
  const { raised, raise } = useHolderLayer();
  const style = raised ? [wrapper.style as ViewStyle | undefined, { zIndex: theme.zIndex.modal }] : wrapper.style;
  return (
    <Pressable ref={onNode} {...wrapper} style={style}>
      <HolderLayer value={raise}>{shownChild(child, { active, takesPress, noStop }, bubble, hint, testID)}</HolderLayer>
      {takesPress && Platform.OS === 'web' && takesNoPress(child) && <Cover testID={coverTestID} />}
    </Pressable>
  );
}

const BELOW = {
  anchorOrigin: { vertical: 'bottom' },
  transformOrigin: { vertical: 'top' },
} as const;
const ABOVE = {
  anchorOrigin: { vertical: 'top' },
  transformOrigin: { vertical: 'bottom' },
} as const;

/** Under an anchor in the window's upper half, over one in its lower half, lined up with its nearer side. */
function useSide(open: boolean, anchor: View | null) {
  const window = useWindowDimensions();
  const rect = useAnchorRect(open, anchor);
  const above = rect !== null && rect.y + rect.height / 2 > window.height / 2;
  const horizontal = rect !== null && rect.x + rect.width / 2 > window.width / 2 ? 'right' : 'left';
  const side = above ? ABOVE : BELOW;
  return {
    above,
    anchorOrigin: { ...side.anchorOrigin, horizontal },
    transformOrigin: { ...side.transformOrigin, horizontal },
  } as const;
}

const joinWords = (...words: (string | undefined)[]): string | undefined => words.filter(Boolean).join(' ') || undefined;

/**
 * What is read as the hint, by the control and by the wrapper that stands in for
 * it: the control's own; else the `FormMessage`s it lists and then the title.
 * Handed on as a hint, the title would otherwise stand in the place of a field's
 * own words. Ahead of it comes the text that describes the control, where that
 * text is not read by itself: under a wrapper with a name of its own, which is
 * read in place of everything inside it, and on a control that is on whose hint
 * that text is (a `Select`).
 */
function useSaid(child: React.ReactElement<ChildProps>, title: React.ReactNode): string | undefined {
  const { 'aria-describedby': describedBy, 'aria-label': ariaLabel, accessibilityLabel } = child.props;
  const { hint: message } = useLabelledBy({ id: undefined, describedBy, focus: undefined });
  const own = ownHint(child);
  const said = own ?? joinWords(message, plainText(title) ?? undefined);
  const unread = takesNoPress(child)
    ? (ariaLabel ?? accessibilityLabel) !== undefined
    : own === undefined && describingTextIsHint(child);
  return unread ? joinWords(describingText(child), said) : said;
}

/**
 * The native `Tooltip`: a long press shows the hint, and so does a tap on a
 * child that has none of its own. The bubble takes no touch, so the page under
 * it stays usable; it closes on a second tap on the trigger, on Android's Back
 * and by itself.
 */
export function Tooltip(props: TooltipProps): React.JSX.Element {
  const { title, children, variant = 'default', size, maxWidth } = props;
  const theme = useUiTheme();
  const [anchor, setAnchor] = React.useState<View | null>(null);
  const bubble = useBubble(title);
  const { above, ...corners } = useSide(bubble.open, anchor);
  const said = useSaid(children as React.ReactElement<ChildProps>, title);

  const active = !isEmptyTitle(title);
  const id = resolveTestId(props);
  const part = (name: string): string | undefined => (id === undefined ? undefined : `${id}-${name}`);
  const look = tooltipLook(theme, variant, size);
  const gap = theme.spacing(0.5);
  return (
    <>
      <Trigger
        child={children as React.ReactElement<ChildProps>}
        active={active}
        hint={said}
        testID={part('trigger')}
        coverTestID={part('cover')}
        bubble={bubble}
        node={anchor}
        onNode={setAnchor}
      />
      {bubble.open && (
        <Portal>
          <Popover
            open
            nonModal
            variant="bare"
            anchorEl={anchor}
            {...corners}
            maxWidth={maxWidth ?? TOOLTIP_MAX_WIDTH}
            paperStyle={{ marginTop: above ? -gap : gap }}
          >
            <View testID={part('content')} role="tooltip" style={look.bubble}>
              {renderTextChildren(title, look.text)}
            </View>
          </Popover>
        </Portal>
      )}
    </>
  );
}

// The web's adds no element round its child, so it takes the line the child takes.
(Tooltip as InlineLevel).inlineLevel = byWhatItHolds;
