import * as React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import type { DropdownMenuItem, DropdownMenuProps } from './DropdownMenu.types.native';
import {
  MENU_EDGE_GAP,
  MENU_ITEM_FONT_SIZE,
  MENU_ITEM_MIN_HEIGHT,
  MENU_MAX_HEIGHT,
  MENU_MIN_WIDTH,
} from './DropdownMenu.metrics';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import type { InlineLevel } from '../../../platform/inline-level';

interface Anchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What a trigger node answers: measure and, on a DOM-backed renderer, focus. */
interface TriggerNode {
  measureInWindow?: (cb: (x: number, y: number, width: number, height: number) => void) => void;
  focus?: () => void;
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFillObject },
  row: { flexDirection: 'row', alignItems: 'center' },
});

const INK = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;

function inkOf(theme: UiTheme, color: DropdownMenuItem['color']): string {
  return color !== undefined && INK.includes(color) ? theme.palette[color].main : theme.palette.text.primary;
}

function lengthOf(value: number | string | undefined, fallback: number, whole: number): number {
  if (typeof value === 'number') return value <= 1 && value !== 0 ? value * whole : value;
  return fallback;
}

/** Where the paper sits: under the trigger, flipped above it when the window has no room below. */
function placement(
  anchor: Anchor,
  paper: { width: number; height: number },
  win: { width: number; height: number },
): ViewStyle {
  const below = anchor.y + anchor.height;
  const room = win.height - below - MENU_EDGE_GAP;
  const flip = paper.height > room && anchor.y > room;
  const left = Math.max(
    MENU_EDGE_GAP,
    Math.min(anchor.x, win.width - paper.width - MENU_EDGE_GAP),
  );
  return flip
    ? { position: 'absolute', left, bottom: win.height - anchor.y }
    : { position: 'absolute', left, top: below };
}

interface EntryProps {
  item: DropdownMenuItem;
  size: 'sm' | 'md' | 'lg';
  showIconSpace: boolean;
  theme: UiTheme;
  onPick: (item: DropdownMenuItem) => void;
  itemRef?: ((node: View | null) => void) | undefined;
}

/** A row that is pressed, as opposed to a divider, a header or a custom node. */
function isLeaf(item: DropdownMenuItem): boolean {
  return item.type !== 'divider' && item.type !== 'header' && !item.component;
}

function ItemRow({
  item,
  size,
  showIconSpace,
  theme,
  onPick,
  itemRef,
}: EntryProps): React.JSX.Element {
  const ink = inkOf(theme, item.color);
  const label: TextStyle = {
    flexGrow: 1,
    flexShrink: 1,
    color: item.disabled ? theme.palette.text.disabled : ink,
    fontSize: MENU_ITEM_FONT_SIZE[size],
  };
  const hasChildren = (item.children?.length ?? 0) > 0;
  return (
    <Pressable
      ref={itemRef}
      role="menuitem"
      aria-label={item.label}
      aria-disabled={item.disabled ? true : undefined}
      disabled={item.disabled}
      testID={item.dataTestId}
      onPress={() => onPick(item)}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: MENU_ITEM_MIN_HEIGHT[size],
          paddingHorizontal: theme.spacing(2),
          paddingLeft: showIconSpace && !item.icon ? theme.spacing(5) : theme.spacing(2),
          marginHorizontal: theme.spacing(1),
          marginVertical: theme.spacing(0.5),
          borderRadius: theme.spacing(0.5),
          backgroundColor: pressed && !item.disabled ? theme.palette.action.hover : undefined,
        },
      ]}
    >
      {item.icon ? (
        <View style={{ marginRight: theme.spacing(1.5) }}>{renderTextChildren(item.icon, { color: ink })}</View>
      ) : null}
      <Text style={label}>{item.label}</Text>
      {item.shortcut ? (
        <Text style={{ color: theme.palette.text.secondary, fontSize: 12, paddingLeft: theme.spacing(2) }}>
          {item.shortcut}
        </Text>
      ) : null}
      {hasChildren && item.showChevron !== false ? (
        <Text style={{ color: theme.palette.text.secondary, marginLeft: theme.spacing(1) }}>{'›'}</Text>
      ) : null}
    </Pressable>
  );
}

