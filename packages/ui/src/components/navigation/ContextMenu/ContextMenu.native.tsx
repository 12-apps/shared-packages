import * as React from 'react';
import { Modal, Platform, ScrollView, StyleSheet, View, useWindowDimensions, type FocusEvent } from 'react-native';

import { contextMenuLook, contextMenuPaper, contextRowInk } from './ContextMenu.look.native';
import { CONTEXT_MENU_MIN_WIDTH, POINT_OFFSET } from './ContextMenu.metrics';
import { claimForMenu, ContextTrigger, useRest } from './ContextMenu.trigger.native';
import type { ContextMenuItem, ContextMenuOpenEvent, ContextMenuProps } from './ContextMenu.types.native';
import { inkedIcon } from '../../../icons/inked-icon.native';
import type { AnchorOrigin } from '../../../platform/anchor-placement';
import { claimFocus } from '../../../platform/focused-field.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { useAnchoredPanel, type AnchoredPanel } from '../../../platform/use-anchored-panel.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { MENU_EDGE_GAP } from '../DropdownMenu/DropdownMenu.metrics';
import { isLeaf, MenuEntry, menuRowSize } from '../DropdownMenu/MenuPaper.native';

/** What takes the keyboard's focus on a DOM-backed renderer. */
interface FocusableNode {
  focus?: () => void;
  isConnected?: boolean;
  nodeName?: string;
}

/** Whether a node can have the focus back: it is still there, and is not the page, which holds it for nobody. */
const takesFocusBack = (node: FocusableNode | null | undefined): boolean =>
  node?.isConnected === true && node.nodeName !== 'BODY';

const CORNER: AnchorOrigin = { vertical: 'top', horizontal: 'left' };

/** A point is an anchor with no size. */
const pointAt = (at: ContextMenuOpenEvent | null) => ({
  measureInWindow: (done: (x: number, y: number, width: number, height: number) => void) =>
    done((at?.x ?? 0) + POINT_OFFSET.x, (at?.y ?? 0) + POINT_OFFSET.y, 0, 0),
});

/**
 * A press outside the menu. Not a `Pressable`'s: its `tabindex`, even at -1, is
 * where react-native-web's focus trap puts Tab. In a browser it is the click,
 * and not the platform's `Backdrop`: the responder that one waits for can still
 * be the finger that opened the menu, when its lift never came.
 */
const pressOutside = (close: () => void): object =>
  Platform.OS === 'web'
    ? {
        onClick: (event: { stopPropagation: () => void }) => {
          event.stopPropagation();
          close();
        },
      }
    : { onStartShouldSetResponder: () => true, onResponderRelease: close };

/**
 * Hands the focus back to what had it when the menu took it (a field inside the
 * trigger, say), or to the trigger. Returns the open menu's `onFocus`.
 */
function useFocusReturn(open: boolean, trigger: React.RefObject<View | null>) {
  /** `undefined` until the open menu's first focus says whom it was taken from. */
  const from = React.useRef<FocusableNode | null | undefined>(undefined);
  const wasOpen = React.useRef(false);
  React.useEffect(() => {
    const closing = wasOpen.current && !open;
    wasOpen.current = open;
    if (!closing) return undefined;
    const target = takesFocusBack(from.current) ? from.current : (trigger.current as FocusableNode | null);
    from.current = undefined;
    // After the `Modal`'s own restore, which runs a tick behind its unmount.
    const timer = setTimeout(() => target?.focus?.(), 0);
    return () => clearTimeout(timer);
  }, [open, trigger]);
  return (event: FocusEvent): void => {
    claimFocus(event);
    if (from.current !== undefined) return;
    from.current = (event.nativeEvent as { relatedTarget?: FocusableNode | null }).relatedTarget ?? null;
  };
}

interface PaperProps extends Pick<ContextMenuProps, 'items' | 'variant' | 'size'> {
  panel: AnchoredPanel;
  testID: string | undefined;
  onFocus: (event: FocusEvent) => void;
  onPick: (item: ContextMenuItem) => void;
  onClose: () => void;
}

