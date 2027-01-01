import { controlPaint } from '../../../tokens/brand-fill';
import { augmentColor } from '../../../tokens/palette-role';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { roleWord, roleWordOver } from '../../../tokens/role-paint';
import { stepFills } from '../../../tokens/step-tones';
import { markHere, statedWord } from '../../../tokens/words-on-fill';
import { idleLine } from '../../navigation/quiet-and-lit';

/** The stepper's colours, for both renderers: each is the theme's, and reads at the number it declares. */

/** The circle's fill and digit ink, at rest and under the pointer: the brand where the step is done or current, the mode's grey otherwise. */
export function circlePaint(theme: RendererTheme, lit: boolean) {
  const { primary, text } = theme.palette;
  if (lit) {
    const { fill, ink } = controlPaint(theme, 'primary', primary);
    // The darker shade under the pointer has an ink of its own: at night the one of the resting circle is lost on it.
    const under = { main: augmentColor(primary.dark).contrastText };
    return { rest: { backgroundColor: fill, color: ink }, hover: { backgroundColor: primary.dark, color: roleWordOver(theme, under, primary.dark) } };
  }
  const { idle, hover } = stepFills(theme);
  const grey = (fill: string) => ({ backgroundColor: fill, color: roleWordOver(theme, { main: text.primary }, fill) });
  return { rest: grey(idle), hover: grey(hover) };
}

/** The line after a step: the brand's mark once the step is done, the idle grey before. */
export const connectorInk = (theme: RendererTheme, done: boolean): string => (done ? markHere(theme, theme.palette.primary) : idleLine(theme, stepFills(theme).idle));

/** The words under a circle, which stand on whatever the stepper does. */
export const labelInks = (theme: RendererTheme, isActive: boolean) => {
  const { primary, text } = theme.palette;
  return {
    title: statedWord(theme, isActive ? roleWord(primary) : text.primary),
    caption: statedWord(theme, text.secondary),
  };
};
