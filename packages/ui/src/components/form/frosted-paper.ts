import type { Theme } from '@mui/material/styles/index.js';

import { fainter, partGiving } from '../../tokens/field-tint';
import { glassOf } from '../../tokens/glass';

/** How much of the paper each pane keeps, from its first corner to its last. */
const PANES = { rest: [0.8, 0.6], hover: [0.9, 0.7], menu: [0.98, 0.95] } as const;

/** The corners of a pane as the theme has them, whatever lies around. */
export const paperCorners = (theme: Theme, of: keyof typeof PANES): string[] => PANES[of].map((share) => glassOf({ color: theme.palette.background.paper, share }));

/** The part of its paper a frosted field keeps on the fill of the `Box` around. */
const kept = (theme: Theme): number => partGiving(theme, [paperCorners(theme, 'rest'), paperCorners(theme, 'hover'), [theme.palette.background.paper]]);

/** The corners of the pane a frosted field paints at rest and under the pointer. */
export const frostedCorners = (theme: Theme, of: 'rest' | 'hover'): string[] => paperCorners(theme, of).map((corner) => fainter(corner, kept(theme)));

/** What a focused frosted field paints: opaque paper, or as much of it as lets the label read on a fill around. `frosted-field` draws it and the label is held on it. */
export const frostedPaper = (theme: Theme): string => fainter(theme.palette.background.paper, kept(theme));