function Entry(props: EntryProps): React.JSX.Element {
  const { item, theme } = props;
  if (item.type === 'divider') {
    return <View role="separator" style={{ height: 1, marginVertical: theme.spacing(0.5), backgroundColor: theme.palette.divider }} />;
  }
  if (item.type === 'header') {
    return (
      <Text
        role="heading"
        style={{
          paddingHorizontal: theme.spacing(2),
          paddingVertical: theme.spacing(1),
          fontSize: 12,
          fontWeight: '600',
          textTransform: 'uppercase',
          color: theme.palette.text.secondary,
        }}
      >
        {item.label}
      </Text>
    );
  }
  if (item.component) {
    return (
      <View style={{ paddingHorizontal: theme.spacing(2), paddingVertical: theme.spacing(1) }}>
        {renderTextChildren(item.component, { color: theme.palette.text.primary })}
      </View>
    );
  }
  return <ItemRow {...props} />;
}

function paperStyle(theme: UiTheme, variant: DropdownMenuProps['variant']): ViewStyle {
  return {
    backgroundColor: theme.palette.background.paper,
    borderRadius: theme.spacing(1),
    borderWidth: variant === 'minimal' || variant === 'glass' ? 1 : 0,
    borderColor: theme.palette.divider,
    overflow: 'hidden',
    zIndex: theme.zIndex.modal,
    boxShadow: [{ offsetX: 0, offsetY: 4, blurRadius: 16, spreadDistance: 0, color: 'rgba(0,0,0,0.2)' }],
  };
}

interface MenuState {
  open: boolean;
  anchor: Anchor | null;
  triggerRef: React.RefObject<View | null>;
  focusFirst: (node: View | null) => void;
  toggle: () => void;
  close: () => void;
  trail: DropdownMenuItem[];
  pick: (item: DropdownMenuItem) => void;
}

/** Open state (ours or the caller's), the trigger's measured anchor, and the submenu trail. */
function useMenuState(props: DropdownMenuProps): MenuState {
  const { open: controlledOpen, onOpen, onClose, closeOnItemClick = true } = props;
  const [internalOpen, setInternalOpen] = React.useState(false);
  const [anchor, setAnchor] = React.useState<Anchor | null>(null);
  const [trail, setTrail] = React.useState<DropdownMenuItem[]>([]);
  const triggerRef = React.useRef<View | null>(null);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : internalOpen;

  React.useEffect(() => {
    if (!open) return;
    const node = triggerRef.current as TriggerNode | null;
    // A trigger that does not take a ref cannot be measured: the menu opens at the window's corner rather than never.
    if (node?.measureInWindow === undefined) return setAnchor({ x: 0, y: 0, width: 0, height: 0 });
    node.measureInWindow((x, y, width, height) => setAnchor({ x, y, width, height }));
  }, [open]);
  // Focus moves into the menu the moment its first enabled item mounts, as the web's does; an effect would
  // leave a tick in which Escape still lands on the trigger, outside the `Modal`.
  const focusFirst = React.useCallback((node: View | null): void => {
    (node as TriggerNode | null)?.focus?.();
  }, []);

  const close = (): void => {
    if (!controlled) setInternalOpen(false);
    setTrail([]);
    onClose?.();
  };
  // Focus returns to the trigger once the menu is gone (the `Modal` has handed its own back by then): a
  // DOM-backed renderer takes `focus`; a device's screen reader keeps its own cursor.
  const wasOpen = React.useRef(false);
  React.useEffect(() => {
    const returning = wasOpen.current && !open;
    wasOpen.current = open;
    if (!returning) return undefined;
    // After the `Modal`'s own restore, which runs a tick behind its unmount.
    const timer = setTimeout(() => (triggerRef.current as TriggerNode | null)?.focus?.(), 0);
    return () => clearTimeout(timer);
  }, [open]);
  const toggle = (): void => {
    if (controlled) return;
    if (open) return close();
    setInternalOpen(true);
    onOpen?.();
  };
  const pick = (item: DropdownMenuItem): void => {
    if (item.id === BACK_ID) return setTrail((now) => now.slice(0, -1));
    // The web runs every item's `onClick`, a parent's too, before anything opens.
    item.onClick?.();
    if ((item.children?.length ?? 0) > 0) return setTrail((now) => [...now, item]);
    if (closeOnItemClick) close();
  };
  return { open, anchor, triggerRef, focusFirst, toggle, close, trail, pick };
}

