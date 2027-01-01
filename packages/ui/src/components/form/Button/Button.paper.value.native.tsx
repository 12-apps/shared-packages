import { paintOnGround, unmeasuredColor, type Grounded } from './Button.ground';
import { UnmeasuredGround } from './Button.ground.warning';
import { paperWash, type PaperGroundOptions } from './Button.paper';
import type { ButtonGround } from './Button.types.native';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { resolveContrast } from '../../../tokens/contrast.core';
import { washedPaper } from '../../../tokens/washed-paper';

/** The value `Button`'s `ground` takes for a button that brings its own paper, as the web's `paperGround`. */
export const paperGround =
  (options: PaperGroundOptions = {}): ButtonGround =>
  (theme, variant, neutral, palette, paint) => {
    const ink = paint.label.color;
    if (variant !== 'outline' || typeof ink !== 'string') return { paint, on: undefined, notice: <UnmeasuredGround color={undefined} /> };
    const ground = theme.palette.background.paper;
    const tint = neutral ? theme.palette.text.primary : palette.main;
    const litAlpha = paperWash(options);
    const parts: Grounded = { ground, ink, tint, litAlpha };
    const unread = unmeasuredColor(parts);
    if (unread !== undefined) return { paint, on: undefined, notice: <UnmeasuredGround color={unread} /> };
    return {
      // A button that is off drops the paper, so its label stands on the bare page.
      on: undefined,
      paint: {
        ...paint,
        container: { ...paint.container, backgroundColor: ground },
        // React Native lays no wash over a fill it keeps: the washed paper is one opaque colour.
        pressed: { ...paint.pressed, backgroundColor: washedPaper(ground, tint, litAlpha) },
        // The label cannot change while a finger is down, so it takes the one ink that reads on both.
        label: { ...paint.label, color: paintOnGround(parts, ABSOLUTE_INK, resolveContrast(theme.contrast)).ink },
      },
      notice: <UnmeasuredGround color={undefined} />,
    };
  };
