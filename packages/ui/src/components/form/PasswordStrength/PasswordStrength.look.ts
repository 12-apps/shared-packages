import { BAR, CONTAINER, DIAL, PILL, REQUIREMENT, STEPS } from './PasswordStrength.metrics';
import { glassOf } from '../../../tokens/glass';
import type { InkTheme } from '../../../tokens/ink-for';
import { backOnPage } from '../../../tokens/page-around';
import { type PaintedRole, roleBannerLine, roleBannerWash, roleHalo, roleMark, roleWashWord, roleWordOver } from '../../../tokens/role-paint';

/** What the meter reads of a theme, on either renderer. */
type StrengthTheme = InkTheme & {
  palette: { success: PaintedRole; divider: string; action: { disabled: string }; background: { paper: string } };
};

/** The two ends of the paper behind the whole meter, and the line round it. */
export const containerPaint = ({ palette: { background, divider } }: StrengthTheme) => ({
  stops: [
    { color: background.paper, share: CONTAINER.gradientFromAlpha },
    { color: background.paper, share: CONTAINER.gradientToAlpha },
  ] as const,
  line: glassOf({ color: divider, share: CONTAINER.borderAlpha }),
});

/** The part of a meter still empty. */
const track = ({ palette }: StrengthTheme, share: number): string => glassOf({ color: palette.action.disabled, share });

/** The bar: flat, since its far end is what tells the score, and a fade would hide it. */
export const barPaint = (theme: StrengthTheme, tone: PaintedRole) => ({
  track: track(theme, BAR.trackAlpha),
  fill: roleMark(theme, tone),
  glow: roleHalo(tone, BAR.shadowAlpha),
});

export const dialPaint = (theme: StrengthTheme, strength: number) => ({
  track: track(theme, DIAL.trackAlpha),
  fill: roleMark(theme, theme.palette.success),
  glow: roleHalo(theme.palette.success, strength / DIAL.shadowStrengthDivisor),
});

export const stepPaint = (theme: StrengthTheme, tone: PaintedRole) => ({
  track: track(theme, STEPS.idleAlpha),
  fill: roleMark(theme, tone),
  glow: roleHalo(tone, STEPS.shadowAlpha),
});

/** The pill that names the band: the tint breathes, and the word on it does not. It lies on the meter's own paper, whatever is filled around it. */
export const pillPaint = (theme: StrengthTheme, tone: PaintedRole) => {
  const wash = roleBannerWash(tone, PILL.backgroundAlpha);
  return {
    wash,
    line: roleBannerLine(tone, PILL.borderAlpha),
    word: roleWordOver(backOnPage(theme), { main: roleWashWord(tone) }, wash),
  };
};

/** The ground of a line of the checklist. */
export const requirementGround = (theme: StrengthTheme, met: boolean): string =>
  met ? roleBannerWash(theme.palette.success, REQUIREMENT.metAlpha) : track(theme, REQUIREMENT.unmetAlpha);
