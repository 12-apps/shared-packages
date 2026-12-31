import type { Theme } from '@mui/material/styles/index.js';

import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { rem } from '../../../tokens/relative';
import type { GroupColours, GroupPart } from '../../../tokens/toggle-group-paint';

type Sx = Record<string, unknown>;

/** What a part paints in one state; a ground with no image takes away the one before it. */
export const paintSx = ({ ground, ink, image }: GroupPart): Sx => ({ backgroundColor: ground, color: ink, backgroundImage: image ?? 'none' });

/**
 * The chosen option in every state. MUI's own `.Mui-selected:hover` (and its
 * focus-visible) out-rank a plain `.Mui-selected` rule and paint the chosen
 * option a translucent grey under white text: hovered, as it always is right
 * after a click, or focused, it stopped reading as chosen (FUT-3831). Keyboard
 * focus adds a `ring` in the colour given, on any part, never a new fill.
 */
export function chosenSx(theme: Theme, ring: string, chosen: Sx, hovered = chosen): Sx {
  const width = rem(theme, FIELD_BORDER_WIDTH * 2);
  return {
    '&.Mui-selected': chosen,
    '&.Mui-selected:hover': hovered,
    '&.Mui-selected.Mui-focusVisible': chosen,
    '&.Mui-focusVisible': { outline: `${width} solid ${ring}`, outlineOffset: width },
  };
}

/**
 * The chosen option as its colours say. `quiet` (`selection="quiet"`, FUT-4063)
 * is the text ink on a faint wash of it, ringed by a hairline in the secondary
 * ink (an inset shadow, so the option does not grow when chosen): the ring and
 * the ink carry the choice, never a brand colour.
 */
export function selectedSx(theme: Theme, { chosen, chosenHover, ring, mark }: GroupColours, quiet: boolean): Sx {
  const marked = quiet ? { boxShadow: `inset 0 0 0 ${rem(theme, FIELD_BORDER_WIDTH)} ${mark}` } : {};
  return chosenSx(theme, ring, { ...paintSx(chosen), ...marked }, { ...paintSx(chosenHover), ...marked });
}
