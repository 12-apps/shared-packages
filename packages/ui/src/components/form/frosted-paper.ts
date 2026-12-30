import type { Theme } from '@mui/material/styles/index.js';

/** What a focused frosted field paints: opaque paper, whatever lies around it. `frosted-field` draws it and the label is held on it. */
export const frostedPaper = (theme: Theme): string => theme.palette.background.paper;
