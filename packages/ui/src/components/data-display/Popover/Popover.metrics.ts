/** The numbers both renderers draw a `Popover` with. */

/** The paper's cap when the caller gives none. */
export const POPOVER_MAX_WIDTH = 400;

/** The least room between the paper and the window's edges (MUI's `marginThreshold`). */
export const POPOVER_EDGE_GAP = 16;

/** What the window keeps over and under the paper at its tallest: an `edgeGap` under 16 moves the paper, never makes it taller. */
export const tallestGap = (edgeGap: number = POPOVER_EDGE_GAP): number => Math.max(edgeGap, POPOVER_EDGE_GAP);

/** The paper's elevation (MUI's own for a `Popover`). */
export const POPOVER_ELEVATION = 8;

/** The white MUI lays over a dark paper at that elevation. Ours paints none; a host's own popover may (`Text.ink`). */
export const POPOVER_DARK_LIFT = 0.118;

export const POPOVER_BORDER = { width: 1, alpha: 0.2 } as const;

/** The `raised` look's corner. */
export const POPOVER_RAISED_RADIUS = 12;

/** The `raised` look's shadow: how far down, how soft, and how much of the theme's ink. */
export const POPOVER_RAISED_SHADOW = { y: 10, blur: 28, alpha: 0.22 } as const;

export const POPOVER_TEST_ID = 'popover-content';