const Paper = React.forwardRef<View, PaperProps>(({ items, variant = 'default', size, panel, testID, onFocus, onPick, onClose }, ref) => {
  const theme = useUiTheme();
  const win = useWindowDimensions();
  const look = contextMenuLook(theme, variant);
  // Focus moves in as the first enabled row mounts, as `DropdownMenu`'s does.
  const focusFirst = React.useCallback((node: View | null): void => {
    (node as FocusableNode | null)?.focus?.();
  }, []);
  /** The `Modal` hears Escape only a moment after it is drawn; a row has the focus before that. */
  const closeByEscape = {
    onKeyUp: (event: { nativeEvent: { key?: string }; stopPropagation: () => void }) => {
      if (event.nativeEvent.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    },
  };
  const firstId = items.find((item) => isLeaf(item) && !item.disabled)?.id;
  return (
    <View
      ref={ref}
      role="menu"
      testID={testID}
      onLayout={panel.onLayout}
      onFocus={onFocus}
      // VoiceOver has no Back, and the backdrop is hidden from it.
      onAccessibilityEscape={onClose}
      {...closeByEscape}
      style={[
        contextMenuPaper(theme, variant),
        panel.style,
        {
          minWidth: CONTEXT_MENU_MIN_WIDTH,
          maxWidth: win.width - 2 * MENU_EDGE_GAP,
          maxHeight: win.height - 2 * MENU_EDGE_GAP,
        },
      ]}
    >
      <ScrollView>
        {items.map((item) => {
          const ink = contextRowInk(theme, look, variant, item);
          return (
            <MenuEntry
              key={item.id}
              item={{ ...item, icon: inkedIcon(item.icon, ink) }}
              size={menuRowSize(size)}
              theme={theme}
              look={look}
              ink={ink}
              onPick={() => onPick(item)}
              itemRef={item.id === firstId ? focusFirst : undefined}
            />
          );
        })}
      </ScrollView>
    </View>
  );
});
Paper.displayName = 'ContextMenu.Paper';

/**
 * The native `ContextMenu`: a long press on the trigger opens it at the finger,
 * a right click at the mouse in a browser. It is drawn in a transparent `Modal`
 * and never past the window's edge. Outside presses, Escape and the Android
 * Back button close it.
 */
export const ContextMenu = React.forwardRef<View, ContextMenuProps>((props, ref) => {
  const { variant, items, children, disabled = false, onOpen, onClose, size, openLabel, triggerStyle } = props;
  const theme = useUiTheme();
  const [at, setAt] = React.useState<ContextMenuOpenEvent | null>(null);
  const trigger = React.useRef<View | null>(null);
  const rest = useRest();
  const open = at !== null;
  const panel = useAnchoredPanel({
    open,
    anchor: pointAt(at),
    anchorOrigin: CORNER,
    transformOrigin: CORNER,
    edgeGap: MENU_EDGE_GAP,
    eager: true,
  });
  const onFocus = useFocusReturn(open, trigger);
  const testID = resolveTestId(props, 'context-menu');

  const show = (point: ContextMenuOpenEvent): void => {
    setAt(point);
    onOpen?.(point);
  };
  const close = (): void => {
    setAt(null);
    onClose?.();
  };
  const pick = (item: ContextMenuItem): void => {
    item.onClick?.();
    close();
  };
  /** A right click outside the open menu closes it, and the browser's own menu stays away. */
  const closeByRightClick = {
    onContextMenu: (event: { nativeEvent: object; preventDefault: () => void }) => {
      event.preventDefault();
      // A browser says its own long press here, under the finger that has just opened the menu.
      if (!rest.opened) close();
    },
    // A new press is another finger's or a mouse's, though the first one's lift may never have come.
    onPointerDown: () => {
      rest.opened = false;
    },
  };

  return (
    <>
      <ContextTrigger
        open={open}
        onOpen={show}
        onClose={close}
        trigger={trigger}
        rest={rest}
        disabled={disabled}
        openLabel={openLabel}
        triggerStyle={triggerStyle}
        textStyle={{ color: theme.palette.text.primary, fontSize: theme.typography.sizes.md.fontSize }}
      >
        {children}
      </ContextTrigger>
      <Modal visible={open && panel.measured} transparent animationType="none" onRequestClose={close}>
        <View style={StyleSheet.absoluteFill} onTouchStart={claimForMenu} {...{ onContextMenu: claimForMenu }}>
          <View
            aria-hidden
            testID={`${testID}-backdrop`}
            style={StyleSheet.absoluteFill}
            {...pressOutside(close)}
            {...closeByRightClick}
          />
          <Paper ref={ref} items={items} variant={variant} size={size} panel={panel} testID={testID} onFocus={onFocus} onPick={pick} onClose={close} />
        </View>
      </Modal>
    </>
  );
});
ContextMenu.displayName = 'ContextMenu';
(ContextMenu as InlineLevel).inlineLevel = ({ children }) =>
  React.isValidElement(children) && children.type !== React.Fragment && { holds: children };
