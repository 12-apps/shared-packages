import type { ButtonProps } from './Button.types';

/** Our six variants collapse onto MUI's three; only outline and text differ. */
export const muiVariantFor = (variant?: string): 'outlined' | 'text' | 'contained' => {
  if (variant === 'outline') return 'outlined';
  return variant === 'text' ? 'text' : 'contained';
};

type MuiButtonColor = 'inherit' | 'primary' | 'secondary' | 'success' | 'warning' | 'info' | 'error';

/**
 * Our five sizes collapse onto MUI's three, so the rendered class NAMES the
 * size the button actually is (12-74).
 *
 * It was never forwarded, so every button — `xs` through `xl` — carried
 * `MuiButton-sizeMedium`. The pixels were right (they come from `buttonSize`'s
 * `sx`, which still decides them) but the DOM said "medium" about a large
 * button: a test could never assert the size, and devtools lied to whoever
 * opened them.
 *
 * MUI's own size styles are padding, font-size and the icon glyph. The first
 * two are overridden by that same `sx`; the third is pinned by
 * `BUTTON_ICON_GLYPH_SIZE`, so forwarding this moves nothing on screen.
 */
export const muiSizeFor = (size: NonNullable<ButtonProps['size']>): 'small' | 'medium' | 'large' => {
  if (size === 'xs' || size === 'sm') return 'small';
  return size === 'md' ? 'medium' : 'large';
};

/** `danger` and `neutral` are ours; the rest are MUI's own names already. */
export const muiColorFor = (color: NonNullable<ButtonProps['color']>): MuiButtonColor => {
  if (color === 'danger') return 'error';
  return color === 'neutral' ? 'inherit' : color;
};
