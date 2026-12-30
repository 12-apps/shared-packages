import { ACCENT_ALPHA } from './CategorySelect.metrics';
import type { InkTheme } from '../../../tokens/ink-for';
import { alpha } from '../../../tokens/color';
import { type PaintedRole, roleBannerWash, roleWash, roleWashWord, roleWordOver } from '../../../tokens/role-paint';

/** What the selected trigger, its clear × and the pinned chips read of a theme, on either renderer. */
type AccentTheme = InkTheme & { palette: { primary: PaintedRole; action: { hover: string } } };

/** The tint of the selected trigger and of a pinned chip. */
export const accentWash = ({ palette }: AccentTheme): string => roleWash(palette.primary, ACCENT_ALPHA.soft);

/** A layer that is there or not. */
const orNone = (layer: string): string[] => [alpha(layer, 0), layer];

/** The tint of the tray the pinned chips lie in. */
export const accentTray = ({ palette }: AccentTheme): string => roleBannerWash(palette.primary, ACCENT_ALPHA.pinnedTray);

/** The accent as a word or a × on that tint: in the field or in the tray, the × under the pointer too. */
export const accentInk = (theme: AccentTheme): string =>
  roleWordOver(theme, { main: roleWashWord(theme.palette.primary) }, orNone(accentTray(theme)), accentWash(theme), orNone(theme.palette.action.hover));
