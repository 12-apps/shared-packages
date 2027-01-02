import { keyframes } from '@mui/material/styles/index.js';

import { background } from './box-colors';
import { GROWING_HALO, type GrowingHaloOptions, type GrowingHaloPace } from './box-growing-halo.metrics';
import type { BoxHalo } from './box-halo';
import type { UiPaletteKey } from '../../../tokens/theme';

/** The elements a box draws without a child of its own: as many as the most pressing pace has discs. */
const DISCS = ['&::before', '&::after'] as const;

const growth = ({ scale, alpha }: GrowingHaloPace) => keyframes`
  from { transform: scale(1); opacity: ${alpha}; }
  to { transform: scale(${scale}); opacity: 0; }
`;

/**
 * Discs in the role's `main`, or the `step` named, that grow out of the box and fade, for as long as
 * the box has it. Hand it to an EMPTY box laid behind what it marks, with a
 * `position` and the corners of it: the discs fill that box and take its
 * corners, no room and no press. A person who asked for less motion gets none,
 * so what it marks says the same in its own look.
 */
export function growingHalo(color: UiPaletteKey, { pace = 'soft', from = 'center', step = 'main' }: GrowingHaloOptions = {}): BoxHalo {
  const look = GROWING_HALO[pace];
  return {
    color,
    sx: (theme) => {
      const grow = growth(look);
      const disc = (delayMs: number) => ({
        content: '""',
        position: 'absolute',
        inset: 0,
        borderRadius: 'inherit',
        pointerEvents: 'none',
        backgroundColor: background(theme, color, step),
        transformOrigin: from === 'center' ? 'center' : `${from} center`,
        // Not seen before its turn, nor at all for a person who asked for less motion.
        opacity: 0,
        animation: `${grow} ${look.durationMs}ms ease-out ${delayMs}ms infinite`,
        '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
      });
      return Object.fromEntries(look.delaysMs.map((delayMs, index) => [DISCS[index], disc(delayMs)]));
    },
  };
}
