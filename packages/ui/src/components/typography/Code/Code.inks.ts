import { BLOCK_GROUND_ALPHA, CHIP_HOVER_PAPER_ALPHA_DARK, CHIP_PAPER_ALPHA_DARK, HIGHLIGHT_WASH_ALPHA, INLINE_WASH_ALPHA } from './Code.metrics';
import { alpha } from '../../../tokens/color';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { inkFor, type InkTheme } from '../../../tokens/ink-for';
import { neutralTones, type GreyTheme } from '../../../tokens/neutral-tones';
import { heldOnFill } from '../../../tokens/words-on-fill';

/** What the inks read of a theme: MUI's on the web, `UiTheme` on native. */
type CodeTheme = InkTheme &
  GreyTheme & {
    palette: {
      mode: 'light' | 'dark';
      primary: { main: string; dark: string };
      secondary: { main: string };
      success: { main: string };
      text: { primary: string; secondary: string };
      action: { active: string };
    };
  };

const isDark = (theme: CodeTheme): boolean => theme.palette.mode === 'dark';

/** `inline`: the primary hue's wash. */
export const inlineGround = (theme: CodeTheme): string => alpha(theme.palette.primary.main, INLINE_WASH_ALPHA);

/** `block`: the neutral ground. */
export const blockGround = (theme: CodeTheme): string => {
  const tones = neutralTones(theme);
  return alpha(isDark(theme) ? tones.inverseSurface : tones.surface, BLOCK_GROUND_ALPHA);
};

/** `highlight`: the two stops of its gradient, primary to secondary. */
export const highlightStops = (theme: CodeTheme): [string, string] => [
  alpha(theme.palette.primary.main, HIGHLIGHT_WASH_ALPHA),
  alpha(theme.palette.secondary.main, HIGHLIGHT_WASH_ALPHA),
];

/** The language badge's and the copy button's ground: the paper, see-through in dark mode. */
export const chipGround = (theme: CodeTheme): string =>
  isDark(theme) ? alpha(theme.palette.background.paper, CHIP_PAPER_ALPHA_DARK) : theme.palette.background.paper;

/** The copy button's ground under the pointer (pressed, on a device). */
export const chipHoverGround = (theme: CodeTheme): string =>
  isDark(theme) ? alpha(theme.palette.background.paper, CHIP_HOVER_PAPER_ALPHA_DARK) : neutralTones(theme).surface;

const groundOf = (theme: CodeTheme, variant: string): string | [string, string] => {
  if (variant === 'highlight') return highlightStops(theme);
  return variant === 'block' ? blockGround(theme) : inlineGround(theme);
};

const inkOfCode = ({ palette }: CodeTheme, variant: string): string => {
  const dark = palette.mode === 'dark';
  if (variant === 'highlight') return palette.text.primary;
  if (variant === 'block') return dark ? ABSOLUTE_INK.white : palette.text.primary;
  return dark ? palette.primary.main : palette.primary.dark;
};

/**
 * The code's own ink, held on its ground at the theme's contrast (FUT-8230): the primary's dark step
 * by day and its main by night for `inline`, the body ink for a block (white on the dark ground). The wash of `inline`
 * lets a filled `Box` through, so it is held on that too.
 */
export const codeInk = (theme: CodeTheme, variant: string): string => {
  const ink = inkFor(theme, { ink: inkOfCode(theme, variant), on: [groundOf(theme, variant)] });
  return variant === 'inline' ? heldOnFill(theme, ink, inlineGround(theme)) : ink;
};

/** A line number: the muted ink. */
export const gutterInk = (theme: CodeTheme, variant: string): string =>
  inkFor(theme, { ink: theme.palette.text.secondary, on: [groundOf(theme, variant)] });

/** The language badge's word: the body ink, quieter, on the badge, which lies on the block. */
export const languageInk = (theme: CodeTheme, variant: string): string =>
  inkFor(theme, { ink: theme.palette.text.primary, on: [groundOf(theme, variant), chipGround(theme)], quiet: true });

/** The copy button's icon, at rest and under the pointer alike. */
export const copyIconInk = (theme: CodeTheme, variant: string, copied: boolean): string =>
  inkFor(theme, {
    ink: copied ? theme.palette.success.main : theme.palette.action.active,
    on: [groundOf(theme, variant), [chipGround(theme), chipHoverGround(theme)]],
    as: 'nonText',
  });
