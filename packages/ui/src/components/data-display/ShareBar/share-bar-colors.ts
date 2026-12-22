import { neutralTones } from '../../../tokens/neutral-tones';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import type { ShareBarSegment } from './ShareBar.base';

/**
 * The share bar's default fills (FUT-145): roles, and never `primary` or
 * `error` — a brand that is red would paint one part as a fault. Repeats past
 * its length; a host with more parts passes its own `color` per segment.
 */
export function shareBarPalette(theme: RendererTheme): string[] {
  return [
    theme.palette.info.main,
    theme.palette.secondary.main,
    theme.palette.warning.main,
    theme.palette.success.main,
    theme.palette.info.dark,
    neutralTones(theme).muted,
  ];
}

/** The fill of the part at `index`: the host's own colour, else the palette's next. */
export function shareBarFill(theme: RendererTheme, segments: readonly ShareBarSegment[], index: number): string {
  const palette = shareBarPalette(theme);
  return segments[index]?.color ?? palette[index % palette.length] ?? theme.palette.info.main;
}
