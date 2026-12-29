import type { ChartProps } from './Chart.types';
import { wordHere } from '../../../tokens/words-on-fill';

export type HeaderLook = Pick<ChartProps, 'variant' | 'glass' | 'gradient'>;

/** The ink of a chart's title or subtitle: held on the fill of a `Box` around where the card lets it through, over the `paper` of a thin glass. */
export const headerInk = (theme: Parameters<typeof wordHere>[0], ink: 'primary' | 'secondary', { variant, glass, gradient }: HeaderLook, paper = theme.palette.background.paper): string => {
  if (variant === 'glass' && glass) return wordHere(theme, ink, { color: paper, share: 0.1 });
  return variant === 'minimal' || (variant === 'gradient' && gradient) ? wordHere(theme, ink) : theme.palette.text[ink];
};
