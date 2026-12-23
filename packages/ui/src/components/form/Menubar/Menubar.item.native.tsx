import * as React from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type TextStyle, type View, type ViewStyle } from 'react-native';

import {
  BAR_BUTTON_LINE_HEIGHT,
  BAR_BUTTON_MIN_WIDTH,
  BAR_MENU_MIN_WIDTH,
  CHEVRON_SIZE,
  type MENUBAR_SIZES,
} from './Menubar.metrics';
import type { MenubarItem } from './Menubar.types.native';
import { Icon } from '../../../icons/Icon.native';
import { inkedIcon } from '../../../icons/inked-icon.native';
import { webAria } from '../../../platform/aria';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { DropdownMenu } from '../../navigation/DropdownMenu/DropdownMenu.native';
import type { DropdownMenuItem } from '../../navigation/DropdownMenu/DropdownMenu.types.native';

/** What a button of the bar shows and how it is drawn. */
export interface BarButtonProps {
  label: string;
  icon?: React.ReactNode;
  disabled: boolean;
  ink: string;
  /** What the button paints while it is pressed. */
  pressedFill: string;
  metrics: (typeof MENUBAR_SIZES)['md'];
  style?: StyleProp<ViewStyle>;
  testID?: string;
  onFocus?: () => void;
  onBlur?: () => void;
}

interface ActingButtonProps extends BarButtonProps {
  /** Named apart from `onPress`, which `DropdownMenu` sets on its trigger: a menu here is opened by its owner. */
  onActivate: () => void;
  /** Whether its menu is open. Absent on a button with no menu. */
  expanded?: boolean;
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minWidth: BAR_BUTTON_MIN_WIDTH },
  label: { flexShrink: 1, textAlign: 'center' },
});

export const BarButton = React.forwardRef<View, ActingButtonProps>((props, ref) => {
  const { label, icon, disabled, ink, pressedFill, metrics, style, testID, onFocus, onBlur, onActivate, expanded } = props;
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const color = disabled ? theme.palette.action.disabled : ink;
  const { fontSize, minHeight, paddingVertical, paddingHorizontal } = metrics;
  const opensMenu = expanded !== undefined;
  return (
    <Pressable
      ref={ref}
      role="button"
      testID={testID}
      disabled={disabled}
      onPress={onActivate}
      onFocus={(event) => {
        handlers.onFocus(event);
        onFocus?.();
      }}
      onBlur={() => {
        handlers.onBlur();
        onBlur?.();
      }}
      {...(opensMenu && { 'aria-expanded': expanded, ...webAria({ 'aria-haspopup': 'menu' }) })}
      style={({ pressed }) => [
        styles.button,
        {
          gap: theme.spacing(1),
          minHeight,
          borderRadius: theme.radius.md,
          paddingVertical: theme.spacing(paddingVertical),
          paddingHorizontal: theme.spacing(paddingHorizontal),
          backgroundColor: pressed ? pressedFill : 'transparent',
          // Inside its own edge: the bar scrolls, and would cut a ring drawn outside it.
          outlineStyle: 'solid',
          outlineOffset: -2,
          outlineColor: ink,
          outlineWidth: focused ? 2 : 0,
        },
        style,
      ]}
    >
      {inkedIcon(icon, color)}
      <Text
        style={[
          styles.label,
          { color, fontSize, lineHeight: fontSize * BAR_BUTTON_LINE_HEIGHT, fontWeight: theme.typography.weights.medium as TextStyle['fontWeight'] },
        ]}
      >
        {label}
      </Text>
      {opensMenu && <Icon name="KeyboardArrowDown" size={CHEVRON_SIZE} color={color} />}
    </Pressable>
  );
});
BarButton.displayName = 'Menubar.Button';

/** One row of an open menu. Its own children are not drawn, as on the web. */
function menuRow(theme: UiTheme, item: MenubarItem, onPick: (item: MenubarItem) => void): DropdownMenuItem {
  const { id, label, icon, shortcut, disabled, divider } = item;
  const { text } = theme.palette;
  return {
    id,
    label,
    shortcut,
    disabled,
    icon: inkedIcon(icon, disabled ? text.disabled : text.primary),
    type: divider ? 'divider' : 'item',
    onClick: () => onPick(item),
  };
}

/** Runs the item's own `action` first, then tells the bar, as the web does. */
export const pickItem = (item: MenubarItem, onClick: ((item: MenubarItem) => void) | undefined): void => {
  item.action?.();
  onClick?.(item);
};

export interface BarMenuProps extends BarButtonProps {
  items: MenubarItem[];
  onPick: ((item: MenubarItem) => void) | undefined;
  /** The caller's own open state, when it holds it. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** A button and the menu under it: a bar item with children, and `MenubarGroup`. */
export function BarMenu({ items, onPick, open: controlled, onOpenChange, ...button }: BarMenuProps): React.JSX.Element {
  const theme = useUiTheme();
  const [own, setOwn] = React.useState(false);
  // One disabled while its menu is open must not open it again by itself later.
  if (own && button.disabled) setOwn(false);
  const open = controlled ?? own;
  const change = (next: boolean): void => {
    setOwn(next);
    onOpenChange?.(next);
  };
  return (
    <DropdownMenu
      open={open}
      onClose={() => change(false)}
      minWidth={BAR_MENU_MIN_WIDTH}
      items={items.map((item) => menuRow(theme, item, (picked) => pickItem(picked, onPick)))}
      trigger={<BarButton {...button} expanded={open} onActivate={() => change(true)} />}
    />
  );
}
