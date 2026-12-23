import type { ViewStyle } from 'react-native';

import type { ContextMenuItem, ContextMenuProps } from './ContextMenu.types.native';
import { alpha } from '../../../tokens/color';
import { neutralTones } from '../../../tokens/neutral-tones';
import { drop, BLACK, WHITE } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { inkOf, menuLook, menuPaperStyle, type MenuLook } from '../DropdownMenu/MenuPaper.native';

type Variant = NonNullable<ContextMenuProps['variant']>;

export function contextMenuLook(theme: UiTheme, variant: Variant): MenuLook {
  const base = menuLook(theme);
  const own: MenuLook = {
    ...base,
    // Half the web's: the margins of two rows collapse into one there, and add up here.
    row: { marginHorizontal: theme.spacing(0.5), marginVertical: theme.spacing(0.125) },
    header: { letterSpacing: 0.5 },
  };
  if (variant !== 'dark') return own;
  // Always a dark paper: its inks are white in both modes.
  return {
    ...own,
    text: WHITE,
    secondary: alpha(WHITE, 0.7),
    disabled: alpha(WHITE, 0.5),
    divider: alpha(WHITE, 0.12),
    pressed: alpha(WHITE, 0.08),
  };
}

export function contextMenuPaper(theme: UiTheme, variant: Variant): ViewStyle {
  const paper = menuPaperStyle(theme, variant === 'glass');
  if (variant === 'dark') return { ...paper, backgroundColor: alpha(neutralTones(theme).inverseSurface, 0.95) };
  if (variant === 'default') return paper;
  return {
    ...paper,
    backgroundColor: alpha(theme.palette.background.paper, 0.85),
    borderColor: alpha(theme.palette.divider, 0.1),
    boxShadow: drop(8, 32, alpha(BLACK, 0.12)),
  };
}

/** A row's label and icon. The dark paper has one ink, as on the web. */
export function contextRowInk(theme: UiTheme, look: MenuLook, variant: Variant, item: ContextMenuItem): string {
  if (item.disabled) return look.disabled;
  if (variant === 'dark') return look.text;
  return inkOf(theme, item.dangerous ? 'danger' : item.color);
}
