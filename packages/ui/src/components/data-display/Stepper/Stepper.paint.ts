import { controlPaint } from '../../../tokens/brand-fill';
import type { InkChoices } from '../../../tokens/ink-over';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { roleWord, roleWordOver } from '../../../tokens/role-paint';
import { stepFills, stepInkOver } from '../../../tokens/step-tones';
import { markHere, statedWord } from '../../../tokens/words-on-fill';
import { idleLine } from '../../navigation/quiet-and-lit';

/** The stepper's colours, for both renderers: each is the theme's, and reads at the number it declares. */

/**
 * The circle's fill and digit ink, at rest and under the pointer: the brand where the step is done or current, the mode's grey otherwise.
 * `inks` are the renderer's own light and dark ink, for a fill the theme's own one is weak on at night.
 */
export function circlePaint(theme: RendererTheme, lit: boolean, inks?: InkChoices) {
  const { primary, text } = theme.palette;
  const on = (fill: string, ink: string) => ({ backgroundColor: fill, color: roleWordOver(theme, { main: stepInkOver(theme, fill, ink, inks) }, fill) });
  if (lit) {
    const { fill, ink } = controlPaint(theme, 'primary', primary);
    return { rest: { backgroundColor: fill, color: ink }, hover: on(primary.dark, primary.contrastText) };
  }
  const { idle, hover } = stepFills(theme);
  return { rest: on(idle, text.primary), hover: on(hover, text.primary) };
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
