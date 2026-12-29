import { ACCENT_ALPHA } from './CategorySelect.metrics';
import type { InkTheme } from '../../../tokens/ink-for';
import { type PaintedRole, roleWash, roleWashWord, roleWordOver } from '../../../tokens/role-paint';

/** What the selected trigger, its clear × and the pinned chips read of a theme, on either renderer. */
type AccentTheme = InkTheme & { palette: { primary: PaintedRole } };

/** The tint of the selected trigger and of a pinned chip. */
export const accentWash = ({ palette }: AccentTheme): string => roleWash(palette.primary, ACCENT_ALPHA.soft);

/** The accent as a word or a × on that tint. */
export const accentInk = (theme: AccentTheme): string =>
  roleWordOver(theme, { main: roleWashWord(theme.palette.primary) }, accentWash(theme));
