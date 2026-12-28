import { readsGround } from './Button.ground';
import { groundedStyles, unmeasuredOnGround } from './Button.ground.styles';
import { UnmeasuredGround } from './Button.ground.warning';
import { getColorFromTheme } from './Button.styles';
import type { ButtonGround, SoftGroundName } from './Button.types';

/**
 * The value `Button`'s `ground` takes (FUT-7256). A value and not a name: the
 * maths that holds a button on a ground comes in with this import, so an app
 * that never calls it ships none of it.
 */
export const softGround =
  (name: SoftGroundName): ButtonGround =>
  (theme, variant, color) => {
    if (!readsGround(variant)) return undefined;
    const palette = getColorFromTheme(theme, color);
    return {
      styles: groundedStyles(theme, variant, palette, color, name),
      notice: <UnmeasuredGround color={unmeasuredOnGround(theme, variant, palette, color, name)} />,
    };
  };
