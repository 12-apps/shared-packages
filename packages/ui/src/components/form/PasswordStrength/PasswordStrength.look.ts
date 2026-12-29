import { BAR, CONTAINER, DIAL, PILL, REQUIREMENT, STEPS } from './PasswordStrength.metrics';
import { glassOf } from '../../../tokens/glass';
import type { InkTheme } from '../../../tokens/ink-for';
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

/** The dial's arc and what is left of its ring: `ring` is the two as the web paints them, native draws two circles. */
export const dialPaint = (theme: StrengthTheme, strength: number) => {
  const fill = roleMark(theme, theme.palette.success);
  const rest = track(theme, DIAL.trackAlpha);
  const end = `${strength * 3.6}deg`;
  return {
    track: rest,
    fill,
    ring: `conic-gradient(${fill} 0deg ${end}, ${rest} ${end} 360deg)`,
    glow: roleHalo(theme.palette.success, strength / DIAL.shadowStrengthDivisor),
  };
};

export const stepPaint = (theme: StrengthTheme, tone: PaintedRole) => ({
  track: track(theme, STEPS.idleAlpha),
  fill: roleMark(theme, tone),
  glow: roleHalo(tone, STEPS.shadowAlpha),
});

/** The pill that names the band: the tint breathes, and the word on it does not. */
export const pillPaint = (theme: StrengthTheme, tone: PaintedRole) => {
  const wash = roleBannerWash(tone, PILL.backgroundAlpha);
  return {
    wash,
    line: roleBannerLine(tone, PILL.borderAlpha),
    word: roleWordOver(theme, { main: roleWashWord(tone) }, wash),
  };
};

/** The ground of a line of the checklist. */
export const requirementGround = (theme: StrengthTheme, met: boolean): string =>
  met ? roleBannerWash(theme.palette.success, REQUIREMENT.metAlpha) : track(theme, REQUIREMENT.unmetAlpha);
