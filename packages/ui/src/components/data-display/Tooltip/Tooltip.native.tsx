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
import {
  asNoStop,
  isPressable,
  operatesItself,
  placeOnly,
  useUnmarkedOnWeb,
  type PressChildProps,
} from '../../../platform/press-holder.native';
import {
  coveredWhenOff,
  coversPointer,
  heldByForm,
  holdsOwnControl,
  readsWhenOffAs,
  takesNoPress,
  visibleText,
} from '../../../platform/takes-no-press';
import { resolveTestId } from '../../../platform/test-id';
import { takesTooltipHold, takesTooltipPressOff, type TakesTooltipPress, type TooltipHold } from '../../../platform/tooltip-press';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { useAnchorRect } from '../../../platform/use-anchored-panel.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { useFormBusy } from '../../form/FormHold/FormHold';
import { Portal } from '../../utility/Portal/Portal.native';
import { useEscapeKey } from '../../utility/TopLayer/TopLayer.native';
import { Popover } from '../Popover/Popover.native';

/** What the tooltip reads from its child and adds to it. */
interface ChildProps extends PressChildProps, TakesTooltipPress, TooltipHold {
  'aria-describedby'?: string;
  'aria-checked'?: PressableProps['aria-checked'];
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

/** The child as given, plus the long press that opens the bubble; its own two handlers still run. */
function withHold(child: React.ReactElement<ChildProps>, { show, hide }: ReturnType<typeof useBubble>): React.ReactElement<ChildProps> {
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
  });
}

/** A pressable child as the trigger: the long press, the hint and the trigger's test id. */
function withLongPress(
  child: React.ReactElement<ChildProps>,
  bubble: ReturnType<typeof useBubble>,
  hint: string | undefined,
  testID: string | undefined,
): React.ReactElement<ChildProps> {
  return React.cloneElement(withHold(child, bubble), {
    accessibilityHint: hint,
    ...(testID !== undefined && { testID, 'data-testid': testID }),
  });
}

