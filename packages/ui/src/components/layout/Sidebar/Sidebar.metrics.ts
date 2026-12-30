import type { SidebarBaseProps } from './Sidebar.base';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';

/** The numbers both renderers of `Sidebar` draw, in design px unless said otherwise. */

export const SIDEBAR_WIDTH = { open: 280, collapsed: 64 } as const;

/** The padding of the header and the footer, in spacing units. */
export const SIDEBAR_PADDING = 2;

/** `floating`: its distance from the edges and its radius, in spacing units. */
export const SIDEBAR_FLOATING = { inset: 2, radius: 2 } as const;

export const SIDEBAR_GLASS = {
  backgroundAlpha: 0.1,
  borderAlpha: 0.2,
  blur: 20,
  shadow: { offsetY: 8, blurRadius: 32, alpha: 0.1 },
} as const;

/** How opaque the glass is, as `OnPage` takes it: over a filled `Box` the words are calculated on the mix. */
export const GLASS_PAPER: readonly number[] = [SIDEBAR_GLASS.backgroundAlpha];

/** What the web reads from its theme, at MUI's defaults: `shadows[8]`, `easing.sharp`, `duration.leavingScreen`. */
export const SIDEBAR_NATIVE_THEME = {
  floatingShadow: ELEVATION_SHADOWS[8],
  easing: [0.4, 0, 0.6, 1],
  ms: 195,
} as const;

/** The edge of a native `fixed` sidebar that carries its line: the one facing the content. The web draws it on the right edge whatever the side. */
export const contentEdge = (position: 'left' | 'right'): 'Left' | 'Right' => (position === 'right' ? 'Left' : 'Right');

/** The width in force, as the caller wrote it. */
export function sidebarWidth(
  variant: SidebarBaseProps['variant'],
  open: boolean,
  width: number | undefined,
  collapsedWidth: number | undefined,
): number {
  return variant === 'collapsible' && !open
    ? (collapsedWidth ?? SIDEBAR_WIDTH.collapsed)
    : (width ?? SIDEBAR_WIDTH.open);
}

/** Whether a width is a fraction of the parent: a number of 1 or less, as `sx` reads it. */
export const isFraction = (width: number): boolean => width <= 1 && width !== 0;
