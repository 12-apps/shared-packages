import { CITATION_CANVAS_ALPHA_LIGHT, CITATION_PAPER_ALPHA_DARK, BORDERED_WASH_ALPHA, DEFAULT_WASH_ALPHA } from './Blockquote.metrics';
import { alpha } from '../../../tokens/color';
import { inkFor, type InkTheme } from '../../../tokens/ink-for';
import { neutralTones, type GreyTheme } from '../../../tokens/neutral-tones';

/** What the inks read of a theme: MUI's on the web, `UiTheme` on native. */
type QuoteTheme = InkTheme & GreyTheme & { palette: { mode: 'light' | 'dark'; text: { primary: string; secondary: string } } };

/** What a quote paints under its words. `hue` is the main of its colour. */
export function quoteGround(theme: QuoteTheme, variant: string, hue: string): string {
  if (variant === 'bordered') return alpha(hue, BORDERED_WASH_ALPHA);
  if (variant !== 'citation') return alpha(hue, DEFAULT_WASH_ALPHA);
  return theme.palette.mode === 'dark'
    ? alpha(theme.palette.background.paper, CITATION_PAPER_ALPHA_DARK)
    : alpha(neutralTones(theme).canvas, CITATION_CANVAS_ALPHA_LIGHT);
}

/**
 * The inks a quote draws with on its own ground: the body ink for the words, the same one quieter for the
 * author, the muted ink for the source, each as far as the theme's contrast allows (FUT-8230).
 */
export function quoteInks(theme: QuoteTheme, variant: string, hue: string): { text: string; author: string; source: string } {
  const { primary, secondary } = theme.palette.text;
  const on = [quoteGround(theme, variant, hue)];
  return {
    text: inkFor(theme, { ink: primary, on }),
    author: inkFor(theme, { ink: primary, on, quiet: true }),
    source: inkFor(theme, { ink: secondary, on }),
  };
}
