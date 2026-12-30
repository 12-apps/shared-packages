import { ACCENT_ALPHA } from './CategorySelect.metrics';
import { isTranslucent } from '../../../tokens/hold-contrast';
import { inkFor, type InkTheme } from '../../../tokens/ink-for';
import { backOnPage, fillAround, isAsTyped } from '../../../tokens/page-around';
import { maybeOver, type PaintedRole, roleBannerWash, roleWash, roleWashWord, roleWordOver } from '../../../tokens/role-paint';

/** What the selected trigger, its clear × and the pinned chips read of a theme, on either renderer. */
type AccentTheme = InkTheme & { palette: { primary: PaintedRole; action: { hover: string } } };

/** The tint of the selected trigger and of a pinned chip. */
export const accentWash = ({ palette }: AccentTheme): string => roleWash(palette.primary, ACCENT_ALPHA.soft);

/** The tint of the tray the pinned chips lie in. */
export const accentTray = ({ palette }: AccentTheme): string => roleBannerWash(palette.primary, ACCENT_ALPHA.pinnedTray);

/** What the clear × of the trigger, or the remove × of a chip, has under the pointer. */
const hovered = ({ palette }: AccentTheme) => maybeOver(palette.action.hover);

/** The accent as a word or a × on a pinned chip, in the field or in the tray. The panel is a paper of its own, whatever is filled around it. */
export const accentInk = (theme: AccentTheme): string =>
  roleWordOver(backOnPage(theme), { main: roleWashWord(theme.palette.primary) }, maybeOver(accentTray(theme)), accentWash(theme), hovered(theme));

/** The same on the selected trigger, which has no paper of its own: a see-through tint is judged on the fill of the `Box` around, which shows through it. */
export const triggerAccentInk = (theme: AccentTheme): string => {
  const wash = accentWash(theme);
  const fill = isAsTyped(theme) && isTranslucent(wash) && fillAround(theme);
  return fill ? inkFor(theme, { ink: roleWashWord(theme.palette.primary), on: [fill, wash, hovered(theme)], as: theme.paintedOn?.as }) : accentInk(theme);
};
