import { ACCENT_ALPHA } from './CategorySelect.metrics';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { alpha } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { worstRatio } from '../../../tokens/hold-contrast';
import type { InkTheme } from '../../../tokens/ink-for';
import { backOnPage, fillAround, isAsTyped } from '../../../tokens/page-around';
import { edgeOnPaint, groundPainted, inkOnPaint } from '../../../tokens/painted-ground';
import { remember } from '../../../tokens/remember';
import { maybeOver, type PaintedRole, roleBannerWash, roleEdge, roleMark, roleWash, roleWashWord, roleWordOver } from '../../../tokens/role-paint';

/** What the selected trigger, its clear × and the pinned chips read of a theme, on either renderer. */
type AccentTheme = InkTheme & {
  palette: { mode: 'light' | 'dark'; primary: PaintedRole & { light: string; dark: string }; action: { hover: string }; background: { paper: string } };
};

/** The tint of the selected trigger and of a pinned chip. */
export const accentWash = ({ palette }: AccentTheme): string => roleWash(palette.primary, ACCENT_ALPHA.soft);

/** The tint of the tray the pinned chips lie in. */
export const accentTray = ({ palette }: AccentTheme): string => roleBannerWash(palette.primary, ACCENT_ALPHA.pinnedTray);

/** What the clear × of the trigger, or the remove × of a chip, has under the pointer. */
const hovered = ({ palette }: AccentTheme) => maybeOver(palette.action.hover);

/** The accent as a word or a × on a pinned chip, in the field or in the tray. The panel is a paper of its own, whatever is filled around it. */
export const accentInk = (theme: AccentTheme): string =>
  roleWordOver(backOnPage(theme), { main: roleWashWord(theme.palette.primary) }, maybeOver(accentTray(theme)), accentWash(theme), hovered(theme));

/** The line round a pinned chip, on the paper of the panel. */
export const accentChipEdge = (theme: AccentTheme): string => roleEdge(theme, theme.palette.primary, ACCENT_ALPHA.edge);

const isInFill = (theme: AccentTheme): boolean => isAsTyped(theme) && Boolean(fillAround(theme));

/** The same words on the selected trigger, which has no paper of its own: inside a filled `Box` its tint is judged over the fill. */
export const triggerAccentInk = (theme: AccentTheme): string => {
  if (!isInFill(theme)) return accentInk(theme);
  const { mode, primary } = theme.palette;
  return inkOnPaint(theme, {
    ink: roleWashWord(primary),
    paints: [accentWash(theme)],
    typed: mode === 'dark' ? primary.light : primary.dark,
  });
};

const clearWashes = remember<string>(50);

/**
 * What the clear × of the selected trigger has under the pointer. Inside a filled `Box` no ink may read both on the tint and
 * on the tint under `action.hover`, so there the wash gives way and not the ink: it is laid from the side the × reads on.
 */
export const triggerClearWash = (theme: AccentTheme): string => {
  const { hover } = theme.palette.action;
  if (!isInFill(theme)) return hover;
  return clearWashes('', () => {
    const { text } = resolveContrast(theme.contrast);
    const ink = triggerAccentInk(theme);
    const reads = (wash: string): number => worstRatio(ink, groundPainted(theme, [accentWash(theme), wash]), text);
    const washes = [hover, alpha(ABSOLUTE_INK.white, ACCENT_ALPHA.soft), alpha(ABSOLUTE_INK.black, ACCENT_ALPHA.soft)];
    return washes.find((wash) => reads(wash) >= text) ?? washes.reduce((best, wash) => (reads(wash) > reads(best) ? wash : best));
  }, theme);
};

/** `shade` as the edge of the trigger, which has its tint or its paper on the inner side. */
export const triggerEdgeHeld = (theme: AccentTheme, selected: boolean, shade: string, typed: string): string =>
  edgeOnPaint(theme, shade, [selected ? accentWash(theme) : theme.palette.background.paper], typed);

/** The edge of the open, selected or focused trigger. */
export const triggerAccentEdge = (theme: AccentTheme, selected: boolean): string =>
  triggerEdgeHeld(theme, selected, roleMark(theme, theme.palette.primary), theme.palette.primary.main);
