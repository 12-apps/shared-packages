import { BAR, CONTAINER, DIAL, PILL, REQUIREMENT, STEPS } from './PasswordStrength.metrics';
import { glassOf } from '../../../tokens/glass';
import type { InkTheme } from '../../../tokens/ink-for';
import { backOnPage, isAsTyped } from '../../../tokens/page-around';
import { iconOnPaint, inkOnPaint, markOnPaint, type Paints } from '../../../tokens/painted-ground';
import { maybeOver, type PaintedRole, roleBannerWash, roleEdge, roleHalo, roleTyped, roleWashWord, roleWord, roleWordOver } from '../../../tokens/role-paint';

/** What the meter reads of a theme, on either renderer. */
type StrengthTheme = InkTheme & {
  palette: { success: PaintedRole; text: { secondary: string }; divider: string; action: { disabled: string }; background: { paper: string } };
};

/** The two ends of the paper behind the whole meter, and the line round it. */
export const containerPaint = ({ palette: { background, divider } }: StrengthTheme) => ({
  stops: [
    { color: background.paper, share: CONTAINER.gradientFromAlpha },
    { color: background.paper, share: CONTAINER.gradientToAlpha },
  ] as const,
  line: glassOf({ color: divider, share: CONTAINER.borderAlpha }),
});

/** The meter's own paper as a paint, which lets a fill around it through. */
export const meterPaints = (theme: StrengthTheme): Paints => [containerPaint(theme).stops.map(glassOf)];

/** A word on the meter's own paper, held at the number of a text whatever fill comes through. On the page it is returned as it is. */
const wordOnPaper = (theme: StrengthTheme, ink: string, typed?: string): string =>
  isAsTyped(theme) ? inkOnPaint(theme, { ink, paints: meterPaints(theme), typed, as: 'text' }) : ink;

/** The ink of a heading: the theme's quiet word. */
export const headingInk = (theme: StrengthTheme): string => wordOnPaper(theme, theme.palette.text.secondary);

/** The ink of a tip: a role's word. */
export const tipInk = (theme: StrengthTheme & { palette: { warning: PaintedRole } }): string =>
  wordOnPaper(theme, roleWord(theme.palette.warning), theme.palette.warning.main);

/** The part of a meter still empty. */
const track = ({ palette }: StrengthTheme, share: number): string => glassOf({ color: palette.action.disabled, share });

/** The bar: flat, since its far end is what tells the score, and a fade would hide it. */
export const barPaint = (theme: StrengthTheme, tone: PaintedRole) => ({
  track: track(theme, BAR.trackAlpha),
  fill: markOnPaint(theme, tone, [...meterPaints(theme), track(theme, BAR.trackAlpha)]),
  glow: roleHalo(tone, BAR.shadowAlpha),
});

export const dialPaint = (theme: StrengthTheme, strength: number) => ({
  track: track(theme, DIAL.trackAlpha),
  fill: markOnPaint(theme, theme.palette.success, [...meterPaints(theme), track(theme, DIAL.trackAlpha)]),
  glow: roleHalo(theme.palette.success, strength / DIAL.shadowStrengthDivisor),
});

export const stepPaint = (theme: StrengthTheme, tone: PaintedRole) => ({
  track: track(theme, STEPS.idleAlpha),
  fill: markOnPaint(theme, tone, [...meterPaints(theme), track(theme, STEPS.idleAlpha)]),
  glow: roleHalo(tone, STEPS.shadowAlpha),
});

/** The pill that names the band: the tint breathes, and the word on it does not. It lies on the meter's own paper, which lets a fill around it through. */
export const pillPaint = (theme: StrengthTheme, tone: PaintedRole) => {
  const wash = roleBannerWash(tone, PILL.backgroundAlpha);
  const line = roleEdge(theme, tone, PILL.borderAlpha);
  const word = roleWordOver(backOnPage(theme), { main: roleWashWord(tone) }, wash);
  const icon = theme.palette.text.secondary;
  if (!isAsTyped(theme)) return { wash, line, word, icon };
  // The line has the bare paper on one side, and so has the word while the tint breathes.
  const paints = [...meterPaints(theme), maybeOver(wash)];
  return {
    wash,
    line: inkOnPaint(theme, { ink: line, paints, typed: roleTyped(tone, PILL.borderAlpha), as: 'nonText' }),
    word: inkOnPaint(theme, { ink: word, paints, typed: tone.main, as: 'text' }),
    icon: iconOnPaint(theme, icon, paints),
  };
};

/** The ground of a line of the checklist. */
export const requirementGround = (theme: StrengthTheme, met: boolean): string =>
  met ? roleBannerWash(theme.palette.success, REQUIREMENT.metAlpha) : track(theme, REQUIREMENT.unmetAlpha);

/** The mark of a requirement, on its line: the role of success once the password meets it, a quiet word until then. */
export const requirementMark = (theme: StrengthTheme, met: boolean): string => {
  const paints = [...meterPaints(theme), requirementGround(theme, met)];
  return met ? markOnPaint(theme, theme.palette.success, paints) : iconOnPaint(theme, theme.palette.text.secondary, paints);
};