const BACK_ID = '__back';

/** The items the open level shows: the root's, or a submenu's under a row that goes back. */
function levelOf(items: DropdownMenuItem[], trail: DropdownMenuItem[]): DropdownMenuItem[] {
  const parent = trail[trail.length - 1];
  if (parent === undefined) return items;
  return [{ id: BACK_ID, label: `\u2039 ${parent.label}` }, ...(parent.children ?? [])];
}

/**
 * The trigger answers one press with `onClick`, `onPress` or both (the house
 * `Button` calls both, in one turn): whichever handlers it reads are given the
 * same `toggle`, which runs once per turn, so no press opens and closes at once.
 */
function oncePerPress(toggle: () => void): () => void {
  let pressing = false;
  return () => {
    if (pressing) return;
    pressing = true;
    queueMicrotask(() => {
      pressing = false;
    });
    toggle();
  };
}

function wrapTrigger(
  trigger: React.ReactNode,
  toggle: () => void,
  ref: React.RefObject<View | null>,
  label: TextStyle,
): React.ReactNode {
  if (trigger === undefined || trigger === null) return null;
  const press = oncePerPress(toggle);
  if (React.isValidElement<{ onClick?: () => void; onPress?: () => void; ref?: React.Ref<View> }>(trigger)) {
    return React.cloneElement(trigger, { onClick: press, onPress: press, ref });
  }
  return (
    // A string or number is text: a device refuses one outside a `Text`.
    <Pressable ref={ref} role="button" onPress={press}>
      {renderTextChildren(trigger, label)}
    </Pressable>
  );
}

/**
 * The native `DropdownMenu`: the trigger stays where it is; its menu opens in a
 * transparent `Modal` as an anchored paper of `menuitem`s. Escape and the Android Back
 * button reach `onRequestClose`; closing hands focus back to the trigger.
 */
export function DropdownMenu(props: DropdownMenuProps): React.JSX.Element {
  const { variant = 'default', items, trigger, size = 'md', maxHeight, minWidth, showIconSpace = false } = props;
  const theme = useUiTheme();
  const win = useWindowDimensions();
  const [paper, setPaper] = React.useState({ width: 0, height: 0 });
  const { open, anchor, triggerRef, focusFirst, toggle, close, trail, pick } = useMenuState(props);
  const testID = resolveTestId(props, 'dropdown-menu');
  const rowSize = size === 'sm' || size === 'lg' ? size : 'md';
  const wrapped = wrapTrigger(trigger, toggle, triggerRef, { color: theme.palette.text.primary, fontSize: MENU_ITEM_FONT_SIZE[rowSize] });
  const firstId = levelOf(items, trail).find((it) => isLeaf(it) && !it.disabled)?.id;
  const placed = anchor === null ? null : placement(anchor, paper, win);
  const maxH = Math.min(lengthOf(maxHeight, MENU_MAX_HEIGHT, win.height), win.height - 2 * MENU_EDGE_GAP);
  const onPaperLayout = (event: LayoutChangeEvent): void => {
    const { width, height } = event.nativeEvent.layout;
    setPaper((now) => (now.width === width && now.height === height ? now : { width, height }));
  };

  return (
    <>
      {wrapped}
      <Modal visible={open && placed !== null} transparent animationType="none" onRequestClose={close}>
        <Pressable aria-hidden tabIndex={-1} testID={`${testID}-backdrop`} onPress={close} style={styles.fill} />
        <View
          role="menu"
          testID={testID}
          onLayout={onPaperLayout}
          style={[
            paperStyle(theme, variant),
            placed,
            { minWidth: lengthOf(minWidth, MENU_MIN_WIDTH, win.width), maxHeight: maxH },
          ]}
        >
          <ScrollView>
            {levelOf(items, trail).map((item) => (
              <Entry
                key={item.id}
                item={item}
                size={rowSize}
                showIconSpace={showIconSpace}
                theme={theme}
                onPick={pick}
                itemRef={item.id === firstId ? focusFirst : undefined}
              />
            ))}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

DropdownMenu.displayName = 'DropdownMenu';
(DropdownMenu as InlineLevel).inlineLevel = ({ trigger }) => !trigger || (React.isValidElement(trigger) && { holds: trigger });
