import { keyframes } from '@mui/material/styles/index.js';

import type { BoxHalo } from './box-halo';
import { BOX_HALO } from './box-halo.metrics';
import { ringShadow } from '../../../tokens/ring';
import type { UiPaletteKey } from '../../../tokens/theme';
import { markHere } from '../../../tokens/words-on-fill';

/**
 * A halo that breathes for as long as the box has it: something on the box
 * waits for a person. It animates the `box-shadow`, so the box's own `shadow`
 * is kept under each frame. A person who asked for less motion gets the ring
 * standing still, never none: the ring is the information.
 */
export function breathingHalo(color: UiPaletteKey): BoxHalo {
  return {
    color,
    sx: (theme, rem, shadow) => {
      const ring = markHere(theme, theme.palette[color]);
      const under = shadow === undefined ? '' : `, ${shadow}`;
      const drawn = ({ spread, alpha: strength }: { spread: number; alpha: number }) =>
        `${ringShadow(ring, rem(spread), strength)}${under}`;
      const breath = keyframes`
        0%, 100% { box-shadow: ${drawn(BOX_HALO.rest)}; }
        50% { box-shadow: ${drawn(BOX_HALO.peak)}; }
      `;
      return {
        animation: `${breath} ${BOX_HALO.durationMs}ms ease-in-out infinite`,
        '@media (prefers-reduced-motion: reduce)': { animation: 'none', boxShadow: drawn(BOX_HALO.still) },
      };
    },
  };
}
