import * as React from 'react';
import {
  Platform,
  Pressable,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type PressableProps,
} from 'react-native';

import { closeDelay, tooltipLook } from './Tooltip.look.native';
import { TOOLTIP_MAX_WIDTH } from './Tooltip.metrics';
import type { TooltipProps } from './Tooltip.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { useAnchorRect } from '../../../platform/use-anchored-panel.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Portal } from '../../utility/Portal/Portal.native';
import { useEscapeKey } from '../../utility/TopLayer/TopLayer.native';
import { Popover } from '../Popover/Popover.native';

type Press = (event: GestureResponderEvent) => void;

/** What the tooltip reads from its child and adds to it. */
interface ChildProps {
  disabled?: boolean;
  onClick?: unknown;
  onPress?: unknown;
  onPressIn?: Press;
  onLongPress?: Press;
  accessibilityHint?: string;
  testID?: string;
  'data-testid'?: string;
}

/** One bubble at a time: the open one's way to close, so the next can use it. */
const openTooltip: { close: (() => void) | null } = { close: null };

/** Open or closed, and every way it closes by itself. */
function useBubble(title: React.ReactNode): { open: boolean; show: () => void; hide: () => void; toggle: () => void } {
  const [open, setOpen] = React.useState(false);
  const show = React.useCallback(() => setOpen(true), []);
  const hide = React.useCallback(() => setOpen(false), []);
  const toggle = React.useCallback(() => setOpen((now) => !now), []);
  const delay = closeDelay(title);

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
const isPressable = ({ disabled, onClick, onPress, onLongPress }: ChildProps): boolean =>
  disabled !== true && [onClick, onPress, onLongPress].some((handler) => handler !== undefined);

interface TriggerProps {
  child: React.ReactElement<ChildProps>;
  hint: string | undefined;
  testID: string | undefined;
  bubble: ReturnType<typeof useBubble>;
  onNode: (node: View | null) => void;
}

function Trigger({ child, hint, testID, bubble, onNode }: TriggerProps): React.JSX.Element {
  const { show, hide, toggle } = bubble;
  if (!isPressable(child.props)) {
    // Its own press target. No name of its own: the child's is what is read, then the hint.
    const press: PressableProps = { onPress: toggle, onLongPress: show, accessibilityHint: hint };
    return (
      <Pressable ref={onNode} testID={testID} {...press}>
        {child}
      </Pressable>
    );
  }
  const own = child.props;
  return (
    <View ref={onNode} collapsable={false}>
      {React.cloneElement(child, {
        onPressIn: (event: GestureResponderEvent) => {
          hide();
          own.onPressIn?.(event);
        },
        onLongPress: (event: GestureResponderEvent) => {
          show();
          own.onLongPress?.(event);
        },
        accessibilityHint: own.accessibilityHint ?? hint,
        ...(testID !== undefined && { testID, 'data-testid': testID }),
      })}
    </View>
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

  if (title === null || title === undefined || title === false || title === '') return children;

  const id = resolveTestId(props);
  const part = (name: string): string | undefined => (id === undefined ? undefined : `${id}-${name}`);
  const look = tooltipLook(theme, variant, size);
  const gap = theme.spacing(0.5);
  return (
    <>
      <Trigger
        child={children as React.ReactElement<ChildProps>}
        hint={plainText(title) ?? undefined}
        testID={part('trigger')}
        bubble={bubble}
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