/** The states and the value the child element itself is given, as a `BoxButton` is. */
function givenState(props: ChildProps): PressableProps {
  const { 'aria-checked': checked, 'aria-selected': selected, 'aria-pressed': pressed, 'aria-expanded': expanded, accessibilityValue } = props;
  return defined({
    'aria-checked': checked,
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
 * The name the wrapper of a control that is off is given: the one the control was
 * handed, else on Android the words it shows. Android reads a wrapper with no
 * name and the control inside it as two stops.
 */
function offName(child: React.ReactElement<ChildProps>): string | undefined {
  const { 'aria-label': ariaLabel, accessibilityLabel } = child.props;
  const shown = Platform.OS === 'android' && !holdsOwnControl(child) ? visibleText(child) : undefined;
  return ariaLabel ?? accessibilityLabel ?? shown;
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
  const { loading } = child.props;
  return {
    ...offRole(child),
    // `aria-disabled`, not `disabled`: the wrapper still takes the tap that opens the bubble.
    'aria-disabled': true,
    ...(loading === true && { 'aria-busy': true }),
    'aria-label': offName(child),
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
  if (!takesPress) return active ? withLongPress(child, bubble, hint, testID) : child;
  // A control whose press the wrapper cannot see still takes the touch, so the hold goes to it.
  const held = takesTooltipHold(child) ? withHold(child, bubble) : child;
  if (!noStop) return withBubblePress(held, bubble);
  // A child that is its own stop is told the hint: the wrapper around it is not read.
  const told = React.cloneElement(held, { accessibilityHint: hint });
  return takesTooltipPressOff(child) ? withBubblePress(told, bubble) : told;
}

/**
 * Over a control that is off, so that a press on it reaches the wrapper: on
 * react-native-web a disabled `<button>` lets nothing inside it be pressed, and
 * on a device a text box keeps the touch.
 */
function Cover({ testID }: { testID: string | undefined }): React.JSX.Element {
  // Not collapsable: Android draws no view of its own for one that only lays out, and no touch would land on it.
  return <View testID={testID} collapsable={Platform.OS === 'web' ? undefined : false} style={StyleSheet.absoluteFill} />;
}

/** The child as the rules read it: one its busy form holds is `disabled`, though it was given no such prop. */
function useJudged(child: React.ReactElement<ChildProps>): React.ReactElement<ChildProps> {
  const busy = useFormBusy();
  return busy && heldByForm(child) ? React.cloneElement(child, { disabled: true }) : child;
}

interface TriggerProps {
  child: React.ReactElement<ChildProps>;
  judged: React.ReactElement<ChildProps>;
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
 * The child, inside a view on Android that hides its own stops while the wrapper
 * is read by the words the child shows. The view is there in every state, so
 * the child is never remounted.
 */
function Held({ hides, children }: { hides: boolean; children: React.ReactNode }): React.JSX.Element {
  if (Platform.OS !== 'android') return <>{children}</>;
  // Grows and shrinks as the child asks to: with no flex of its own this view would cut a child's `flex`.
  return (
    <View style={styles.held} importantForAccessibility={hides ? 'no-hide-descendants' : 'auto'}>
      {children}
    </View>
  );
}

/** Whether the child is its own stop, so the wrapper round it is none. */
function isOwnStop(child: React.ReactElement<ChildProps>, off: boolean): boolean {
  // Off, with a control of its own that stays on: a wrapper that is read would swallow that one.
  if (off && Platform.OS !== 'web' && holdsOwnControl(child)) return true;
  // A child that covers itself keeps its keyboard press, so it is the stop, not the wrapper.
  return operatesItself(child) || coversPointer(child);
}

/**
 * Where the wrapper stands for a child: whether it is the press target, whether
 * it is no stop, whether it hides what is inside it and lies over it.
 */
function standing(child: React.ReactElement<ChildProps>, active: boolean) {
  const takesPress = active && !isPressable(child);
  const off = takesPress && takesNoPress(child);
  const noStop = takesPress && isOwnStop(child, off);
  // Hidden only when named by the words it shows: a name it was given need not say them.
  const { 'aria-label': ariaLabel, accessibilityLabel } = child.props;
  const hides = off && !noStop && (ariaLabel ?? accessibilityLabel) === undefined && offName(child) !== undefined;
  // Nothing lies over a control of its own that still works.
  const covered = off && !holdsOwnControl(child) && (Platform.OS === 'web' || coveredWhenOff(child));
  return { takesPress, noStop, hides, covered };
}

/**
 * One `Pressable` around the child in every state, so a title or a `disabled`
 * that changes never remounts it. It is the press target itself only for a child
 * with no press of its own, and a stop only for one that does not operate itself.
 * It is raised while a list is open inside it.
 */
function Trigger({ child, judged, active, hint, testID, coverTestID, bubble, node, onNode }: TriggerProps): React.JSX.Element {
  const { takesPress, noStop, hides, covered } = standing(judged, active);
  // No name of its own: the child's is what is read, then the hint.
  const wrapper: PressableProps & { testID?: string } = takesPress
    ? {
        ...(noStop ? asNoStop() : asOffControl(judged)),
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
      <Held hides={hides}>
        <HolderLayer value={raise}>{shownChild(child, { active, takesPress, noStop }, bubble, hint, testID)}</HolderLayer>
      </Held>
      {covered && <Cover testID={coverTestID} />}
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
  const { 'aria-describedby': describedBy } = child.props;
  const { hint: message } = useLabelledBy({ id: undefined, describedBy, focus: undefined });
  const own = ownHint(child);
  const said = own ?? joinWords(message, plainText(title) ?? undefined);
  const unread = takesNoPress(child)
    ? offName(child) !== undefined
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
  const judged = useJudged(children as React.ReactElement<ChildProps>);
  const said = useSaid(judged, title);

  const active = !isEmptyTitle(title);
  const id = resolveTestId(props);
  const part = (name: string): string | undefined => (id === undefined ? undefined : `${id}-${name}`);
  const look = tooltipLook(theme, variant, size);
  const gap = theme.spacing(0.5);
  return (
    <>
      <Trigger
        child={children as React.ReactElement<ChildProps>}
        judged={judged}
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

const styles = StyleSheet.create({ held: { flexGrow: 1, flexShrink: 1 } });
