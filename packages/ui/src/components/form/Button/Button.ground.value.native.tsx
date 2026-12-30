import { UnmeasuredGround } from './Button.ground.warning';
import { groundUnder, paintOnSoftGround, unmeasuredOnSoftGround } from './Button.native.ground';
import type { ButtonGround, SoftGroundName } from './Button.types.native';

/** The value `Button`'s `ground` takes, as the web's `softGround`. */
export const softGround =
  (name: SoftGroundName): ButtonGround =>
  (theme, variant, neutral, palette, paint) => ({
    paint: paintOnSoftGround(theme, variant, neutral, palette, paint, name),
    on: groundUnder(theme, variant, name),
    notice: <UnmeasuredGround color={unmeasuredOnSoftGround(theme, variant, neutral, palette, paint, name)} />,
  });
