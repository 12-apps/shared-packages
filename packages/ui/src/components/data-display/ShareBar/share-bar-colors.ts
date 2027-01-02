import { neutralTones } from '../../../tokens/neutral-tones';
import type { InkTheme } from '../../../tokens/ink-for';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { maybeOver } from '../../../tokens/role-paint';
import { statedMark } from '../../../tokens/words-on-fill';
import type { ShareBarSegment } from './ShareBar.base';

/** A theme of either renderer, as far as the bar reads it. */
export type ShareBarTheme = InkTheme & RendererTheme;

/**
 * The share bar's default fills (FUT-145): roles, and never `primary` or
 * `error` — a brand that is red would paint one part as a fault. Repeats past
 * its length; a host with more parts passes its own `color` per segment.
 *
 * Each is held as a mark on what lies around the bar and on the track that
 * shows between its parts (FUT-8239). A host's own colour is data, and stays.
 */
export function shareBarPalette(theme: ShareBarTheme): string[] {
  const track = [maybeOver(theme.palette.action.disabledBackground)];
  return [
    theme.palette.info.main,
    theme.palette.secondary.main,
    theme.palette.warning.main,
    theme.palette.success.main,
    theme.palette.info.dark,
    neutralTones(theme).muted,
  ].map((ink) => statedMark(theme, ink, track));
}

/** The fill of the part at `index`: the host's own colour, else the palette's next. */
export function shareBarFill(theme: ShareBarTheme, segments: readonly ShareBarSegment[], index: number): string {
  const palette = shareBarPalette(theme);
  return segments[index]?.color ?? palette[index % palette.length] ?? theme.palette.info.main;
}
