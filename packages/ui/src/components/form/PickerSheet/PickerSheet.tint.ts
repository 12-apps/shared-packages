import { glassOf } from '../../../tokens/glass';
import { rgbaValues } from '../../../tokens/hold-contrast';
import { isReadable } from '../../../tokens/color';

/**
 * A `share` of a colour's OWN strength, on either renderer. The hairline is often a see-through ink already: named an
 * alpha of its own (0.5 over a 0.12 black) it came out four times stronger, and the words of a hovered row did not read.
 */
export const faded = (color: string, share: number): string =>
  glassOf({ color, share: isReadable(color) ? (rgbaValues(color)[3] ?? 1) * share : share });
