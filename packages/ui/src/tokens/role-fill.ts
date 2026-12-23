import { ABSOLUTE_INK } from './ink.core';
import { resolveContrast, type UiContrastOptions } from './contrast.core';
import { tintOf } from './declared-role';
import { holdContrast, inkOn, paintedOver, pageGrounds, worstRatio, type GroundedTheme, type MovedGrounds } from './hold-contrast';
import { pageAround, type Surfaced } from './page-around';
import { isRole, themeEnds, type SolidTheme } from './palette-role';

/** What a `Box` filled with a role puts behind its content: the fill as painted, and as typed, under the theme it was painted in. */
export interface RoleFill extends MovedGrounds {
  theme: object;
}

type FillTheme = SolidTheme & GroundedTheme & Surfaced & { contrast?: UiContrastOptions; grounds?: readonly string[]; typedOn?: readonly string[]; pageTheme?: Surfaced };

/** `role` as a Box of `theme` paints it over what is behind the Box: another role's fill, a gradient Card's stops, else the page. */
export const roleFill = (theme: FillTheme, role: unknown, around: RoleFill | null): RoleFill | null => {
  if (!isRole(role)) return null;
  const page = pageGrounds(theme);
  const behind = around ?? { grounds: (pageAround(theme) && theme.grounds) ?? page, typedOn: (pageAround(theme) && theme.typedOn) ?? page };
  const over = (fill: string, grounds: readonly string[]): string[] => grounds.flatMap((ground) => paintedOver([fill], [ground]));
  return { theme, grounds: over(role.main, behind.grounds), typedOn: over(tintOf(role), behind.typedOn) };
};

/**
 * The ink on a role's fill: `drawn` while it holds `min` there, or reads no lower than `was` (the
 * colour as typed) on the fill as typed; else the shade of it nearest to `drawn` that holds.
 */
export const inkOnRoleFill = (theme: SolidTheme, fill: MovedGrounds, drawn: string, was: string, min: number): string => {
  const keeps = fill.grounds.every((ground, i) => worstRatio(drawn, [ground], min) >= Math.min(min, worstRatio(was, [fill.typedOn[i] ?? ground], min)));
  // A see-through ink starts from the colour it shows there: it has less than its own end to go to.
  return keeps ? drawn : holdContrast(inkOn(drawn, fill.grounds[0] ?? drawn), fill.grounds, min, { ...ABSOLUTE_INK, ...themeEnds(theme) });
};

/** The two minimums a reader asks for. */
export const askedOn = (theme: { contrast?: UiContrastOptions }): { text: number; nonText: number } => resolveContrast(theme.contrast);
