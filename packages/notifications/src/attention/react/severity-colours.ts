/** The raw colours of a severity, for a host that paints a thing of its own beside the button, such as a chart. */
import type { AttentionSeverity } from '../core';

/** The part of a theme these colours read, which both renderers' themes have. */
export interface SeverityTheme {
  readonly palette: {
    readonly mode: 'light' | 'dark';
    readonly success: { readonly main: string; readonly contrastText: string };
    readonly warning: { readonly main: string; readonly contrastText: string };
  };
}

/** The fill a severity wears. */
export function severityFill(theme: SeverityTheme, severity: AttentionSeverity): string {
  if (severity === 'calm') return theme.palette.success.main;
  if (severity === 'late') return theme.palette.warning.main;
  // A step darker than late, from the same token: the approved #6B4D06 is the
  // warning amber at 78% over black, where MUI's `warning.dark` goes further.
  return `color-mix(in srgb, ${theme.palette.warning.main} 78%, black)`;
}

/**
 * The ink of a severity on WHITE — the "+N" ball is white in every theme, so
 * its number cannot take the dark theme's light tones (~2.6:1 there). In the
 * dark theme the fill is mixed toward black until it reads on white (≥4.5:1
 * for 14px bold); the light theme's tones already do and are kept as approved.
 */
export function inkOnWhite(theme: SeverityTheme, severity: AttentionSeverity): string {
  const fill = severityFill(theme, severity);
  return theme.palette.mode === 'dark' ? `color-mix(in srgb, ${fill} 65%, black)` : fill;
}

/** The ink on that fill. */
export function severityInk(theme: SeverityTheme, severity: AttentionSeverity): string {
  return severity === 'calm' ? theme.palette.success.contrastText : theme.palette.warning.contrastText;
}
