import { getOverlayAlpha } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';

import { blend } from './color';
import { absoluteInk } from './ink';
import { surfaces } from './surfaces';

/**
 * The grounds a control with no solid fill of its own is read on: the page, the
 * host's raised surface and the paper, and in a dark theme each of them under
 * the white overlay MUI paints on an elevation-1 Paper — a `Card` there is its
 * surface plus about 5% white. An outline button's label and a soft chip's are
 * held at AA on all of them.
 */
export const pageGrounds = (theme: Theme): string[] => {
  const { raised } = surfaces(theme);
  const flat = [theme.palette.background.default, raised, theme.palette.background.paper];
  if (theme.palette.mode !== 'dark') return flat;
  const lift = getOverlayAlpha(1);
  return [...flat, ...flat.map((ground) => blend(ground, absoluteInk(theme).white, lift))];
};
