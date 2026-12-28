import * as React from 'react';
import {
  Pressable,
  View,
  useWindowDimensions,
  type TextStyle,
} from 'react-native';

import type { DropdownMenuItem, DropdownMenuProps } from './DropdownMenu.types.native';
import { useMenuKeys } from './DropdownMenu.keys.native';
import { MENU_EDGE_GAP, MENU_ITEM_FONT_SIZE, MENU_MAX_HEIGHT, MENU_MIN_WIDTH } from './DropdownMenu.metrics';
import { useOpensOnSelected } from './DropdownMenu.scroll.native';
import { inkOf, isLeaf, MenuEntry, menuLook, menuPaperStyle, menuRowSize } from './MenuPaper.native';
import type { AnchorOrigin } from '../../../platform/anchor-placement';
import { Backdrop } from '../../../platform/backdrop.native';
import { claimFocus } from '../../../platform/focused-field.native';
import { HostlessModal } from '../../../platform/hostless-modal.native';
import { oncePerPress } from '../../../platform/once-per-press';
import { OverlayScope } from '../../../platform/overlay-scope.native';
import { ReturnFocus } from '../../../platform/return-focus.native';
import { resolveTestId } from '../../../platform/test-id';
import { FieldScrollView } from '../../../platform/scroll-scope.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useAnchoredPanel, type AnchoredPanel } from '../../../platform/use-anchored-panel.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { InlineLevel } from '../../../platform/inline-level';

/** What a trigger node or an item answers on a DOM-backed renderer. */
interface FocusableNode {
  focus?: () => void;
}

/** Under the trigger, from its left edge; above it when it does not fit below and there is more room above. */
const UNDER: AnchorOrigin = { vertical: 'bottom', horizontal: 'left' };
const FROM_TOP: AnchorOrigin = { vertical: 'top', horizontal: 'left' };
const FLIP = { vertical: true };

function lengthOf(value: number | string | undefined, fallback: number, whole: number): number {
  if (typeof value === 'number') return value <= 1 && value !== 0 ? value * whole : value;
  return fallback;
}

interface MenuState {
  open: boolean;
  panel: AnchoredPanel;
  triggerRef: React.RefObject<View | null>;
  focusFirst: (node: View | null) => void;
  toggle: () => void;
  close: () => void;
  trail: DropdownMenuItem[];
  pick: (item: DropdownMenuItem) => void;
}

/** Open state (ours or the caller's), the panel's place by its trigger, and the submenu trail. */
function useMenuState(props: DropdownMenuProps): MenuState {
  const { open: controlledOpen, onOpen, onClose, closeOnItemClick = true } = props;
  const [internalOpen, setInternalOpen] = React.useState(false);
  const [trail, setTrail] = React.useState<DropdownMenuItem[]>([]);
  const triggerRef = React.useRef<View | null>(null);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : internalOpen;

  // A trigger that does not take a ref cannot be measured: the menu opens at the window's corner rather than never.
  // One that goes away while the menu is open leaves the menu where it is.
  const panel = useAnchoredPanel({
    open,
    anchor: triggerRef,
    anchorOrigin: UNDER,
    transformOrigin: FROM_TOP,
    edgeGap: MENU_EDGE_GAP,
    flip: FLIP,
    eager: true,
    aboveKeyboard: true,
  });
  // Focus moves into the menu the moment its first enabled item mounts, as the web's does; an effect would
  // leave a tick in which Escape still lands on the trigger, outside the `Modal`.
  const focusFirst = React.useCallback((node: View | null): void => {
    (node as FocusableNode | null)?.focus?.();
  }, []);

  const close = (): void => {
    if (!controlled) setInternalOpen(false);
    setTrail([]);
    onClose?.();
  };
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
  return { open, panel, triggerRef, focusFirst, toggle, close, trail, pick };
}

const BACK_ID = '__back';

/** The items the open level shows: the root's, or a submenu's under a row that goes back. */
function levelOf(items: DropdownMenuItem[], trail: DropdownMenuItem[]): DropdownMenuItem[] {
  const parent = trail[trail.length - 1];
  if (parent === undefined) return items;
  return [{ id: BACK_ID, label: `\u2039 ${parent.label}` }, ...(parent.children ?? [])];
}

/** The item the focus goes to: the selected one, as in MUI's menu, or the first that can be pressed. */
function firstFocus(items: DropdownMenuItem[]): string | undefined {
  const pressable = items.filter((item) => isLeaf(item) && !item.disabled);
  return (pressable.find((item) => item.selected) ?? pressable[0])?.id;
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
  const { open, panel, triggerRef, focusFirst, toggle, close, trail, pick } = useMenuState(props);
  const testID = resolveTestId(props, 'dropdown-menu');
  const rowSize = menuRowSize(size);
  const look = menuLook(theme);
  const wrapped = wrapTrigger(trigger, toggle, triggerRef, { color: theme.palette.text.primary, fontSize: MENU_ITEM_FONT_SIZE[rowSize] });
  const level = levelOf(items, trail);
  const firstId = firstFocus(level);
  const { scroll, onRow, onView, onContent } = useOpensOnSelected(open);
  const { itemRef, panelKeys } = useMenuKeys(level, firstId, focusFirst);
  // The helper lays the paper out over the whole window and moves it after: the gap to both edges is kept here,
  // and the paper ends above the keyboard, so a field in the menu is brought into what is left of it.
  const maxW = win.width - 2 * MENU_EDGE_GAP;
  const maxH = Math.min(lengthOf(maxHeight, MENU_MAX_HEIGHT, win.height), win.height - panel.covered - 2 * MENU_EDGE_GAP);

  return (
    <>
      {wrapped}
      <HostlessModal visible={open && panel.measured} transparent animationType="none" onRequestClose={close}>
        {/* An item that opened an overlay leaves the focus there; that overlay gives it back to this trigger. */}
        <ReturnFocus to={triggerRef} />
        <OverlayScope>
          <Backdrop testID={`${testID}-backdrop`} onPress={close} />
          <View
            role="menu"
            testID={testID}
            onLayout={panel.onLayout}
            onFocus={claimFocus}
            {...panelKeys}
            style={[
              menuPaperStyle(theme, variant === 'minimal' || variant === 'glass'),
              panel.style,
              { minWidth: Math.min(lengthOf(minWidth, MENU_MIN_WIDTH, win.width), maxW), maxWidth: maxW, maxHeight: maxH },
            ]}
          >
            <FieldScrollView ref={scroll} onLayout={onView} onContentSizeChange={onContent}>
              {level.map((item) => (
                <MenuEntry
                  key={item.id}
                  item={item}
                  size={rowSize}
                  showIconSpace={showIconSpace}
                  theme={theme}
                  look={look}
                  ink={inkOf(theme, item.color)}
                  onPick={() => pick(item)}
                  itemRef={itemRef(item.id)}
                  // Only the first list: a submenu opens at its top.
                  onLayout={item.selected && trail.length === 0 ? onRow : undefined}
                />
              ))}
            </FieldScrollView>
          </View>
        </OverlayScope>
      </HostlessModal>
    </>
  );
}

DropdownMenu.displayName = 'DropdownMenu';
(DropdownMenu as InlineLevel).inlineLevel = ({ trigger }) => !trigger || (React.isValidElement(trigger) && { holds: trigger });
